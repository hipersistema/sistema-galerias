        /* PARCHE-PRECIO-AUTOMATICO-OFERTAS */
        (function () {
            'use strict';
            if (window.__hgPrecios) return;
            window.__hgPrecios = true;

            // listo: null = sin comprobar, true = migracion SQL ejecutada, false = no existe (modo anterior)
            const HG = window.HG_PRECIOS = { listo: null, probando: null };
            const usd = n => '$' + Number(n || 0).toFixed(2);
            const faltaRpc = e => !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function/i.test(e.message || ''));
            window.hgModoPrecios = () => HG.listo === true;

            async function asegurarListo() {
                if (HG.listo !== null) return HG.listo;
                if (!hayDB()) return null;
                if (HG.probando) return HG.probando;
                HG.probando = (async () => {
                    try {
                        const { error } = await supabaseClient.rpc('precio_oferta_vigente', { p_codigos: ['__probe__'], p_fecha: today() });
                        if (!error) HG.listo = true; else if (faltaRpc(error)) HG.listo = false;
                    } catch (e) { console.warn(e); }
                    HG.probando = null;
                    return HG.listo;
                })();
                return HG.probando;
            }
            window.addEventListener('load', () => setTimeout(asegurarListo, 2000));

            // ---------- Panel informativo por linea ----------
            function asegurarPanel(row) {
                if (!row || row.querySelector('.l-info')) return;
                const p = document.createElement('div');
                p.className = 'l-info'; p.hidden = true;
                row.appendChild(p);
            }

            function pintar(row) {
                const p = row.querySelector('.l-info'), pr = row.querySelector('.l-precio');
                if (!p) return;
                const s = row._hg;
                pr.readOnly = false; pr.classList.remove('ro-g');
                if (!s) { p.hidden = true; p.innerHTML = ''; return; }
                const o = s.oferta;
                p.className = 'l-info';
                let h = '';
                if (s.modo === 'oferta') {
                    pr.readOnly = true; pr.classList.add('ro-g');
                    h = '<span class="hgi-tag">Precio obtenido de Ofertas</span><span class="hgi-ok">● Vigente</span>' +
                        '<span>Precio vigente <b>' + usd(o.precio) + '</b></span>' +
                        '<span>Desde <b>' + esc(fmtFecha(o.vigente_desde)) + '</b></span>' +
                        '<span>' + (o.vigente_hasta ? 'Hasta <b>' + esc(fmtFecha(o.vigente_hasta)) + '</b>' : '<b>Sin fecha de finalización</b>') + '</span>' +
                        '<span class="hgi-links"><button type="button" class="hgi-a" data-hg="hist">Ver historial de precios</button>' +
                        '<button type="button" class="hgi-a" data-hg="manual">Usar precio manual</button></span>';
                } else if (s.modo === 'manual') {
                    p.classList.add('manual');
                    h = '<span class="hgi-tag">Precio manual</span>' +
                        (o ? '<span>Se ignora la oferta vigente de <b>' + usd(o.precio) + '</b>; no se descontará stock de la oferta.</span>' +
                            '<span class="hgi-links"><button type="button" class="hgi-a" data-hg="hist">Ver historial de precios</button>' +
                            '<button type="button" class="hgi-a" data-hg="auto">Usar precio de Ofertas</button></span>' : '');
                } else if (s.modo === 'sin') {
                    p.classList.add('sin');
                    h = '<span class="hgi-tag">Sin oferta vigente</span><span>Ingresa el precio manualmente.</span>';
                } else {
                    p.classList.add('sin');
                    h = '<span class="hgi-tag">No se pudo consultar Ofertas</span><span>Ingresa el precio manualmente.</span>';
                }
                p.innerHTML = h; p.hidden = false;
            }

            // ---------- Consulta de precio vigente (por codigo interno; barras como alterno) ----------
            async function consultar(row, a) {
                const mine = row._hgSeq = (row._hgSeq || 0) + 1;
                row._hg = null; row._hgTocado = false; pintar(row);
                if (!hayDB() || HG.listo === false) return;
                const cods = [a.codigoInterno, a.codigoBarras].map(x => String(x || '').trim()).filter(x => x && x !== 'S/C');
                let d = null;
                if (cods.length) {
                    let res;
                    try { res = await supabaseClient.rpc('precio_oferta_vigente', { p_codigos: cods, p_fecha: today() }); }
                    catch (er) { res = { error: er }; }
                    if (mine !== row._hgSeq) return;
                    if (res.error) {
                        if (faltaRpc(res.error)) { HG.listo = false; return; }
                        console.error(res.error);
                        row._hg = { modo: 'error', oferta: null }; pintar(row); return;
                    }
                    HG.listo = true;
                    d = (res.data && res.data[0]) || null;
                }
                if (!d) { row._hg = { modo: 'sin', oferta: null }; pintar(row); return; }
                if (row._hgTocado) { row._hg = { modo: 'manual', oferta: d }; pintar(row); return; }
                const pr = row.querySelector('.l-precio');
                row._hg = { modo: 'oferta', oferta: d };
                pr.value = Number(d.precio).toFixed(2);
                pintar(row); calcLinea(row);
                if (document.activeElement === pr) { const c = row.querySelector('.l-cant'); c.focus(); c.select(); }
            }

            // Al elegir un producto (autocompletado, escaner o Tab) se consulta su oferta
            const selPrev = window.seleccionarEnLinea;
            window.seleccionarEnLinea = function (row, a) {
                const r = selPrev.apply(this, arguments);
                try { asegurarPanel(row); row._hgP = consultar(row, a); } catch (e) { console.error(e); }
                return r;
            };

            // Cada linea nueva trae su panel
            const addPrev = window.agregarLinea;
            window.agregarLinea = function () {
                const d = addPrev.apply(this, arguments);
                asegurarPanel(d);
                return d;
            };
            document.querySelectorAll('#lineas .lin').forEach(asegurarPanel);

            // Si cambia el producto escrito, se libera el precio y se descarta la oferta anterior
            $('lineas').addEventListener('input', e => {
                const t = e.target, row = t.closest && t.closest('.lin');
                if (!row) return;
                if (t.classList.contains('l-buscar')) {
                    row._hgSeq = (row._hgSeq || 0) + 1;
                    const eraAuto = row._hg && row._hg.modo === 'oferta';
                    row._hg = null; row._hgTocado = false; pintar(row);
                    if (eraAuto) { row.querySelector('.l-precio').value = '0.00'; calcLinea(row); }
                } else if (t.classList.contains('l-precio')) {
                    row._hgTocado = true;
                }
            });

            // Acciones del panel
            $('lineas').addEventListener('click', e => {
                const b = e.target.closest('.hgi-a');
                if (!b) return;
                const row = b.closest('.lin'), s = row && row._hg;
                if (!s) return;
                const pr = row.querySelector('.l-precio');
                if (b.dataset.hg === 'hist') { if (s.oferta) window.verHistorialPrecios(s.oferta.oferta_id); }
                else if (b.dataset.hg === 'manual') { s.modo = 'manual'; pintar(row); pr.focus(); pr.select(); }
                else if (b.dataset.hg === 'auto' && s.oferta) { s.modo = 'oferta'; pr.value = Number(s.oferta.precio).toFixed(2); pintar(row); calcLinea(row); }
            });

            // registrarDescuento espera las consultas pendientes antes de leer los precios
            window.hgEsperarPrecios = async function () {
                const ps = [...document.querySelectorAll('#lineas .lin')].map(r => r._hgP).filter(Boolean);
                if (ps.length) await Promise.allSettled(ps);
            };

            // Campos extra que se guardan en cada deuda (copia inmutable del precio aplicado)
            window.hgCamposPrecio = function (l) {
                if (HG.listo !== true) return {};
                const auto = !!(l.hg && l.hg.modo === 'oferta' && l.hg.oferta);
                return {
                    precio_unitario_aplicado: Number(Number(l.precioBase || 0).toFixed(2)),
                    oferta_id: auto ? l.hg.oferta.oferta_id : null,
                    precio_id: auto ? l.hg.oferta.precio_id : null,
                    origen_precio: auto ? 'oferta' : 'manual',
                    descuento_pct: Number(l.desc || 0)
                };
            };

            // Envoltorio externo: evita el submit nativo y asegura saber si la migracion existe
            const regPrev = window.registrarDescuento;
            window.registrarDescuento = async function (e) {
                if (e && e.preventDefault) e.preventDefault();
                try { await asegurarListo(); } catch (er) { console.warn(er); }
                return regPrev.apply(this, arguments);
            };

            // ---------- Pestana Ofertas: vigencia ----------
            const fDesde = $('ofDesde');
            const ponerDesde = () => { if ($('ofDesde')) $('ofDesde').value = today(); };
            ponerDesde();
            const fo = $('formOferta');
            if (fo) fo.addEventListener('reset', () => setTimeout(ponerDesde, 0));

            // Registra la vigencia del precio (llamado desde guardarOferta). Devuelve false si debe abortar.
            window.hgRegistrarPrecio = async function (of, previo, precio, desde, hasta) {
                if (!hayDB() || !of) return true;
                const cambio = !previo || Math.abs(Number(previo.precio || 0) - precio) >= 0.005;
                if (!cambio) return true;
                let error = null;
                try {
                    ({ error } = await supabaseClient.rpc('registrar_precio_oferta',
                        { p_oferta_id: String(of.id), p_precio: precio, p_desde: desde, p_hasta: hasta || null }));
                } catch (e) { error = e; }
                if (!error) { HG.listo = true; if (window.cargarOfertas) await window.cargarOfertas(); return true; }
                if (faltaRpc(error)) { HG.listo = false; return true; } // migracion pendiente: comportamiento anterior
                console.error(error);
                toast('No se pudo registrar la vigencia del precio: ' + error.message, true);
                try {
                    if (previo) await supabaseClient.from('productos_descuento').update({ precio: previo.precio }).eq('id', of.id);
                    else await supabaseClient.from('productos_descuento').delete().eq('id', of.id);
                } catch (e2) { console.error(e2); }
                if (window.cargarOfertas) await window.cargarOfertas();
                return false;
            };

            // ---------- Historial de precios ----------
            window.verHistorialPrecios = async function (ofertaId) {
                const body = $('hpBody'), sub = $('hpSub');
                sub.textContent = '';
                body.innerHTML = '<tr><td colspan="6" class="empty">Cargando…</td></tr>';
                openM('modalHistPrecios');
                if (!hayDB()) { body.innerHTML = '<tr><td colspan="6" class="empty">Sin conexión a Supabase.</td></tr>'; return; }
                const { data, error } = await supabaseClient.from('ofertas_precios')
                    .select('id,precio,vigente_desde,vigente_hasta,creado_en,creado_por,productos_descuento(codigo,descripcion)')
                    .eq('oferta_id', ofertaId)
                    .order('vigente_desde', { ascending: true }).order('id', { ascending: true });
                if (error) {
                    console.error(error);
                    body.innerHTML = '<tr><td colspan="6" class="empty">No se pudo leer el historial: ' + esc(error.message) + '</td></tr>';
                    return;
                }
                const rows = data || [];
                if (!rows.length) { body.innerHTML = '<tr><td colspan="6" class="empty">Sin historial de precios para este producto.</td></tr>'; return; }
                let p0 = rows[0].productos_descuento || {};
                if (Array.isArray(p0)) p0 = p0[0] || {};
                sub.innerHTML = '<strong>' + esc(p0.descripcion || '') + '</strong> · Código interno: <code>' + esc(p0.codigo || 'S/C') + '</code>';
                const hoy = today();
                const fh = iso => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
                body.innerHTML = rows.map((r, i) => {
                    const vig = r.vigente_desde <= hoy && (!r.vigente_hasta || r.vigente_hasta >= hoy);
                    return '<tr><td>' + (i ? usd(rows[i - 1].precio) : '—') + '</td>' +
                        '<td><span class="saldo">' + usd(r.precio) + '</span>' + (vig ? ' <span class="badge b-ok">VIGENTE</span>' : '') + '</td>' +
                        '<td>' + esc(fmtFecha(r.vigente_desde)) + '</td>' +
                        '<td>' + (r.vigente_hasta ? esc(fmtFecha(r.vigente_hasta)) : 'Sin fecha final') + '</td>' +
                        '<td>' + esc(fh(r.creado_en)) + '</td><td>' + esc(r.creado_por || '—') + '</td></tr>';
                }).reverse().join('');
            };

            const tOf = $('tablaOfertas');
            if (tOf) tOf.addEventListener('click', e => {
                const b = e.target.closest('button[data-of-hist]');
                if (b) window.verHistorialPrecios(b.dataset.ofHist);
            });

            // Escape cierra primero el historial (sin cerrar el modal de asignacion que esta debajo)
            document.addEventListener('keydown', e => {
                if (e.key !== 'Escape') return;
                const m = $('modalHistPrecios');
                if (m && m.classList.contains('open')) { closeM('modalHistPrecios'); e.stopImmediatePropagation(); }
            }, true);
        })();
