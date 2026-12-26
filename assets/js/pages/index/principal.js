        // --- MANEJO DE MODO OSCURO ---
        function toggleDarkTheme(isDark) {
            document.body.classList.toggle('dark-mode', isDark);
            localStorage.setItem('hipergalerias_theme', isDark ? 'dark' : 'light');
        }

        function cargarTemaGuardado() {
            const tema = localStorage.getItem('hipergalerias_theme');
            document.body.classList.toggle('dark-mode', tema === 'dark');
        }

        // --- AYUDAS DE INTERFAZ (solo visuales) ---
        const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

        function alternarPassword() {
            const input = document.getElementById('loginPassword');
            const btn = document.getElementById('pwToggle');
            const oculto = input.type === 'password';
            input.type = oculto ? 'text' : 'password';
            btn.innerText = oculto ? '🙈' : '👁️';
            btn.setAttribute('aria-label', oculto ? 'Ocultar contraseña' : 'Mostrar contraseña');
        }

        function irAModulo(url) {
            document.body.classList.add('leaving');
            setTimeout(() => { window.location.href = url; }, 220);
        }

        // --- MENÚ DE USUARIO (avatar + desplegable) ---
        function toggleUserMenu() {
            const m = document.getElementById('userDropdown');
            const abrir = m.hidden;
            m.hidden = !abrir;
            const t = document.getElementById('userTrigger');
            if (t) { t.classList.toggle('open', abrir); t.setAttribute('aria-expanded', abrir); }
        }

        function cerrarUserMenu() {
            const m = document.getElementById('userDropdown');
            if (!m || m.hidden) return;
            m.hidden = true;
            const t = document.getElementById('userTrigger');
            if (t) { t.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); }
        }

        document.addEventListener('click', e => { if (!e.target.closest('#userMenu')) cerrarUserMenu(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarUserMenu(); });

        // --- AVISO DE BIENVENIDA (1.5 s, una vez por sesión del navegador) ---
        let bienvenidaTimer;
        function mostrarBienvenida(nombre, uid) {
            const clave = 'hipergalerias_bienvenida_' + uid;
            try {
                if (sessionStorage.getItem(clave)) return;
                sessionStorage.setItem(clave, '1');
            } catch (e) { }
            const t = document.getElementById('welcomeToast');
            t.innerHTML = '<span aria-hidden="true">👋</span><span>Bienvenido, <strong>' + esc(nombre) + '</strong></span>';
            clearTimeout(bienvenidaTimer);
            void t.offsetWidth;
            t.classList.add('show');
            bienvenidaTimer = setTimeout(() => t.classList.remove('show'), 1500);
        }

        function limpiarBienvenida() {
            try {
                Object.keys(sessionStorage)
                    .filter(k => k.startsWith('hipergalerias_bienvenida_'))
                    .forEach(k => sessionStorage.removeItem(k));
            } catch (e) { }
        }

        // --- ICONOS LOTTIE (solo se animan al pasar el cursor sobre el módulo) ---
        function iniciarIconosLottie() {
            document.querySelectorAll('.module-card:not(.disabled)').forEach(card => {
                const icono = card.querySelector('.lottie-icon');
                if (!icono) return;
                const reproducir = () => { if (icono.dotLottie) icono.dotLottie.play(); };
                const detener = () => { if (icono.dotLottie) icono.dotLottie.stop(); };
                card.addEventListener('mouseenter', reproducir);
                card.addEventListener('mouseleave', detener);
                card.addEventListener('focusin', reproducir);
                card.addEventListener('focusout', detener);
            });

            setTimeout(() => {
                if (!customElements.get('dotlottie-wc')) {
                    document.querySelectorAll('.lottie-icon').forEach(el => {
                        el.replaceWith(document.createTextNode(el.dataset.emoji));
                    });
                }
            }, 4000);
        }

        // --- AUTENTICACIÓN Y BLOQUEO DE PANTALLA ---
        function abrirModalLogin() {
            document.getElementById('loginModal').classList.add('active');
            document.body.style.overflow = 'hidden';
            document.getElementById('loginError').style.display = 'none';
            setTimeout(() => document.getElementById('loginEmail').focus(), 250);
        }

        function cerrarModalLogin() {
            document.getElementById('loginModal').classList.remove('active');
            document.body.style.overflow = 'auto';
        }

        function usuarioLogin(valor) { return valor.split('@')[0].replace(/\s/g, ''); }
        function correoLogin() {
            const campo = document.getElementById('loginEmail');
            campo.value = usuarioLogin(campo.value);
            return campo.value + '@hipermarket.com';
        }
        document.getElementById('loginEmail').addEventListener('input', e => {
            e.target.value = usuarioLogin(e.target.value);
        });
        async function ejecutarLogin(e) {
            e.preventDefault();
            const email = correoLogin();
            const password = document.getElementById('loginPassword').value;
            const errorDiv = document.getElementById('loginError');
            const btnSubmit = document.getElementById('btnSubmitLogin');

            errorDiv.style.display = 'none';
            btnSubmit.innerText = 'Verificando...';
            btnSubmit.disabled = true;

            if (typeof supabaseClient === 'undefined') {
                alert("Atención: No se ha encontrado la configuración de Supabase en 'conexion.js'.");
                btnSubmit.innerText = 'Ingresar';
                btnSubmit.disabled = false;
                return;
            }

            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email: email,
                password: password
            });

            btnSubmit.innerText = 'Ingresar';
            btnSubmit.disabled = false;

            if (error) {
                errorDiv.innerText = 'Error: ' + (error.message === 'Invalid login credentials' ? 'Credenciales incorrectas. Revisa tu correo y contraseña e inténtalo de nuevo.' : error.message);
                errorDiv.style.display = 'block';
            } else {
                cerrarModalLogin();
                document.getElementById('loginForm').reset();
            }
        }

        async function ejecutarLogout() {
            cerrarUserMenu();
            if (typeof supabaseClient !== 'undefined') {
                await supabaseClient.auth.signOut({ scope: 'local' });
            }
        }

        function gestionarEstadoSesion(session) {
            const authContainer = document.getElementById('userAuthContainer');

            if (session && session.user) {
                cerrarModalLogin();
                configurarModulosPorRol(session);

                const metadata = session.user.user_metadata || {};
                const nombre = metadata.display_name || metadata.full_name || session.user.email.split('@')[0];
                const nombreFormateado = nombre.charAt(0).toUpperCase() + nombre.slice(1);
                const inicial = nombreFormateado.charAt(0);
                const abierto = !document.getElementById('userDropdown').hidden;

                if (authContainer) {
                    authContainer.innerHTML = `
                <button type="button" class="utrigger${abierto ? ' open' : ''}" id="userTrigger" aria-label="Menú de ${esc(nombreFormateado)}" aria-haspopup="true" aria-expanded="${abierto}" data-accion-click="toggleUserMenu">
                    <span class="av">${esc(inicial)}<i class="on"></i></span>
                    <span class="uname">${esc(nombreFormateado)}</span>
                    <span class="chev">▾</span>
                </button>
            `;
                }
                document.getElementById('umAvatar').textContent = inicial;
                document.getElementById('umNombre').textContent = nombreFormateado;
                document.getElementById('umEmail').textContent = session.user.email || '';
                mostrarBienvenida(nombreFormateado, session.user.id);
            } else {
                configurarModulosPorRol(null);
                cerrarUserMenu();
                limpiarBienvenida();
                abrirModalLogin();
                if (authContainer) {
                    authContainer.innerHTML = `
                <button class="btn-login-trigger" data-accion-click="abrirModalLogin">🔑 Iniciar Sesión</button>
            `;
                }
            }
        }

        // --- MÓDULOS RESTRINGIDOS POR ROL (5: Auditoría | 6: Proveedores y Devoluciones) ---
        let pend5Original = null, pend6Original = null, configurandoRoles = false;

        async function metricasAuditoria() {
            try {
                const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
                const base = () => supabaseClient.from('auditoria').select('id', { count: 'exact', head: true });
                const [a, b] = await Promise.all([
                    base().gte('creado_en', hoy.toISOString()),
                    base().neq('severidad', 'info').is('revisado_en', null)
                ]);
                const hoyN = a.count ?? 0, pendN = b.count ?? 0;
                const hoyEl = document.getElementById('val-mod5-hoy');
                const pendEl = document.getElementById('val-mod5-pend');
                if (hoyEl) hoyEl.innerText = hoyN.toLocaleString('es-ES');
                if (pendEl) pendEl.innerText = pendN.toLocaleString('es-ES');
                actualizarColorMetrica('box-mod5-hoy', hoyN, 'blue');
                actualizarColorMetrica('box-mod5-pend', pendN, 'red');
            } catch (e) { console.warn('Auditoría: no se pudieron leer las métricas', e); }
        }

        async function metricasProveedores() {
            try {
                // Reclamos pendientes desde localStorage
                const DESTINOS_INT = [
                    '❄️ Cava / Cocina Gourmet',
                    '🥖 Panadería / Pastelería',
                    '🥩 Carnicería / Charcutería',
                    '🏷️ Descuento Empleados',
                    '🗑️ Merma / Desecho'
                ];
                const averias = leerLocal('hipergalerias_averias_v7');
                const pendN = averias.filter(a => !String(a.estatus || '').includes('✅') && !DESTINOS_INT.includes(a.modalidad)).length;
                const pendEl = document.getElementById('val-mod6-pend');
                if (pendEl) pendEl.innerText = pendN.toLocaleString('es-ES');
                actualizarColorMetrica('box-mod6-pend', pendN, 'orange');

                // Proveedores con política configurada en Supabase
                const { count, error } = await supabaseClient
                    .from('proveedores')
                    .select('supply_id', { count: 'exact', head: true })
                    .not('modalidad', 'is', null);
                if (!error) {
                    const polN = count ?? 0;
                    const polEl = document.getElementById('val-mod6-pol');
                    if (polEl) polEl.innerText = polN.toLocaleString('es-ES');
                    actualizarColorMetrica('box-mod6-pol', polN, 'green');
                }
            } catch (e) { console.warn('Proveedores: no se pudieron leer las métricas', e); }
        }

        async function configurarModulosPorRol(session) {
            if (configurandoRoles) return;
            configurandoRoles = true;
            try {
                const quitarMod5 = () => {
                    const c = document.getElementById('cardAuditoria');
                    if (c && pend5Original) { c.replaceWith(pend5Original); pend5Original = null; }
                };
                const quitarMod6 = () => {
                    const c = document.getElementById('cardProveedores');
                    if (c && pend6Original) { c.replaceWith(pend6Original); pend6Original = null; }
                };

                if (!session || typeof supabaseClient === 'undefined') {
                    quitarMod5();
                    quitarMod6();
                    return;
                }

                let rol = null;
                if (typeof window.hgRolActual === 'function') {
                    rol = await window.hgRolActual(session);
                } else {
                    const { data: p } = await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle();
                    rol = p && p.rol;
                }

                // Módulo 5: Auditoría (solo auditor / admin)
                if (rol && ['auditor', 'admin'].includes(rol)) {
                    if (document.getElementById('cardAuditoria')) {
                        metricasAuditoria();
                    } else {
                        const slot5 = document.getElementById('slotPendiente5');
                        if (slot5) {
                            pend5Original = slot5;
                            const card5 = document.createElement('article');
                            card5.className = 'module-card';
                            card5.id = 'cardAuditoria';
                            card5.style.setProperty('--i', 4);
                            card5.innerHTML = `
                                <div>
                                    <div class="module-header"><div class="module-icon" aria-hidden="true">🛡️</div>
                                        <div class="module-title-zone"><h3>Auditoría</h3><p class="module-desc">Quién cambió qué, cuándo y por qué en todos los módulos.</p></div></div>
                                    <div class="dashboard-metrics">
                                        <div class="metric-box" id="box-mod5-hoy" title="Cambios registrados hoy"><span class="metric-title">Cambios hoy</span><span class="metric-value" id="val-mod5-hoy">0</span></div>
                                        <div class="metric-box" id="box-mod5-pend" title="Eventos críticos o de atención sin revisar"><span class="metric-title">Sin revisar</span><span class="metric-value" id="val-mod5-pend">0</span></div>
                                    </div>
                                </div>
                                <a href="auditoria.html" class="btn-module" data-accion-click="modulo">Ingresar al Módulo <span>➔</span></a>`;
                            slot5.replaceWith(card5);
                            metricasAuditoria();
                        }
                    }
                } else {
                    quitarMod5();
                }

                // Módulo 6: Proveedores y Devoluciones (solo admin / compras / sistemas)
                if (rol && ['admin', 'compras', 'sistemas'].includes(rol)) {
                    if (document.getElementById('cardProveedores')) {
                        metricasProveedores();
                    } else {
                        const slot6 = document.getElementById('slotPendiente6');
                        if (slot6) {
                            pend6Original = slot6;
                            const card6 = document.createElement('article');
                            card6.className = 'module-card';
                            card6.id = 'cardProveedores';
                            card6.style.setProperty('--i', 5);
                            card6.innerHTML = `
                                <div>
                                    <div class="module-header"><div class="module-icon" aria-hidden="true">🚚</div>
                                        <div class="module-title-zone"><h3>Proveedores y Devoluciones</h3><p class="module-desc">Escáner de políticas de devolución, proveedores y averías.</p></div></div>
                                    <div class="dashboard-metrics">
                                        <div class="metric-box" id="box-mod6-pol" title="Proveedores con política de devolución configurada"><span class="metric-title">Con Política</span><span class="metric-value" id="val-mod6-pol">0</span></div>
                                        <div class="metric-box" id="box-mod6-pend" title="Reclamos de averías pendientes por resolver"><span class="metric-title">Reclamos Pend.</span><span class="metric-value" id="val-mod6-pend">0</span></div>
                                    </div>
                                </div>
                                <a href="proveedores.html" class="btn-module" data-accion-click="modulo">Ingresar al Módulo <span>➔</span></a>`;
                            slot6.replaceWith(card6);
                            metricasProveedores();
                        }
                    }
                } else {
                    quitarMod6();
                }
            } finally {
                configurandoRoles = false;
            }
        }

        async function protegerEnlaceModulo(event, url) {
            event.preventDefault();
            if (typeof supabaseClient === 'undefined') {
                irAModulo(url);
                return;
            }

            const { data: { session } } = await supabaseClient.auth.getSession();
            if (!session) {
                abrirModalLogin();
            } else {
                irAModulo(url);
            }
        }

        // --- LECTURA DE DATOS ---
        async function leerTodo(tabla, columnas = '*') {
            const out = [], paso = 1000;
            for (let desde = 0; ; desde += paso) {
                const { data, error } = await supabaseClient
                    .from(tabla).select(columnas).order('id').range(desde, desde + paso - 1);
                if (error) throw error;
                out.push(...data);
                if (data.length < paso) break;
            }
            return out;
        }

        // Descuentos: misma lógica que descuentos.html (se agrupa por cédula)
        function resumirDescuentos(filas) {
            const n = v => parseFloat(v) || 0;
            const cuentas = {};
            filas.forEach(f => {
                const ced = String(f.cedula || '').trim();
                const c = cuentas[ced] || (cuentas[ced] = { abonado: 0, saldo: 0 });
                c.abonado += n(f.monto_abonado);
                c.saldo += n(f.saldo_pendiente ?? f.total_deuda);
            });
            let pendientes = 0, parciales = 0, porCobrar = 0;
            Object.values(cuentas).forEach(c => {
                if (c.saldo > 0.01) {
                    porCobrar += c.saldo;
                    if (c.abonado > 0.01) parciales++; else pendientes++;
                }
            });
            return { pendientes, parciales, porCobrar };
        }

        const leerLocal = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };

        // --- METRICAS Y DASHBOARD ---
        function actualizarColorMetrica(boxId, valor, tipoAlerta) {
            const box = document.getElementById(boxId);
            if (!box) return;

            box.classList.remove('state-alert-orange', 'state-alert-red', 'state-alert-green', 'state-alert-blue');

            let numValor = typeof valor === 'string' ? parseFloat(valor.replace(/[^0-9.-]+/g, '')) : valor;

            if (!isNaN(numValor) && numValor > 0) {
                if (tipoAlerta === 'red') box.classList.add('state-alert-red');
                else if (tipoAlerta === 'orange') box.classList.add('state-alert-orange');
                else if (tipoAlerta === 'blue') box.classList.add('state-alert-blue');
                else box.classList.add('state-alert-green');
            }
        }

        let sincronizando = false;

        async function sincronizarDashboard() {
            if (sincronizando) return;
            sincronizando = true;
            try {
                const set = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; };
                const hayDB = typeof supabaseClient !== 'undefined' && supabaseClient;
                const session = hayDB ? (await supabaseClient.auth.getSession()).data.session : null;
                if (!session) return;
                const rol = await window.hgRolActual(session);

                // Módulo 1: Recepción y Fechas
                if (window.hgRolesModulo.recepcion.includes(rol)) {
                let optimos = parseInt(localStorage.getItem('dashboard_mod1_optimos') || 0);
                let porVencer = parseInt(localStorage.getItem('dashboard_mod1_porvencer') || 0);
                let vencidos = parseInt(localStorage.getItem('dashboard_mod1_vencidos') || 0);

                set('val-mod1-optimos', optimos);
                set('val-mod1-porvencer', porVencer);
                set('val-mod1-vencidos', vencidos);

                actualizarColorMetrica('box-mod1-optimos', optimos, 'green');
                actualizarColorMetrica('box-mod1-porvencer', porVencer, 'orange');
                actualizarColorMetrica('box-mod1-vencidos', vencidos, 'red');
                }

                // Módulo 2: Descuentos Empleados
                if (window.hgRolesModulo.descuentos.includes(rol)) try {
                    let r = null;

                    if (hayDB) {
                        try {
                            const CK = 'hg_cache_descuentos:' + session.user.id;
                            const c = JSON.parse(sessionStorage.getItem(CK) || 'null');
                            if (c && Date.now() - c.t < 10 * 60 * 1000) {
                                r = c.r;
                            } else {
                                const filas = await leerTodo('descuento_empleados', 'id,cedula,total_deuda,monto_abonado,saldo_pendiente');
                                r = resumirDescuentos(filas);
                                sessionStorage.setItem(CK, JSON.stringify({ t: Date.now(), r }));
                            }
                        } catch (err) {
                            console.warn('Descuentos: no se pudo leer Supabase', err);
                        }
                    }

                    if (!r) {
                        const g = JSON.parse(localStorage.getItem('hipergalerias_dashboard_resumen') || 'null');
                        r = g
                            ? { pendientes: g.pendientes || 0, parciales: g.parciales || 0, porCobrar: parseFloat(g.saldoPendienteTotal) || 0 }
                            : { pendientes: 0, parciales: 0, porCobrar: 0 };
                    }

                    set('val-mod2-pendientes', r.pendientes.toLocaleString('es-ES'));
                    set('val-mod2-parciales', r.parciales.toLocaleString('es-ES'));
                    set('val-mod2-porcobrar', '$' + r.porCobrar.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

                    actualizarColorMetrica('box-mod2-pendientes', r.pendientes, 'orange');
                    actualizarColorMetrica('box-mod2-parciales', r.parciales, 'orange');
                    actualizarColorMetrica('box-mod2-porcobrar', r.porCobrar, 'red');
                } catch (e) {
                    console.error("Error al sincronizar descuentos en el index:", e);
                }

                // Módulo 3: Recetas y Costos
                if (window.hgRolesModulo.recetas.includes(rol)) try {
                    let totalInsumos = null, totalRecetas = null;

                    if (hayDB) {
                        const [rI, rR] = await Promise.allSettled([
                            supabaseClient.from('insumos').select('*', { count: 'exact', head: true }),
                            supabaseClient.from('recetas').select('*', { count: 'exact', head: true })
                        ]);
                        if (rI.status === 'fulfilled' && !rI.value.error && rI.value.count !== null) totalInsumos = rI.value.count;
                        if (rR.status === 'fulfilled' && !rR.value.error && rR.value.count !== null) totalRecetas = rR.value.count;
                    }

                    if (totalInsumos === null) totalInsumos = leerLocal('hipergalerias_insumos_db').length;
                    if (totalRecetas === null) totalRecetas = leerLocal('hipergalerias_recetas_db').length;

                    set('val-mod3-recetas', totalRecetas.toLocaleString('es-ES'));
                    set('val-mod3-ingredientes', totalInsumos.toLocaleString('es-ES'));

                    actualizarColorMetrica('box-mod3-recetas', totalRecetas, 'green');
                    actualizarColorMetrica('box-mod3-ingredientes', totalInsumos, 'blue');
                } catch (e) {
                    console.error("Error al sincronizar recetas en el index:", e);
                    set('val-mod3-recetas', '0');
                    set('val-mod3-ingredientes', '0');
                }

                // Módulo 4: TI Equipos
                try {
                    const tiDB = JSON.parse(localStorage.getItem('hipergalerias_ti')) || [];
                    set('val-mod4-equipos', tiDB.length);
                    set('val-mod4-mant', '0');

                    actualizarColorMetrica('box-mod4-equipos', tiDB.length, 'green');
                    actualizarColorMetrica('box-mod4-mant', 0, 'orange');
                } catch (e) {
                    console.error("Error al sincronizar TI Equipos en el index:", e);
                }

                document.getElementById('modulesGrid').classList.remove('is-loading');
            } finally {
                sincronizando = false;
            }
        }

        // ===== TASA BCV =====
        function fmtBs(n) {
            return Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
        function fmtFecha(iso) {
            const [y, m, d] = String(iso).split('-');
            return d + '/' + m;
        }
        async function obtenerTasasBCV() {
            try {
                const r = await fetch('https://rates.dolarvzla.com/bcv/current.json', { cache: 'no-cache' });
                if (!r.ok) throw new Error('HTTP ' + r.status);
                const j = await r.json();
                if (!(j && j.current && j.current.usd && j.previous && j.previous.usd)) throw new Error('Formato inesperado');
                return {
                    hoy: { fecha: j.current.date, usd: j.current.usd },
                    ayer: { fecha: j.previous.date, usd: j.previous.usd }
                };
            } catch (e) {
                console.warn('Tasa BCV directa no disponible, probando respaldo', e);
            }
            if (typeof supabaseClient === 'undefined') throw new Error('Sin fuente de tasa');
            const { data, error } = await supabaseClient
                .from('tasas_bcv').select('fecha, usd')
                .order('fecha', { ascending: false }).limit(2);
            if (error) throw error;
            if (!data || !data.length) throw new Error('Sin datos de tasa');
            return { hoy: data[0], ayer: data[1] };
        }
        async function cargarTasaBCV() {
            const box = document.getElementById('tasaBcv');
            if (!box) return;
            box.classList.add('show', 'cargando');
            try {
                const { hoy, ayer } = await obtenerTasasBCV();
                document.getElementById('tbFecha').textContent = fmtFecha(hoy.fecha);
                document.getElementById('tbHoy').innerHTML = '<small>Bs</small>' + fmtBs(hoy.usd);
                const elAyer = document.getElementById('tbAyer');
                const elPrev = document.getElementById('tbPrevVal');
                const elVar = document.getElementById('tbVar');
                if (ayer) {
                    if (elAyer) elAyer.textContent = 'Anterior ' + fmtFecha(ayer.fecha);
                    if (elPrev) elPrev.textContent = fmtBs(ayer.usd);
                    const pct = (hoy.usd - ayer.usd) / ayer.usd * 100;
                    if (elVar) {
                        elVar.textContent = (pct >= 0 ? '▲ ' : '▼ ') + Math.abs(pct).toFixed(2) + '%';
                        elVar.className = 'tb-var ' + (pct >= 0 ? 'up' : 'down');
                    }
                } else {
                    if (elAyer) elAyer.textContent = 'Anterior';
                    if (elPrev) elPrev.textContent = '--';
                    if (elVar) { elVar.textContent = ''; elVar.className = 'tb-var'; }
                }
            } catch (err) {
                console.warn('Tasa BCV no disponible', err);
                document.getElementById('tbFecha').textContent = '';
                document.getElementById('tbHoy').innerHTML = '<small>Bs</small>--';
                const elAyer = document.getElementById('tbAyer');
                const elPrev = document.getElementById('tbPrevVal');
                const elVar = document.getElementById('tbVar');
                if (elAyer) elAyer.textContent = 'Anterior';
                if (elPrev) elPrev.textContent = 'No disponible';
                if (elVar) { elVar.textContent = ''; elVar.className = 'tb-var'; }
            } finally {
                box.classList.remove('cargando');
            }
        }
        setInterval(() => { if (document.visibilityState === 'visible') cargarTasaBCV(); }, 30 * 60 * 1000);

        window.addEventListener('DOMContentLoaded', async () => {
            cargarTemaGuardado();

            if (typeof supabaseClient !== 'undefined') {
                const { data: { session } } = await supabaseClient.auth.getSession();
                gestionarEstadoSesion(session);

                if (session) { await sincronizarDashboard(); cargarTasaBCV(); }
                else document.getElementById('modulesGrid').classList.remove('is-loading');

                let uidPrev = session?.user?.id ?? null;
                supabaseClient.auth.onAuthStateChange((evento, s) => {
                    const uid = s?.user?.id ?? null;
                    if (uid === uidPrev) return;
                    uidPrev = uid;
                    gestionarEstadoSesion(s);
                    if (s) setTimeout(() => { sincronizarDashboard(); cargarTasaBCV(); }, 0);
                });
            } else {
                await sincronizarDashboard();
                abrirModalLogin();
            }
        });

        window.addEventListener('storage', e => {
            if (e.key && /^(dashboard_|hipergalerias_(ti|dashboard_resumen|insumos_db|recetas_db))/.test(e.key)) sincronizarDashboard();
            if (e.key === 'hipergalerias_averias_v7' && document.getElementById('cardProveedores')) metricasProveedores();
        });

        window.addEventListener('storage', e => {
            if (e.key === 'hipergalerias_theme') {
                const d = e.newValue === 'dark';
                toggleDarkTheme(d);
            }
        });

        // ===== LOGIN MEJORADO =====
        (function () {
            const KEY_MAIL = 'hipergalerias_login_email';
            const SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
            const EYE = SVG + '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
            const EYE_OFF = SVG + '<path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 4.06-5.06M9.9 4.24A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="m2 2 20 20"/></svg>';

            const $ = id => document.getElementById(id);

            function limpiarError() {
                $('loginError').style.display = 'none';
                $('loginEmail').classList.remove('invalid');
                $('loginPassword').classList.remove('invalid');
            }

            function mostrarError(msg) {
                const box = $('loginError');
                box.innerHTML = '<span aria-hidden="true">⚠️</span><span>' + esc(msg) + '</span>';
                box.style.display = 'flex';
                $('loginEmail').classList.add('invalid');
                $('loginPassword').classList.add('invalid');
                const card = $('loginCard');
                card.classList.remove('shake');
                void card.offsetWidth;
                card.classList.add('shake');
                card.addEventListener('animationend', () => card.classList.remove('shake'), { once: true });
            }

            function restaurarBoton() {
                const b = $('btnSubmitLogin');
                b.disabled = false;
                b.classList.remove('loading');
                b.textContent = 'Ingresar';
            }

            window.alternarPassword = function () {
                const input = $('loginPassword');
                const btn = $('pwToggle');
                const oculto = input.type === 'password';
                input.type = oculto ? 'text' : 'password';
                btn.innerHTML = oculto ? EYE_OFF : EYE;
                btn.setAttribute('aria-label', oculto ? 'Ocultar contraseña' : 'Mostrar contraseña');
            };

            window.abrirModalLogin = function () {
                $('loginModal').classList.add('active');
                document.body.style.overflow = 'hidden';
                limpiarError();
                const em = $('loginEmail');
                try {
                    const guardado = localStorage.getItem(KEY_MAIL);
                    if (guardado && !em.value) { em.value = usuarioLogin(guardado); $('loginRemember').checked = true; }
                } catch (e) { }
                setTimeout(() => (em.value ? $('loginPassword') : em).focus(), 350);
            };

            window.ejecutarLogin = async function (e) {
                e.preventDefault();
                const email = correoLogin();
                const password = $('loginPassword').value;
                const btn = $('btnSubmitLogin');

                limpiarError();
                btn.disabled = true;
                btn.classList.add('loading');
                btn.innerHTML = '<span class="btn-spin"></span>Verificando…';

                if (typeof supabaseClient === 'undefined') {
                    restaurarBoton();
                    mostrarError("No se encontró la configuración de Supabase en 'conexion.js'.");
                    return;
                }

                let error = null;
                try {
                    const r = await supabaseClient.auth.signInWithPassword({ email, password });
                    error = r.error;
                } catch (err) {
                    error = err;
                }
                restaurarBoton();

                if (error) {
                    const msg = error.message === 'Invalid login credentials'
                        ? 'Credenciales incorrectas. Revisa tu correo y contraseña e inténtalo de nuevo.'
                        : (error.message || 'No se pudo iniciar sesión. Revisa tu conexión.');
                    mostrarError(msg);
                    $('loginPassword').focus();
                    $('loginPassword').select();
                } else {
                    try {
                        if ($('loginRemember').checked) localStorage.setItem(KEY_MAIL, email);
                        else localStorage.removeItem(KEY_MAIL);
                    } catch (err) { }
                    cerrarModalLogin();
                    $('loginForm').reset();
                    if ($('loginPassword').type === 'text') alternarPassword();
                }
            };

            const pass = $('loginPassword');
            const caps = e => $('capsHint').classList.toggle('show', !!(e.getModifierState && e.getModifierState('CapsLock')));
            pass.addEventListener('keydown', caps);
            pass.addEventListener('keyup', caps);
            pass.addEventListener('blur', () => $('capsHint').classList.remove('show'));
            ['loginEmail', 'loginPassword'].forEach(id => $(id).addEventListener('input', () => $(id).classList.remove('invalid')));
        })();


        /* ===== FUNCIONES DEL NUEVO PANEL GALERÍAS ===== */
        (function () {
            'use strict';
            const MODULOS_PANEL = [
                { id: 'inventarioalertas', nombre: 'Alertas de inventario', desc: 'Revisa faltantes y excesos y exporta el inventario a Excel.', icono: 'package-search', color: 'green', categoria: 'Inventario', ruta: 'inventarioalertas.html', estado: 'activo', roles: ['admin', 'compras', 'sistemas'] },
                { id: 'consulta', nombre: 'Consulta de Productos', desc: 'Escanea códigos y consulta precios, stock y fichas.', icono: 'barcode', color: 'blue', categoria: 'Consulta', ruta: 'consulta.html', estado: 'activo', roles: ['admin', 'recepcion', 'supervisor', 'empleado', 'compras'] },
                { id: 'recepcion', nombre: 'Recepción y Fechas', desc: 'Registro de mercancía y control de vencimientos.', icono: 'package-check', color: 'green', categoria: 'Inventario', ruta: 'recepcionyfechas.html', estado: 'activo', roles: window.hgRolesModulo.recepcion },
                { id: 'recetas', nombre: 'Recetas y Costos', desc: 'Escandallos, insumos y precios sugeridos.', icono: 'calculator', color: 'violet', categoria: 'Producción', ruta: 'recetarioycostos.html', estado: 'activo', roles: window.hgRolesModulo.recetas },
                { id: 'pedidos', nombre: 'Pedidos de Compras', desc: 'Consulta existencias y prepara pedidos por proveedor.', icono: 'shopping-cart', color: 'green', categoria: 'Compras', ruta: 'pedidos.html', estado: 'activo', roles: ['admin', 'compras', 'sistemas'] },
                { id: 'proveedores', nombre: 'Proveedores y Devoluciones', desc: 'Gestiona proveedores y devoluciones.', icono: 'truck', color: 'orange', categoria: 'Compras', ruta: 'proveedores.html', estado: 'activo', roles: ['admin', 'compras', 'recepcion'] },
                { id: 'descuentos', nombre: 'Descuentos para Empleados', desc: 'Cobro de productos al personal.', icono: 'tag', color: 'blue', categoria: 'Personal', ruta: 'descuentos.html', estado: 'activo', roles: window.hgRolesModulo.descuentos },
                { id: 'auditoria', nombre: 'Auditoría', desc: 'Control de cambios y registro de actividad.', icono: 'shield-check', color: 'teal', categoria: 'Control', ruta: 'auditoria.html', estado: 'activo', roles: ['admin'] }
            ];
            let rolPanelActual = null;
            const normalizar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            const escapar = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            const iconos = () => { if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons(); };

            window.renderModulos = function () {
                const grid = document.getElementById('modulesGrid');
                const buscador = document.getElementById('buscarModulo');
                if (!grid || !buscador) return;
                const q = normalizar(buscador.value.trim());
                const visibles = MODULOS_PANEL.filter(m => !m.roles || (rolPanelActual && m.roles.includes(rolPanelActual)));
                const resultados = visibles.filter(m => !q || normalizar(m.nombre + ' ' + m.desc).includes(q));
                const contador = document.getElementById('modCount');
                if (contador) contador.textContent = visibles.length + (visibles.length === 1 ? ' módulo' : ' módulos');
                grid.innerHTML = resultados.map((m, i) => {
                    const contenido = `<span class="mod-ico c-${escapar(m.color)}"><i data-lucide="${escapar(m.icono)}"></i></span>
                <span class="mod-body"><h3>${escapar(m.nombre)}</h3><p>${escapar(m.desc)}</p></span>
                <span class="mod-go"><i data-lucide="arrow-right"></i></span>`;
                    if (m.estado !== 'activo') return `<div class="mod off" style="--i:${i}" aria-disabled="true">${contenido}</div>`;
                    return `<a class="mod" style="--i:${i}" href="${escapar(m.ruta)}" data-accion-click="modulo">${contenido}</a>`;
                }).join('') || '<p class="empty">No se encontraron módulos.</p>';
                iconos();
            };

            window.setVista = function (vista) {
                const grid = document.getElementById('modulesGrid');
                if (!grid) return;
                grid.classList.toggle('list', vista === 'list');
                document.getElementById('vGrid')?.classList.toggle('on', vista === 'grid');
                document.getElementById('vList')?.classList.toggle('on', vista === 'list');
            };

            window.toggleSidebar = function () {
                if (window.innerWidth <= 900) {
                    document.body.classList.toggle('side-open');
                    return;
                }
                const colapsado = document.body.classList.toggle('side-collapsed');
                try { localStorage.setItem('hipergalerias_side', colapsado ? '1' : '0'); } catch (_) { }
            };

            document.addEventListener('click', function (e) {
                if (window.innerWidth <= 900 && document.body.classList.contains('side-open')) {
                    const sb = document.getElementById('sidebar');
                    if (sb && !sb.contains(e.target) && !e.target.closest('[data-click="toggleSidebar"]')) {
                        document.body.classList.remove('side-open');
                    }
                }
            });

            window.irASeccion = function (id, boton) {
                document.body.classList.remove('side-open');
                document.querySelectorAll('.nav-i.active').forEach(el => el.classList.remove('active'));
                if (boton) boton.classList.add('active');
                if (id === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
                else document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
            };

            // Mantiene la consulta de rol; la visibilidad de módulos sigue dependiendo del perfil.
            let revisionPerfil = 0;
            window.configurarModulosPorRol = async function (session) {
                const revision = ++revisionPerfil;
                rolPanelActual = null;
                try {
                    const clienteSupabase = (typeof supabaseClient !== 'undefined') ? supabaseClient : window.supabaseClient;
                    if (session && clienteSupabase) {
                        const { data, error } = await clienteSupabase.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle();
                        if (revision !== revisionPerfil) return;
                        if (error) throw error;
                        if (data?.rol === 'empleado') {
                            // El panel usa la sesión persistente, no una sesión anterior de pestaña.
                            sessionStorage.removeItem('hg_consulta_auth_tab_v1');
                            location.replace('consulta.html');
                            return;
                        }
                        rolPanelActual = data?.rol || 'empleado';
                    }
                } catch (error) {
                    console.warn('No se pudo consultar el rol del usuario:', error);
                }
                const rol = document.getElementById('userRol');
                if (rol) rol.textContent = rolPanelActual || '';
                window.renderModulos();
            };

            // Se eliminó la fila de métricas del inicio; evita actualizaciones sobre tarjetas que ya no existen.
            window.sincronizarDashboard = function () { };

            function iniciarPanel() {
                try { if (localStorage.getItem('hipergalerias_side') === '1') document.body.classList.add('side-collapsed'); } catch (_) { }
                const fecha = document.getElementById('fechaHoy');
                if (fecha) fecha.textContent = new Date().toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
                const actualizarRed = () => {
                    const estado = document.getElementById('estadoRed');
                    const texto = document.getElementById('estadoTxt');
                    if (estado) estado.classList.toggle('off', !navigator.onLine);
                    if (texto) texto.textContent = navigator.onLine ? 'En línea' : 'Sin conexión';
                };
                window.addEventListener('online', actualizarRed);
                window.addEventListener('offline', actualizarRed);
                actualizarRed();
                window.renderModulos();
                iconos();
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarPanel, { once: true });
            else iniciarPanel();
        })();
        /* ===== FIN FUNCIONES DEL NUEVO PANEL ===== */
