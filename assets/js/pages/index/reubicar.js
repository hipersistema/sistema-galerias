        (function () {
            'use strict';
            if (window.__hgReubicar) return;
            window.__hgReubicar = true;

            const norm = t => (t || '').replace(/\s+/g, ' ').trim();
            const RE_CREAR = /crear usuario|创建用户/i;

            function moverPresencia() {
                const dest = document.querySelector('.tb-right');
                const w = document.querySelector('.sidebar .hg-wrap');
                if (!dest || !w) return;
                w.setAttribute('data-hg-ok', '1');
                w.classList.add('hg-presencia');
                const viejo = document.getElementById('estadoRed');
                if (viejo) { dest.insertBefore(w, viejo); viejo.remove(); }
                else dest.insertBefore(w, dest.firstChild);
            }

            // "Crear usuario": fuera de la barra lateral. Si el menu del usuario ya tiene uno, se oculta el de la barra;
            // si no, se mueve alli.
            function limpiarCrearUsuario() {
                const dd = document.getElementById('userDropdown');
                const sb = document.getElementById('sidebar');
                if (!dd || !sb) return;

                const cand = [...sb.querySelectorAll('*')].find(el =>
                    !el.closest('#userDropdown') && !el.closest('[data-hg-oculto]') &&
                    !el.querySelector('.utrigger,.nav-i,#userDropdown') &&
                    norm(el.textContent).length <= 30 && RE_CREAR.test(norm(el.textContent))
                );
                if (!cand) return;

                const yaEnMenu = dd.querySelector('[data-hg-crear]') || RE_CREAR.test(norm(dd.textContent));
                if (yaEnMenu) { cand.setAttribute('data-hg-oculto', '1'); return; }

                const btn = cand.matches('button,a,[role=button]') ? cand : (cand.querySelector('button,a,[role=button]') || cand);
                btn.setAttribute('data-hg-crear', '1');
                btn.classList.add('uitem');
                btn.setAttribute('role', 'menuitem');
                dd.insertBefore(btn, dd.querySelector('.uitem.danger') || null);
                btn.addEventListener('click', () => setTimeout(() => { if (typeof cerrarUserMenu === 'function') cerrarUserMenu(); }, 0));
                if (cand !== btn) cand.setAttribute('data-hg-oculto', '1');
            }

            let pendiente = false;
            function correr() {
                if (pendiente) return;
                pendiente = true;
                requestAnimationFrame(() => {
                    pendiente = false;
                    try { moverPresencia(); limpiarCrearUsuario(); } catch (e) { console.warn('hg-reubicar:', e); }
                });
            }

            // Los botones los inyectan sesion-usuario.js / usuarios-admin.js, a veces tarde o al cambiar de sesion
            new MutationObserver(correr).observe(document.body, { childList: true, subtree: true });
            window.addEventListener('load', correr);
            [300, 1000, 2500].forEach(ms => setTimeout(correr, ms));
            correr();
        })();
