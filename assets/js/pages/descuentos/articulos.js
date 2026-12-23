        (function () {
            'use strict';
            if (window.__hgArt) return;

            var $ = function (id) { return document.getElementById(id); };
            var ico = function (p) {
                return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
            };
            var I = {
                pkg: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
                plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
                search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
                x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
            };
            var ocultar = function (el) { if (el) el.setAttribute('data-hg-oculto', '1'); };

            function comun(els) {
                for (var a = els[0]; a; a = a.parentElement) {
                    if (els.every(function (e) { return a.contains(e); })) return a;
                }
                return null;
            }

            function init() {
                var filtro = $('filtroArt'), tb = $('tablaArticulosSup'), pg = $('pagerArt'), form = $('formAddArticulo');
                if (!filtro || !tb || !pg) return false;
                var tabla = tb.tagName === 'TABLE' ? tb : tb.closest('table');
                if (!tabla) return false;
                var root = comun([filtro, tabla, pg].concat(form ? [form] : []));
                if (!root || root === document.body || root === document.documentElement) {
                    console.warn('hg-art: no se encontró el contenedor de la pestaña');
                    return false;
                }
                window.__hgArt = true;
                root.classList.add('hg-art');

                /* ---- Encabezado ---- */
                root.querySelectorAll('h1,h2,h3,h4').forEach(function (h) {
                    if (/^art[ií]culos( del supermercado)?$/i.test((h.textContent || '').trim())) ocultar(h);
                });
                var ban = document.createElement('div');
                ban.className = 'hg-art-head';
                ban.setAttribute('data-no-i18n', '');
                ban.innerHTML =
                    '<span class="hg-art-ico">' + ico(I.pkg) + '</span>' +
                    '<div class="hg-art-ttl"><h2>Artículos del supermercado</h2>' +
                    '<p>Consulta y registra los productos disponibles para las asignaciones.</p></div>' +
                    '<button type="button" class="hg-art-add">' + ico(I.plus) + '<span>Agregar artículo</span></button>';
                root.insertBefore(ban, root.firstChild);

                /* ---- Buscador ---- */
                filtro.setAttribute('placeholder', 'Buscar por artículo o código...');
                var wrap = document.createElement('div');
                wrap.className = 'hg-art-search';
                filtro.parentNode.insertBefore(wrap, filtro);
                wrap.insertAdjacentHTML('beforeend', ico(I.search));
                wrap.appendChild(filtro);
                var clr = document.createElement('button');
                clr.type = 'button';
                clr.className = 'hg-art-clear';
                clr.setAttribute('aria-label', 'Limpiar búsqueda');
                clr.innerHTML = ico(I.x);
                wrap.appendChild(clr);
                var refrescarClr = function () { clr.classList.toggle('on', filtro.value !== ''); };
                filtro.addEventListener('input', refrescarClr);
                clr.addEventListener('click', function () {
                    filtro.value = '';
                    var soloKeyup = filtro.getAttribute('onkeyup') && !filtro.getAttribute('oninput');
                    filtro.dispatchEvent(new Event(soloKeyup ? 'keyup' : 'input', { bubbles: true }));
                    refrescarClr();
                    filtro.focus();
                });
                refrescarClr();

                /* ---- Tarjeta de la tabla ---- */
                var card = tabla.parentElement;
                while (card && card !== root && !card.contains(pg)) card = card.parentElement;
                if (!card || card === root || card.contains(filtro) || (form && card.contains(form))) card = tabla.parentElement;
                if (card && card !== root && !card.contains(filtro)) card.classList.add('hg-art-card');

                /* ---- Modal con el formulario existente (se mueve el nodo) ---- */
                var ov = null;
                function cerrar() { if (ov) { ov.hidden = true; document.body.style.overflow = ''; } }
                function abrir() {
                    if (!ov) return;
                    ov.hidden = false;
                    document.body.style.overflow = 'hidden';
                    setTimeout(function () { var d = $('manualArtBarras') || (form && form.querySelector('input')); if (d) d.focus(); }, 60);
                }
                if (form) {
                    ov = document.createElement('div');
                    ov.className = 'hg-modal';
                    ov.hidden = true;
                    ov.setAttribute('data-no-i18n', '');
                    ov.innerHTML =
                        '<div class="hg-modal-card" role="dialog" aria-modal="true" aria-labelledby="hgArtTit">' +
                        '<div class="hg-modal-head"><h3 id="hgArtTit">Registrar artículo</h3>' +
                        '<button type="button" class="hg-x" aria-label="Cerrar">' + ico(I.x) + '</button></div>' +
                        '<div class="hg-modal-body"></div></div>';
                    document.body.appendChild(ov);

                    var viejo = form.parentElement;
                    form.removeAttribute('hidden');
                    form.style.display = '';
                    form.querySelectorAll('h1,h2,h3,h4,h5,legend').forEach(ocultar);
                    ov.querySelector('.hg-modal-body').appendChild(form);

                    // oculta lo que quedó vacío donde estaba el formulario
                    var c = viejo;
                    while (c && c.parentElement && c.parentElement !== root &&
                        !c.parentElement.contains(tabla) && !c.parentElement.contains(filtro) && !c.parentElement.contains(pg)) {
                        c = c.parentElement;
                    }
                    if (c && c !== root && !c.contains(tabla) && !c.contains(filtro) && !c.contains(pg) && !c.contains(ban)) ocultar(c);

                    // Cancelar + Registrar
                    var sub = form.querySelector('[type=submit],button:not([type])');
                    var acc = document.createElement('div');
                    acc.className = 'hg-actions';
                    var can = document.createElement('button');
                    can.type = 'button';
                    can.className = 'hg-cancel';
                    can.textContent = 'Cancelar';
                    can.addEventListener('click', cerrar);
                    acc.appendChild(can);
                    if (sub) { sub.parentNode.insertBefore(acc, sub); acc.appendChild(sub); }
                    else form.appendChild(acc);

                    ov.addEventListener('click', function (e) { if (e.target === ov) cerrar(); });
                    ov.querySelector('.hg-x').addEventListener('click', cerrar);
                    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && !ov.hidden) cerrar(); });

                    // Éxito = el formulario se limpia (descripción queda vacía) -> cierra el modal
                    form.addEventListener('submit', function () {
                        var d = $('manualArtDesc');
                        if (!d || !d.value.trim()) return; // validación: se queda abierto
                        var n = 0, t = setInterval(function () {
                            if (++n > 30) { clearInterval(t); return; }
                            var dd = $('manualArtDesc');
                            if (dd && dd.value.trim() === '') { clearInterval(t); cerrar(); }
                        }, 150);
                    });
                }
                ban.querySelector('.hg-art-add').addEventListener('click', abrir);

                /* ---- Paginación numerada (controla la original) ---- */
                var pk = document.createElement('div');
                pk.className = 'hg-pg';
                pk.setAttribute('data-no-i18n', '');
                pk.innerHTML = '<span class="hg-pg-info"></span><nav class="hg-pg-nav" aria-label="Paginación"></nav>';
                pg.parentNode.insertBefore(pk, pg);

                var norm = function (t) { return (t || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
                var num = function (s) { return parseInt(String(s).replace(/[^\d]/g, ''), 10) || 0; };
                var objetivo = null, directos = 0, intento = 0, modoApp = null;

                function estado() {
                    var t = norm(pg.textContent);
                    var a = /mostrando\s+([\d.,]+)\s*[-–—]\s*([\d.,]+)\s+de\s+([\d.,]+)/.exec(t);
                    var b = /p[áa]gina\s+([\d.,]+)\s+de\s+([\d.,]+)/.exec(t);
                    if (!b) return null;
                    return { ini: a ? num(a[1]) : 0, fin: a ? num(a[2]) : 0, total: a ? num(a[3]) : 0, cur: num(b[1]), tot: Math.max(1, num(b[2])) };
                }
                function botones() {
                    var bs = pg.querySelectorAll('button,a,[role=button]'), r = { ant: null, sig: null };
                    for (var i = 0; i < bs.length; i++) {
                        var x = norm(bs[i].textContent);
                        if (/anterior/.test(x)) r.ant = bs[i];
                        else if (/siguiente/.test(x)) r.sig = bs[i];
                    }
                    return r;
                }
                function arg(b) {
                    return b?.hasAttribute('data-pagina') ? Number(b.dataset.pagina) : null;
                }
                function modo(bs, e) {
                    var s = arg(bs.sig), a = arg(bs.ant);
                    if (s !== null) {
                        if (s === e.cur + 1) return 'abs';
                        if (s === 1 && e.cur >= 2) return 'delta';
                        if (s === e.cur && e.cur >= 2) return 'abs0';
                    }
                    if (a !== null) {
                        if (a === e.cur - 1 && e.cur >= 2) return 'abs';
                        if (a === -1) return 'delta';
                        if (a === e.cur - 2 && e.cur >= 2) return 'abs0';
                    }
                    return null;
                }
                function avanzar(e) {
                    var bs = botones();
                    var m = (typeof window.irPagArt === 'function') ? (modoApp || modo(bs, e)) : null;
                    if (m && directos < 3) {
                        directos++;
                        modoApp = m;
                        window.irPagArt(m === 'abs' ? objetivo : (m === 'abs0' ? objetivo - 1 : objetivo - e.cur));
                        return;
                    }
                    var b = e.cur < objetivo ? bs.sig : bs.ant;
                    if (b && !b.disabled) b.click(); else objetivo = null;
                }
                function pintar(e) {
                    pk.querySelector('.hg-pg-info').textContent = e.total
                        ? 'Mostrando ' + e.ini + '–' + e.fin + ' de ' + e.total.toLocaleString('es-VE') + ' registros'
                        : 'Página ' + e.cur + ' de ' + e.tot;
                    var set = {};
                    [1, e.tot, e.cur - 1, e.cur, e.cur + 1].forEach(function (p) { if (p >= 1 && p <= e.tot) set[p] = 1; });
                    var lista = Object.keys(set).map(Number).sort(function (x, y) { return x - y; });
                    var h = '<button type="button" class="hg-pg-b" aria-label="Anterior" data-p="' + (e.cur - 1) + '"' + (e.cur <= 1 ? ' disabled' : '') + '>‹</button>';
                    var prev = 0;
                    lista.forEach(function (p) {
                        if (p - prev > 1) h += '<span class="hg-pg-dots">…</span>';
                        h += '<button type="button" class="hg-pg-b' + (p === e.cur ? ' on' : '') + '" data-p="' + p + '"' + (p === e.cur ? ' aria-current="page"' : '') + '>' + p.toLocaleString('es-VE') + '</button>';
                        prev = p;
                    });
                    h += '<button type="button" class="hg-pg-b" aria-label="Siguiente" data-p="' + (e.cur + 1) + '"' + (e.cur >= e.tot ? ' disabled' : '') + '>›</button>';
                    pk.querySelector('.hg-pg-nav').innerHTML = h;
                }
                function render() {
                    var e = estado();
                    if (!e) { pg.removeAttribute('data-hg-oculto'); pk.style.display = 'none'; return; }
                    pg.setAttribute('data-hg-oculto', '1');
                    pk.style.display = '';
                    if (objetivo !== null) {
                        if (objetivo === e.cur || objetivo < 1 || objetivo > e.tot) objetivo = null;
                        else if (intento++ > 800) objetivo = null;
                        else avanzar(e);
                    }
                    pintar(e);
                }
                pk.addEventListener('click', function (ev) {
                    var b = ev.target.closest('[data-p]');
                    if (!b || b.disabled) return;
                    objetivo = parseInt(b.getAttribute('data-p'), 10);
                    directos = 0; intento = 0;
                    render();
                });
                var pend = false;
                new MutationObserver(function () {
                    if (pend) return;
                    pend = true;
                    requestAnimationFrame(function () { pend = false; try { render(); } catch (err) { console.warn('hg-art:', err); } });
                }).observe(pg, { childList: true, subtree: true, characterData: true });
                render();
                return true;
            }

            var n = 0;
            (function arrancar() {
                try { if (init()) return; } catch (e) { console.warn('hg-art:', e); return; }
                if (++n < 20) setTimeout(arrancar, 300);
            })();
        })();
