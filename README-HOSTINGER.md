# La BARberia — instalación en Hostinger

Este paquete contiene la aplicación completa y se conecta directamente con la
base de datos existente en Supabase. No hay que importar una base de datos ni
copiar información de clientes.

## Requisitos

- Un plan Hostinger con aplicaciones Node.js: Business/Unlimited, Cloud o VPS.
- Node.js 22.x.
- Un dominio o subdominio destinado a la barbería.

Un plan compartido básico sin soporte para Node.js no puede ejecutar esta
aplicación. En ese caso se debe actualizar el plan o utilizar un VPS.

## Instalación desde hPanel

1. En Hostinger, abrir **Websites** y seleccionar **Create site / Add website**.
2. Elegir **Web App** y después **Upload your files**.
3. Subir el archivo ZIP recibido, sin descomprimirlo previamente.
4. Seleccionar el framework **Next.js** y Node.js **22.x**.
5. Configurar estos comandos:

   - Instalación: `npm ci`
   - Compilación: `npm run build:hostinger`
   - Inicio: `npm run start:hostinger`

6. No agregar un puerto fijo. El servidor utiliza automáticamente la variable
   `PORT` asignada por Hostinger y escucha en todas las interfaces permitidas.
7. Iniciar el despliegue y esperar a que el estado cambie a **Running**.
8. Abrir la URL temporal, probar una consulta de horarios y luego conectar el
   dominio definitivo.

## Después de publicar

1. Entrar en **Administración → Configuración**.
2. Subir el logo y la portada reales de la barbería.
3. Confirmar nombre, dirección, WhatsApp, colores, horarios y tolerancia.
4. Vincular la cuenta individual del barbero.
5. Probar una reserva con datos de prueba y cancelarla desde la agenda.

## Datos y seguridad

- Supabase continúa almacenando reservas, clientes, productos y ventas.
- El archivo no contiene contraseñas de administradores ni del barbero.
- La clave pública incluida es una clave anónima diseñada para ejecutarse en el
  navegador; las políticas de Supabase restringen las operaciones privadas.
- No se debe cambiar el proyecto de Supabase sin migrar también sus tablas,
  funciones, políticas y almacenamiento.

## Comprobación local opcional

Con Node.js 22 instalado:

```bash
npm ci
npm run build:hostinger
npm run start:hostinger
```

Después abrir `http://localhost:3000`.

## Recuperación

Mientras se comprueba el nuevo hosting, conviene conservar activa la versión
anterior. El cambio de dominio o DNS debe hacerse únicamente cuando la URL
temporal de Hostinger haya superado las pruebas de reserva y acceso privado.
