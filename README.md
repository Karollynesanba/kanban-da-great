# Portal GREAT

O **Quadro Operacional** abre na página inicial e também em `/operacional/`. Os dados históricos do Kanban de Equipe ficam em tabelas próprias no Supabase.

As tarefas e os anexos do Quadro Operacional podem ser acessados e editados por qualquer visitante. As configurações de abas, colunas e equipe ficam disponíveis pela versão de administração do link. O portal sincroniza as mudanças em segundo plano enquanto a aba estiver visível.

## Preparar o Supabase

1. No painel do seu projeto Supabase, abra **SQL Editor** e selecione **New query**.
2. Em um banco sem o Kanban, execute **kanban-supabase.sql**. Se o Kanban já estiver instalado, mantenha o banco atual. Em uma instalação anterior à correção da gravação, aplique apenas **supabase/kanban-corrigir-gravacao.sql**.
3. Para instalar o Quadro Operacional, rode os arquivos numerados de **supabase/migrations/** em ordem, uma vez por projeto. Se já tiver aplicado algum deles, continue a partir do próximo.
4. Em **Authentication**, mantenha o cadastro público e o login anônimo desligados e o provedor **Email** habilitado para a conta técnica usada pelo servidor. O acesso ao quadro pelo navegador é direto.
5. Para a limpeza e a duplicação de arquivos, implante a Edge Function **attachment-worker** e configure o segredo seguindo **supabase/configuracao-manual.sql**. Use `GREAT_ATTACHMENT_WORKER_SECRET` como nome do segredo da função, com o mesmo valor registrado no Vault. Use pelo menos 32 caracteres aleatórios.

As tabelas de cartões e membros ficam no esquema `kanban_app`. As funções usadas pelo site só aceitam acesso pela função de servidor do Supabase (`service_role`).

## Abrir no computador

1. Abra a pasta do projeto no PowerShell e use Node.js 24.
2. Copie o arquivo de exemplo com `Copy-Item .env.example .env`. Preencha a URL, a chave secreta de servidor do Kanban e a chave publicável do Quadro Operacional. Mantenha o arquivo `.env` no computador ou no servidor.
3. Rode `npm install` e `npm run dev`. Abra `http://127.0.0.1:8787/`.

Para recuperar os dados do Kanban antigo, use **Exportar JSON** no arquivo HTML original e **Importar JSON** no site. Os registros do Quadro Operacional original estavam no banco que o HTML acessava no Claude. Para trazê-los, obtenha o export desse banco com `tasks` e `config/board` e `config/team`, além dos arquivos originais dos anexos. Os SQLs criam a estrutura e as configurações padrão.

O botão **Exportar HTML** baixa uma cópia editável no navegador. As alterações nessa cópia são locais e os arquivos dos anexos continuam disponíveis no quadro online.

Para conferir um export, rode `npm run importar -- export.json` ou `npm run importar -- export.html`. Em um Supabase de teste, acrescente `--aplicar` para gravar. Quando houver anexos, informe `--arquivos PASTA` e salve cada arquivo com o ID original como nome. `--configuracao` também aplica as abas e colunas exportadas. As tarefas com IDs já existentes são preservadas.

## Publicar na Vercel

1. Importe o repositório na Vercel. O arquivo `vercel.json` configura o build, a pasta publicada e os cabeçalhos de segurança.
2. Ative **Vercel Authentication → All Deployments** em **Deployment Protection** para restringir o acesso ao quadro e à API, inclusive em produção.
3. Em **Settings → Environment Variables**, mantenha `SUPABASE_URL` e `SUPABASE_SECRET_KEY` para **Production**. A configuração pública do Quadro fica em `operacional/supabase-public.json`. Se mudar de projeto, configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` para substituir a URL e a chave publicável.
4. Faça um deploy novo depois de salvar as variáveis. O endereço `/operacional/` abre o quadro diretamente. Preserve a versão de administração do link para quem gerencia abas, colunas e membros.
