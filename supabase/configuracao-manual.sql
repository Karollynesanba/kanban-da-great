-- Execute os cinco arquivos numerados em ordem no SQL Editor ou com supabase db push.
-- Em Authentication, desative Allow new users to sign up e Allow anonymous sign-ins.
-- Convide cada pessoa em Authentication > Users. Cada convite gera um perfil leitor.

-- Primeira conta editora. Troque o e-mail e execute depois que o convite existir.
-- update public.profiles set role = 'editor'
-- where lower(email) = lower('primeira.conta@exemplo.com')
-- returning id, nome, email, role;

-- Para as próximas contas, repita o UPDATE com o e-mail correspondente
-- e confira se o retorno contém exatamente o perfil que você esperava.

-- Para vincular a conta e a pessoa cadastrada no quadro, informe os dois UUIDs.
-- update public.team_members set user_id = 'UUID-DO-PERFIL'
-- where id = 'UUID-DA-PESSOA' and ativo returning id, nome, user_id;

-- Após implantar attachment-worker, cadastre o endereço e o mesmo segredo
-- definido no ambiente da Edge Function. Execute uma vez por projeto.
-- A função valida o cabeçalho X-Great-Worker-Secret antes de chamar as RPCs
-- administrativas com a chave interna service_role do ambiente do servidor.
-- A validação JWT do gateway fica desabilitada para esta função.
-- select vault.create_secret('https://SEU-PROJECT-REF.supabase.co', 'great_project_url');
-- select vault.create_secret('SEGREDO-ALEATORIO-DO-WORKER', 'great_attachment_worker_secret');

-- Fluxo de upload da aplicação.
-- 1. Gere o UUID do anexo e insira em task_attachments com storage_path igual ao UUID.
-- 2. Envie ao bucket 'anexos' nesse caminho com o MIME correto e sem sobrescrever.
-- 3. Defina pronto=true ao confirmar o upload. Em falha, remova os metadados.
-- A remoção do registro dispara a limpeza física pelo worker.

-- Conferir o fuso e os agendamentos.
-- select current_setting('cron.timezone', true) as fuso_do_cron;
-- select jobname, schedule, active from cron.job where jobname like 'great-%';

-- Testar a recorrência manualmente no ambiente de homologação.
-- select public.gerar_recorrencias();

-- Diagnosticar falhas da fila. Após corrigir a causa, reenfileire pelo id.
-- select id, operacao, tentativas, ultimo_erro, executar_em
-- from private.attachment_jobs where ultimo_erro is not null order by id;
-- update private.attachment_jobs
-- set tentativas = 0, executar_em = now(), ultimo_erro = null
-- where id = 123 and tentativas >= 5 and reservado_ate is null;

-- Para o backup JSON, o frontend chama a RPC exportar_quadro como editor.
-- O JSON guarda tarefas, equipe, configuração, comentários e metadados de anexos.
-- Faça uma cópia separada dos arquivos do bucket para preservar seu conteúdo.
