(() => {
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    const registro = navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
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
    window.addEventListener('online', () => { revisarRed(); revisarSuscripcion(); });
    window.addEventListener('offline', revisarRed);
    window.addEventListener('pageshow', revisarRed);
    revisarRed();

    const cliente = typeof sb !== 'undefined' ? sb :
        typeof supabaseClient !== 'undefined' ? supabaseClient : null;
    const propietario = 'hg:push:' + new URL('./', location.href).pathname;
    navigator.serviceWorker.addEventListener?.('message', e => {
        const tipo = e.data?.comprobarAlarma;
        if (!tipo) return;
        const suena = tipo === 'impresion' ? window.hgSuenaImpresion : window.hgSuenaTarea;
        e.ports[0]?.postMessage(!!suena?.(e.data.id));
    });
    const preferencias = uid => propietario + ':' + uid;
    let actual = null, revision = 0;
    let limpieza = Promise.resolve();
    window.hgPushDispositivo = {
        listo: () => limpieza,
        guardar(uid, datos) {
            localStorage.setItem(propietario, uid);
            localStorage.setItem(preferencias(uid), JSON.stringify({ version:2, tareas: !!datos.tareas, impresion: !!datos.impresion, transferencias: !!datos.transferencias }));
        },
        olvidar(uid) {
            localStorage.removeItem(preferencias(uid));
            return this.borrar();
        },
        async suscribir(reg, clave, renovar=false) {
            const applicationServerKey = Uint8Array.from(atob(clave.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
            const sub = await reg.pushManager.getSubscription();
            const anterior = sub?.options?.applicationServerKey;
            const distinta = anterior && (anterior.byteLength !== applicationServerKey.length ||
                new Uint8Array(anterior).some((v,i)=>v!==applicationServerKey[i]));
            if (sub && !renovar && !distinta && (!sub.expirationTime || sub.expirationTime>Date.now())) return sub;
            if (sub) await sub.unsubscribe();
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
        },
        borrar() {
            localStorage.removeItem(propietario);
            limpieza = limpieza.then(async () => {
                const reg = await navigator.serviceWorker.getRegistration('./');
                if (reg && window.caches) await caches.delete('hg-entrega:' + reg.scope);
                const sub = await reg?.pushManager?.getSubscription();
                await sub?.unsubscribe();
                for (const aviso of await reg?.getNotifications?.() || []) {
                    if (aviso.tag.startsWith('hg-')) aviso.close();
                }
            }).catch(() => console.warn('No se pudo limpiar la suscripción local'));
            return limpieza;
        }
    };
    async function recuperar(uid, inicio) {
        const reg = await registro;
        if (!reg?.pushManager || inicio !== revision || window.Notification?.permission !== 'granted') return;
        const guardadas = JSON.parse(localStorage.getItem(preferencias(uid)) || 'null');
        let sub = await reg.pushManager.getSubscription();
        if (!sub && !guardadas) return;
        const vigente = () => inicio === revision && actual === uid;
        if (!vigente()) return;
        const { data, error } = await cliente.rpc('hg_push_dispositivo', { accion:'estado', suscripcion:sub?.toJSON() || {} });
        if (error || !vigente()) return;
        if (data.activo) {
            window.hgPushDispositivo.guardar(uid, data);
            if (!data.clave) return;
            const vigenteSub = await window.hgPushDispositivo.suscribir(reg,data.clave);
            if (vigenteSub.endpoint === sub?.endpoint) return;
            sub = vigenteSub;
        }
        // El permiso del navegador por sí solo no autoriza a otra cuenta.
        const opciones = data.activo ? {...data,version:2} : guardadas;
        if (!opciones || !data.clave || !vigente()) return;
        const perfil = await cliente.from('perfiles').select('rol').eq('id', uid).maybeSingle();
        if (!vigente() || perfil.error || !perfil.data) return;
        const rol = perfil.data.rol;
        if (!data.activo) sub = await window.hgPushDispositivo.suscribir(reg, data.clave, !!sub);
        if (!vigente() || !localStorage.getItem(preferencias(uid))) return;
        const respuesta = await cliente.rpc('hg_push_dispositivo', {
            accion:'guardar', suscripcion:sub.toJSON(),
            tareas:(opciones.tareas || (!opciones.version && opciones.transferencias)) && ['admin','empleado','supervisor'].includes(rol),
            impresion:opciones.impresion && rol === 'admin',
            ...(opciones.transferencias ? {transferencias:true} : {})
        });
        if (vigente() && respuesta.data?.activo) window.hgPushDispositivo.guardar(uid, respuesta.data);
    }
    function revisarSuscripcion() {
        if (!actual || !navigator.onLine) return;
        const uid = actual, inicio = revision;
        limpieza = limpieza.then(() => recuperar(uid, inicio)).catch(() => console.warn('No se pudo restaurar Push'));
    }
    cliente?.auth?.onAuthStateChange((evento, sesion) => {
        const uid = sesion?.user?.id || null;
        if (uid === actual && evento !== 'SIGNED_OUT') return;
        actual = uid;
        revision++;
        const anterior = localStorage.getItem(propietario);
        if (anterior && (evento === 'SIGNED_OUT' || (uid && anterior !== uid))) {
            window.hgPushDispositivo.borrar();
        }
        if (uid) revisarSuscripcion();
    });

    const enlace = document.getElementById('instalarApp');
    if (enlace && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
        enlace.hidden = false;
        window.addEventListener('appinstalled', () => { enlace.hidden = true; });
    }
})();
