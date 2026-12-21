// Preferencias de Mi cuenta. La clave privada VAPID sólo existe en la función de envío.
(() => {
    const panel = $('pushPanel'), opciones = $('pushOpciones'), cambiar = $('pushCambiar');
    const tareas = $('pushTareas'), impresion = $('pushImpresion'), prueba = $('pushPrueba');
    const dispositivo = window.hgPushDispositivo;
    const transferencias = $('pushTransferencias');
    let estado, registro, suscripcion, ocupado = false;
    let pendiente = new URL(location.href).searchParams.get('aviso');

    function abrirPendiente() {
        if (!user || !pendiente) return;
        const tipo = pendiente;
        pendiente = null;
        const url = new URL(location.href);
        url.searchParams.delete('aviso');
        history.replaceState(history.state, '', url);
        if (tipo === 'tareas' && canFeatures()) selectTab('tasks');
        if (tipo === 'impresion' && isAdmin) $('hgTickets')?.click();
        if (tipo === 'transferencia' || tipo === 'asignacion') window.hgTransfer?.abrir();
        if (tipo === 'prueba') selectTab('me');
    }
    navigator.serviceWorker?.addEventListener('message', e => {
        if (e.data?.entregaHG && user) mostrarEntrega(e.data.entregaHG);
        if (!e.data?.avisoHG) return;
        pendiente = e.data.avisoHG;
        abrirPendiente();
    });

    function texto(elemento, clave) {
        elemento.dataset.i18n = clave;
        elemento.textContent = t(clave);
    }
    function mostrarEntrega(medida) {
        $('pushUltimo').textContent = medida ? new Date(medida.recibido).toLocaleString() : '—';
        $('pushDemora').textContent = medida?.demora != null ? (medida.demora / 1000).toFixed(1) + ' s' : '—';
    }
    async function diagnostico() {
        const inicio = epoch;
        const permiso = window.Notification?.permission;
        if (permiso) texto($('pushPermiso'), { granted:'pushGranted', denied:'pushBlocked', default:'pushDefault' }[permiso]);
        else $('pushPermiso').textContent = '—';
        texto($('pushLocal'), suscripcion ? 'pushYes' : 'pushNo');
        if (estado) texto($('pushRemoto'), estado.activo ? 'pushYes' : 'pushNo');
        else { delete $('pushRemoto').dataset.i18n; $('pushRemoto').textContent = '—'; }
        mostrarEntrega(null);
        if (!registro || !window.caches) return;
        try {
            const r = await caches.match(registro.scope, { cacheName:'hg-entrega:' + registro.scope });
            const datos = await r?.json();
            if (inicio === epoch) mostrarEntrega(datos);
        } catch {}
    }
    $('pushDiagnostico').ontoggle = diagnostico;
    function mostrar(mensaje) {
        if ($('pushDiagnostico').open) diagnostico();
        const activo = !!estado?.activo;
        const denegado = window.Notification?.permission === 'denied';
        opciones.hidden = !activo || denegado;
        tareas.checked = activo && canFeatures() && estado.tareas;
        impresion.checked = activo && isAdmin && estado.impresion;
        transferencias.checked = activo && estado.transferencias;
        transferencias.disabled = ocupado;
        $('pushFilaImpresion').hidden = !isAdmin;
        $('pushFilaTareas').hidden = !canFeatures();
        cambiar.hidden = denegado || mensaje === 'pushUnsupported' || mensaje === 'pushUnavailable';
        cambiar.classList.toggle('ghost', activo);
        prueba.classList.toggle('ghost', !activo);
        texto(cambiar, !estado ? 'pushRetry' : activo ? 'pushOff' : 'pushOn');
        texto($('pushEstado'), denegado ? 'pushDenied' : mensaje || (activo ? 'pushActive' : 'pushInactive'));
        for (const el of [cambiar, tareas, impresion, prueba]) el.disabled = ocupado;
    }
    async function ejecutar(accion) {
        if (!user || ocupado) return;
        panel.hidden = false;
        if (!dispositivo || !window.PushManager || !window.Notification) return mostrar('pushUnsupported');
        const inicio = epoch;
        const activar = accion === 'guardar' && !estado?.activo;
        const preferencias = {
            tareas: canFeatures() && (activar || tareas.checked),
            impresion: isAdmin && (activar || impresion.checked),
            ...(window.hgTransfer?.preparar ? {transferencias: activar || transferencias.checked} : {})
        };
        ocupado = true;
        let mensaje;
        try {
            for (const el of [cambiar, tareas, impresion, transferencias, prueba]) el.disabled = true;
            if (activar && await Notification.requestPermission() !== 'granted') return;
            await dispositivo.listo();
            if (inicio !== epoch) return;
            if (accion === 'estado') {
                estado = null;
                opciones.hidden = cambiar.hidden = true;
                texto($('pushEstado'), 'loading');
                registro = await navigator.serviceWorker.getRegistration('./');
                if (!registro?.pushManager) throw Error('Registro no disponible');
                suscripcion = await registro.pushManager.getSubscription();
            } else if (activar) {
                suscripcion = await dispositivo.suscribir(registro, estado.clave);
            }
            if (inicio !== epoch) return;
            const { data, error } = await sb.rpc('hg_push_dispositivo', {
                accion, suscripcion: suscripcion?.toJSON() || {}, ...preferencias
            });
            if (inicio !== epoch) return;
            if (error) {
                if (error.code === 'PGRST202') { mensaje = 'pushUnavailable'; return; }
                throw error;
            }
            if (accion === 'borrar') {
                estado = { activo:false, clave:estado.clave };
                suscripcion = null;
                await dispositivo.olvidar(user.id);
            } else {
                estado = data;
                if (estado.activo) dispositivo.guardar(user.id, estado);
                if (!estado.clave) mensaje = 'pushUnavailable';
                else if (accion === 'prueba') mensaje = 'pushSent';
            }
        } catch {
            mensaje = accion === 'prueba' ? 'pushFail' : 'pushError';
        } finally {
            if (inicio === epoch) {
                ocupado = false;
                mostrar(mensaje);
            }
        }
    }
    cambiar.onclick = () => ejecutar(!estado ? 'estado' : estado.activo ? 'borrar' : 'guardar');
    tareas.onchange = impresion.onchange = transferencias.onchange = () => ejecutar('guardar');
    prueba.onclick = () => ejecutar('prueba');
    window.hgAvisos = {
        abrirPendiente, cargar: () => ejecutar('estado'),
        limpiar() {
            estado = registro = suscripcion = pendiente = null;
            ocupado = false;
            $('pushDiagnostico').open = false;
            panel.hidden = opciones.hidden = cambiar.hidden = true;
        }
    };
    abrirPendiente();
})();
