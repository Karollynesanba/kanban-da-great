begin;

create function private.criar_perfil()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if new.email is not null then
    insert into public.profiles (id, nome, email, role)
    values (
      new.id,
      coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''),
               nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
               nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
               split_part(new.email, '@', 1)),
      new.email,
      'leitor'
    ) on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create trigger auth_users_criar_perfil
  after insert on auth.users
  for each row execute function private.criar_perfil();

insert into public.profiles (id, nome, email, role)
select id,
       coalesce(nullif(btrim(raw_user_meta_data ->> 'nome'), ''),
                nullif(btrim(raw_user_meta_data ->> 'full_name'), ''),
                nullif(btrim(raw_user_meta_data ->> 'name'), ''),
                split_part(email, '@', 1)),
       email, 'leitor'
from auth.users
where email is not null
on conflict (id) do nothing;

create function public.is_editor()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid()) and role = 'editor'
  );
$$;

revoke all on function public.is_editor() from public, anon, authenticated;
grant execute on function public.is_editor() to authenticated;
revoke all on schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

revoke all on public.profiles, public.team_members, public.board_config, public.tasks,
  public.task_comments, public.task_attachments from public, anon, authenticated;
grant select on public.profiles, public.team_members, public.board_config, public.tasks,
  public.task_comments, public.task_attachments to authenticated;
grant insert (id, nome, user_id, ativo), update (nome, user_id, ativo)
  on public.team_members to authenticated;
grant update (data) on public.board_config to authenticated;
grant insert, delete on public.tasks to authenticated;
grant update (title, setor, cat, status, prio, prazo, hora, resps, cliente, link,
  aguardando, descricao, repetir_dias, serie_id, instancia, auto_hoje, visivel_em)
  on public.tasks to authenticated;
grant insert (id, task_id, texto) on public.task_comments to authenticated;
grant insert (id, task_id, storage_path, nome, tipo, tamanho), update (pronto)
  on public.task_attachments to authenticated;
grant delete on public.task_attachments to authenticated;
grant select, insert, update, delete on public.profiles, public.team_members,
  public.board_config, public.tasks, public.task_comments, public.task_attachments to service_role;

do $$
declare
  tabela text;
begin
  foreach tabela in array array['profiles', 'team_members', 'board_config', 'tasks',
    'task_comments', 'task_attachments'] loop
    execute format('create policy leitura_autenticada on public.%I for select to authenticated using (true)', tabela);
  end loop;
end;
$$;

create policy editores_criam_equipe on public.team_members for insert to authenticated
  with check ((select public.is_editor()));
create policy editores_editam_equipe on public.team_members for update to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
create policy editores_configuram_quadro on public.board_config for update to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
create policy editores_criam_tarefas on public.tasks for insert to authenticated
  with check ((select public.is_editor()) and created_by = (select auth.uid()));
create policy editores_editam_tarefas on public.tasks for update to authenticated
  using ((select public.is_editor())) with check ((select public.is_editor()));
create policy editores_excluem_tarefas on public.tasks for delete to authenticated
  using ((select public.is_editor()));
create policy editores_comentam on public.task_comments for insert to authenticated
  with check ((select public.is_editor()) and autor_id = (select auth.uid()));
create policy editores_criam_anexos on public.task_attachments for insert to authenticated
  with check ((select public.is_editor()) and enviado_por = (select auth.uid()));
create policy editores_confirmam_anexos on public.task_attachments for update to authenticated
  using ((select public.is_editor()) and enviado_por = (select auth.uid()) and not pronto)
  with check ((select public.is_editor()) and enviado_por = (select auth.uid()) and pronto);
create policy editores_excluem_anexos on public.task_attachments for delete to authenticated
  using ((select public.is_editor()));

create function private.preencher_autor()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  nome_perfil text;
begin
  if current_user = 'authenticated' then
    select nome into strict nome_perfil from public.profiles where id = (select auth.uid());
    if tg_table_name = 'task_comments' then
      new.autor_nome := nome_perfil;
    elsif tg_table_name = 'task_attachments' then
      new.enviado_por_nome := nome_perfil;
    else
      new.created_by_nome := nome_perfil;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.preencher_autor() from public, anon, authenticated;

create trigger tasks_autor before insert on public.tasks
  for each row execute function private.preencher_autor();
create trigger task_comments_autor before insert on public.task_comments
  for each row execute function private.preencher_autor();
create trigger task_attachments_autor before insert on public.task_attachments
  for each row execute function private.preencher_autor();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 20971520, array['application/pdf', 'text/csv']);

create policy great_anexos_leitura on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and exists (
    select 1 from public.task_attachments a
    where a.storage_path = name and a.pronto
  ));

create policy great_anexos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (select public.is_editor()) and exists (
    select 1 from public.task_attachments a
    where a.storage_path = name and not a.pronto and a.enviado_por = (select auth.uid())
  ));

alter publication supabase_realtime add table public.tasks, public.task_comments,
  public.task_attachments, public.team_members, public.board_config;

commit;
