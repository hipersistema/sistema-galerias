        /* PARCHE-REDISENO-ASIGNACION */
        (function () {
            const B = document.body, mq = window.matchMedia('(max-width:900px)');

            // --- Barra lateral: contraer (escritorio) / cajón (móvil) ---
            function estadoBtn() {
                const abierto = mq.matches ? B.classList.contains('side-open') : !B.classList.contains('side-collapsed');
                $('btnSide').setAttribute('aria-expanded', abierto);
            }
            window.toggleSidebar = function () {
                if (mq.matches) B.classList.toggle('side-open');
                else {
                    const c = B.classList.toggle('side-collapsed');
                    try { localStorage.setItem('hipergalerias_side', c ? '1' : '0'); } catch (e) { }
                }
                estadoBtn();
            };
            try {
                const s = localStorage.getItem('hipergalerias_side');
                if (s === '1' || (s === null && innerWidth > 900 && innerWidth <= 1100)) B.classList.add('side-collapsed');
            } catch (e) { }
            const bd = document.createElement('div');
            bd.className = 'side-backdrop';
            bd.onclick = () => { B.classList.remove('side-open'); estadoBtn(); };
            document.body.appendChild(bd);
            document.querySelector('.tabs').addEventListener('click', e => { if (e.target.closest('.tab')) { B.classList.remove('side-open'); estadoBtn(); } });
            mq.addEventListener('change', () => { B.classList.remove('side-open'); estadoBtn(); });
            estadoBtn();

            // --- Indicador de conexión y fecha ---
            function net() {
                const on = navigator.onLine;
                const ns = $('netState'); if (ns) ns.classList.toggle('off', !on);
                const nt = $('netText'); if (nt) nt.textContent = on ? 'En línea' : 'Sin conexión';
            }
            window.addEventListener('online', net); window.addEventListener('offline', net); net();
            const fecha = () => { $('topDate').textContent = fmtFecha(today()); };
            fecha(); setInterval(fecha, 60000);

            // --- Modal de Nueva Asignación ---
            window.abrirNuevaAsignacion = function () {
                openM('modalAsignacion');
                setTimeout(() => $('inputBuscadorEmpleado').focus(), 80);
            };
            window.cerrarNuevaAsignacion = function (descartar) {
                closeM('modalAsignacion');
                if (descartar) setTimeout(() => {
                    $('inputBuscadorEmpleado').value = '';
                    $('selectedCedula').value = ''; $('selectedNombreEmpleado').value = '';
                    $('listaSugerenciasEmpleados').hidden = true;
                    reiniciarLineas();
                }, 230);
            };
            document.addEventListener('keydown', e => {
                if (e.key === 'Escape' && !$('modalClave').classList.contains('open')) closeM('modalAsignacion');
            });
            // Al guardar con éxito (la tanda se agregó a window.descuentos) el modal se cierra
            const regPrev = window.registrarDescuento;
            window.registrarDescuento = async function () {
                const n0 = window.descuentos.length;
                const r = await regPrev.apply(this, arguments);
                if (window.descuentos.length > n0) closeM('modalAsignacion');
                return r;
            };

            // --- Tabla de cuentas: 7 columnas + paginación ---
            const POR_PAG_CUENTAS = 10;
            let pag = 1, sigPrev = '';

            function numeros(p, tp) {
                const s = new Set([1, tp, p - 1, p, p + 1].filter(n => n >= 1 && n <= tp));
                const a = [...s].sort((x, y) => x - y), out = [];
                a.forEach((n, i) => { if (i && n - a[i - 1] > 1) out.push('…'); out.push(n); });
                return out;
            }
            function pagerHTML(total, ini, fin, tp) {
                if (!total) return '';
                return '<div>Mostrando <strong>' + fmtN(ini) + '–' + fmtN(fin) + '</strong> de <strong>' + fmtN(total) + '</strong> registros</div>' +
                    '<div class="pnums"><button type="button" class="pgn" data-pg="' + (pag - 1) + '" aria-label="Página anterior" ' + (pag <= 1 ? 'disabled' : '') + '><svg class="ic " viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>' +
                    numeros(pag, tp).map(n => n === '…' ? '<span class="pgel">…</span>'
                        : '<button type="button" class="pgn' + (n === pag ? ' on' : '') + '" data-pg="' + n + '"' + (n === pag ? ' aria-current="page"' : '') + '>' + n + '</button>').join('') +
                    '<button type="button" class="pgn" data-pg="' + (pag + 1) + '" aria-label="Página siguiente" ' + (pag >= tp ? 'disabled' : '') + '><svg class="ic " viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>';
            }

            window.renderizarTablaDescuentosConsolidada = function (lista) {
                const cs = ordenarCuentas(obtenerCuentasConsolidadas(lista));
                // Si cambian los filtros u orden, vuelve a la página 1
                const sig = [$('inputFiltroEstado').value, $('fechaDesde').value, $('fechaHasta').value, ordenEstado.col, ordenEstado.dir].join('|');
                if (sig !== sigPrev) { pag = 1; sigPrev = sig; }
                const tp = Math.max(1, Math.ceil(cs.length / POR_PAG_CUENTAS));
                pag = Math.min(Math.max(pag, 1), tp);
                const ini = (pag - 1) * POR_PAG_CUENTAS, vis = cs.slice(ini, ini + POR_PAG_CUENTAS);

                $('tablaDescuentos').innerHTML = vis.length ? vis.map((c, i) => {
                    const liq = c.totalSaldo <= .01, par = !liq && c.totalAbonado > .01;
                    const badge = liq ? '<span class="badge b-ok">LIQUIDADO</span>' : par ? '<span class="badge b-par">PARCIAL</span>' : '<span class="badge b-pend">PENDIENTE</span>';
                    const ced = esc(c.cedula);
                    const nuevo = c.items.some(esNuevo) ? ' <span class="nuevo-dot" title="Tiene productos asignados recientemente"></span>' : '';
                    return '<tr ' + delay(i) + '><td><button type="button" class="ced-link" data-prods="' + ced + '" title="Ver detalle de la cuenta">' + ced + '</button></td>' +
                        '<td>' + esc(c.nombreEmpleado) + '</td>' +
                        '<td>$' + c.totalDeuda.toFixed(2) + '</td><td>$' + c.totalAbonado.toFixed(2) + '</td>' +
                        '<td><span class="sd ' + (liq ? 'ok' : 'pend') + '">$' + c.totalSaldo.toFixed(2) + '</span></td>' +
                        '<td>' + badge + '</td>' +
                        '<td><button type="button" class="btn-ver" data-prods="' + ced + '" title="Ver productos y saldos de este trabajador"><svg class="ic " viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Ver' + nuevo + '</button></td></tr>';
                }).join('') : '<tr><td colspan="7" class="empty">Aún no hay cuentas activas.</td></tr>';

                $('pagerCuentas').innerHTML = pagerHTML(cs.length, cs.length ? ini + 1 : 0, Math.min(ini + POR_PAG_CUENTAS, cs.length), tp);
            };
            $('pagerCuentas').addEventListener('click', e => {
                const b = e.target.closest('button[data-pg]');
                if (!b || b.disabled) return;
                pag = parseInt(b.dataset.pg) || 1;
                filtrarEstadoCuentas();
            });
            filtrarEstadoCuentas();
        })();
