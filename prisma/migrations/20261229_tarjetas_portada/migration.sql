-- TARJETAS DE PORTADA DEL INICIO (diseño nuevo, aprobado 2026-12-29).
--
-- La empresa sube una foto SIN letras y escribe aparte el título, la línea
-- corta, el botón y a dónde lleva; la app pone el texto encima. Tabla aparte de
-- `banners_inicio` y de los banners del editor: el diseño de hoy no la lee.
--
-- Solo crea una tabla vacía. No reescribe ni borra datos.
-- RLS encendida como en el resto de tablas de empresa.

CREATE TABLE "tarjetas_portada" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "destinoTipo" TEXT NOT NULL,
    "destinoId" TEXT NOT NULL,
    "foto" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "linea" TEXT NOT NULL DEFAULT '',
    "boton" TEXT NOT NULL,
    "letrasOscuras" BOOLEAN NOT NULL DEFAULT false,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "desde" TIMESTAMP(3),
    "hasta" TIMESTAMP(3),
    "colorDominante" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tarjetas_portada_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "tarjetas_portada_companyId_orden_idx" ON "tarjetas_portada"("companyId", "orden");
CREATE INDEX "tarjetas_portada_activa_orden_idx" ON "tarjetas_portada"("activa", "orden");

ALTER TABLE "tarjetas_portada"
ADD CONSTRAINT "tarjetas_portada_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tarjetas_portada" ENABLE ROW LEVEL SECURITY;
