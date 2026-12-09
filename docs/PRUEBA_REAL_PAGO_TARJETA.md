# Guion de la prueba real: pago con tarjeta, comprobante y conciliación

Para hacerla una sola vez, en orden, con CardNET real (o de certificación), un teléfono y una impresora térmica.
Complementa la sección 6 de `docs/PILOT_FIELD_TEST.md` e incluye lo que se añadió después (cambio de plan,
renovación, permisos). Diseño y decisiones: `docs/PAGO_TARJETA_COMPROBANTE.md`.

Tiempo estimado: 90 minutos. Importe sugerido: RD$ 500 (cada pago es dinero real; se pueden anular después con CardNET).

## 0 · Antes de empezar (una persona técnica, 20 min)

| # | Qué | Cómo se sabe que está bien |
|---|---|---|
| 0.1 | Las migraciones `20261067` a `20261070` están aplicadas en la base que se va a usar | `npx prisma migrate status` no lista pendientes |
| 0.2 | Variables de CardNET y `CRON_SECRET` puestas en el despliegue | la capacidad `PAGO_CARDNET` está encendida en la empresa de prueba |
| 0.3 | La empresa de prueba **no es de práctica** (`esDemo` falso) y tiene una sucursal | `/admin/sucursales` la lista |
| 0.4 | Planes: «Básico» RD$ 500 y «Mayor» (más caro) | `/admin/planes` |
| 0.5 | Cinco usuarios: **cliente** (con teléfono y la app instalada), **administrador**, **cajero**, **empleado** (rol Empleado) y una segunda cuenta de cliente para el negativo 5.6 | cada uno entra a su pantalla |
| 0.6 | Impresora térmica probada con un ticket cualquiera, y papel Carta | imprime sin cortes |
| 0.7 | Línea base: abrir `/admin/conciliacion` y anotar qué dice **antes** | captura de pantalla |

Si hay pagos con tarjeta anteriores en esa base, correr antes el SQL de solo lectura
`scripts/diagnostico-pagos-con-tarjeta.sql` y anotar el resultado: así se distingue lo viejo de lo que dejen estas pruebas.

## 1 · El pago desde la app (cliente, teléfono)

| # | Acción | Resultado esperado |
|---|---|---|
| 1.1 | Comprar el plan «Básico» con la tarjeta de prueba dentro de la app | Membresía activa en pocos segundos |
| 1.2 | «Mis pagos» → abrir ese pago | «Tarjeta … (en la app)», **Recibo Nº**, autorización. Nunca el número completo de la tarjeta |
| 1.3 | «Ver / imprimir comprobante» | Se abre en el navegador del teléfono el comprobante completo; guardar PDF |
| 1.4 | «Compartir recibo» (WhatsApp o correo) | Llega el texto con el mismo Nº de ticket |
| 1.5 | Anotar: hora, importe, autorización, últimos 4 | Se usarán para cuadrar con el banco |

## 2 · Lo mismo desde la web (3DS)

| # | Acción | Resultado esperado |
|---|---|---|
| 2.1 | Con **otro plan o tras vencer** la anterior, pagar desde el navegador | Igual, con «(en la web)» |
| 2.2 | `/cliente/pagos` → comprobante → imprimir | Sale solo el comprobante, en una página Carta |

## 3 · Casos que rompen cosas (cliente)

| # | Acción | Resultado esperado |
|---|---|---|
| 3.1 | Pagar y **cerrar la app o pulsar «Atrás»** justo al confirmar; volver a abrirla | Un solo cobro, una sola membresía, **un solo comprobante** |
| 3.2 | Tarjeta rechazada (si CardNET da una de prueba) | Mensaje claro, ninguna membresía activa, ningún comprobante |
| 3.3 | Pagar dos veces seguidas por doble toque | Un solo cobro |

## 4 · El personal (cajero, administrador, empleado)

| # | Quién | Acción | Resultado esperado |
|---|---|---|---|
| 4.1 | Cajero | Abrir caja; `/empleado/caja` → «Cobros con tarjeta en línea de hoy» | Aparece el pago de 1.1 con cliente, plan, ticket y autorización. **El efectivo esperado no cambió** |
| 4.2 | Cajero | **Imprimir** ese comprobante en térmica (58 y 80 mm) y en Carta | «Tarjeta VISA ••••NNNN (en la app)» y «Aut. …» |
| 4.3 | **Empleado** | Mismo `/empleado/caja` | Solo el **resumen** (cuántos, cuánto, canal). **Sin** cliente, plan, ticket ni autorización ni botón imprimir |
| 4.4 | Empleado | «Mi cuadre del día» | Mismo resumen, sin detalle |
| 4.5 | Administrador | Darle «Comprobantes» al empleado en Permisos; que recargue | Ahora sí ve el detalle (sin cerrar sesión) |
| 4.6 | Cajero | «Mi cuadre del día» y **cierre de caja**; imprimir | Sección «Cobros en línea (tarjeta)» aparte; **no suma** al efectivo; el arqueo cuadra |
| 4.7 | Administrador | `/admin/facturas` → «Pagos con tarjeta»; `/admin/registros` | El pago está; Registros tiene el subtotal «Tarjeta» |
| 4.8 | Administrador | `/admin/reportes/finanzas` del día | «Total cobrado» = RD$ 500 (**no** 1,000); Tarjeta en el desglose |
| 4.9 | Administrador | Ficha del cliente → pagos con tarjeta → reimprimir | Sale el mismo ticket |

## 5 · Conciliación y fallos a propósito (administrador)

| # | Acción | Resultado esperado |
|---|---|---|
| 5.1 | `/admin/conciliacion` después de los pagos | Compararlo con la línea base 0.7: **no hay** «cobros sin transacción» nuevos |
| 5.2 | Forzar un fallo: pagar con una membresía que se cancele a mitad (o pedir a quien programa que falle la entrega de un cobro de prueba) | El caso aparece como «Pagos cobrados con entrega pendiente» |
| 5.3 | «Reintentar entrega» sin corregir la causa | Falla **con el motivo** y sin recobrar |
| 5.4 | Corregir la causa y reintentar | El cliente recibe su producto, queda el comprobante, el caso desaparece |
| 5.5 | «Marcar entregada» en un caso de producto ya activo | Pide nota, enseña cuánto tardó la activación; queda en la bitácora |
| 5.6 | Con la **segunda cuenta de cliente**, abrir el comprobante de otra persona (pegar su enlace) | No se abre |

## 6 · Cambio de plan con tarjeta (cliente + administrador)

| # | Acción | Resultado esperado |
|---|---|---|
| 6.1 | Con la membresía activa, pedir el plan «Mayor» y pagar la **diferencia** con tarjeta | El importe es la diferencia prorrateada, no el plan completo |
| 6.2 | Al aprobarse | El plan cambia **solo**; llega el aviso al cliente; en el libro sale «Cambio a Plan Mayor» |
| 6.3 | Repetir: pedir otro cambio, empezar a pagar y, antes de terminar, cambiar el pedido a otro plan | No se aplica a ciegas: queda un caso «cambio de plan pagado» para una persona |

## 7 · Renovación automática (si se guardó la tarjeta)

| # | Acción | Resultado esperado |
|---|---|---|
| 7.1 | Activar «guardar para renovar» y acercar el vencimiento a menos de un día (administrador, en la base de prueba) | — |
| 7.2 | Esperar al cron de renovación o dispararlo con el secreto | Un cobro, membresía extendida, comprobante «Renovación … ••••NNNN (renovación automática)» |
| 7.3 | Repetir el disparo | **No** cobra otra vez |

## 8 · Al día siguiente

| # | Acción | Resultado esperado |
|---|---|---|
| 8.1 | Dejar un caso sin resolver de 5.2 hasta ≈ 08:30 hora local | Los administradores reciben **un** aviso «Pagos con tarjeta sin entregar» |
| 8.2 | Esperar otra pasada del cron | El aviso **no** se repite el mismo día |
| 8.3 | Caja de ayer sin cerrar: «Abrir caja» desde la conciliación | Lleva a **esa** caja |

## 9 · Cuadre con el banco (la prueba que importa)

1. Sumar los importes anotados en 1.5, 2, 6 y 7.
2. Comparar con el reporte de CardNET o el extracto: **mismo total, mismas autorizaciones**.
3. Comparar con `/admin/reportes/finanzas`, con el cuadre del cajero y con Comprobantes. Los cuatro deben dar lo mismo.

## Si algo sale mal

- **No corregir a mano en la base.** Un error de dinero se corrige con un asiento (`ADJUSTMENT`) desde el superadmin, con motivo.
- Anotar en cada fila ✅ o ❌, hora, dispositivo y captura. Los ❌ de las filas 1, 3.1, 4.1, 4.2, 4.6, 4.8 y 9 **bloquean** salir a producción.
- Un pago aprobado en CardNET sin membresía ni caso en Conciliación es un **error grave**: avisar de inmediato con la autorización.

## Después de la prueba

1. Anular en CardNET los pagos de prueba que no deban quedar.
2. Si todo pasó: decidir si se generan los comprobantes anteriores desde Conciliación («Generar los N comprobantes»).
3. Rotar la contraseña de la base de datos de Supabase si aún no se hizo.
