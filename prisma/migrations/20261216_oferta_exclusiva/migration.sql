-- OFERTAS EXCLUSIVAS · a quién eligió el negocio (tarjeta 3.7, segunda parte).
--
-- `deals.visibilidad` dice si la oferta la ve cualquiera ('publica', lo que ya son todas las de hoy) o solo quienes el
-- negocio eligió ('exclusiva'). `deal_audiencia` dice quiénes: una ficha, un plan, «todas las membresías vigentes» o un
-- grupo que se convierte en fichas el día que se publica ('GRUPO'). Una oferta exclusiva sin filas no la ve nadie.
--
-- Solo añade: una columna con valor por defecto, una tabla vacía y un candado. No reescribe datos.

ALTER TABLE "deals" ADD COLUMN IF NOT EXISTS "visibilidad" TEXT NOT NULL DEFAULT 'publica';

DO $$ BEGIN
    ALTER TABLE "deals" ADD CONSTRAINT "deals_visibilidad_valida" CHECK ("visibilidad" IN ('publica', 'exclusiva'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "deal_audiencia" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "clienteId" TEXT,
    "planId" TEXT,
    "grupo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_audiencia_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "deal_audiencia_dealId_idx" ON "deal_audiencia"("dealId");
CREATE INDEX IF NOT EXISTS "deal_audiencia_clienteId_idx" ON "deal_audiencia"("clienteId");
CREATE INDEX IF NOT EXISTS "deal_audiencia_planId_idx" ON "deal_audiencia"("planId");
CREATE INDEX IF NOT EXISTS "deal_audiencia_companyId_idx" ON "deal_audiencia"("companyId");

DO $$ BEGIN
    ALTER TABLE "deal_audiencia" ADD CONSTRAINT "deal_audiencia_dealId_companyId_fkey"
    FOREIGN KEY ("dealId", "companyId") REFERENCES "deals"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "deal_audiencia" ADD CONSTRAINT "deal_audiencia_clienteId_fkey"
    FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "deal_audiencia" ADD CONSTRAINT "deal_audiencia_planId_fkey"
    FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "deal_audiencia" ENABLE ROW LEVEL SECURITY;

-- Publicada, una oferta no cambia de quién la ve: una exclusiva no puede volverse pública por detrás.
CREATE OR REPLACE FUNCTION deals_visibilidad_fija() RETURNS trigger AS $$
BEGIN
    IF OLD."status" <> 'DRAFT' AND NEW."visibilidad" IS DISTINCT FROM OLD."visibilidad" THEN
        RAISE EXCEPTION 'deals_inmutable: la oferta % ya se publicó y no cambia quién la ve.', OLD."id"
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "deals_visibilidad_fija" ON "deals";
CREATE TRIGGER "deals_visibilidad_fija"
    BEFORE UPDATE ON "deals"
    FOR EACH ROW EXECUTE FUNCTION deals_visibilidad_fija();
