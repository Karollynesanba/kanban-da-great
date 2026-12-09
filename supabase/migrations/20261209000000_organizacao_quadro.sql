begin;

alter table public.tasks add column if not exists ordem integer check (ordem > 0);
alter table public.team_members add column if not exists foto text
  check (length(foto) <= 100000 and foto ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$');
grant update (foto) on public.team_members to authenticated;

create or replace function private.limpar_ordem_ao_mover()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status or (new.setor = 'onb') is distinct from (old.setor = 'onb') then
    new.ordem := null;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_limpar_ordem on public.tasks;
create trigger tasks_limpar_ordem before update of status, setor on public.tasks
  for each row execute function private.limpar_ordem_ao_mover();

create or replace function public.ordenar_cartoes(p_status text, p_onb boolean, p_ids text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  total integer;
begin
  if not public.is_editor() then
    raise exception 'Acesso de edição necessário' using errcode = '42501';
  end if;
  perform id from public.tasks where id = any(p_ids) order by id for update;
  select count(*) into total from public.tasks
    where id = any(p_ids) and status = p_status and (setor = 'onb') = p_onb;
  if total <> cardinality(p_ids) then
    raise exception 'A coluna mudou durante a ordenação' using errcode = '40001';
  end if;
  update public.tasks t set ordem = pos.n::integer * 10
    from unnest(p_ids) with ordinality as pos(id, n)
    where t.id = pos.id and t.ordem is distinct from pos.n::integer * 10;
end;
$$;

create or replace function public.organizar_checklist(p_task_id text, p_acao text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  itens jsonb;
  linha text;
  origem integer;
  destino integer;
  item jsonb;
  referencia jsonb;
  onboarding boolean;
  responsavel uuid;
begin
  if not public.is_editor() then
    raise exception 'Acesso de edição necessário' using errcode = '42501';
  end if;
  select checklist, setor = 'onb' into itens, onboarding
    from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Tarefa inexistente' using errcode = 'P0002';
  end if;
  if p_acao = 'adicionar-varios' then
    for linha in select jsonb_array_elements_text(p_dados -> 'lines') loop
      itens := public.editar_checklist(p_task_id, 'adicionar', p_texto => linha);
    end loop;
    return itens;
  end if;
  select (pos - 1)::integer into origem
    from jsonb_array_elements(itens) with ordinality as r(valor, pos)
    where valor ->> 'id' = p_dados ->> 'id';
  if origem is null then
    raise exception 'Item inexistente' using errcode = 'P0002';
  end if;
  item := itens -> origem;
  if p_acao = 'atribuir' then
    responsavel := (p_dados ->> 'resp')::uuid;
    if responsavel is null then
      item := item - 'resp';
    elsif exists (select 1 from public.team_members where id = responsavel) then
      item := item || jsonb_build_object('resp', responsavel);
    else
      raise exception 'Responsável inexistente' using errcode = 'P0002';
    end if;
    itens := jsonb_set(itens, array[origem::text], item);
  elsif p_acao = 'mover' then
    if p_dados ->> 'id' = p_dados ->> 'target' then return itens; end if;
    itens := itens - origem;
    select (pos - 1)::integer, valor into destino, referencia
      from jsonb_array_elements(itens) with ordinality as r(valor, pos)
      where valor ->> 'id' = p_dados ->> 'target';
    if destino is null then
      raise exception 'Destino inexistente' using errcode = 'P0002';
    end if;
    if onboarding and referencia ? 'etapa' then
      item := item || jsonb_build_object('etapa', referencia -> 'etapa');
    end if;
    itens := jsonb_insert(itens, array[destino::text], item, (p_dados ->> 'after')::boolean);
  else
    raise exception 'Operação de checklist inválida' using errcode = '22023';
  end if;
  update public.tasks set checklist = itens where id = p_task_id;
  return itens;
end;
$$;

revoke all on function public.ordenar_cartoes(text, boolean, text[]),
  public.organizar_checklist(text, text, jsonb) from public, anon;
grant execute on function public.ordenar_cartoes(text, boolean, text[]),
  public.organizar_checklist(text, text, jsonb) to authenticated;

commit;
