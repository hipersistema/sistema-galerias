# Estructura de la web

Ejecuta `node tools/pages.mjs --local` desde la raíz con Node 22 o posterior. Abre `http://127.0.0.1:4173`. El servidor prepara una copia en memoria al arrancar. Reinícialo después de editar.

## Dónde editar

- `index.html` contiene la estructura del panel. `pages/` contiene los demás documentos.
- `assets/css/pages/` contiene las hojas de cada pantalla. Las páginas con varias hojas las enlazan en orden de aplicación. `elementos.css` recoge reglas específicas para controles y estados iniciales.
- `assets/css/components/` reúne estilos de módulos compartidos. `assets/css/print/` contiene formatos de impresión.
- `assets/js/pages/` contiene la lógica de cada página. En las páginas divididas, `eventos.js` conecta los controles y `principal.js` coordina los datos y las vistas.
- `assets/js/modules/` agrupa administración, carrito, impresión, notificaciones, pedidos y transferencias.
- `assets/js/core/`, `services/`, `cache/` y `pwa/` separan sesión, acceso a datos, caché e instalación.
- `assets/images/` contiene logotipos y QR. `assets/icons/` contiene iconos de acciones y de instalación.
- `sw.js` y `manifest.webmanifest` permanecen en la raíz para mantener el alcance de la aplicación instalada.
- `tests/transferencias-local.{html,css,js}` corresponde al simulador local. No se publica.

## Convenciones

1. Usa etiquetas `link` y `script src` para cargar los recursos. Mantén el orden de los scripts clásicos que comparten funciones globales.
2. Registra eventos con `addEventListener`. Para controles generados, usa atributos `data-*` y delegación de eventos.
3. Define las reglas estáticas en CSS. Reserva los valores calculados durante la ejecución para datos como medidas de gráficos y etiquetas.
4. Escribe rutas relativas a la URL publicada. Por ejemplo, `pages/consulta.html` se sirve como `consulta.html` y carga `assets/css/pages/consulta.css`.
5. Registra páginas e imágenes públicas en `tools/pages.mjs`. Usa rutas literales bajo `assets/js/` y `assets/css/` para que la construcción incluya y versione las dependencias. No publiques servicios, SQL ni archivos de configuración privados.
6. Si cambian las dependencias de la página sin conexión, actualiza `recursosOffline` en `sw.js` y comprueba la recuperación.

## Validación

Ejecuta `node --test tests/consulta.test.mjs` antes de publicar. La prueba construye el sitio en una carpeta temporal, verifica recursos, sintaxis, versión y separación del HTML. GitHub Actions ejecuta esta prueba antes de publicar. Consulta [PUBLICACION.md](../PUBLICACION.md) para las pruebas de integración.
