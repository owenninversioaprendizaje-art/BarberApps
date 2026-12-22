# Avisos de citas — verificación del piloto

Actualización del 22 de diciembre de 2026.

Cada creación de cita genera un evento en servidor, tanto para hoy como para una fecha futura. El evento no depende de la fecha o búsqueda seleccionada en la agenda. El aviso corresponde a la creación de la cita, no a un recordatorio que espere hasta el día reservado.

Destinatarios: propietario y administradores activos, barbero asignado activo y dispositivos de cliente inscritos para esa cita. El cliente normalmente se inscribe después de reservar y recibe los cambios posteriores; no se repiten automáticamente eventos anteriores a la inscripción. Una reasignación también puede avisar al barbero anterior, según el evento.

El push y el panel de avisos incluyen cliente, servicio, fecha, hora y barbero. Si hay una propuesta pendiente, se incluye el horario propuesto. La información se obtiene de la cita vigente cuando se prepara el aviso. No se incluyen teléfonos, notas privadas, contraseñas ni códigos de seguimiento en el cuerpo.

Los avisos solo llegan en segundo plano si el dispositivo está inscrito, conserva una suscripción válida y permite notificaciones. El programador procesa la cola cada minuto. El filtro de un día en `push_worker_batch` se refiere a la antigüedad del evento para iniciar entregas, no a la fecha programada de la cita. Se mantienen los reintentos y la deduplicación por evento/dispositivo. Los permisos de las cuentas se vuelven a comprobar antes de los reintentos.

## Cambio publicado

- Edge Function `booking-push`, versión 2, conserva autenticación mediante secreto interno del worker.
- Migración `supabase/migrations/20261222231103_booking_notification_details.sql`.
- Formateador privado sin acceso directo de `anon` ni `authenticated`.
- `staff_booking_notices` conserva su contrato para PWAs instaladas y verifica el rol antes de devolver datos.
- No requiere reinstalar la PWA ni modificar las citas existentes.

## Pruebas

```bash
PGLITE_MODULE=/ruta/a/@electric-sql/pglite/dist/index.js node tests/booking-push-isolated.mjs
node --test tests/booking-push-payload.test.mjs
```

Pruebas aisladas aprobadas: citas de hoy, mañana, dentro de 30 y 365 días; datos del cuerpo; propietario y barbero correctos; exclusión de otro barbero; confirmación y reasignación; filtros independientes de agenda; reintentos con personal desactivado; deduplicación; inscripción tardía; y permisos privados. Dos pruebas del payload verifican su contenido y compatibilidad durante el despliegue progresivo.

Comprobación en Supabase: formato válido en citas existentes, permisos esperados del formateador y RPC, y respuesta 401 del worker ante una llamada sin su secreto. No se crearon citas de prueba en producción ni se invocó manualmente la cola de envío.

Al revisar el flujo había un dispositivo de cliente inscrito, cero dispositivos de personal y cero entregas. Hace falta activar los avisos en PC y tablet antes de crear la siguiente cita de prueba. Esto es un estado de la prueba, no una garantía sobre futuras inscripciones.

## Aceptación en tres dispositivos

1. PC con propietario/admin y tablet con el barbero asignado. Activar avisos en ambos perfiles y aceptar el permiso del navegador.
2. Comprobar que el botón indique "Desactivar notificaciones" en ambos dispositivos.
3. En el celular, crear una cita con ese barbero para una fecha distinta a hoy.
4. Verificar título y datos en PC y tablet dentro del siguiente ciclo de envío, sin cambiar la fecha de la agenda.
5. Inscribir el celular desde la ficha y probar confirmación, rechazo o propuesta. Verificar actualizaciones de la ficha y avisos con la PWA cerrada.

La recepción en dispositivos reales continúa pendiente hasta completar esos pasos. La actualización automática de las tablas de agenda, los enlaces exactos desde el push y las actualizaciones seguras de la PWA conservan su trabajo pendiente en la ruta del piloto.

## Respuestas vacías al inscribir dispositivos

La entrega `2.0.1-pilot.3` corrige el error "Unexpected end of JSON input" al activar o desactivar avisos. Los RPC que retornan `void` pueden responder correctamente sin cuerpo; el cliente ahora acepta esa respuesta y solo interpreta JSON cuando existe contenido. Se validan por separado el booleano de estado y la clave pública. Los errores HTTP siguen bloqueando la operación y los JSON incompletos muestran un mensaje comprensible.

La ficha recuperada tras recargar también permite consultar y cambiar la inscripción push, sin repetir la reserva. La confirmación inicial conserva su botón y no se muestra un segundo control al mismo tiempo. Cuatro pruebas cubren respuestas vacías 200/201/204, booleanos y clave pública, rechazos HTTP sin JSON y cuerpos truncados.
