        /* PARCHE-OFERTAS: pestaña Ofertas sobre la tabla productos_descuento */
        (function () {
            const TABLA = 'productos_descuento', COLS = 'id,codigo,descripcion,precio,stock,nota,creado_en,imagen_url';
            const usd = n => '$' + Number(n).toFixed(2);
            let ofertas = [], editId = null, guardando = false, seq = 0, tSug;
            const inp = $('ofBuscar'), box = $('ofSugerencias');

            // Código interno si existe; si no, el de barras
            const codInt = a => (a.codigoBarras && a.codigoBarras !== 'S/C') ? a.codigoBarras : ((a.codigoInterno && a.codigoInterno !== 'S/C') ? a.codigoInterno : '');

            window.cargarOfertas = async function () {
                if (!hayDB()) { renderOfertas(); return; }
                const { data, error } = await supabaseClient.from(TABLA).select(COLS).order('creado_en', { ascending: false }).limit(1000);
                if (error) { console.error(error); toast('No se pudo leer Ofertas: ' + error.message, true); return; }
                ofertas = data || [];
                renderOfertas();
            };

            window.renderOfertas = function () {
                const v = ($('filtroOf').value || '').toLowerCase();
                $('countOfertas').textContent = ofertas.length;
                const fs = ofertas.filter(o => ((o.descripcion || '') + ' ' + (o.codigo || '')).toLowerCase().includes(v));
                $('tablaOfertas').innerHTML = fs.length ? fs.map((o, i) =>
                    '<tr ' + delay(i) + '><td>' + (i + 1) + '</td><td><code>' + esc(o.codigo || 'S/C') + '</code></td><td><strong>' + esc(o.descripcion) +
                    '</strong></td><td><span class="count">' + esc(String(num(o.stock))) + '</span></td><td><span class="saldo">' + usd(num(o.precio)) +
                    '</span></td><td>' + esc(o.nota || '—') + '</td><td><button class="btn btn-gray btn-sm" data-of-edit="' + esc(o.id) +
                    '" title="Editar">✏️</button> <button class="btn btn-out btn-sm" data-of-del="' + esc(o.id) + '" title="Eliminar">🗑️</button></td></tr>').join('')
                    : '<tr><td colspan="7" class="empty">Aún no hay productos en oferta.</td></tr>';
            };

            function elegir(a) {
                clearTimeout(tSug); seq++;
                inp.value = a.descripcion;
                $('ofCodigo').value = codInt(a);
                box.hidden = true;
                $('ofStock').focus(); $('ofStock').select();
            }

            inp.addEventListener('input', () => {
                const v = recortarCodigoDuplicado(inp).trim();
                clearTimeout(tSug);
                if (v.length < 2) { seq++; box.hidden = true; return; }
                const mine = ++seq;
                tSug = setTimeout(async () => {
                    const res = await buscarArticulosDB(v);
                    if (mine !== seq) return;
                    sugerir(box, res,
                        a => '<strong>' + esc(a.descripcion) + '</strong> <small data-layout="descuentos-secundario">(Cód: ' + esc(codInt(a) || 'S/C') + ')</small>',
                        elegir);
                }, 250);
            });

            // Enter (escáner): busca el código exacto y rellena; si no existe, deja escribir a mano
            inp.addEventListener('keydown', async e => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                const valor = extraerCodigo(inp.value); if (!valor) return;
                clearTimeout(tSug); seq++;
                let a = await buscarArticuloExacto(valor);
                if (!a) { const r = await buscarArticulosDB(valor, 1); a = r[0] || null; }
                if (a) elegir(a);
                else { toast('No está en Artículos: completa nombre y código a mano.'); $('ofCodigo').focus(); }
            });
            ['ofCodigo', 'ofStock', 'ofPrecio'].forEach((id, i, arr) => $(id).addEventListener('keydown', e => {
                if (e.key !== 'Enter' || i === arr.length - 1) return;
                e.preventDefault(); $(arr[i + 1]).focus();
            }));

            function limpiarForm() {
                editId = null;
                $('formOferta').reset();
                $('ofTitulo').textContent = '➕ Agregar producto en oferta';
                $('btnOferta').textContent = '💾 Guardar oferta';
                $('btnOfertaCancel').hidden = true;
                box.hidden = true;
            }
            window.cancelarEdicionOferta = limpiarForm;

            window.guardarOferta = async function (e) {
                e.preventDefault();
                if (guardando) return;
                const descripcion = inp.value.trim(), codigo = $('ofCodigo').value.trim();
                const precio = num($('ofPrecio').value), stock = num($('ofStock').value), nota = $('ofNota').value.trim();
                const vDesde = ($('ofDesde') && $('ofDesde').value) || today(), vHasta = ($('ofHasta') && $('ofHasta').value) || null;
                if (vHasta && vHasta < vDesde) return toast('La fecha final no puede ser anterior a la de inicio', true);
                if (!descripcion) return toast('Escribe o selecciona el producto', true);
                if (precio <= 0) return toast('El precio de oferta debe ser mayor a $0', true);
                if (!hayDB()) return toast('Sin conexión a Supabase: no se puede guardar', true);
                const dup = codigo && ofertas.find(o => o.codigo === codigo && String(o.id) !== String(editId));
                if (dup && !confirm('Ya existe en ofertas: ' + dup.descripcion + '.\n\n¿Agregarlo de todas formas?')) return;

                guardando = true; $('btnOferta').disabled = true;
                try {
                    const fila = { codigo, descripcion, precio, stock, nota, enviado: !$('ofAvisar').checked };
                    const archivo = $('ofImagen').files[0];
                    if (archivo) {
                        try { fila.imagen_url = await subirImagenOferta(archivo); }
                        catch (er) { console.error(er); toast('No se pudo subir la imagen: ' + er.message, true); return; }
                    }
                    const editando = editId !== null;
                    const previoOf = editando ? ofertas.find(x => String(x.id) === String(editId)) : null;
                    const q = editando
                        ? supabaseClient.from(TABLA).update(fila).eq('id', editId).select()
                        : supabaseClient.from(TABLA).insert([fila]).select();
                    const { data, error } = await q;
                    if (error) { console.error(error); toast('No se pudo guardar la oferta: ' + error.message, true); return; }
                    if (!data || !data.length) { toast('No se guardó ningún registro. Revisa las políticas de productos_descuento (ofertas.sql).', true); return; }
                    limpiarForm();
                    await cargarOfertas();
                    if (window.hgRegistrarPrecio && (await window.hgRegistrarPrecio(data[0], previoOf, precio, vDesde, vHasta)) === false) return;
                    toast(editando ? 'Oferta actualizada' : 'Oferta registrada');
                    inp.focus();
                } finally {
                    guardando = false; $('btnOferta').disabled = false;
                }
            };

            // Resta stock a las ofertas que coincidan (por nombre) con los ítems recién asignados
            window.descontarStockOfertas = async function (items) {
                if (!hayDB() || !ofertas.length) return;
                const grupos = new Map();
                items.forEach(it => {
                    const d = String(it.descripcionArticulo || '').toLowerCase().trim();
                    const o = (window.hgModoPrecios && window.hgModoPrecios())
                        ? (it.ofertaId ? ofertas.find(x => String(x.id) === String(it.ofertaId)) : null)
                        : ofertas.find(x => String(x.descripcion || '').toLowerCase().trim() === d);
                    if (!o) return;
                    const g = grupos.get(o.id) || { o, quitar: 0 };
                    g.quitar += parseInt(it.cantidad) || 1;
                    grupos.set(o.id, g);
                });
                for (const { o, quitar } of grupos.values()) {
                    const antes = num(o.stock);
                    const { data, error } = await supabaseClient.rpc('descontar_stock_oferta', { p_id: o.id, p_cant: quitar });
                    if (error) { console.error(error); toast('No se pudo restar el stock de "' + o.descripcion + '": ' + error.message, true); continue; }
                    o.stock = data;
                    if (num(data) <= 0) toast('⚠️ Oferta agotada: "' + o.descripcion + '" (stock en 0)', true);
                    else if (quitar > antes) toast('⚠️ "' + o.descripcion + '": se asignaron más unidades que el stock registrado', true);
                }
                renderOfertas();
            };

            $('tablaOfertas').addEventListener('click', async e => {
                const ed = e.target.closest('button[data-of-edit]'), de = e.target.closest('button[data-of-del]');
                if (ed) {
                    const o = ofertas.find(x => String(x.id) === String(ed.dataset.ofEdit)); if (!o) return;
                    editId = o.id;
                    inp.value = o.descripcion || ''; $('ofCodigo').value = o.codigo || '';
                    $('ofStock').value = num(o.stock); $('ofPrecio').value = num(o.precio).toFixed(2); $('ofNota').value = o.nota || '';
                    $('ofTitulo').textContent = '✏️ Editando oferta';
                    $('ofAvisar').checked = false;
                    $('btnOferta').textContent = '💾 Guardar cambios';
                    $('btnOfertaCancel').hidden = false;
                    $('formOferta').scrollIntoView({ behavior: 'smooth', block: 'center' });
                    $('ofPrecio').focus(); $('ofPrecio').select();
                } else if (de) {
                    const o = ofertas.find(x => String(x.id) === String(de.dataset.ofDel)); if (!o) return;
                    if (!confirm('¿Eliminar la oferta "' + o.descripcion + '"?')) return;
                    const { data, error } = await supabaseClient.from(TABLA).delete().eq('id', o.id).select();
                    if (error) { console.error(error); return toast('No se pudo eliminar: ' + error.message, true); }
                    if (!data || !data.length) return toast('No se eliminó ningún registro. Revisa las políticas de productos_descuento (ofertas.sql).', true);
                    if (editId !== null && String(editId) === String(o.id)) limpiarForm();
                    await cargarOfertas();
                    toast('Oferta eliminada');
                }
            });

            renderOfertas();
        })();
