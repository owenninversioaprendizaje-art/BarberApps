# La BARberia — BarberApps

Reservas y gestión para barberías: cliente público, barbero y administración.

- `main`: línea de trabajo para mejoras y despliegue.
- `supabase-original-v2.0.0`: rama con la fuente original `0d4d83800282215c275b317b860a5a1107b00aa5`.
- `migration/mariadb/`: estructura para una futura adaptación; no incluye un backend MariaDB funcional ni datos privados.

La versión actual usa Supabase PostgreSQL, Auth, REST/RPC y Storage. Este repositorio conserva el código; no es un backup completo de base, Auth o archivos.

## Desarrollo y pruebas

Node.js >=22.13, npm y Linux para los scripts de Sites.

```bash
npm run install:ci
npm run dev
npm test
npm run build:hostinger
```

Comprobaciones optativas de API: `python3 tests/supabase-readonly.py`. Consultan el proyecto configurado en `app/page.tsx` y no son pruebas aisladas de CI.

## Despliegue y estructura

Consultar [README-HOSTINGER.md](README-HOSTINGER.md) y confirmar las capacidades del plan. La vía actual necesita Node.js y conserva Supabase.

- `app/`: módulos de cliente, barbero y administración.
- `lib/`: validación y recuperación de ventas.
- `tests/`: pruebas y SQL de referencia.
- `database/migrations/` y `supabase/migrations/`: evolución PostgreSQL.
- `migration/mariadb/`: propuesta independiente de migración.
- [Ruta de tres días](docs/DEPLOYMENT-THREE-DAY-PLAN.md).

No subir contraseñas, tokens, registros de clientes, respaldos de producción ni archivos `.env`. La clave anónima del cliente requiere controles de acceso en el servidor.
