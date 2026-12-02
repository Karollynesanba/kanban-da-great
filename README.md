# Kanban de Equipe

## Preparar o Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor** e selecione **New query**.
2. Cole e execute todo o conteúdo de **kanban-supabase.sql**. Para conferir, rode separadamente `SELECT public.kanban_carregar();`. Em um projeto recém-configurado, o resultado tem revisão `0` e listas vazias.
3. Copie a URL do projeto pelo botão **Connect**. Em **Settings → API Keys**, copie uma chave de servidor com prefixo `sb_secret_`.

As tabelas de cartões e membros ficam no esquema `kanban_app`. As funções usadas pelo site só aceitam acesso pela função de servidor do Supabase (`service_role`).

## Abrir no computador

1. Extraia o ZIP e abra a pasta extraída no PowerShell. Use Node.js 24 ou mais recente.
2. Copie o arquivo de exemplo com `Copy-Item .env.example .env` e preencha `SUPABASE_URL` e `SUPABASE_SECRET_KEY` no arquivo `.env`. Mantenha esse arquivo no servidor ou no seu computador.
3. Rode `npm start` e abra `http://127.0.0.1:8787/`.

Para recuperar os dados do Kanban antigo, clique em **Exportar JSON** no arquivo HTML original. No site novo, clique em **Importar JSON** e selecione o arquivo exportado.

O servidor local aceita conexões do próprio computador. Em uma hospedagem, use acesso privado para que só pessoas autorizadas possam abrir e editar o quadro. Configure a chave no gerenciador de segredos da hospedagem.
