-- REGLAS DE DESBLOQUEO ENTRE PROMOCIONES (2026-12-09).
--
-- «Cuando el cliente [evento] la promoción A, el sistema [acción] la promoción
-- B». Dos tablas nuevas; no toca ninguna existente.

CREATE TABLE "reglas_desbloqueo" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "origenPromocionId" TEXT NOT NULL,
    "destinoPromocionId" TEXT NOT NULL,
    "evento" TEXT NOT NULL,
    "eventoN" INTEGER NOT NULL DEFAULT 1,
    "accion" TEXT NOT NULL,
    "retrasoDias" INTEGER NOT NULL DEFAULT 0,
    "plazoDias" INTEGER,
    "precioEspecial" DECIMAL(10,2),
    "cupoMaximo" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reglas_desbloqueo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "desbloqueos_cliente" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "reglaId" TEXT NOT NULL,
    "clienteId" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "compraOrigenId" TEXT,
    "compraDestinoId" TEXT,
    "programadoPara" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resueltoAt" TIMESTAMP(3),
    "venceAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "desbloqueos_cliente_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "reglas_desbloqueo_companyId_activo_idx" ON "reglas_desbloqueo"("companyId", "activo");
CREATE INDEX "reglas_desbloqueo_origenPromocionId_activo_idx" ON "reglas_desbloqueo"("origenPromocionId", "activo");
CREATE INDEX "reglas_desbloqueo_destinoPromocionId_idx" ON "reglas_desbloqueo"("destinoPromocionId");

CREATE UNIQUE INDEX "desbloqueos_cliente_reglaId_clienteId_key" ON "desbloqueos_cliente"("reglaId", "clienteId");
CREATE INDEX "desbloqueos_cliente_companyId_estado_programadoPara_idx" ON "desbloqueos_cliente"("companyId", "estado", "programadoPara");
CREATE INDEX "desbloqueos_cliente_clienteId_estado_idx" ON "desbloqueos_cliente"("clienteId", "estado");

ALTER TABLE "reglas_desbloqueo"
ADD CONSTRAINT "reglas_desbloqueo_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reglas_desbloqueo"
ADD CONSTRAINT "reglas_desbloqueo_origenPromocionId_fkey"
FOREIGN KEY ("origenPromocionId") REFERENCES "promociones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reglas_desbloqueo"
ADD CONSTRAINT "reglas_desbloqueo_destinoPromocionId_fkey"
FOREIGN KEY ("destinoPromocionId") REFERENCES "promociones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "desbloqueos_cliente"
ADD CONSTRAINT "desbloqueos_cliente_reglaId_fkey"
FOREIGN KEY ("reglaId") REFERENCES "reglas_desbloqueo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "desbloqueos_cliente"
ADD CONSTRAINT "desbloqueos_cliente_clienteId_fkey"
FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reglas_desbloqueo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "desbloqueos_cliente" ENABLE ROW LEVEL SECURITY;
