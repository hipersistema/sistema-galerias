# Publicación de Consulta en GitHub Pages

1. En el repositorio de GitHub, abrir **Settings → Pages → Build and deployment → Source** y elegir **GitHub Actions**. Este ajuste se hace una sola vez. Si se deja «Deploy from a branch», el HTML sin construir indica `local` y no comprueba versiones.
2. Hacer commit y push a `main` con el flujo `.github/workflows/pages.yml`, `tools/pages.mjs`, `tests/consulta.test.mjs`, `version-manager.js`, `egress-monitor.js` y las modificaciones de Consulta, impresión y habladores. Si ya se hizo el push antes de configurar Pages, ejecutar **Actions → Publicar Galerias → Run workflow → main**.
3. Esperar a que terminen las pruebas, la construcción y el despliegue. Comprobar que `version.json` junto a `consulta.html` tenga el SHA de la publicación. Como administrador, abrir **Consulta → Mi cuenta → Diagnóstico local**: deben coincidir los primeros ocho caracteres.
4. La primera vez, cerrar y volver a abrir las pestañas antiguas de Consulta. Las versiones anteriores no tienen detector. No borrar los datos de navegación.

Cada ejecución genera `_site` de cero con la lista pública de `tools/pages.mjs`. Añadir ahí cualquier recurso estático nuevo que se deba publicar. `version.json` es generado; no editarlo a mano. Los scripts locales de las páginas usan el SHA como versión. Para revertir, publicar un nuevo commit que revierta los cambios y conserve el gestor.

**Actualización silenciosa:** Consulta comprueba GitHub Pages al abrir y cada 15 minutos visibles, o al volver si corresponde. Las comprobaciones usan la ruta relativa del sitio y no consultan Supabase. Se espera al menos 90 segundos de inactividad en Escanear o Mi cuenta. Cerrar el diagnóstico, la cámara y los diálogos, y resolver los borradores pendientes para permitir la recarga. Se conserva el almacenamiento de la pestaña; la ficha de consulta visible se vuelve a iniciar. No se recargan automáticamente los demás módulos.

**Medición:** el contador se inicia al identificar al administrador y se borra al salir o recargar. Sólo mide las llamadas PostgREST de esa pestaña, incluidas las RPC, en KiB de cuerpo descomprimido. No registra peticiones de otros equipos, cabeceras, WebSockets, Auth ni respuestas en disco. Para comparar, repetir la misma operación con la misma cuenta y observar el incremento en cada fila. Confirmar el consumo facturado en Usage de Supabase.

**Prueba local:** `node --test tests/consulta.test.mjs` con Node 22 o posterior, desde la raíz del proyecto. En Live Server el monitor funciona con versión `local` y el detector queda inactivo.

## Activar notificaciones Push

La publicación de Pages incluye el cliente y el Service Worker. Para habilitar el envío hay que configurar también el proyecto de Supabase que usa Consulta. No subir claves privadas, tokens ni archivos de entorno al repositorio.

1. Generar **una sola vez** el par VAPID con `npx web-push@3.6.7 generate-vapid-keys`. Generar un token independiente con `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Guardar los valores en un gestor de secretos.
2. En Supabase → Edge Functions → Secrets, definir `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` (por ejemplo, `mailto:` seguido de un correo de contacto real) y `HG_PUSH_TOKEN` (el token aleatorio). `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los proporciona Supabase.
3. Con Supabase CLI autenticado, ejecutar desde la raíz `supabase functions deploy avisos --project-ref <ref> --no-verify-jwt` sustituyendo `<ref>` por el identificador del proyecto. La función valida el encabezado privado `x-hg-token` que envía PostgreSQL. Una petición sin él debe devolver 403.
4. En Supabase → Vault crear `hg_push_url` = `https://<ref>.supabase.co/functions/v1/avisos`, `hg_push_token` = mismo valor de `HG_PUSH_TOKEN` y `hg_push_public` = mismo valor de `VAPID_PUBLIC`. La clave privada sólo va en Edge Functions.
5. En SQL Editor ejecutar `db/notificaciones_push.sql`. Requiere Vault, pg_net y las tablas de Consulta. Los disparadores actúan en nuevas filas de `impresion_solicitudes` con estado `pendiente` y de `tareas_notificaciones` sin leer. Para cada transición de tarea que se quiera avisar (asignación, revisión, corrección, aprobación), comprobar que el sistema inserta la notificación con el `usuario_id` correcto. No se generan avisos retroactivos.
6. Publicar Pages y abrir **Consulta → Mi cuenta → Notificaciones → Activar en este dispositivo**. En iOS 16.4 o posterior, instalar primero desde Safari y abrir desde la pantalla de inicio. Enviar una prueba y comprobar la recepción, no sólo el mensaje de solicitud. Para repetir la prueba esperar 15 segundos.

**Verificación:** con la pantalla bloqueada, solicitar un hablador desde otra cuenta. Sólo los administradores suscritos deben recibir el Push. Al tocarlo se abre el centro de impresión. Probar una tarea con dos usuarios: sólo debe recibirla el destinatario de la notificación. Comprobar el cambio de cuenta y el cierre de sesión. Tras volver a iniciar sesión, activar los avisos de nuevo. El sonido depende de los ajustes del sistema. Los avisos caducan en cinco minutos y no llevan datos de productos ni de personas.

**Diagnóstico:** si no llega la prueba, revisar las respuestas de `net._http_response` y los registros de la función `avisos` (403: token; 502: fallo del proveedor). El envío es asíncrono, sin reintentos automáticos. La configuración se almacena por suscripción en el esquema privado `hg_push`, vinculada a la sesión de Auth. Eliminar una sesión elimina sus suscripciones. Las suscripciones caducadas con respuesta 404/410 se eliminan al enviar.
