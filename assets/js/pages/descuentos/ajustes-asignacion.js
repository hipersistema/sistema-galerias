        /* PARCHE-AJUSTES-ASIGNACION */
        (function () {
            'use strict';
            if (window.__hgAjustes) return;
            window.__hgAjustes = true;
            const g = id => document.getElementById(id);
            const norm = t => (t || '').replace(/\s+/g, ' ').trim();
            const RE_CREAR = /crear usuario|创建用户/i;

            // --- Logotipo transparente: si la imagen trae fondo blanco opaco, se quita el fondo conectado a los bordes ---
            function quitarFondo(img) {
                try {
                    const w = img.naturalWidth, h = img.naturalHeight;
                    if (!w || !h) { img.classList.add('ok'); return; }
                    const c = document.createElement('canvas'); c.width = w; c.height = h;
                    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
                    const d = x.getImageData(0, 0, w, h), p = d.data;
                    if (p[3] < 250) { img.classList.add('ok'); return; }           // ya es transparente
                    const blanco = k => p[k * 4] > 232 && p[k * 4 + 1] > 232 && p[k * 4 + 2] > 232 && p[k * 4 + 3] > 0;
                    const vis = new Uint8Array(w * h), pila = [];
                    const push = (px, py) => { const k = py * w + px; if (!vis[k] && blanco(k)) { vis[k] = 1; pila.push(k); } };
                    for (let i = 0; i < w; i++) { push(i, 0); push(i, h - 1); }
                    for (let j = 0; j < h; j++) { push(0, j); push(w - 1, j); }
                    while (pila.length) {
                        const k = pila.pop(), px = k % w, py = (k - px) / w;
                        p[k * 4 + 3] = 0;
                        if (px > 0) push(px - 1, py); if (px < w - 1) push(px + 1, py);
                        if (py > 0) push(px, py - 1); if (py < h - 1) push(px, py + 1);
                    }
                    // Suaviza el borde: píxeles claros pegados al fondo quitado pasan a semitransparentes
                    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
                        const k = py * w + px; if (vis[k]) continue;
                        const vec = (px > 0 && vis[k - 1]) || (px < w - 1 && vis[k + 1]) || (py > 0 && vis[k - w]) || (py < h - 1 && vis[k + w]);
                        if (!vec) continue;
                        const m = Math.min(p[k * 4], p[k * 4 + 1], p[k * 4 + 2]);
                        if (m > 150) p[k * 4 + 3] = Math.round(255 * Math.max(0, (235 - m) / 85));
                    }
                    x.putImageData(d, 0, 0);
                    img.dataset.hgProc = '1';
                    img.src = c.toDataURL('image/png');
                } catch (e) { img.classList.add('ok'); }                          // p. ej. file:// -> se muestra tal cual
            }
            const logo = document.querySelector('.side-logo img');
            if (logo) {
                const alCargar = () => { if (logo.dataset.hgProc) logo.classList.add('ok'); else quitarFondo(logo); };
                logo.addEventListener('load', alCargar);
                if (logo.complete && logo.naturalWidth) alCargar();
                setTimeout(() => logo.classList.add('ok'), 1500);
            }

            function moverPresencia() {
                const dest = document.querySelector('.hright');
                const w = document.querySelector('.sidebar .hg-wrap');
                if (!dest || !w) return;
                w.setAttribute('data-hg-ok', '1');
                w.classList.add('hg-presencia');
                dest.insertBefore(w, g('btnTheme') || null);
            }

            // --- "Crear usuario": fuera de la barra lateral, dentro del menú de usuario ---
            function limpiarCrearUsuario() {
                const dd = g('userDropdown'), sb = g('sidebar');
                if (!dd || !sb) return;
                const cand = [...sb.querySelectorAll('*')].find(el =>
                    !el.closest('#userDropdown') && !el.closest('[data-hg-oculto]') &&
                    !el.querySelector('.utrigger,.tab,.side-link,#userDropdown') &&
                    norm(el.textContent).length <= 30 && RE_CREAR.test(norm(el.textContent)));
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
                    try { moverPresencia(); limpiarCrearUsuario(); } catch (e) { console.warn('hg-ajustes:', e); }
                });
            }
            // sesion-usuario.js / usuarios-admin.js inyectan sus botones a veces tarde o al cambiar de sesión
            new MutationObserver(correr).observe(document.body, { childList: true, subtree: true });
            window.addEventListener('load', correr);
            [300, 1000, 2500].forEach(ms => setTimeout(correr, ms));
            correr();
        })();
