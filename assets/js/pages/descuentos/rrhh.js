        /* RRHH-REDISENO-2026: vistas, paginación real y decoración de botones (no altera cálculos) */
        (function () {
            'use strict';
            if (window.__hgRrhhRediseno) return;
            window.__hgRrhhRediseno = true;

            const g = id => document.getElementById(id);
            const S = (p, s) => '<svg class="ic" viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
            const IC = {
                shield: S('<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>', 16),
                receipt: S('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>', 16),
                undo: S('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>', 16),
                pencil: S('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>', 16)
            };
            const POR = 10;   // trabajadores / registros por página

            /* ---------- vistas Nómina / Historial ---------- */
            const vistas = { nomina: g('rhPaneNomina'), hist: g('rhPaneHist') };
            function setVista(v) {
                document.querySelectorAll('#tab-rrhh .rh-tab').forEach(b => {
                    const on = b.dataset.rh === v;
                    b.classList.toggle('on', on);
                    b.setAttribute('aria-selected', on);
                });
                Object.keys(vistas).forEach(k => { vistas[k].hidden = k !== v; });
                g('rhInfo').hidden = v !== 'nomina';
                g('rhKpis').hidden = v !== 'nomina';
                if (v === 'hist') {
                    if (typeof window.cargarHistorial === 'function') window.cargarHistorial();
                    if (typeof window.renderHistorial === 'function') window.renderHistorial();
                }
            }
            document.querySelector('#tab-rrhh .rh-tabs').addEventListener('click', e => {
                const b = e.target.closest('.rh-tab');
                if (b) setVista(b.dataset.rh);
            });

            /* ---------- paginación (sobre las filas ya filtradas por la lógica existente) ---------- */
            const CFG = {
                nom: { tb: 'tablaRrhh', pg: 'pagerRrhh', un: 'trabajadores', pag: 1, last: null,
                    sig: () => g('selNomina').value + '|' + g('filtroRrhh').value },
                hist: { tb: 'tablaHistorial', pg: 'pagerHist', un: 'descuentos', pag: 1, last: null,
                    sig: () => g('selHistNomina').value + '|' + g('filtroHist').value }
            };
            function numeros(p, tp) {
                const s = new Set([1, tp, p - 1, p, p + 1].filter(n => n >= 1 && n <= tp));
                const a = [...s].sort((x, y) => x - y), out = [];
                a.forEach((n, i) => { if (i && n - a[i - 1] > 1) out.push('…'); out.push(n); });
                return out;
            }
            const chev = d => '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
            function paginar(k) {
                const c = CFG[k], tb = g(c.tb), pg = g(c.pg);
                if (!tb || !pg) return;
                const rows = [...tb.children].filter(tr => tr.children.length > 1);
                const sig = c.sig();
                if (sig !== c.last) { c.last = sig; c.pag = 1; }
                const N = rows.length, tp = Math.max(1, Math.ceil(N / POR));
                c.pag = Math.min(Math.max(c.pag, 1), tp);
                const ini = (c.pag - 1) * POR;
                rows.forEach((tr, i) => { tr.hidden = i < ini || i >= ini + POR; });
                if (!N) { pg.innerHTML = ''; return; }
                const fin = Math.min(ini + POR, N);
                pg.innerHTML = '<div>Mostrando <strong>' + (ini + 1) + '–' + fin + '</strong> de <strong>' + N + '</strong> ' + c.un + '</div>' +
                    (tp > 1 ? '<div class="pnums"><button type="button" class="pgn" data-pg="' + (c.pag - 1) + '" aria-label="Página anterior"' + (c.pag <= 1 ? ' disabled' : '') + '>' + chev('m15 18-6-6 6-6') + '</button>' +
                        numeros(c.pag, tp).map(n => n === '…' ? '<span class="pgel">…</span>'
                            : '<button type="button" class="pgn' + (n === c.pag ? ' on' : '') + '" data-pg="' + n + '"' + (n === c.pag ? ' aria-current="page"' : '') + '>' + n + '</button>').join('') +
                        '<button type="button" class="pgn" data-pg="' + (c.pag + 1) + '" aria-label="Página siguiente"' + (c.pag >= tp ? ' disabled' : '') + '>' + chev('m9 18 6-6-6-6') + '</button></div>' : '');
            }
            Object.keys(CFG).forEach(k => {
                g(CFG[k].pg).addEventListener('click', e => {
                    const b = e.target.closest('button[data-pg]');
                    if (!b || b.disabled) return;
                    CFG[k].pag = parseInt(b.dataset.pg, 10) || 1;
                    paginar(k);
                });
            });

            /* ---------- decoración: iconos Lucide en lugar de emojis ---------- */
            function decorarNomina() {
                const tb = g('tablaRrhh');
                tb.querySelectorAll('button[data-rrhh-ced]').forEach(b => {
                    const aviso = b.dataset.rrhhAviso || '';
                    const prox = /posterior al corte/i.test(aviso), ant = !prox && !!aviso;
                    b.classList.remove('btn', 'btn-sm', 'btn-amber', 'btn-wait');
                    b.classList.add('rh-desc');
                    b.classList.toggle('rh-wait', prox);
                    b.classList.toggle('rh-ant', ant);
                    b.innerHTML = IC.shield + '<span>Descontar' + (ant ? ' (anticipado)' : '') + '</span>';
                });
                [...tb.children].forEach(tr => {
                    if (tr.children.length < 7) return;
                    const c = tr.children[5];
                    if (/^\$0(\.00)?$/.test(c.textContent.trim())) c.innerHTML = '<span class="rh-dash">—</span>';
                    const b = tr.querySelector('button.rh-wait');
                    if (b && !c.querySelector('.rh-tag')) {
                        const m = /nómina del (\d{2}\/\d{2}\/\d{4})/i.exec(b.dataset.rrhhAviso || '');
                        c.insertAdjacentHTML('beforeend', '<span class="rh-tag"' + (m ? ' title="Se descuenta el ' + m[1] + '"' : '') + '>Próxima nómina</span>');
                    }
                });
            }
            function decorarHist() {
                g('tablaHistorial').querySelectorAll('button').forEach(b => {
                    let t = null;
                    if (b.hasAttribute('data-h-ticket')) t = ['rh-act-tk', IC.receipt, 'Ticket'];
                    else if (b.hasAttribute('data-h-anular')) t = ['rh-act-an', IC.undo, 'Anular'];
                    else if (b.hasAttribute('data-h-corregir')) t = ['rh-act-co', IC.pencil, 'Corregir'];
                    if (!t) return;
                    b.className = 'rh-act ' + t[0];
                    b.innerHTML = t[1] + '<span>' + t[2] + '</span>';
                });
            }

            /* ---------- se envuelven (no se reemplazan) las funciones existentes ---------- */
            const rr = window.renderRrhh;
            if (typeof rr === 'function') {
                window.renderRrhh = function () {
                    const r = rr.apply(this, arguments);
                    try { decorarNomina(); paginar('nom'); } catch (e) { console.warn('rrhh-rediseno:', e); }
                    return r;
                };
            }
            const rh = window.renderHistorial;
            if (typeof rh === 'function') {
                window.renderHistorial = function () {
                    const r = rh.apply(this, arguments);
                    try { decorarHist(); paginar('hist'); } catch (e) { console.warn('rrhh-rediseno:', e); }
                    return r;
                };
            }
            try { if (window.renderRrhh) window.renderRrhh(); if (window.renderHistorial) window.renderHistorial(); } catch (e) { }
        })();
