import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Lista explícita: nunca publicar los servicios Node, sus credenciales o sus registros.
const archivos = [
  'icons/Excel 50.png', 'icons/Excel 100.png',
  'alarmas.js', 'carrito.js',
  'pedidos.html', 'pedidos.css', 'pedidos.js', 'pedidos-export.js',
  'manifest.webmanifest', 'sw.js', 'pwa.js', 'avisos.js', 'offline.html', 'instalar.html', 'instalar.js',
  'galerias-180.png', 'galerias-192.png', 'galerias-512.png',
  'index.html', 'consulta.html', 'auditoria.html', 'descuentos.html', 'proveedores.html',
  'recepcionyfechas.html', 'recetarioycostos.html', 'ultimoproveedor.html',
  'analisis.js', 'conexion.js', 'editar-productos-cuenta.js', 'habladores.js', 'i18n.js',
  'impresion-admin.js', 'transferencias-panel.js', 'transferencias.js', 'inactividad.js', 'recepcion-cache.js', 'rol-cache.js',
  'sesion-usuario.js', 'stock-cache.js', 'usuarios-admin.js', 'version-manager.js',
  'egress-monitor.js', 'consulta-datos.js', 'logo solo g.png', 'logo-habladores.png', 'logo.png'
];

export async function publicar(destino, sha, numero) {
  if (!/^[a-f0-9]{40}$/.test(sha) || !Number.isSafeInteger(numero) || numero < 1) throw Error('Versión inválida');
  // Directorio nuevo para evitar arrastrar archivos de otra publicación.
  await mkdir(destino);
  await mkdir(join(destino, 'icons'));
  for (const archivo of archivos) {
    const salida = join(destino, archivo);
    if (archivo === 'sw.js') {
      const worker = await readFile(archivo, 'utf8');
      await writeFile(salida, worker.replace("prefijo + 'local'", `prefijo + '${sha}'`));
      continue;
    }
    if (!archivo.endsWith('.html')) {
      await copyFile(archivo, salida);
      continue;
    }
    let html = await readFile(archivo, 'utf8');
    if (archivo === 'pedidos.html') html = html.replace('href="pedidos.css"', `href="pedidos.css?v=${sha}"`);
    if (archivo === 'consulta.html') {
      if (!html.includes('content="local" data-build="0"')) throw Error('Falta marcador de Consulta');
      html = html.replace('content="local" data-build="0"', `content="${sha}" data-build="${numero}"`);
    }
    html = html.replace(/(<script\b[^>]*?\bsrc=["'])(?:\.\/)?([\w.-]+\.js)(?:\?[^"']*)?(["'])/gi,
      (_, inicio, js, fin) => {
        if (!archivos.includes(js)) throw Error(`Falta ${js} en la publicación de ${archivo}`);
        return `${inicio}${js}?v=${sha}${fin}`;
      });
    await writeFile(salida, html);
  }
  await writeFile(join(destino, 'version.json'), JSON.stringify({ sha, numero }));
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await publicar('_site', process.env.GITHUB_SHA, Number(process.env.GITHUB_RUN_ID));
}
