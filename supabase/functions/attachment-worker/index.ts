import { createClient } from 'npm:@supabase/supabase-js@2';

interface Job {
  id: number;
  operacao: 'copiar' | 'excluir';
  storage_path: string;
  origem_path: string | null;
  reserva: string;
  destino_existe: boolean;
}

async function matchesSecret(header: string | null, secret: string) {
  if (!header || header.length > 500 || secret.length < 32) return false;
  const encode = (value: string) => new TextEncoder().encode(value);
  const [actual, expected] = await Promise.all([header, secret].map(value =>
    crypto.subtle.digest('SHA-256', encode(value)).then(result => new Uint8Array(result))));
  let difference = 0;
  for (let i = 0; i < expected.length; i += 1) difference |= expected[i] ^ actual[i];
  return difference === 0;
}

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const secret = Deno.env.get('GREAT_ATTACHMENT_WORKER_SECRET') ?? '';
  if (!await matchesSecret(request.headers.get('X-Great-Worker-Secret'), secret)) {
    return new Response(null, { status: 401 });
  }
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return Response.json({ error: 'Configuração do worker ausente.' }, { status: 503 });

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const storage = client.storage.from('anexos');
  const reserved = await client.rpc('reservar_jobs_anexos', { p_limite: 5 });
  if (reserved.error) return Response.json({ error: 'Falha ao consultar a fila.' }, { status: 503 });

  const outcomes = [];
  for (const job of reserved.data as Job[]) {
    let failure = null;
    try {
      if (job.operacao === 'excluir') {
        const { error } = await storage.remove([job.storage_path]);
        if (error) throw error;
      } else if (job.destino_existe) {
        if (!job.origem_path) throw new Error('Job sem objeto de origem.');
        const { error } = await storage.copy(job.origem_path, job.storage_path);
        if (error) {
          const destination = await storage.exists(job.storage_path);
          if (!destination.data || destination.error) throw error;
        }
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : 'Falha no Storage.';
    }
    const completion = await client.rpc('concluir_job_anexo', {
      p_id: job.id, p_reserva: job.reserva, p_erro: failure
    });
    outcomes.push(!failure && !completion.error && completion.data === true);
  }
  return Response.json({ processados: outcomes.length, concluidos: outcomes.filter(Boolean).length });
});
