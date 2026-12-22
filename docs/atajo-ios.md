# Apuntar solos los pagos con Apple Pay

Cada vez que pagues con el iPhone, un atajo manda el pago a la app y te enseña una notificación como:

> 4,50 € en Bares · Te quedan 120 € de bares

Si te pasas del presupuesto, sale con ⚠️ delante. Si la app no conoce el comercio, el gasto queda **Por revisar**.

Los Bizums y las transferencias no pasan por Apple Pay: se siguen apuntando a mano con el botón **+**.

---

## 1. Preparar Supabase (solo una vez)

1. Entra en supabase.com → tu proyecto → **SQL Editor**.
2. Abre el archivo `supabase/atajo-apple-pay.sql` de este proyecto, copia todo su contenido, pégalo y pulsa **Run**.
3. Debe terminar sin errores en rojo.

## 2. Crear tu clave secreta (en la app)

1. Abre la app → **Ajustes** (arriba a la derecha) → apartado **Apple Pay (atajo del iPhone)**.
2. Pulsa **Crear clave**.
3. Sale una ventana con tres datos y un botón **Copiar** en cada uno:
   - **Clave secreta**
   - **Dirección (URL)**
   - **apikey**
4. Deja esa ventana abierta mientras haces el paso 3 (la clave **no se vuelve a mostrar**; si la pierdes, crea otra).

Hazlo desde el iPhone: así puedes copiar y pegar directamente en el atajo.

## 3. Crear el atajo en el iPhone

1. Abre la app **Atajos** → pestaña **Automatización** (abajo) → **+** (o **Nueva automatización**).
2. Elige **Transacción**.
3. En **Tarjetas**, marca las tarjetas que quieres que se apunten. Deja marcadas todas las categorías de comercio.
4. Elige **Ejecutar inmediatamente** y desactiva **Notificar al ejecutar**. Pulsa **Siguiente**.
5. Pulsa **Nueva automatización en blanco**.

Ahora añade estas tres acciones, en este orden:

### Acción 1: Obtener contenido de URL

1. Busca **Obtener contenido de URL** y añádela.
2. Toca **URL** y pega la **Dirección (URL)** que copiaste.
3. Toca la flecha **›** para ver más opciones:
   - **Método**: **POST**
   - **Cabeceras**: añade dos:
     - `apikey` → pega la **apikey**
     - `Content-Type` → `application/json`
   - **Cuerpo de la solicitud**: **JSON**. Añade cuatro campos, todos de tipo **Texto**:
     - `clave` → pega tu **Clave secreta**
     - `importe` → toca el campo, elige la variable **Entrada del atajo** y, al tocarla, cámbiala a **Importe**
     - `comercio` → **Entrada del atajo** → **Comercio**
     - `tarjeta` → **Entrada del atajo** → **Tarjeta o pase** (el nombre de la tarjeta)

### Acción 2: Obtener valor de diccionario

1. Busca **Obtener valor del diccionario** y añádela debajo.
2. Debe quedar así: *Obtener **Valor** para* `mensaje` *en **Contenido de URL***.

### Acción 3: Mostrar notificación

1. Busca **Mostrar notificación** y añádela debajo.
2. En el texto, pon la variable **Valor del diccionario**.

Pulsa **OK**. Ya está.

## 4. Probarlo

Paga algo pequeño con Apple Pay. En unos segundos debe salir la notificación. Al abrir la app verás el gasto en **Movimientos**, con la marca **📲 Apple Pay**.

Mensajes que puedes ver:

| Mensaje | Qué significa |
| --- | --- |
| `… · Te quedan X € de …` | Apuntado. Lo que te queda en esa categoría este mes. |
| `⚠️ … · Te has pasado X € de …` | Apuntado, pero te has pasado del presupuesto. |
| `… · Sin categoría: revísalo en la app` | Apuntado. Elige la categoría en **Por revisar**. |
| `Ya estaba apuntado · …` | El atajo mandó el mismo pago dos veces: no se duplica. |
| `⚠️ Clave incorrecta` | La clave del atajo no vale. Crea una nueva en Ajustes y pégala. |
| `⚠️ Demasiados…` | Se ha frenado por seguridad. Apunta ese pago a mano. |

---

## Ajustes que conviene hacer

En **Ajustes → Apple Pay**:

- **Tarjetas → cuenta**: escribe parte del nombre de la tarjeta (por ejemplo `ING`) y elige la cuenta. Si una tarjeta no está en la lista, el gasto sale de ING. Al escribir te sugiere las tarjetas que ya han llegado.
- **Comercios → categoría**: una palabra del comercio y su categoría (por ejemplo `mercadona` → Súper). No importan mayúsculas ni tildes.

Cuando revises un gasto en **Movimientos → Por revisar**, puedes marcar **Recordarlo** para que los próximos pagos en ese comercio ya lleguen con su categoría. Los demás pendientes del mismo comercio se arreglan a la vez.

También puedes tocar cualquier gasto con la marca 📲 para cambiarle la categoría.

## Si la clave se filtra

**Ajustes → Apple Pay → Cambiar la clave**. La anterior deja de funcionar al momento. Pega la nueva en el campo `clave` del atajo (acción 1).

Si quieres pararlo del todo: **Desactivar el atajo**.

## Bueno saber

- La clave secreta no está en el código ni en GitHub: solo la tienes tú en el atajo. Supabase guarda una huella que no sirve para sacarla.
- El atajo solo puede dejar pagos en una bandeja aparte. No puede ver ni cambiar el resto de tus datos.
- Los pagos se convierten en gastos al abrir la app (con sesión iniciada e internet). Hasta entonces esperan en la bandeja, y ya cuentan para el "te quedan" de la notificación.
- La fecha del gasto es la del pago, aunque abras la app días después.
- Si tienes activado el redondeo ING, los pagos que salen de ING también lo llevan.
