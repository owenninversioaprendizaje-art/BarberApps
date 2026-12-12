# Avisos de citas

La migración 20261212_booking_push.sql crea una cola privada. Los eventos se
guardan en la misma transacción que la cita. El trabajo pg_cron
barberia-booking-push llama cada minuto a booking-push con x-worker-secret.
La función valida ese secreto antes de procesar la cola. VAPID y el secreto del
trabajo se guardan en barber_push.config, accesible mediante RPC exclusivo del
service_role. Nunca exportar esa fila al repositorio ni al navegador.

Para otro entorno, generar un par VAPID y un secreto aleatorio nuevos,
insertarlos en config por un canal administrativo seguro, desplegar la función
y configurar el trabajo con el secreto consultado desde la tabla privada.
La clave pública se entrega con push_public_key. Conservar las claves privadas
en el respaldo seguro de la base para mantener las suscripciones existentes.

Activar avisos en cada dispositivo del administrador y barbero después del
ingreso. El cliente los activa al ver la confirmación de su reserva. Desactivar
avisos elimina el vínculo de ese acceso con el dispositivo. Los permisos del
navegador también permiten revocar todos los avisos del sitio.

El worker envía textos genéricos y un enlace por rol. Solo el barbero asignado,
el anterior al reasignar, y administradores activos reciben avisos internos.
El cliente se identifica mediante el token aleatorio de su reserva.
Un dispositivo se suscribe a cambios posteriores a su activación.

La entrega puede repetirse después de una interrupción. El tag del evento
evita acumular avisos idénticos. Los errores transitorios se reintentan hasta
ocho veces. Los endpoints caducados se eliminan. La política de endpoints
permite Google, Mozilla y Apple. Validar nuevos proveedores antes de añadirlos.

Comprobar cron.job_run_details, net._http_response y conteos de
barber_push.deliveries para diagnosticar entregas, sin exponer suscripciones.
Prueba aislada: PGLITE_MODULE=/ruta/pglite/dist/index.js
node tests/booking-push-isolated.mjs. Validar además entrega real con la PWA
cerrada en dispositivos suscritos. En iPhone abrir la PWA desde inicio.
