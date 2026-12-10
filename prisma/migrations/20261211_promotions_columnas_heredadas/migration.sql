-- Bridge de promociones: cada guardado de una promoción del panel registraba
--   [bridge-promociones] syncCreate … Null constraint violation on the fields: (name)
-- porque la tabla `promotions` de PRODUCCIÓN conserva columnas de una versión
-- anterior del esquema que ninguna migración de este repositorio crea:
--   name (NOT NULL), type (NOT NULL), maxUses, usedCount, startsAt, expiresAt, createdById
-- Prisma solo rellena las columnas actuales (nombre, descripcion, inicioEn…),
-- así que TODO insert fallaba contra `name`/`type` y el motor universal nunca
-- recibió una promoción. El bridge es fail-open: el guardado legacy seguía bien.
--
-- Esta migración solo actúa donde existen esas columnas (producción); en una
-- base creada desde las migraciones no hace nada.
--   · Tabla vacía  → se eliminan las columnas heredadas (no hay datos que perder).
--   · Con filas    → NO se borra nada: solo se quita el NOT NULL de `name` y `type`
--                    para que los inserts vuelvan a funcionar.
-- Idempotente.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'promotions' AND column_name = 'name'
  ) THEN
    IF NOT EXISTS (SELECT 1 FROM "promotions") THEN
      ALTER TABLE "promotions"
        DROP COLUMN IF EXISTS "name",
        DROP COLUMN IF EXISTS "description",
        DROP COLUMN IF EXISTS "type",
        DROP COLUMN IF EXISTS "maxUses",
        DROP COLUMN IF EXISTS "usedCount",
        DROP COLUMN IF EXISTS "startsAt",
        DROP COLUMN IF EXISTS "expiresAt",
        DROP COLUMN IF EXISTS "createdById";
    ELSE
      ALTER TABLE "promotions" ALTER COLUMN "name" DROP NOT NULL;
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'promotions' AND column_name = 'type'
      ) THEN
        ALTER TABLE "promotions" ALTER COLUMN "type" DROP NOT NULL;
      END IF;
    END IF;
  END IF;
END
$$;

-- Verificación: debe devolver 0 filas (ninguna columna heredada con NOT NULL).
SELECT column_name FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'promotions'
  AND column_name IN ('name', 'type') AND is_nullable = 'NO';
