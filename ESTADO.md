# Estado del proyecto (15-12-2026)

## Hecho
- Primera versión: nómina por mes, resumen, gastos y redondeo ING.
- Inicio de sesión por email y datos guardados en la nube (Supabase), visibles en todos los dispositivos.
- Rediseño: modo claro/oscuro/automático, color principal elegible, categorías con emoji y color.
- Nuevo apartado Fijos (gastos fijos que pasan al mes siguiente) y añadir gastos eligiendo entre los últimos 7 días.
- Arreglos tras probar: meses visibles en modo claro, "Otro día" en el móvil, Nómina vacía, textos "null"/"false", filas alineadas, cifras legibles, media anual, Escape con calendario y la app siempre carga la versión nueva.
- Objetivos de ahorro, avisos de presupuesto y comparación con el mes anterior.
- Seguridad: la página solo carga archivos propios y no se pueden crear cuentas nuevas desde la app.
- Entrar con contraseña (además del email), y mensajes más claros cuando Supabase limita el envío de emails.
- App publicada en GitHub Pages: ericgr13.github.io/finanzas-app/
- Resuelto el bucle al entrar desde la app anclada en el iPhone: se entra con contraseña.
- Cuentas: cada una con nombre, emoji, tipo (gasto diario, recibos, ahorro u objetivo) y cuánto tiene. Ficha de cada cuenta con sus movimientos. Cada gasto indica de qué cuenta sale (por defecto ING; los gastos antiguos pasaron a ING).
- Ingresos: dinero que entra en una cuenta.
- Navegación nueva: barra fija abajo (Inicio, Movimientos, botón +, Cuentas, Plan); en ordenador, a la izquierda. Plan agrupa Nómina, Fijos y Objetivos. Ajustes arriba a la derecha. Punto rojo en Plan el día de cobro (Ajustes, por defecto el 4).
- Transferencias entre cuentas: desde el + y desde la ficha de cada cuenta. Tipo automático según las cuentas (Ahorro, Objetivo, Provisión de recibos, Retirada de ahorro, Traspaso), conceptos sugeridos (primero los más usados) y aviso si el origen queda en negativo. Se ven en Movimientos (con filtro Todos / Gastos / Ingresos / Transferencias) y en la ficha de las dos cuentas; se editan tocándolas y se borran.
- Fijos con provisión a un mes vista: cada fijo tiene día del cargo y cuenta (por defecto, la cuenta de tipo Recibos). Botón "Pagado" que lo resta de su cuenta (se puede desmarcar). En Plan → Fijos: lo apartado para los fijos del mes siguiente (con botón para hacer la transferencia ya rellenada) y si la cuenta de recibos cubre lo que falta por pagar este mes.
- Dinero libre para gastar = nómina − fijos del mes siguiente (provisión) − ahorro previsto − gastos variables. Se ve arriba en Movimientos y en Inicio, junto al estado de la provisión.
- La app se recarga sola cuando hay una versión nueva, también la anclada en el iPhone (si hay un formulario abierto, espera a la próxima vez que se abra).
- Inicio: tarjeta "Ahorrado este mes" (transferencias de ahorro y objetivo menos retiradas) frente a lo previsto en la nómina, con barra de progreso y retiradas en rojo.

## Decisiones
- Sin frameworks: HTML, CSS y JavaScript puros. Funciona como app instalable y sin conexión (salvo en local).
- Todos los datos de un usuario van juntos en la nube; si no hay conexión se guardan y se suben después.
- Las cifras personales no van en el código; `contexto-personal.md` y `referencias/` no se suben a git.
- La clave de Supabase incluida es la pública (pensada para ir en la web); la protección depende de las reglas de acceso de la base de datos.
- En la app anclada del iPhone no se usa el enlace del email (se abre en Safari, que guarda la sesión aparte): se entra con contraseña. La contraseña se crea en Ajustes desde una sesión abierta en Safari.
- Saldo de una cuenta = lo que tenía al empezar + ingresos − gastos + transferencias que llegan − las que salen. "Cuánto tienes ahora" ajusta el punto de partida sin tocar los movimientos.
- El saldo no resta el redondeo ING ni los gastos fijos del plan (solo los gastos apuntados).
- Las transferencias no cuentan como gasto (ni en presupuestos, ni en "lo que te queda", ni en el total del año). Su tipo se calcula con las cuentas, no se guarda.
- Si sacas dinero de una cuenta de ahorro u objetivo hacia una de gasto diario o de recibos, cuenta como Retirada de ahorro (tiene prioridad sobre Provisión de recibos).
- Al borrar una cuenta, sus movimientos pasan a ING (o a la primera cuenta). Las transferencias entre esa cuenta e ING se borran, porque irían de ING a ING.
- El botón + abre Gasto, Ingreso y Transferencia (todos activos).
- Sistema de dinero (decidido el 15-12-2026): el dinero de la cuenta de tipo Recibos (Imagin) paga los fijos del mes siguiente. Cubierto para el mes siguiente = saldo de esa cuenta a final de mes − fijos de este mes aún por pagar desde ella. Si no llega, la app dice cuánto pasar. Da igual cuándo se metió el dinero.
- Rutina mensual: al cobrar, transferencia ING → Imagin (botón "Pasar X € a Imagin" en Plan → Fijos); al cobrarse cada fijo, pulsar "Pagar". Para cuadrar Imagin una vez: primero marcar los fijos ya cobrados y después escribir su saldo real (si no, se restan dos veces).
- Un fijo pagado se guarda aparte (pagosFijos: fijo, mes, fecha, importe, cuenta) para que no se copie al mes siguiente. Resta del saldo de la cuenta, pero no cuenta dos veces en "gastado" (el fijo ya cuenta en el plan del mes).
- Los fijos antiguos no tienen día y se pagan desde la cuenta de recibos. Si no hay cuenta de tipo Recibos, se usa ING.

## Falta / problemas abiertos
- Comprobar en Supabase que las reglas de acceso impiden ver datos de otros usuarios.
- Probar la sincronización con dos dispositivos a la vez (qué pasa si se edita en ambos sin conexión).
- Comprobar en el iPhone que la recarga automática funciona con el próximo cambio.
- Rellenar contexto-personal.md (está vacío) o revisar con datos reales que provisión, dinero libre y saldos cuadran.
- Si hace falta: crear una cuenta de tipo Recibos, poner el día y la cuenta de cada fijo y ajustar el saldo de cada cuenta.
- Probar en el iPhone real la barra de abajo, el formulario de transferencias y la casilla "Está en negativo" (se probó en el ordenador con una pantalla del tamaño de un móvil).
- Los gastos y los ingresos todavía no se pueden editar (solo borrar); las transferencias sí.
- Opcional: añadir `{{ .Token }}` a la plantilla del email en Supabase para recibir también un código de 6 dígitos.
