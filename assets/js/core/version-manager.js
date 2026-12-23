// El marcador se inserta al construir el artefacto de Pages. Live Server queda en modo local.
(() => {
    'use strict';
    const meta = document.querySelector('meta[name="hg-version"]');
    const actual = meta?.content;
    const numero = Number(meta?.dataset.build);
    if (!/^[a-f0-9]{40}$/.test(actual) || !Number.isSafeInteger(numero) || numero <= 0) return;

    const intervalo = 15 * 60_000;
    const pausa = 90_000;
    const llave = 'hg:actualizacion:' + location.pathname;
    let actividad = Date.now(), proxima = 0, destino = null, comprobando = false, recargando = false;
    const tocar = () => { actividad = Date.now(); };
    function seguro() {
        return !document.hidden && navigator.onLine !== false && !recargando &&
            Date.now() - actividad >= pausa && window.hgConsultaPuedeActualizar?.() === true;
    }
    async function obtener(url) {
        const control = new AbortController();
        const timer = setTimeout(() => control.abort(), 10000);
        try {
            const r = await fetch(url, { cache:'no-store', credentials:'omit', redirect:'error', signal:control.signal });
            if (!r.ok) throw Error('Publicación no disponible');
            return await r.text();
        } finally { clearTimeout(timer); }
    }
    async function revisar() {
        if (document.hidden || navigator.onLine === false || comprobando || recargando) return;
        comprobando = true;
        try {
            if (Date.now() >= proxima) {
                destino = null;
                proxima = Date.now() + intervalo;
                const version = JSON.parse(await obtener(`version.json?t=${Date.now()}`));
                if (Number.isSafeInteger(version.numero) && version.numero > numero &&
                    /^[a-f0-9]{40}$/.test(version.sha) && version.sha !== actual) destino = version;
            }
            if (!destino || !seguro()) return;
            const objetivo = destino;
            destino = null;
            if (sessionStorage.getItem(llave) === objetivo.sha) return;
            const url = new URL(location.href);
            url.searchParams.set('hg_build', objetivo.sha);
            // Confirmar que el HTML ya corresponde a la versión anunciada por el CDN.
            const html = await obtener(url);
            if (!html.includes(`name="hg-version" content="${objetivo.sha}" data-build="${objetivo.numero}"`)) return;
            if (!seguro()) { destino = objetivo; return; }
            sessionStorage.setItem(llave, objetivo.sha);
            recargando = true;
            location.replace(url.href);
        } catch (_) { /* Sin conexión o recurso incompleto: conservar la página actual. */ }
        finally { comprobando = false; }
    }
    for (const tipo of ['pointerdown','keydown','input','scroll','touchstart']) {
        window.addEventListener(tipo, tocar, {capture:true, passive:true});
    }
    document.addEventListener('visibilitychange', () => { tocar(); if (!document.hidden) revisar(); });
    window.addEventListener('online', () => { proxima = 0; revisar(); });
    window.addEventListener('pageshow', revisar);
    setInterval(revisar, 15000);
    revisar();
})();
