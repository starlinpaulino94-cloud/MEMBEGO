-- BENEFICIO POR REGISTRARSE · solo la primera vez (2026-12-09).
--
-- Una fila por ficha de cliente. El UNIQUE sobre "clienteId" es el candado:
-- quien la inserta primero entrega el beneficio de bienvenida; un segundo alta,
-- un reintento o una carrera ven la fila y no entregan nada. "vistaEn" marca que
-- la pantalla de celebración ya se mostró. Aditiva: no toca datos existentes, y
-- el código funciona sin esta tabla (falla abierto: no entrega ni celebra).
-- RLS encendida como en el resto de tablas de empresa.

CREATE TABLE "bienvenidas_registro" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "promocionId" TEXT,
    "compraId" TEXT,
    "titulo" TEXT,
    "entregadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vistaEn" TIMESTAMP(3),

    CONSTRAINT "bienvenidas_registro_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "bienvenidas_registro_clienteId_key" ON "bienvenidas_registro"("clienteId");
CREATE INDEX "bienvenidas_registro_companyId_entregadaEn_idx" ON "bienvenidas_registro"("companyId", "entregadaEn");

ALTER TABLE "bienvenidas_registro"
ADD CONSTRAINT "bienvenidas_registro_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bienvenidas_registro"
ADD CONSTRAINT "bienvenidas_registro_clienteId_fkey"
FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bienvenidas_registro" ENABLE ROW LEVEL SECURITY;
