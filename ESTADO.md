# Estado del proyecto (22-12-2026)

## Rediseño "Grafito" (fases 1 a 5 publicadas el 22-12-2026)
- PENDIENTE la fase 6 (en referencias/diseno/PROMPT.md): Ajustes a pantalla completa con elección de icono por categoría, pantallas vacías, repaso en claro y oscuro en los tres tamaños, quitar el CSS que sobra y acortar este archivo.
- Fase 1 hecha: aspecto nuevo en toda la app (letra Geist, grises y un solo azul, oscuro por defecto, iconos de línea) e Inicio nuevo: mes en una hoja, marca del día de hoy, "al día", categorías por cercanía al límite y últimos gastos. Tocar una categoría filtra Gastos.
- Fase 2 hecha: añadir y editar un gasto en una hoja con teclado propio, categorías por uso, "ING con tarjeta" (con redondeo, si está activado) o "por Bizum", y borrar con "Deshacer".
- Fase 3 hecha: tarjeta "Te deben", total de cada día (solo mi parte), lupa (busca en todos los meses) y "Dividir" entre 2 y 10 o a mano, con lo cobrado a trozos (`cobradoImporte`, solo si falta algo por cobrar).
- Fase 4 hecha: "Te quedan" arrastra lo que sobró del mes anterior (calculado siempre al momento, no se guarda) y resta los redondeos de ING. La nómina de un mes no cuenta hasta repartirla: pantalla completa al tocar "Te quedan" o con el botón "Repartir la nómina de…", que sale si el mes no está empezado. Vuelve a Ajustes el "Redondeo de ING".
- Fase 4b hecha: la hoja del + tiene Gasto e Ingreso. Un ingreso a ING suma en "Te quedan" (y se arrastra al mes siguiente); a otra cuenta, no. No cuentan en categorías ni en el total del día. La pestaña Gastos se llama ahora Movimientos.
- Fase 5 hecha: "Cuadrar" (en Movimientos, sustituye al selector de mes en el mes en curso; el mes se cambia en Inicio) compara el saldo del banco con "Te quedan". Si falta, se añade el gasto (sin redondeo) o se guarda en "Otros"; si sobra, va al ajuste del mes (si no está empezado, al del último mes repartido). Solo se guarda el día en que cuadró, en este dispositivo.
- Inicio ya no enseña el desglose de la nómina ni los quesitos. El color de cada categoría se guarda, pero no se ve.
- La versión anterior está en la etiqueta "antes-de-grafito".

## Versión simple (la actual)
- "Para gastar" = nómina − ahorro − recibos + lo que sobró del mes anterior + ajuste (solo se ve si no es cero y no pasa al mes siguiente). En un mes sin repartir la nómina: solo lo que sobró. El primer mes repartido no arrastra nada.
- "Te quedan" = para gastar + ingresos a ING − gastos del mes pagados desde ING − sus redondeos. Los de otras cuentas (Imagin) no restan y salen en la lista con "no resta".
- Pantallas: Inicio, Movimientos (gastos e ingresos) y Ajustes (categorías con presupuesto, archivo, exportar e importar, Apple Pay, sesión y apariencia). El + abre un gasto o un ingreso.
- Gastos compartidos: las categorías y el mensaje del atajo cuentan solo mi parte. "Te quedan" resta el importe menos lo ya cobrado, en el mes del gasto. "Te deben" junta los pendientes de todos los meses.
- Al tocar un gasto se edita (importe, día, categoría, cuenta y nota) o se borra. En los de Apple Pay se puede además recordar la categoría para ese comercio.
- Oculto, con los datos guardados: cuentas, transferencias, saldos, nómina, fijos, objetivos, ahorro y resumen del año. Los fijos marcados como pagados no restan.
- El mensaje del atajo de Apple Pay ("Te quedan X € de…") también cuenta solo los gastos de ING.
- La versión anterior está en git con la etiqueta "version-completa". Lo que sigue describe esa versión; donde no coincida, manda este apartado.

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
- "Te quedan este mes" (única cifra, en Inicio y Movimientos) = nómina − ahorro (el real o el previsto, el mayor) − fijos del mes siguiente (o lo pasado a la cuenta de recibos, si es más) − gastos del mes. Ni los fijos de este mes ni los gastos pagados desde la cuenta de recibos restan: se pagaron con lo apartado de la nómina anterior. Si lo pagado desde esa cuenta supera lo que tenía al empezar el mes, sale un aviso y el exceso sí resta. Los ingresos directos a una cuenta de ahorro (promociones, intereses) cuentan en "Ahorrado este mes" pero no restan. Debajo, el detalle y la barra de lo gastado; en Inicio, al tocarla abre Movimientos.
- La app se recarga sola cuando hay una versión nueva, también la anclada en el iPhone (si hay un formulario abierto, espera a la próxima vez que se abra).
- Inicio: tarjeta "Ahorrado este mes" (transferencias de ahorro y objetivo menos retiradas) frente a lo previsto en la nómina, con barra de progreso y retiradas en rojo.
- Pagos con Apple Pay apuntados solos: un atajo del iPhone (automatización "Transacción") manda importe, comercio y tarjeta a Supabase; al abrir la app se convierten en gastos (cuenta según la tarjeta, categoría según palabras del comercio, nota = comercio, fecha del pago). El atajo enseña "4,50 € en Bares · Te quedan X € de bares" (⚠️ si te pasas). En Movimientos: marca 📲 Apple Pay y apartado "Por revisar" para los comercios no reconocidos. En Ajustes: clave (crear, cambiar, desactivar), tarjetas → cuenta y comercios → categoría. Guía: docs/atajo-ios.md.
- Ajustes → "Añadir gastos desde archivo": suma los gastos de un JSON a los que ya hay, crea las categorías y fijos que falten y no borra ni duplica (enseña un resumen antes). Formato en js/importar.js.
- Fijos con campo opcional "Hasta" (último mes): después dejan de copiarse solos. Los que llegan por archivo pueden empezar en un mes futuro ("desde").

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
- Apple Pay: el atajo llama a una función de Supabase (registrar_pago) que solo puede escribir en una bandeja aparte (atajo_pendientes) con un rol propio; no toca la tabla finanzas. La clave secreta no está en el código: se crea en Ajustes y en Supabase solo se guarda su huella. Límites: 30 claves incorrectas cada 10 min (en total) y 60 pagos por hora y usuario.
- La bandeja solo se vacía cuando los gastos ya están en la nube. Cada gasto automático lleva el n.º de la bandeja (ap_N), así que nunca se apunta dos veces. Si llega el mismo pago (importe, comercio y tarjeta) dos veces en 3 minutos, el segundo no se guarda.
- Para responder al atajo, la app publica en Supabase las reglas de comercios y lo que queda de cada presupuesto del mes; el atajo resta los pagos que aún están en la bandeja. Si no reconoce el comercio: "Sin categoría" y Por revisar. Tarjeta sin equivalencia: ING.
- Bizums y transferencias se siguen apuntando a mano con el +.

## Falta / problemas abiertos
- Apple Pay: ejecutar supabase/atajo-apple-pay.sql en Supabase, crear la clave en Ajustes y montar el atajo (docs/atajo-ios.md). Probar con un pago real, un pago repetido y una clave incorrecta. Comprobar que el nombre de tarjeta que manda el iPhone coincide con las equivalencias.
- Comprobar en Supabase que las reglas de acceso impiden ver datos de otros usuarios.
- Probar la sincronización con dos dispositivos a la vez (qué pasa si se edita en ambos sin conexión).
- Comprobar en el iPhone que la recarga automática funciona con el próximo cambio.
- Rellenar contexto-personal.md (está vacío) o revisar con datos reales que provisión, dinero libre y saldos cuadran.
- Si hace falta: crear una cuenta de tipo Recibos, poner el día y la cuenta de cada fijo y ajustar el saldo de cada cuenta.
- Probar en el iPhone real la barra de abajo, el formulario de transferencias y la casilla "Está en negativo" (se probó en el ordenador con una pantalla del tamaño de un móvil).
- Opcional: añadir `{{ .Token }}` a la plantilla del email en Supabase para recibir también un código de 6 dígitos.
