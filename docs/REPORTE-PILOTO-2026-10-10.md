# Estado general y preparación para el piloto

**Barbería PWA Piloto · 10 de octubre de 2026 · Entrega de interfaz 1.9.2**  
**Ingeniero Owenn Chavarria**

## Dictamen

El proyecto tiene una base funcional amplia y alojamiento privado activo. No está certificado para una operación premium sin supervisión ni para una apertura pública comercial. Puede continuar en pruebas controladas; antes de una jornada con clientes reales deben resolverse los bloqueos de datos y cobros indicados abajo y comprobarse el recorrido con cuentas reales.

La revisión encontró errores, además de confirmar funciones correctas. No es posible garantizar ausencia total de errores mediante una revisión de código y pruebas aisladas. Este informe distingue funciones implementadas, evidencias obtenidas y verificaciones pendientes.

Se trabajó sobre la aplicación original, conservando su identidad visual y firma. La demo separada no se modificó.

## 1. Qué tenemos

| Área | Implementado | Lo que falta comprobar o completar |
|---|---|---|
| Cliente | Catálogo, barbero, fecha, disponibilidad real, duración, bloqueo de cruces, código de confirmación | Recorrido completo en teléfonos; protección contra reservas abusivas; impedir que una reserva anónima cambie nombres existentes |
| Agenda administrativa | Consulta, búsqueda, edición, reprogramación, cancelación con motivo y registro presencial | Validación integral con propietario real; concurrencia entre dos dispositivos |
| Servicios | Alta, edición de nombre, precio y duración, activación, desactivación y borrado | Instalar corrección del borrado cuando existen citas relacionadas |
| Barberos y horarios | Equipo, jornadas semanales, descansos y bloqueos, vinculación de cuenta Auth | Confirmar cuenta de barbero vinculada y comisión configurada en la base real |
| Módulo barbero | Agenda propia, reprogramación, estados, venta de productos, vendedor y comisión histórica | Prueba de inicio de sesión y permisos con una cuenta real; no basta con crear el barbero en el catálogo |
| Clientes | Directorio, buscador, visitas, última atención e ingresos de servicios | Aceptación con registros reales; estrategia de paginación del servidor para volúmenes grandes |
| Productos e inventario | Catálogo, costo, precio, existencias, activación, borrado y venta transaccional | Reintentos seguros del administrador; ajustes con historial, devoluciones y anulaciones comerciales |
| Cobros | Método de pago y descuento al completar cita | Política de correcciones de pagos y de citas cobradas; no existe una pasarela de cobro en línea |
| Caja y cierres | Totales de servicios/productos, desglose por método, notas, historial y recálculo | Conciliación operativa con dinero real y reglas de cierre; no hay una caja contable completa con apertura, gastos y arqueo |
| Reportes | Período, días, servicios, barberos, productos y métodos de pago | Aceptación contra ventas reales; exportación contable y reportes comerciales adicionales no están incluidos |
| Comisiones | Porcentaje por barbero, vendedor identificado, importe histórico por venta | Liquidación, registro de pago y conciliación de comisiones |
| Configuración | Información de negocio, apariencia y preferencias de reserva | Completar identidad, contacto y políticas definitivas del establecimiento piloto |
| PWA | Manifest, Service Worker, ruta /app y versión visible | Instalación/actualización en Android e iPhone; la operación depende de internet |

Los horarios semanales implementados son del negocio; no equivalen a un calendario semanal independiente completo por cada barbero. Los bloqueos permiten gestionar excepciones.

## 2. Correcciones de interfaz de esta entrega

- Ocho paneles administrativos exclusivos: Agenda, Servicios, Barberos y horarios, Clientes, Productos y ventas, Caja y cierres, Reportes y Configuración. Antes, cuatro módulos quedaban fuera de las pestañas y aparecían debajo de cualquier apartado.
- Formularios y diálogos colocados dentro del panel correspondiente. Jornadas y accesos se agrupan con el equipo. Se elimina la salida duplicada y se compacta la cabecera administrativa.
- Reportes: al cambiar fechas o fallar la consulta no se presentan datos anteriores ni ceros que parezcan resultados válidos. Se ignoran respuestas de solicitudes anteriores. Se valida el rango y se identifica el período consultado.
- El directorio de clientes y el inventario leen todas las páginas con orden estable. Los listados ya no dependen del límite implícito de una sola respuesta. Continúan cargándose en memoria: no sustituye la paginación visual del servidor para bases grandes.
- El recordatorio preparado en WhatsApp utiliza fecha y hora de la cita. Se elimina la frase fija «en 15 minutos». Abrir WhatsApp no acredita envío ni entrega; los recordatorios automáticos siguen pendientes.
- Se conserva la firma Ingeniero Owenn Chavarria y se actualiza la identificación a 1.9.2.

## 3. Qué se comprobó

| Verificación | Resultado | Alcance real |
|---|---|---|
| Compilación de producción | Correcta | Ambas rutas / y /app; no equivale a prueba interactiva |
| Pruebas de aplicación | 29 aprobadas | Renderizado, separación de paneles, acceso por rol en interfaz, validadores, paginación, estados de reporte y componentes |
| Base PostgreSQL aislada | 56 comprobaciones aprobadas | Migraciones históricas y correcciones nuevas; roles y auth.uid simulados |
| Defectos reproducidos | 3 | Borrado relacionado, reintento de venta administrativa y modificación anónima de nombre |
| Supabase real, lectura | 16/16 comprobaciones correctas | Salud Auth, catálogo, configuración, disponibilidad y acceso anónimo |
| TypeScript completo | Pendiente: 3 errores | Declaraciones del scaffold Cloudflare: cloudflare:workers, Fetcher y D1Database; no aparecieron errores TypeScript de los módulos de negocio en esa ejecución |
| Navegador interactivo y móvil actual | No realizado | La herramienta de navegador requerida no estuvo disponible en esta sesión |
| Auth de propietario/barbero real | No realizado en esta revisión | No se dispuso de una sesión real para probar escrituras desde la interfaz |

**Consulta real del 10 de octubre:** 6 servicios activos, 1 barbero activo y 15 horarios devueltos para el servicio/barbero consultado el 12 de octubre. No se copiaron datos privados al informe. Ocho tablas/vistas privadas devolvieron cero filas al consultar anónimamente; perfil, agenda privada y reporte rechazaron acceso anónimo con 401/42501. Esto comprueba esas rutas, no la totalidad de posibles configuraciones del servidor.

**Ejemplos con valores en aislamiento:**

- Dos productos a L80: venta L160, existencias 5 → 3.
- Comisión 10 %: L16. Cambiar después precio o porcentaje mantiene el histórico.
- Servicio L150, descuento L20: cobro L130.
- Reporte de servicios L130 + productos L160: L290, consistente con métodos de pago y suma diaria.
- Reserva de 45 minutos: una hora que se superpone se rechaza y desaparece de disponibilidad.
- Barbero distinto no consulta ni reprograma la cita ajena; no modifica comisiones, precios ni realiza cierres.
- Cuenta desactivada no obtiene perfil ni agenda.
- Repetición de venta con identificador estable conserva una sola venta; se comprobó para barbero y para la nueva función administrativa preparada.

No hubo escrituras en Supabase real. Las pruebas aisladas no acreditan concurrencia multisesión, estado idéntico de la base instalada ni entrega real de mensajes.

## 4. Errores de base y estado de las soluciones

| Prioridad | Hallazgo confirmado | Solución y estado |
|---|---|---|
| Alta, antes de cobrar en piloto | La venta administrativa actual no conserva un identificador de solicitud. Reenviar después de una respuesta perdida crea otra venta y descuenta inventario otra vez | Nueva RPC record_admin_product_sale preparada y probada. Falta instalar SQL y conectar el formulario con un identificador persistente por venta. La interfaz 1.9.2 todavía utiliza la función anterior |
| Alta, antes de apertura pública | Reservar con un teléfono existente sobrescribe el nombre del cliente sin verificar identidad | SQL preparado preserva el nombre existente. No está instalado en producción |
| Media, funcionalidad prometida | Borrar un servicio con citas falla: SET NULL de la relación activa un trigger que intenta buscar el servicio | SQL preparado permite borrar y conserva nombre, duración y precio históricos. No está instalado en producción. Hasta entonces puede desactivarse el servicio |

Archivo preparado: `database/migrations/barbershop_pilot_hardening_v1.sql`.

La migración no elimina registros ni cambia roles existentes. Se probó también su segunda ejecución, conservando las ventas. **Instalarla por sí sola no activa los reintentos seguros en el formulario administrativo**: esa integración es el siguiente cambio de aplicación después de confirmar la instalación.

La corrección anterior `public_booking_validation_v2` fue confirmada por el usuario como instalada. No debe seguir figurando como pendiente. En esta revisión se probó otra vez su comportamiento en aislamiento; no se inspeccionó directamente la definición de las funciones de la base real.

## 5. Condiciones para dar luz verde al piloto premium

1. Instalar la nueva migración y conectar el formulario de venta administrativa a la RPC segura. Probar reintento con respuesta perdida y recarga de página.
2. Confirmar propietario y una cuenta de barbero activa vinculada, con porcentaje acordado. Iniciar sesión con ambas y verificar que el barbero solo vea sus citas y ventas propias.
3. Ejecutar una jornada de aceptación: reserva web, reprogramación, cancelación, cliente presencial, cobro con descuento, venta y comisión, inventario y cierre. Comparar cada total con una hoja de control.
4. Hacer pruebas simultáneas desde dos dispositivos sobre la misma hora y sobre la última unidad de un producto.
5. Probar Android e iPhone: tamaños de pantalla, teclado, tablas, formularios, instalación PWA, actualización, cierre de sesión y pérdida/recuperación de red. Las reglas CSS adaptables están presentes; no se certificó su resultado visual en esta revisión.
6. Verificar respaldo y restauración de Supabase, procedimiento de recuperación y persona responsable del soporte. No se pudo verificar el plan de respaldos ni ejecutar una restauración.
7. Completar los datos reales de la barbería, aviso de privacidad y políticas de cancelación. Configurar el acceso al piloto: actualmente Sites permite solo al propietario y no tiene visitantes externos autorizados.

Aceptar el piloto requiere evidencia de estos pasos, no solamente una compilación correcta. Un dominio propio puede mejorar la presentación comercial, pero no es necesario para ejecutar la PWA. No se necesita un ejecutable de Windows; sí acceso HTTPS y conectividad.

## 6. Antes de comercializar ampliamente

- Protección de reservas públicas contra automatización y abuso; verificación de teléfono según el modelo de negocio. La clave pública del navegador no proporciona esa protección.
- Revisar la separación de columnas públicas del catálogo de barberos: el esquema histórico permite leer filas activas de esa tabla y contiene una columna de teléfono. Que la interfaz solicite solo nombre y color no constituye una protección de las demás columnas. No se consultaron teléfonos reales; debe decidirse qué contacto es público y restringir el resto antes de abrir el sitio.
- Recuperación de contraseña, renovación de sesión y experiencia ante expiración. Actualmente la sesión se mantiene en memoria y se cierra al expirar; recargar exige entrar otra vez.
- Manejo de actualizaciones PWA durante formularios abiertos: el cambio de controlador puede recargar la página y perder datos sin guardar.
- Monitorización de errores y disponibilidad, pruebas de carga y auditoría de dependencias. No se realizó un análisis de penetración ni un escaneo completo de vulnerabilidades.
- Devoluciones, anulaciones y ajustes de inventario con trazabilidad; liquidación de comisiones y reglas de corrección de cobros.
- Revisión contable de reportes: servicios se imputan a la fecha de la cita, productos a la fecha local de venta. No equivalen necesariamente a caja por fecha efectiva de cobro. Recalcular un cierre puede cambiar importes históricos.
- Resolver los errores de tipos Cloudflare y separar progresivamente el archivo principal de interfaz en componentes de cada módulo. La compilación de producción pasa, pero el chequeo global de tipos aún no está limpio.
- Para vender como plataforma de varias barberías: diseñar aislamiento por negocio, usuarios y configuración por establecimiento, aprovisionamiento y soporte. La aplicación actual trabaja con una barbería y configuración global; no debe presentarse como SaaS multiempresa listo.

## 7. Tecnología y continuidad técnica

Interfaz en TypeScript y React, estructura HTML/JSX y CSS; compilación con Vite/Vinext, alojamiento Sites/Cloudflare Workers. Supabase aporta PostgreSQL, Auth, RLS y funciones SQL para operaciones transaccionales. La aplicación usa fetch para Auth/REST/RPC. Manifest y Service Worker aportan la base instalable de la PWA. No se utiliza D1 ni R2 para los datos del negocio.

Ubicaciones principales:

- `app/page.tsx`: aplicación pública y panel administrativo.
- `app/staff/barber-panel.tsx`: operaciones del barbero.
- `app/staff/admin-staff-settings.tsx`: vinculación y comisiones.
- `lib/business-validation.ts`: validaciones y lectura paginada.
- `database/migrations/`: correcciones SQL entregables.
- `tests/fixtures/sql/`: scripts históricos exclusivamente para pruebas aisladas. El esquema maestro es destructivo; no ejecutarlo sobre la base real.
- `tests/supabase-readonly.py`: comprobación real de lectura, sin crear registros.
- `tests/database-isolated.mjs`: pruebas PostgreSQL en memoria y reproducción explícita de defectos.
- `tests/admin-panels.test.mjs`: ocho paneles exclusivos y estados de reporte mediante fixtures de renderizado; no contiene un acceso de prueba publicado.

Reproducción: compilar con el helper de Sites o `npm run build`; ejecutar `node --test --test-concurrency=1 tests/*.test.mjs`; ejecutar `python tests/supabase-readonly.py`. Para la base aislada, instalar PGlite en un directorio de pruebas, definir `PGLITE_MODULE` con su ruta absoluta y ejecutar `node tests/database-isolated.mjs`. Ese script no admite una URL de producción.

## 8. Siguiente paso concreto

Ejecutar únicamente `barbershop_pilot_hardening_v1.sql` completo en Supabase → SQL Editor. Debe devolver `pilot_hardening_v1_completed`. Después se conecta y verifica la venta administrativa con reintentos seguros, se prueba la cuenta real del barbero y se programa la jornada de aceptación del piloto.

No hay una fecha de lanzamiento comprometida: depende de esos resultados, del acceso a las cuentas y de la validación en los dispositivos reales.
