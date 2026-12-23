-- CONCILIACIÓN · «No se cobró» sobre un cobro web en duda (acción de la bitácora).
--
-- Un cobro web con tarjeta cuya respuesta de CardNET nunca llegó ya no se guarda como «rechazado»: queda
-- en duda y bloquea otro cobro con tarjeta de ese mismo producto hasta saber qué pasó (el cliente pudo
-- haber sido cobrado). El sistema le pregunta a CardNET y lo resuelve solo cuando contesta claro. Cuando
-- no lo hace, una persona del negocio puede comprobar en el panel de CardNET que NO hay ningún cargo y
-- liberar el cobro para que el cliente pueda pagar de nuevo. Esa decisión es la que puede terminar en un
-- doble cargo si se toma mal, así que exige nota y su asiento en la bitácora, en la misma transacción.
--
-- No toca tablas: el estado del cobro usa columnas que ya existen (`estado`, `respuesta`, `cardnetUniqueId`).
--
-- Al FINAL del enum (ADD VALUE sin BEFORE) para que el diff de Prisma no vea deriva, y sola en su
-- migración: PostgreSQL no deja USAR un valor de enum en la transacción que lo crea.
--
-- Orden de despliegue: esta migración ANTES que el código. Si el código llegara antes, «No se cobró»
-- fallaría sin liberar nada (el cambio y la bitácora van juntos); el resto del cobro web no depende de ella.

ALTER TYPE "AuditAccion" ADD VALUE IF NOT EXISTS 'CONCILIACION_COBRO_EN_DUDA_LIBERADO';
