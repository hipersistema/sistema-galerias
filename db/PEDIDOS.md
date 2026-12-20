# Pedidos: primera carga y consumo de Supabase

## Actualización: exclusiones del catálogo

1. En Supabase, ejecutar completo el `db/pedidos_compras.sql` actualizado. Se puede reaplicar: conserva los pedidos y no vuelve a activar reglas retiradas. Las exclusiones iniciales son `008073`, `048718`, `048719`, `048720`. Se aplican inmediatamente a las consultas nuevas. Los conteos de sincronización siguen representando el inventario activo de Posline.
2. En PanelAPIs apagar **Pedidos de Compras**. Actualizar `C:\entrega_api_supermercado\sync_pedidos.js` con `tools/sync_pedidos.js` y volver a encenderlo. Esperar al primer `catalogo` con `ok: true`. Esta vez se envían nuevamente los productos para incorporar los códigos de clasificación; los siguientes ciclos son diferenciales. No hace falta borrar la caché ni ejecutar `--completo`.
3. Recargar Pedidos y entrar como `admin`. En **Administrar catálogo** se pueden buscar reglas o artículos por nombre o código, incluidas referencias ocultas. Las exclusiones de categoría y familia se limitan a su ruta de clasificación completa. **Incluir siempre** da prioridad a un producto sobre exclusiones de grupo. **Quitar regla** recupera el comportamiento heredado; el recuento previo indica cuántas referencias cambian efectivamente. El motivo puede escribirse libremente o elegirse de la lista.
4. En borradores y duplicados, retirar las líneas marcadas fuera del catálogo antes de exportar o finalizar. Los documentos finalizados conservan su contenido y se pueden volver a descargar.

## Puesta en marcha en la PC de música (192.168.1.247)

Copiar las versiones actuales de `tools/sync_pedidos.js` y `tools/pedidos_panel.js` junto a `consulta.js` en `C:\entrega_api_supermercado`. Usa Node 22+, `mysql2`, `dotenv`, `@supabase/supabase-js` y las mismas variables `DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME`, `SUPABASE_URL` y `SUPABASE_SERVICE_KEY`. La clave de servicio queda en la PC. Mantener los relojes sincronizados. Ejecutar todos los comandos desde esa carpeta. No reemplazar el `.env` ni copiar encima la configuración del panel de otra PC.

1. Ejecutar `node sync_pedidos.js --diagnostico` fuera de hora punta. Hace SELECT en MySQL, sin llamadas a Supabase. Revisar `productos`, `lecturaMs` y `con_bytes`. La consulta de ventas agrupa los 30 días completos anteriores; la de existencias recorre los almacenes de artículos activos y resta ventas pendientes. Los artículos sin filas de almacén quedan sin stock confirmado. La cantidad de imágenes con bytes no indica cuántas son útiles.
2. En el SQL Editor de Supabase aplicar `db/pedidos_compras.sql`. Requiere `public.tiene_rol(text[])`, `public.proveedores(supply_id,nombre)` y `public.articulo_proveedor(item_id,supply_id)` de Galerías. Comprobar la vigencia de proveedores si su sincronizador está apagado. Mantener `hg_pedidos` fuera de los esquemas expuestos y de Realtime. El acceso se limita a admin, compras y sistemas; el historial es personal. El SQL incluye solo la señal `public.pedidos_demanda` en la publicación `supabase_realtime` si existe.
3. Ejecutar `node sync_pedidos.js --una-vez` dos veces, sin otro proceso de Pedidos activo. La primera carga envía lotes de hasta 400 productos. Comparar en la segunda ejecución `cambios`, `peticiones` y `bytesRespuesta` por fuente. Los bytes miden el cuerpo recibido por Node, no incluyen cabeceras ni equivalen al consumo facturado. Revisar Usage en Supabase. Comparar existencias con Consulta para artículos en piso, depósito, agotados y pesados antes de habilitar Compras.
4. Cerrar completamente PanelAPIs, ejecutar `node sync_pedidos.js --instalar-panel` y volver a abrirlo. El comando conserva un respaldo `panel_config.json.<fecha>.bak`, agrega `pedidos_panel.js` apagado y no duplica entradas. Activar **Pedidos de Compras**. Para revertir la configuración, salir del panel y restaurar la copia. La alternativa manual es `node sync_pedidos.js --servicio`; no iniciar ambas instancias.
5. Publicar la web con el flujo de `PUBLICACION.md`. Entrar en **Compras → Pedidos de Compras**. El catálogo y ventas se leen al iniciar y cada hora. El stock se lee cada dos minutos mientras haya demanda compartida. La ventana caduca diez minutos después de la última señal. El servicio comprueba la ventana al conectar y cada diez minutos, o cada minuto si detecta pérdida de Realtime. El navegador renueva con actividad visible, cada cuatro minutos como máximo. Una pantalla con datos vencidos puede tardar en mostrar el corte nuevo; usar Actualizar tras el ciclo. El carrito se revalida al abrirlo y al finalizar. Comprobar roles, comparativa con Consulta, códigos con ceros iniciales y equivalencias de empaque reales antes del uso diario.

Cada ciclo registra tiempos de lectura y publicación, filas modificadas, bytes de los cuerpos enviados y recibidos de publicación, RAM residente, heap y máximo residente acumulado del proceso. No incluye consultas de control, WebSocket, autenticación, fotos ni navegadores. Con hasta 400 cambios hay una petición de publicación por fuente; con cero cambios solo se confirma el corte. Los indicadores locales no sustituyen a Supabase Usage.

La comparación usa `.cache_pedidos_*` en el servidor. Se actualiza después de confirmar la publicación. Una lectura vacía o más de 20 % de bajas detiene la publicación de esa fuente. Si se perdió la confirmación, cambió la versión o hay bajas masivas legítimas, parar el servicio, comprobar los conteos y ejecutar `node sync_pedidos.js --una-vez --completo`. Reemplaza las dos instantáneas, conserva los pedidos. Las cargas parciales nunca se leen desde el catálogo. Los lotes abandonados se eliminan al publicar después de 24 h.

## Fotos opcionales en la LAN

El pedido funciona sin este servicio. `Foto local` consulta solo la imagen elegida y permite reemplazarla. No se envían archivos a Supabase. Se obtiene un permiso temporal independiente de la sesión de usuario, válido cinco minutos. El servidor valida el permiso con Supabase y guarda el vencimiento en memoria.

1. Copiar `tools/servidor_imagenes.js` a la misma carpeta de la PC de música. Instalar `npm install sharp` allí. El servicio usa `C:\GaleriasMedia\productos`. Dejar espacio para Windows: se rechazan cargas por debajo del umbral de 15 GiB libres y se limita la carpeta de productos a 5 GiB.
2. Preparar un certificado de servidor emitido por la CA interna, con **SAN de tipo IP 192.168.1.247**, cadena PEM y clave privada PEM. Instalar la confianza de la CA en los dispositivos autorizados. Restringir lectura de la clave al usuario del servicio. Agregar al `.env` local, ajustando dominio y rutas:

   ```ini
   MEDIA_ORIGIN=https://usuario.github.io
   MEDIA_CERT=C:/GaleriasMedia/tls/servidor.pem
   MEDIA_KEY=C:/GaleriasMedia/tls/servidor.key
   MEDIA_DIR=C:/GaleriasMedia
   ```

3. Permitir TCP 8443 entrante únicamente desde la red interna en el firewall. Sin redirección WAN. El navegador puede solicitar permiso para acceder a la red local. `MEDIA_ORIGIN` es el origen HTTPS exacto de Pages, sin el nombre del repositorio.
4. Con el servicio de fotos detenido, `node servidor_imagenes.js --importar` procesa secuencialmente los BLOB de Posline, omite imágenes existentes o inválidas e informa cantidades. No sobrescribe los productos cargados manualmente. Conserva versiones de 240 y 960 px como máximo y descarta metadatos. La carga web admite JPEG, PNG o WebP de hasta 10 MiB y 32 megapíxeles.
5. Cerrar PanelAPIs y ejecutar `node sync_pedidos.js --instalar-fotos`. Abrir el panel y activar **Fotos de productos**. Validar la lectura y carga desde el dispositivo de Compras. Hacer copia de seguridad periódica de `productos`. Las fotos de tareas no forman parte de este servicio.

## Contrato de lectura

- `pedidos_pagina` devuelve 25 filas por defecto, máximo 50. Reutilizar `etiqueta` para la misma consulta y usuario. `filas: null` indica reutilizar la página local; `[]` indica búsqueda vacía. `articulos` permite revalidar únicamente los códigos seleccionados. `catalogo` y `stock` son fechas de inicio independientes. Si `stock` supera cinco minutos o falta, no calcular sugerencias. No interpretar `stock: null` o `total: null` como cero. `almacenes` son pares `[nombre,cantidad]`.
- `pedidos_guardar`: generar UUID por borrador, `previa: 0`, `nuevo: 'borrador'`, `contenido: {proveedor, lineas: [{id,cantidad,...}]}`. Reutilizar la revisión devuelta. Agrupar ediciones antes de guardar. Un conflicto requiere recargar el pedido. El estado finalizado congela el documento; anular no lo sustituye.
- `pedidos_historial` devuelve 20 encabezados. Solo con `p_id` devuelve el detalle. Los costos y fotografías no viajan con los productos.

## Pruebas sin red

`node --test tests/pedidos*.test.mjs` prueba la sincronización simulada y el instalador. Para incluir la integración PostgreSQL, asignar `PEDIDOS_PG` a la ruta o nombre del paquete local `@electric-sql/pglite` (probado con 0.6.3). La prueba crea una base desechable en memoria. Activar `PEDIDOS_UI=1` con Playwright, Chromium y ExcelJS disponibles, y `PEDIDOS_MEDIA=1` con sharp. La prueba multimedia requiere el mismo margen libre de disco que el servicio.
