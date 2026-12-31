-- COMPROBANTE DE TRANSFERENCIA DE UN PEDIDO (diseño nuevo, fase 4 · entrega 4.4).
--
-- Dónde está el archivo que envió el cliente (bucket privado `comprobantes`) y cuándo lo envió. No cambia el estado del pedido ni registra
-- ningún pago.
--
-- Solo agrega dos columnas vacías a una tabla que ya tiene sus permisos por empresa. No reescribe ni borra datos; el diseño de hoy no las lee.
-- Para volver atrás: ALTER TABLE "membego_orders" DROP COLUMN "receiptPath", DROP COLUMN "receiptSentAt";

ALTER TABLE "membego_orders" ADD COLUMN "receiptPath" TEXT;
ALTER TABLE "membego_orders" ADD COLUMN "receiptSentAt" TIMESTAMP(3);
