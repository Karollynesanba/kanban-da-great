-- Quadro Operacional GREAT. Esquema, índices e configuração inicial.

begin;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  email text not null,
  role text not null default 'leitor' check (role in ('editor', 'leitor')),
  created_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  user_id uuid references public.profiles (id) on delete set null,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index team_members_active_user_idx on public.team_members (user_id)
  where ativo and user_id is not null;

create table public.board_config (
  id text primary key check (id = 'board'),
  data jsonb not null check (
    jsonb_typeof(data) = 'object'
    and data ?& array['tabs', 'cols', 'onbCols']
    and jsonb_typeof(data -> 'tabs') = 'array'
    and jsonb_typeof(data -> 'cols') = 'array'
    and jsonb_typeof(data -> 'onbCols') = 'array'
  ),
  updated_at timestamptz not null default now()
);

create table public.tasks (
  id text primary key,
  title text not null,
  setor text not null,
  cat text not null default '',
  status text not null,
  prio text not null default 'media' check (prio in ('urgente', 'alta', 'media', 'baixa')),
  prazo date,
  hora time,
  resps uuid[] not null default '{}',
  cliente text not null default '',
  link text not null default '',
  aguardando text not null default '',
  descricao text not null default '',
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  repetir_dias date[] not null default '{}',
  serie_id text,
  instancia date,
  auto_hoje date,
  visivel_em date,
  done_at timestamptz,
  etapa_desde timestamptz,
  onb jsonb not null default '{}'::jsonb check (jsonb_typeof(onb) = 'object'),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_by_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tasks_setor_idx on public.tasks (setor);
create index tasks_status_idx on public.tasks (status);
create index tasks_prazo_idx on public.tasks (prazo);
create index tasks_serie_id_idx on public.tasks (serie_id);
create index tasks_final_page_idx on public.tasks (status, done_at desc nulls last, id desc)
  where status in ('done', 'entregue');

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id text not null references public.tasks (id) on delete cascade,
  autor_id uuid default auth.uid() references public.profiles (id) on delete set null,
  autor_nome text not null,
  texto text not null check (length(btrim(texto)) > 0),
  created_at timestamptz not null default now()
);

create index task_comments_task_idx on public.task_comments (task_id, created_at, id);

create table public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id text not null references public.tasks (id) on delete cascade,
  storage_path text not null unique check (storage_path = id::text),
  nome text not null,
  tipo text not null check (tipo in ('pdf', 'csv')),
  tamanho bigint not null check (tamanho between 0 and 20971520),
  enviado_por uuid default auth.uid() references public.profiles (id) on delete set null,
  enviado_por_nome text,
  copiado_de uuid,
  pronto boolean not null default false,
  created_at timestamptz not null default now(),
  unique (task_id, copiado_de)
);

create index task_attachments_task_idx on public.task_attachments (task_id, created_at, id);

-- Fila interna para executar operações através da API de Storage com retentativa.
create schema if not exists private;

create table private.attachment_jobs (
  id bigint generated always as identity primary key,
  operacao text not null check (operacao in ('copiar', 'excluir')),
  storage_path text not null,
  origem_path text,
  anexo_id uuid,
  tentativas integer not null default 0 check (tentativas >= 0),
  executar_em timestamptz not null default now(),
  reservado_ate timestamptz,
  reserva uuid,
  ultimo_erro text,
  created_at timestamptz not null default now(),
  check ((operacao = 'copiar' and origem_path is not null and anexo_id is not null)
      or (operacao = 'excluir' and origem_path is null and anexo_id is null)),
  unique (operacao, storage_path)
);

create index attachment_jobs_executar_idx on private.attachment_jobs (executar_em, id);

alter table public.profiles enable row level security;
alter table public.team_members enable row level security;
alter table public.board_config enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_attachments enable row level security;
alter table private.attachment_jobs enable row level security;

insert into public.board_config (id, data) values ('board', $cfg$
{
  "tabs": [
    {"id":"onb","name":"Onboarding","cats":["Novo cliente"]},
    {"id":"traf","name":"Tráfego","cats":["Subir campanha","Otimização","Verba / orçamento","Erro na conta de anúncios","Criativos","Relatório","Outros"]},
    {"id":"video","name":"Vídeo / Conteúdo","cats":["Roteiro","Gravação","Edição","Entrega de mídia","Design","Outros"]},
    {"id":"cs","name":"CS","cats":["Reunião com cliente","Planejamento mensal","Plano de ação","Transição de cliente","Cancelamento / retenção","Feedback / satisfação","Outros"]},
    {"id":"gest","name":"Gestão","cats":["Cobrança de gestor","Reunião de squad","Treinamento","Processos","Alinhamento operacional","Outros"]}
  ],
  "cols": [
    {"id":"todo","name":"A fazer"}, {"id":"today","name":"Hoje"},
    {"id":"doing","name":"Em andamento"}, {"id":"waiting","name":"Aguardando terceiros"},
    {"id":"done","name":"Concluído"}
  ],
  "onbCols": [
    {"id":"pagamento","name":"Aguardando pagamento"}, {"id":"grupo","name":"Grupo e equipe"},
    {"id":"contato","name":"Primeiro contato"}, {"id":"reuniao","name":"Reunião de onboarding"},
    {"id":"ativos","name":"Ativos e acessos"}, {"id":"interno","name":"Feedback e organização interna"},
    {"id":"insta","name":"Estruturação do Instagram"}, {"id":"aprovacao","name":"Aprovação"},
    {"id":"entregue","name":"Entregue ao operacional"}
  ]
}
$cfg$::jsonb);

create function private.quadro_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function private.quadro_set_updated_at();

create trigger board_config_set_updated_at
  before update on public.board_config
  for each row execute function private.quadro_set_updated_at();

commit;
