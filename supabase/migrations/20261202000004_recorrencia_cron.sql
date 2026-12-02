begin;

create function private.criar_ocorrencia(p_modelo public.tasks, p_data date, p_status text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  tarefa_id text;
begin
  if exists (
    select 1 from public.tasks t
    where (t.id = p_modelo.id or t.serie_id = p_modelo.id)
      and coalesce(t.instancia, t.prazo, (t.created_at at time zone 'America/Sao_Paulo')::date) = p_data
  ) then
    return false;
  end if;

  insert into public.tasks (
    id, title, setor, cat, status, prio, prazo, hora, resps, cliente, link, aguardando,
    descricao, checklist, serie_id, instancia, auto_hoje, onb, created_by, created_by_nome
  )
  values (
    p_modelo.id || '--' || to_char(p_data, 'YYYY-MM-DD'),
    p_modelo.title, p_modelo.setor, p_modelo.cat, p_status, p_modelo.prio, p_data,
    p_modelo.hora, p_modelo.resps, p_modelo.cliente, p_modelo.link,
    p_modelo.aguardando, p_modelo.descricao,
    (select coalesce(jsonb_agg(item || '{"done":false}'::jsonb order by ordem), '[]'::jsonb)
       from jsonb_array_elements(p_modelo.checklist) with ordinality as x(item, ordem)),
    p_modelo.id, p_data, case when p_status = 'today' then p_data end,
    p_modelo.onb, null, 'Repetição automática'
  )
  on conflict (id) do nothing returning id into tarefa_id;

  if tarefa_id is not null then
    perform private.enfileirar_copias(p_modelo.id, tarefa_id);
  end if;
  return tarefa_id is not null;
end;
$$;

create function public.gerar_recorrencias()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  cfg jsonb;
  destino text;
  modelo public.tasks%rowtype;
  total integer := 0;
  tem_hoje boolean;
begin
  select data into strict cfg from public.board_config where id = 'board';
  tem_hoje := exists (select 1 from jsonb_array_elements(cfg -> 'cols') c where c ->> 'id' = 'today');
  if tem_hoje and exists (select 1 from jsonb_array_elements(cfg -> 'cols') c where c ->> 'id' = 'todo') then
    update public.tasks set status = 'today', auto_hoje = hoje
      where setor <> 'onb' and status = 'todo' and prazo = hoje and auto_hoje is distinct from hoje;
  end if;

  for modelo in select * from public.tasks
      where instancia is null and repetir_dias @> array[hoje] order by id
  loop
    destino := case when modelo.setor = 'onb' then cfg -> 'onbCols' -> 0 ->> 'id'
                    when tem_hoje then 'today'
                    else cfg -> 'cols' -> 0 ->> 'id' end;
    if private.criar_ocorrencia(modelo, hoje, destino) then
      total := total + 1;
    end if;
  end loop;
  return total;
end;
$$;

create function private.agendar_proxima_ocorrencia()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  modelo_id text := coalesce(new.serie_id, new.id);
  modelo public.tasks%rowtype;
  proxima date;
  destino text;
  coluna_final text;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if new.serie_id is null and cardinality(new.repetir_dias) = 0 then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('great:serie:' || modelo_id, 0));
  select * into modelo from public.tasks where id = modelo_id and instancia is null;
  if not found or cardinality(modelo.repetir_dias) = 0 then
    return new;
  end if;

  coluna_final := case when modelo.setor = 'onb' then 'entregue' else 'done' end;
  if exists (
    select 1 from public.tasks t
    where (t.id = modelo.id or t.serie_id = modelo.id) and t.status <> coluna_final
  ) then
    return new;
  end if;

  select min(dia) into proxima from unnest(modelo.repetir_dias) d(dia) where dia > hoje;
  if proxima is not null then
    select data -> (case when modelo.setor = 'onb' then 'onbCols' else 'cols' end) -> 0 ->> 'id'
      into strict destino from public.board_config where id = 'board';
    perform private.criar_ocorrencia(modelo, proxima, destino);
  end if;
  return new;
end;
$$;

create trigger tasks_proxima_ocorrencia
  after update of status on public.tasks for each row
  when (old.status is distinct from new.status and
    ((new.setor = 'onb' and new.status = 'entregue') or (new.setor <> 'onb' and new.status = 'done')))
  execute function private.agendar_proxima_ocorrencia();

create index tasks_repetir_dias_idx on public.tasks using gin (repetir_dias)
  where instancia is null;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

create function private.chamar_worker_anexos()
returns void
language plpgsql
set search_path = ''
as $$
declare
  endereco text;
  segredo text;
begin
  update private.attachment_jobs
    set ultimo_erro = 'A reserva expirou antes da confirmação do worker',
        reservado_ate = null, reserva = null
    where reservado_ate <= now();

  if not exists (select 1 from private.attachment_jobs j where private.anexo_job_disponivel(j)) then
    return;
  end if;

  select decrypted_secret into endereco from vault.decrypted_secrets where name = 'great_project_url';
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'great_attachment_worker_secret';
  if endereco is null or segredo is null then
    return;
  end if;

  perform net.http_post(
    url := rtrim(endereco, '/') || '/functions/v1/attachment-worker',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Great-Worker-Secret', segredo),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.gerar_recorrencias() from public, anon, authenticated;

-- O agendador do projeto deve usar UTC. A função calcula a data em Brasília.
select cron.schedule('great-gerar-recorrencias', '5 3 * * *',
  'select public.gerar_recorrencias()');
select cron.schedule('great-worker-anexos', '* * * * *',
  'select private.chamar_worker_anexos()');

commit;
