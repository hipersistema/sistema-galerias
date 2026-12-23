        let registros = [];
        let filtroEstadoActual = 'todos';
        let filtroStockActual = 'todos';
        let itemSeleccionadoActual = null;
        let sortDirections = {};
        let timeoutBusqueda = null;
        let guardando = false;
        let ultimoAutocompletado = '';

        let paginaActual = 1;
        const registrosPorPagina = 100;

        let callbackClaveExito = null;

        const $ = id => document.getElementById(id);
        const hoyISO = () => new Date().toISOString().substring(0, 10);
        const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

        $('fechaRecepcion').value = hoyISO();

        /* ============ STOCK REAL (MySQL -> Supabase) ============
           Un script en la PC del supermercado copia el stock de NewPosline a la
           tabla "stock_real" de Supabase cada pocos minutos. La web solo LEE esa
           tabla con la sesión del usuario. Si falla, solo esa celda muestra "—". */
        const cacheStock = new Map();          // codigo -> { inv: [...] | null, t: timestamp }
        const STOCK_REINTENTO = 60 * 1000;
        let stockSeq = 0;
        let ultimaMuestra = [];
        let syncInfoT = 0, syncMasiva = 0, cargaMasiva = null, filtroSeq = 0;
        let exportandoStock = false, reintentarStock = 0, marcaEnCurso = null;

        const fmtStock = n => {
            const v = Number(n) || 0;
            return Number.isInteger(v) ? String(v) : v.toFixed(2);
        };
        const claseStock = n => n > 0 ? 'pos' : n < 0 ? 'neg' : 'cero';

        // El ID de MySQL (itemID) corresponde al código interno del artículo
        function codigoStock(item) {
            const c = String((item && item.codInterno) || '').trim();
            return (c && c !== 'S/C') ? c : '';
        }

        function resumenStockItem(item) {
            const cod = codigoStock(item);
            if (!cod) return null;
            const entry = cacheStock.get(cod);
            if (!entry || !Array.isArray(entry.inv) || !entry.inv.length) return null;

            let piso = 0;
            let deposito = 0;
            let tienePiso = false;
            let tieneDeposito = false;
            let total = 0;
            let tieneNegativoAlmacen = false;

            entry.inv.forEach(r => {
                const q = Number(r.cantidad) || 0;
                total += q;
                if (q < 0) tieneNegativoAlmacen = true;

                const nombre = String(r.almacen || '').toLowerCase();
                const wid = String(r.warehouseID ?? '').trim();

                if (nombre.includes('piso') || nombre.includes('venta') || wid === '1') {
                    piso += q;
                    tienePiso = true;
                } else if (nombre.includes('depos') || nombre.includes('depós') || nombre.includes('almac') || wid === '2') {
                    deposito += q;
                    tieneDeposito = true;
                }
            });

            // Si no se identificó por nombre/ID pero hay 2 almacenes, asume el primero como piso y el segundo como depósito
            if (!tienePiso && !tieneDeposito && entry.inv.length >= 2) {
                piso = Number(entry.inv[0].cantidad) || 0;
                deposito = Number(entry.inv[1].cantidad) || 0;
                tienePiso = true;
                tieneDeposito = true;
            } else if (!tienePiso && !tieneDeposito && entry.inv.length === 1) {
                piso = Number(entry.inv[0].cantidad) || 0;
                tienePiso = true;
            }

            return {
                cod,
                total,
                piso,
                deposito,
                tienePiso,
                tieneDeposito,
                tieneNegativo: total < 0 || tieneNegativoAlmacen
            };
        }

        function coincideFiltroStock(item) {
            if (filtroStockActual === 'todos') return true;

            const info = resumenStockItem(item);
            if (!info) return false;
            if (filtroStockActual === 'con_stock') return info.total > 0;
            if (filtroStockActual === 'sin_stock') return info.total <= 0;

            const estadoVenc = calcularEstado(item.fechaVencimiento).status;
            const noVencido = estadoVenc !== 'vencido';

            if (filtroStockActual === 'negativos') {
                return info.tieneNegativo;
            }
            if (filtroStockActual === 'piso_cero') {
                return info.tienePiso && info.piso <= 0;
            }
            if (filtroStockActual === 'deposito_cero') {
                return info.tieneDeposito && info.deposito <= 0;
            }
            if (filtroStockActual === 'pedir_proveedor') {
                if (!noVencido) return false;
                const sinTotal = info.total <= 0;
                const sinPiso = info.tienePiso && info.piso <= 0;
                const sinDeposito = info.tieneDeposito && info.deposito <= 0;
                return sinTotal || sinPiso || sinDeposito;
            }

            return true;
        }

        function htmlStock(cod) {
            if (!cod) return '<span class="stk-na" title="Este producto no tiene código interno">—</span>';
            const c = cacheStock.get(cod);
            if (!c) return '<span class="skel" data-layout="recepcionyfechas-cargando"></span>';
            if (!c.inv) return '<span class="stk-na" title="No se pudo leer el stock. Revisa tu conexión.">—</span>';
            if (!c.inv.length) return '<span class="stk-na" title="Aún no hay datos de stock para este código">—</span><span class="stk-det">Sin datos de stock</span>';

            const total = c.inv.reduce((a, r) => a + (Number(r.cantidad) || 0), 0);
            const det = c.inv.map(r => {
                const q = Number(r.cantidad) || 0;
                const nombre = r.almacen || ('Almacén ' + r.warehouseID);
                return '<span class="stk-det">' + esc(nombre) + ': <b class="' + claseStock(q) + '">' + fmtStock(q) + '</b></span>';
            }).join('');
            return '<div class="stk-box"><span class="stk-total ' + claseStock(total) + '">' + fmtStock(total) + '</span>' + det + '</div>';
        }

        function pintarStock(cod) {
            const html = htmlStock(cod);
            document.querySelectorAll('td.stk').forEach(td => { if (td.dataset.cod === cod) td.innerHTML = html; });
        }

        let canalStock = null, consultaId = null, consultaT;
        function canalEnVivo() {
            if (canalStock || typeof supabaseClient === 'undefined' || !supabaseClient) return canalStock;
            canalStock = supabaseClient.channel('stock-consulta', { config: { broadcast: { self: false } } });
            canalStock.on('broadcast', { event: 'respuesta' }, ({ payload }) => {
                if (!consultaId || payload?.id !== consultaId || !Array.isArray(payload.codigos)) return;
                consultaId = null;
                const porItem = new Map(payload.codigos.map(c => [String(c), []]));
                (payload.filas || []).forEach(r => {
                    const a = porItem.get(String(r.item_id));
                    if (a) a.push({ warehouseID: r.warehouse_id, almacen: r.almacen, cantidad: r.cantidad });
                });
                porItem.forEach((inv, c) => {
                    inv.sort((x, y) => String(x.warehouseID).localeCompare(String(y.warehouseID)));
                    cacheStock.set(c, { inv, t: Date.now(), vivo: true });
                    pintarStock(c);
                });
                if (filtroStockActual !== 'todos') actualizarTabla();
            }).subscribe();
            return canalStock;
        }
        function consultarEnVivo(lista) {
            clearTimeout(consultaT);
            consultaT = setTimeout(() => {
                const codigos = [...new Set(lista.map(codigoStock).filter(Boolean))].slice(0, 10);
                const ch = canalEnVivo();
                if (!ch || !codigos.length) return;
                consultaId = crypto.getRandomValues(new Uint32Array(4)).join('-');
                ch.send({ type: 'broadcast', event: 'pedir', payload: { id: consultaId, codigos } });
            }, 400);
        }
        setTimeout(canalEnVivo, 2000);

        function estadoStock(texto, alerta = false) {
            const el = $('stockSyncInfo');
            if (!el) return;
            el.textContent = ' · ' + texto;
            el.style.color = alerta ? 'var(--red-text)' : '';
            el.style.fontWeight = alerta ? '700' : '';
        }

        function mostrarVigencia(t) {
            if (!stockCache.vigente(t)) return estadoStock('⚠ Stock desactualizado o sin confirmar', true);
            const min = Math.floor((Date.now() - t) / 60000);
            estadoStock('Stock actualizado ' + (min ? `hace ${min} min` : 'hace menos de 1 min'));
        }

        async function esperarStockVigente(clave, forzar) {
            let marca = await stockCache.marca(supabaseClient);
            if (!forzar && stockCache.vigente(marca)) return marca;
            const anterior = marca;
            const { error } = await supabaseClient.rpc('pedir_sync');
            if (error) throw error;
            // El servicio tarda en despertar y puede tener un ciclo en curso.
            const limite = Date.now() + 200000;
            estadoStock('Esperando sincronización de Posline…', !stockCache.vigente(anterior));
            while (Date.now() < limite && clave === claveRecepcion) {
                await new Promise(resolve => setTimeout(resolve, 5000));
                if (clave !== claveRecepcion) break;
                marca = await stockCache.marca(supabaseClient);
                if (stockCache.vigente(marca) && marca > anterior) return marca;
            }
            throw Error('Posline no confirmó otra sincronización');
        }

        // Un único trabajo compartido por filtros, recarga y exportación.
        function asegurarStock(forzar = false) {
            if (cargaMasiva) return cargaMasiva;
            const clave = claveRecepcion;
            if (!clave) return Promise.resolve(false);
            if (!forzar && stockCache.vigente(syncMasiva)) return Promise.resolve(true);
            estadoStock('Verificando existencias…');
            cargaMasiva = (async () => {
                const copia = await stockCache.cargar(supabaseClient, clave, forzar,
                    () => clave === claveRecepcion,
                    (n, total) => estadoStock(`Actualizando existencias: ${n} / ${total}`),
                    () => esperarStockVigente(clave, forzar));
                if (clave !== claveRecepcion || !stockCache.vigente(copia.sync)) return false;
                ++stockSeq; // Cancelar respuestas parciales iniciadas antes de la copia.
                stockCache.aplicar(copia, registros, cacheStock);
                syncMasiva = syncInfoT = copia.sync;
                reintentarStock = 0;
                mostrarVigencia(syncMasiva);
                return true;
            })().catch(e => {
                console.warn('Sincronización de existencias:', e);
                estadoStock('⚠ Stock sin confirmar. Reintenta en unos minutos.', true);
                reintentarStock = Date.now() + STOCK_REINTENTO;
                return false;
            }).finally(() => { cargaMasiva = null; });
            return cargaMasiva;
        }

        async function actualizarInfoSync() {
            try {
                if (!stockCache.vigente(syncInfoT)) {
                    if (!marcaEnCurso) marcaEnCurso = stockCache.marca(supabaseClient).finally(() => { marcaEnCurso = null; });
                    syncInfoT = await marcaEnCurso;
                }
                if (!cargaMasiva && filtroStockActual === 'todos') mostrarVigencia(syncInfoT);
                return syncInfoT;
            } catch (e) { estadoStock('⚠ Servicio de stock no disponible', true); return 0; }
        }

        async function cargarStocksVisibles(lista) {
            if (filtroStockActual !== 'todos' || cargaMasiva) return false;
            const miSeq = ++stockSeq;
            const corte = await actualizarInfoSync();
            if (miSeq !== stockSeq || cargaMasiva || !claveRecepcion) return false;
            const pendientes = [...new Set(lista.map(codigoStock).filter(Boolean))].filter(c => {
                const x = cacheStock.get(c);
                if (x?.reintento > Date.now() && x.t === corte) return false;
                return !x?.inv || !stockCache.vigente(x.t);
            });
            if (!pendientes.length) return false;

            let huboActualizacion = false;
            try {
                if (typeof supabaseClient === 'undefined' || !supabaseClient) throw new Error('Sin conexión a Supabase');
                for (let i = 0; i < pendientes.length; i += 100) {
                    const lote = pendientes.slice(i, i + 100);
                    const inicio = Date.now();
                    const { data, error } = await supabaseClient.from('stock_real')
                        .select('item_id,warehouse_id,almacen,cantidad')
                        .in('item_id', lote).order('warehouse_id');
                    if (error) throw error;
                    if (miSeq !== stockSeq) return false;
                    const porItem = new Map(lote.map(c => [c, []]));
                    (data || []).forEach(r => {
                        const arr = porItem.get(String(r.item_id));
                        if (arr) arr.push({ warehouseID: r.warehouse_id, almacen: r.almacen, cantidad: r.cantidad });
                    });
                    porItem.forEach((inv, c) => {
                        if (cacheStock.get(c)?.vivo && cacheStock.get(c).t >= inicio) return;
                        cacheStock.set(c, { inv, t: corte, reintento: Date.now() + STOCK_REINTENTO });
                        pintarStock(c);
                    });
                    huboActualizacion = true;
                }
            } catch (e) {
                if (miSeq !== stockSeq) return false;
                console.warn('No se pudo leer el stock:', e);
                pendientes.forEach(c => {
                    if (cacheStock.get(c)?.vivo && stockCache.vigente(cacheStock.get(c).t)) return;
                    cacheStock.set(c, { inv: null, t: corte, reintento: Date.now() + STOCK_REINTENTO });
                    pintarStock(c);
                });
            }
            return huboActualizacion;
        }

        async function precargarStockTodos() {
            if (cargaMasiva) return toast('Ya hay una actualización de stock en curso.', { type:'info' });
            const activos = registros.filter(r => !r.inhabilitado);
            const codigos = [...new Set(activos.map(codigoStock).filter(Boolean))];
            if (!codigos.length) {
                toast('No hay códigos internos válidos para consultar stock.', { type: 'warn' });
                return;
            }
            toast(`Consultando stock real de ${codigos.length.toLocaleString()} códigos…`, { type: 'info', duration: 2500 });
            if (!await asegurarStock(true)) return toast('No se pudo confirmar el stock de Posline.', { type: 'warn' });
            actualizarTabla();
            toast('Stock confirmado por Posline.');
        }

        async function filtrarStock(tipoStock) {
            const seq = ++filtroSeq;
            cerrarStockMenu();
            if (tipoStock !== 'todos') {
                const ok = await asegurarStock();
                if (seq !== filtroSeq) return;
                if (!ok) return toast('No se aplicó el filtro: falta stock vigente.', { type:'warn' });
            }
            paginaActual = 1;
            filtroStockActual = tipoStock;
            marcarStockUI(tipoStock);
            actualizarTabla();
        }

        // El reloj local no hace peticiones mientras la copia esté vigente.
        async function comprobarStockVisible() {
            if (document.hidden || !claveRecepcion || cargaMasiva || Date.now() < reintentarStock) return;
            if (filtroStockActual !== 'todos') {
                if (stockCache.vigente(syncMasiva)) return mostrarVigencia(syncMasiva);
                if (await asegurarStock()) actualizarTabla();
            } else if (ultimaMuestra.length) {
                await cargarStocksVisibles(ultimaMuestra);
            }
        }
        setInterval(comprobarStockVisible, 30000);
        document.addEventListener('visibilitychange', comprobarStockVisible);

        /* ============ AVISO DE USO: el script de stock solo corre si el módulo está abierto ============ */
        let ultimoAviso = 0;
        function pedirSync() {
            if (!claveRecepcion || document.visibilityState !== 'visible') return;
            if (Date.now() - ultimoAviso < 60000) return;
            if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
            ultimoAviso = Date.now();
            supabaseClient.rpc('pedir_sync').then(({ error }) => { if (error) console.warn('pedir_sync:', error.message); });
        }
        setTimeout(pedirSync, 4000);
        setInterval(pedirSync, 2 * 60 * 1000);
        document.addEventListener('visibilitychange', pedirSync);
        $('inputBuscar').addEventListener('focus', pedirSync);
        $('inputBuscar').addEventListener('input', pedirSync);

        /* ============ UI: ESTADO DEL SISTEMA, NOTIFICACIONES, MODALES ============ */
        let cargasActivas = 0;
        function setCargando(on) {
            cargasActivas = Math.max(0, cargasActivas + (on ? 1 : -1));
            $('progressBar').classList.toggle('on', cargasActivas > 0);
        }

        function toast(msg, { type = 'success', action = null, duration = 4500 } = {}) {
            const iconos = { success: '✅', error: '⛔', info: 'ℹ️', warn: '⚠️' };
            const el = document.createElement('div');
            el.className = `toast ${type}`;
            el.setAttribute('role', type === 'error' ? 'alert' : 'status');
            el.innerHTML = `<span class="toast-ico">${iconos[type] || ''}</span><span class="toast-msg">${esc(msg)}</span>`;

            const cerrar = () => {
                if (el._cerrado) return;
                el._cerrado = true;
                el.classList.add('out');
                setTimeout(() => el.remove(), 230);
            };

            if (action) {
                const b = document.createElement('button');
                b.className = 'toast-action';
                b.textContent = action.label;
                b.onclick = () => { cerrar(); action.fn(); };
                el.appendChild(b);
            }
            const x = document.createElement('button');
            x.className = 'toast-x';
            x.setAttribute('aria-label', 'Cerrar aviso');
            x.textContent = '✕';
            x.onclick = cerrar;
            el.appendChild(x);

            const barra = document.createElement('span');
            barra.className = 'toast-bar';
            barra.style.animationDuration = duration + 'ms';
            el.appendChild(barra);

            let t = setTimeout(cerrar, duration);
            el.addEventListener('mouseenter', () => { clearTimeout(t); barra.style.animationPlayState = 'paused'; });
            el.addEventListener('mouseleave', () => { barra.style.animationPlayState = 'running'; t = setTimeout(cerrar, 1800); });

            const host = $('toastHost');
            while (host.children.length >= 4) host.firstElementChild.remove();
            host.appendChild(el);
        }

        function abrirOverlay(id) {
            const el = $(id);
            clearTimeout(el._t);
            el.classList.remove('closing');
            el.style.display = 'flex';
        }

        function cerrarOverlay(id) {
            const el = $(id);
            if (el.style.display !== 'flex') return;
            el.classList.add('closing');
            clearTimeout(el._t);
            el._t = setTimeout(() => {
                el.style.display = 'none';
                el.classList.remove('closing');
            }, 180);
        }

        function confirmarUI(titulo, mensaje, { textoOk = 'Confirmar', peligro = false } = {}) {
            return new Promise(resolve => {
                const ov = document.createElement('div');
                ov.className = 'modal-overlay';
                ov.style.display = 'flex';
                ov.style.zIndex = 1200;
                ov.setAttribute('role', 'alertdialog');
                ov.setAttribute('aria-modal', 'true');
                ov.innerHTML = `
                    <div class="modal-card" data-layout="recepcionyfechas-ventana">
                        <div class="modal-header ${peligro ? 'danger' : ''}"><h3>${esc(titulo)}</h3></div>
                        <div class="modal-body">
                            <p class="confirm-msg">${esc(mensaje)}</p>
                            <div class="modal-actions">
                                <button type="button" class="btn btn-ghost" data-r="0">Cancelar</button>
                                <button type="button" class="btn ${peligro ? 'btn-delete' : 'btn-save'}" data-r="1">${esc(textoOk)}</button>
                            </div>
                        </div>
                    </div>`;
                document.body.appendChild(ov);

                const fin = ok => {
                    document.removeEventListener('keydown', onKey, true);
                    ov.classList.add('closing');
                    setTimeout(() => ov.remove(), 190);
                    resolve(ok);
                };
                const onKey = e => {
                    if (e.key === 'Escape') { e.stopImmediatePropagation(); fin(false); }
                };
                document.addEventListener('keydown', onKey, true);
                ov.addEventListener('click', e => { if (e.target === ov) fin(false); });
                ov.querySelectorAll('button').forEach(b => b.onclick = () => fin(b.dataset.r === '1'));
                ov.querySelector('[data-r="0"]').focus();
            });
        }

        function toggleTheme() {
            const isDark = document.body.classList.toggle('theme-dark');
            try { localStorage.setItem('hipergalerias_theme', isDark ? 'dark' : 'light'); } catch (e) { }
        }

        // --- Indicador de conexión ---
        const netState = document.getElementById('netState');
        const netText = document.getElementById('netText');
        const actualizarRed = () => {
            if (netState) netState.classList.toggle('off', !navigator.onLine);
            if (netText) netText.textContent = navigator.onLine ? 'En línea' : 'Sin conexión';
        };
        window.addEventListener('online', actualizarRed);
        window.addEventListener('offline', actualizarRed);
        actualizarRed();

        function navegarSuave(url) {
            document.body.classList.add('leaving');
            setTimeout(() => { window.location.href = url; }, 230);
        }

        /* ============ MENÚ DE USUARIO (avatar + desplegable) ============ */
        function toggleUserMenu() {
            const m = $('userDropdown');
            const abrir = m.hidden;
            m.hidden = !abrir;
            const t = $('userTrigger');
            if (t) { t.classList.toggle('open', abrir); t.setAttribute('aria-expanded', abrir); }
        }

        function cerrarUserMenu() {
            const m = $('userDropdown');
            if (!m || m.hidden) return;
            m.hidden = true;
            const t = $('userTrigger');
            if (t) { t.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); }
        }

        document.addEventListener('click', e => { if (!e.target.closest('#userMenu')) cerrarUserMenu(); });

        /* ============ AUTENTICACIÓN Y SESIÓN COMPARTIDA ============ */
        async function ejecutarLogout() {
            cerrarUserMenu();
            try { localStorage.removeItem('recepcion_cache_v1'); } catch (e) { }
            if (typeof supabaseClient !== 'undefined') {
                await supabaseClient.auth.signOut({ scope: 'local' });
                navegarSuave('index.html');
            }
        }

        function gestionarEstadoSesion(session) {
            const authContainer = $('userAuthContainer');

            if (session && session.user) {
                const metadata = session.user.user_metadata || {};
                const nombre = metadata.display_name || metadata.full_name || session.user.email.split('@')[0];
                const nombreFormateado = nombre.charAt(0).toUpperCase() + nombre.slice(1);
                const inicial = nombreFormateado.charAt(0);
                const abierto = !$('userDropdown').hidden;

                if (authContainer) {
                    authContainer.innerHTML = `
                        <button type="button" class="utrigger${abierto ? ' open' : ''}" id="userTrigger" aria-haspopup="true" aria-expanded="${abierto}" data-accion-click="toggleUserMenu">
                            <span class="av">${esc(inicial)}<i class="on"></i></span>
                            <span class="uname">${esc(nombreFormateado)}</span>
                            <span class="chev">▾</span>
                        </button>
                    `;
                }
                $('umAvatar').textContent = inicial;
                $('umNombre').textContent = nombreFormateado;
                $('umEmail').textContent = session.user.email || '';
            } else {
                window.location.href = 'index.html';
            }
        }

        /* ============ MANEJO DE FECHAS SEGURO ============ */
        function normalizarFechaGuardada(val) {
            if (!val || val === 'S/F' || val === '-') return '';

            if (val instanceof Date && !isNaN(val.getTime())) {
                const yyyy = val.getFullYear();
                const mm = String(val.getMonth() + 1).padStart(2, '0');
                const dd = String(val.getDate()).padStart(2, '0');
                return `${yyyy}-${mm}-${dd}`;
            }

            let str = String(val).trim();
            if (str === '' || str === 'Invalid Date') return '';

            if (str.includes('GMT') || str.includes('hora de')) {
                const parsed = new Date(str);
                if (!isNaN(parsed.getTime())) {
                    const yyyy = parsed.getFullYear();
                    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
                    const dd = String(parsed.getDate()).padStart(2, '0');
                    return `${yyyy}-${mm}-${dd}`;
                }
            }

            if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

            if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(str)) {
                const partes = str.split('/');
                return `${partes[2]}-${partes[1].padStart(2, '0')}-${partes[0].padStart(2, '0')}`;
            }

            const dGen = new Date(str);
            if (!isNaN(dGen.getTime())) {
                const yyyy = dGen.getFullYear();
                const mm = String(dGen.getMonth() + 1).padStart(2, '0');
                const dd = String(dGen.getDate()).padStart(2, '0');
                return `${yyyy}-${mm}-${dd}`;
            }

            return str;
        }

        function formatearFechaMostrar(val) {
            const norm = normalizarFechaGuardada(val);
            if (!norm) return 'S/F';
            const partes = norm.split('-');
            if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`;
            return norm;
        }

        function formatearFechaInput(val) {
            return normalizarFechaGuardada(val);
        }

        /* Aviso (no bloqueante) si la caducidad es anterior a la recepción */
        function validarFechas() {
            const r = $('fechaRecepcion').value;
            const c = $('fechaCaducidad').value;
            const hint = $('hintFechas');
            const anterior = r && c && c < r;
            hint.textContent = anterior ? '⚠️ La caducidad es anterior a la recepción: el producto ingresaría ya vencido.' : '';
            hint.classList.toggle('show', !!anterior);
        }

        /* ============ CLAVE DE SEGURIDAD SEGURA (RPC SUPABASE) ============ */
        async function validarPinConSupabase(pinIngresado) {
            if (!pinIngresado) return false;
            if (typeof supabaseClient === 'undefined' || !supabaseClient) {
                console.warn("Sin conexión activa a Supabase para verificar autorización RPC.");
                return false;
            }

            try {
                const { data: esValido, error } = await supabaseClient.rpc('verificar_pin_autorizacion', {
                    p_pin: pinIngresado.trim()
                });

                if (error) {
                    console.error("Error al verificar PIN en base de datos:", error);
                    return false;
                }

                return Boolean(esValido);
            } catch (err) {
                console.error("Error de red al validar PIN:", err);
                return false;
            }
        }

        function verificarClaveAdmin(callback) {
            callbackClaveExito = callback;
            const inputClave = $('inputClaveAdmin');
            inputClave.value = '';
            abrirOverlay('modalClaveSeguridad');
            setTimeout(() => inputClave.focus(), 100);
        }

        function cerrarModalClave(exito) {
            cerrarOverlay('modalClaveSeguridad');
            if (!exito && callbackClaveExito) callbackClaveExito = null;
        }

        async function confirmarClaveAdmin() {
            const claveIngresada = $('inputClaveAdmin').value.trim();
            if (!claveIngresada) {
                toast('Por favor ingresa la clave de seguridad.', { type: 'warn' });
                return;
            }

            const btnConfirmar = $('btnConfirmarClave');
            if (btnConfirmar) {
                btnConfirmar.disabled = true;
                btnConfirmar.textContent = 'Verificando...';
            }

            const esValido = await validarPinConSupabase(claveIngresada);

            if (btnConfirmar) {
                btnConfirmar.disabled = false;
                btnConfirmar.textContent = 'Confirmar';
            }

            if (!esValido) {
                toast('Clave incorrecta o no válida. Revisa e intenta de nuevo.', { type: 'error' });
                const card = $('modalClaveSeguridad').querySelector('.modal-card');
                card.classList.remove('shake');
                void card.offsetWidth;
                card.classList.add('shake');
                $('inputClaveAdmin').value = '';
                $('inputClaveAdmin').focus();
                return;
            }

            cerrarModalClave(true);
            if (callbackClaveExito) {
                const cb = callbackClaveExito;
                callbackClaveExito = null;
                cb();
            }
        }

        function debounceActualizarTabla() {
            clearTimeout(consultaT);
            consultaId = null;
            paginaActual = 1;
            $('btnLimpiar').classList.toggle('show', !!$('inputBuscar').value);
            clearTimeout(timeoutBusqueda);
            timeoutBusqueda = setTimeout(() => actualizarTabla(true), 150);
        }

        function buscarYAutocompletarPorCodigo(valorBuscado, campoOrigen) {
            if ($('editId').value) return;

            const val = valorBuscado.trim();
            if (!val || val.length < 2) return;
            if ($('producto').value.trim()) return;

            const existente = registros.find(r =>
                (r.codBarra && String(r.codBarra).trim() === val && r.codBarra !== 'S/C') ||
                (r.codInterno && String(r.codInterno).trim() === val && r.codInterno !== 'S/C')
            );

            if (existente) {
                if (campoOrigen !== 'codBarra') {
                    $('codBarra').value = (existente.codBarra && existente.codBarra !== 'S/C') ? existente.codBarra : '';
                }
                if (campoOrigen !== 'codInterno') {
                    $('codInterno').value = (existente.codInterno && existente.codInterno !== 'S/C') ? existente.codInterno : '';
                }

                $('producto').value = existente.producto || '';
                $('departamento').value = existente.departamento || '';

                if (existente.proveedor && existente.proveedor !== 'S/P') {
                    $('proveedor').value = existente.proveedor;
                }

                toast(`Producto reconocido: ${existente.producto}. Se completaron sus datos.`, { type: 'info', duration: 3500 });
                setTimeout(() => { $('cantidad').focus(); $('cantidad').select(); }, 50);
            }
        }

        function calcularCostoTotalAuto() {
            const cant = parseFloat($('cantidad').value) || 0;
            const unit = parseFloat($('costoUnitario').value) || 0;
            if (cant > 0 && unit >= 0) $('costoTotal').value = (cant * unit).toFixed(2);
        }

        function calcularCostoUnitarioAuto() {
            const cant = parseFloat($('cantidad').value) || 0;
            const total = parseFloat($('costoTotal').value) || 0;
            if (cant > 0 && total >= 0) $('costoUnitario').value = (total / cant).toFixed(2);
        }

        function sincronizarDashboardLocalStorage() {
            let optimos = 0, porVencer = 0, vencidos = 0;
            registros.forEach(item => {
                if (item.inhabilitado) return;
                const st = estadoEfectivo(item);
                if (st === 'optimo') optimos++;
                if (st === 'por_vencer') porVencer++;
                if (st === 'vencido') vencidos++;
            });

            localStorage.setItem('dashboard_mod1_optimos', optimos);
            localStorage.setItem('dashboard_mod1_porvencer', porVencer);
            localStorage.setItem('dashboard_mod1_vencidos', vencidos);
        }

        /* ============ BASE DE DATOS (SUPABASE) ============ */
        function normalizarRegistro(item) {
            item.codBarra = item.codBarra || item.cod_barra || 'S/C';
            item.codInterno = item.codInterno || item.codinterno || item.cod_interno || 'S/C';
            item.fechaRecepcion = normalizarFechaGuardada(item.fechaRecepcion || item.fecha_recepcion);
            item.fechaVencimiento = normalizarFechaGuardada(item.fechaVencimiento || item.fecha_vencimiento);
            if (item.inhabilitado === undefined) item.inhabilitado = false;
            if ('fecha_revision' in item) item.fecha_revision = normalizarFechaGuardada(item.fecha_revision);
            return item;
        }

        function mezclarRegistros(filas) {
            syncMasiva = 0;
            const nuevos = filas.map(normalizarRegistro);
            const idx = new Map(registros.map((r, i) => [String(r.id), i]));
            const inserts = [];
            nuevos.forEach(n => {
                const i = idx.get(String(n.id));
                if (i === undefined) inserts.push(n); else registros[i] = n;
            });
            registros = inserts.concat(registros);
            actualizarTodo();
            sincronizarDashboardLocalStorage();
        }

        let claveRecepcion = null;
        try { localStorage.removeItem('recepcion_cache_v1'); } catch (_) { }

        async function cargarDatosDB(forzarCompleta = false) {
            const clave = claveRecepcion;
            if (!clave) return;
            setCargando(true);
            try {
                const data = await recepcionCache.cargar(supabaseClient, clave, forzarCompleta, () => claveRecepcion === clave);
                if (claveRecepcion !== clave) return;
                registros = data.map(normalizarRegistro);
                actualizarTodo();
                sincronizarDashboardLocalStorage();
            } catch (error) {
                if (claveRecepcion === clave) {
                    console.error("Error al consultar Supabase:", error);
                    toast("No se pudieron cargar los datos desde la nube: " + error.message, { type: 'error', duration: 7000 });
                    $('tablaRegistros').innerHTML = `<tr><td colspan="8"><div class="empty"><strong>No se pudieron cargar los datos</strong>Revisa tu conexión e intenta de nuevo.<br><button class="btn btn-ghost" data-accion-click="cargarDatosDB">Reintentar</button></div></td></tr>`;
                }
            } finally {
                setCargando(false);
            }
        }

        async function guardarDatosDB(nuevosItems) {
            const itemsFormateados = nuevosItems.map(item => ({
                ...item,
                fechaRecepcion: normalizarFechaGuardada(item.fechaRecepcion) || null,
                fechaVencimiento: normalizarFechaGuardada(item.fechaVencimiento) || null,
                ...('fecha_revision' in item ? { fecha_revision: normalizarFechaGuardada(item.fecha_revision) || null } : {}),
                inhabilitado: item.inhabilitado !== undefined ? item.inhabilitado : false
            }));

            setCargando(true);
            try {
                const { data: guardados, error } = await supabaseClient
                    .from('recepcion_fechas')
                    .upsert(itemsFormateados).select();

                if (error) {
                    console.error("Error al guardar en Supabase:", error);
                    toast("No se pudo guardar en la nube: " + error.message, { type: 'error', duration: 7000 });
                    return false;
                }
                if (guardados && guardados.length) mezclarRegistros(guardados); else await cargarDatosDB(true);
            } finally {
                setCargando(false);
            }

            return true;
        }

        async function eliminarRegistroDB(idItem) {
            setCargando(true);
            try {
                const { error } = await supabaseClient
                    .from('recepcion_fechas')
                    .delete()
                    .eq('id', idItem);

                if (error) {
                    console.error("Error al eliminar en Supabase:", error);
                    toast("No se pudo eliminar en la nube: " + error.message, { type: 'error', duration: 7000 });
                    return false;
                }
                registros = registros.filter(r => String(r.id) !== String(idItem));
                actualizarTodo();
                sincronizarDashboardLocalStorage();
                if (claveRecepcion) await recepcionCache.borrar(claveRecepcion);
            } finally {
                setCargando(false);
            }

            return true;
        }

        /* Elimina y ofrece deshacer */
        async function ejecutarEliminacion(item) {
            const copia = { ...item };
            const ok = await eliminarRegistroDB(item.id);
            if (!ok) return false;
            toast('Registro eliminado.', {
                type: 'success', duration: 7000,
                action: {
                    label: 'Deshacer',
                    fn: async () => { if (await guardarDatosDB([copia])) toast('Registro restaurado.'); }
                }
            });
            return true;
        }

        /* ============ FORMULARIO ============ */
        async function registrarProducto(event) {
            event.preventDefault();
            if (guardando) return;
            guardando = true;

            const btn = $('btnGuardar');
            btn.classList.add('loading');
            btn.disabled = true;

            try {
                const editId = $('editId').value;
                const itemData = {
                    codBarra: $('codBarra').value.trim() || 'S/C',
                    codInterno: $('codInterno').value.trim() || 'S/C',
                    producto: $('producto').value.trim(),
                    departamento: $('departamento').value.trim() || 'GENERAL',
                    proveedor: $('proveedor').value.trim() || 'S/P',
                    numFactura: $('numFactura').value.trim() || 'S/F',
                    personaRecibe: $('personaRecibe').value.trim() || 'S/N',
                    lote: $('lote').value.trim() || 'S/L',
                    cantidad: parseInt($('cantidad').value) || 1,
                    costoUnitario: parseFloat($('costoUnitario').value) || 0,
                    costoTotal: parseFloat($('costoTotal').value) || 0,
                    fechaRecepcion: $('fechaRecepcion').value || hoyISO(),
                    fechaVencimiento: $('fechaCaducidad').value || null,
                    observaciones: $('observaciones').value.trim(),
                    inhabilitado: false
                };

                if (editId) itemData.id = editId;

                const ok = await guardarDatosDB([itemData]);
                if (!ok) return;

                cancelarEdicionForm();
                toast(editId ? 'Registro actualizado.' : `Registro guardado: ${itemData.producto}.`);
                if (editId) cerrarPanelRegistro(); else $('codBarra').focus();
            } finally {
                guardando = false;
                btn.classList.remove('loading');
                btn.disabled = false;
            }
        }

        function cancelarEdicionForm() {
            $('formRecepcion').reset();
            $('editId').value = '';
            $('fechaRecepcion').value = hoyISO();
            $('btnEliminarForm').style.display = 'none';
            $('btnCancelarEdicion').style.display = 'none';
            $('btnGuardarTxt').textContent = 'Guardar registro';
            $('bannerEdicion').classList.remove('show');
            ultimoAutocompletado = '';
            validarFechas();
            $('regMas').open = false;
        }

        function eliminarItemActualForm() {
            const editId = $('editId').value;
            if (!editId) return;
            const item = registros.find(r => String(r.id) === String(editId));
            if (!item) return;

            verificarClaveAdmin(async () => {
                const ok = await confirmarUI('Eliminar registro', `Se eliminará "${item.producto}" (lote ${item.lote || 'S/L'}). Podrás deshacerlo unos segundos después.`, { textoOk: 'Sí, eliminar', peligro: true });
                if (ok && await ejecutarEliminacion(item)) { cancelarEdicionForm(); cerrarPanelRegistro(); }
            });
        }

        /* ============ ESTADO DE VENCIMIENTO ============ */
        /* HG-REVISADOS: lotes revisados en piso (por vencer / vencidos) con su destino */
        let vistaActual = 'pendientes';
        const DESTINOS = ['RETORNO A PROVEEDOR', 'TIENDA GALERIA'];

        // Un lote por vencer o vencido que ya fue revisado deja de contar como tal
        function estadoEfectivo(item) {
            const st = calcularEstado(item.fechaVencimiento).status;
            return (item.revisado && (st === 'por_vencer' || st === 'vencido')) ? 'revisado' : st;
        }

        function fechaLocalISO() {
            const d = new Date();
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        }

        function pintarTabs() {
            [['tabPendientes', 'pendientes'], ['tabRevisados', 'revisados']].forEach(([id, v]) => {
                const b = $(id);
                if (!b) return;
                const on = vistaActual === v;
                b.classList.toggle('active', on);
                b.setAttribute('aria-selected', on);
            });
        }

        function cambiarVista(v) {
            vistaActual = v;
            pintarTabs();
            filtrarEstado('todos');
        }

        function pedirDestino(titulo, cantidad, proveedor) {
            return new Promise(resolve => {
                const hayProv = !!(proveedor && proveedor !== 'S/P');
                const def = hayProv ? 0 : 1;
                const provTxt = hayProv
                    ? 'Proveedor: <strong>' + esc(String(proveedor).toUpperCase()) + '</strong>'
                    : 'Este lote <strong>no tiene proveedor</strong> registrado.';
                const ov = document.createElement('div');
                ov.className = 'modal-overlay';
                ov.style.display = 'flex';
                ov.style.zIndex = 1200;
                ov.setAttribute('role', 'dialog');
                ov.setAttribute('aria-modal', 'true');
                ov.innerHTML = `
                    <div class="modal-card" data-layout="recepcionyfechas-ventana">
                        <div class="modal-header"><h3>${esc(titulo)}</h3></div>
                        <div class="modal-body">
                            <p class="confirm-msg">${cantidad > 1 ? 'Se marcarán <strong>' + cantidad + '</strong> productos.' : provTxt}<br>¿Qué se decidió con ${cantidad > 1 ? 'ellos' : 'este lote'}?</p>
                            <div class="form-group" data-layout="recepcionyfechas-campo">
                                <label for="selDestino">Destino</label>
                                <select id="selDestino" data-layout="recepcionyfechas-destino">
                                    ${DESTINOS.map((d, i) => '<option' + (i === def ? ' selected' : '') + '>' + esc(d) + '</option>').join('')}
                                </select>
                            </div>
                            <div class="modal-actions">
                                <button type="button" class="btn btn-ghost" data-r="0">Cancelar</button>
                                <button type="button" class="btn btn-save" data-r="1">Confirmar</button>
                            </div>
                        </div>
                    </div>`;
                document.body.appendChild(ov);
                const fin = v => {
                    document.removeEventListener('keydown', onKey, true);
                    ov.remove();
                    resolve(v);
                };
                const onKey = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); fin(null); } };
                document.addEventListener('keydown', onKey, true);
                ov.addEventListener('click', e => { if (e.target === ov) fin(null); });
                ov.querySelectorAll('button').forEach(b => b.onclick = () =>
                    fin(b.dataset.r === '1' ? ov.querySelector('#selDestino').value : null));
                ov.querySelector('[data-r="1"]').focus();
            });
        }

        async function marcarRevisados(items, destino) {
            const previos = items.map(i => ({ ...i }));
            const quien = ($('umNombre') && $('umNombre').textContent) || 'S/N';
            const hoy = fechaLocalISO();
            const nuevos = items.map(i => ({
                ...i, revisado: true, destino: destino,
                fecha_revision: hoy, revisado_por: quien
            }));
            if (!(await guardarDatosDB(nuevos))) return;
            toast(nuevos.length + ' producto(s) revisado(s) → ' + destino + '.', {
                duration: 7000,
                action: { label: 'Deshacer', fn: () => guardarDatosDB(previos) }
            });
        }

        async function quitarRevision(item) {
            const previo = { ...item };
            const ok = await guardarDatosDB([{ ...item, revisado: false, destino: null, fecha_revision: null, revisado_por: null }]);
            if (ok) toast('Revisión quitada: vuelve a su estado por fecha.', {
                duration: 6000, action: { label: 'Deshacer', fn: () => guardarDatosDB([previo]) }
            });
        }

        async function revisarLote() {
            const filtro = filtroStockActual;
            if (filtro !== 'todos' && !stockCache.vigente(syncMasiva)) {
                const ok = await asegurarStock();
                if (ok) actualizarTabla();
                toast(ok ? 'Revisa el stock actualizado antes de confirmar el lote.' : 'Revisión cancelada: no hay stock vigente.', {type:'warn'});
                return;
            }
            const lista = obtenerRegistrosFiltrados().filter(i => ['por_vencer', 'vencido'].includes(estadoEfectivo(i)));
            if (!lista.length) { toast('No hay productos por revisar en el filtro actual.', { type: 'warn' }); return; }
            const destino = await pedirDestino('Marcar como revisados', lista.length);
            if (!destino) return;
            if (filtro !== 'todos') {
                const actuales = obtenerRegistrosFiltrados().filter(i => ['por_vencer', 'vencido'].includes(estadoEfectivo(i)));
                if (filtro !== filtroStockActual || !stockCache.vigente(syncMasiva) || actuales.length !== lista.length ||
                    actuales.some((item, i) => item !== lista[i])) {
                    return toast('El stock o la selección cambió. Revisa el lote de nuevo.', {type:'warn'});
                }
            }
            await marcarRevisados(lista, destino);
        }

        function calcularEstado(fechaVencStr) {
            const norm = normalizarFechaGuardada(fechaVencStr);
            if (!norm) return { texto: 'SIN FECHA', clase: 'badge-sin-fecha', status: 'sin_fecha' };

            const hoy = new Date();
            hoy.setHours(0, 0, 0, 0);
            const fechaVenc = new Date(norm + 'T00:00:00');

            if (isNaN(fechaVenc.getTime())) return { texto: 'SIN FECHA', clase: 'badge-sin-fecha', status: 'sin_fecha' };

            const difDias = Math.ceil((fechaVenc - hoy) / (1000 * 60 * 60 * 24));

            if (isNaN(difDias) || difDias < 0) {
                return { texto: 'VENCIDO', clase: 'badge-danger', status: 'vencido' };
            } else if (difDias <= 5) {
                return { texto: `¡URGENTE (${difDias}d)!`, clase: 'badge-titilar', status: 'por_vencer' };
            } else if (difDias <= 30) {
                return { texto: `POR VENCER (${difDias}d)`, clase: 'badge-warning', status: 'por_vencer' };
            } else {
                return { texto: 'ÓPTIMO', clase: 'badge-optimo', status: 'optimo' };
            }
        }

        function animarNumero(el, destino) {
            const desde = parseInt(el.dataset.v || '0');
            el.dataset.v = destino;
            if (desde === destino || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                el.textContent = destino.toLocaleString();
                return;
            }
            const t0 = performance.now(), dur = 650;
            const paso = t => {
                const p = Math.min(1, (t - t0) / dur);
                const e = 1 - Math.pow(1 - p, 3);
                el.textContent = Math.round(desde + (destino - desde) * e).toLocaleString();
                if (p < 1) requestAnimationFrame(paso);
            };
            requestAnimationFrame(paso);
        }

        function actualizarDashboard() {
            let optimos = 0, porVencer = 0, vencidos = 0, sinFecha = 0, revisados = 0;

            registros.forEach(item => {
                if (item.inhabilitado) return;
                const st = estadoEfectivo(item);
                if (st === 'optimo') optimos++;
                else if (st === 'por_vencer') porVencer++;
                else if (st === 'vencido') vencidos++;
                else if (st === 'sin_fecha') sinFecha++;
                else if (st === 'revisado') revisados++;
            });

            animarNumero($('dashOptimos'), optimos);
            animarNumero($('dashPorVencer'), porVencer);
            animarNumero($('dashVencidos'), vencidos);
            animarNumero($('dashSinFecha'), sinFecha);
            const cRev = $('contadorRevisados');
            if (cRev) cRev.textContent = revisados.toLocaleString();

            actualizarContadorInhabilitados();
        }

        /* ============ FILTROS Y ORDEN ============ */
        function filtrarEstado(estado) {
            paginaActual = 1;
            filtroEstadoActual = estado;
            if (estado !== 'todos' && vistaActual !== 'pendientes') { vistaActual = 'pendientes'; pintarTabs(); }
            document.querySelectorAll('.dash-card').forEach(c => {
                const on = c.dataset.filter === estado;
                c.classList.toggle('selected', on);
                c.setAttribute('aria-pressed', on);
            });
            const pi = document.querySelector('.pill-inhabilitados');
            if (pi) pi.classList.toggle('active', estado === 'inhabilitados');
            actualizarTabla();
        }

        function filtrarDesdeDash(estado) {
            filtrarEstado(filtroEstadoActual === estado ? 'todos' : estado);
        }

        function limpiarFiltros() {
            ++filtroSeq;
            clearTimeout(consultaT);
            clearTimeout(timeoutBusqueda);
            consultaId = null;
            $('inputBuscar').value = '';
            $('btnLimpiar').classList.remove('show');
            filtroStockActual = 'todos';
            marcarStockUI('todos');
            filtrarEstado('todos');
        }

        function obtenerRegistrosFiltrados(omitirStock = false) {
            const busqueda = $('inputBuscar').value.toLowerCase().trim();

            let existeCoincidenciaCodigoExacto = false;
            if (busqueda) {
                existeCoincidenciaCodigoExacto = registros.some(r =>
                    (r.codBarra && String(r.codBarra).toLowerCase().trim() === busqueda && r.codBarra !== 'S/C') ||
                    (r.codInterno && String(r.codInterno).toLowerCase().trim() === busqueda && r.codInterno !== 'S/C')
                );
            }

            return registros.filter(item => {
                if (filtroEstadoActual === 'inhabilitados') {
                    if (!item.inhabilitado) return false;
                } else {
                    if (item.inhabilitado) return false;
                    const st = estadoEfectivo(item);
                    if (vistaActual === 'revisados') {
                        if (st !== 'revisado') return false;
                    } else {
                        if (st === 'revisado') return false;
                        if (filtroEstadoActual !== 'todos' && st !== filtroEstadoActual) return false;
                    }
                }

                if (omitirStock !== true && !coincideFiltroStock(item)) return false;

                if (!busqueda) return true;

                const codBarraStr = String(item.codBarra || '').toLowerCase().trim();
                const codInternoStr = String(item.codInterno || '').toLowerCase().trim();

                if (existeCoincidenciaCodigoExacto) {
                    return (codBarraStr === busqueda && item.codBarra !== 'S/C') ||
                        (codInternoStr === busqueda && item.codInterno !== 'S/C');
                }

                const prod = String(item.producto || '').toLowerCase();
                const dpto = String(item.departamento || '').toLowerCase();
                const prov = String(item.proveedor || '').toLowerCase();
                const fac = String(item.numFactura || '').toLowerCase();
                const lote = String(item.lote || '').toLowerCase();
                const obs = String(item.observaciones || '').toLowerCase();

                return codBarraStr.includes(busqueda) ||
                    codInternoStr.includes(busqueda) ||
                    prod.includes(busqueda) ||
                    dpto.includes(busqueda) ||
                    prov.includes(busqueda) ||
                    fac.includes(busqueda) ||
                    lote.includes(busqueda) ||
                    obs.includes(busqueda);
            });
        }

        function sortTable(column, th) {
            sortDirections[column] = !sortDirections[column];
            const asc = sortDirections[column];

            document.querySelectorAll('th.sortable').forEach(h => { h.removeAttribute('data-dir'); h.removeAttribute('aria-sort'); });
            if (th) {
                th.dataset.dir = asc ? 'asc' : 'desc';
                th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
            }

            registros.sort((rowA, rowB) => {
                let valA, valB;
                if (column === 'recepcion') {
                    valA = parseDate(rowA.fechaRecepcion);
                    valB = parseDate(rowB.fechaRecepcion);
                } else if (column === 'vencimiento') {
                    valA = parseDays(rowA.fechaVencimiento);
                    valB = parseDays(rowB.fechaVencimiento);
                } else {
                    valA = parseDays(rowA.fechaVencimiento);
                    valB = parseDays(rowB.fechaVencimiento);
                }
                return asc ? valA - valB : valB - valA;
            });

            actualizarTabla();
        }

        function parseDate(dateStr) {
            const norm = normalizarFechaGuardada(dateStr);
            if (!norm) return 0;
            return new Date(norm + 'T00:00:00').getTime() || 0;
        }

        function parseDays(fechaVencStr) {
            const norm = normalizarFechaGuardada(fechaVencStr);
            if (!norm) return 999999;
            const hoy = new Date();
            hoy.setHours(0, 0, 0, 0);
            const fechaVenc = new Date(norm + 'T00:00:00');
            if (isNaN(fechaVenc.getTime())) return 999999;
            return Math.ceil((fechaVenc - hoy) / (1000 * 60 * 60 * 24));
        }

        /* ============ TABLA (8 columnas) ============ */
        function htmlFechaVenc(item) {
            if (item.inhabilitado) {
                return `<span class="badge badge-inhabilitado" title="Vence: ${formatearFechaMostrar(item.fechaVencimiento)}">INHABILITADO</span>`;
            }
            if (estadoEfectivo(item) === 'revisado') {
                const real = calcularEstado(item.fechaVencimiento).status;
                const cls = real === 'vencido' ? 'fv-danger' : 'fv-warn';
                const ico = item.destino === 'RETORNO A PROVEEDOR' ? '↩' : '✔';
                return `<span class="fv ${cls}" title="Revisado el ${formatearFechaMostrar(item.fecha_revision)} por ${esc(item.revisado_por || 'S/N')}">${formatearFechaMostrar(item.fechaVencimiento)}</span><span class="fv-dest">${ico} ${esc(item.destino || 'TIENDA GALERIA')}</span>`;
            }
            const e = calcularEstado(item.fechaVencimiento);
            if (e.status === 'sin_fecha') return `<span class="fv-sin">S/F</span>`;

            const txt = formatearFechaMostrar(item.fechaVencimiento);
            let cls = 'fv-optimo';
            if (e.status === 'vencido') cls = 'fv-danger';
            else if (e.status === 'por_vencer') cls = (e.clase === 'badge-titilar') ? 'fv-urgente' : 'fv-warn';

            return `<span class="fv ${cls}" title="${esc(e.texto)}">${txt}</span>`;
        }

        function actualizarTabla(busquedaManual = false) {
            if (busquedaManual === true) {
                // Buscar antes del filtro: el stock en vivo puede reincorporar una fila.
                const candidatos = $('inputBuscar').value.trim() ? obtenerRegistrosFiltrados(true) : [];
                if (candidatos.length && candidatos.length <= 10) consultarEnVivo(candidatos);
            }
            const tbody = $('tablaRegistros');
            const btnLote = $('btnRevisarLote');
            if (btnLote) btnLote.hidden = !(vistaActual === 'pendientes' && ['por_vencer', 'vencido'].includes(filtroEstadoActual));
            tbody.innerHTML = '';

            const filtrados = obtenerRegistrosFiltrados();
            const totalRegistros = filtrados.length;
            const totalPaginas = Math.ceil(totalRegistros / registrosPorPagina) || 1;

            if (paginaActual > totalPaginas) paginaActual = totalPaginas;
            if (paginaActual < 1) paginaActual = 1;

            if (totalRegistros === 0) {
                ultimaMuestra = [];
                const hayFiltros = $('inputBuscar').value.trim() || filtroEstadoActual !== 'todos' || filtroStockActual !== 'todos';
                const sinRev = vistaActual === 'revisados' && !hayFiltros;
                tbody.innerHTML = `<tr><td colspan="8"><div class="empty">
                    <strong>${sinRev ? 'Aún no hay productos revisados' : hayFiltros ? 'Sin resultados para este filtro' : 'Aún no hay registros'}</strong>
                    ${hayFiltros ? 'Prueba con otro término, consulta el stock o quita los filtros.' : (sinRev ? 'Los lotes que marques como revisados desde Pendientes aparecerán aquí.' : 'Completa el formulario de arriba para registrar la primera recepción.')}
                    ${hayFiltros ? '<br><button class="btn btn-ghost" data-accion-click="limpiarFiltros">Limpiar filtros</button>' : ''}
                </div></td></tr>`;
                renderizarPaginacion(0, 1, 1);
                return;
            }

            const inicio = (paginaActual - 1) * registrosPorPagina;
            const muestra = filtrados.slice(inicio, inicio + registrosPorPagina);

            muestra.forEach((item, idx) => {
                const tr = document.createElement('tr');
                tr.className = 'clickable-row';
                tr.style.setProperty('--i', Math.min(idx, 16));
                tr.tabIndex = 0;
                tr.setAttribute('role', 'button');
                tr.setAttribute('aria-label', `Ver acciones de ${item.producto}`);
                tr.onclick = () => abrirModalItem(item);
                tr.onkeydown = e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirModalItem(item); }
                };

                const codStock = codigoStock(item);

                tr.innerHTML = `
                    <td><strong>${esc(item.codBarra || 'S/C')}</strong></td>
                    <td><code>${esc(item.codInterno || 'S/C')}</code></td>
                    <td><strong>${esc(item.producto)}</strong></td>
                    <td>${esc((item.departamento || 'GENERAL').toUpperCase())}</td>
                    <td class="stk" data-cod="${esc(codStock)}">${htmlStock(codStock)}</td>
                    <td>${formatearFechaMostrar(item.fechaRecepcion)}</td>
                    <td>${htmlFechaVenc(item)}</td>
                    <td><span class="ver-pill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>Ver</span></td>
                `;
                tbody.appendChild(tr);
            });

            renderizarPaginacion(totalRegistros, paginaActual, totalPaginas);

            ultimaMuestra = muestra;
            cargarStocksVisibles(muestra).then(hubo => {
                if (hubo && filtroStockActual !== 'todos') actualizarTabla();
            }).catch(e => console.warn('Stock:', e));
        }

        function renderizarPaginacion(total, pagina, totalPaginas) {
            let cont = $('contenedorPaginacion');

            if (!cont) {
                cont = document.createElement('div');
                cont.id = 'contenedorPaginacion';
                cont.className = 'paginacion';
                document.querySelector('.table-responsive').after(cont);
            }

            if (total === 0) {
                cont.innerHTML = '';
                return;
            }

            const inicio = ((pagina - 1) * registrosPorPagina) + 1;
            const fin = Math.min(pagina * registrosPorPagina, total);

            cont.innerHTML = `
                <div>Mostrando <strong>${inicio}-${fin}</strong> de <strong>${total.toLocaleString()}</strong> registros</div>
                <div class="paginacion-ctrl">
                    <button class="pill-btn" data-accion-click="cambiarPagina" data-valor="${pagina - 1}" ${pagina === 1 ? 'disabled' : ''}>◀ Anterior</button>
                    <span>Página <strong>${pagina}</strong> de <strong>${totalPaginas}</strong></span>
                    <button class="pill-btn" data-accion-click="cambiarPagina" data-valor="${pagina + 1}" ${pagina === totalPaginas ? 'disabled' : ''}>Siguiente ▶</button>
                </div>
            `;
        }

        function cambiarPagina(nuevaPagina) {
            paginaActual = nuevaPagina;
            actualizarTabla();
            document.querySelector('.table-responsive').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        async function descargarExcelFiltrado() {
            if (exportandoStock || !claveRecepcion) return;
            exportandoStock = true;
            try {
                const seleccion = () => JSON.stringify([vistaActual, filtroEstadoActual, filtroStockActual, $('inputBuscar').value, filtroSeq]);
                const inicial = seleccion();
                const clave = claveRecepcion;
                const candidatos = obtenerRegistrosFiltrados(true);
                if (!candidatos.length) return toast('No hay registros para descargar.', {type:'warn'});
                const codigos = [...new Set(candidatos.map(codigoStock).filter(Boolean))];
                toast('Verificando existencias para Excel…', { type:'info' });
                if (codigos.length && !stockCache.vigente(syncMasiva)) {
                    // Para una búsqueda acotada no hace falta transferir todo el inventario.
                    if (codigos.length <= 100 && filtroStockActual === 'todos' && !cargaMasiva) {
                        const corte = await esperarStockVigente(clave, false);
                        const parcial = await stockCache.parcial(supabaseClient, codigos, corte);
                        if (clave !== claveRecepcion) return;
                        stockCache.aplicar(parcial, candidatos, cacheStock);
                    } else {
                        if (!await asegurarStock()) throw Error('Stock sin confirmar');
                    }
                }
                if (clave !== claveRecepcion) return;
                const actuales = obtenerRegistrosFiltrados(true);
                if (seleccion() !== inicial || actuales.length !== candidatos.length || actuales.some((item,i) => item !== candidatos[i])) {
                    return toast('Cambió el filtro o la lista. Solicita de nuevo el Excel.', {type:'warn'});
                }
                if (codigos.some(c => !stockCache.vigente(cacheStock.get(c)?.t) || !Array.isArray(cacheStock.get(c)?.inv))) {
                    throw Error('Stock vencido o incompleto');
                }
                actualizarTabla();
                generarExcelFiltrado(candidatos.filter(coincideFiltroStock));
            } catch(e) {
                console.warn('Exportación de existencias:', e);
                toast('Excel cancelado. Verifica la sincronización del stock y vuelve a intentar.', {type:'warn'});
            } finally { exportandoStock = false; }
        }
        function generarExcelFiltrado(datosFiltrados) {
            if (datosFiltrados.length === 0) {
                toast('No hay registros con el filtro actual para descargar.', { type: 'warn' });
                return;
            }

            const datosParaExcel = datosFiltrados.map(item => {
                const stk = resumenStockItem(item);
                return {
                    "Cód. Barra": item.codBarra || 'S/C',
                    "Cód. Interno": item.codInterno || 'S/C',
                    "Descripción del Producto": item.producto,
                    "Departamento": (item.departamento || 'GENERAL').toUpperCase(),
                    "Proveedor": (item.proveedor || 'S/P').toUpperCase(),
                    "N° Factura": item.numFactura || 'S/F',
                    "N° Lote": item.lote || 'S/L',
                    "Cantidad Recibida": item.cantidad || 0,
                    "Stock Piso": stk?.tienePiso ? stk.piso : '',
                    "Stock Depósito": stk?.tieneDeposito ? stk.deposito : '',
                    "Stock Total": stk ? stk.total : '',
                    "Estado del stock": stk ? (stk.tieneNegativo ? 'Negativo' : stk.total === 0 ? 'En cero' : 'Con existencia') : (codigoStock(item) ? 'Sin datos de stock' : 'Sin código interno'),
                    "Sincronización stock": cacheStock.has(codigoStock(item)) ? new Date(cacheStock.get(codigoStock(item)).t).toLocaleString('es-VE') : '',
                    "Costo Unitario ($)": item.costoUnitario || 0,
                    "Costo Total ($)": item.costoTotal || 0,
                    "Fecha Recepción": formatearFechaMostrar(item.fechaRecepcion),
                    "Fecha Vencimiento": formatearFechaMostrar(item.fechaVencimiento),
                    "Estatus": item.inhabilitado ? 'INHABILITADO' : (estadoEfectivo(item) === 'revisado' ? 'REVISADO' : calcularEstado(item.fechaVencimiento).texto),
                    "Destino": item.destino || '',
                    "Fecha Revisión": item.fecha_revision ? formatearFechaMostrar(item.fecha_revision) : '',
                    "Revisado por": item.revisado_por || '',
                    "Recibe": item.personaRecibe || 'S/N',
                    "Observaciones": item.observaciones || ''
                };
            });

            const worksheet = XLSX.utils.json_to_sheet(datosParaExcel);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Reporte Filtrado");

            const sufijoStock = filtroStockActual !== 'todos' ? `_${filtroStockActual}` : '';
            XLSX.writeFile(workbook, `reporte_productos_${vistaActual === 'revisados' ? 'revisados' : filtroEstadoActual}${sufijoStock}_${hoyISO()}.xlsx`);
            toast(`Excel descargado con ${datosFiltrados.length.toLocaleString()} registros.`);
        }

        /* ============ MODAL DE ACCIONES ============ */
        function abrirModalItem(item) {
            itemSeleccionadoActual = item;

            $('modalTituloProducto').innerText = item.producto;
            $('modalCodigos').innerText = `Barra: ${item.codBarra || 'S/C'} | Int: ${item.codInterno || 'S/C'}`;
            $('modalDpto').innerText = (item.departamento || 'GENERAL').toUpperCase();
            $('modalProveedor').innerText = (item.proveedor || 'S/P').toUpperCase();
            $('modalFacturaLote').innerText = `Fac: ${item.numFactura || 'S/F'} | Lote: ${item.lote || 'S/L'}`;
            $('modalCantCostos').innerText = `${item.cantidad || 0} uds. recibidas | Unit: $${(item.costoUnitario || 0).toFixed(2)} | Total: $${(item.costoTotal || 0).toFixed(2)}`;
            $('modalRecibe').innerText = item.personaRecibe || 'S/N';
            $('modalObservaciones').innerText = (item.observaciones || '-') + (estadoEfectivo(item) === 'revisado' ? '  |  ✔ Revisado el ' + formatearFechaMostrar(item.fecha_revision) + ' por ' + (item.revisado_por || 'S/N') + ' → ' + (item.destino || '') : '');

            const btnInhabilitar = $('btnModalInhabilitar');
            if (item.inhabilitado) {
                btnInhabilitar.innerHTML = '✅ Habilitar';
                btnInhabilitar.style.backgroundColor = 'var(--leaf)';
            } else {
                btnInhabilitar.innerHTML = '🚫 Inhabilitar';
                btnInhabilitar.style.backgroundColor = 'var(--dark-inhabilitar)';
            }

            btnInhabilitar.onclick = () => {
                cerrarModal();
                item.inhabilitado = !item.inhabilitado;
                guardarDatosDB([item]).then(ok => {
                    if (!ok) { item.inhabilitado = !item.inhabilitado; return; }
                    toast(item.inhabilitado ? 'Artículo inhabilitado.' : 'Artículo habilitado.', {
                        duration: 6000,
                        action: {
                            label: 'Deshacer',
                            fn: () => { item.inhabilitado = !item.inhabilitado; guardarDatosDB([item]); }
                        }
                    });
                });
            };

            const btnRev = $('btnModalRevisar');
            if (btnRev) {
                const yaRev = estadoEfectivo(item) === 'revisado';
                const stReal = calcularEstado(item.fechaVencimiento).status;
                btnRev.innerHTML = yaRev ? '↩ Quitar revisión' : '✔ Revisado';
                btnRev.hidden = item.inhabilitado || !(yaRev || stReal === 'por_vencer' || stReal === 'vencido');
                btnRev.onclick = async () => {
                    cerrarModal();
                    if (yaRev) return quitarRevision(item);
                    const destino = await pedirDestino('Revisado en piso', 1, item.proveedor);
                    if (destino) marcarRevisados([item], destino);
                };
            }

            $('btnModalEditar').onclick = () => {
                cerrarModal();
                editarItem(item.id);
            };

            $('btnModalKardex').onclick = () => {
                cerrarModal();
                verKardex(item.codBarra);
            };

            $('btnModalEliminar').onclick = () => {
                cerrarModal();
                verificarClaveAdmin(async () => {
                    const ok = await confirmarUI('Eliminar registro', `Se eliminará "${item.producto}" (lote ${item.lote || 'S/L'}). Podrás deshacerlo unos segundos después.`, { textoOk: 'Sí, eliminar', peligro: true });
                    if (ok) await ejecutarEliminacion(item);
                });
            };

            abrirOverlay('modalAcciones');
            setTimeout(() => $('btnModalEditar').focus(), 60);
        }

        function cerrarModal() {
            cerrarOverlay('modalAcciones');
        }

        function cerrarModalFuera(event) {
            if (event.target === $('modalAcciones')) cerrarModal();
        }

        function editarItem(id) {
            const item = registros.find(r => String(r.id) === String(id));

            if (!item) {
                toast('No se encontró el artículo seleccionado. Actualiza la página e intenta de nuevo.', { type: 'error' });
                return;
            }

            $('editId').value = item.id;
            $('codBarra').value = (item.codBarra && item.codBarra !== 'S/C') ? item.codBarra : '';
            $('codInterno').value = (item.codInterno && item.codInterno !== 'S/C') ? item.codInterno : '';
            $('producto').value = item.producto || '';
            $('departamento').value = item.departamento || '';
            $('proveedor').value = item.proveedor || '';
            $('numFactura').value = (item.numFactura && item.numFactura !== 'S/F') ? item.numFactura : '';
            $('personaRecibe').value = (item.personaRecibe && item.personaRecibe !== 'S/N') ? item.personaRecibe : '';
            $('lote').value = (item.lote && item.lote !== 'S/L') ? item.lote : '';
            $('cantidad').value = item.cantidad || 1;
            $('costoUnitario').value = item.costoUnitario || '';
            $('costoTotal').value = item.costoTotal || '';
            $('fechaRecepcion').value = formatearFechaInput(item.fechaRecepcion) || hoyISO();
            $('fechaCaducidad').value = formatearFechaInput(item.fechaVencimiento);
            $('observaciones').value = item.observaciones || '';

            $('btnEliminarForm').style.display = 'inline-flex';
            $('btnCancelarEdicion').style.display = 'inline-flex';
            $('btnGuardarTxt').textContent = 'Guardar cambios';
            $('bannerEdicion').innerHTML = `✏️ Estás editando <strong>${esc(item.producto)}</strong>. Pulsa <kbd>Esc</kbd> para cancelar sin guardar.`;
            $('bannerEdicion').classList.add('show');
            validarFechas();

            abrirPanelRegistro(false);
            $('regMas').open = true;
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => $('producto').focus(), 300);
        }

        /* ============ KARDEX ============ */
        function verKardex(codBarra) {
            const item = registros.find(r => String(r.codBarra) === String(codBarra) || String(r.id) === String(codBarra));

            if (!item) {
                toast('No se encontró el historial para el código especificado.', { type: 'error' });
                return;
            }

            const estado = item.inhabilitado ? { texto: 'INHABILITADO', clase: 'badge-inhabilitado' } : calcularEstado(item.fechaVencimiento);
            const colores = { 'badge-optimo': '#17703d', 'badge-warning': '#8f5600', 'badge-titilar': '#8f5600', 'badge-danger': '#c62828', 'badge-inhabilitado': '#2c3e50', 'badge-sin-fecha': '#5d6f63' };
            const ventanaKardex = window.open('', '_blank', 'width=1100,height=750');

            if (!ventanaKardex) {
                toast('El navegador bloqueó la ventana del Kardex. Permite las ventanas emergentes para este sitio e intenta de nuevo.', { type: 'error', duration: 7000 });
                return;
            }

            const htmlKardex = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Kardex - ${esc(item.producto)}</title>
    <link rel="stylesheet" href="assets/css/print/recepcionyfechas.css">
</head>
<body>
    <div class="print-bar">
        <button class="btn-print">🖨️ Imprimir Kardex</button>
        <button class="btn-close">Cerrar</button>
    </div>
    <div class="header-kardex">
        <div><img src="assets/images/logos/logo.png" alt="Hipergalerias Logo" class="logo-kardex"></div>
        <div class="header-title-container">
            <h1>GALERIA HIPERMARKET 1 C.A</h1>
            <p>Ficha Kardex de Producto</p>
            <p data-layout="recepcionyfechas-emision">Emisión: ${new Date().toLocaleDateString('es-ES')}</p>
        </div>
    </div>
    <div class="info-box full-width">
        <label>Descripción del Producto</label>
        <span>${esc(item.producto)}</span>
    </div>
    <div class="kardex-horizontal-grid">
        <div class="info-box"><label>Código de Barras</label><span>${esc(item.codBarra || 'S/C')}</span></div>
        <div class="info-box"><label>Código Interno</label><span>${esc(item.codInterno || 'S/C')}</span></div>
        <div class="info-box"><label>Departamento</label><span>${esc((item.departamento || 'GENERAL').toUpperCase())}</span></div>
        <div class="info-box"><label>Proveedor</label><span>${esc((item.proveedor || 'S/P').toUpperCase())}</span></div>
        <div class="info-box"><label>N° de Factura</label><span>${esc(item.numFactura || 'S/F')}</span></div>
        <div class="info-box"><label>N° Lote</label><span>${esc(item.lote || 'S/L')}</span></div>
        <div class="info-box"><label>Cantidad Disponible</label><span>${esc(item.cantidad || 0)} Uds.</span></div>
        <div class="info-box"><label>Fecha de Recepción</label><span>${formatearFechaMostrar(item.fechaRecepcion)}</span></div>
        <div class="info-box"><label>Fecha de Vencimiento</label><span>${formatearFechaMostrar(item.fechaVencimiento)}</span></div>
        <div class="info-box"><label>Estatus del Producto</label><span style="color: ${colores[estado.clase] || '#c62828'};">${estado.texto}</span></div>
    </div>
</body>
</html>`;

            ventanaKardex.document.write(htmlKardex);
            ventanaKardex.document.close();
            ventanaKardex.document.querySelector('.btn-print').addEventListener('click', () => ventanaKardex.print());
            ventanaKardex.document.querySelector('.btn-close').addEventListener('click', () => ventanaKardex.close());
        }

        function poblarSugerencias() {
            const unicos = k => [...new Set(registros.map(r => r[k]).filter(v => v && !['S/P', 'GENERAL'].includes(v)))].sort();
            $('dlDptos').innerHTML = unicos('departamento').map(v => `<option value="${esc(v)}">`).join('');
            $('dlProveedores').innerHTML = unicos('proveedor').map(v => `<option value="${esc(v)}">`).join('');
        }

        function actualizarTodo() {
            actualizarDashboard();
            actualizarTabla();
            poblarSugerencias();
        }

        /* ============ IMPORTAR / EXPORTAR ============ */
        function cargarExcel(event) {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = function (e) {
                try {
                    const data = new Uint8Array(e.target.result);
                    const workbook = XLSX.read(data, { type: 'array', cellDates: true, raw: false });
                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

                    if (jsonData.length === 0) {
                        toast('El archivo Excel no contiene datos.', { type: 'warn' });
                        return;
                    }

                    const nuevosRegistros = [];
                    const hoy = hoyISO();
                    let baseId = Date.now();

                    jsonData.forEach((row, index) => {
                        const keys = Object.keys(row);
                        let codBarra = "", codInterno = "", producto = "", departamento = "GENERAL", proveedor = "S/P", numFactura = "S/F", personaRecibe = "S/N", lote = "S/L", cantidad = 1, costoUnitario = 0, costoTotal = 0, fechaRecepcion = hoy, fechaVencimiento = "", observaciones = "";

                        keys.forEach(k => {
                            const kUp = k.trim().toUpperCase();
                            if (kUp.includes("BARRA") || kUp.includes("EAN") || kUp.includes("UPC")) codBarra = row[k];
                            if (kUp.includes("INT") || kUp.includes("CODIGO") || kUp.includes("SKU")) codInterno = row[k];
                            if (kUp.includes("PROD") || kUp.includes("ARTIC") || kUp.includes("DESC") || kUp.includes("NOM")) producto = row[k];
                            if (kUp.includes("DPTO") || kUp.includes("DEP") || kUp.includes("CATEG")) departamento = row[k];
                            if (kUp.includes("PROV") || kUp.includes("ORIG")) proveedor = row[k];
                            if (kUp.includes("FACT") || kUp.includes("FACTURA")) numFactura = row[k];
                            if (kUp.includes("RECIBE") || kUp.includes("RESPONSABLE")) personaRecibe = row[k];
                            if (kUp.includes("LOTE")) lote = row[k];
                            if (kUp.includes("CANT")) cantidad = parseInt(row[k]) || 1;
                            if (kUp.includes("UNIT") || kUp.includes("P.UNIT")) costoUnitario = parseFloat(row[k]) || 0;
                            if (kUp.includes("TOTAL") || kUp.includes("COSTO")) costoTotal = parseFloat(row[k]) || 0;
                            if (kUp.includes("RECEPCION")) fechaRecepcion = row[k];
                            if (kUp.includes("VENC") || kUp.includes("CADUC") || kUp.includes("EXPIR")) fechaVencimiento = row[k];
                            if (kUp.includes("OBS") || kUp.includes("NOTA")) observaciones = row[k];
                        });

                        if (!producto && keys.length > 0) producto = row[keys[0]];
                        if (costoTotal === 0 && costoUnitario > 0 && cantidad > 0) costoTotal = costoUnitario * cantidad;

                        if (producto && String(producto).trim() !== "") {
                            nuevosRegistros.push({
                                id: baseId + index,
                                codBarra: String(codBarra || codInterno || 'S/C'),
                                codInterno: String(codInterno || 'S/C'),
                                producto: String(producto),
                                departamento: String(departamento || 'GENERAL'),
                                proveedor: String(proveedor || 'S/P'),
                                numFactura: String(numFactura || 'S/F'),
                                personaRecibe: String(personaRecibe || 'S/N'),
                                lote: String(lote || 'S/L'),
                                cantidad: cantidad,
                                costoUnitario: costoUnitario,
                                costoTotal: costoTotal,
                                fechaRecepcion: normalizarFechaGuardada(fechaRecepcion || hoy),
                                fechaVencimiento: normalizarFechaGuardada(fechaVencimiento),
                                observaciones: String(observaciones || ''),
                                inhabilitado: false
                            });
                        }
                    });

                    if (nuevosRegistros.length > 0) {
                        toast(`Importando ${nuevosRegistros.length.toLocaleString()} productos…`, { type: 'info', duration: 2500 });
                        guardarDatosDB(nuevosRegistros).then(ok => {
                            if (ok) toast(`Se importaron y guardaron ${nuevosRegistros.length.toLocaleString()} productos.`);
                        });
                    } else {
                        toast('No se encontraron filas válidas en el Excel. Revisa que tenga una columna con el nombre del producto.', { type: 'warn', duration: 6000 });
                    }

                    $('excelFileInput').value = '';
                } catch (err) {
                    console.error(err);
                    toast('No se pudo leer el archivo Excel. Verifica que no esté dañado.', { type: 'error' });
                }
            };
            reader.readAsArrayBuffer(file);
        }

        function exportarRespaldoJSON() {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(registros, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute("href", dataStr);
            downloadAnchor.setAttribute("download", `respaldo_recepcion_hipergalerias_${hoyISO()}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            toast('Respaldo descargado.');
        }

        /* ============ TEMA ============ */
        function aplicarTema(oscuro) {
            document.body.classList.toggle('theme-dark', oscuro);
        }

        function inicializarTema() {
            const guardada = localStorage.getItem('hipergalerias_theme');
            const esOscuro = guardada ? guardada === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
            aplicarTema(esOscuro);
        }

        function actualizarContadorInhabilitados() {
            const total = registros.filter(item => item.inhabilitado).length;
            const el = $('contadorInhabilitados');
            if (el) el.innerText = total.toLocaleString();
        }

        /* ============ ATAJOS DE TECLADO ============ */
        document.addEventListener('keydown', e => {
            const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
            const modalAbierto = document.querySelector('.modal-overlay[style*="flex"]');
            const panelAbierto = !$('regPanel').hidden;

            if (e.key === 'Escape') {
                if (!$('userDropdown').hidden) cerrarUserMenu();
                else if (!$('stockPop').hidden) cerrarStockMenu();
                else if ($('modalClaveSeguridad').style.display === 'flex') cerrarModalClave(false);
                else if ($('modalAcciones').style.display === 'flex') cerrarModal();
                else if ($('editId').value) { cancelarEdicionForm(); cerrarPanelRegistro(); }
                else if (panelAbierto) cerrarPanelRegistro();
            } else if (e.key === '/' && !enCampo && !modalAbierto) {
                e.preventDefault();
                $('inputBuscar').focus();
            } else if ((e.key === 'n' || e.key === 'N') && !enCampo && !modalAbierto && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                abrirPanelRegistro();
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !modalAbierto && panelAbierto) {
                e.preventDefault();
                $('formRecepcion').requestSubmit();
            }
        });

        /* ============ PANEL DE REGISTRO RÁPIDO ============ */
        function abrirPanelRegistro(enfocar = true) {
            $('regPanel').hidden = false;
            const b = $('btnAbrirRegistro');
            b.style.display = 'none';
            b.setAttribute('aria-expanded', 'true');
            if (enfocar) setTimeout(() => $('codBarra').focus(), 60);
        }

        function cerrarPanelRegistro() {
            $('regPanel').hidden = true;
            const b = $('btnAbrirRegistro');
            b.style.display = '';
            b.setAttribute('aria-expanded', 'false');
        }

        // Enter en Cantidad pasa a Vencimiento; Enter en Vencimiento guarda
        $('cantidad').addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); $('fechaCaducidad').focus(); }
        });

        /* ============ MENÚ DESPLEGABLE DE STOCK ============ */
        const ETIQ_STOCK = { todos: 'Stock', con_stock: 'Con existencia', sin_stock: 'Sin existencia', negativos: 'Negativos', piso_cero: 'Piso en 0', deposito_cero: 'Depósito en 0', pedir_proveedor: 'Pedir a proveedor' };

        function toggleStockMenu(forzar) {
            const pop = $('stockPop');
            const abrir = typeof forzar === 'boolean' ? forzar : pop.hidden;
            pop.hidden = !abrir;
            $('stockTrigger').setAttribute('aria-expanded', abrir);
        }
        function cerrarStockMenu() { toggleStockMenu(false); }
        document.addEventListener('click', e => { if (!e.target.closest('#stockMenu')) cerrarStockMenu(); });

        function marcarStockUI(tipo) {
            document.querySelectorAll('#stockPop .menu-opt[data-stock-filter]').forEach(b => {
                const on = b.dataset.stockFilter === tipo;
                b.classList.toggle('active', on);
                b.setAttribute('aria-checked', on);
            });
            $('stockTriggerTxt').textContent = tipo === 'todos' ? 'Stock' : 'Stock: ' + ETIQ_STOCK[tipo];
            $('stockTrigger').classList.toggle('active', tipo !== 'todos');
        }

        /* ============ INICIO ============
           Orden a prueba de bucles:
           1) Supabase valida la sesión  -> se quita "Verificando sesión…"
           2) Se cargan los registros (Supabase)
           3) El stock (tabla stock_real de Supabase) se pide aparte, sin bloquear nada
           Cada paso está aislado con try/catch.                          */
        async function hgRolPermitido(session, roles) {
            if (!session || !session.user) return true;
            try {
                const rol = (typeof window.hgRolActual === 'function')
                    ? await window.hgRolActual(session)
                    : (((await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle()).data || {}).rol || 'empleado');
                return roles.includes(rol);
            } catch (e) {
                console.warn('No se pudo verificar el rol:', e);
                return false;
            }
        }

        window.addEventListener('DOMContentLoaded', async () => {
            try { inicializarTema(); } catch (e) { console.error(e); }

            $('tablaRegistros').innerHTML = Array.from({ length: 8 }, () =>
                `<tr>${Array.from({ length: 8 }, (_, i) => `<td><span class="skel" style="width:${i === 2 ? 180 : 60}px"></span></td>`).join('')}</tr>`
            ).join('');

            $('fechaRecepcion').addEventListener('change', validarFechas);
            $('fechaCaducidad').addEventListener('change', validarFechas);
            $('btnLimpiar').addEventListener('click', () => { limpiarFiltros(); $('inputBuscar').focus(); });

            if (typeof supabaseClient === 'undefined' || !supabaseClient) {
                window.location.href = 'index.html';
                return;
            }

            try {
                const { data: { session } } = await supabaseClient.auth.getSession();
                if (!session || !(await hgRolPermitido(session, window.hgRolesModulo.recepcion))) {
                    window.location.replace('index.html');
                    return;
                }
                claveRecepcion = `${supabaseClient.supabaseUrl}:${session.user.id}`;
                gestionarEstadoSesion(session);

                // No consultar PostgREST dentro del bloqueo interno de Supabase Auth.
                supabaseClient.auth.onAuthStateChange((_event, s) => {
                    if (s?.user.id !== session.user.id) {
                        const anterior = claveRecepcion;
                        claveRecepcion = null;
                        if (anterior) { void recepcionCache.borrar(anterior); void stockCache.borrar(anterior); }
                        window.location.replace('index.html');
                        return;
                    }
                    if (_event === 'INITIAL_SESSION') return;
                    setTimeout(async () => {
                        if (!claveRecepcion) return;
                        if (!(await hgRolPermitido(s, window.hgRolesModulo.recepcion))) {
                            if (claveRecepcion) { void recepcionCache.borrar(claveRecepcion); void stockCache.borrar(claveRecepcion); }
                            claveRecepcion = null;
                            window.location.replace('index.html');
                        } else if (claveRecepcion) gestionarEstadoSesion(s);
                    }, 0);
                });
            } catch (e) {
                console.error('Error verificando sesión:', e);
            }

            try {
                await cargarDatosDB();
            } catch (e) {
                console.error('Error cargando datos:', e);
                toast('Error cargando los registros. Reintenta.', { type: 'error' });
            }
        });

        /* ===== COMPUERTA DE SESIÓN ===== */
        (function () {
            const gate = $('authGate');
            const abrir = () => { if (gate) gate.classList.add('done'); };
            const original = gestionarEstadoSesion;

            window.gestionarEstadoSesion = function (session) {
                try { original(session); } finally {
                    if (session && session.user) abrir();
                }
            };

            // Seguro anti-bucle: pase lo que pase, la pantalla de carga se quita a los 6 s
            setTimeout(abrir, 6000);
        })();
