# Portal GREAT

Um site com o **Kanban de Equipe** na página inicial e o **Quadro Operacional** em /operacional/. Use o menu para alternar entre os módulos. Ambos podem usar o mesmo projeto Supabase. Cada quadro tem suas próprias tabelas.

## Preparar o Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor** e selecione **New query**.
2. Em um banco sem o Kanban, execute **kanban-supabase.sql**. Se o Kanban já estiver instalado, mantenha o banco atual. Em uma instalação anterior à correção da gravação, aplique apenas **supabase/kanban-corrigir-gravacao.sql**.
3. Para instalar o Quadro Operacional, rode os cinco arquivos numerados de **supabase/migrations/** em ordem, uma vez por projeto. Se já tiver aplicado algum deles, continue a partir do próximo.
4. Em **Authentication**, desative cadastro público e login anônimo, autorize o endereço de redirecionamento do Quadro e convide os usuários pelo e-mail. Use **supabase/configuracao-manual.sql** para definir quem será editor.
5. Para a limpeza e a duplicação de arquivos, implante a Edge Function **attachment-worker** e configure o segredo seguindo **supabase/configuracao-manual.sql**. Use `GREAT_ATTACHMENT_WORKER_SECRET` como nome do segredo da função, com o mesmo valor registrado no Vault. Use pelo menos 32 caracteres aleatórios.

As tabelas de cartões e membros ficam no esquema `kanban_app`. As funções usadas pelo site só aceitam acesso pela função de servidor do Supabase (`service_role`).

## Abrir no computador

1. Abra a pasta do projeto no PowerShell e use Node.js 24.
2. Copie o arquivo de exemplo com `Copy-Item .env.example .env`. Preencha a URL, a chave secreta de servidor do Kanban e a chave publicável do Quadro Operacional. Mantenha o arquivo `.env` no computador ou no servidor.
3. Rode `npm install` e `npm run dev`. Abra `http://127.0.0.1:8787/`.

Para recuperar os dados do Kanban antigo, use **Exportar JSON** no arquivo HTML original e **Importar JSON** no site. Os registros do Quadro Operacional original estavam no banco que o HTML acessava no Claude. Para trazê-los, obtenha o export desse banco com `tasks` e `config/board` e `config/team`, além dos arquivos originais dos anexos. Os SQLs criam a estrutura e as configurações padrão.

Para conferir o export, rode `npm run importar -- export.json`. Em um Supabase de teste, acrescente `--aplicar` para gravar. Quando houver anexos, informe `--arquivos PASTA` e salve cada arquivo com o ID original como nome. `--configuracao` também aplica as abas e colunas exportadas. As tarefas com IDs já existentes são preservadas.

## Publicar na Vercel

1. Importe o repositório na Vercel. O arquivo `vercel.json` configura o build, a pasta publicada e os cabeçalhos de segurança.
2. Ative **Vercel Authentication → All Deployments** em **Deployment Protection** para restringir o acesso ao quadro e à API, inclusive em produção.
3. Em **Settings → Environment Variables**, mantenha `SUPABASE_URL` e `SUPABASE_SECRET_KEY` para **Production**. Para o login do Quadro Operacional, adicione `VITE_SUPABASE_ANON_KEY` com a chave publicável do Supabase. Use `VITE_SUPABASE_URL` se o Quadro estiver em outro projeto. Essas variáveis `VITE_` mantêm os nomes definidos na configuração anterior.
4. Autorize `https://SEU-SITE/operacional/` em **Supabase → Authentication → URL Configuration → Redirect URLs**. Depois de salvar as variáveis na Vercel, faça um novo deploy.
