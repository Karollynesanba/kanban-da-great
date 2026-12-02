begin;

create function private.enfileirar_exclusao()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into private.attachment_jobs (operacao, storage_path)
    values ('excluir', old.storage_path) on conflict do nothing;
  return old;
end;
$$;

create trigger task_attachments_exclusao after delete on public.task_attachments
  for each row execute function private.enfileirar_exclusao();

create function private.enfileirar_copias(p_origem text, p_destino text)
returns integer
language plpgsql
security definer set search_path = ''
as $$
declare
  total integer;
begin
  -- Bloqueia a remoção da origem até o registro da cópia na fila.
  with origem as materialized (
    select id as original, storage_path, nome, tipo, tamanho, enviado_por_nome,
           gen_random_uuid() as novo_id
    from public.task_attachments where task_id = p_origem and pronto
    order by id for key share
  ), novos as (
    insert into public.task_attachments
      (id, task_id, storage_path, nome, tipo, tamanho, enviado_por, enviado_por_nome, copiado_de)
    select novo_id, p_destino, novo_id::text, nome, tipo, tamanho, null, enviado_por_nome, original
    from origem
    on conflict (task_id, copiado_de) do nothing
    returning id, storage_path, copiado_de
  )
  insert into private.attachment_jobs (operacao, storage_path, origem_path, anexo_id)
    select 'copiar', n.storage_path, o.storage_path, n.id
    from novos n join origem o on o.original = n.copiado_de;
  get diagnostics total = row_count;
  return total;
end;
$$;

create function public.copiar_anexos(p_origem text, p_destino text)
returns integer
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_editor() then
    raise exception 'Acesso de edição necessário' using errcode = '42501';
  end if;
  if p_origem is null or p_destino is null or p_origem = p_destino then
    raise exception 'Informe tarefas distintas' using errcode = '22023';
  end if;
  return private.enfileirar_copias(p_origem, p_destino);
end;
$$;

create function private.anexo_job_disponivel(j private.attachment_jobs)
returns boolean
language sql
stable
set search_path = ''
as $$
  select j.tentativas < 5
     and j.executar_em <= now()
     and coalesce(j.reservado_ate, '-infinity'::timestamptz) <= now()
     and (
       j.operacao <> 'excluir' or not exists (
         select 1 from private.attachment_jobs c
           where c.operacao = 'copiar'
             and (c.origem_path = j.storage_path or c.storage_path = j.storage_path)
             and (c.tentativas < 5 or c.reservado_ate > now())
       )
     );
$$;

-- A Edge Function chama esta RPC com a chave interna do servidor Supabase.
-- A resposta é um array de objetos com id, operacao, storage_path, origem_path,
-- reserva e destino_existe. Para copiar, use Storage.copy. Para excluir, use Storage.remove.
create function public.reservar_jobs_anexos(p_limite integer default 5)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  resultado jsonb;
begin
  update private.attachment_jobs
    set ultimo_erro = 'A reserva expirou antes da confirmação do worker',
        reservado_ate = null, reserva = null
    where reservado_ate <= now();

  with selecionados as (
    select j.id from private.attachment_jobs j
      where private.anexo_job_disponivel(j)
      order by (j.operacao = 'excluir'), j.executar_em, j.id
      limit least(greatest(coalesce(p_limite, 5), 1), 10)
      for update skip locked
  ), reservados as (
    update private.attachment_jobs j
      set tentativas = j.tentativas + 1, reserva = gen_random_uuid(),
          reservado_ate = now() + interval '3 minutes'
      from selecionados s where s.id = j.id
      returning j.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'operacao', r.operacao, 'storage_path', r.storage_path,
    'origem_path', r.origem_path, 'reserva', r.reserva,
    'destino_existe', exists (select 1 from public.task_attachments a where a.id = r.anexo_id)
  ) order by r.id), '[]'::jsonb) into resultado from reservados r;
  return resultado;
end;
$$;

-- A cópia é idempotente se o worker tratar um destino já existente como concluído
-- após verificar o objeto. Se destino_existe=false, encerre a cópia sem criar o objeto.
-- Uma exclusão cujo objeto já sumiu também conta como concluída.
create function public.concluir_job_anexo(p_id bigint, p_reserva uuid, p_erro text default null)
returns boolean
language plpgsql
security definer set search_path = ''
as $$
declare
  job private.attachment_jobs%rowtype;
begin
  select * into job from private.attachment_jobs
    where id = p_id and reserva = p_reserva and reservado_ate > now() for update;
  if not found then
    return false;
  end if;

  if p_erro is null then
    if job.operacao = 'copiar' then
      update public.task_attachments set pronto = true where id = job.anexo_id;
    end if;
    delete from private.attachment_jobs where id = job.id;
  else
    update private.attachment_jobs
      set ultimo_erro = left(p_erro, 1000), reserva = null, reservado_ate = null,
          executar_em = now() + make_interval(mins => 1 << job.tentativas)
      where id = job.id;
  end if;
  return true;
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.copiar_anexos(text, text), public.reservar_jobs_anexos(integer),
  public.concluir_job_anexo(bigint, uuid, text) from public, anon, authenticated;
grant execute on function public.copiar_anexos(text, text) to authenticated;
grant execute on function public.reservar_jobs_anexos(integer),
  public.concluir_job_anexo(bigint, uuid, text) to service_role;

commit;
