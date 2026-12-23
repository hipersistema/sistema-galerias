        /* PARCHE-OFERTAS-MODAL-AJUSTE-FINAL */
        (function () {
            'use strict';
            if (window.__hgOfAjusteFinal) return;
            window.__hgOfAjusteFinal = true;

            const IMG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>';
            const $ = id => document.getElementById(id);
            const TXT0 = 'Agregar imagen';

            function mover() {
                const inp = $('ofImagen');
                const dlg = document.querySelector('.hg-of-dialog.hgx-dlg');
                const acts = dlg && dlg.querySelector('.hg-of-actions');
                const extra = acts && acts.querySelector('.hgx-extra');
                if (!inp || !acts || !extra) return false;
                if (inp.closest('.hgx-imgbtn')) return true;

                const campo = inp.closest('.f');
                const lab = document.createElement('label');
                lab.className = 'hgx-imgbtn';
                lab.title = 'Imagen (opcional). Al editar, si no eliges otra se conserva la anterior.';
                lab.innerHTML = IMG + '<span class="hgx-imgtxt">' + TXT0 + '</span>';
                lab.appendChild(inp);                       // el MISMO input, con su id y su logica
                extra.insertAdjacentElement('afterend', lab);
                if (campo) campo.style.display = 'none';    // la fila "Imagen (opcional)" ya no ocupa espacio

                const txt = lab.querySelector('.hgx-imgtxt');
                const refrescar = () => {
                    const f = inp.files && inp.files[0];
                    txt.textContent = f ? f.name : TXT0;
                    lab.classList.toggle('has', !!f);
                    lab.title = f ? f.name : 'Imagen (opcional). Al editar, si no eliges otra se conserva la anterior.';
                };
                inp.addEventListener('change', refrescar);
                const fo = $('formOferta');
                if (fo) fo.addEventListener('reset', () => setTimeout(refrescar, 0));
                refrescar();
                return true;
            }

            let n = 0;
            const iv = setInterval(() => {
                n++;
                let ok = false;
                try { ok = mover(); } catch (e) { console.warn('hg-of-ajuste-final:', e); }
                if (ok || n > 80) clearInterval(iv);
            }, 300);
        })();
