# Ruta de despliegue — tres días de trabajo

Objetivo: intentar desplegar conservando Supabase, sujeto a pruebas y capacidades del hosting. MariaDB queda como adaptación independiente.

## Day 1 — Stabilize and Secure

START: fuente original importada; Supabase activo en la última comprobación.

PROCESS: revisar avisos npm y actualizar dependencias compatibles en una rama; probar módulos; mejorar errores persistentes y reintento del catálogo.

OUTPUT: tests y builds aprobados; avisos críticos/altos resueltos o documentados; versión base recuperable.

## Day 2 — Validate Business Flows

START: compilación estable.

PROCESS: validar disponibilidad, colisiones, reservas, reprogramación, cancelación, cobro, ventas idempotentes, stock, comisiones, cierres y reportes; revisar logo, portada y móvil; probar permisos owner/admin/barber en entorno de pruebas.

OUTPUT: matriz de resultados y correcciones verificadas; datos de prueba identificados; privacidad comprobada.

## Day 3 — Deploy and Accept

START: flujos aprobados; plan, dominio y acceso al hosting confirmados.

PROCESS: desplegar en URL temporal HTTPS; comprobar reinicio de Node, sesiones, reservas e imágenes en móviles reales; verificar respaldo restaurable y rollback; conectar dominio tras aceptación.

OUTPUT: URL funcional, commit desplegado e instrucciones operativas. Si falla un criterio, conservar URL temporal y documentar bloqueo.

## Pendientes de infraestructura

- Plan exacto de Hostinger, capacidades Node.js y logs del intento fallido.
- Dominio de destino y responsable DNS.
- Cuentas de prueba de los tres roles.
- Respaldo restaurable de base, Auth y archivos; el código SQL no sustituye ese respaldo.

## Evidencia de partida

- Versión 2.0.0, fuente `0d4d83800282215c275b317b860a5a1107b00aa5`.
- Última comprobación local: 38/38 pruebas y build Hostinger aprobados.
- Última comprobación API: 17/17 aprobadas tras reactivación de Supabase.
- Auditoría npm previa: 8 paquetes señalados (1 crítico, 6 altos, 1 moderado); pendiente resolver y volver a medir.
- Resultados de esta sesión, sin garantía de disponibilidad futura.
