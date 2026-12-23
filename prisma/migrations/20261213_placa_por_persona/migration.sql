-- LA PLACA ES DE UNA PERSONA, NO DE UNA SOLA EMPRESA.
--
-- El vehículo cuelga de la ficha de cliente, que es por empresa, pero la placa era
-- única en TODA la tabla: quien tenía su carro en un carwash no podía registrarlo en
-- un segundo. La regla pasa a ser:
--   · una placa no se repite dentro de la misma ficha (índice único);
--   · una placa nunca está en manos de DOS PERSONAS distintas (disparador).
--
-- El disparador y no solo la revisión de la aplicación: hay varios caminos de alta y
-- dos registros simultáneos no se ven entre sí. El cerrojo por placa los pone en fila.
-- SECURITY DEFINER porque la pregunta cruza empresas a propósito: con el aislamiento
-- por empresa encendido, la función seguiría viendo las fichas de todas.
--
-- Sobre los datos que ya existen: el índice anterior impedía cualquier placa repetida,
-- así que ninguna fila incumple las reglas nuevas.

CREATE OR REPLACE FUNCTION public.membego_placa_de_una_sola_persona()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW."placaNormalizada" IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('placa:' || NEW."pais" || ':' || NEW."placaNormalizada", 0));

  IF EXISTS (
    SELECT 1
    FROM public.vehiculos v
    JOIN public.clientes dueno ON dueno.id = v."clienteId"
    JOIN public.clientes quien ON quien.id = NEW."clienteId"
    WHERE v."pais" = NEW."pais"
      AND v."placaNormalizada" = NEW."placaNormalizada"
      AND v.id <> NEW.id
      AND dueno."supabaseId" <> quien."supabaseId"
  ) THEN
    -- Mismo código que un índice único: la aplicación ya sabe contarlo.
    RAISE EXCEPTION 'La placa ya está registrada por otra persona' USING ERRCODE = 'unique_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS vehiculos_placa_de_una_sola_persona ON "vehiculos";
CREATE TRIGGER vehiculos_placa_de_una_sola_persona
  BEFORE INSERT OR UPDATE OF "pais", "placaNormalizada", "clienteId" ON "vehiculos"
  FOR EACH ROW EXECUTE FUNCTION public.membego_placa_de_una_sola_persona();

CREATE UNIQUE INDEX IF NOT EXISTS "vehiculos_clienteId_pais_placaNormalizada_key"
  ON "vehiculos"("clienteId", "pais", "placaNormalizada");
CREATE INDEX IF NOT EXISTS "vehiculos_pais_placaNormalizada_idx"
  ON "vehiculos"("pais", "placaNormalizada");
DROP INDEX IF EXISTS "vehiculos_pais_placaNormalizada_key";
