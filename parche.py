#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
parche.py - Modulo "Recepcion de Producto" (GALERIA HIPERMARKET 1 C.A)

Agrega:
  * Estado "Revisado" para lotes por vencer o vencidos (salen de esos contadores).
  * Destino: RETORNO A PROVEEDOR / TIENDA GALERIA.
  * Pestanas Pendientes | Revisados arriba de la tabla.
  * Boton "Revisado" / "Quitar revision" en el modal de la fila.
  * Boton "Marcar todos como revisados" (sobre lo filtrado en Por vencer / Vencidos).
  * Columnas nuevas en el Excel (Destino, Fecha Revision, Revisado por).
  * revisados.sql con las columnas que hay que crear en Supabase.

Uso:
    python parche.py                  (busca el HTML del modulo en la carpeta actual)
    python parche.py recepcion.html   (o le indicas el archivo)

Antes de modificar nada crea una copia: <archivo>.bak-antes-revisados
Si algun punto de anclaje no se encuentra, NO escribe nada.

CORRECCION: el reemplazo de "const st = calcularEstado(...)" ahora se hace
ANTES de insertar estadoEfectivo(), porque esa funcion nueva contiene la misma
linea y hacia que el conteo diera 4 en vez de 3.
"""
import glob
import os
import shutil
import sys

MARCA = 'HG-REVISADOS'

# --------------------------------------------------------------------------
# SQL
# --------------------------------------------------------------------------
SQL = """-- Ejecutar UNA VEZ en Supabase (SQL Editor) ANTES de usar el modulo parchado.
alter table recepcion_fechas
  add column if not exists revisado boolean not null default false,
  add column if not exists destino text,
  add column if not exists fecha_revision date,
  add column if not exists revisado_por text;
"""

# --------------------------------------------------------------------------
# CSS
# --------------------------------------------------------------------------
CSS = r"""
<style id="hg-revisados-css">
/* HG-REVISADOS */
.vista-tabs{display:flex;gap:6px;width:max-content;max-width:100%;margin:0 0 14px;padding:5px;background:var(--surface);border:1px solid var(--border);border-radius:999px;box-shadow:var(--shadow-sm)}
.vista-tab{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:8px 22px;border:0;border-radius:999px;background:transparent;color:var(--muted);font-size:.86rem;font-weight:700;cursor:pointer;transition:background-color .2s ease,color .2s ease,transform .12s ease}
.vista-tab:hover:not(.active){background:var(--mint);color:var(--text)}
.vista-tab:active{transform:scale(.97)}
.vista-tab.active{background:var(--leaf);color:#fff}
.tab-count{padding:1px 9px;border-radius:10px;background:var(--neutral-soft);color:var(--muted);font-size:.74rem}
.vista-tab.active .tab-count{background:rgba(255,255,255,.25);color:#fff}
.fv-dest{display:block;margin-top:5px;font-size:.72rem;font-weight:700;color:var(--ok)}
.filter-search-bar #btnRevisarLote{order:4;min-height:46px;padding:8px 20px;font-size:.84rem}
</style>
"""

# --------------------------------------------------------------------------
# HTML
# --------------------------------------------------------------------------
HTML_TABS = """<div class="vista-tabs" role="tablist" aria-label="Vista de la tabla">
                <button type="button" class="vista-tab active" id="tabPendientes" role="tab" aria-selected="true"
                    onclick="cambiarVista('pendientes')">Pendientes</button>
                <button type="button" class="vista-tab" id="tabRevisados" role="tab" aria-selected="false"
                    onclick="cambiarVista('revisados')">✅ Revisados <span class="tab-count" id="contadorRevisados">0</span></button>
            </div>

            """

HTML_BATCH = """<button class="btn btn-save" id="btnRevisarLote" style="display:none" onclick="revisarLote()"
                        title="Marca como revisado todo lo que se ve con el filtro actual">✔ Marcar todos como revisados</button>
                    """

HTML_MODAL_BTN = """<button class="btn-modal-edit" id="btnModalRevisar" style="display:none">✔ Revisado</button>
                    """

# --------------------------------------------------------------------------
# JS (funciones nuevas)
# --------------------------------------------------------------------------
JS_NUEVO = r"""/* HG-REVISADOS: lotes revisados en piso (por vencer / vencidos) con su destino */
        let vistaActual = 'pendientes';
        const DESTINOS = ['RETORNO A PROVEEDOR', 'TIENDA GALERIA'];

        // Un lote por vencer o vencido que ya fue revisado deja de contar como tal
        function estadoEfectivo(item) {
            const st = calcularEstado(item.fechaVencimiento).status;
            return (item.revisado && (st === 'por_vencer' || st === 'vencido')) ? 'revisado' : st;
        }

        function fechaLocalISO() {
            const d = new Date();
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        }

        function pintarTabs() {
            [['tabPendientes', 'pendientes'], ['tabRevisados', 'revisados']].forEach(([id, v]) => {
                const b = $(id);
                if (!b) return;
                const on = vistaActual === v;
                b.classList.toggle('active', on);
                b.setAttribute('aria-selected', on);
            });
        }

        function cambiarVista(v) {
            vistaActual = v;
            pintarTabs();
            filtrarEstado('todos');
        }

        function pedirDestino(titulo, cantidad, proveedor) {
            return new Promise(resolve => {
                const hayProv = !!(proveedor && proveedor !== 'S/P');
                const def = hayProv ? 0 : 1;
                const provTxt = hayProv
                    ? 'Proveedor: <strong>' + esc(String(proveedor).toUpperCase()) + '</strong>'
                    : 'Este lote <strong>no tiene proveedor</strong> registrado.';
                const ov = document.createElement('div');
                ov.className = 'modal-overlay';
                ov.style.display = 'flex';
                ov.style.zIndex = 1200;
                ov.setAttribute('role', 'dialog');
                ov.setAttribute('aria-modal', 'true');
                ov.innerHTML = `
                    <div class="modal-card" style="max-width:430px">
                        <div class="modal-header"><h3>${esc(titulo)}</h3></div>
                        <div class="modal-body">
                            <p class="confirm-msg">${cantidad > 1 ? 'Se marcarán <strong>' + cantidad + '</strong> productos.' : provTxt}<br>¿Qué se decidió con ${cantidad > 1 ? 'ellos' : 'este lote'}?</p>
                            <div class="form-group" style="margin-bottom:20px">
                                <label for="selDestino">Destino</label>
                                <select id="selDestino" style="min-height:38px;padding:8px 11px;border:1px solid var(--border-strong);border-radius:8px;background:var(--surface);color:var(--text)">
                                    ${DESTINOS.map((d, i) => '<option' + (i === def ? ' selected' : '') + '>' + esc(d) + '</option>').join('')}
                                </select>
                            </div>
                            <div class="modal-actions">
                                <button type="button" class="btn btn-ghost" data-r="0">Cancelar</button>
                                <button type="button" class="btn btn-save" data-r="1">Confirmar</button>
                            </div>
                        </div>
                    </div>`;
                document.body.appendChild(ov);
                const fin = v => {
                    document.removeEventListener('keydown', onKey, true);
                    ov.remove();
                    resolve(v);
                };
                const onKey = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); fin(null); } };
                document.addEventListener('keydown', onKey, true);
                ov.addEventListener('click', e => { if (e.target === ov) fin(null); });
                ov.querySelectorAll('button').forEach(b => b.onclick = () =>
                    fin(b.dataset.r === '1' ? ov.querySelector('#selDestino').value : null));
                ov.querySelector('[data-r="1"]').focus();
            });
        }

        async function marcarRevisados(items, destino) {
            const previos = items.map(i => ({ ...i }));
            const quien = ($('umNombre') && $('umNombre').textContent) || 'S/N';
            const hoy = fechaLocalISO();
            const nuevos = items.map(i => ({
                ...i, revisado: true, destino: destino,
                fecha_revision: hoy, revisado_por: quien
            }));
            if (!(await guardarDatosDB(nuevos))) return;
            toast(nuevos.length + ' producto(s) revisado(s) → ' + destino + '.', {
                duration: 7000,
                action: { label: 'Deshacer', fn: () => guardarDatosDB(previos) }
            });
        }

        async function quitarRevision(item) {
            const previo = { ...item };
            const ok = await guardarDatosDB([{ ...item, revisado: false, destino: null, fecha_revision: null, revisado_por: null }]);
            if (ok) toast('Revisión quitada: vuelve a su estado por fecha.', {
                duration: 6000, action: { label: 'Deshacer', fn: () => guardarDatosDB([previo]) }
            });
        }

        async function revisarLote() {
            const lista = obtenerRegistrosFiltrados().filter(i => ['por_vencer', 'vencido'].includes(estadoEfectivo(i)));
            if (!lista.length) { toast('No hay productos por revisar en el filtro actual.', { type: 'warn' }); return; }
            const destino = await pedirDestino('Marcar como revisados', lista.length);
            if (destino) await marcarRevisados(lista, destino);
        }

        """

JS_MODAL = r"""const btnRev = $('btnModalRevisar');
            if (btnRev) {
                const yaRev = estadoEfectivo(item) === 'revisado';
                const stReal = calcularEstado(item.fechaVencimiento).status;
                btnRev.innerHTML = yaRev ? '↩ Quitar revisión' : '✔ Revisado';
                btnRev.style.display = (!item.inhabilitado && (yaRev || stReal === 'por_vencer' || stReal === 'vencido')) ? '' : 'none';
                btnRev.onclick = async () => {
                    cerrarModal();
                    if (yaRev) return quitarRevision(item);
                    const destino = await pedirDestino('Revisado en piso', 1, item.proveedor);
                    if (destino) marcarRevisados([item], destino);
                };
            }

            """

JS_FECHA_VENC = r"""if (estadoEfectivo(item) === 'revisado') {
                const real = calcularEstado(item.fechaVencimiento).status;
                const cls = real === 'vencido' ? 'fv-danger' : 'fv-warn';
                const ico = item.destino === 'RETORNO A PROVEEDOR' ? '↩' : '✔';
                return `<span class="fv ${cls}" title="Revisado el ${formatearFechaMostrar(item.fecha_revision)} por ${esc(item.revisado_por || 'S/N')}">${formatearFechaMostrar(item.fechaVencimiento)}</span><span class="fv-dest">${ico} ${esc(item.destino || 'TIENDA GALERIA')}</span>`;
            }
            """

JS_EXCEL_ESTATUS = r"""\"Estatus\": item.inhabilitado ? 'INHABILITADO' : (estadoEfectivo(item) === 'revisado' ? 'REVISADO' : calcularEstado(item.fechaVencimiento).texto),
                    \"Destino\": item.destino || '',
                    \"Fecha Revisión\": item.fecha_revision ? formatearFechaMostrar(item.fecha_revision) : '',
                    \"Revisado por\": item.revisado_por || '',""".replace('\\"', '"')


# --------------------------------------------------------------------------
# Utilidades
# --------------------------------------------------------------------------
class Fallo(Exception):
    pass


def una(txt, viejo, nuevo, nombre):
    n = txt.count(viejo)
    if n != 1:
        raise Fallo('%s: se esperaba 1 coincidencia y hay %d.\n   Buscaba: %s' % (nombre, n, viejo[:90]))
    return txt.replace(viejo, nuevo)


def todas(txt, viejo, nuevo, esperado, nombre):
    n = txt.count(viejo)
    if n != esperado:
        raise Fallo('%s: se esperaban %d coincidencias y hay %d.\n   Buscaba: %s' % (nombre, esperado, n, viejo[:90]))
    return txt.replace(viejo, nuevo)


def aplicar(t):
    # ---- CSS (primer </head>, el de la pagina; el segundo esta dentro del Kardex)
    i_head = t.find('</head>')
    i_body = t.find('<body')
    if i_head == -1 or i_body == -1 or i_head > i_body:
        raise Fallo('CSS: no se encontro el </head> de la pagina.')
    t = t[:i_head] + CSS + t[i_head:]

    # ---- HTML: pestanas, boton de lote, boton del modal
    a = '<!-- TABLA (8 columnas) -->'
    t = una(t, a, HTML_TABS + a, 'HTML pestañas')

    a = '<button class="btn btn-excel" onclick="descargarExcelFiltrado()"'
    t = una(t, a, HTML_BATCH + a, 'HTML botón lote')

    a = '<button class="btn-modal-inhabilitar" id="btnModalInhabilitar">'
    t = una(t, a, HTML_MODAL_BTN + a, 'HTML botón modal')

    # ---- los 3 calculos de estado usan el estado efectivo
    #      (DEBE ir ANTES de insertar JS_NUEVO: estadoEfectivo contiene la misma linea)
    t = todas(t, "const st = calcularEstado(item.fechaVencimiento).status;",
              "const st = estadoEfectivo(item);", 3, 'JS estado efectivo')

    # ---- JS: funciones nuevas
    a = 'function calcularEstado(fechaVencStr) {'
    t = una(t, a, JS_NUEVO + a, 'JS funciones nuevas')

    # ---- normalizarRegistro: la fecha de revision llega como date/null
    a = "if (item.inhabilitado === undefined) item.inhabilitado = false;"
    t = una(t, a, a + "\n            if ('fecha_revision' in item) item.fecha_revision = normalizarFechaGuardada(item.fecha_revision);",
            'JS normalizarRegistro')

    # ---- guardarDatosDB: fecha_revision vacia -> null (solo si el registro la trae)
    a = "fechaVencimiento: normalizarFechaGuardada(item.fechaVencimiento) || null,"
    t = una(t, a, a + "\n                ...('fecha_revision' in item ? { fecha_revision: normalizarFechaGuardada(item.fecha_revision) || null } : {}),",
            'JS guardarDatosDB')

    # ---- dashboard: contador de revisados
    t = una(t, "let optimos = 0, porVencer = 0, vencidos = 0, sinFecha = 0;",
            "let optimos = 0, porVencer = 0, vencidos = 0, sinFecha = 0, revisados = 0;", 'JS dashboard (vars)')
    a = "else if (st === 'sin_fecha') sinFecha++;"
    t = una(t, a, a + "\n                else if (st === 'revisado') revisados++;", 'JS dashboard (conteo)')
    a = "animarNumero($('dashSinFecha'), sinFecha);"
    t = una(t, a, a + "\n            const cRev = $('contadorRevisados');\n            if (cRev) cRev.textContent = revisados.toLocaleString();",
            'JS dashboard (contador)')

    # ---- filtro por pestana
    a = "if (filtroEstadoActual !== 'todos' && st !== filtroEstadoActual) return false;"
    nuevo = ("if (vistaActual === 'revisados') {\n"
             "                        if (st !== 'revisado') return false;\n"
             "                    } else {\n"
             "                        if (st === 'revisado') return false;\n"
             "                        " + a + "\n"
             "                    }")
    t = una(t, a, nuevo, 'JS filtro por pestaña')

    # ---- filtrarEstado: tocar un indicador te lleva a Pendientes
    a = "filtroEstadoActual = estado;"
    t = una(t, a, a + "\n            if (estado !== 'todos' && vistaActual !== 'pendientes') { vistaActual = 'pendientes'; pintarTabs(); }",
            'JS filtrarEstado')

    # ---- actualizarTabla: boton de lote + mensajes de vacio
    a = "const tbody = $('tablaRegistros');"
    t = una(t, a, a + ("\n            const btnLote = $('btnRevisarLote');"
                       "\n            if (btnLote) btnLote.style.display = (vistaActual === 'pendientes' && ['por_vencer', 'vencido'].includes(filtroEstadoActual)) ? '' : 'none';"),
            'JS actualizarTabla (botón lote)')

    a = "const hayFiltros = $('inputBuscar').value.trim() || filtroEstadoActual !== 'todos' || filtroStockActual !== 'todos';"
    t = una(t, a, a + "\n                const sinRev = vistaActual === 'revisados' && !hayFiltros;", 'JS vacío (var)')
    t = una(t, "<strong>${hayFiltros ? 'Sin resultados para este filtro' : 'Aún no hay registros'}</strong>",
            "<strong>${sinRev ? 'Aún no hay productos revisados' : hayFiltros ? 'Sin resultados para este filtro' : 'Aún no hay registros'}</strong>",
            'JS vacío (título)')
    t = una(t, "'Completa el formulario de arriba para registrar la primera recepción.'",
            "(sinRev ? 'Los lotes que marques como revisados desde Pendientes aparecerán aquí.' : 'Completa el formulario de arriba para registrar la primera recepción.')",
            'JS vacío (texto)')

    # ---- fecha de vencimiento de un lote revisado
    a = "const e = calcularEstado(item.fechaVencimiento);"
    t = una(t, a, JS_FECHA_VENC + a, 'JS htmlFechaVenc')

    # ---- modal: boton Revisado / Quitar revision + datos de la revision
    a = "$('btnModalEditar').onclick = () => {"
    t = una(t, a, JS_MODAL + a, 'JS modal (botón)')

    a = "$('modalObservaciones').innerText = item.observaciones || '-';"
    nuevo = ("$('modalObservaciones').innerText = (item.observaciones || '-') + "
             "(estadoEfectivo(item) === 'revisado' ? '  |  ✔ Revisado el ' + formatearFechaMostrar(item.fecha_revision) + "
             "' por ' + (item.revisado_por || 'S/N') + ' → ' + (item.destino || '') : '');")
    t = una(t, a, nuevo, 'JS modal (info)')

    # ---- Excel
    a = "\"Estatus\": item.inhabilitado ? 'INHABILITADO' : calcularEstado(item.fechaVencimiento).texto,"
    t = una(t, a, JS_EXCEL_ESTATUS, 'JS Excel (columnas)')

    a = "reporte_productos_${filtroEstadoActual}${sufijoStock}"
    t = una(t, a, "reporte_productos_${vistaActual === 'revisados' ? 'revisados' : filtroEstadoActual}${sufijoStock}", 'JS Excel (nombre)')

    t += "\n<!-- " + MARCA + " -->\n"
    return t


def es_modulo(ruta):
    try:
        with open(ruta, 'rb') as f:
            s = f.read().decode('utf-8', 'ignore')
        return 'registrarProducto' in s and 'recepcion_fechas' in s
    except OSError:
        return False


def main():
    if len(sys.argv) > 1:
        ruta = sys.argv[1]
    else:
        cand = [f for f in glob.glob('*.html') + glob.glob('*.htm') if es_modulo(f)]
        if len(cand) != 1:
            print('No pude elegir el archivo solo (candidatos: %s).' % (cand or 'ninguno'))
            print('Uso: python parche.py archivo.html')
            sys.exit(1)
        ruta = cand[0]

    if not os.path.isfile(ruta):
        print('No existe el archivo:', ruta)
        sys.exit(1)

    with open(ruta, 'rb') as f:
        crudo = f.read()
    bom = crudo.startswith(b'\xef\xbb\xbf')
    texto = crudo.decode('utf-8-sig')
    crlf = '\r\n' in texto
    texto = texto.replace('\r\n', '\n')

    if MARCA in texto:
        print('Este archivo ya tiene el parche aplicado. No se hizo nada.')
        sys.exit(0)

    try:
        nuevo = aplicar(texto)
    except Fallo as e:
        print('\n❌ PARCHE CANCELADO (el archivo no se modificó).')
        print(' ', e)
        print('\nEl HTML no coincide con la versión esperada. Pásame esa parte y lo ajusto.')
        sys.exit(2)

    if crlf:
        nuevo = nuevo.replace('\n', '\r\n')
    salida = nuevo.encode('utf-8')
    if bom:
        salida = b'\xef\xbb\xbf' + salida

    copia = ruta + '.bak-antes-revisados'
    shutil.copy2(ruta, copia)
    with open(ruta, 'wb') as f:
        f.write(salida)

    sql_ruta = os.path.join(os.path.dirname(os.path.abspath(ruta)), 'revisados.sql')
    with open(sql_ruta, 'w', encoding='utf-8') as f:
        f.write(SQL)

    print('✅ Parche aplicado a', ruta)
    print('   Copia de seguridad:', copia)
    print('   SQL generado     :', sql_ruta)
    print()
    print('PASO OBLIGATORIO: ejecuta esto en Supabase (SQL Editor) antes de usar el módulo:\n')
    print(SQL)


if __name__ == '__main__':
    main()