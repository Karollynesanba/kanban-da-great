begin;

create function private.validar_responsaveis()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.resps) as r(id)
    where not exists (select 1 from public.team_members m where m.id = r.id)
  ) then
    raise exception 'Um dos responsáveis não existe na equipe' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger tasks_responsaveis before insert or update of resps on public.tasks
  for each row execute function private.validar_responsaveis();

create function private.preparar_checklist()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if jsonb_typeof(new.checklist) <> 'array' or exists (
    select 1 from jsonb_array_elements(new.checklist) item where jsonb_typeof(item) <> 'object'
  ) then
    raise exception 'Checklist inválido' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(item || jsonb_build_object('id', gen_random_uuid()) order by pos), '[]'::jsonb)
  into new.checklist
  from jsonb_array_elements(new.checklist) with ordinality as itens(item, pos);
  return new;
end;
$$;

create trigger tasks_checklist before insert on public.tasks
  for each row execute function private.preparar_checklist();

-- Índices começam em zero. O identificador evita editar o item errado se outro editor
-- remover um item e deslocar os índices antes de a operação chegar ao banco.
create function public.editar_checklist(
  p_task_id text, p_acao text, p_indice integer default null,
  p_item_id uuid default null, p_done boolean default null, p_texto text default null
)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  itens jsonb;
  etapa text;
  onboarding boolean;
  posicao integer;
  novo jsonb;
begin
  if not public.is_editor() then
    raise exception 'Acesso de edição necessário' using errcode = '42501';
  end if;

  select checklist, status, setor = 'onb'
    into itens, etapa, onboarding from public.tasks where id = p_task_id for update;
  if not found then
    raise exception 'Tarefa inexistente' using errcode = 'P0002';
  end if;

  if p_acao = 'adicionar' then
    if nullif(btrim(p_texto), '') is null then
      raise exception 'Informe o texto do item' using errcode = '22023';
    end if;
    novo := jsonb_strip_nulls(jsonb_build_object(
      'id', gen_random_uuid(), 't', btrim(p_texto), 'done', false,
      'etapa', case when onboarding then etapa end
    ));
    if onboarding then
      select (max(ordem) - 1)::integer into posicao
      from jsonb_array_elements(itens) with ordinality as i(item, ordem)
      where item ->> 'etapa' = etapa;
    end if;
    itens := case when posicao is null then itens || jsonb_build_array(novo)
                  else jsonb_insert(itens, array[posicao::text], novo, true) end;
  elsif p_acao in ('marcar', 'remover') then
    if p_indice is null or p_indice < 0 or p_item_id is null then
      raise exception 'Informe o índice e o id do item' using errcode = '22023';
    end if;
    posicao := p_indice;
    if (itens -> posicao ->> 'id') is distinct from p_item_id::text then
      select (ordem - 1)::integer into posicao
      from jsonb_array_elements(itens) with ordinality as i(item, ordem)
      where item ->> 'id' = p_item_id::text;
    end if;
    if posicao is null then
      raise exception 'O item foi removido por outro editor' using errcode = 'P0002';
    end if;
    if p_acao = 'remover' then
      itens := itens - posicao;
    else
      if p_done is null then
        raise exception 'Informe o estado do item' using errcode = '22023';
      end if;
      itens := jsonb_set(itens, array[posicao::text, 'done'], to_jsonb(p_done));
    end if;
  else
    raise exception 'Operação de checklist inválida' using errcode = '22023';
  end if;

  update public.tasks set checklist = itens where id = p_task_id;
  return itens;
end;
$$;

create function private.registrar_etapa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status then
      return new;
    end if;
    if new.setor = 'onb' then
      new.etapa_desde := now();
    elsif new.status <> 'waiting' then
      new.aguardando := '';
    end if;
    new.done_at := case when new.status in ('done', 'entregue') then now() end;
  else
    if new.setor = 'onb' then
      new.etapa_desde := coalesce(new.etapa_desde, new.created_at);
    end if;
    if new.status in ('done', 'entregue') then
      new.done_at := coalesce(new.done_at, new.created_at);
    end if;
  end if;
  return new;
end;
$$;

create trigger tasks_etapa before insert or update of status on public.tasks
  for each row execute function private.registrar_etapa();

create function private.validar_e_mover_cards()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  grupo text;
  itens jsonb;
  ids text[];
  destino text;
  final text;
begin
  foreach grupo in array array['tabs', 'cols', 'onbCols'] loop
    itens := new.data -> grupo;
    if jsonb_typeof(itens) is distinct from 'array' then
      raise exception 'Configuração inválida: %', grupo using errcode = '22023';
    end if;
    select array_agg(item ->> 'id' order by pos)
    into ids from jsonb_array_elements(itens) with ordinality i(item, pos);
    if coalesce(cardinality(ids), 0) < 1
      or exists (select 1 from unnest(ids) as i(id) where nullif(btrim(id), '') is null)
      or (select count(distinct id) from unnest(ids) as i(id)) <> cardinality(ids) then
      raise exception 'IDs inválidos em %', grupo using errcode = '22023';
    end if;

    if grupo = 'tabs' then
      if exists (
        select 1 from public.tasks t
        where not (t.setor = any(ids))
          and exists (select 1 from jsonb_array_elements(old.data -> 'tabs') x where x ->> 'id' = t.setor)
      ) then
        raise exception 'Uma das abas removidas ainda contém tarefas' using errcode = '23514';
      end if;
    else
      final := case when grupo = 'onbCols' then 'entregue' else 'done' end;
      destino := ids[1];
      if cardinality(ids) < 2 or ids[cardinality(ids)] <> final then
        raise exception 'Mantenha pelo menos duas colunas, incluindo a coluna final' using errcode = '23514';
      end if;
      update public.tasks
        set status = destino
        where (setor = 'onb') = (grupo = 'onbCols') and not (status = any(ids));
    end if;
  end loop;
  return new;
end;
$$;

create trigger board_config_mover_cards before update of data on public.board_config
  for each row execute function private.validar_e_mover_cards();

create function public.editar_onboarding(p_task_id text, p_campos jsonb)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  resultado jsonb;
begin
  if not public.is_editor() then
    raise exception 'Acesso de edição necessário' using errcode = '42501';
  end if;
  if jsonb_typeof(p_campos) is distinct from 'object' then
    raise exception 'Campos do onboarding inválidos' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each(p_campos) as c(chave, valor)
    where chave not in ('insta', 'pacote', 'time', 'gestor', 'dataEntrada', 'contrato',
      'orcamento', 'reuniaoData', 'reuniaoHora', 'reuniaoStatus', 'pagamento', 'procedimento',
      'perfilStatus', 'linkDrive', 'linkTrello')
      or jsonb_typeof(valor) not in ('string', 'null')) then
    raise exception 'Campos do onboarding inválidos' using errcode = '22023';
  end if;
  update public.tasks set onb = onb || p_campos
    where id = p_task_id and setor = 'onb' returning onb into resultado;
  if not found then
    raise exception 'Tarefa de onboarding inexistente' using errcode = 'P0002';
  end if;
  return resultado;
end;
$$;

create function public.exportar_quadro()
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_editor() then
    raise exception 'Acesso de edição necessário' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'versao', 1,
    'exportado_em', now(),
    'board_config', (select data from public.board_config where id = 'board'),
    'team_members', (select coalesce(jsonb_agg(to_jsonb(m) order by id), '[]'::jsonb) from public.team_members m),
    'tasks', (select coalesce(jsonb_agg(to_jsonb(t) order by id), '[]'::jsonb) from public.tasks t),
    'task_comments', (select coalesce(jsonb_agg(to_jsonb(c) order by id), '[]'::jsonb) from public.task_comments c),
    'task_attachments', (select coalesce(jsonb_agg(to_jsonb(a) order by id), '[]'::jsonb) from public.task_attachments a)
  );
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.editar_checklist(text, text, integer, uuid, boolean, text),
  public.editar_onboarding(text, jsonb),
  public.exportar_quadro() from public, anon, authenticated;
grant execute on function public.editar_checklist(text, text, integer, uuid, boolean, text),
  public.editar_onboarding(text, jsonb),
  public.exportar_quadro() to authenticated;

commit;
