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
npm run audit:security
npm run audit:production
```

Comprobaciones optativas de API: `python3 tests/supabase-readonly.py`. Consultan el proyecto configurado en `lib/negocios/config.ts` sin crear registros. Requieren conexión y no son pruebas aisladas de CI.

## Despliegue y estructura

La vía del piloto es Sites/Workers con Supabase. `npm run build` genera el Worker y sus recursos. El flujo de publicación conserva el identificador de `.openai/hosting.json`, guarda una versión y publica su archivo verificado. No ejecutar migraciones como parte del build.

`npm run build:hostinger` conserva una comprobación adicional de compatibilidad Next.js/Node. No cambia el destino actual del piloto. La documentación histórica está en [README-HOSTINGER.md](README-HOSTINGER.md).

- `app/`: módulos de cliente, barbero y administración.
- `lib/`: validación y recuperación de ventas.
- `tests/`: pruebas y SQL de referencia.
- `database/migrations/` y `supabase/migrations/`: evolución PostgreSQL.
- `migration/mariadb/`: propuesta independiente de migración.
- [Ruta de tres días](docs/DEPLOYMENT-THREE-DAY-PLAN.md).
- [Estado de la ruta de piloto y dependencias](docs/PILOT-PROGRESS.md).

No subir contraseñas, tokens, registros de clientes, respaldos de producción ni archivos `.env`. La clave anónima del cliente requiere controles de acceso en el servidor.
