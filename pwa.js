(() => {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .catch(error => console.warn('No se pudo registrar Galerías', error));

    // Mantener el formulario abierto cuando se interrumpe la red.
    const aviso = document.createElement('div');
    aviso.setAttribute('role', 'status');
    aviso.style.cssText = 'position:fixed;inset:env(safe-area-inset-top,0px) 0 auto;z-index:2147483647;padding:10px 16px;background:#14532d;color:white;text-align:center;font:600 15px/1.4 system-ui;pointer-events:none';
    aviso.textContent = 'Conexión perdida. Comprueba la conexión a Internet de tu dispositivo.';
    function revisarRed() {
        if (navigator.onLine) aviso.remove();
        else document.body.append(aviso);
    }
    window.addEventListener('online', revisarRed);
    window.addEventListener('offline', revisarRed);
    window.addEventListener('pageshow', revisarRed);
    revisarRed();

    const cliente = typeof sb !== 'undefined' ? sb :
        typeof supabaseClient !== 'undefined' ? supabaseClient : null;
    const propietario = 'hg:push:' + new URL('./', location.href).pathname;
    let limpieza = Promise.resolve();
    window.hgPushDispositivo = {
        listo: () => limpieza,
        guardar: uid => localStorage.setItem(propietario, uid),
        borrar() {
            localStorage.removeItem(propietario);
            limpieza = limpieza.then(async () => {
                const reg = await navigator.serviceWorker.getRegistration('./');
                const sub = await reg?.pushManager?.getSubscription();
                await sub?.unsubscribe();
                for (const aviso of await reg?.getNotifications?.() || []) {
                    if (aviso.tag.startsWith('hg-')) aviso.close();
                }
            }).catch(() => console.warn('No se pudo limpiar la suscripción local'));
            return limpieza;
        }
    };
    cliente?.auth?.onAuthStateChange((evento, sesion) => {
        const anterior = localStorage.getItem(propietario);
        if (anterior && (evento === 'SIGNED_OUT' || (sesion && anterior !== sesion.user.id))) {
            window.hgPushDispositivo.borrar();
        }
    });

    const enlace = document.getElementById('instalarApp');
    if (enlace && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
        enlace.hidden = false;
        window.addEventListener('appinstalled', () => { enlace.hidden = true; });
    }
})();
