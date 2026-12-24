-- PROMOCIONES EXCLUSIVAS · a quién eligió el negocio.
--
-- `promociones.visibilidad` gana el valor 'exclusiva' (es texto: no hay tipo que cambiar). Esta tabla dice quién la
-- ve: cada fila es una ficha concreta, un plan o «todas las membresías vigentes». Una promoción exclusiva sin filas
-- no la ve nadie.
--
-- Solo crea una tabla vacía: no toca datos que ya existen. RLS encendida como en el resto de tablas con datos de
-- personas.

CREATE TABLE "promocion_audiencia" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "promocionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "clienteId" TEXT,
    "planId" TEXT,
    "grupo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promocion_audiencia_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "promocion_audiencia_promocionId_idx" ON "promocion_audiencia"("promocionId");
CREATE INDEX "promocion_audiencia_clienteId_idx" ON "promocion_audiencia"("clienteId");
CREATE INDEX "promocion_audiencia_planId_idx" ON "promocion_audiencia"("planId");
CREATE INDEX "promocion_audiencia_companyId_idx" ON "promocion_audiencia"("companyId");

ALTER TABLE "promocion_audiencia"
ADD CONSTRAINT "promocion_audiencia_promocionId_fkey"
FOREIGN KEY ("promocionId") REFERENCES "promociones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "promocion_audiencia"
ADD CONSTRAINT "promocion_audiencia_clienteId_fkey"
FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "promocion_audiencia"
ADD CONSTRAINT "promocion_audiencia_planId_fkey"
FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "promocion_audiencia" ENABLE ROW LEVEL SECURITY;
