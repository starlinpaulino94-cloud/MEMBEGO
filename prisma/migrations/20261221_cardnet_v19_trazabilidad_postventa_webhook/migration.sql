-- CardNET v1.9: trazabilidad por pago, tabla de anulaciones/devoluciones y tabla idempotente de WebHook.

ALTER TABLE "pago_intentos"
  ADD COLUMN IF NOT EXISTS "cardnetPurchaseId"    TEXT,
  ADD COLUMN IF NOT EXISTS "cardnetTransactionId" TEXT,
  ADD COLUMN IF NOT EXISTS "integratorTxId"       TEXT,
  ADD COLUMN IF NOT EXISTS "tarjetaMarca"         TEXT,
  ADD COLUMN IF NOT EXISTS "tarjetaBin"           TEXT,
  ADD COLUMN IF NOT EXISTS "tarjetaUltimos4"      TEXT,
  ADD COLUMN IF NOT EXISTS "threeDsEstado"        TEXT,
  ADD COLUMN IF NOT EXISTS "threeDsEci"           TEXT,
  ADD COLUMN IF NOT EXISTS "threeDsRuta"          TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "pago_intentos_integratorTxId_key"
  ON "pago_intentos"("integratorTxId");

CREATE INDEX IF NOT EXISTS "pago_intentos_cardnetPurchaseId_idx"
  ON "pago_intentos"("cardnetPurchaseId");

CREATE TABLE IF NOT EXISTS "pago_devoluciones" (
  "id"              TEXT NOT NULL,
  "companyId"       TEXT NOT NULL,
  "pagoIntentoId"   TEXT NOT NULL,
  "tipo"            TEXT NOT NULL,
  "cardnetRefundId" TEXT,
  "monto"           DECIMAL(10, 2) NOT NULL,
  "estado"          TEXT NOT NULL DEFAULT 'PENDIENTE',
  "approvalCode"    TEXT,
  "motivo"          TEXT NOT NULL,
  "ejecutadoPorId"  TEXT,
  "respuesta"       JSONB,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pago_devoluciones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "pago_devoluciones_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "pago_devoluciones_pagoIntentoId_fkey" FOREIGN KEY ("pagoIntentoId") REFERENCES "pago_intentos"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "pago_devoluciones_companyId_createdAt_idx"
  ON "pago_devoluciones"("companyId", "createdAt");

CREATE INDEX IF NOT EXISTS "pago_devoluciones_pagoIntentoId_idx"
  ON "pago_devoluciones"("pagoIntentoId");

CREATE TABLE IF NOT EXISTS "cardnet_webhook_eventos" (
  "id"             TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "resourceType"   TEXT NOT NULL,
  "resourceUrl"    TEXT,
  "purchaseId"     TEXT,
  "pagoIntentoId"  TEXT,
  "estado"         TEXT NOT NULL DEFAULT 'RECIBIDO',
  "error"          TEXT,
  "payload"        JSONB,
  "recibidoAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "procesadoAt"    TIMESTAMP(3),
  CONSTRAINT "cardnet_webhook_eventos_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "cardnet_webhook_eventos_notificationId_key"
  ON "cardnet_webhook_eventos"("notificationId");

CREATE INDEX IF NOT EXISTS "cardnet_webhook_eventos_purchaseId_idx"
  ON "cardnet_webhook_eventos"("purchaseId");

CREATE INDEX IF NOT EXISTS "cardnet_webhook_eventos_pagoIntentoId_idx"
  ON "cardnet_webhook_eventos"("pagoIntentoId");

-- RLS Capa 1: cerrar las tablas nuevas a `anon` y `authenticated`.
ALTER TABLE public."pago_devoluciones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."cardnet_webhook_eventos" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', 'pago_devoluciones', r);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', 'cardnet_webhook_eventos', r);
    END IF;
  END LOOP;
END $$;
