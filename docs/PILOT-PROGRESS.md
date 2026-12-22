# Ruta del piloto — La BARberia

Actualización del 22 de diciembre de 2026, Honduras. Piloto original para una barbería, con Supabase y Sites/Workers.

## Bloque 1 — Código reproducible y dependencias

### Loop 1A — Compilación

- Restaurado `lib/negocios/config.ts`, compartido por los tres portales. Solo contiene URL y clave pública anónima, nunca claves privilegiadas.
- Corregido el contrato de parámetros RPC de `app/staff/booking-updates.tsx` para que acepte el cliente autenticado.
- GitHub aprobó el commit `dd7de87ba11fbd8e6c99aa65be249c2542e4ea1f`, ejecución `51158659087`.
- Conciliado el código operativo de la aplicación original. Las rutas de las demos SaaS no se incorporan a `main`. La rama `planes-barberias` conserva esa línea de trabajo.
- La prueba opcional `tests/supabase-readonly.py` ya lee la configuración en su ubicación actual.
- La versión visible proviene de `package.json`; esta entrega se identifica como `2.0.1-pilot.1`.
- Publicada en Sites 42, commit de fuente `80227370f77c5106ce05d56add695ad82fa597d9`. GitHub aprobó el bloque 1 en `56825aa751ee8630ed30f5f56889d08e5a5ee99a`, ejecución `51169241623`.

### Loop 1B — Dependencias

Actualizados Next y su configuración ESLint a 16.5.3; React, React DOM y RSC a 19.3.1; Vinext a 1.4.9; Vite a 8.4.5; plugin Cloudflare a 1.72.3; Wrangler a 4.177.0; Zod a 4.6.7 y Drizzle Kit a 0.31.11. El lockfile conserva las resoluciones efectivas de los paquetes transitivos.

No hay consumidores directos de Zod en `app`, `components`, `lib` ni `db` que dependan de contratos de Zod 3. La migración se valida con compilación y pruebas.

Se fija `fflate` 0.7.5 mediante `overrides` para corregir la versión 0.7.3 fijada por Satori. Es un cambio de parche. No se usa `npm audit fix --force` ni se retrocede Vinext o Drizzle para silenciar el auditor.

Auditoría posterior a las actualizaciones:

| Alcance | Críticos | Altos | Moderados |
| --- | --- | --- | --- |
| Dependencias de producción | 0 | 0 | 0 |
| Árbol completo, incluidas herramientas | 0 | 0 | 4 |

Excepción pendiente: Drizzle Kit carga `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` → esbuild 0.18.20. Un único aviso de origen, GHSA-67mh-4wv8-2f99, propaga cuatro entradas moderadas en npm. Afecta al servidor de desarrollo de esbuild. Este proyecto no inicia ese servidor; Drizzle Kit es una herramienta local, `db/schema.ts` no representa la base Supabase y `db:generate` no forma parte del runtime ni del despliegue. El Worker publicado se construye con versiones corregidas. Evitar exponer servidores de desarrollo. Revisar esta excepción cuando Drizzle retire el cargador antiguo. No considerar esos cuatro avisos corregidos.

El CI ahora bloquea avisos altos/críticos en el árbol completo y cualquier aviso moderado o superior en las dependencias de producción. Las librerías RSC, aunque figuren como herramientas de build, también se revisan por su presencia en el runtime generado.

### Verificación de la entrega

```bash
npm run install:ci
npm run audit:security
npm run audit:production
npm test
npm run build:hostinger
python3 tests/supabase-readonly.py
```

Las pruebas HTTP de `tests/rendered-html.test.mjs` ejecutan el Worker compilado en el runtime local de Cloudflare mediante `createTestHarness`; no importan un Worker con APIs de Cloudflare dentro del cargador Node. La prueba conserva las comprobaciones de idioma, manifiesto, versión y ausencia de paneles privados en la vista pública.

No se modifican registros comerciales en este bloque. Las comprobaciones en vivo se limitan a lecturas y rechazos de permisos anónimos.

## Avance del bloque 2 — Sesiones

Se incorpora el cliente oficial `@supabase/supabase-js` 2.121.0 para persistencia y renovación de tokens. `lib/staff-auth.ts` conserva una instancia por portal, con claves separadas para administrador y barbero. El cliente público continúa sin autenticación obligatoria.

`lib/staff-session.ts` fija una duración máxima recordada de siete días desde cada ingreso explícito; renovar el access token no reinicia ese plazo. El vencimiento, cierre de sesión y cambio de usuario limpian las listas privadas. El cierre se propaga entre pestañas mediante el SDK y los eventos de almacenamiento. Las restauraciones verifican el perfil contra el servidor antes de abrir el panel. Mientras el panel está visible, el perfil se comprueba cada minuto y al recuperar foco, visibilidad o conexión. Las operaciones continúan sujetas a los permisos del servidor.

El plazo de siete días se aplica en esta aplicación. No se ha cambiado la configuración global de tiempos de Supabase Auth ni se afirma una caducidad de servidor para un refresh token extraído fuera de la aplicación. Los access tokens mantienen su duración breve de Supabase. Revocar solo un refresh token no invalida instantáneamente un JWT ya emitido; desactivar el perfil del personal impide las operaciones protegidas por ese perfil. Sigue pendiente comprobar las reglas de sesión del servidor durante el cierre de seguridad del piloto.

Una conexión fallida no borra la sesión guardada. El SDK renueva al retornar del segundo plano; una revocación de acceso o falta de perfil válido bloquea el panel. No se guardan contraseñas. Las sesiones antiguas solo contenían un access token y necesitan un nuevo inicio de sesión una vez después de esta actualización.

La entrega de sesiones se identifica como `2.0.1-pilot.2`. Se agregan ocho pruebas de duración, separación de usuarios y portales, almacenamiento, renovación del SDK, revocación de refresh con access token vencido y cierre del dispositivo. Usan transporte simulado y no crean usuarios en producción.

Verificación local de sesiones: 47 pruebas aprobadas, compilación Vinext/Workers aprobada, compilación Next con TypeScript aprobada y controles de auditoría aprobados. Sigue pendiente la prueba autenticada de recarga, segundo plano y cierre entre pestañas en un dispositivo real.

El usuario identificó la cuenta del barbero para el piloto por canal privado. Una consulta de solo lectura confirmó que aún no existe en Auth y hay cero cuentas de barbero activas. Su creación debe ejecutarse desde una sesión del propietario mediante el flujo ya implementado. No se incluyen correos ni contraseñas del personal en este repositorio público. El cambio/recuperación de contraseña y la aceptación en dispositivos reales siguen pendientes; el bloque 2 no está cerrado.

## Siguientes bloques

| Bloque | Loops | Salida necesaria |
| --- | --- | --- |
| 2 | Cuentas y continuidad | Cuenta de Sergio, recuperación/cambio de contraseña y sesiones de hasta 7 días con cierre o revocación |
| 3 | Sincronización y cliente | Agendas automáticas, reintentos seguros y recuperación de cada ficha |
| 4 | PWA y push | Recuperación sin red, actualización segura y recepción en dispositivos reales |
| 5 | Calidad y operación | Responsive, permisos y conciliación de jornada comercial |
| 6 | Recuperación y piloto | Respaldo restaurado, rollback y jornada real aceptada |

## Publicación y recuperación de aplicación

Antes de publicar, conservar la versión vigente de Sites y su commit. Publicar solo el archivo generado a partir del código validado. Si fallan las verificaciones de los portales publicados, regresar a la versión anterior guardada. Esto recupera el código; no restaura ni modifica la base de datos.

La versión anterior a este bloque es Sites 41, commit `c09c66d8200040569d89a0a80da3ded45f14b24e`. No etiquetar esta entrega como producción general. El dominio, los permisos push y la instalación PWA siguen siendo los del piloto original.

## Referencias

- Auditoría original `Revision_Piloto_La_BARberia_2026-12-22.md`, conservada en los archivos del proyecto del propietario.
- `package.json`, `package-lock.json`, `.github/workflows/ci.yml`.
- https://developers.cloudflare.com/workers/wrangler/api/
- https://zod.dev/v4/changelog
- https://github.com/vercel/next.js/releases/tag/v16.5.3
- https://github.com/advisories/GHSA-67mh-4wv8-2f99
