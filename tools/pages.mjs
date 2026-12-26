import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Lista explícita: nunca publicar los servicios Node, sus credenciales o sus registros.
const paginas = ['index', 'consulta', 'auditoria', 'descuentos', 'proveedores', 'recepcionyfechas',
  'recetarioycostos', 'ultimoproveedor', 'pedidos', 'inventarioalertas', 'instalar', 'offline'];
const imagenes = ['icons/actions/Excel 50.png', 'icons/actions/Excel 100.png',
  'icons/pwa/galerias-180.png', 'icons/pwa/galerias-192.png', 'icons/pwa/galerias-512.png',
  'images/logos/logo solo g.png', 'images/logos/logo-habladores.png', 'images/logos/logo.png'];

async function construir(sha, numero) {
  const sitio = new Map();
  const recursos = new Set();
  function versionar(texto) {
    return texto.replace(/\bassets\/(?:js|css)\/(?:[\w-]+\/)*[\w-]+\.(?:js|css)(?:\?v=[\w.-]+)?/g, ruta => {
      const archivo = ruta.split('?')[0];
      recursos.add(archivo);
      return sha ? `${archivo}?v=${sha}` : ruta;
    });
  }
  for (const nombre of paginas) {
    const archivo = `${nombre}.html`;
    let html = await readFile(nombre === 'index' ? archivo : `pages/${archivo}`, 'utf8');
    if (nombre === 'consulta' && sha) {
      if (!html.includes('content="local" data-build="0"')) throw Error('Falta marcador de Consulta');
      html = html.replace('content="local" data-build="0"', `content="${sha}" data-build="${numero}"`);
    }
    sitio.set(archivo, versionar(html));
  }
  // Los módulos también pueden cargar hojas de estilo para diálogos e impresión.
  for (const archivo of recursos) sitio.set(archivo, versionar(await readFile(archivo, 'utf8')));
  for (const imagen of imagenes) sitio.set(`assets/${imagen}`, await readFile(`assets/${imagen}`));
  sitio.set('manifest.webmanifest', await readFile('manifest.webmanifest'));
  const worker = await readFile('sw.js', 'utf8');
  sitio.set('sw.js', versionar(worker.replace("prefijo + 'local'", `prefijo + '${sha || 'local'}'`)));
  if (sha) sitio.set('version.json', JSON.stringify({ sha, numero }));
  return sitio;
}

export async function publicar(destino, sha, numero) {
  if (!/^[a-f0-9]{40}$/.test(sha) || !Number.isSafeInteger(numero) || numero < 1) throw Error('Versión inválida');
  const sitio = await construir(sha, numero);
  // Directorio nuevo para evitar arrastrar archivos de otra publicación.
  await mkdir(destino);
  for (const [archivo, datos] of sitio) {
    const salida = join(destino, archivo);
    await mkdir(dirname(salida), { recursive: true });
    await writeFile(salida, datos);
  }
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.includes('--local')) {
    const sitio = await construir();
    const tipos = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript',
      '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
    createServer((req, res) => {
      const ruta = req.url.split('?')[0].slice(1).replaceAll('%20', ' ') || 'index.html';
      if (!sitio.has(ruta)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': tipos[extname(ruta)], 'Cache-Control': 'no-store' });
      res.end(sitio.get(ruta));
    }).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'));
  } else await publicar('_site', process.env.GITHUB_SHA, Number(process.env.GITHUB_RUN_ID));
}
