# Estado del proyecto (14-12-2026)

## Hecho hoy
- Primera versión: nómina por mes, resumen, gastos y redondeo ING.
- Inicio de sesión por email y datos guardados en la nube (Supabase), visibles en todos los dispositivos.
- Rediseño: modo claro/oscuro/automático, color principal elegible, pestañas arriba, categorías con emoji y color.
- Nuevo apartado Fijos (gastos fijos que pasan al mes siguiente) y añadir gastos eligiendo entre los últimos 7 días.
- Arreglos tras probar: meses visibles en modo claro, "Otro día" en el móvil, Nómina vacía, textos "null"/"false", filas alineadas, cifras legibles, media anual, Escape con calendario y la app siempre carga la versión nueva.

## Decisiones
- Sin frameworks: HTML, CSS y JavaScript puros. Funciona como app instalable y sin conexión (salvo en local).
- Todos los datos de un usuario van juntos en la nube; si no hay conexión se guardan y se suben después.
- Las cifras personales no van en el código; `contexto-personal.md` y `referencias/` no se suben a git.
- La clave de Supabase incluida es la pública (pensada para ir en la web); la protección depende de las reglas de acceso de la base de datos.

## Falta / problemas abiertos
- Comprobar en Supabase que las reglas de acceso impiden ver datos de otros usuarios.
- Probar la sincronización con dos dispositivos a la vez (qué pasa si se edita en ambos sin conexión).
- Publicar la app en una web para usarla desde el móvil fuera de casa.
