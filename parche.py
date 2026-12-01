#!/usr/bin/env python3
"""
parche.py - Aplica PARCHE-OFERTAS-MULTIPRECIO a tu pagina HTML.

Uso:
    python parche.py ruta/a/tu_pagina.html
    python parche.py ruta/a/tu_pagina.html --quitar     (revierte el parche)

Que hace:
  * Hace un respaldo (<archivo>.bak) antes de tocar nada.
  * Inserta el script justo antes del ULTIMO </body>.
  * Es idempotente: si ya esta aplicado, no lo duplica.
  * Avisa si no encuentra guardarOferta en la pagina.

OJO: el SQL (parche-ofertas-multiprecio.sql) se ejecuta aparte en el
SQL Editor de Supabase; este script no toca la base de datos.
"""
import argparse
import re
import shutil
import sys
from pathlib import Path

MARCA = "PARCHE-OFERTAS-MULTIPRECIO"
ID_SCRIPT = "hg-ofertas-multiprecio-js"

SCRIPT = r"""<script id="hg-ofertas-multiprecio-js">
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
</script>
"""

# Bloque tal como queda en el archivo (para poder quitarlo con exactitud)
BLOQUE_RE = re.compile(
    r"\n?<script id=\"" + re.escape(ID_SCRIPT) + r"\">.*?</script>\n?",
    re.DOTALL,
)


def main():
    ap = argparse.ArgumentParser(description="Aplica o quita PARCHE-OFERTAS-MULTIPRECIO.")
    ap.add_argument("html", help="ruta a la pagina HTML (la de Descuentos a Empleados)")
    ap.add_argument("--quitar", action="store_true", help="revierte el parche")
    args = ap.parse_args()

    ruta = Path(args.html)
    if not ruta.is_file():
        sys.exit(f"No encuentro el archivo: {ruta}")

    texto = ruta.read_text(encoding="utf-8", newline="")
    ya = MARCA in texto

    if args.quitar:
        if not ya:
            sys.exit("El parche no esta aplicado. No hay nada que quitar.")
        shutil.copy2(ruta, ruta.with_name(ruta.name + ".bak"))
        nuevo, n = BLOQUE_RE.subn("\n", texto, count=1)
        if n == 0:
            sys.exit("Encontre la marca pero no el bloque completo. Quitalo a mano.")
        ruta.write_text(nuevo, encoding="utf-8", newline="")
        print(f"Parche quitado. Respaldo: {ruta.name}.bak")
        return

    if ya:
        sys.exit("El parche ya esta aplicado. No se duplica nada.")

    if "guardarOferta" not in texto:
        sys.exit("No encontre 'guardarOferta' en el archivo. Es la pagina correcta?")

    idx = texto.lower().rfind("</body>")
    if idx == -1:
        sys.exit("No encontre </body> en el archivo.")

    # Respeta saltos de linea del archivo (CRLF en Windows)
    nl = "\r\n" if "\r\n" in texto else "\n"
    bloque = SCRIPT.replace("\n", nl)

    shutil.copy2(ruta, ruta.with_name(ruta.name + ".bak"))
    nuevo = texto[:idx] + bloque + texto[idx:]
    ruta.write_text(nuevo, encoding="utf-8", newline="")

    print(f"Parche aplicado en {ruta.name}")
    print(f"Respaldo: {ruta.name}.bak")
    print("Recuerda ejecutar parche-ofertas-multiprecio.sql en Supabase.")


if __name__ == "__main__":
    main()
