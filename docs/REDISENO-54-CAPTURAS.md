# Las 54 capturas sin ruta: qué no existe hoy

Revisión del 30 de diciembre de 2026. Son las capturas de `docs/rediseno/capturas/paneles/` que `DETALLE-EMPRESA-Y-ADMIN.md` no une a ninguna ruta. Cada una se miró y se comparó con el código de `claude/rediseno-fase-3` (7a147a93), sin abrir la app.

**No se programó nada.** Starlin ya decidió cada punto: ver "Decisiones de Starlin", abajo.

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

## Decisiones de Starlin (30 de diciembre de 2026)

Nada de esto se programa todavía. Cada punto se hace en su fase, con su plan aprobado antes. Lo que dice "pendiente" no se dibuja ni lleva un botón que no funcione. Estas decisiones mandan sobre lo que enseñe la demo.

### A. Mesas y reservas: sí (fase 4B)

- Las maneja Membego, en el sistema principal. Un restaurante usa Membego o `apps/restaurant`, nunca los dos.
- Se empieza sin adelanto para grupos grandes.
- Pedido de quien ya está en la mesa: sin comisión al principio. Si reservó o pidió antes de llegar: comisión normal.
- Tarjeta desde la mesa: solo cuando CardNET esté activo.

### B. Visitas de hoy: sí, con Revertir (fases 6 y 10)

- Motivo obligatorio, solo con permiso, y queda guardado quién lo hizo y cuándo.
- Al revertir, el uso vuelve al cliente una sola vez.
- Sin tiempo promedio.

### C. Editar o eliminar cajas, movimientos y visitas: no (fases 6, 8 y 10)

- Un error de caja se corrige con otro movimiento y su motivo. Una visita, con Revertir.
- No se copian de la demo los botones Editar y Eliminar en esas pantallas.

### D. Aplicaciones: la empresa la solicita y Administración aprueba (fase 8)

- Las que ya están encendidas siguen igual.

### E. Caja: sí a todo (fase 8)

- Pago mixto en mostrador, cuadre de otros empleados y otros días, tarjeta separada de "Otro", Excel, motivo de reimpresión y compartir.
- El cuadre de otros es solo para dueño y gerente.
- Se conservan la sucursal al abrir caja y el tamaño A4, aunque la demo no los enseñe.

### F. Pedidos y reclamos (fase 9)

- La lista de todos los pedidos: sí, con filtros y Excel.
- Reclamos: todavía no. Antes de la fase 9 hay que proponerle a Starlin la regla: quién responde primero, en qué plazo y quién devuelve el dinero.

### G. Comisión: una por empresa, más un valor general para las nuevas (fase 9)

- Cambiar el valor general no toca a las empresas que ya existen.

### H. Sistema (fase 9)

- Sí a "Aceptar empresas nuevas" y "Pago con tarjeta en pedidos". El de tarjeta no se puede encender si CardNET no está activo.
- Entrega a domicilio: es un proyecto aparte. No se dibuja en ningún sitio, tampoco al pagar (fase 4).
- Pendiente: el rol de soporte limitado.

### I. Categorías y portada: sí (fase 9)

- Administración puede editar, poner foto, ordenar y ocultar.
- Ocultar una categoría no borra sus productos ni los saca del buscador.

### J. Acuerdos: se quedan los de hoy (fase 9)

- Con nombres más claros y la calculadora "Qué arriesgas". No se cambian los acuerdos ya firmados.
- Pendiente: "Descuento patrocinado".

### K. Mostrador (fase 10)

- Pedidos, cola, visitas de hoy e imprimir la factura, según el permiso de cada empleado.
- No se le dan permisos nuevos a nadie automáticamente.
- La foto y el cambio de contraseña se quedan como están hoy.

### Por fase

| Fase | Decisiones |
|---|---|
| 4 | H: sin entrega a domicilio al pagar |
| 4B | A |
| 6 | B, C |
| 8 | C, D, E |
| 9 | F, G, H, I, J |
| 10 | B, C, K |

Pendiente, sin dibujar: reclamos de pedidos, rol de soporte limitado, "Descuento patrocinado" y entrega a domicilio.
