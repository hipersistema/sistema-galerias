# Publicación de Consulta en GitHub Pages

1. En el repositorio de GitHub, abrir **Settings → Pages → Build and deployment → Source** y elegir **GitHub Actions**. Este ajuste se hace una sola vez. Si se deja «Deploy from a branch», el HTML sin construir indica `local` y no comprueba versiones.
2. Hacer commit y push a `main` con el flujo `.github/workflows/pages.yml`, `tools/pages.mjs`, `tests/consulta.test.mjs`, `version-manager.js`, `egress-monitor.js` y las modificaciones de Consulta, impresión y habladores. Si ya se hizo el push antes de configurar Pages, ejecutar **Actions → Publicar Galerias → Run workflow → main**.
3. Esperar a que terminen las pruebas, la construcción y el despliegue. Comprobar que `version.json` junto a `consulta.html` tenga el SHA de la publicación. Como administrador, abrir **Consulta → Mi cuenta → Diagnóstico local**: deben coincidir los primeros ocho caracteres.
4. La primera vez, cerrar y volver a abrir las pestañas antiguas de Consulta. Las versiones anteriores no tienen detector. No borrar los datos de navegación.

Cada ejecución genera `_site` de cero con la lista pública de `tools/pages.mjs`. Añadir ahí cualquier recurso estático nuevo que se deba publicar. `version.json` es generado; no editarlo a mano. Los scripts locales de las páginas usan el SHA como versión. Para revertir, publicar un nuevo commit que revierta los cambios y conserve el gestor.

**Actualización silenciosa:** Consulta comprueba GitHub Pages al abrir y cada 15 minutos visibles, o al volver si corresponde. Las comprobaciones usan la ruta relativa del sitio y no consultan Supabase. Se espera al menos 90 segundos de inactividad en Escanear o Mi cuenta. Cerrar el diagnóstico, la cámara y los diálogos, y resolver los borradores pendientes para permitir la recarga. Se conserva el almacenamiento de la pestaña; la ficha de consulta visible se vuelve a iniciar. No se recargan automáticamente los demás módulos.

**Medición:** el contador se inicia al identificar al administrador y se borra al salir o recargar. Sólo mide las llamadas PostgREST de esa pestaña, incluidas las RPC, en KiB de cuerpo descomprimido. No registra peticiones de otros equipos, cabeceras, WebSockets, Auth ni respuestas en disco. Para comparar, repetir la misma operación con la misma cuenta y observar el incremento en cada fila. Confirmar el consumo facturado en Usage de Supabase.

**Prueba local:** `node --test tests/consulta.test.mjs` con Node 22 o posterior, desde la raíz del proyecto. En Live Server el monitor funciona con versión `local` y el detector queda inactivo.
