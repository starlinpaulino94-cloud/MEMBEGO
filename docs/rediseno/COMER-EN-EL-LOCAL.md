# Comer en el local, reservas y vitrinas

Idea de Starlin del 29 de diciembre de 2026. Está dibujada en la demo (`demo/codigo/local.js`). **No se programa hasta terminar el Inicio y aprobar las decisiones del final.**

## 1. Comer en el local

### La pregunta al ordenar

Solo la hacen los negocios que encienden "Mesas y reservas". Cada negocio decide cuáles opciones ofrece. Si el carrito tiene varias tiendas, cada restaurante pregunta lo suyo.

| El cliente elige | Le pedimos | La cocina empieza | Propina legal |
|---|---|---|---|
| Comer allí: voy en camino | Personas y en cuánto llega | Para tenerlo listo a esa hora | Sí |
| Comer allí: ya estoy allí | Mesa, con el QR o a mano | Al aceptar el pedido | Sí |
| Comer allí: reservar mesa | Personas, día y hora | Cuando avisa que llegó | Sí |
| Recoger | Nada más | Al aceptar el pedido | No |
| A domicilio | Dirección | Al aceptar el pedido | No |

También se puede reservar sin pedir comida, desde la tienda. Después puede pedir y el pedido se une a su reserva.

### Reglas

- Una mesa no se reserva dos veces para el mismo turno. La comprobación va en el servidor, dentro de una transacción.
- Se asigna la mesa más pequeña donde quepa el grupo.
- Hasta 6 personas se confirma sola. Más de 6 la confirma el negocio.
- La mesa se guarda 15 minutos; el negocio puede cambiarlo. Pasado ese tiempo el negocio marca "No llegó" y la mesa queda libre.
- "Ya llegó" lo marca el cliente, el negocio o el QR escaneado. Ocupa la mesa y avisa a la cocina.
- Desde la mesa puede pedir algo más y pedir la cuenta. La mesa suma todos sus pedidos.
- Si el pedido se cancela, la reserva sigue. Si se cancela la reserva, se cancela el pedido que no se ha servido.
- El QR de la mesa identifica la mesa, no a la persona. El negocio acepta el pedido antes de cocinar, para evitar pedidos falsos con una foto del QR.

### Propina legal

- 10 % solo al comer en el local. No se suma al recoger ni a domicilio (artículo 228 del Código de Trabajo y criterio de la Suprema Corte de 2021). Confirmar con el contador antes de publicar, porque ha habido propuestas de reforma.
- Va en una línea aparte, antes de confirmar.
- **No es venta del negocio:** queda fuera de `commissionableBase` y de la comisión de Membego.

### Estados

Pedido enviado → Preparando → En la mesa → Terminado. Con reserva, el segundo paso dice "Se prepara cuando llegues".

### Lo que hay hoy en el sistema

- `MembegoOrder` no guarda cómo se entrega. El pago del carrito solo permite recoger (`modules/checkout`).
- `Cita` y `AgendaConfig` manejan turnos y límites, pero no personas ni mesas.
- `apps/restaurant` tiene `Mesa` y `Comanda` en **otra base de datos** y habla con Membego por HTTP.

### Propuesta técnica, para aprobar

- Pedido: modalidad (`RECOGER` por defecto), propina, hora de llegada, llegada marcada y mesa. Solo se agrega; los pedidos de hoy quedan como "recoger".
- Módulo `mesas` en el sistema principal, con `companyId`, sucursal y RLS: mesas, reservas y configuración. No forzar `Cita` a manejar mesas.
- Reutilizar de citas la zona horaria, los horarios y la anticipación.
- Proponer cómo convive con `apps/restaurant`: un restaurante usa uno de los dos, nunca dos listas de mesas.
- La propina necesita su propio dato en pedido, caja, comprobante y reportes.

## 2. Productos en cada pantalla

Primero va lo que la persona vino a hacer; debajo, productos que tengan que ver con esa pantalla. Dos columnas, con la misma tarjeta de producto.

| Pantalla | Qué muestra |
|---|---|
| Cuenta | Para ti, según lo que vio |
| Carrito | Combina con tu carrito |
| Carrito vacío | Lo más pedido |
| Mis pedidos | Pide otra vez |
| Un pedido, una promoción | Más de ese negocio |
| Producto | Más de ese negocio y También te puede gustar |
| Guardados | Parecidos a lo que guardaste |
| Cupones | Donde se pueden usar |
| Membresías | Pagas menos por ser miembro |
| Citas | Reserva otro servicio |
| Avisos, puntos, novedades | Con descuento hoy |

**No llevan productos:** pagar, Mi QR, entrar, registro, verificar identidad, reclamos, ayuda, direcciones y ajustes.

Cargar por partes al bajar, respetar quién puede ver cada promoción y nunca mostrar agotados. La lista de cada pantalla se resuelve en un solo servicio, no en una consulta por pantalla.

- **Explorar:** categorías a la izquierda; a la derecha negocios, descuentos y lo más pedido.
- **Cuenta:** lo principal arriba. Las demás opciones están en "Ver todo". No se quita ninguna.

## 3. Administrar y compartir el carrito

- **Administrar:** hoja con todos los productos, elegir varios o todos, guardar para después o eliminar.
- **Compartir:** hoja con lo que se comparte, enlace corto y texto para WhatsApp.
- **Quien lo recibe** ve los productos, quita lo que no quiere y lo pasa a su carrito.
- El enlace guarda variante y cantidad, **nunca** nombre completo, dirección, teléfono ni forma de pago. Precio y existencias se consultan al abrir. Vence a los 30 días.
- Hoy el carrito vive en el navegador (`mg_carrito_v1`), así que el enlace necesita guardarse en el servidor.
- El aviso "Antes de que se acabe" usa existencias y fechas reales. Prohibido inventar relojes o "último día".

## Capturas

`05-explorar`, `09b-carrito-abajo`, `11-cuenta`, `22` a `29`, `61` a `63`.

## Decisiones de Starlin

1. ¿Quién maneja las mesas? Recomendado: Membego, para que cualquier restaurante pequeño lo use sin instalar otro sistema.
2. ¿Se cobra un adelanto a grupos grandes? Recomendado: empezar sin adelanto y medir cuántos no llegan.
3. ¿Se cobra comisión en los pedidos hechos desde la mesa? Ese cliente ya estaba en el local. Recomendado: menor o ninguna al principio.
4. ¿El cliente puede pagar con tarjeta desde la mesa? Depende de activar CardNET en el carrito.
