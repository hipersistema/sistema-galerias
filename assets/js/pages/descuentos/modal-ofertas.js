        /* PARCHE-OFERTAS-MODAL-REDISENO */
        (function () {
            'use strict';
            if (window.__hgOfRediseno) return;
            window.__hgOfRediseno = true;

            const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
            const I = {
                tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
                search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
                hash: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
                pkg: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
                dollar: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
                cal: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
                hist: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
                trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
                save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>'
            };
            const $ = id => document.getElementById(id);

            function construir() {
                const dlg = document.querySelector('.hg-of-dialog');
                const form = $('formOferta'), titulo = $('ofTitulo'), btn = $('btnOferta'), cancel = $('btnOfertaCancel');
                const acts = document.querySelector('.hg-of-actions');
                const extra = acts && acts.querySelector('.hgx-extra');
                if (!dlg || !form || !titulo || !btn || !cancel || !acts || !extra) return false;
                if (dlg.classList.contains('hgx-dlg')) return true;
                dlg.classList.add('hgx-dlg');

                // Encabezado: icono tag naranja suave + titulo dinamico
                const slot = titulo.parentElement;
                const ic = document.createElement('span');
                ic.className = 'hgx-ico'; ic.innerHTML = svg(I.tag);
                slot.insertBefore(ic, titulo);
                const x = dlg.querySelector('.hg-of-x');
                if (x) { x.setAttribute('aria-label', 'Cerrar'); x.title = 'Cerrar'; }

                // Campos con icono (se mueve el mismo input a un contenedor: los IDs y listeners no cambian)
                const iconos = { ofBuscar: I.search, ofCodigo: I.hash, ofStock: I.pkg, ofPrecio: I.dollar, ofDesde: I.cal, ofHasta: I.cal };
                Object.keys(iconos).forEach(id => {
                    const inp = $(id);
                    if (!inp || inp.parentElement.classList.contains('hgx-in')) return;
                    const w = document.createElement('div');
                    w.className = 'hgx-in';
                    inp.parentNode.insertBefore(w, inp);
                    w.insertAdjacentHTML('beforeend', svg(iconos[id]));
                    w.appendChild(inp);
                });
                const campo = id => { const e = $(id); return e ? e.closest('.f') : null; };
                const fBuscar = campo('ofBuscar'), fImg = campo('ofImagen'), fNota = campo('ofNota');
                if (fBuscar) fBuscar.classList.add('hgx-full');
                if (fImg) fImg.classList.add('hgx-full');
                if (fNota) fNota.classList.remove('wide');

                // Fecha de inicio obligatoria
                if ($('ofDesde')) $('ofDesde').required = true;

                // Nota: textarea compacto con el mismo id
                const nota = $('ofNota');
                if (nota && nota.tagName === 'INPUT') {
                    const ta = document.createElement('textarea');
                    ta.id = 'ofNota'; ta.rows = 3; ta.value = nota.value;
                    ta.placeholder = 'Agregar una nota...'; ta.setAttribute('autocomplete', 'off');
                    if (nota.className) ta.className = nota.className;
                    nota.replaceWith(ta);
                }

                // Imagen: aviso de conservacion al editar
                if (fImg && !fImg.querySelector('.hgx-hint')) {
                    const h = document.createElement('small');
                    h.className = 'hgx-hint';
                    h.textContent = 'Si no eliges otra imagen, se conserva la anterior.';
                    fImg.appendChild(h);
                }

                // Acciones inferiores
                const bh = extra.querySelector('.hgx-hist'), bd = extra.querySelector('.hgx-del');
                if (bh) {
                    bh.innerHTML = svg(I.hist);
                    bh.title = 'Historial de Precios';
                    bh.setAttribute('aria-label', 'Historial de Precios');
                    bh.setAttribute('data-tip', 'Historial de Precios');
                }
                if (bd) bd.innerHTML = svg(I.trash) + '<span>Eliminar oferta</span>';

                // Textos dinamicos (el codigo original los reescribe; aqui se normalizan)
                const refrescar = () => {
                    const ed = !cancel.hidden;
                    const t = ed ? 'Editar oferta' : 'Nueva oferta';
                    if (titulo.textContent !== t) titulo.textContent = t;
                    const lab = ed ? 'Guardar cambios' : 'Guardar oferta';
                    if (btn.dataset.hgxLab !== lab || !btn.querySelector('svg') || btn.textContent.trim() !== lab) {
                        btn.dataset.hgxLab = lab;
                        btn.innerHTML = svg(I.save) + '<span>' + lab + '</span>';
                    }
                    dlg.classList.toggle('hgx-edit', ed);
                };
                new MutationObserver(refrescar).observe(cancel, { attributes: true, attributeFilter: ['hidden'] });
                new MutationObserver(refrescar).observe(titulo, { childList: true, characterData: true, subtree: true });
                new MutationObserver(refrescar).observe(btn, { childList: true, characterData: true, subtree: true });
                refrescar();
                return true;
            }

            // Los modales de Ofertas los construyen otros scripts: se reintenta hasta que existan
            let n = 0;
            const iv = setInterval(() => {
                n++;
                let ok = false;
                try { ok = construir(); } catch (e) { console.warn('hg-of-rediseno:', e); }
                if (ok || n > 80) clearInterval(iv);
            }, 300);
        })();
