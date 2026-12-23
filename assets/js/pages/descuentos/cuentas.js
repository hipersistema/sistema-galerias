        (function () {
            const g = id => document.getElementById(id);
            const sec = document.querySelector('#tab-rrhh .rh-kpis');
            if (!sec || g('rrhhTodo')) return;

            const S = p => '<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
            const kp = (p, l, id, sub) => '<div class="rh-k"><span class="rh-ki">' + S(p) + '</span><div><small>' + l + '</small><b id="' + id + '">' + (id === 'rrhhN' ? '0' : '$0.00') + '</b>' + (sub ? '<em class="rh-sub" id="' + sub + '"></em>' : '') + '</div></div>';
            sec.innerHTML =
                kp('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', 'Trabajadores a descontar', 'rrhhN', 'rrhhSubN') +
                kp('<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>', 'A descontar esta nómina', 'rrhhTotal', 'rrhhSubTotal') +
                kp('<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>', 'Pasa a próxima nómina', 'rrhhNext', 'rrhhSubNext') +
                kp('<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>', 'Deuda pendiente total', 'rrhhTodo', '');

            function actualizar() {
                const sel = g('selNomina');
                if (!sel || !sel.value || !g('rrhhTodo')) return;
                // Las fechas de corte y de la nómina siguiente salen del texto que ya muestra la página
                const fs = g('rrhhInfo').querySelectorAll('strong');
                const corte = fs[0] ? fs[0].textContent : '';
                const sig = fs[1] ? fs[1].textContent : '';
                const pago = sel.value.split('-').reverse().join('/');
                const m = id => parseFloat(String(g(id).textContent).replace('$', '')) || 0;
                g('rrhhSubN').textContent = 'En la nómina del ' + pago;
                g('rrhhSubTotal').textContent = 'Nómina del ' + pago + ' · compras hasta el ' + corte;
                g('rrhhSubNext').textContent = 'Compras después del ' + corte + ' · se descuentan el ' + sig;
                g('rrhhTodo').textContent = '$' + (m('rrhhTotal') + m('rrhhNext')).toFixed(2);
            }

            const original = window.renderRrhh;
            if (typeof original === 'function') {
                window.renderRrhh = function () {
                    const r = original.apply(this, arguments);
                    actualizar();
                    return r;
                };
            }
            actualizar();
        })();
