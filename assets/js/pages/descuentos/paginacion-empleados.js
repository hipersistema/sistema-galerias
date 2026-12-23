        (function () {
            'use strict';
            if (window.__hgEmpPag) return;
            window.__hgEmpPag = true;

            var POR = 5;
            var myPage = 1, Sg = 0, pager = null;
            var norm = function (t) { return (t || '').replace(/\s+/g, ' ').trim().toLowerCase(); };

            function buscarTabla() {
                var ts = document.querySelectorAll('table');
                for (var i = 0; i < ts.length; i++) {
                    var hr = (ts[i].tHead && ts[i].tHead.rows[0]) || ts[i].querySelector('tr');
                    if (!hr) continue;
                    var tx = Array.prototype.map.call(hr.children, function (th) { return norm(th.textContent); });
                    if (tx.some(function (x) { return /^c[eé]dula/.test(x); }) &&
                        tx.some(function (x) { return /^cargo\b/.test(x); })) return { t: ts[i], n: hr.children.length };
                }
                return null;
            }

            function filas(t, n) {
                var rs = Array.prototype.slice.call(t.querySelectorAll('tbody tr'));
                if (!rs.length) rs = Array.prototype.slice.call(t.querySelectorAll('tr')).slice(1);
                return rs.filter(function (tr) { return tr.children.length === n; });
            }

            // Paginación original: "Mostrando a-b de N", "Página X de Y", Anterior, Siguiente
            function buscarEn(raiz) {
                var mejor = null, els = raiz.querySelectorAll('div,nav,footer,section,p,span');
                for (var i = 0; i < els.length; i++) {
                    var el = els[i];
                    if (el.closest('.hg-pg')) continue;
                    var t = norm(el.textContent);
                    if (t.length > 160 || t.indexOf('mostrando') < 0 || !/p[áa]gina \d+ de \d+/.test(t)) continue;
                    var bs = el.querySelectorAll('button,a,[role=button]'), ant = null, sig = null;
                    for (var j = 0; j < bs.length; j++) {
                        var x = norm(bs[j].textContent);
                        if (/anterior/.test(x)) ant = bs[j];
                        else if (/siguiente/.test(x)) sig = bs[j];
                    }
                    if (!ant || !sig) continue;
                    if (!mejor || mejor.el.contains(el)) mejor = { el: el, ant: ant, sig: sig };
                }
                return mejor;
            }

            function orig(tabla) {
                for (var a = tabla.parentElement; a; a = a.parentElement) {
                    var f = buscarEn(a);
                    if (f) return f;
                }
                return null;
            }

            function estado(el) {
                var t = norm(el.textContent);
                var a = /mostrando\s+(\d+)\s*[-–—]\s*(\d+)\s+de\s+(\d+)/.exec(t);
                var b = /p[áa]gina\s+(\d+)\s+de\s+(\d+)/.exec(t);
                return {
                    ini: a ? +a[1] : 0, fin: a ? +a[2] : 0, total: a ? +a[3] : 0,
                    cur: b ? +b[1] : 1, tot: Math.max(1, b ? +b[2] : 1)
                };
            }

            function montar(elOrig) {
                if (pager && pager.parentNode) pager.parentNode.removeChild(pager);
                pager = document.createElement('div');
                pager.className = 'hg-pg';
                pager.setAttribute('data-no-i18n', '');
                pager.innerHTML = '<span class="hg-pg-info"></span><nav class="hg-pg-nav" aria-label="Paginación"></nav>';
                pager.addEventListener('click', function (e) {
                    var b = e.target.closest('[data-p]');
                    if (!b || b.disabled) return;
                    myPage = parseInt(b.getAttribute('data-p'), 10) || 1;
                    correr();
                });
                elOrig.insertAdjacentElement('beforebegin', pager);
            }

            function pintar(N, pags, pp) {
                var a = N ? (myPage - 1) * pp + 1 : 0, b = Math.min(myPage * pp, N);
                pager.querySelector('.hg-pg-info').textContent = 'Mostrando ' + a + '–' + b + ' de ' + N + ' registros';
                var set = {};
                [1, pags, myPage - 1, myPage, myPage + 1].forEach(function (p) { if (p >= 1 && p <= pags) set[p] = 1; });
                var lista = Object.keys(set).map(Number).sort(function (x, y) { return x - y; });
                var h = '<button type="button" class="hg-pg-b" aria-label="Anterior" data-p="' + (myPage - 1) + '"' +
                    (myPage <= 1 ? ' disabled' : '') + '>‹</button>';
                var prev = 0;
                lista.forEach(function (p) {
                    if (p - prev > 1) h += '<span class="hg-pg-dots">…</span>';
                    h += '<button type="button" class="hg-pg-b' + (p === myPage ? ' on' : '') + '" data-p="' + p + '"' +
                        (p === myPage ? ' aria-current="page"' : '') + '>' + p + '</button>';
                    prev = p;
                });
                h += '<button type="button" class="hg-pg-b" aria-label="Siguiente" data-p="' + (myPage + 1) + '"' +
                    (myPage >= pags ? ' disabled' : '') + '>›</button>';
                pager.querySelector('.hg-pg-nav').innerHTML = h;
            }

            function render() {
                var ft = buscarTabla();
                if (!ft) return;
                var f = orig(ft.t);
                if (!f) { if (pager && pager.parentNode) pager.parentNode.removeChild(pager); return; }
                f.el.setAttribute('data-hg-oculto', '1');
                if (!pager || !pager.isConnected || pager.nextElementSibling !== f.el) montar(f.el);

                var e = estado(f.el);
                // tamaño de página del original (constante de la app)
                if (e.tot > 1) Sg = e.cur === 1 ? e.fin : Math.round((e.ini - 1) / (e.cur - 1));
                var S = Sg || Infinity;
                var pp = Math.min(POR, S);
                var N = e.total, pags = Math.max(1, Math.ceil(N / pp));
                if (myPage > pags) myPage = pags;
                if (myPage < 1) myPage = 1;

                // ¿en qué página del original está la fila que toca?
                var need = (S === Infinity) ? 1 : Math.min(e.tot, Math.floor(((myPage - 1) * pp) / S) + 1);
                if (e.cur !== need) {
                    var b = e.cur < need ? f.sig : f.ant;
                    if (b && !b.disabled) b.click(); // el re-render dispara otro render()
                    pintar(N, pags, pp);
                    return;
                }

                var rs = filas(ft.t, ft.n);
                rs.forEach(function (tr) { tr.classList.remove('hg-pg-off'); });
                var vis = rs.filter(function (tr) { return getComputedStyle(tr).display !== 'none'; });
                var ini = (S === Infinity) ? (myPage - 1) * pp : ((myPage - 1) * pp) % S;
                vis.forEach(function (tr, i) { if (i < ini || i >= ini + pp) tr.classList.add('hg-pg-off'); });
                pintar(N, pags, pp);
            }

            var pendiente = false;
            function correr() {
                if (pendiente) return;
                pendiente = true;
                requestAnimationFrame(function () {
                    pendiente = false;
                    try { render(); } catch (err) { console.warn('hg-emp-pag:', err); }
                });
            }

            new MutationObserver(function (muts) {
                if (pager && muts.every(function (m) { return pager.contains(m.target); })) return; // cambios propios
                correr();
            }).observe(document.body, { childList: true, subtree: true, characterData: true });

            // Buscar/filtrar -> vuelve a la página 1
            function alFiltrar(e) {
                var el = e.target;
                if (!el || (pager && pager.contains(el))) return;
                if (el.closest && el.closest('form,dialog,[role=dialog],.modal,.modal-overlay')) return;
                myPage = 1;
                setTimeout(correr, 0);
            }
            document.addEventListener('input', alFiltrar);
            document.addEventListener('change', alFiltrar);

            window.addEventListener('load', correr);
            [300, 1000, 2500].forEach(function (ms) { setTimeout(correr, ms); });
            correr();
        })();
