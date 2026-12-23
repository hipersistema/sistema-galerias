        /* PARCHE-EMPLEADOS */
        (function () {
            'use strict';
            const g = id => document.getElementById(id);
            const usd = n => '$' + Number(n).toFixed(2);

            function empleadosFiltrados() {
                const fe = (g('filtroEmp').value || '').toLowerCase();
                const cargo = g('filtroCargoEmp').value;
                return window.empleados.filter(e => (e.cedula + ' ' + e.nombre).toLowerCase().includes(fe) && (!cargo || normCargo(e.cargo) === cargo));
            }

            async function prepararListado(id) {
                if (id === 'btnExcelHistorial') {
                    const nom = g('selHistNomina').value;
                    const filas = await window.filasHistorialExcel(nom);
                    return {
                        filas, hoja: 'Historial', titulo: 'Historial de descuentos', archivo: `historial_descuentos_${nom || 'todas'}`,
                        resumen: `${nom ? 'Nómina del ' + fmtFecha(nom) : 'Todas las nóminas'}     Descuentos: ${filas.length}`,
                        columnas: ['N.º', 'Cédula', 'Empleado', 'Fecha y hora', 'Monto', 'Nómina'],
                        anchos: [9, 18, 46, 30, 20, 20], izquierda: [3], importe: 5, total: 'Total descontado',
                        vacio: 'No hay descuentos para exportar.', exito: 'Descuentos exportados'
                    };
                }
                if (id === 'btnExcelAbonados') {
                    const filas = obtenerCuentasConsolidadas(listaEstadoCuentas())
                        .sort((a, b) => String(a.nombreEmpleado).localeCompare(String(b.nombreEmpleado), 'es'))
                        .map(c => [String(c.cedula), String(c.nombreEmpleado), Number(c.totalAbonado.toFixed(2))]);
                    return {
                        filas, hoja: 'Abonados', titulo: 'Abonos por trabajador', archivo: 'abonados',
                        columnas: ['Cédula', 'Nombre del trabajador', 'Abonado'],
                        anchos: [25, 44, 21], izquierda: [2], importe: 3, total: 'Total abonado',
                        vacio: 'No hay cuentas para exportar en el período seleccionado.', exito: 'Cuentas exportadas'
                    };
                }
                const filas = empleadosFiltrados().map((emp, i) => {
                    const ingreso = fechaISO(emp.fechaIngreso);
                    const { tope } = topeEmpleado(emp);
                    return [i + 1, String(emp.cedula ?? ''), String(emp.nombre ?? ''), normCargo(emp.cargo),
                        ingreso ? new Date(ingreso + 'T00:00:00Z') : null, Number.isFinite(tope) ? tope : 'Ilimitado'];
                });
                return {
                    filas, hoja: 'Empleados', titulo: 'Listado de empleados', archivo: 'Listado_Empleados',
                    columnas: ['N.º', 'Cédula', 'Nombre completo', 'Cargo', 'Fecha de ingreso', 'Tope de descuento'],
                    anchos: [9, 18, 38, 22, 23, 25], izquierda: [3, 4], importe: 6,
                    vacio: 'No hay empleados para exportar.', exito: 'Empleados exportados'
                };
            }

            async function crearExcelListado(reporte, fecha) {
                const { filas, anchos, izquierda, importe } = reporte;
                const abonados = reporte.hoja === 'Abonados';
                const libro = new ExcelJS.Workbook();
                const hoja = libro.addWorksheet(reporte.hoja, {
                    views: [{ state: 'frozen', ySplit: 4, showGridLines: false }],
                    pageSetup: { orientation: abonados ? 'portrait' : 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4', horizontalCentered: true }
                });
                for (const col of izquierda) {
                    const max = col === 4 ? 35 : 58;
                    anchos[col - 1] = filas.reduce((w, fila) => Math.min(max, Math.max(w, fila[col - 1].length + 5)), anchos[col - 1]);
                }
                hoja.columns = anchos.map(width => ({ width }));
                const verde = 'FF105C38';
                const inicio = abonados ? 'B' : 'C';
                const fin = abonados ? 'C' : 'F';
                hoja.mergeCells(`${inicio}1:${fin}1`);
                hoja.mergeCells(`${inicio}2:${fin}2`);
                hoja.getRow(1).height = 32;
                hoja.getRow(2).height = 21;
                hoja.getRow(3).height = 9;
                const titulo = hoja.getCell(inicio + '1');
                titulo.value = reporte.titulo;
                titulo.font = { name: 'Calibri', size: 20, bold: true, color: { argb: verde } };
                const resumen = hoja.getCell(inicio + '2');
                resumen.value = `Fecha: ${fecha.split('-').reverse().join('/')}     ` + (reporte.resumen || `Total de empleados: ${filas.length}`);
                resumen.font = { name: 'Calibri', size: 11, color: { argb: 'FF374743' } };

                const respuesta = await fetch('assets/images/logos/logo-habladores.png');
                if (!respuesta.ok) throw new Error('Logo no disponible');
                const png = await respuesta.blob();
                const imagen = await createImageBitmap(png);
                const escala = Math.min(158 / imagen.width, 62 / imagen.height);
                const logo = libro.addImage({ buffer: await png.arrayBuffer(), extension: 'png' });
                hoja.addImage(logo, { tl: { col: 0.15, row: 0.15 }, ext: { width: imagen.width * escala, height: imagen.height * escala } });
                imagen.close();

                const linea = { style: 'thin', color: { argb: 'FFB6C9C0' } };
                const encabezado = hoja.getRow(4);
                encabezado.values = reporte.columnas;
                encabezado.height = 26;
                const moneda = '"$"#,##0.00';
                let centavos = 0;
                filas.forEach(valores => {
                    const fila = hoja.addRow(valores);
                    fila.height = 22;
                    fila.getCell(abonados ? 1 : 2).numFmt = '@';
                    if (reporte.hoja === 'Empleados') fila.getCell(5).numFmt = 'dd/mm/yyyy';
                    fila.getCell(importe).numFmt = moneda;
                    if (reporte.total) centavos += Math.round(valores[importe - 1] * 100);
                });
                const ultima = hoja.rowCount;
                hoja.autoFilter = `A4:${fin}${ultima}`;
                if (reporte.total) {
                    const letra = hoja.getColumn(importe).letter;
                    const total = hoja.addRow(anchos.map(() => ''));
                    total.height = 26;
                    total.getCell(izquierda[0]).value = reporte.total;
                    total.getCell(importe).value = { formula: `SUBTOTAL(109,${letra}5:${letra}${ultima})`, result: centavos / 100 };
                    total.getCell(importe).numFmt = moneda;
                }
                hoja.eachRow(fila => {
                    if (fila.number < 4) return;
                    const cabecera = fila.number === 4;
                    const total = fila.number > ultima;
                    fila.eachCell({ includeEmpty: true }, (celda, col) => {
                        celda.font = { name: 'Calibri', size: 11, bold: cabecera || total, color: { argb: cabecera ? 'FFFFFFFF' : total ? verde : 'FF20332B' } };
                        celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: cabecera ? verde : 'FFFFFFFF' } };
                        celda.border = { top: linea, bottom: linea, left: linea, right: linea };
                        const horizontal = izquierda.includes(col) ? 'left' : col === importe && !cabecera ? 'right' : 'center';
                        celda.alignment = { vertical: 'middle', horizontal, indent: horizontal === 'center' ? 0 : 1, shrinkToFit: true };
                    });
                });
                return libro.xlsx.writeBuffer();
            }

            async function exportarListado() {
                if (!window.ExcelJS) return toast('No se cargó Excel. Revisa tu conexión y recarga la página.', true);
                const etiqueta = this.querySelector('span');
                const texto = etiqueta.textContent;
                this.disabled = true;
                this.setAttribute('aria-busy', 'true');
                etiqueta.textContent = 'Preparando…';
                try {
                    const fecha = today();
                    const reporte = await prepararListado(this.id);
                    if (!reporte.filas.length) return toast(reporte.vacio, true);
                    const datos = await crearExcelListado(reporte, fecha);
                    const enlace = document.createElement('a');
                    enlace.href = URL.createObjectURL(new Blob([datos], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
                    enlace.download = `${reporte.archivo}_${fecha}.xlsx`;
                    enlace.click();
                    setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
                    toast(`${reporte.exito}: ${reporte.filas.length}`);
                } catch (error) {
                    console.error('Exportación a Excel:', error);
                    toast('No se pudo generar el Excel. Revisa tu conexión e inténtalo de nuevo.', true);
                } finally {
                    etiqueta.textContent = texto;
                    this.removeAttribute('aria-busy');
                    this.disabled = false;
                }
            }
            g('btnExcelEmp').addEventListener('click', exportarListado);
            g('btnExcelAbonados').addEventListener('click', exportarListado);
            g('btnExcelHistorial').addEventListener('click', exportarListado);

            window.renderBases = function () {
                const sel = g('filtroCargoEmp');
                const cargos = [...new Set(window.empleados.map(e => normCargo(e.cargo)))].sort((a, b) => a.localeCompare(b, 'es'));
                const firma = cargos.join('|');
                if (sel.dataset.firma !== firma) {            // solo se reconstruye si cambian los cargos existentes
                    const previo = sel.value;
                    sel.innerHTML = '<option value="">Todos los cargos</option>' + cargos.map(c => '<option value="' + esc(c) + '">' + esc(c) + '</option>').join('');
                    sel.value = cargos.includes(previo) ? previo : '';
                    sel.dataset.firma = firma;
                }
                const cargo = sel.value;

                const n = window.empleados.length;
                g('countEmpleados').textContent = n;
                g('empCount').textContent = fmtN(n) + (n === 1 ? ' trabajador' : ' trabajadores');
                g('btnLimpiarEmp').hidden = !(g('filtroEmp').value || cargo);

                const le = empleadosFiltrados();
                pagEmp = Math.min(Math.max(pagEmp, 1), Math.ceil(le.length / POR_PAG) || 1);
                const ve = le.slice((pagEmp - 1) * POR_PAG, pagEmp * POR_PAG);

                g('tablaEmpleados').innerHTML = ve.length ? ve.map((e, i) => {
                    const c = esc(e.cedula);
                    return '<tr ' + delay(i) + '><td>' + ((pagEmp - 1) * POR_PAG + i + 1) + '</td><td><strong>' + c + '</strong></td><td>' + esc(e.nombre) +
                        '</td><td>' + esc(normCargo(e.cargo)) + '</td><td>' + esc(fmtFecha(e.fechaIngreso)) + '</td><td>' + topeTexto(e) + '</td>' +
                        '<td><div class="acc">' +
                        '<button type="button" class="ea" data-ver-emp="' + c + '" title="Ver ficha del empleado"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>Ver</button>' +
                        '<button type="button" class="ea" data-edit-emp="' + c + '" title="Editar empleado"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg>Editar</button>' +
                        '<button type="button" class="ea ea-del" data-del-emp="' + c + '" title="Eliminar empleado"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>Eliminar</button>' +
                        '</div></td></tr>';
                }).join('') : '<tr><td colspan="7" class="empty">' + (n ? 'No hay empleados que coincidan con la búsqueda.' : 'Aún no hay empleados registrados.') + '</td></tr>';
                pager('pagerEmp', le.length, pagEmp, 'irPagEmp');
            };

            window.limpiarFiltroEmp = function () {
                g('filtroEmp').value = ''; g('filtroCargoEmp').value = '';
                pagEmp = 1; renderBases(); g('filtroEmp').focus();
            };

            // --- Agregar empleado (modal con el formulario existente) ---
            window.abrirAddEmpleado = function () {
                openM('modalAddEmpleado');
                setTimeout(() => g('manualCedula').focus(), 80);
            };
            window.cerrarAddEmpleado = function (descartar) {
                closeM('modalAddEmpleado');
                if (descartar) setTimeout(() => { g('formAddEmpleado').reset(); g('manualFechaIngreso').value = today(); }, 230);
            };
            // Si el registro fue exitoso (el formulario se vacía), el modal se cierra
            const addPrev = window.agregarEmpleadoManual;
            window.agregarEmpleadoManual = async function () {
                const ced = g('manualCedula').value.trim();
                const r = await addPrev.apply(this, arguments);
                if (ced && !g('manualCedula').value) closeM('modalAddEmpleado');
                return r;
            };

            // --- Ficha de consulta (solo lectura) ---
            window.abrirVerEmpleado = function (ced) {
                const e = window.empleados.find(x => String(x.cedula) === String(ced));
                if (!e) return;
                const cu = window.descuentos.filter(d => String(d.cedula || '').trim() === String(e.cedula).trim());
                const deuda = cu.reduce((a, d) => a + num(d.totalADeber), 0);
                const abon = cu.reduce((a, d) => a + num(d.abonado), 0);
                const saldo = cu.reduce((a, d) => a + num(d.saldoPendiente ?? d.totalADeber), 0);
                g('verEmpNombre').textContent = e.nombre;
                g('verEmpCedula').textContent = e.cedula;
                g('verEmpCargo').textContent = normCargo(e.cargo);
                g('verEmpIngreso').textContent = fmtFecha(e.fechaIngreso);
                g('verEmpTope').innerHTML = topeTexto(e);
                g('verEmpDeuda').textContent = usd(deuda);
                g('verEmpAbonado').textContent = usd(abon);
                g('verEmpSaldo').textContent = usd(saldo);
                g('verEmpNota').textContent = cu.length ? cu.length + ' producto(s) asignado(s) en su cuenta.' : 'Sin productos asignados.';
                openM('modalVerEmpleado');
            };
            g('tablaEmpleados').addEventListener('click', e => {
                const b = e.target.closest('button[data-ver-emp]');
                if (b) abrirVerEmpleado(b.dataset.verEmp);
            });

            document.addEventListener('keydown', e => {
                if (e.key !== 'Escape') return;
                if (!g('modalClave').classList.contains('open')) closeM('modalAddEmpleado');
                closeM('modalVerEmpleado');
            });

            renderBases();
        })();
