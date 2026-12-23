        (function () {
            'use strict';
            if (window.__hgEmpCompacto) return;
            window.__hgEmpCompacto = true;

            var norm = function (t) { return (t || '').replace(/\s+/g, ' ').trim().toLowerCase(); };
            var OCULTAR = [/^cargo\b/, /^fecha de ingreso/, /^tope\b/];

            // 1. Titulo "Directorio de empleados" + chip de cantidad
            function ocultarTitulo() {
                document.querySelectorAll('h1,h2,h3,h4,h5,h6,div,span,p').forEach(function (el) {
                    if (el.hasAttribute('data-hg-oculto')) return;
                    var t = norm(el.textContent);
                    if (t.length > 80 || !/^directorio de empleados\b/.test(t)) return;
                    if (el.querySelector('table,input,select,button')) return;
                    el.setAttribute('data-hg-oculto', '1');
                });
            }

            // 2. Columnas (sirve aunque las filas las pinte JS)
            function compactarTablas() {
                document.querySelectorAll('table').forEach(function (t) {
                    var hr = (t.tHead && t.tHead.rows[0]) || t.querySelector('tr');
                    if (!hr) return;
                    var ths = Array.prototype.slice.call(hr.children);
                    var txt = ths.map(function (th) { return norm(th.textContent); });
                    var esEmpleados = txt.some(function (x) { return /^c[eé]dula/.test(x); }) &&
                        txt.some(function (x) { return /^cargo\b/.test(x); });
                    if (!esEmpleados) return;
                    t.classList.add('hg-emp-tabla');
                    var idx = [];
                    txt.forEach(function (x, i) {
                        if (OCULTAR.some(function (r) { return r.test(x); })) idx.push(i);
                    });
                    if (!idx.length) return;
                    t.querySelectorAll('tr').forEach(function (tr) {
                        var c = tr.children;
                        if (c.length !== ths.length) return; // filas con colspan (vacio / cargando)
                        idx.forEach(function (i) { c[i].classList.add('hg-col-off'); });
                    });
                });
            }

            var pendiente = false;
            function correr() {
                if (pendiente) return;
                pendiente = true;
                requestAnimationFrame(function () {
                    pendiente = false;
                    try { ocultarTitulo(); compactarTablas(); } catch (e) { console.warn('hg-emp-compacto:', e); }
                });
            }

            new MutationObserver(correr).observe(document.body, { childList: true, subtree: true });
            window.addEventListener('load', correr);
            [300, 1000, 2500].forEach(function (ms) { setTimeout(correr, ms); });
            correr();
        })();
