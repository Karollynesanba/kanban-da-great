-- Execute o arquivo inteiro no SQL Editor do mesmo projeto Supabase.
-- Este script substitui apenas a função de gravação.
BEGIN;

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

REVOKE EXECUTE ON FUNCTION public.kanban_salvar(bigint, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kanban_salvar(bigint, jsonb, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
