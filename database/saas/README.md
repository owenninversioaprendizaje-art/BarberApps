# Plan Citas y Plan Completo

El registro de negocios vive en `/negocios`. Cada tienda recibe una página en
`/b/<slug>` vinculada a Supabase Auth. Una cuenta puede tener distintos roles
en cada barbería. El piloto histórico continúa en sus rutas originales.

Para un ensayo, usar un proyecto de Supabase de pruebas con Auth por correo,
confirmación de correo y URL de retorno configurada para ese entorno. Configurar
su URL y clave pública en `lib/negocios/config.ts` antes de compilar. Aplicar
`001_negocios.sql` una vez desde el editor SQL del proyecto. La migración crea
tablas nuevas en el esquema privado barber_saas y tres RPC en public. Los
datos del piloto no se importan automáticamente.

Registrar dos propietarios en /negocios. Ambos negocios nacen en Citas.
La activación del plan Completo corresponde al operador autorizado, después
de verificar el contrato. Desde el editor SQL del entorno correcto:

```sql
update barber_saas.shops set plan = 'completo'
where slug = 'identificador-del-negocio' returning slug, plan;
```

Invitar al personal desde el panel. Compartir el enlace de invitación y pedir
al barbero que entre con la cuenta confirmada del correo invitado. La aplicación
usa hora de Honduras. El reporte diario y el cierre corresponden a ventas de
productos. Las comisiones se guardan con cada venta.

La prueba aislada ejecuta la migración en PostgreSQL en memoria. Instalar
@electric-sql/pglite en una carpeta temporal, definir PGLITE_MODULE con la ruta
absoluta a dist/index.js y ejecutar `node tests/saas-isolated.mjs`.
Antes de habilitar negocios reales, validar correo, renovación de sesión,
reservas y cierres desde teléfonos en el proyecto de pruebas y ensayar respaldo
y restauración. Mantener separado el histórico del piloto hasta contar con un
mapeo confirmado de propietarios, barberos y clientes.
