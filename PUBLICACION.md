# Publicación de Consulta en GitHub Pages

1. En el repositorio de GitHub, abrir **Settings → Pages → Build and deployment → Source** y elegir **GitHub Actions**. Este ajuste se hace una sola vez. Si se deja «Deploy from a branch», el HTML sin construir indica `local` y no comprueba versiones.
2. Incluir en el despliegue de `main` las carpetas `assets/` y `pages/`, los archivos públicos de la raíz, las pruebas y `tools/pages.mjs`. Si ya se hizo el push antes de configurar Pages, ejecutar **Actions → Publicar Galerias → Run workflow → main**.
3. Esperar a que terminen las pruebas, la construcción y el despliegue. Comprobar que `version.json` junto a `consulta.html` tenga el SHA de la publicación. Como administrador, abrir **Consulta → Mi cuenta → Diagnóstico local**: deben coincidir los primeros ocho caracteres.
4. La primera vez, cerrar y volver a abrir las pestañas antiguas de Consulta. Las versiones anteriores no tienen detector. No borrar los datos de navegación.

Cada ejecución genera `_site` desde cero. `tools/pages.mjs` publica las páginas en la raíz y conserva la estructura de `assets/`. Registra allí las páginas e imágenes nuevas. La construcción descubre las rutas literales de JS y CSS y les añade el SHA como versión. `version.json` se genera automáticamente. Ver [arquitectura](docs/ARQUITECTURA.md).

**Actualización silenciosa:** Consulta comprueba GitHub Pages al abrir y cada 15 minutos visibles, o al volver si corresponde. Las comprobaciones usan la ruta relativa del sitio y no consultan Supabase. Se espera al menos 90 segundos de inactividad en Escanear o Mi cuenta. Cerrar el diagnóstico, la cámara y los diálogos, y resolver los borradores pendientes para permitir la recarga. Se conserva el almacenamiento de la pestaña; la ficha de consulta visible se vuelve a iniciar. No se recargan automáticamente los demás módulos.

**Medición:** el contador se inicia al identificar al administrador y se borra al salir o recargar. Sólo mide las llamadas PostgREST de esa pestaña, incluidas las RPC, en KiB de cuerpo descomprimido. No registra peticiones de otros equipos, cabeceras, WebSockets, Auth ni respuestas en disco. Para comparar, repetir la misma operación con la misma cuenta y observar el incremento en cada fila. Confirmar el consumo facturado en Usage de Supabase.

**Prueba local:** `node --test tests/consulta.test.mjs` con Node 22 o posterior, desde la raíz del proyecto. Para navegar, ejecutar `node tools/pages.mjs --local` y abrir `http://127.0.0.1:4173`. Reiniciar el servidor tras editar. Servir directamente la carpeta fuente con Live Server no reproduce las rutas públicas.

## Activar notificaciones Push

### Actualizar una instalación con notificaciones activas

1. Conservar las claves VAPID y los secretos existentes. Desplegar `avisos` con el comando del paso 3 de la configuración inicial.
2. Ejecutar `db/notificaciones_push.sql` y después `db/transferencias_push.sql` en Supabase. La primera ejecución habilita Tareas en los dispositivos registrados de almacén. Conserva la preferencia de Pedidos de almacén. Las ejecuciones posteriores respetan los cambios del usuario.
3. Publicar la web junto con `sw.js`. En **Mi cuenta → Notificaciones**, verificar que estén marcadas **Tareas** y **Pedidos de almacén**. En una activación nueva se marcan ambas.
4. Enviar una prueba con el panel abierto. El mensaje de recepción se muestra cuando el navegador termina de mostrar el aviso de esa prueba. Si el proveedor acepta el envío y falta la confirmación, comprobar las notificaciones del navegador o de la aplicación instalada en Android. Si se renovó la suscripción, repetir la prueba.
5. Con la pantalla bloqueada, crear una solicitud desde otra cuenta y dejarla pendiente. Comprobar la recepción en ambos roles. Asignar una tarea a una sola cuenta de almacén y comprobar que únicamente esa cuenta recibe el aviso. Abrirlo debe llevar a **Tareas**.

Los registros de `avisos` indican el tipo, el total de dispositivos, los fallos y las suscripciones caducadas. Si `transferencia` registra cero dispositivos, revisar la preferencia de pedidos, la sesión, el permiso de preparación y si la solicitud seguía pendiente en la misma revisión. Si no aparece el evento, comprobar `net._http_response` y la configuración de Vault. Las pruebas locales (`node --test tests/consulta.test.mjs tests/notificaciones.test.mjs` y `node tests/transferencias.mjs`) simulan el proveedor.

### Configuración inicial

La publicación de Pages incluye el cliente y el Service Worker. Para habilitar el envío hay que configurar también el proyecto de Supabase que usa Consulta. No subir claves privadas, tokens ni archivos de entorno al repositorio.

1. Generar **una sola vez** el par VAPID con `npx web-push@3.6.7 generate-vapid-keys`. Generar un token independiente con `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Guardar los valores en un gestor de secretos.
2. En Supabase → Edge Functions → Secrets, definir `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (por ejemplo, `mailto:` seguido de un correo de contacto real) y `HG_PUSH_TOKEN` (el token aleatorio). `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los proporciona Supabase.
3. Con Supabase CLI autenticado, ejecutar desde la raíz `supabase functions deploy avisos --project-ref <ref> --no-verify-jwt` sustituyendo `<ref>` por el identificador del proyecto. La función valida el encabezado privado `x-hg-token` que envía PostgreSQL. Una petición sin él debe devolver 403.
4. En Supabase → Vault crear `hg_push_url` = `https://<ref>.supabase.co/functions/v1/avisos`, `hg_push_token` = mismo valor de `HG_PUSH_TOKEN` y `hg_push_public` = mismo valor de `VAPID_PUBLIC`. La clave privada sólo va en Edge Functions.
5. En SQL Editor ejecutar `db/notificaciones_push.sql` después de `db/transferencias.sql`. Requiere Vault, pg_net y las tablas de Consulta. Los disparadores actúan en nuevas filas de `impresion_solicitudes` con estado `pendiente` y de `tareas_notificaciones` sin leer. Para cada transición de tarea que se quiera avisar (asignación, revisión, corrección, aprobación), comprobar que el sistema inserta la notificación con el `usuario_id` correcto. No se generan avisos retroactivos.
6. Publicar Pages y abrir **Consulta → Mi cuenta → Notificaciones → Activar en este dispositivo**. En iOS 16.4 o posterior, instalar primero desde Safari y abrir desde la pantalla de inicio. Enviar una prueba y comprobar la recepción, no sólo el mensaje de solicitud. Para repetir la prueba esperar 15 segundos.

**Verificación:** con la pantalla bloqueada, solicitar un hablador desde otra cuenta. Sólo los administradores suscritos deben recibir el Push. Al tocarlo se abre el centro de impresión. Probar una tarea con dos usuarios: sólo debe recibirla el destinatario de la notificación. Activar en cada dispositivo una vez. Al cerrar sesión se desvincula ese equipo. Al volver a entrar con la misma cuenta, Galerías intenta recuperar sus preferencias si el navegador conserva el permiso. Desactivar desde Mi cuenta elimina esa preferencia. El volumen de la app sólo afecta a las alarmas internas. El sistema controla el sonido Push.

**Diagnóstico:** en Mi cuenta, comprobar el permiso, la suscripción local y el registro en el servidor. La entrega estimada mide desde que `avisos` prepara el envío hasta que el Service Worker recibe el mensaje. Depende del reloj del dispositivo y no incluye la espera anterior en Supabase. Si no llega la prueba, revisar `net._http_response` y los registros de `avisos` (403: token; 502: fallo del proveedor). La función reintenta una vez ante errores transitorios de red o del proveedor con espera corta. Los avisos caducan en cinco minutos. Las suscripciones se almacenan en `hg_push`, vinculadas a la sesión de Auth, y se eliminan al borrar la sesión o recibir 404/410 del proveedor.

## Destinatarios de tareas

Aplicar `db/tareas_destinatarios.sql` después de `db/transferencias.sql` para mostrar el rol operativo en **Nueva tarea → Asignar a**. La selección de destinatarios sigue dependiendo del rol principal.

## Eliminación de usuarios

Aplicar `db/usuarios_eliminar.sql` después de Transferencias y Carrito. Requiere `public.verificar_pin_autorizacion(text)`, la misma validación gerencial de Descuentos. En **Usuarios → Editar usuario → Eliminar usuario**, comprobar el nombre y el correo antes de introducir la clave gerencial. La eliminación es permanente. No se permite eliminar la cuenta propia. Solo Sistemas puede eliminar otras cuentas administrativas.

El servidor bloquea la operación si hay transferencias abiertas, envíos del carrito o dependencias que impiden borrar el perfil. Cinco claves incorrectas en diez minutos bloquean temporalmente la eliminación para ese administrador. La tabla privada `hg_transfer.bajas_usuarios` registra el administrador, el usuario, la fecha y el resultado sin guardar la clave.

## Transferencias

### Prueba interactiva local

Con Node.js y las dependencias de prueba disponibles, ejecutar `node tests/transferencias-local.mjs` y abrir `http://127.0.0.1:4178`. La página reúne Pasillero, Almacén y Sistemas. Los botones de productos simulan la lectura del código. La guía desplegable explica cómo probar dos pasilleros, una entrega parcial y el cierre de 22 unidades. **Reiniciar prueba** sustituye la base temporal y las cuentas de prueba. Cerrar el servidor con Ctrl+C descarta los datos.

El servidor solo escucha en el equipo local. Carga las funciones SQL en PGlite en memoria y simula las cuentas, el catálogo, la impresión y las notificaciones. Para repetir el recorrido automáticamente, ejecutar `node tests/transferencias-local.test.mjs` con Chromium disponible. Esta prueba usa un puerto independiente.

### Publicación y uso

Aplicar `db/transferencias_avisos.sql` después de `db/transferencias.sql`. En el panel principal y en Consulta, Administrador y Sistemas ven el número de solicitudes abiertas en verde. Se cuentan pedidos pendientes y en preparación. La consulta de avisos se repite cada 12 segundos con la página visible. La alarma descendente usa el volumen de Habladores y se silencia al revisar Solicitudes. El navegador puede requerir una interacción para habilitar el sonido.

Al abrir Transferencias desde Administración o Sistemas, **Artículos** muestra las cantidades entregadas pendientes de registrar. **Solicitudes** muestra cada producto pendiente o en preparación junto al pasillero. Ambas tablas se actualizan cada 12 segundos mientras están visibles. La lupa abre y oculta la búsqueda. Si hay un filtro activo, la lupa queda resaltada. **Gestionar solicitudes** abre la cola para asignar o cancelar pedidos.

Antes de publicar la interfaz, aplicar `db/transferencias.sql` y después `db/carrito.sql`. El carrito muestra los códigos y las existencias de Piso y Depósito. Usa la última consulta del usuario en las últimas 24 horas si es más reciente que el inventario de Compras. Las cantidades y la presentación se eligen al revisar la transferencia. El pasillero y Almacén pueden escribir observaciones opcionales de hasta 500 caracteres al enviar y al confirmar la entrega, respectivamente. Se guardan por separado de los motivos de faltante de cada producto.

1. Con el catálogo de Compras (`hg_pedidos.datos`) sincronizado, ejecutar `db/transferencias.sql`, `db/notificaciones_push.sql` y `db/transferencias_push.sql`, en ese orden. Conservar las claves y desplegar `avisos` como se indica arriba. El factor de empaque procede de `unitQuantity1` y se guarda junto al pedido. Los pedidos antiguos abiertos conservan la presentación original. La migración no genera movimientos históricos para entregas anteriores.
2. Ejecutar `db/usuarios_roles.sql` después de `db/transferencias.sql` y antes de publicar la web con Pages. En **Usuarios → Nuevo usuario → Rol** o **Editar usuario → Rol**, seleccionar Almacenista para abrir Consulta en Solicitudes, con acceso a Escanear y Mi cuenta. El mismo selector permite asignar Pasillero, Supervisor de almacén o Supervisor de piso. Solo Sistemas puede asignar Sistemas. En instalaciones nuevas, asignar el primer perfil mediante SQL Editor usando su UUID verificado en `hg_transfer.permisos` (`perfil='sistemas', solicitar=true, preparar=false, supervisar=false`). Si falla la confirmación del rol después de guardar una cuenta, editarla para verificar y completar la asignación.
3. Volver a abrir Consulta en ambos teléfonos. En el de almacén habilitar **Mi cuenta → Notificaciones → Pedidos de almacén**. La bandeja de Solicitudes se actualiza cada 12 segundos. **Otras operaciones** está oculta temporalmente.
   Para probar la cancelación, abrir un pedido en **En curso** y elegir **Cancelar pedido**. El responsable o un supervisor de almacén debe escribir un motivo de hasta 500 caracteres. Al confirmar, comprobar el motivo en **Historial** y verificar que no se registró una salida de mercancía.
4. En **Por empleados → Pasillero**, la fecha corresponde al envío de cada solicitud. **Almacén** usa la fecha de cierre o, para pedidos en preparación, la de inicio. Ambas fechas se calculan en hora de Venezuela. Pulsar la tarjeta abre **Artículos** y **Por solicitud**. Las cantidades pedidas incluyen las solicitudes canceladas; las entregadas solo cuentan las unidades confirmadas. Los despachos directos muestran el nombre indicado en almacén. Las devoluciones aparecen aparte. Sistemas usa **Revisar devoluciones** cuando haya casos pendientes. Para conservar en piso, identificar el paquete y especificar las unidades tomadas del resguardo al volver a despachar. Antes de reservar la salida original puede ajustarse el pendiente. Elegir **Piso a Depósito** después de liquidar la salida genera un pendiente en sentido inverso.
5. **Artículos** agrupa los despachos pendientes por código, sin límite de fecha. Pulsar la descripción abre el desglose. El registro y la exportación a Excel incluyen los productos visibles marcados. En **Registrar transferencia**, Sistemas indica los dos responsables. **Comenzar registro** reserva las cantidades. Los despachos posteriores quedan pendientes. Copiar los códigos y marcar cada producto transcrito. Para retomar la operación usar **Continuar**. Guardar el número de Posline y confirmar la liquidación solo después de guardarla en Posline. **Historial** muestra las transferencias cerradas en la fecha elegida (hora de Venezuela). Cada documento permite consultar el consolidado y el desglose por empleado de las cantidades registradas.
6. Antes de publicar Consulta con el carrito unificado, ejecutar `db/carrito.sql` después de `db/transferencias.sql` en la base con las tablas de impresión. Probar con `node --test tests/consulta.test.mjs` y `node tests/transferencias.mjs` con `@electric-sql/pglite`, `exceljs`, `playwright` y Chromium disponibles. En los teléfonos reales comprobar el escaneo y el aviso de una nueva solicitud con la pantalla bloqueada. Los avisos no son retroactivos.
