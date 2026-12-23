        const $ = id => document.getElementById(id);
        const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const load = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
        const num = v => parseFloat(v) || 0;
        const hayDB = () => typeof supabaseClient !== 'undefined' && !!supabaseClient;

        window.empleados = load('hipergalerias_empleados_db');
        window.descuentos = load('hipergalerias_descuentos_db');

        let currentCedula = null, accionPendiente = null, claveRecordada = false;
        let datosCargados = false, registrando = false, procesando = false;

        const uniqEmp = l => Array.from(new Map(l.map(e => [String(e.cedula || '').trim(), e])).values());
        const normCargo = c => String(c || '').replace(/\+/g, '').replace(/\s+/g, ' ').trim().toUpperCase() || 'GENERAL';

        const fmtFecha = f => {
            const s = String(f || '').trim();
            let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
            if (m) return m[3].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[1];
            m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
            if (m) return m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + m[3];
            return s || 'N/A';
        };

        window.empleados = uniqEmp(window.empleados).map(e => ({ ...e, cargo: normCargo(e.cargo) }));

        function parseProducto(p) {
            const m = String(p || '').match(/^(.*?)\s*\(x(\d+)\)\s*$/i);
            return m ? { desc: m[1].trim(), cant: parseInt(m[2]) || 1 } : { desc: String(p || '').trim(), cant: 1 };
        }

        // ===== ARTÍCULOS: búsqueda en el servidor =====
        const cacheCodigos = new Map();
        const limpiarTermino = s => String(s || '').replace(/[%,()*"\\]/g, ' ').trim();
        const ART_COLS = 'id,codigoBarras,codigoInterno,descripcion,departamento';
        const codigoDe = a => (a.codigoBarras && a.codigoBarras !== 'S/C') ? a.codigoBarras : (a.codigoInterno || 'S/C');
        const filtroArtOr = t => {
            const p = '"%' + t + '%"';
            return 'descripcion.ilike.' + p + ',codigoBarras.ilike.' + p + ',codigoInterno.ilike.' + p;
        };

        async function buscarArticulosDB(term, limit = 8) {
            const t = limpiarTermino(term);
            if (!t || !hayDB()) return [];
            const { data, error } = await supabaseClient.from('articulos').select(ART_COLS).or(filtroArtOr(t)).limit(limit);
            if (error) { console.error(error); toast('Error buscando artículos: ' + error.message, true); return []; }
            return data || [];
        }

        async function resolverCodigos(descs) {
            const faltan = [...new Set(descs.map(d => String(d || '').trim()))].filter(d => d && !cacheCodigos.has(d.toLowerCase()));
            if (!faltan.length || !hayDB()) return;
            for (let i = 0; i < faltan.length; i += 100) {
                const { data, error } = await supabaseClient.from('articulos')
                    .select('codigoBarras,codigoInterno,descripcion').in('descripcion', faltan.slice(i, i + 100));
                if (error) { console.error(error); continue; }
                (data || []).forEach(a => cacheCodigos.set(String(a.descripcion).toLowerCase().trim(), codigoDe(a)));
            }
        }

        function buscarCodigo(desc) { return cacheCodigos.get(String(desc || '').toLowerCase().trim()) || 'S/C'; }

        async function fetchAllSupabase(tableName, cols = '*') {
            if (!hayDB()) return null;
            const allData = [], step = 1000;
            try {
                for (let from = 0; ; from += step) {
                    const { data, error } = await supabaseClient.from(tableName).select(cols).range(from, from + step - 1);
                    if (error) { console.error("Error consultando " + tableName + ":", error); return null; }
                    if (!data || data.length === 0) break;
                    allData.push(...data);
                    if (data.length < step) break;
                }
            } catch (err) { console.error("Excepcion al consultar " + tableName + ":", err); return null; }
            return allData;
        }

        async function cargarTodoDesdeSupabase(silent = true) {
            if (!hayDB()) return;
            if (!silent) toast('Sincronizando con Supabase...');
            const fallos = [];
            try {
                const rawEmp = await fetchAllSupabase('empleados', 'cedula,nombre_apellido,cargo,fecha_ingreso');
                if (rawEmp === null) fallos.push('empleados');
                else if (rawEmp.length > 0) {
                    window.empleados = rawEmp.map(e => ({
                        cedula: String(e.cedula || e['CEDULA'] || '').trim(),
                        nombre: String(e.nombre_apellido || e['APELLIDOS Y NOMBRES'] || e.nombre || '').trim(),
                        cargo: normCargo(e.cargo || e['CARGO']),
                        fechaIngreso: String(e.fecha_ingreso || e['FECHA DE INGRESO'] || 'N/A').trim(),
                        nro: e.nro || e['NRO'] || ''
                    })).filter(e => e.cedula && e.nombre);
                    window.empleados = uniqEmp(window.empleados);
                }

                const rawDesc = await fetchAllSupabase('descuento_empleados', 'id,fecha,cedula,nombre_empleado,producto,total_deuda,monto_abonado,saldo_pendiente');
                if (rawDesc === null) fallos.push('descuentos');
                else {
                    // CORRECCIÓN: llenar el caché de códigos ANTES de armar los descuentos
                    await resolverCodigos(rawDesc.map(d => parseProducto(d.producto).desc));

                    window.descuentos = rawDesc.map(d => {
                        const p = parseProducto(d.producto);
                        const total = num(d.total_deuda), abon = num(d.monto_abonado);
                        const saldo = (d.saldo_pendiente !== null && d.saldo_pendiente !== undefined) ? num(d.saldo_pendiente) : Math.max(total - abon, 0);
                        return {
                            id: d.id, fecha: String(d.fecha || today()).trim(), cedula: String(d.cedula || '').trim(),
                            nombreEmpleado: String(d.nombre_empleado || d.nombreEmpleado || '').trim(),
                            codigoArticulo: buscarCodigo(p.desc), descripcionArticulo: p.desc, cantidad: p.cant,
                            producto: String(d.producto || '').trim(), descGerencia: 0,
                            totalADeber: total.toFixed(2), abonado: abon.toFixed(2), saldoPendiente: saldo.toFixed(2)
                        };
                    });
                    datosCargados = true;
                }

                actualizarContadoresYTablas();
                cargarArticulosPagina();
                window.cargarPagosNomina?.();
                const rhHist = $('rhPaneHist');
                if (window.cargarHistorial && rhHist && !rhHist.hidden) cargarHistorial();
                const ofTab = $('tab-ofertas');
                if (window.cargarOfertas && ofTab && ofTab.classList.contains('active')) cargarOfertas();

                if (fallos.length) toast('No se pudo leer de Supabase: ' + fallos.join(', ') + '. Se muestran los datos guardados en este equipo.', true);
                else if (!silent) toast('Sincronización finalizada');
            } catch (err) {
                console.error('Error al cargar datos:', err);
                toast('Error en la carga desde Supabase', true);
            }
        }

        function setTheme(t, guardar = true) {
            document.documentElement.dataset.theme = t;
            if (guardar) { try { localStorage.setItem('hipergalerias_theme', t); } catch { } }
        }
        setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', false);
        $('btnTheme').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
        window.addEventListener('storage', e => { if (e.key === 'hipergalerias_theme') setTheme(e.newValue === 'dark' ? 'dark' : 'light', false); });

        function toast(msg, err) {
            const t = document.createElement('div');
            t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
            $('toasts').appendChild(t);
            setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, err ? 6000 : 3200);
        }
        function openM(id) { const m = $(id); m.classList.remove('closing'); m.classList.add('open'); }
        function closeM(id) {
            const m = $(id); if (!m.classList.contains('open')) return;
            m.classList.add('closing');
            setTimeout(() => m.classList.remove('open', 'closing'), 200);
            if (id === 'modalClave' || id === 'modalDescuento') currentCedula = null;
            if (id === 'modalClave') accionPendiente = null;
        }
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') { closeM('modalClave'); closeM('modalDescuento'); cerrarUserMenu(); }
            if (e.key === 'Enter' && $('modalClave').classList.contains('open')) verificarClaveYContinuar();
        });

        document.querySelectorAll('.tab').forEach(b => b.onclick = () => {
            document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
            document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + b.dataset.tab));
            if (b.dataset.tab === 'ofertas' && window.cargarOfertas) window.cargarOfertas();
        });

        let usarDesc = false;
        function calcLinea(row) {
            const g = c => row.querySelector(c);
            const d = usarDesc ? Math.min(Math.max(num(g('.l-desc').value), 0), 100) : 0;
            const pc = num(g('.l-precio').value) * (1 - d / 100);
            g('.l-pcd').value = pc.toFixed(2);
            g('.l-total').value = (pc * (parseInt(g('.l-cant').value) || 1)).toFixed(2);
            calcTanda();
        }
        function calcTanda() {
            const t = [...document.querySelectorAll('#lineas .l-total')].reduce((a, i) => a + num(i.value), 0);
            $('totalTanda').textContent = '$' + t.toFixed(2);
        }
        function toggleDescuento() {
            usarDesc = $('chkDesc').checked;
            document.querySelectorAll('#lineas .lin').forEach(r => {
                r.classList.toggle('nodesc', !usarDesc);
                if (!usarDesc) r.querySelector('.l-desc').value = 0;
                calcLinea(r);
            });
        }
        function agregarLinea() {
            const d = document.createElement('div');
            d.className = 'lin' + (usarDesc ? '' : ' nodesc');
            d.innerHTML =
                '<div class="f cw"><label>Producto / dañado / por vencer</label><input type="text" class="l-buscar" aria-label="Producto" placeholder="Producto o código..." autocomplete="off"><div class="ac" hidden></div><input type="hidden" class="l-cod"><input type="hidden" class="l-nom"></div>' +
                '<div class="f"><label>Precio base ($)</label><input type="number" class="l-precio" aria-label="Precio base" step="0.01" min="0" value="0.00"></div>' +
                '<div class="f cd"><label>% Desc.</label><input type="number" class="l-desc" aria-label="Porcentaje de descuento" step="1" min="0" max="100" value="0"></div>' +
                '<div class="f cd"><label>Precio c/ desc. ($)</label><input type="text" class="l-pcd ro-g" aria-label="Precio con descuento" value="0.00" readonly tabindex="-1"></div>' +
                '<div class="f"><label>Cant.</label><input type="number" class="l-cant" aria-label="Cantidad" min="1" value="1"></div>' +
                '<div class="f"><label>Total a deber ($)</label><input type="text" class="l-total ro-y" aria-label="Total a deber" value="0.00" readonly tabindex="-1"></div>' +
                '<button type="button" class="btn btn-out btn-sm l-del" title="Quitar este producto" aria-label="Quitar producto"><svg class="ic " viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>';
            $('lineas').appendChild(d);
            d.querySelector('.l-buscar').focus();
            calcTanda();
            return d;
        }
        function reiniciarLineas() { $('lineas').innerHTML = ''; agregarLinea(); document.activeElement && document.activeElement.blur(); }

        function animateNum(el, to, money) {
            const from = parseFloat(el.dataset.v || 0); el.dataset.v = to;
            const t0 = performance.now();
            (function step(t) {
                const k = Math.min((t - t0) / 600, 1), v = from + (to - from) * (1 - Math.pow(1 - k, 3));
                el.textContent = money ? '$' + v.toFixed(2) : Math.round(v);
                if (k < 1) requestAnimationFrame(step);
            })(t0);
        }

        function obtenerCuentasConsolidadas(lista) {
            const m = {};
            lista.forEach(it => {
                const c = String(it.cedula || '').trim();
                m[c] = m[c] || { cedula: c, nombreEmpleado: it.nombreEmpleado || '', items: [], totalDeuda: 0, totalAbonado: 0, totalSaldo: 0, ultimaFecha: it.fecha || '' };
                m[c].items.push(it);
                m[c].totalDeuda += num(it.totalADeber);
                m[c].totalAbonado += num(it.abonado);
                m[c].totalSaldo += num(it.saldoPendiente ?? it.totalADeber);
                if (it.fecha > m[c].ultimaFecha) m[c].ultimaFecha = it.fecha;
            });
            return Object.values(m);
        }

        function sincronizarDashboardGlobal() {
            const confiable = datosCargados || window.descuentos.length > 0;
            try { localStorage.setItem('hipergalerias_empleados_db', JSON.stringify(window.empleados)); } catch (e) { }
            if (confiable) { try { localStorage.setItem('hipergalerias_descuentos_db', JSON.stringify(window.descuentos)); } catch (e) { } }

            const cuentas = obtenerCuentasConsolidadas(window.descuentos);
            const pend = cuentas.filter(c => c.totalSaldo > .01 && c.totalAbonado <= .01).length;
            const par = cuentas.filter(c => c.totalSaldo > .01 && c.totalAbonado > .01).length;
            const liq = cuentas.filter(c => c.totalSaldo <= .01).length;
            const sum = f => window.descuentos.reduce((a, d) => a + f(d), 0);
            const resumen = {
                totalRegistros: window.descuentos.length,
                deudaTotal: sum(d => num(d.totalADeber)).toFixed(2),
                abonadoTotal: sum(d => num(d.abonado)).toFixed(2),
                saldoPendienteTotal: sum(d => num(d.saldoPendiente ?? d.totalADeber)).toFixed(2),
                pendientes: pend, parciales: par, liquidados: liq,
                ultimaActualizacion: new Date().toISOString()
            };
            if (confiable) {
                try {
                    localStorage.setItem('hipergalerias_dashboard_resumen', JSON.stringify(resumen));
                    localStorage.setItem('dashboard_stats', JSON.stringify(resumen));
                } catch (e) { }
            }
            animateNum($('stPend'), pend); animateNum($('stPar'), par); animateNum($('stLiq'), liq);
            animateNum($('stCobrar'), parseFloat(resumen.saldoPendienteTotal), true);
        }

        const delay = i => 'style="animation-delay:' + Math.min(i, 14) * 35 + 'ms"';

        const POR_PAG = 10;
        let pagEmp = 1, pagArt = 1;
        const fmtN = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        function pager(id, total, pag, fn) {
            const box = $(id), tp = Math.ceil(total / POR_PAG) || 1;
            if (!total) { box.innerHTML = ''; return; }
            const ini = (pag - 1) * POR_PAG + 1, fin = Math.min(pag * POR_PAG, total);
            box.innerHTML = '<div>Mostrando <strong>' + fmtN(ini) + '-' + fmtN(fin) + '</strong> de <strong>' + fmtN(total) + '</strong> registros</div>' +
                '<div class="pg"><button class="pbtn" data-pagina="' + (pag - 1) + '" ' + (pag <= 1 ? 'disabled' : '') + '>◀ Anterior</button>' +
                '<span>Página <strong>' + pag + '</strong> de <strong>' + tp + '</strong></span>' +
                '<button class="pbtn" data-pagina="' + (pag + 1) + '" ' + (pag >= tp ? 'disabled' : '') + '>Siguiente ▶</button></div>';
            $(id).querySelectorAll('[data-pagina]').forEach(boton => {
                boton.addEventListener('click', () => window[fn](Number(boton.dataset.pagina)));
            });
        }
        function irPagEmp(p) { pagEmp = p; renderBases(); $('tablaEmpleados').closest('.tw').scrollIntoView({ behavior: 'smooth', block: 'start' }); }

        let totalArt = 0, artFiltroTimer, artPagSeq = 0;
        async function cargarArticulosPagina() {
            if (!hayDB()) return;
            const mine = ++artPagSeq;
            const t = limpiarTermino($('filtroArt').value);
            let q = supabaseClient.from('articulos').select(ART_COLS, { count: 'exact' });
            if (t) q = q.or(filtroArtOr(t));
            const from = (pagArt - 1) * POR_PAG;
            const { data, count, error } = await q.order('descripcion').range(from, from + POR_PAG - 1);
            if (mine !== artPagSeq) return;
            if (error) { console.error(error); toast('No se pudieron cargar los artículos: ' + error.message, true); return; }
            totalArt = count || 0;
            $('countArticulos').textContent = fmtN(totalArt);
            $('tablaArticulosSup').innerHTML = (data || []).length
                ? data.map((a, i) => '<tr ' + delay(i) + '><td><code>' + esc(a.codigoBarras || 'S/C') + '</code></td><td><code>' + esc(a.codigoInterno || 'S/C') + '</code></td><td>' + esc(a.descripcion) + '</td><td><strong>' + esc(a.departamento || 'General') + '</strong></td></tr>').join('')
                : '<tr><td colspan="4" class="empty">No hay artículos que coincidan.</td></tr>';
            pager('pagerArt', totalArt, pagArt, 'irPagArt');
        }
        function irPagArt(p) { pagArt = p; cargarArticulosPagina(); $('tablaArticulosSup').closest('.tw').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        function filtrarArtTabla() { pagArt = 1; clearTimeout(artFiltroTimer); artFiltroTimer = setTimeout(cargarArticulosPagina, 300); }

        function renderBases() {
            const fe = ($('filtroEmp').value || '').toLowerCase();
            $('countEmpleados').textContent = window.empleados.length;
            const le = window.empleados.filter(e => (e.cedula + ' ' + e.nombre).toLowerCase().includes(fe));
            pagEmp = Math.min(Math.max(pagEmp, 1), Math.ceil(le.length / POR_PAG) || 1);
            const ve = le.slice((pagEmp - 1) * POR_PAG, pagEmp * POR_PAG);
            $('tablaEmpleados').innerHTML = ve.length ? ve.map((e, i) => '<tr ' + delay(i) + '><td>' + ((pagEmp - 1) * POR_PAG + i + 1) + '</td><td><strong>' + esc(e.cedula) + '</strong></td><td>' + esc(e.nombre) + '</td><td>' + esc(normCargo(e.cargo)) + '</td><td>' + esc(fmtFecha(e.fechaIngreso)) + '</td><td>' + topeTexto(e) + '</td><td><button class="btn btn-gray btn-sm" data-edit-emp="' + esc(e.cedula) + '" title="Editar empleado">✏️</button> <button class="btn btn-out btn-sm" data-del-emp="' + esc(e.cedula) + '">🗑️</button></td></tr>').join('') : '<tr><td colspan="7" class="empty">Aún no hay empleados registrados.</td></tr>';
            pager('pagerEmp', le.length, pagEmp, 'irPagEmp');
        }
        $('tablaEmpleados').addEventListener('click', e => { const b = e.target.closest('button[data-del-emp]'); if (b) solicitarClaveParaEliminarEmpleado(b.dataset.delEmp); });

        function renderizarTablaDescuentosConsolidada(lista) {
            const cs = ordenarCuentas(obtenerCuentasConsolidadas(lista));
            $('tablaDescuentos').innerHTML = cs.length ? cs.map((c, i) => {
                const liq = c.totalSaldo <= .01, par = !liq && c.totalAbonado > .01;
                const badge = liq ? '<span class="badge b-ok">LIQUIDADO</span>' : par ? '<span class="badge b-par">PARCIAL</span>' : '<span class="badge b-pend">PENDIENTE</span>';
                return '<tr ' + delay(i) + '><td><strong>' + esc(c.cedula) + '</strong></td><td><strong>' + esc(c.nombreEmpleado) + '</strong></td><td><button type="button" class="count prod-btn" data-prods="' + esc(c.cedula) + '" title="Ver los productos de este trabajador">' + c.items.length + ' prod.' + (c.items.some(esNuevo) ? ' <span class="star">✨</span>' : '') + '</button></td><td>' + esc(fmtFecha(c.ultimaFecha)) + '</td><td>$' + c.totalDeuda.toFixed(2) + '</td><td>$' + c.totalAbonado.toFixed(2) + '</td><td><span class="saldo">$' + c.totalSaldo.toFixed(2) + '</span></td><td>' + badge + '</td></tr>';
            }).join('') : '<tr><td colspan="8" class="empty">Aún no hay cuentas activas.</td></tr>';
        }
        $('tablaDescuentos').addEventListener('click', e => { const b = e.target.closest('button[data-ced]'); if (b) solicitarClaveParaDescontar(b.dataset.ced); });
        $('modalContenedorDetalleItems').addEventListener('click', e => { const b = e.target.closest('button[data-del-id]'); if (b) eliminarRegistroItem(b.dataset.delId); });

        function actualizarContadoresYTablas() {
            renderBases();
            filtrarEstadoCuentas();
            renderRrhh();
            sincronizarDashboardGlobal();
        }

        // Lista de descuentos dentro del rango Desde/Hasta (y del texto del filtro)
        function listaEstadoCuentas() {
            const v = ($('inputFiltroEstado').value || '').toLowerCase();
            const desde = $('fechaDesde').value, hasta = $('fechaHasta').value;
            if (desde && hasta && desde > hasta) return [];
            // 1) trabajadores que tienen al menos una asignación dentro del rango
            const enRango = new Set(window.descuentos.filter(d => {
                const f = fechaISO(d.fecha);
                if (desde && (!f || f < desde)) return false;
                if (hasta && (!f || f > hasta)) return false;
                return (d.nombreEmpleado || '').toLowerCase().includes(v) || String(d.cedula || '').toLowerCase().includes(v);
            }).map(d => String(d.cedula || '').trim()));
            // 2) de esos trabajadores se usa la cuenta completa (deuda, abonado, saldo y estatus reales)
            return window.descuentos.filter(d => enRango.has(String(d.cedula || '').trim()));
        }
        function filtrarEstadoCuentas() {
            renderizarTablaDescuentosConsolidada(listaEstadoCuentas());
        }
        function limpiarFiltroFechas() {
            $('fechaDesde').value = '';
            $('fechaHasta').value = '';
            filtrarEstadoCuentas();
        }

        // ===== ORDENAR LA TABLA DE ESTADO DE CUENTAS (clic en el encabezado) =====
        const ordenEstado = { col: -1, dir: 'asc' };
        const ORDEN_COLS = [
            { dir0: 'asc', txt: true, val: c => c.cedula },
            { dir0: 'asc', txt: true, val: c => c.nombreEmpleado },
            { dir0: 'desc', val: c => c.totalDeuda },
            { dir0: 'desc', val: c => c.totalAbonado },
            { dir0: 'desc', val: c => c.totalSaldo },
            { dir0: 'asc', val: c => c.totalSaldo <= .01 ? 2 : (c.totalAbonado > .01 ? 1 : 0) } // Pendiente, Parcial, Liquidado
        ];
        function ordenarCuentas(cs) {
            const o = ORDEN_COLS[ordenEstado.col];
            if (!o) return cs;
            const m = ordenEstado.dir === 'asc' ? 1 : -1;
            return cs.slice().sort((a, b) => {
                const x = o.val(a), y = o.val(b);
                const r = o.txt ? String(x).localeCompare(String(y), 'es', { numeric: true }) : (x < y ? -1 : x > y ? 1 : 0);
                return r * m || String(a.nombreEmpleado).localeCompare(String(b.nombreEmpleado), 'es');
            });
        }

        function sugerir(boxId, items, build, pick) {
            const box = typeof boxId === 'string' ? $(boxId) : boxId; box.innerHTML = '';
            if (!items.length) { box.hidden = true; return; }
            items.slice(0, 8).forEach(it => { const d = document.createElement('div'); d.innerHTML = build(it); d.onclick = () => { pick(it); box.hidden = true; }; box.appendChild(d); });
            box.hidden = false;
        }

        // ===== BUSCADOR DE EMPLEADOS =====
        function filtrarEmpleadosAsignacion(val) {
            $('selectedCedula').value = ''; $('selectedNombreEmpleado').value = '';
            const v = val.trim().toLowerCase();
            sugerir('listaSugerenciasEmpleados',
                v ? window.empleados.filter(e => (e.nombre || '').toLowerCase().includes(v) || String(e.cedula || '').toLowerCase().includes(v)) : [],
                e => '<strong>' + esc(e.cedula) + '</strong> - ' + esc(e.nombre),
                e => {
                    $('inputBuscadorEmpleado').value = e.cedula + ' - ' + e.nombre;
                    $('selectedCedula').value = e.cedula;
                    $('selectedNombreEmpleado').value = e.nombre;
                });
        }

        // ===== BUSCADOR DE PRODUCTOS (uno por línea de la tanda) =====
        function buscarEnLinea(row) {
            const inp = row.querySelector('.l-buscar'), box = row.querySelector('.ac');
            const v = recortarCodigoDuplicado(inp).trim();
            row.querySelector('.l-cod').value = ''; row.querySelector('.l-nom').value = '';
            clearTimeout(row._t);
            if (v.length < 2) { row._s = (row._s || 0) + 1; box.hidden = true; return; }
            const mine = row._s = (row._s || 0) + 1;
            row._t = setTimeout(async () => {
                const res = await buscarArticulosDB(v);
                if (mine !== row._s) return;
                sugerir(box, res,
                    a => '<strong>' + esc(a.descripcion) + '</strong> <small data-layout="descuentos-secundario">(Cód: ' + esc(codigoDe(a)) + ')</small>',
                    a => seleccionarEnLinea(row, a));
            }, 250);
        }
        document.addEventListener('click', e => {
            if (!e.target.closest('.f')) document.querySelectorAll('.ac').forEach(a => a.hidden = true);
        });

        async function agregarEmpleadoManual(e) {
            e.preventDefault();
            const cedula = $('manualCedula').value.trim(), nombre = $('manualNombre').value.trim();
            if (!cedula || !nombre) return;
            const cargo = normCargo($('manualCargo').value);
            const fechaIngreso = $('manualFechaIngreso').value || today();
            if (hayDB()) {
                const { error } = await supabaseClient.from('empleados').insert([{ cedula, nombre_apellido: nombre, cargo, fecha_ingreso: fechaIngreso }]);
                if (error) { console.error(error); toast('No se pudo registrar el empleado: ' + error.message, true); return; }
            }
            window.empleados.unshift({ cedula, nombre, cargo, fechaIngreso });
            window.empleados = uniqEmp(window.empleados);
            actualizarContadoresYTablas();
            $('formAddEmpleado').reset(); $('manualFechaIngreso').value = today();
            toast('Empleado registrado');
        }

        async function eliminarEmpleadoManual(cedula) {
            const emp = window.empleados.find(e => String(e.cedula) === String(cedula));
            if (!confirm('¿Seguro de eliminar a ' + (emp ? emp.nombre : 'este empleado') + '?')) return;
            if (hayDB()) {
                const { error } = await supabaseClient.from('empleados').delete().eq('cedula', cedula);
                if (error) { console.error(error); toast('No se pudo eliminar el empleado: ' + error.message, true); return; }
            }
            window.empleados = window.empleados.filter(e => String(e.cedula) !== String(cedula));
            actualizarContadoresYTablas();
            toast('Empleado eliminado');
        }

        async function agregarArticuloManual(e) {
            e.preventDefault();
            const descripcion = $('manualArtDesc').value.trim(); if (!descripcion) return;
            const codigoBarras = $('manualArtBarras').value.trim() || 'S/C';
            const codigoInterno = $('manualArtInterno').value.trim() || 'S/C';
            const departamento = $('manualArtDpto').value;
            if (!hayDB()) { toast('Sin conexión a Supabase: no se puede registrar el artículo', true); return; }
            const { error } = await supabaseClient.from('articulos').insert([{ codigoBarras, codigoInterno, descripcion, departamento }]);
            if (error) { console.error(error); toast('No se pudo registrar el artículo: ' + error.message, true); return; }
            cacheCodigos.set(descripcion.toLowerCase().trim(), codigoDe({ codigoBarras, codigoInterno }));
            $('formAddArticulo').reset();
            $('filtroArt').value = ''; pagArt = 1;
            cargarArticulosPagina();
            toast('Artículo registrado');
        }

        async function registrarDescuento(e) {
            e.preventDefault();
            if (registrando) return;
            if (window.hgEsperarPrecios) await window.hgEsperarPrecios();
            const cedula = $('selectedCedula').value, nombreEmpleado = $('selectedNombreEmpleado').value;
            if (!cedula || !nombreEmpleado) return toast('Selecciona un empleado de la lista de sugerencias', true);

            const lineas = [...document.querySelectorAll('#lineas .lin')].map(row => {
                const g = c => row.querySelector(c);
                const producto = (g('.l-nom').value || g('.l-buscar').value).trim();
                let cod = g('.l-cod').value;
                if (!cod || cod === 'S/C') cod = buscarCodigo(producto);
                return { producto, cod, cantidad: parseInt(g('.l-cant').value) || 1, total: num(g('.l-total').value), desc: usarDesc ? num(g('.l-desc').value) : 0, precioBase: num(g('.l-precio').value), hg: row._hg || null };
            }).filter(l => l.producto);

            if (!lineas.length) return toast('Agrega al menos un producto a la tanda', true);
            const mala = lineas.find(l => l.total <= 0);
            if (mala) return toast('"' + mala.producto + '": el total debe ser mayor a $0. Ingresa su precio base.', true);

            // Tope de endeudamiento por cargo: si se pasa, alerta y exige autorización gerencial
            const autorizadoTope = window._topeAutorizado === cedula;
            window._topeAutorizado = null;
            if (!autorizadoTope) {
                const ex = evaluarTope(cedula, lineas.reduce((a, l) => a + l.total, 0));
                if (ex) {
                    if (!confirm(ex.mensaje + '\n\nPara asignar esta deuda se requiere autorización gerencial. ¿Solicitarla ahora?')) return;
                    pedirClaveGerencial(() => { window._topeAutorizado = cedula; $('formDescuento').requestSubmit(); });
                    return;
                }
            }

            const fecha = today();
            const filas = lineas.map(l => ({
                fecha, cedula, nombre_empleado: nombreEmpleado, producto: l.producto + ' (x' + l.cantidad + ')',
                total_deuda: l.total, monto_abonado: 0, saldo_pendiente: l.total,
                ...(window.hgCamposPrecio ? window.hgCamposPrecio(l) : {})
            }));

            registrando = true; $('btnAsignar').disabled = true;
            try {
                let ids = [];
                if (hayDB()) {
                    const { data, error } = await supabaseClient.from('descuento_empleados').insert(filas).select();
                    if (error) { console.error(error); toast('No se pudo guardar la tanda: ' + error.message, true); return; }
                    ids = (data || []).map(r => r.id);
                }
                const nuevos = lineas.map((l, i) => ({
                    id: ids[i] ?? (Date.now() + i), fecha, cedula, nombreEmpleado, codigoArticulo: l.cod,
                    descripcionArticulo: l.producto, cantidad: l.cantidad, producto: filas[i].producto, descGerencia: l.desc,
                    totalADeber: l.total.toFixed(2), abonado: '0.00', saldoPendiente: l.total.toFixed(2),
                    ofertaId: (l.hg && l.hg.modo === 'oferta' && l.hg.oferta) ? l.hg.oferta.oferta_id : null
                }));
                window.descuentos.unshift(...nuevos);
                const totalTanda = lineas.reduce((a, l) => a + l.total, 0);

                $('inputBuscadorEmpleado').value = '';
                ['selectedCedula', 'selectedNombreEmpleado'].forEach(i => $(i).value = '');
                reiniciarLineas();
                actualizarContadoresYTablas();
                toast('Deuda asignada: ' + lineas.length + ' producto(s) · $' + totalTanda.toFixed(2));
            } finally {
                registrando = false; $('btnAsignar').disabled = false;
            }
        }

        /* ===== Validación de autorización por RPC en Supabase ===== */
        async function validarPinConSupabase(pinIngresado) {
            if (!pinIngresado) return false;
            if (!hayDB()) { console.warn("Sin conexión activa a Supabase para verificar autorización RPC."); return false; }
            try {
                const { data: esValido, error } = await supabaseClient.rpc('verificar_pin_autorizacion', { p_pin: pinIngresado.trim() });
                if (error) { console.error("Error al verificar PIN en base de datos:", error); return false; }
                return Boolean(esValido);
            } catch (err) { console.error("Error de red al validar PIN:", err); return false; }
        }

        function pedirClaveGerencial(accion) {
            if (claveRecordada) { accion(); return; }
            accionPendiente = accion;
            $('inputClaveSeguridad').value = ''; $('chkRecordarClave').checked = false; openM('modalClave');
            setTimeout(() => $('inputClaveSeguridad').focus(), 60);
        }
        function solicitarClaveParaDescontar(ced) { currentCedula = ced; pedirClaveGerencial(() => abrirModalDescuento(ced)); }
        function solicitarClaveParaEliminarEmpleado(cedula) { pedirClaveGerencial(() => eliminarEmpleadoManual(cedula)); }

        async function verificarClaveYContinuar() {
            const pinInput = $('inputClaveSeguridad').value.trim();
            if (!pinInput) { toast('Por favor ingresa la clave de autorización', true); return; }
            const btn = $('btnVerificarClave');
            if (btn) { btn.disabled = true; btn.textContent = 'Verificando...'; }
            const esValido = await validarPinConSupabase(pinInput);
            if (btn) { btn.disabled = false; btn.textContent = '🔓 Verificar y continuar'; }
            if (!esValido) { toast('Clave de autorización incorrecta o no válida', true); $('inputClaveSeguridad').select(); return; }
            if ($('chkRecordarClave').checked) claveRecordada = true;
            const accion = accionPendiente; accionPendiente = null;
            closeM('modalClave');
            if (accion) setTimeout(accion, 220);
        }

        async function abrirModalDescuento(ced, pago = $('selNomina').value) {
            const cuenta = obtenerCuentasConsolidadas(window.descuentos).find(c => String(c.cedula) === String(ced));
            if (!cuenta) return;
            currentCedula = ced;

            // CORRECCIÓN: resolver códigos faltantes (por si hay datos viejos guardados con S/C)
            const descDe = it => it.descripcionArticulo || parseProducto(it.producto).desc;
            await resolverCodigos(cuenta.items.map(descDe));
            cuenta.items.forEach(it => {
                if (!it.codigoArticulo || it.codigoArticulo === 'S/C') {
                    it.codigoArticulo = buscarCodigo(descDe(it));
                }
            });

            $('modalDescuento').dataset.pago = pago;
            $('modalSubInfo').innerHTML = 'Empleado: <strong>' + esc(cuenta.nombreEmpleado) + ' (C.I: ' + esc(cuenta.cedula) + ')</strong> · Nómina: ' + esc(fmtFecha(pago));
            $('modalContenedorDetalleItems').innerHTML = cuenta.items.map(it => '<div class="it"><span>• <strong>' + esc(it.descripcionArticulo || it.producto) + '</strong> <small data-layout="descuentos-secundario">(Cód: ' + esc(it.codigoArticulo || 'S/C') + ' | Cant: ' + esc(it.cantidad || 1) + ')</small></span><strong>$' + esc(it.totalADeber) + '</strong> <button class="btn btn-out btn-sm" data-del-id="' + esc(it.id) + '" title="Eliminar este ítem">🗑️</button></div>').join('');
            $('modalDeudaTotal').value = cuenta.totalDeuda.toFixed(2);
            $('modalAbonadoTotal').value = cuenta.totalAbonado.toFixed(2);
            $('modalSaldoActual').value = cuenta.totalSaldo.toFixed(2);
            $('modalMontoPersonalizado').value = cuenta.totalSaldo.toFixed(2);
            openM('modalDescuento');
            setTimeout(() => { const m = $('modalMontoPersonalizado'); m.focus(); m.select(); }, 80);
        }

        async function eliminarRegistroItem(id) {
            if (!confirm('¿Deseas eliminar este registro de deuda permanentemente?')) return;
            if (hayDB() && id) {
                const { error } = await supabaseClient.from('descuento_empleados').delete().eq('id', id);
                if (error) { console.error(error); toast('No se pudo eliminar el registro: ' + error.message, true); return; }
            }
            window.descuentos = window.descuentos.filter(d => String(d.id) !== String(id));
            closeM('modalDescuento');
            actualizarContadoresYTablas();
            toast('Registro eliminado correctamente');
        }

        async function eliminarCuentaConsolidada() {
            if (!currentCedula) return;
            const ced = currentCedula;
            if (!confirm('¿Seguro de eliminar TODA la cuenta y compras de este empleado?')) return;
            if (hayDB()) {
                const { error } = await supabaseClient.from('descuento_empleados').delete().eq('cedula', ced);
                if (error) { console.error(error); toast('No se pudo eliminar la cuenta: ' + error.message, true); return; }
            }
            window.descuentos = window.descuentos.filter(d => String(d.cedula) !== String(ced));
            closeM('modalDescuento');
            currentCedula = null;
            actualizarContadoresYTablas();
            toast('Cuenta eliminada por completo');
        }

        async function procesarAbonoModal() {
            if (!currentCedula || procesando) return;
            const ced = currentCedula;
            const saldo = num($('modalSaldoActual').value);
            const monto = num(String($('modalMontoPersonalizado').value).replace(',', '.'));
            if (!Number.isFinite(monto) || monto <= 0 || Math.abs(monto*100-Math.round(monto*100))>1e-6) return toast('Ingresa un monto positivo con máximo dos decimales.', true);
            if (monto > saldo + .001) return toast('El monto no puede superar el saldo pendiente', true);

            procesando = true; $('btnProcesarAbono').disabled = true;
            try {
                let resto = monto;
                const orden = window.descuentos.map((d, i) => ({ d, i })).filter(x => String(x.d.cedula) === String(ced))
                    .sort((a, b) => String(a.d.fecha || '').localeCompare(String(b.d.fecha || '')) || (num(a.d.id) - num(b.d.id)) || (b.i - a.i));
                const nuevos = window.descuentos.slice(), updates = [];

                for (const { d, i } of orden) {
                    if (resto <= .001) break;
                    const sInd = num(d.saldoPendiente ?? d.totalADeber);
                    if (sInd <= 0) continue;
                    const ab = Math.min(resto, sInd); resto -= ab;
                    const nuevoAb = num(d.abonado) + ab;
                    const nuevoSaldo = Math.max(sInd - ab, 0);
                    nuevos[i] = { ...d, abonado: nuevoAb.toFixed(2), saldoPendiente: nuevoSaldo.toFixed(2) };
                    updates.push({ id:d.id, antes:num(d.abonado), saldo:sInd, monto:Number(ab.toFixed(2)), desc:d.descripcionArticulo, cant:d.cantidad||1, fechaCompra:d.fecha });
                }

                const pago = $('modalDescuento').dataset.pago;
                if (!hayDB() || !pago || resto > .001) { toast('No se pudo validar la nómina y el saldo.', true); return; }
                const emp = window.empleados.find(e=>String(e.cedula).trim()===String(ced).trim());
                const nombre = emp?.nombre || orden[0]?.d.nombreEmpleado || '';
                const {data:hid,error} = await supabaseClient.rpc('aplicar_descuento_nomina',{
                    p_pago:pago,p_cedula:String(ced),p_monto:Number(monto.toFixed(2)),p_detalle:updates,
                    p_nombre:nombre,p_cargo:emp?.cargo||'—'
                });
                if (error || !hid) {
                    toast(error?.code==='23505' ? 'Ya se descontó en esta nómina.' : 'No se confirmó el descuento. Revisa el historial antes de repetir. '+(error?.message||''),true);
                    closeM('modalDescuento'); await cargarTodoDesdeSupabase(true); return;
                }
                window.registrarPagoNomina(pago,ced,nombre,monto);
                window.descuentos = nuevos;
                closeM('modalDescuento'); currentCedula = null;
                actualizarContadoresYTablas();
                toast('Descuento de quincena procesado');
                return {hid,pago};
            } finally {
                procesando = false; $('btnProcesarAbono').disabled = false;
            }
        }

        const fechaISO = f => {
            const t = String(f || '').trim();
            let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
            if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3];
            m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
            if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
            return '';
        };

        async function imprimirPlanillaHorizontal() {
            const desde = $('fechaDesde').value || today();
            const hasta = $('fechaHasta').value || desde;
            if (desde > hasta) return toast('La fecha "Desde" no puede ser posterior a "Hasta"', true);

            const lista = window.descuentos.filter(it => { const f = fechaISO(it.fecha); return f && f >= desde && f <= hasta; });
            if (!lista.length) return toast('No hay deudas asignadas ' + (desde === hasta ? 'el ' + fmtFecha(desde) : 'entre el ' + fmtFecha(desde) + ' y el ' + fmtFecha(hasta)), true);

            await resolverCodigos(lista.map(it => parseProducto(it.descripcionArticulo || it.producto).desc));
            $('printDateVal').textContent = desde === hasta ? fmtFecha(desde) : fmtFecha(desde) + ' al ' + fmtFecha(hasta);

            const tb = $('printTableBody'), grupos = new Map();
            lista.forEach(it => {
                const pr = parseProducto(it.descripcionArticulo || it.producto || '');
                const desc = pr.desc || 'S/D';
                let cod = it.codigoArticulo;
                if (!cod || cod === 'S/C') cod = buscarCodigo(desc);
                const key = [String(it.cedula || '').trim(), String(cod).trim(), desc.toLowerCase().trim()].join('|');
                const cant = parseInt(it.cantidad) || 1;
                if (grupos.has(key)) grupos.get(key).cant += cant;
                else grupos.set(key, { cedula: String(it.cedula || '').trim(), nombre: it.nombreEmpleado, cod, desc, cant });
            });

            // Ordenado por empleado para que Control revise a cada persona de una vez
            const filas = [...grupos.values()].sort((x, y) =>
                String(x.nombre).localeCompare(String(y.nombre), 'es') || x.cedula.localeCompare(y.cedula) || x.desc.localeCompare(y.desc, 'es'));
            let prev = null, alt = false;
            tb.innerHTML = filas.map((g, i) => {
                const nuevo = g.cedula !== prev;
                if (nuevo) { alt = !alt; prev = g.cedula; }
                return '<tr class="' + (alt ? 'alt' : '') + (nuevo && i ? ' nw' : '') + '"><td class="tc">' + (i + 1) + '</td><td class="tc"><strong>' + esc(g.cedula) + '</strong></td><td class="tl">' + esc(g.nombre) + '</td><td class="tc"><code>' + esc(g.cod) + '</code></td><td class="tl">' + esc(g.desc) + '</td><td class="tc"><strong>' + g.cant + '</strong></td></tr>';
            }).join('');
            $('printResumen').textContent = 'Empleados: ' + new Set(filas.map(g => g.cedula)).size + '  ·  Unidades: ' + filas.reduce((a, g) => a + g.cant, 0);
            window.print();
        }

        // ===== EXPORTAR A EXCEL: cédula, nombre y abonado =====
        function cerrarModalLogin() { closeM('loginModal'); document.body.style.overflow = ''; }

        function toggleUserMenu() {
            const m = $('userDropdown'), abrir = m.hidden;
            m.hidden = !abrir;
            const t = $('userTrigger');
            if (t) { t.classList.toggle('open', abrir); t.setAttribute('aria-expanded', abrir); }
        }
        function cerrarUserMenu() {
            const m = $('userDropdown'); if (!m || m.hidden) return;
            m.hidden = true;
            const t = $('userTrigger');
            if (t) { t.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); }
        }
        document.addEventListener('click', e => { if (!e.target.closest('#userMenu')) cerrarUserMenu(); });

        function navegarSuave(url) {
            document.body.classList.add('leaving');
            setTimeout(() => { window.location.href = url; }, 230);
        }

        async function ejecutarLogout() {
            claveRecordada = false;
            if (hayDB()) await supabaseClient.auth.signOut({ scope: 'local' });
            window.location.href = 'index.html';
        }

        async function gestionarEstadoSesion(session, eventName) {
            const box = $('userAuthContainer');
            if (session && session.user) {
                const rol = (typeof window.hgRolActual === 'function')
                    ? await window.hgRolActual(session)
                    : (((await supabaseClient.from('perfiles').select('rol').eq('id', session.user.id).maybeSingle()).data || {}).rol || 'empleado');
                if (!window.hgRolesModulo.descuentos.includes(rol)) { window.location.replace('index.html'); return; }
                cerrarModalLogin();
                const m = session.user.user_metadata || {};
                const nombre = m.display_name || m.full_name || session.user.email.split('@')[0];
                const nombreC = nombre.charAt(0).toUpperCase() + nombre.slice(1);
                box.innerHTML = '<button type="button" class="utrigger" id="userTrigger" aria-haspopup="true" aria-expanded="false" data-accion-click="toggleUserMenu"><span class="av">' + esc(nombreC.charAt(0)) + '<i class="on"></i></span><span class="uname">' + esc(nombreC) + '</span><span class="chev">▾</span></button>';
                $('umAvatar').textContent = nombreC.charAt(0);
                $('umNombre').textContent = nombreC;
                $('umEmail').textContent = session.user.email || '';
                if (!datosCargados || eventName === 'SIGNED_IN') await cargarTodoDesdeSupabase(true);
            } else {
                claveRecordada = false;
                cerrarUserMenu();
                box.innerHTML = '<button class="btn btn-dark" data-accion-click="abrirModalLogin">🔑 Iniciar sesión</button>';
                abrirModalLogin();
            }
        }

        async function iniciarSesion() {
            if (!hayDB()) { gestionarEstadoSesion(null); abrirModalLogin("No se encontró la configuración de Supabase en 'conexion.js'."); return; }
            const { data: { session } } = await supabaseClient.auth.getSession();
            await gestionarEstadoSesion(session, 'INITIAL');
            supabaseClient.auth.onAuthStateChange(async (event, s) => {
                if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') await gestionarEstadoSesion(s, event);
            });
        }

        // Al entrar, sin filtro de fechas: se ven todas las cuentas
        $('fechaDesde').value = '';
        $('fechaHasta').value = '';
        $('fechaDesde').addEventListener('change', () => { if ($('fechaHasta').value && $('fechaHasta').value < $('fechaDesde').value) $('fechaHasta').value = $('fechaDesde').value; });
        ['fechaDesde', 'fechaHasta'].forEach(id => $(id).addEventListener('change', filtrarEstadoCuentas));

        // Encabezados ordenables: 1er clic orden inicial, 2do clic invertido, 3er clic quita el orden
        (function () {
            const ths = document.querySelectorAll('#tab-asignacion .tw thead th');
            ths.forEach((th, i) => {
                const o = ORDEN_COLS[i];
                if (!o) return;
                th.classList.add('sortable');
                th.tabIndex = 0;
                th.title = 'Clic para ordenar';
                const ordenar = () => {
                    if (ordenEstado.col !== i) { ordenEstado.col = i; ordenEstado.dir = o.dir0; }
                    else if (ordenEstado.dir === o.dir0) ordenEstado.dir = o.dir0 === 'asc' ? 'desc' : 'asc';
                    else ordenEstado.col = -1;
                    ths.forEach((t, j) => { if (j === ordenEstado.col) t.dataset.dir = ordenEstado.dir; else delete t.dataset.dir; });
                    filtrarEstadoCuentas();
                };
                th.addEventListener('click', ordenar);
                th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ordenar(); } });
            });
        })();
        $('manualFechaIngreso').value = today();
        window.onload = () => { actualizarContadoresYTablas(); iniciarSesion(); };

        // ===== ESCÁNER DE CÓDIGO DE BARRAS =====
        async function buscarArticuloExacto(cod) {
            const t = limpiarTermino(cod);
            if (!t || !hayDB()) return null;
            const q = '"' + t + '"';
            const { data, error } = await supabaseClient.from('articulos').select(ART_COLS)
                .or('codigoBarras.eq.' + q + ',codigoInterno.eq.' + q).limit(1);
            if (error) { console.error(error); toast('Error buscando artículo: ' + error.message, true); return null; }
            return (data && data[0]) || null;
        }

        function seleccionarEnLinea(row, a) {
            const cod = codigoDe(a);
            cacheCodigos.set(String(a.descripcion).toLowerCase().trim(), cod);
            row.querySelector('.l-buscar').value = a.descripcion;
            row.querySelector('.l-cod').value = cod;
            row.querySelector('.l-nom').value = a.descripcion;
            row.querySelector('.ac').hidden = true;
            const pr = row.querySelector('.l-precio');
            pr.value = '0.00'; calcLinea(row); pr.focus(); pr.select();
        }

        $('lineas').addEventListener('input', e => {
            const t = e.target, row = t.closest('.lin'); if (!row) return;
            if (t.classList.contains('l-buscar')) buscarEnLinea(row);
            else if (t.matches('.l-precio,.l-desc,.l-cant')) calcLinea(row);
        });
        $('lineas').addEventListener('click', e => {
            const b = e.target.closest('.l-del'); if (!b) return;
            const row = b.closest('.lin');
            if ($('lineas').children.length > 1) { row.remove(); calcTanda(); }
        });
        $('lineas').addEventListener('focusin', e => { if (e.target.classList.contains('l-buscar')) e.target.select(); });
        $('lineas').addEventListener('keydown', async e => {
            if (e.key !== 'Enter') return;
            const t = e.target, row = t.closest('.lin'); if (!row) return;
            e.preventDefault();
            if (t.classList.contains('l-buscar')) {
                const valor = extraerCodigo(t.value); if (!valor) return;
                clearTimeout(row._t); row._s = (row._s || 0) + 1;
                let a = await buscarArticuloExacto(valor);
                if (!a) { const r = await buscarArticulosDB(valor, 1); a = r[0] || null; }
                if (a) seleccionarEnLinea(row, a);
                else toast('No se encontró ningún artículo con "' + valor + '". Regístralo en la pestaña Artículos.', true);
            } else if (t.classList.contains('l-precio')) {
                row.querySelector(usarDesc ? '.l-desc' : '.l-cant').focus();
            } else if (t.classList.contains('l-desc')) {
                row.querySelector('.l-cant').focus();
            } else if (t.classList.contains('l-cant')) {
                // Enter en la cantidad pasa a la siguiente línea (crea una nueva si es la última)
                const sig = row.nextElementSibling || agregarLinea();
                sig.querySelector('.l-buscar').focus();
            }
        });

        $('inputBuscadorEmpleado').addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const lista = $('listaSugerenciasEmpleados'), primera = lista.firstElementChild;
            const irAProducto = () => $('lineas').querySelector('.l-buscar').focus();
            if (primera && !lista.hidden) { primera.click(); irAProducto(); }
            else if (!$('selectedCedula').value) toast('Selecciona un empleado de la lista de sugerencias', true);
            else irAProducto();
        });

        function recortarCodigoDuplicado(el) {
            if (/^\d+$/.test(el.value) && el.value.length > 13) el.value = el.value.slice(-13);
            return el.value;
        }
        function extraerCodigo(v) {
            const s = String(v || '').trim();
            if (/^\d+$/.test(s)) return s.length > 13 ? s.slice(-13) : s;
            const m = s.match(/(\d{13})$/);
            return m ? m[1] : s;
        }
        reiniciarLineas();

        // ===== CARGOS, TOPES DE ENDEUDAMIENTO, EDICIÓN DE EMPLEADOS Y RRHH DESC =====
        (function () {
            // --- Configuración (edítala aquí si cambian las reglas) ---
            const CARGOS = ['GERENTE', 'GENERAL', 'ASEADOR', 'RRHH', 'COCINERO', 'SOPORTE TECNICO', 'SISTEMAS',
                'TECNICO DE MANTENIMIENTO', 'AUXILIAR DE FARMACIA', 'REGENTE', 'CARNICERO', 'CHARCUTERO', 'DESPACHADORA',
                'CAJERA', 'PASILLERO', 'INSPECTOR DE SEGURIDAD', 'MARKETING', 'OPERADOR CUARTO DE CONTROL',
                'SUPERVISORA DE CAJA', 'SUPERVISOR DE PASILLO', 'SUPERVISOR DE SEGURIDAD', 'ANALISTA CONTABLE',
                'ADMINISTRADOR', 'MONTACARGUISTA', 'SUPERVISOR DE ALMACEN', 'ANALISTA DE TESORERIA',
                'MANIPULADOR DE FRULEVER', 'SUPERVISOR DE FRULEVER', 'PANADERO', 'SUPERVISOR DE PANADERIA',
                'AYUDANTE DE PANADERIA', 'ANALISTA DE INVENTARIO', 'ANALISTA DE RECEPCION', 'AYUDANTE DE COCINA',
                'AYUDANTE DE REPOSTERIA', 'REPOSTERO', 'ALMACENISTA', 'VENDEDORA', 'PROMOTORA', 'ANFITRIONA'];
            const CARGOS_SIN_TOPE = ['GERENTE'];
            const TOPE_GENERAL = 50, TOPE_NUEVO = 10, MESES_NUEVO = 2;
            const PAGO_Q1 = 15, PAGO_Q2 = 30, CORTE_Q1 = 12, CORTE_Q2 = 27;

            const usd = n => '$' + Number(n).toFixed(2);
            const iso = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');

            // --- Desplegable de cargos ---
            function llenarSelectCargos(sel, actual) {
                const lista = CARGOS.slice();
                if (actual && !lista.includes(actual)) lista.unshift(actual);
                sel.innerHTML = '';
                lista.forEach(c => sel.add(new Option(c, c, c === 'GENERAL', c === 'GENERAL')));
                if (actual) sel.value = actual;
            }
            llenarSelectCargos($('manualCargo'));

            // --- Tope de endeudamiento ---
            function topeEmpleado(emp) {
                const cargo = normCargo(emp && emp.cargo);
                if (CARGOS_SIN_TOPE.includes(cargo)) return { tope: Infinity, nuevo: false };
                const f = fechaISO(emp && emp.fechaIngreso);
                if (f) {
                    const d = new Date(f + 'T00:00:00');
                    d.setMonth(d.getMonth() + MESES_NUEVO);
                    if (today() < iso(d.getFullYear(), d.getMonth() + 1, d.getDate())) return { tope: TOPE_NUEVO, nuevo: true };
                }
                return { tope: TOPE_GENERAL, nuevo: false };
            }

            window.topeEmpleado = topeEmpleado;
            window.topeTexto = function (emp) {
                const t = topeEmpleado(emp);
                if (t.tope === Infinity) return '<span class="badge b-ok">Ilimitado</span>';
                return '<span class="count">' + usd(t.tope) + '</span>' + (t.nuevo ? ' <span class="badge b-par">Nuevo ingreso</span>' : '');
            };

            window.evaluarTope = function (cedula, nuevo) {
                const emp = window.empleados.find(e => String(e.cedula).trim() === String(cedula).trim());
                const t = topeEmpleado(emp);
                if (t.tope === Infinity) return null;
                const actual = window.descuentos
                    .filter(d => String(d.cedula || '').trim() === String(cedula).trim())
                    .reduce((a, d) => a + num(d.saldoPendiente ?? d.totalADeber), 0);
                const total = actual + nuevo;
                if (total <= t.tope + .001) return null;
                return {
                    mensaje: '⚠️ TOPE DE ENDEUDAMIENTO EXCEDIDO\n\n' +
                        'Empleado: ' + (emp ? emp.nombre : cedula) + ' (' + normCargo(emp && emp.cargo) + ')\n' +
                        'Tope máximo: ' + usd(t.tope) + (t.nuevo ? ' (nuevo ingreso)' : '') + '\n' +
                        'Deuda pendiente actual: ' + usd(actual) + '\n' +
                        'Esta tanda: ' + usd(nuevo) + '\n' +
                        'Total resultante: ' + usd(total) + '\n' +
                        'Exceso: ' + usd(total - t.tope)
                };
            };

            // --- Editar empleado ---
            window.actualizarTopeEdicion = function () {
                const t = topeEmpleado({ cargo: $('editCargo').value, fechaIngreso: $('editFechaIngreso').value });
                $('editTopeInfo').innerHTML = 'Tope de endeudamiento: <strong>' +
                    (t.tope === Infinity ? 'Ilimitado' : usd(t.tope) + (t.nuevo ? ' (nuevo ingreso)' : '')) + '</strong>';
            };

            window.abrirEditarEmpleado = function (ced) {
                const e = window.empleados.find(x => String(x.cedula) === String(ced));
                if (!e) return;
                $('editCedula').value = e.cedula;
                $('editNombre').value = e.nombre;
                llenarSelectCargos($('editCargo'), normCargo(e.cargo));
                $('editFechaIngreso').value = fechaISO(e.fechaIngreso);
                actualizarTopeEdicion();
                openM('modalEditEmpleado');
                setTimeout(() => $('editNombre').focus(), 80);
            };

            window.guardarEdicionEmpleado = async function () {
                const ced = $('editCedula').value;
                const e = window.empleados.find(x => String(x.cedula) === String(ced));
                if (!e) return;
                const nombre = $('editNombre').value.trim();
                if (!nombre) return toast('El nombre no puede quedar vacío', true);
                const cargo = normCargo($('editCargo').value);
                const fecha = $('editFechaIngreso').value;
                const btn = $('btnGuardarEmp');
                btn.disabled = true;
                try {
                    if (hayDB()) {
                        const cambios = { nombre_apellido: nombre, cargo };
                        if (fecha) cambios.fecha_ingreso = fecha;
                        const { data, error } = await supabaseClient.from('empleados').update(cambios).eq('cedula', ced).select();
                        if (error) { console.error(error); toast('No se pudo actualizar el empleado: ' + error.message, true); return; }
                        if (!data || !data.length) { toast('No se actualizó ningún registro. Revisa los permisos de la tabla empleados.', true); return; }
                    }
                    e.nombre = nombre; e.cargo = cargo; e.fechaIngreso = fecha || e.fechaIngreso;
                    closeM('modalEditEmpleado');
                    actualizarContadoresYTablas();
                    toast('Empleado actualizado');
                } finally {
                    btn.disabled = false;
                }
            };

            $('tablaEmpleados').addEventListener('click', e => {
                const b = e.target.closest('button[data-edit-emp]');
                if (b) pedirClaveGerencial(() => abrirEditarEmpleado(b.dataset.editEmp));
            });
            document.addEventListener('keydown', e => { if (e.key === 'Escape') closeM('modalEditEmpleado'); });

            // --- Quincenas y fecha de corte ---
            function fechasNomina(y, m) {
                const ultimo = new Date(y, m, 0).getDate();
                return [
                    { pago: iso(y, m, PAGO_Q1), corte: iso(y, m, CORTE_Q1) },
                    { pago: iso(y, m, Math.min(PAGO_Q2, ultimo)), corte: iso(y, m, CORTE_Q2) }
                ];
            }
            function listaNominas() {
                const h = new Date(), out = [];
                for (let k = -1; k <= 1; k++) {
                    const d = new Date(h.getFullYear(), h.getMonth() + k, 1);
                    out.push(...fechasNomina(d.getFullYear(), d.getMonth() + 1));
                }
                return out;
            }
            function pagoSiguiente(nom) {
                const [y, m, d] = nom.pago.split('-').map(Number);
                if (d === PAGO_Q1) return fechasNomina(y, m)[1].pago;
                return (m === 12 ? fechasNomina(y + 1, 1) : fechasNomina(y, m + 1))[0].pago;
            }

            function mas1(isoStr) {
                const [y, m, d] = isoStr.split('-').map(Number);
                const t = new Date(y, m - 1, d + 1);
                return iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
            }

            let pagos = new Map(), pagoListo='', consultaPagos=0;
            window.registrarPagoNomina = (pago,ced,nombre,monto) => {
                if (pago !== $('selNomina').value) return;
                if (pagoListo!==pago) { window.cargarPagosNomina(); return; }
                pagos.set(String(ced).trim(),{nombre,monto});
            };
            window.cargarPagosNomina = async function () {
                const pago=$('selNomina').value, seq=++consultaPagos;
                pagoListo=''; pagos.clear(); renderRrhh();
                if (!pago || !hayDB()) return;
                const {data,error}=await supabaseClient.from('historial_descuentos')
                    .select('cedula,nombre_empleado,monto_total').eq('nomina_pago',pago).not('anulado','is',true);
                if(seq!==consultaPagos || $('selNomina').value!==pago)return;
                if(error){toast('No se pudo verificar la nómina. Vuelve a cargarla.',true);return;}
                pagos=new Map(data.map(h=>[String(h.cedula).trim(),{nombre:h.nombre_empleado,monto:num(h.monto_total)}]));
                pagoListo=pago;renderRrhh();
            };
            // --- Pestaña RRHH DESC ---
            window.renderRrhh = function () {
                const sel = $('selNomina');
                if (!sel || !sel.value) return;
                const nom = listaNominas().find(n => n.pago === sel.value);
                if (!nom) return;
                const v = ($('filtroRrhh').value || '').toLowerCase();
                const cargos = {};
                window.empleados.forEach(e => { cargos[String(e.cedula).trim()] = normCargo(e.cargo); });

                const m = {};
                window.descuentos.forEach(d => {
                    const s = num(d.saldoPendiente ?? d.totalADeber);
                    if (s <= .001) return;
                    const c = String(d.cedula || '').trim();
                    const f = fechaISO(d.fecha);
                    const g = m[c] = m[c] || { cedula: c, nombre: d.nombreEmpleado || '', items: 0, desc: 0, next: 0 };
                    if (!f || f <= nom.corte) { g.desc += s; g.items++; } else g.next += s;
                });

                if(pagoListo===nom.pago) pagos.forEach(({nombre,monto},cedula)=>{
                    const g=m[cedula] ||= {cedula,nombre:nombre||'',items:0,desc:0,next:0};
                    g.pagado=monto;g.next+=g.desc;g.desc=0;
                });
                const todos = Object.values(m).filter(g => g.pagado!=null || g.desc > .01 || g.next > .01);
                const aDescontar = todos.filter(g => g.desc > .01);
                $('rrhhN').textContent = aDescontar.length;
                $('rrhhTotal').textContent = usd(todos.reduce((a, g) => a + g.desc, 0));
                $('rrhhNext').textContent = usd(todos.reduce((a, g) => a + g.next, 0));
                // El descuento solo se habilita cuando la nómina ya cortó (pasó el día de corte)
                const cerrada = today() > nom.corte;
                $('rrhhInfo').innerHTML = 'Se descuentan las compras hechas hasta el <strong>' + esc(fmtFecha(nom.corte)) +
                    '</strong> (incluido). Lo comprado después pasa a la nómina del <strong>' + esc(fmtFecha(pagoSiguiente(nom))) + '</strong>.' +
                    (cerrada ? '' : ' <strong class="rh-warn">Esta nómina aún no ha cortado. La lista es provisional y los descuentos anticipados requieren confirmación y autorización.</strong>');

                const filas = todos
                    .filter(g => (g.nombre + ' ' + g.cedula).toLowerCase().includes(v))
                    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));

                $('tablaRrhh').innerHTML = filas.length ? filas.map((g, i) => {
                    let btn = '—';
                    if (g.desc > .01) {
                        btn = cerrada
                            ? '<button class="btn btn-amber btn-sm" data-rrhh-ced="' + esc(g.cedula) + '" data-rrhh-monto="' + g.desc.toFixed(2) + '">🛡️ Descontar</button>'
                            : '<button class="btn btn-wait btn-sm" data-rrhh-ced="' + esc(g.cedula) + '" data-rrhh-monto="' + g.desc.toFixed(2) + '" data-rrhh-aviso="Esta nómina aún no ha cortado (corte: ' + esc(fmtFecha(nom.corte)) + '). Todavía pueden entrar compras." title="Descuento anticipado">⏳ Descontar (anticipado)</button>';
                    } else if (g.next > .01) {
                        btn = '<button class="btn btn-wait btn-sm" data-rrhh-ced="' + esc(g.cedula) + '" data-rrhh-monto="' + g.next.toFixed(2) + '" data-rrhh-aviso="Esta deuda es posterior al corte de esta nómina y le tocaría a la nómina del ' + esc(fmtFecha(pagoSiguiente(nom))) + '." title="Le toca a la próxima nómina">⏭️ Próxima nómina (' + esc(fmtFecha(pagoSiguiente(nom))) + ')</button>';
                    }
                    if (pagoListo!==nom.pago) btn='Verificando nómina…';
                    if (g.pagado!=null) btn='<strong>✓ Descontado: '+usd(g.pagado)+'</strong>';
                    return '<tr '+(g.pagado!=null?'class="rh-pagado" aria-disabled="true" ':'') + delay(i) + '><td><strong>' + esc(g.cedula) + '</strong></td><td><strong>' + esc(g.nombre) + '</strong></td><td>' +
                        esc(cargos[g.cedula] || '—') + '</td><td><span class="count">' + g.items + ' prod.</span></td><td>' +
                        (g.desc > .01 ? '<span class="saldo">' + usd(g.desc) + '</span>' : '$0.00') + '</td><td>' + usd(g.next) + '</td><td>' + btn + '</td></tr>';
                }).join('') : '<tr><td colspan="7" class="empty">No hay descuentos pendientes para esta nómina.</td></tr>';
            };

            // El botón abre el modal de descuento de siempre, con el monto del corte ya cargado
            $('tablaRrhh').addEventListener('click', e => {
                const b = e.target.closest('button[data-rrhh-ced]');
                if (!b) return;
                const ced = b.dataset.rrhhCed, monto = num(b.dataset.rrhhMonto);
                const pago=$('selNomina').value;
                if (pagoListo!==pago || pagos.has(ced)) return;
                if (b.dataset.rrhhAviso && !confirm('⚠️ ' + b.dataset.rrhhAviso + '\n\n¿Descontar de todas formas?')) return;
                currentCedula = ced;
                pedirClaveGerencial(async () => {
                    await abrirModalDescuento(ced,pago);
                    $('modalMontoPersonalizado').value = monto.toFixed(2);
                });
            });

            // Selector de nómina: por defecto la próxima
            // Selector de nómina: por defecto la vigente; las posteriores salen en gris y bloqueadas
            (function () {
                const hoy = today(), noms = listaNominas();
                const prox = noms.find(n => n.pago >= hoy) || noms[noms.length - 1];
                $('selNomina').innerHTML = noms.map(n => {
                    const futura = n.pago > prox.pago;
                    return '<option value="' + n.pago + '"' + (futura ? ' disabled' : '') + '>Nómina del ' +
                        fmtFecha(n.pago) + (n === prox ? ' (próxima)' : '') + (futura ? ' 🔒' : '') + '</option>';
                }).join('');
                $('selNomina').value = prox.pago;
            })();

            // Seguridad visual entre pestañas (incluida Análisis) y ubicación de RRHH DESC al final
            document.querySelector('.tabs').addEventListener('click', e => {
                const t = e.target.closest('.tab');
                if (t && t.dataset.tab !== 'rrhh') { $('tab-rrhh').classList.remove('active'); $('tabRrhh').classList.remove('active'); }
            });
            window.addEventListener('load', () => setTimeout(() => {
                const nav = document.querySelector('.tabs'), t = $('tabRrhh');
                if (nav && t) nav.appendChild(t);
            }, 0));
        })();

        // ===== RECIBO DE DESCUENTO POR NÓMINA =====
        (function () {
            const KEY = 'hipergalerias_recibos_dia';
            const usd = n => '$' + Number(n).toFixed(2);
            const logoURL = () => new URL('assets/images/logos/logo.png', location.href).href;

            
            

            const st = document.createElement('link');
            st.rel = 'stylesheet';
            st.href = 'assets/css/components/recibos.css';
            document.head.appendChild(st);

            let recibos = [], actual = null, enCurso = false;
            try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.fecha === today() && Array.isArray(o.lista)) recibos = o.lista; } catch (e) { }
            const guardar = () => { try { localStorage.setItem(KEY, JSON.stringify({ fecha: today(), lista: recibos })); } catch (e) { } };
            function actualizarContadores() {
                const n = recibos.length;
                const a = $('btnReciboDia'), b = $('btnRecibosPanel');
                if (a) a.textContent = '🖨️ Imprimir todos los del día (' + n + ')';
                if (b) b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg><span>Recibos del día (' + n + ')</span>';
            }

            function htmlRecibo(r, logo) {
                const items = r.items.map(i =>
                    '<div class="ri"><div>' + esc(i.desc) + '<small>x' + esc(i.cant) + ' · compra ' + esc(fmtFecha(i.fechaCompra)) + '</small></div><b>' + usd(i.descontado) + '</b></div>').join('');
                const nota = r.saldo <= .01 ? '✔ Su cuenta quedó liquidada.' : 'El saldo pendiente se descontará en las próximas nóminas.';
                return '<div class="rcb">' +
                    '<div class="rh"><img src="' + esc(logo) + '" alt=""><div><b>Hipergalerias C.A.</b><small>Descuentos a empleados</small></div></div>' +
                    (r.anulado ? '<div class="rt" data-layout="descuentos-anulado">*** ANULADO ***</div>' : '') +
                    '<div class="rt">RECIBO DE DESCUENTO POR NÓMINA</div>' +
                    '<div class="rr"><span>Fecha</span><b>' + esc(fmtFecha(r.fecha)) + ' · ' + esc(r.hora) + '</b></div>' +
                    '<div class="rr"><span>Trabajador</span><b>' + esc(r.nombre) + '</b></div>' +
                    '<div class="rr"><span>Cédula</span><b>' + esc(r.cedula) + '</b></div>' +
                    '<div class="rr"><span>Cargo</span><b>' + esc(r.cargo) + '</b></div>' +
                    '<hr><div class="rs">Detalle descontado</div>' + items + '<hr>' +
                    '<div class="tot"><span>Total descontado</span><span>' + usd(r.total) + '</span></div>' +
                    '<div class="tot sal"><span>Saldo pendiente</span><span>' + usd(r.saldo) + '</span></div>' +
                    '<div class="nota">' + nota + '</div>' +
                    '<div class="firma">Firma del trabajador</div></div>';
            }

            function construirRecibo(ced, antes) {
                const cuenta = window.descuentos.filter(d => String(d.cedula) === String(ced));
                const items = [];
                cuenta.forEach(d => {
                    const ab0 = antes.get(String(d.id));
                    if (ab0 === undefined) return;
                    const inc = num(d.abonado) - ab0;
                    if (inc > .004) items.push({
                        desc: d.descripcionArticulo || parseProducto(d.producto).desc,
                        id: d.id, cant: d.cantidad || 1, fechaCompra: d.fecha, descontado: inc
                    });
                });
                if (!items.length) return null;
                items.sort((a, b) => String(fechaISO(a.fechaCompra)).localeCompare(String(fechaISO(b.fechaCompra))));
                const emp = window.empleados.find(e => String(e.cedula).trim() === String(ced).trim());
                return {
                    fecha: today(),
                    hora: new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
                    cedula: String(ced),
                    nombre: (emp && emp.nombre) || (cuenta[0] && cuenta[0].nombreEmpleado) || '',
                    cargo: emp ? normCargo(emp.cargo) : '—',
                    items,
                    total: items.reduce((a, i) => a + i.descontado, 0),
                    saldo: cuenta.reduce((a, d) => a + num(d.saldoPendiente ?? d.totalADeber), 0)
                };
            }

            function mostrarRecibo(r) {
                actual = r;
                $('reciboContenido').innerHTML = htmlRecibo(r, logoURL());
                actualizarContadores();
                openM('modalRecibo');
            }

            // Impresión aislada en un iframe (no toca la impresión del pase de salida)
            function imprimir(lista) {
                if (!lista.length) return toast('No hay recibos para imprimir', true);
                const logo = logoURL();
                const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Recibos de descuento</title><link rel="stylesheet" href="assets/css/components/recibos.css"><link rel="stylesheet" href="assets/css/print/recibos.css"></head><body><div class="pg">' +
                    lista.map(r => htmlRecibo(r, logo)).join('') +
                    '</div><script src="assets/js/modules/impresion/imprimir.js" data-espera="200"></script></body></html>';
                const f = document.createElement('iframe');
                f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
                document.body.appendChild(f);
                f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
                setTimeout(() => f.remove(), 60000);
            }
            window.imprimirReciboActual = () => { if (actual) imprimir([actual]); };
            window.imprimirRecibosDelDia = () => imprimir(recibos);
            // Al anular un descuento, su recibo deja de aparecer entre los recibos del día
            // Ticket de cualquier descuento ya registrado (de cualquier día o equipo)
            window.verReciboHistorial = function (h) {
                const d = new Date(h.creado_en);
                const fecha = isNaN(d) ? today() : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                mostrarRecibo({
                    fecha,
                    hora: isNaN(d) ? '' : d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' }),
                    cedula: String(h.cedula), nombre: h.nombre_empleado || '', cargo: h.cargo || '—',
                    items: (h.detalle || []).map(i => ({ id: i.id, desc: i.desc, cant: i.cant, fechaCompra: i.fechaCompra, descontado: num(i.monto) })),
                    total: num(h.monto_total), saldo: num(h.saldo_despues),
                    anulado: !!h.anulado, hid: h.id
                });
            };
            window.quitarReciboDia = hid => { recibos = recibos.filter(r => !r.hid || String(r.hid) !== String(hid)); guardar(); actualizarContadores(); };

            // Se envuelve el procesamiento: la lógica original corre intacta y el recibo se arma comparando antes y después
            const procesarOriginal = procesarAbonoModal;
            window.procesarAbonoModal = async function () {
                if (enCurso) return;
                const ced = currentCedula;
                // Confirmación antes de guardar: nombre y monto a la vista para detectar errores de digitación
                const cta = ced ? window.descuentos.find(d => String(d.cedula) === String(ced)) : null;
                const montoConf = num(String($('modalMontoPersonalizado').value).replace(',', '.'));
                if (ced && montoConf > 0 && !confirm('¿Descontar ' + usd(montoConf) + ' a ' + ((cta && cta.nombreEmpleado) || ced) + '?\n\nSaldo actual: $' + $('modalSaldoActual').value)) return;
                const antes = new Map();
                if (ced) window.descuentos.forEach(d => { if (String(d.cedula) === String(ced)) antes.set(String(d.id), num(d.abonado)); });
                enCurso = true;
                try {
                    const confirmado = await procesarOriginal();
                    if(!confirmado)return;
                    const r = construirRecibo(ced, antes);
                    if (r) {
                        r.nomina=confirmado.pago; r.hid=confirmado.hid;
                        recibos.push(r); guardar(); mostrarRecibo(r);
                        if (!$('rhPaneHist').hidden) await window.cargarHistorial();
                    }
                } catch (e) {
                    console.error(e);toast('Revisa el historial para confirmar el descuento.',true);
                } finally {
                    enCurso = false;
                }
            };

            document.addEventListener('keydown', e => { if (e.key === 'Escape') closeM('modalRecibo'); });
            actualizarContadores();
        })();

        // ===== HISTORIAL DE DESCUENTOS: ANULAR / CORREGIR =====
        (function () {
            const usd = n => '$' + Number(n).toFixed(2);
            let lista = [], tablaFalta = false, pendiente = null, anulando = false;

            const fh = iso => {
                const d = new Date(iso);
                return isNaN(d) ? '' : d.toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            };

            async function usuarioActual() {
                try {
                    const { data: { session } } = await supabaseClient.auth.getSession();
                    if (session && session.user) {
                        const m = session.user.user_metadata || {}, email = session.user.email || '';
                        return { email, nombre: m.display_name || m.full_name || email.split('@')[0] };
                    }
                } catch (e) { }
                return { email: '', nombre: 'Desconocido' };
            }

            window.cargarHistorial = async function () {
                if (!hayDB()) { renderHistorial(); return; }
                const { data, error } = await supabaseClient.from('historial_descuentos').select('*')
                    .order('creado_en', { ascending: false }).limit(500);
                if (error) {
                    console.error(error);
                    if (!tablaFalta) toast('No se pudo leer el historial de descuentos. ¿Ya ejecutaste el SQL de historial_descuentos? ' + error.message, true);
                    tablaFalta = true;
                    return;
                }
                tablaFalta = false;
                lista = data || [];
                renderHistorial();
            };

            window.renderHistorial = function () {
                const tb = $('tablaHistorial'); if (!tb) return;
                const sn = $('selHistNomina');
                if (sn) {
                    const actual = sn.value;
                    const noms = [...new Set(lista.map(h => h.nomina_pago).filter(Boolean))].sort().reverse();
                    sn.innerHTML = '<option value="">Todas</option>' + noms.map(n => '<option value="' + esc(n) + '">Nómina del ' + esc(fmtFecha(n)) + '</option>').join('');
                    sn.value = noms.includes(actual) ? actual : '';
                }
                const nomSel = sn ? sn.value : '';
                const v = ($('filtroHist').value || '').toLowerCase();
                const filas = lista.filter(h => (!nomSel || h.nomina_pago === nomSel) && ((h.nombre_empleado || '') + ' ' + (h.cedula || '') + ' ' + (h.usuario_nombre || '') + ' ' + (h.usuario_email || '')).toLowerCase().includes(v));
                tb.innerHTML = filas.length ? filas.map((h, i) => {
                    const estado = h.anulado
                        ? '<span class="badge b-anu">ANULADO</span><span class="hist-sub">por ' + esc(h.anulado_por || '') + ' · ' + esc(fh(h.anulado_en)) + '<br>Motivo: ' + esc(h.motivo_anulacion || '') + '</span>'
                        : '<span class="badge b-ok">VIGENTE</span>';
                    const tk = '<button class="btn btn-dark btn-sm" data-h-ticket="' + esc(h.id) + '" title="Ver e imprimir el ticket de este descuento">🖨️ Ticket</button>';
                    const acc = h.anulado ? tk
                        : tk + ' <button class="btn btn-out btn-sm" data-h-anular="' + esc(h.id) + '">↩️ Anular</button> <button class="btn btn-amber btn-sm" data-h-corregir="' + esc(h.id) + '">✏️ Corregir</button>';
                    return '<tr ' + delay(i) + '><td>' + esc(fh(h.creado_en)) + '</td><td><strong>' + esc(h.nombre_empleado) + '</strong><span class="hist-sub">C.I: ' + esc(h.cedula) + '</span></td><td><span class="saldo">' + usd(h.monto_total) + '</span></td><td>' +
                        esc(h.nomina_pago ? fmtFecha(h.nomina_pago) : '—') + '</td><td>' + esc(h.usuario_nombre || h.usuario_email || '—') + '</td><td>' + estado + '</td><td>' + acc + '</td></tr>';
                }).join('') : '<tr><td colspan="7" class="empty">Aún no hay descuentos registrados en el historial.</td></tr>';
            };

            window.filasHistorialExcel = async function (nom) {
                let filas = [];
                if (hayDB()) {
                    for (let from = 0; ; from += 1000) {
                        let q = supabaseClient.from('historial_descuentos')
                            .select('cedula,nombre_empleado,creado_en,monto_total,nomina_pago').eq('anulado', false);
                        if (nom) q = q.eq('nomina_pago', nom);
                        const { data, error } = await q.order('creado_en', { ascending: true }).range(from, from + 999);
                        if (error) throw error;
                        filas.push(...data);
                        if (data.length < 1000) break;
                    }
                } else filas = lista.filter(h => !h.anulado && (!nom || h.nomina_pago === nom)).reverse();
                return filas.map((h, i) => [i + 1, String(h.cedula ?? ''), h.nombre_empleado || '',
                    fh(h.creado_en), num(h.monto_total), h.nomina_pago ? fmtFecha(h.nomina_pago) : '']);
            };

            $('tablaHistorial').addEventListener('click', e => {
                const t = e.target.closest('button[data-h-ticket]');
                if (t) {
                    const h = lista.find(x => String(x.id) === String(t.dataset.hTicket));
                    if (h && window.verReciboHistorial) verReciboHistorial(h);
                    return;
                }
                const a = e.target.closest('button[data-h-anular]'), c = e.target.closest('button[data-h-corregir]');
                if (a) pedirClaveGerencial(() => abrirAnular(a.dataset.hAnular, false));
                else if (c) pedirClaveGerencial(() => abrirAnular(c.dataset.hCorregir, true));
            });

            function abrirAnular(id, corregir) {
                const h = lista.find(x => String(x.id) === String(id));
                if (!h || h.anulado) return;
                pendiente = { id, corregir };
                $('anularTitulo').textContent = corregir ? '✏️ Corregir descuento' : '↩️ Anular descuento';
                $('anularInfo').innerHTML = 'Se devolverán <strong>' + usd(h.monto_total) + '</strong> a la cuenta de <strong>' + esc(h.nombre_empleado) +
                    '</strong> (C.I: ' + esc(h.cedula) + '), procesados el ' + esc(fh(h.creado_en)) + '.' +
                    (corregir ? ' Luego se abrirá el descuento para que ingreses el monto correcto.' : '');
                $('anularDetalle').innerHTML = (h.detalle || []).map(i =>
                    '<div class="it"><span>• <strong>' + esc(i.desc) + '</strong> <small data-layout="descuentos-secundario">(x' + esc(i.cant) + ')</small></span><strong>' + usd(i.monto) + '</strong></div>').join('');
                $('anularMotivo').value = '';
                $('btnConfirmarAnular').textContent = corregir ? '✏️ Anular y corregir' : '↩️ Anular descuento';
                openM('modalAnular');
                setTimeout(() => $('anularMotivo').focus(), 80);
            }

            window.confirmarAnular = async function () {
                if (!pendiente || anulando) return;
                const motivo = $('anularMotivo').value.trim();
                if (motivo.length < 5) return toast('Escribe el motivo (mínimo 5 caracteres)', true);
                const h = lista.find(x => String(x.id) === String(pendiente.id));
                if (!h || h.anulado) { closeM('modalAnular'); return; }
                const corregir = pendiente.corregir;

                anulando = true; $('btnConfirmarAnular').disabled = true;
                try {
                    const u = await usuarioActual();
                    const quien = u.nombre + (u.email ? ' (' + u.email + ')' : '');
                    const ahora = new Date().toISOString();
                    const local = !hayDB() || String(h.id).startsWith('local-');

                    // 1) Se "reserva" la anulación en el historial: evita que dos personas la apliquen a la vez
                    if (!local) {
                        const { data, error } = await supabaseClient.from('historial_descuentos')
                            .update({ anulado: true, anulado_en: ahora, anulado_por: quien, motivo_anulacion: motivo })
                            .eq('id', h.id).eq('anulado', false).select();
                        if (error) { console.error(error); toast('No se pudo anular: ' + error.message, true); return; }
                        if (!data || !data.length) {
                            toast('Este descuento ya estaba anulado.', true);
                            closeM('modalAnular'); await cargarHistorial(); return;
                        }
                    }

                    // 2) Se devuelve a cada ítem exactamente lo que se le había descontado
                    const nuevos = window.descuentos.slice(), updates = [], omitidos = [];
                    (h.detalle || []).forEach(it => {
                        const i = nuevos.findIndex(d => String(d.id) === String(it.id));
                        if (i < 0) { omitidos.push(it); return; }
                        const d = nuevos[i];
                        const ab = Math.max(num(d.abonado) - num(it.monto), 0);
                        const saldo = Math.max(num(d.totalADeber) - ab, 0);
                        nuevos[i] = { ...d, abonado: ab.toFixed(2), saldoPendiente: saldo.toFixed(2) };
                        updates.push({ id: d.id, ab, saldo });
                    });

                    if (hayDB()) {
                        for (const up of updates) {
                            const { error } = await supabaseClient.from('descuento_empleados')
                                .update({ monto_abonado: up.ab, saldo_pendiente: up.saldo }).eq('id', up.id);
                            if (error) {
                                console.error(error);
                                toast('No se pudo devolver el monto a la cuenta: ' + error.message, true);
                                if (!local) await supabaseClient.from('historial_descuentos')
                                    .update({ anulado: false, anulado_en: null, anulado_por: null, motivo_anulacion: null }).eq('id', h.id);
                                closeM('modalAnular');
                                await cargarTodoDesdeSupabase(true);
                                return;
                            }
                        }
                    }

                    // 3) Se actualiza la pantalla
                    Object.assign(h, { anulado: true, anulado_en: ahora, anulado_por: quien, motivo_anulacion: motivo });
                    window.descuentos = nuevos;
                    closeM('modalAnular');
                    if (window.quitarReciboDia) quitarReciboDia(h.id);
                    await window.cargarPagosNomina();
                    actualizarContadoresYTablas();
                    renderHistorial();
                    toast('Descuento anulado: ' + usd(h.monto_total) + ' devueltos a ' + h.nombre_empleado);
                    if (omitidos.length) toast('Aviso: ' + omitidos.length + ' ítem(s) de ese descuento ya no existen en la cuenta y no se pudieron restituir.', true);

                    if (corregir) {
                        setTimeout(() => { currentCedula = h.cedula; abrirModalDescuento(h.cedula,h.nomina_pago||$('selNomina').value); }, 260);
                    }
                } finally {
                    anulando = false; pendiente = null; $('btnConfirmarAnular').disabled = false;
                }
            };

            $('anularMotivo').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); confirmarAnular(); } });
            document.addEventListener('keydown', e => { if (e.key === 'Escape') closeM('modalAnular'); });
            renderHistorial();
        })();

        // ===== PRODUCTOS DE LA CUENTA (clic en "N prod.") =====
        (function () {
            // Un producto es "nuevo" si se asignó hoy o ayer. Cambia el 2 para ampliar o reducir ese plazo.
            const DIAS_NUEVO = 2;
            const usd = n => '$' + Number(n).toFixed(2);
            const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

            function esNuevo(it) {
                const f = fechaISO(it.fecha);
                if (!f) return false;
                const lim = new Date();
                lim.setDate(lim.getDate() - (DIAS_NUEVO - 1));
                return f >= iso(lim);
            }
            window.esNuevo = esNuevo; // la tabla lo usa para mostrar la estrellita

            function abrirProductos(ced) {
                const items = window.descuentos.filter(d => String(d.cedula || '').trim() === String(ced).trim());
                if (!items.length) return;
                items.sort((a, b) => String(fechaISO(b.fecha)).localeCompare(String(fechaISO(a.fecha))) || (num(b.id) - num(a.id)));

                const nuevos = items.filter(esNuevo).length;
                const deuda = items.reduce((a, d) => a + num(d.totalADeber), 0);
                const abonado = items.reduce((a, d) => a + num(d.abonado), 0);
                const saldo = items.reduce((a, d) => a + num(d.saldoPendiente ?? d.totalADeber), 0);

                $('prodSub').innerHTML = '<strong>' + esc(items[0].nombreEmpleado) + '</strong> (C.I: ' + esc(ced) + ') · ' + items.length + ' producto(s) · última asignación ' + esc(fmtFecha(items[0].fecha)) +
                    (nuevos ? ' <span class="nuevo-tag"><span class="star">✨</span> ' + nuevos + ' nuevo(s)</span>' : '');

                $('prodLista').innerHTML = items.map(it => {
                    const nuevo = esNuevo(it);
                    const sal = num(it.saldoPendiente ?? it.totalADeber);
                    const est = sal <= .01 ? '<span class="badge b-ok">PAGADO</span>'
                        : num(it.abonado) > .01 ? '<span class="badge b-par">PARCIAL</span>'
                            : '<span class="badge b-pend">PENDIENTE</span>';
                    return '<div class="pit' + (nuevo ? ' nuevo' : '') + '"><div><strong>' + esc(it.descripcionArticulo || parseProducto(it.producto).desc) + '</strong>' +
                        (nuevo ? '<span class="nuevo-tag"><span class="star">✨</span> NUEVO</span>' : '') +
                        '<small>x' + esc(it.cantidad || 1) + ' · asignado el ' + esc(fmtFecha(it.fecha)) + '</small></div>' +
                        '<div class="pd2"><b>' + usd(num(it.totalADeber)) + '</b><small>Saldo ' + usd(sal) + '</small>' + est + '</div></div>';
                }).join('');

                $('prodResumen').innerHTML = '<span>Deuda: ' + usd(deuda) + '</span><span>Abonado: ' + usd(abonado) + '</span><span>Saldo: ' + usd(saldo) + '</span>';
                openM('modalProductos');
            }

            $('tablaDescuentos').addEventListener('click', e => {
                const b = e.target.closest('button[data-prods]');
                if (b) abrirProductos(b.dataset.prods);
            });
            document.addEventListener('keydown', e => { if (e.key === 'Escape') closeM('modalProductos'); });
        })();

        // ===== LOGIN MEJORADO =====
        (function () {
            const KEY_MAIL = 'hipergalerias_login_email';
            const SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
            const EYE = SVG + '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
            const EYE_OFF = SVG + '<path d="M17.94 17.94A10.9 10.9 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 4.06-5.06M9.9 4.24A10.9 10.9 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="m2 2 20 20"/></svg>';

            function limpiarError() {
                $('loginError').hidden = true;
                $('loginEmail').classList.remove('invalid');
                $('loginPassword').classList.remove('invalid');
            }
            function mostrarError(msg, sacudir) {
                const er = $('loginError');
                er.innerHTML = '<span aria-hidden="true">⚠️</span><span>' + esc(msg) + '</span>';
                er.hidden = false;
                $('loginEmail').classList.add('invalid');
                $('loginPassword').classList.add('invalid');
                if (sacudir !== false && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    $('loginCard').animate([
                        { transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' },
                        { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }
                    ], { duration: 420, easing: 'ease-in-out' });
                }
            }
            function restaurarBoton() {
                const b = $('btnSubmitLogin');
                b.disabled = false; b.classList.remove('loading'); b.textContent = 'Ingresar';
            }

            window.alternarPassword = function () {
                const input = $('loginPassword'), btn = $('pwToggle');
                const oculto = input.type === 'password';
                input.type = oculto ? 'text' : 'password';
                btn.innerHTML = oculto ? EYE_OFF : EYE;
                btn.setAttribute('aria-label', oculto ? 'Ocultar contraseña' : 'Mostrar contraseña');
            };

            window.abrirModalLogin = function (msg) {
                limpiarError();
                if (msg) mostrarError(msg, false);
                openM('loginModal');
                document.body.style.overflow = 'hidden';
                const em = $('loginEmail');
                try {
                    const guardado = localStorage.getItem(KEY_MAIL);
                    if (guardado && !em.value) { em.value = guardado; $('loginRemember').checked = true; }
                } catch (e) { }
                setTimeout(() => (em.value ? $('loginPassword') : em).focus(), 350);
            };

            window.ejecutarLogin = async function (e) {
                e.preventDefault();
                const email = $('loginEmail').value.trim(), password = $('loginPassword').value, btn = $('btnSubmitLogin');
                limpiarError();
                btn.disabled = true; btn.classList.add('loading');
                btn.innerHTML = '<span class="btn-spin"></span>Verificando…';

                if (!hayDB()) { restaurarBoton(); mostrarError("No se encontró la configuración de Supabase en 'conexion.js'."); return; }

                let error = null;
                try { error = (await supabaseClient.auth.signInWithPassword({ email, password })).error; }
                catch (err) { error = err; }
                restaurarBoton();

                if (error) {
                    mostrarError(error.message === 'Invalid login credentials'
                        ? 'Credenciales incorrectas. Revisa tu correo y contraseña e inténtalo de nuevo.'
                        : (error.message || 'No se pudo iniciar sesión. Revisa tu conexión.'));
                    $('loginPassword').focus(); $('loginPassword').select();
                } else {
                    try { if ($('loginRemember').checked) localStorage.setItem(KEY_MAIL, email); else localStorage.removeItem(KEY_MAIL); } catch (err) { }
                    $('loginForm').reset();
                    if ($('loginPassword').type === 'text') alternarPassword();
                    cerrarModalLogin();
                }
            };

            const pass = $('loginPassword');
            const caps = e => $('capsHint').classList.toggle('show', !!(e.getModifierState && e.getModifierState('CapsLock')));
            pass.addEventListener('keydown', caps); pass.addEventListener('keyup', caps);
            pass.addEventListener('blur', () => $('capsHint').classList.remove('show'));
            ['loginEmail', 'loginPassword'].forEach(id => $(id).addEventListener('input', () => $(id).classList.remove('invalid')));
        })();
