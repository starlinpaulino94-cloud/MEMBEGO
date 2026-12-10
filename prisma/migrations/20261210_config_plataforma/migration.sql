-- Ajustes de PLATAFORMA (no de una empresa). Primera clave:
-- `bienvenida_plataforma` = la promoción única que recibe quien abre su cuenta
-- en MEMBEGO. Idempotente. Solo AGREGA una tabla nueva; no toca ninguna otra.

CREATE TABLE IF NOT EXISTS "config_plataforma" (
    "clave" TEXT NOT NULL,
    "valor" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedBy" TEXT,
    CONSTRAINT "config_plataforma_pkey" PRIMARY KEY ("clave")
);

-- Sin políticas: la API pública de Supabase no ve esta tabla. El servidor
-- (rol dueño, vía Prisma) la sigue leyendo y escribiendo con normalidad.
ALTER TABLE "config_plataforma" ENABLE ROW LEVEL SECURITY;

-- Verificación: la fila debe decir OK.
SELECT 'tabla config_plataforma' AS objeto,
       CASE WHEN to_regclass('public.config_plataforma') IS NOT NULL THEN 'OK' ELSE 'FALTA' END AS estado;
