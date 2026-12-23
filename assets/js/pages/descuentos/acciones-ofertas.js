        /* PARCHE-OFERTAS-MODAL-ACCIONES */
        (function () {
            'use strict';
            if (window.__hgOfAcciones) return;
            window.__hgOfAcciones = true;

            // Recuerda que oferta se esta editando (el boton Editar de la fila la identifica)
            const tOf = document.getElementById('tablaOfertas');
            if (tOf) tOf.addEventListener('click', e => {
                const b = e.target.closest('button[data-of-edit]');
                if (b) window.__hgOfEditId = b.dataset.ofEdit;
            }, true);

            const selDel = id => '#tablaOfertas button[data-of-del="' + String(id) + '"]';

            function montar() {
                const acts = document.querySelector('.hg-of-actions');
                const cancelEdit = document.getElementById('btnOfertaCancel');
                if (!acts || !cancelEdit) return false;
                if (acts.querySelector('.hgx-extra')) return true;

                const box = document.createElement('div');
                box.className = 'hgx-extra';
                box.hidden = true;
                box.innerHTML =
                    '<button type="button" class="hgx-hist">Historial de precios</button>' +
                    '<button type="button" class="hgx-del">Eliminar oferta</button>';
                acts.insertBefore(box, acts.firstChild);

                // Solo visibles cuando se EDITA (el boton Cancelar original se des-oculta al editar)
                const sync = () => {
                    box.hidden = cancelEdit.hidden;
                    if (cancelEdit.hidden) window.__hgOfEditId = null;
                };
                new MutationObserver(sync).observe(cancelEdit, { attributes: true, attributeFilter: ['hidden'] });
                sync();

                box.querySelector('.hgx-hist').addEventListener('click', () => {
                    const id = window.__hgOfEditId;
                    if (!id) return toast('No se pudo identificar la oferta que se está editando', true);
                    if (window.verHistorialPrecios) window.verHistorialPrecios(id);
                    else toast('El historial de precios no está disponible', true);
                });

                box.querySelector('.hgx-del').addEventListener('click', () => {
                    const id = window.__hgOfEditId;
                    if (!id) return toast('No se pudo identificar la oferta que se está editando', true);
                    const b = document.querySelector(selDel(id));
                    if (!b) return toast('No se encontró la oferta en la tabla', true);
                    b.click(); // mismo manejador de siempre: confirmacion + borrado + recarga
                    let n = 0;
                    const t = setInterval(() => {
                        n++;
                        const sigue = document.querySelector(selDel(id));
                        if (!sigue || n > 40) {
                            clearInterval(t);
                            if (!sigue) { const x = document.querySelector('.hg-of-x'); if (x) x.click(); }
                        }
                    }, 300);
                });
                return true;
            }

            // El modal lo construye otro script mas adelante: se reintenta hasta que exista
            let intentos = 0;
            const iv = setInterval(() => {
                intentos++;
                if (montar() || intentos > 80) clearInterval(iv);
            }, 300);
        })();
