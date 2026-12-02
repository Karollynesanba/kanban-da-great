-- Execute o arquivo inteiro no SQL Editor do seu projeto Supabase.
BEGIN;

CREATE SCHEMA IF NOT EXISTS kanban_app;
REVOKE ALL ON SCHEMA kanban_app FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA kanban_app TO service_role;

CREATE TABLE IF NOT EXISTS kanban_app.quadro (
  id integer PRIMARY KEY CHECK (id = 1),
  revisao bigint NOT NULL DEFAULT 0 CHECK (revisao >= 0)
);

CREATE TABLE IF NOT EXISTS kanban_app.membros (
  nome text PRIMARY KEY CHECK (btrim(nome) <> '' AND nome <> '__none'),
  ordem bigint NOT NULL UNIQUE CHECK (ordem > 0)
);

CREATE TABLE IF NOT EXISTS kanban_app.cartoes (
  id text PRIMARY KEY CHECK (id <> ''),
  secao text NOT NULL,
  coluna text NOT NULL,
  titulo text NOT NULL,
  descricao text NOT NULL,
  responsavel text REFERENCES kanban_app.membros (nome),
  prazo date,
  ordem bigint NOT NULL UNIQUE CHECK (ordem > 0),
  CHECK (
    (secao IN ('op', 'mkt', 'jur', 'fin') AND coluna IN ('backlog', 'atend', 'pend', 'solv'))
    OR (secao = 'com' AND coluna IN ('backlog', 'neg', 'pend', 'fech'))
  )
);

INSERT INTO kanban_app.quadro (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE kanban_app.quadro ENABLE ROW LEVEL SECURITY;
ALTER TABLE kanban_app.membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE kanban_app.cartoes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA kanban_app FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON kanban_app.quadro TO service_role;
GRANT SELECT, INSERT, DELETE ON kanban_app.membros, kanban_app.cartoes TO service_role;

CREATE OR REPLACE FUNCTION public.kanban_carregar()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'revision', q.revisao,
    'members', COALESCE(
      (SELECT jsonb_agg(m.nome ORDER BY m.ordem) FROM kanban_app.membros AS m),
      '[]'::jsonb
    ),
    'cards', COALESCE(
      (SELECT jsonb_agg(jsonb_build_object(
        'id', c.id,
        'sec', c.secao,
        'col', c.coluna,
        'title', c.titulo,
        'desc', c.descricao,
        'owner', COALESCE(c.responsavel, ''),
        'due', COALESCE(to_char(c.prazo, 'YYYY-MM-DD'), '')
      ) ORDER BY c.ordem) FROM kanban_app.cartoes AS c),
      '[]'::jsonb
    )
  )
  FROM kanban_app.quadro AS q
  WHERE q.id = 1;
$$;

CREATE OR REPLACE FUNCTION public.kanban_salvar(
  p_revision bigint, p_members jsonb, p_cards jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  nova_revisao bigint;
BEGIN
  UPDATE kanban_app.quadro
  SET revisao = revisao + 1
  WHERE id = 1 AND revisao = p_revision
  RETURNING revisao INTO nova_revisao;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  DELETE FROM kanban_app.cartoes WHERE ordem > 0;
  DELETE FROM kanban_app.membros WHERE ordem > 0;

  INSERT INTO kanban_app.membros (nome, ordem)
  SELECT item.nome, item.pos
  FROM jsonb_array_elements_text(p_members) WITH ORDINALITY AS item(nome, pos);

  INSERT INTO kanban_app.cartoes (id, secao, coluna, titulo, descricao, responsavel, prazo, ordem)
  SELECT item.card->>'id', item.card->>'sec', item.card->>'col',
         item.card->>'title', item.card->>'desc',
         NULLIF(item.card->>'owner', ''), NULLIF(item.card->>'due', '')::date, item.pos
  FROM jsonb_array_elements(p_cards) WITH ORDINALITY AS item(card, pos);

  RETURN jsonb_build_object('revision', nova_revisao, 'members', p_members, 'cards', p_cards);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.kanban_carregar() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.kanban_salvar(bigint, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kanban_carregar() TO service_role;
GRANT EXECUTE ON FUNCTION public.kanban_salvar(bigint, jsonb, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;

-- Para conferir a instalação, execute separadamente:
-- SELECT public.kanban_carregar();
