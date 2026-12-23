        /* PARCHE-OFERTAS-MULTIPRECIO
           Al crear una oferta nueva cuyo codigo ya existe, no duplica la fila:
           agrega un nuevo periodo de precio a la oferta existente y SUMA el stock. */
        (function () {
            'use strict';
            if (window.__hgMultiPrecio) return;
            window.__hgMultiPrecio = true;

            const original = window.guardarOferta;
            if (typeof original !== 'function') { console.warn('multiprecio: guardarOferta no existe'); return; }

            const usd = n => '$' + Number(n || 0).toFixed(2);
            let ocupado = false;

            window.guardarOferta = async function (e) {
                const cancel = $('btnOfertaCancel');
                const editando = !!cancel && !cancel.hidden;          // editando = flujo de siempre
                const codigo = ($('ofCodigo').value || '').trim();
                if (editando || !codigo || !hayDB()) return original.apply(this, arguments);

                if (e && e.preventDefault) e.preventDefault();
                if (ocupado) return;
                ocupado = true;
                try {
                    // 1) Ya existe una oferta con este codigo?
                    const r1 = await supabaseClient.from('productos_descuento')
                        .select('id,codigo,descripcion,stock,nota')
                        .eq('codigo', codigo).order('id', { ascending: true }).limit(1);
                    if (r1.error) { console.error(r1.error); toast('No se pudo consultar Ofertas: ' + r1.error.message, true); return; }
                    if (!r1.data || !r1.data.length) { return await original.call(this, e); }   // producto nuevo: flujo normal

                    const o = r1.data[0];
                    const precio = num($('ofPrecio').value);
                    const stockNuevo = num($('ofStock').value);
                    const desde = ($('ofDesde') && $('ofDesde').value) || today();
                    const hasta = ($('ofHasta') && $('ofHasta').value) || null;
                    if (precio <= 0) return toast('El precio de oferta debe ser mayor a $0', true);
                    if (hasta && hasta < desde) return toast('La fecha final no puede ser anterior a la de inicio', true);

                    // 2) Periodos de precio ya registrados
                    const r2 = await supabaseClient.from('ofertas_precios')
                        .select('precio,vigente_desde,vigente_hasta')
                        .eq('oferta_id', o.id).order('vigente_desde', { ascending: true });
                    if (r2.error) { console.error(r2.error); toast('No se pudo leer el historial de precios: ' + r2.error.message, true); return; }
                    const ps = r2.data || [];

                    const posterior = ps.find(p => p.vigente_desde > desde);
                    if (posterior) {
                        toast('Ya hay un precio programado desde el ' + fmtFecha(posterior.vigente_desde) + '. Usa una fecha de inicio posterior a esa.', true);
                        return;
                    }
                    const mismo = ps.find(p => p.vigente_desde === desde);
                    const periodos = ps.slice(-3).map(p =>
                        '  \u2022 ' + usd(p.precio) + '  (' + fmtFecha(p.vigente_desde) + ' \u2192 ' + (p.vigente_hasta ? fmtFecha(p.vigente_hasta) : 'sin fecha final') + ')').join('\n');

                    const msg = 'Este producto ya tiene una oferta:\n' + o.descripcion + '\n\nPrecios recientes:\n' + periodos + '\n\n' +
                        (mismo
                            ? 'Ya existe un precio que inicia el ' + fmtFecha(desde) + ': se CORREGIR\u00c1 a ' + usd(precio) + '.'
                            : 'Se agregar\u00e1 un nuevo precio de ' + usd(precio) + ' desde el ' + fmtFecha(desde) + (hasta ? ' hasta el ' + fmtFecha(hasta) : ' sin fecha final') +
                            ' (el precio anterior se cierra el d\u00eda previo).') +
                        '\n\nStock: ' + num(o.stock) + ' + ' + stockNuevo + ' = ' + (num(o.stock) + stockNuevo) +
                        '\n\n\u00bfContinuar? (No se crear\u00e1 una oferta duplicada.)';
                    if (!confirm(msg)) return;

                    // 3) Se registra el periodo de precio en la oferta existente
                    const rp = await supabaseClient.rpc('registrar_precio_oferta',
                        { p_oferta_id: String(o.id), p_precio: precio, p_desde: desde, p_hasta: hasta });
                    if (rp.error) { console.error(rp.error); toast('No se pudo registrar el precio: ' + rp.error.message, true); return; }

                    // 4) Stock (se suma), nota e imagen solo si se completaron
                    const cambios = { stock: num(o.stock) + stockNuevo, enviado: !$('ofAvisar').checked };
                    const nota = ($('ofNota').value || '').trim();
                    if (nota) cambios.nota = nota;
                    const archivo = $('ofImagen').files[0];
                    if (archivo) {
                        try { cambios.imagen_url = await subirImagenOferta(archivo); }
                        catch (er) { console.error(er); toast('El precio se guard\u00f3, pero no se pudo subir la imagen: ' + er.message, true); }
                    }
                    const ru = await supabaseClient.from('productos_descuento').update(cambios).eq('id', o.id).select();
                    if (ru.error) { console.error(ru.error); toast('El precio se guard\u00f3, pero no se pudo actualizar el stock: ' + ru.error.message, true); }

                    // 5) Limpia, recarga y cierra el modal
                    if (window.cancelarEdicionOferta) window.cancelarEdicionOferta();
                    if (window.cargarOfertas) await window.cargarOfertas();
                    const x = document.querySelector('.hg-of-x'); if (x) x.click();
                    toast(mismo ? 'Precio corregido en la oferta existente' : 'Nuevo precio agregado a la oferta existente');
                } finally {
                    ocupado = false;
                }
            };
        })();
