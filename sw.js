const base = self.registration.scope;
const prefijo = `galerias-offline:${base}:`;
const nombre = prefijo + 'local';
const aviso = new URL('offline.html', base).href;
const logo = new URL('assets/icons/pwa/galerias-180.png', base).href;
const recursosOffline = [logo, new URL('assets/css/pages/offline.css', base).href,
    new URL('assets/js/pages/offline/eventos.js', base).href];

const consulta = new URL('consulta.html', base);
const mensajes = {
    impresion: ['Nueva solicitud de habladores', 'Toca para revisar las solicitudes de impresión.'],
    tareas: ['Novedades en tus tareas', 'Toca para revisar tus tareas.'],
    transferencia: ['Nueva solicitud de mercancía', 'Toca para ver los pedidos de almacén.'],
    asignacion: ['Te asignaron un pedido', 'Toca para abrir Transferencias.'],
    prueba: ['Galerías', 'Las notificaciones funcionan en este dispositivo.']
};

async function yaSuena(ventanas, datos) {
    if (!['tareas','impresion'].includes(datos.tipo)) return false;
    const activa = ventanas.find(v => v.focused && v.visibilityState === 'visible');
    if (!activa) return false;
    return new Promise(resolve => {
        const canal = new MessageChannel();
        const fin = suena => { clearTimeout(timer); canal.port1.close(); resolve(suena); };
        const timer = setTimeout(() => fin(false), 150);
        canal.port1.onmessage = e => fin(e.data === true);
        try { activa.postMessage({ comprobarAlarma: datos.tipo, id: datos.evento }, [canal.port2]); }
        catch { fin(false); }
    });
}

self.addEventListener('push', evento => {
    const datos = evento.data?.json();
    if (!datos || !Object.hasOwn(mensajes, datos.tipo)) return;
    const { tipo } = datos;
    evento.waitUntil((async () => {
        const recibido = Date.now();
        const ventanas = await self.clients.matchAll({ type: 'window' });
        const silent = await yaSuena(ventanas, datos);
        const [titulo, body] = mensajes[tipo];
        await self.registration.showNotification(titulo, {
            body, icon: logo, tag: `hg-${tipo}-${datos.evento}`, data: { tipo },
            silent
        });
        const demora = recibido - datos.enviado;
        const medida = { recibido, demora: Number.isFinite(demora) && demora >= 0 ? demora : null,
            prueba: tipo === 'prueba' ? datos.evento : null };
        try {
            const cache = await caches.open('hg-entrega:' + base);
            await cache.put(base, Response.json(medida));
        } catch { /* El aviso ya se entregó aunque no haya almacenamiento. */ }
        for (const v of ventanas) v.postMessage({ entregaHG: medida });
    })());
});

self.addEventListener('notificationclick', evento => {
    evento.notification.close();
    const tipo = evento.notification.data?.tipo;
    if (!Object.hasOwn(mensajes, tipo)) return;
    evento.waitUntil((async () => {
        const ventanas = await self.clients.matchAll({ type: 'window' });
        const abierta = ventanas.find(v => new URL(v.url).pathname === consulta.pathname);
        if (abierta) {
            abierta.postMessage({ avisoHG: tipo });
            return abierta.focus();
        }
        return self.clients.openWindow(consulta.href + '?aviso=' + tipo);
    })());
});

self.addEventListener('install', evento => {
    evento.waitUntil(caches.open(nombre).then(cache => cache.addAll(
        [aviso, ...recursosOffline].map(url => new Request(url, { cache: 'reload' }))
    )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', evento => {
    evento.waitUntil((async () => {
        for (const clave of await caches.keys()) {
            if (clave.startsWith(prefijo) && clave !== nombre) await caches.delete(clave);
        }
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', evento => {
    const solicitud = evento.request;
    if (solicitud.method !== 'GET' || !solicitud.url.startsWith(base)) return;
    if (solicitud.mode === 'navigate') {
        evento.respondWith(fetch(solicitud, { cache: 'no-store' }).catch(() =>
            caches.match(aviso, { cacheName: nombre })));
    } else if (recursosOffline.includes(solicitud.url)) {
        evento.respondWith(caches.match(solicitud.url, { cacheName: nombre }).then(r => r || fetch(solicitud)));
    }
});
