import webpush from 'npm:web-push@3.6.7';
import { timingSafeEqual } from 'node:crypto';

function secret(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta ${name}`);
  return value;
}

const token = new TextEncoder().encode(secret('HG_PUSH_TOKEN'));
const vapidDetails = {
  subject: secret('VAPID_SUBJECT'),
  publicKey: secret('VAPID_PUBLIC'),
  privateKey: secret('VAPID_PRIVATE'),
};
const key = secret('SUPABASE_SERVICE_ROLE_KEY');
const base = secret('SUPABASE_URL') + '/rest/v1/rpc/';

async function rpc(name: string, args: Record<string,string>) {
  const r = await fetch(base + name, {
    method: 'POST', body: JSON.stringify(args), signal: AbortSignal.timeout(5000),
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r;
}

type Destino = { id: string; suscripcion: { endpoint: string; keys: { auth: string; p256dh: string } } };

async function enviar({ id, suscripcion }: Destino, payload: string) {
  const url = new URL(suscripcion.endpoint);
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname)) {
    throw new Error('Proveedor no admitido');
  }
  const req = webpush.generateRequestDetails(suscripcion, payload, { vapidDetails, TTL: 300, urgency: 'high' });
  for (let intento = 0; intento < 2; intento++) {
    let r: Response;
    try {
      r = await fetch(url, {
        method: 'POST', headers: req.headers, body: req.body, redirect: 'error', signal: AbortSignal.timeout(4000),
      });
    } catch (error) {
      if (intento) throw error;
      await new Promise(resolve => setTimeout(resolve, 500));
      continue;
    }
    await r.body?.cancel();
    if (r.ok) return 'aceptado';
    if (r.status === 404 || r.status === 410) {
      await rpc('hg_push_caducado', { dispositivo: id });
      return 'caducado';
    }
    const espera = Number(r.headers.get('Retry-After') ?? '0.5');
    if (intento || ![408,429,500,502,503,504].includes(r.status) || !(espera >= 0 && espera <= 1)) {
      throw new Error(`Push: ${r.status}`);
    }
    await new Promise(resolve => setTimeout(resolve, espera * 1000));
  }
}

Deno.serve(async request => {
  const received = new TextEncoder().encode(request.headers.get('x-hg-token') || '');
  if (request.method !== 'POST' || token.length < 32 || token.length !== received.length || !timingSafeEqual(token, received)) {
    return new Response(null, { status: 403 });
  }
  try {
    const { tipo, evento } = await request.json();
    const transferencia = tipo === 'transferencia' || tipo === 'asignacion';
    if ((!transferencia && !['impresion','tareas','prueba'].includes(tipo)) || typeof evento !== 'string' || !evento) {
      return new Response(null, { status: 400 });
    }
    const destinos: Destino[] = await (await rpc(transferencia ? 'hg_transfer_destinos' : 'hg_push_destinos', { tipo, evento })).json();
    const payload = JSON.stringify({ tipo, evento, enviado: Date.now() });
    const resultados = await Promise.allSettled(destinos.map(d => enviar(d, payload)));
    const errores = resultados.filter(r => r.status === 'rejected');
    const caducados = resultados.filter(r => r.status === 'fulfilled' && r.value === 'caducado').length;
    const resumen = { total: destinos.length, fallos: errores.length, caducados };
    console.info('Push', tipo, resumen);
    for (const error of errores) {
      const motivo = String(error.reason?.message);
      console.error(tipo, /^Push: \d{3}$|^Proveedor no admitido$/.test(motivo) ? motivo : 'Error de red o suscripción');
    }
    return Response.json(resumen, { status: errores.length ? 502 : 200 });
  } catch (error) {
    const motivo = error instanceof Error ? error.message : '';
    console.error('No se pudo procesar el evento Push', /^hg_\w+: \d{3}$/.test(motivo) ? motivo : '');
    return new Response(null, { status: 500 });
  }
});
