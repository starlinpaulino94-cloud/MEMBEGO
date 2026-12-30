# Las 54 capturas sin ruta: qué no existe hoy

Revisión del 30 de diciembre de 2026. Son las capturas de `docs/rediseno/capturas/paneles/` que `DETALLE-EMPRESA-Y-ADMIN.md` no une a ninguna ruta. Cada una se miró y se comparó con el código de `claude/rediseno-fase-3` (7a147a93), sin abrir la app.

**No se programó nada.** Lo que falta se decide abajo, en "Preguntas para Starlin".

Este archivo está fuera de `docs/rediseno/` porque esa carpeta se reemplaza entera con cada paquete.

| Resultado | Capturas |
|---|---|
| Existe hoy: solo es rediseñarla | 18 |
| Existe en parte: algo de la captura falta | 17 |
| No existe | 18 |
| No es una función (`emp--moldes`, el muestrario de moldes) | 1 |

## Qué no existe

| # | Qué enseña la demo | Qué hay hoy | Capturas | Fase |
|---|---|---|---|---|
| 1 | **Mesas y reservas**: mesas, reservas y configuración | Nada en el sistema principal. `apps/restaurant` tiene mesas en otra base de datos | `emp--app_mesas`, `emp--ms_mesas`, `emp--ms_config`, `mos--app_mesas` | 4B |
| 2 | **Todos los pedidos de todas las empresas**, con filtros y Excel | Cada empresa ve los suyos en `/admin/pedidos-membego`. Administración no tiene esa lista. Tampoco existe el estado "En camino" | `adm--pedidos`, `adm--pedidos---exp` | 9 |
| 3 | **Reclamos de un pedido**: devolver el dinero, enviar otro producto o no procede | No hay reclamos de pedidos. Hay casos de soporte (`/superadmin/tickets`), disputas de visitas de Supply (`/superadmin/supply/visitas`) y el reembolso que hace la empresa | `adm--reclamo` | 9 |
| 4 | **Visitas de hoy**, con conteos, tiempo promedio y Revertir | No hay esa pantalla. El Resumen tiene el conteo del día y `/admin/registros` filtra por fecha. Revertir un canje existe por dentro, pero ningún botón lo usa: solo la conexión con otros sistemas. No hay tiempo promedio de visita | `emp--visitas`, `emp--visitas--ficha`, `mos--visitas`, `mos--visitas--ficha` | 6 y 10 |
| 5 | **Editar o eliminar** una caja o un movimiento de efectivo ya guardado | No se puede, a propósito: el registro de caja es permanente y solo se cierra | `emp--cj_cierre--ficha`, `emp--cj_movs--ficha`, `mos--cj_cierre--ficha`, `mos--cj_movs--ficha` | 8 y 10 |
| 6 | **Excel** de cierres de caja y de pedidos | El cierre solo se imprime. La lista de pedidos no se exporta ni filtra por origen o fechas | `emp--app_caja---cierre---exp`, `mos--pedidos---exp` | 8 y 10 |
| 7 | **Imprimir la factura de un pedido** desde el pedido | El pedido no tiene botón de imprimir. Lo cobrado en caja sí se imprime desde "Últimos cobros" | `mos--pedido---imp` | 10 |

## Qué existe a medias

| # | Pantalla | Ya existe en | Falta | Capturas | Fase |
|---|---|---|---|---|---|
| 8 | **Aplicaciones** | `/superadmin/capacidades` | Que la empresa las encienda ella misma. Hoy solo puede Administración | `emp--aplicaciones` | 8 |
| 9 | **Sistema** | Administradores en `/superadmin/usuarios`, actividad en `/superadmin/auditoria` | Los tres interruptores: aceptar empresas nuevas, entrega a domicilio y tarjeta en pedidos. La entrega a domicilio no existe en ningún sitio. Tampoco un rol de soporte con acceso limitado | `adm--sistema` | 9 |
| 10 | **Dinero y comisiones** | `/superadmin/facturacion` y `/superadmin/supply/finanzas` | Un solo porcentaje para todas. Hoy cada empresa tiene su propia regla (de fábrica: RD$100 por pedido, o el 8 % cuando el pago está verificado). "Marcar pagado" en un toque: hoy se registra el pago dentro de la cuenta | `adm--dinero` | 9 |
| 11 | **Categorías y portada** | Crear una categoría por su nombre. Cada empresa ordena sus propias tarjetas en `/admin/personalizacion/portada` | Editar, poner foto, ordenar y ocultar categorías. Ordenar o apagar desde Administración las tarjetas de todas las empresas | `adm--categorias`, `adm--categorias---cat` | 9 |
| 12 | **Nuevo acuerdo** | Acuerdos con proveedores en `/superadmin/supply/proveedores`: compra anticipada, pagar después y comisión | Los tres tipos con esos nombres, "Descuento patrocinado" con tope y la calculadora "Qué arriesgas" | `adm--acuerdo` | 9 |
| 13 | **Cobrar** | Caja: efectivo, transferencia y tarjeta, con cambio y referencia | Pago mixto y observaciones en la venta de mostrador. Mixto y observaciones solo existen al cobrar una orden | `emp--app_caja---pago` | 8 |
| 14 | **Cuadre del día** | "Mi cuadre del día": solo el mío y solo hoy | Elegir otro empleado, "Todos los empleados" u otro día. Tarjeta aparte: hoy suma en "Otro". El origen separa caja y panel, no mostrador, pedidos y membresías | `emp--app_caja---dia` | 8 |
| 15 | **Reporte de cierre** | Completo en la Caja, con impresión | El botón de Excel (punto 6) y la tarjeta aparte de "Otro" | `emp--app_caja---cierre` | 8 |
| 16 | **Vista previa de la factura** | 58 mm, 80 mm, Carta y A4 | Escribir el motivo de la reimpresión (hoy se guarda uno fijo) y el botón Compartir. La demo no trae A4 | `emp--app_caja---imp` | 8 |
| 17 | **Pedidos en el mostrador** | `/admin/pedidos-membego` | Entrada desde el menú del mostrador. El cajero ya entra por el panel; empleado y recepción necesitan un permiso. Además: filtros por origen y fecha, "Pedidos por origen", Imprimir y Escribirle | `mos--pedidos`, `mos--pedido` | 10 |
| 18 | **Cola de vehículos en el mostrador** | `/admin/app/carwash/cola` | Entrada desde el mostrador. Cajero, empleado y recepción no la abren sin un permiso | `mos--app_carwash`, `mos--app_carwash--vista-tabla` | 10 |
| 19 | **Mi acceso** | `/cuenta`: nombre, correo y contraseña | Foto del empleado, "Cambiada hace 2 meses" y cambiar la contraseña escribiendo la actual: hoy se cambia por la pantalla de recuperar. "Eliminar" en el nombre tampoco existe | `mos--micuenta`, `mos--micuenta--crear`, `mos--micuenta--ficha` | 10 |

## Qué existe completo

| Pantalla | Dónde está hoy | Capturas |
|---|---|---|
| Caja, abrir, cerrar y movimientos | `/empleado/caja`, todo en una página | `emp--app_caja`, `emp--app_caja---abrir`, `emp--app_caja---cerrar`, `emp--app_caja---efectivo` |
| Apertura y cierre, y Movimientos de efectivo | La misma página. La demo las separa en tres pestañas | `emp--cj_cierre`, `emp--cj_cierre--crear`, `emp--cj_movs`, `emp--cj_movs--crear` y las mismas cuatro de `mos--` |
| Tarjetas de portada | `/admin/personalizacion/portada` y `/portada/[id]`, hechas en la fase 2 | `emp--banners`, `emp--banner` |
| Ajustar, cobrar, cancelar y reembolsar un pedido | `/admin/pedidos-membego/[pedidoId]`. La entrada desde el mostrador es el punto 17 | `mos--pedido---ajuste`, `mos--pedido---cobro`, `mos--pedido---Cancelar-el-pedido`, `mos--pedido---reembolso` |

Al rediseñar la caja: `emp--app_caja---abrir` no enseña la **sucursal**, que hoy es obligatoria. Sí sale en `emp--cj_cierre--crear`, así que se conserva.

## Preguntas para Starlin

Ninguna detiene las fases 2 y 3. Cada una hace falta antes de su fase.

| # | Pregunta | Recomendación | Puntos | Antes de la fase |
|---|---|---|---|---|
| A | ¿Hacemos Mesas y reservas? | Responder primero las decisiones de `COMER-EN-EL-LOCAL.md` | 1 | 4B |
| B | ¿Hacemos "Visitas de hoy" con Revertir? | Sí, con motivo obligatorio y solo para quien tenga permiso. Sin tiempo promedio | 4 | 6 |
| C | ¿Se podrán editar o eliminar cajas, movimientos y visitas? | No. Son registros de dinero: se deja solo la consulta | 4, 5 | 6 |
| D | ¿La empresa enciende sus aplicaciones o lo sigue haciendo Administración? | Que la empresa las pida y Administración apruebe, si alguna se va a cobrar | 8 | 8 |
| E | ¿Completamos la caja: mixto en mostrador, cuadre de otros empleados y días, Excel, motivo y compartir? | Sí. El cuadre de otros, solo para dueño y gerente | 6, 13 a 16 | 8 |
| F | ¿Administración verá todos los pedidos y resolverá reclamos? | La lista, sí. Los reclamos necesitan antes una regla: quién devuelve el dinero y en qué plazo | 2, 3 | 9 |
| G | ¿Un solo porcentaje de comisión para todas o uno por empresa? | Uno por empresa, como hoy, con un valor general para las nuevas | 10 | 9 |
| H | ¿Hacemos los interruptores de Sistema y la entrega a domicilio? | Los otros dos, sí. La entrega a domicilio es un proyecto aparte | 9 | 9 |
| I | ¿Administración manejará categorías y el orden de la portada? | Sí | 11 | 9 |
| J | ¿Los tres acuerdos de la demo reemplazan a los de hoy? | No. Usar los de hoy con nombres más claros y sumar la calculadora | 12 | 9 |
| K | ¿Qué ve el mostrador: pedidos, cola, visitas, imprimir, foto y contraseña? | Pedidos, cola e imprimir, según el permiso de cada empleado. La foto puede esperar | 7, 17 a 19 | 10 |
