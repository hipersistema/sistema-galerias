        (function () {
            'use strict';
            if (window.__hgRediseno) return;
            window.__hgRediseno = true;

            /* ---- Barra lateral: contraer/expandir (misma clave que index.html) ---- */
            window.toggleSidebar = function () {
                if (window.innerWidth <= 900) { document.body.classList.toggle('side-open'); return; }
                const c = document.body.classList.toggle('side-collapsed');
                try { localStorage.setItem('hipergalerias_side', c ? '1' : '0'); } catch (_) { }
            };
            try { if (localStorage.getItem('hipergalerias_side') === '1') document.body.classList.add('side-collapsed'); } catch (_) { }
            document.addEventListener('click', function (e) {
                if (document.body.classList.contains('side-open') && !e.target.closest('#sidebar,#btnMenu'))
                    document.body.classList.remove('side-open');
            });

            /* ---- Fecha de hoy ---- */
            const f = document.getElementById('fechaHoy');
            if (f) f.textContent = new Date().toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });

            /* ---- Reubicar "En línea · N" y "Crear usuario" (los inyectan sesion-usuario.js / usuarios-admin.js) ---- */
            const norm = t => (t || '').replace(/\s+/g, ' ').trim();
            const RE_CREAR = /crear usuario|创建用户/i;
            const FUERA = 'main,.modal-overlay,#toastHost,#authGate,#userDropdown,[data-hg-ok],[data-hg-oculto]';

            // solo se revisan la barra lateral, la barra superior y elementos sueltos fuera del contenido
            function todos() {
                const raices = [...document.querySelectorAll('#sidebar, header')];
                document.body.querySelectorAll(':scope > *').forEach(c => {
                    if (!c.matches('.app,#sidebar,script,style,link,.modal-overlay,#toastHost,#authGate,#progressBar')) raices.push(c);
                });
                const app = document.querySelector('.app');
                if (app) app.querySelectorAll(':scope > *').forEach(c => { if (!c.matches('header,main')) raices.push(c); });
                const out = [];
                raices.forEach(r => { out.push(r); r.querySelectorAll('*').forEach(x => out.push(x)); });
                return out;
            }

            function moverPresencia() {
                const dest = document.getElementById('tbRight');
                const w = document.querySelector('.hg-wrap:not([data-hg-ok])');
                if (!dest || !w) return;
                w.setAttribute('data-hg-ok', '1');
                w.classList.add('hg-presencia');
                if (w.parentElement !== dest) dest.insertBefore(w, document.getElementById('fechaPill') || dest.firstChild);
            }

            function limpiarCrearUsuario() {
                const dd = document.getElementById('userDropdown');
                if (!dd) return;
                const cand = todos().find(el =>
                    !el.closest('#userDropdown,.modal-overlay,[role=dialog],[aria-modal],dialog,form,[data-hg-oculto]') &&
                    !el.querySelector('.utrigger,.nav-i,#userDropdown,header,.sidebar') &&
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
                    try { moverPresencia(); limpiarCrearUsuario(); } catch (e) { console.warn('hg-rediseno:', e); }
                });
            }
            // los botones se inyectan tarde o al cambiar de sesión
            new MutationObserver(correr).observe(document.body, { childList: true, subtree: true });
            window.addEventListener('load', correr);
            [300, 1000, 2500].forEach(ms => setTimeout(correr, ms));
            correr();
        })();
