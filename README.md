# Kanban de Equipe

## Preparar o Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor** e selecione **New query**.
2. Cole e execute todo o conteúdo de **kanban-supabase.sql**. Para conferir, rode separadamente `SELECT public.kanban_carregar();`. Em um projeto recém-configurado, o resultado tem revisão `0` e listas vazias.
3. Copie a URL do projeto pelo botão **Connect**. Em **Settings → API Keys**, copie uma chave de servidor com prefixo `sb_secret_`.

As tabelas de cartões e membros ficam no esquema `kanban_app`. As funções usadas pelo site só aceitam acesso pela função de servidor do Supabase (`service_role`).

## Abrir no computador

1. Abra a pasta do projeto no PowerShell e use Node.js 24.
2. Copie o arquivo de exemplo com `Copy-Item .env.example .env` e preencha `SUPABASE_URL` e `SUPABASE_SECRET_KEY` no arquivo `.env`. Mantenha esse arquivo no servidor ou no seu computador.
3. Rode `npm start` e abra `http://127.0.0.1:8787/`.

Para recuperar os dados do Kanban antigo, clique em **Exportar JSON** no arquivo HTML original. No site novo, clique em **Importar JSON** e selecione o arquivo exportado.

## Publicar na Vercel

1. Importe o repositório na Vercel. O arquivo `vercel.json` configura o build, a pasta publicada e os cabeçalhos de segurança.
2. Ative **Vercel Authentication → All Deployments** em **Deployment Protection** para restringir o acesso ao quadro e à API, inclusive em produção.
3. Em **Settings → Environment Variables**, cadastre `SUPABASE_URL` e `SUPABASE_SECRET_KEY` para **Production**. Use uma chave de servidor criada para o Kanban.
4. Faça um novo deploy depois de salvar as variáveis e abra o endereço da Vercel.
