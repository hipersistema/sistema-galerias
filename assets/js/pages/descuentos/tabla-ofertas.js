        (function () {
            'use strict';
            if (window.__hgOf) return;

            var POR = 10;
            var $ = function (id) { return document.getElementById(id); };
            var norm = function (t) { return (t || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
            var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
            var ico = function (p) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
            };
            var I = {
                tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
                plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
                search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
                x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
                pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
                trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>'
            };
            var ocultar = function (el) { if (el) el.setAttribute('data-hg-oculto', '1'); };

            function comun(els) {
                for (var a = els[0]; a; a = a.parentElement) {
                    if (els.every(function (e) { return a.contains(e); })) return a;
                }
                return null;
            }

            function init() {
                var filtro = $('filtroOf'), tb = $('tablaOfertas'), form = $('formOferta');
                if (!filtro || !tb) return false;
                var tabla = tb.tagName === 'TABLE' ? tb : tb.closest('table');
                if (!tabla) return false;
                var root = comun([filtro, tabla].concat(form ? [form] : []));
                if (!root || root === document.body || root === document.documentElement) {
                    console.warn('hg-of: no se encontró el contenedor de la pestaña');
                    return false;
                }
                window.__hgOf = true;
                root.classList.add('hg-of');

                /* ---- Encabezado ---- */
                root.querySelectorAll('h1,h2,h3,h4').forEach(function (h) {
                    if (h.id === 'ofTitulo' || h.querySelector('#ofTitulo')) return;
                    if (/^(productos en oferta|ofertas\b|registrar oferta|nueva oferta|editar oferta)/i.test((h.textContent || '').trim())) ocultar(h);
                });
                var ban = document.createElement('div');
                ban.className = 'hg-of-banner';
                ban.setAttribute('data-no-i18n', '');
                ban.innerHTML =
                    '<span class="hg-of-ico">' + ico(I.tag) + '</span>' +
                    '<div class="hg-of-ttl"><h2>Productos en oferta</h2><p>Administra precios especiales y disponibilidad de productos.</p></div>' +
                    '<button type="button" class="hg-of-add">' + ico(I.plus) + '<span>Nueva oferta</span></button>';
                root.insertBefore(ban, root.firstChild);

                /* ---- Buscador ---- */
                filtro.setAttribute('placeholder', 'Buscar oferta o producto...');
                var wrap = document.createElement('div');
                wrap.className = 'hg-of-search';
                filtro.parentNode.insertBefore(wrap, filtro);
                wrap.insertAdjacentHTML('beforeend', ico(I.search));
                wrap.appendChild(filtro);
                var clr = document.createElement('button');
                clr.type = 'button';
                clr.className = 'hg-of-clear';
                clr.setAttribute('aria-label', 'Limpiar búsqueda');
                clr.innerHTML = ico(I.x);
                wrap.appendChild(clr);
                var refClr = function () { clr.classList.toggle('on', filtro.value !== ''); };
                filtro.addEventListener('input', refClr);
                clr.addEventListener('click', function () {
                    filtro.value = '';
                    var soloKeyup = filtro.getAttribute('onkeyup') && !filtro.getAttribute('oninput');
                    filtro.dispatchEvent(new Event(soloKeyup ? 'keyup' : 'input', { bubbles: true }));
                    refClr();
                    filtro.focus();
                });
                refClr();

                /* ---- Tarjeta de la tabla ---- */
                var card = null;
                for (var a = tabla.parentElement; a && a !== root; a = a.parentElement) {
                    if (a.contains(filtro) || (form && a.contains(form))) break;
                    card = a;
                }
                if (card) card.classList.add('hg-of-card');

                /* ---- Modal con el formulario existente ---- */
                var ov = null, avisos = [];
                function reiniciarAvisos() { avisos.forEach(function (cb) { cb.checked = false; }); }
                function abrir() {
                    if (!ov) return;
                    ov.hidden = false;
                    document.body.style.overflow = 'hidden';
                    reiniciarAvisos();
                    setTimeout(function () { var d = $('ofBuscar') || (form && form.querySelector('input')); if (d) d.focus(); }, 60);
                }
                function cerrar(cancelar) {
                    if (!ov) return;
                    if (cancelar !== false && typeof window.cancelarEdicionOferta === 'function') {
                        try { window.cancelarEdicionOferta(); } catch (e) { console.warn(e); }
                    }
                    ov.hidden = true;
                    document.body.style.overflow = '';
                }
                if (form) {
                    ov = document.createElement('div');
                    ov.className = 'hg-of-modal';
                    ov.hidden = true;
                    ov.setAttribute('data-no-i18n', '');
                    ov.innerHTML =
                        '<div class="hg-of-dialog" role="dialog" aria-modal="true">' +
                        '<div class="hg-of-mhead"><span class="hg-of-slot"></span>' +
                        '<button type="button" class="hg-of-x" aria-label="Cerrar">' + ico(I.x) + '</button></div>' +
                        '<div class="hg-of-mbody"></div></div>';
                    document.body.appendChild(ov);

                    var slot = ov.querySelector('.hg-of-slot');
                    var tit = $('ofTitulo');
                    if (tit) {
                        var hp = tit.closest('h1,h2,h3,h4,h5');
                        slot.appendChild(tit);
                        if (hp && hp !== tit && !hp.textContent.trim()) ocultar(hp);
                        new MutationObserver(function () {
                            if (/editar/i.test(tit.textContent || '') && ov.hidden) abrir();
                        }).observe(tit, { childList: true, characterData: true, subtree: true });
                    } else {
                        slot.innerHTML = '<h3>Nueva oferta</h3>';
                    }

                    var viejo = form.parentElement;
                    form.removeAttribute('hidden');
                    form.style.display = '';
                    form.querySelectorAll('h1,h2,h3,h4,h5,legend').forEach(function (h) { if (h.id !== 'ofTitulo') ocultar(h); });
                    ov.querySelector('.hg-of-mbody').appendChild(form);

                    var c = viejo;
                    while (c && c.parentElement && c.parentElement !== root &&
                        !c.parentElement.contains(tabla) && !c.parentElement.contains(filtro)) c = c.parentElement;
                    if (c && c !== root && !c.contains(tabla) && !c.contains(filtro) && !c.contains(ban)) ocultar(c);

                    // "Avisar en el grupo": se oculta y queda desmarcado
                    form.querySelectorAll('input[type=checkbox]').forEach(function (cb) {
                        var lab = cb.closest('label') || cb.parentElement;
                        if (lab && /avisar/i.test(lab.textContent || '')) {
                            cb.checked = false;
                            avisos.push(cb);
                            if (lab !== form && lab.querySelectorAll('input,select,textarea').length <= 1) ocultar(lab); else ocultar(cb);
                        }
                    });

                    // Cancelar + Guardar
                    var sub = $('btnOferta') || form.querySelector('[type=submit]');
                    var can0 = $('btnOfertaCancel');
                    if (can0) ocultar(can0);
                    var acc = document.createElement('div');
                    acc.className = 'hg-of-actions';
                    var can = document.createElement('button');
                    can.type = 'button';
                    can.className = 'hg-of-cancel';
                    can.textContent = 'Cancelar';
                    can.addEventListener('click', function () { cerrar(true); });
                    acc.appendChild(can);
                    if (sub) { sub.parentNode.insertBefore(acc, sub); acc.appendChild(sub); } else form.appendChild(acc);

                    ov.addEventListener('click', function (e) { if (e.target === ov) cerrar(true); });
                    ov.querySelector('.hg-of-x').addEventListener('click', function () { cerrar(true); });
                    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && !ov.hidden) cerrar(true); });

                    // Éxito = el precio queda vacío (el formulario se limpió) -> cierra
                    var vigilar = function () {
                        var p = $('ofPrecio');
                        if (!p || !p.value.trim()) return;
                        var n = 0, t = setInterval(function () {
                            if (++n > 60) { clearInterval(t); return; }
                            var pp = $('ofPrecio');
                            if (pp && pp.value.trim() === '') { clearInterval(t); cerrar(false); }
                        }, 150);
                    };
                    if (sub) {
                        sub.addEventListener('click', reiniciarAvisos, true);
                        sub.addEventListener('click', vigilar);
                    }
                    form.addEventListener('submit', function () { reiniciarAvisos(); vigilar(); });
                }
                ban.querySelector('.hg-of-add').addEventListener('click', function () {
                    if (typeof window.cancelarEdicionOferta === 'function') { try { window.cancelarEdicionOferta(); } catch (e) { } }
                    abrir();
                });

                /* ---- Decoración de filas ---- */
                function cabecera() { return (tabla.tHead && tabla.tHead.rows[0]) || tabla.querySelector('tr'); }
                function filasDe(n) {
                    var rs = Array.prototype.slice.call(tabla.querySelectorAll('tbody tr'));
                    if (!rs.length) rs = Array.prototype.slice.call(tabla.querySelectorAll('tr')).slice(1);
                    return rs.filter(function (tr) { return tr.children.length === n; });
                }
                function envolver(td) {
                    var s = null;
                    for (var i = 0; i < td.children.length; i++) if (td.children[i].classList.contains('hg-pill')) s = td.children[i];
                    if (!s) {
                        s = document.createElement('span');
                        s.className = 'hg-pill';
                        while (td.firstChild) s.appendChild(td.firstChild);
                        td.appendChild(s);
                    }
                    return s;
                }
                function estado(s, clases, cual) {
                    clases.forEach(function (c) { s.classList.remove(c); });
                    s.classList.add(cual);
                }
                function decorar() {
                    var hr = cabecera();
                    if (!hr) return;
                    var ths = Array.prototype.slice.call(hr.children), idx = {};
                    ths.forEach(function (th, i) {
                        var x = norm(th.textContent);
                        if (/^c[oó]d/.test(x)) idx.cod = i;
                        else if (/^(producto|descripci)/.test(x)) idx.prod = i;
                        else if (/cant|stock|dispon/.test(x)) idx.stock = i;
                        else if (/precio/.test(x)) idx.precio = i;
                        else if (/^nota/.test(x)) idx.nota = i;
                        else if (/^acci/.test(x)) idx.acc = i;
                    });
                    ['stock', 'precio', 'nota', 'acc'].forEach(function (k) { if (idx[k] !== undefined) ths[idx[k]].classList.add('hg-ctr'); });
                    filasDe(ths.length).forEach(function (tr) {
                        var c = tr.children;
                        if (idx.cod !== undefined) c[idx.cod].classList.add('hg-cell-cod');
                        if (idx.prod !== undefined) c[idx.prod].classList.add('hg-cell-prod');
                        if (idx.stock !== undefined) {
                            c[idx.stock].classList.add('hg-ctr');
                            var s = envolver(c[idx.stock]);
                            var n = parseFloat(String(s.textContent).replace(/[^\d.\-]/g, ''));
                            estado(s, ['hg-p-ok', 'hg-p-warn', 'hg-p-bad'], isNaN(n) ? 'hg-p-ok' : (n > 0 ? 'hg-p-ok' : (n === 0 ? 'hg-p-warn' : 'hg-p-bad')));
                        }
                        if (idx.precio !== undefined) {
                            c[idx.precio].classList.add('hg-ctr');
                            envolver(c[idx.precio]).classList.add('hg-p-precio');
                        }
                        if (idx.nota !== undefined) {
                            c[idx.nota].classList.add('hg-ctr');
                            var sn = envolver(c[idx.nota]);
                            var tx = (sn.textContent || '').trim();
                            sn.classList.add('hg-p-nota');
                            if (!tx || tx === '-' || tx === '—') {
                                if (!sn.children.length) sn.textContent = '';
                                sn.classList.add('vacia'); sn.classList.remove('rojo');
                            } else {
                                sn.classList.remove('vacia');
                                sn.classList.toggle('rojo', /vencid/i.test(tx));
                            }
                        }
                        if (idx.acc !== undefined) {
                            var ca = c[idx.acc];
                            ca.classList.add('hg-cell-acc');
                            ca.querySelectorAll('button,a').forEach(function (b) {
                                if (b.dataset.hgTipo) return;
                                var s2 = norm((b.textContent || '') + ' ' + (b.title || '') + ' ' + (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('onclick') || ''));
                                var tipo = /elimin|borrar|delete|remove|trash/.test(s2) ? 'del' : (/edit|modif|pencil/.test(s2) ? 'edit' : '');
                                if (!tipo) return;
                                var lab = (b.textContent || '').replace(/[^\p{L}\s]/gu, '').trim() || (tipo === 'del' ? 'Eliminar' : 'Editar');
                                b.dataset.hgTipo = tipo;
                                b.classList.add('hg-act', 'hg-act-' + tipo);
                                b.innerHTML = ico(tipo === 'del' ? I.trash : I.pencil) + '<span>' + esc(lab) + '</span>';
                            });
                        }
                    });
                }

                // Editar abre el modal; Eliminar pide confirmación si la original no la pide
                tabla.addEventListener('click', function (e) {
                    var b = e.target.closest ? e.target.closest('[data-hg-tipo]') : null;
                    if (!b) return;
                    if (b.dataset.hgTipo === 'edit') { setTimeout(abrir, 0); return; }
                    var m = /([A-Za-z_$][\w$]*)\s*\(/.exec(b.getAttribute('onclick') || '');
                    var fn = m && typeof window[m[1]] === 'function' ? String(window[m[1]]) : '';
                    if (/confirm\s*\(|swal|confirmar/i.test(fn)) return;
                    if (!window.confirm('¿Eliminar esta oferta? Esta acción no se puede deshacer.')) {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                }, true);

                /* ---- Paginación numerada (sobre las filas cargadas) ---- */
                var myPage = 1;
                var pk = document.createElement('div');
                pk.className = 'hg-of-pg';
                pk.setAttribute('data-no-i18n', '');
                pk.innerHTML = '<span class="hg-of-info"></span><nav class="hg-of-nav" aria-label="Paginación"></nav>';
                if (card) card.appendChild(pk); else tabla.insertAdjacentElement('afterend', pk);
                pk.addEventListener('click', function (e) {
                    var b = e.target.closest('[data-p]');
                    if (!b || b.disabled) return;
                    myPage = parseInt(b.getAttribute('data-p'), 10) || 1;
                    correr();
                });

                function pintar(N, pags, ini) {
                    pk.style.display = N ? '' : 'none';
                    pk.querySelector('.hg-of-info').textContent =
                        'Mostrando ' + (N ? ini + 1 : 0) + '–' + Math.min(ini + POR, N) + ' de ' + N + (N === 1 ? ' oferta' : ' ofertas');
                    var nav = pk.querySelector('.hg-of-nav');
                    nav.style.display = pags > 1 ? '' : 'none';
                    var set = {};
                    [1, pags, myPage - 1, myPage, myPage + 1].forEach(function (p) { if (p >= 1 && p <= pags) set[p] = 1; });
                    var lista = Object.keys(set).map(Number).sort(function (x, y) { return x - y; });
                    var h = '<button type="button" class="hg-of-b" aria-label="Anterior" data-p="' + (myPage - 1) + '"' + (myPage <= 1 ? ' disabled' : '') + '>‹</button>';
                    var prev = 0;
                    lista.forEach(function (p) {
                        if (p - prev > 1) h += '<span class="hg-of-dots">…</span>';
                        h += '<button type="button" class="hg-of-b' + (p === myPage ? ' on' : '') + '" data-p="' + p + '"' + (p === myPage ? ' aria-current="page"' : '') + '>' + p + '</button>';
                        prev = p;
                    });
                    h += '<button type="button" class="hg-of-b" aria-label="Siguiente" data-p="' + (myPage + 1) + '"' + (myPage >= pags ? ' disabled' : '') + '>›</button>';
                    nav.innerHTML = h;
                }
                function paginar() {
                    var hr = cabecera();
                    if (!hr) return;
                    var rs = filasDe(hr.children.length);
                    rs.forEach(function (tr) { tr.classList.remove('hg-pg-off'); });
                    var vis = rs.filter(function (tr) { return getComputedStyle(tr).display !== 'none'; });
                    var N = vis.length, pags = Math.max(1, Math.ceil(N / POR));
                    if (myPage > pags) myPage = pags;
                    if (myPage < 1) myPage = 1;
                    var ini = (myPage - 1) * POR;
                    vis.forEach(function (tr, i) { if (i < ini || i >= ini + POR) tr.classList.add('hg-pg-off'); });
                    pintar(N, pags, ini);
                }

                var pend = false;
                function correr() {
                    if (pend) return;
                    pend = true;
                    requestAnimationFrame(function () {
                        pend = false;
                        try { decorar(); paginar(); } catch (err) { console.warn('hg-of:', err); }
                    });
                }
                new MutationObserver(function (muts) {
                    if (muts.every(function (m) { return pk.contains(m.target); })) return;
                    correr();
                }).observe(card || tabla, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'hidden'] });

                filtro.addEventListener('input', function () { myPage = 1; setTimeout(correr, 0); });
                filtro.addEventListener('keyup', function () { myPage = 1; setTimeout(correr, 0); });
                correr();
                return true;
            }

            var n = 0;
            (function arrancar() {
                try { if (init()) return; } catch (e) { console.warn('hg-of:', e); return; }
                if (++n < 20) setTimeout(arrancar, 300);
            })();
        })();
