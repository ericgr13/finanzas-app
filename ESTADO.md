# Estado del proyecto (15-12-2026)

## Hecho
- Primera versión: nómina por mes, resumen, gastos y redondeo ING.
- Inicio de sesión por email y datos guardados en la nube (Supabase), visibles en todos los dispositivos.
- Rediseño: modo claro/oscuro/automático, color principal elegible, pestañas arriba, categorías con emoji y color.
- Nuevo apartado Fijos (gastos fijos que pasan al mes siguiente) y añadir gastos eligiendo entre los últimos 7 días.
- Arreglos tras probar: meses visibles en modo claro, "Otro día" en el móvil, Nómina vacía, textos "null"/"false", filas alineadas, cifras legibles, media anual, Escape con calendario y la app siempre carga la versión nueva.
- Objetivos de ahorro, avisos de presupuesto y comparación con el mes anterior.
- Seguridad: la página solo carga archivos propios y no se pueden crear cuentas nuevas desde la app.
- Entrar con contraseña (además del email), y mensajes más claros cuando Supabase limita el envío de emails.
- App publicada en GitHub Pages: ericgr13.github.io/finanzas-app/
- Resuelto el bucle al entrar desde la app anclada en el iPhone: se entra con contraseña.

## Decisiones
- Sin frameworks: HTML, CSS y JavaScript puros. Funciona como app instalable y sin conexión (salvo en local).
- Todos los datos de un usuario van juntos en la nube; si no hay conexión se guardan y se suben después.
- Las cifras personales no van en el código; `contexto-personal.md` y `referencias/` no se suben a git.
- La clave de Supabase incluida es la pública (pensada para ir en la web); la protección depende de las reglas de acceso de la base de datos.
- En la app anclada del iPhone no se usa el enlace del email (se abre en Safari, que guarda la sesión aparte): se entra con contraseña. La contraseña se crea en Ajustes desde una sesión abierta en Safari.

## Falta / problemas abiertos
- Comprobar en Supabase que las reglas de acceso impiden ver datos de otros usuarios.
- Probar la sincronización con dos dispositivos a la vez (qué pasa si se edita en ambos sin conexión).
- Opcional: añadir `{{ .Token }}` a la plantilla del email en Supabase para recibir también un código de 6 dígitos.
