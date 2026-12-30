-- CardNET v1.9: acciones de auditoría para postventa (anulación y devolución).
ALTER TYPE "AuditAccion" ADD VALUE IF NOT EXISTS 'PAGO_CARDNET_ANULADO';
ALTER TYPE "AuditAccion" ADD VALUE IF NOT EXISTS 'PAGO_CARDNET_DEVUELTO';
