# Estructura para MariaDB/MySQL

Referencia del esquema Supabase inspeccionado el 17 de noviembre de 2026: 14 tablas públicas, 2 vistas y 33 funciones, incluidas las funciones de triggers.

`database/01_schema_mariadb.sql` contiene DROP TABLE: ejecutar únicamente en una base nueva y desechable. `database/03_views_mariadb.sql` adapta las vistas; `evidence/` documenta el esquema histórico.

No incluye semillas de producción, usuarios, contraseñas ni historial comercial. Faltan portar Auth, RPC, RLS, triggers de negocio y Storage. La importación no se ha probado sobre un servidor MariaDB real. Revisar precisión decimal, longitudes, collation, columnas calculadas y fechas antes de migrar.

El frontend sigue conectado a Supabase. Esta carpeta no es una segunda aplicación lista para desplegar.
