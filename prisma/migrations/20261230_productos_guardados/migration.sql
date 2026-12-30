-- PRODUCTOS GUARDADOS CON EL CORAZÓN (diseño nuevo, fase 4 · entrega 4.1).
--
-- Quién guardó, qué producto, servicio o excursión, y cuándo. Las promociones guardadas siguen en `promociones_guardadas`.
--
-- Solo crea una tabla vacía. No reescribe ni borra datos; el diseño de hoy no la lee.

CREATE TABLE "productos_guardados" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "catalogItemId" TEXT,
    "excursionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "productos_guardados_pkey" PRIMARY KEY ("id"),
    -- Cada fila es UNA cosa: un ítem del catálogo o una excursión, nunca las dos ni ninguna.
    CONSTRAINT "productos_guardados_una_cosa" CHECK (("catalogItemId" IS NULL) <> ("excursionId" IS NULL))
);

CREATE UNIQUE INDEX "productos_guardados_userId_catalogItemId_key" ON "productos_guardados"("userId", "catalogItemId");
CREATE UNIQUE INDEX "productos_guardados_userId_excursionId_key" ON "productos_guardados"("userId", "excursionId");
CREATE INDEX "productos_guardados_userId_createdAt_idx" ON "productos_guardados"("userId", "createdAt");
CREATE INDEX "productos_guardados_catalogItemId_idx" ON "productos_guardados"("catalogItemId");
CREATE INDEX "productos_guardados_excursionId_idx" ON "productos_guardados"("excursionId");

ALTER TABLE "productos_guardados"
ADD CONSTRAINT "productos_guardados_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "productos_guardados"
ADD CONSTRAINT "productos_guardados_catalogItemId_fkey"
FOREIGN KEY ("catalogItemId") REFERENCES "catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "productos_guardados"
ADD CONSTRAINT "productos_guardados_excursionId_fkey"
FOREIGN KEY ("excursionId") REFERENCES "excursiones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PERMISOS. Encendida y sin política, la API pública de Supabase no ve ni una fila. El rol de la aplicación (`membego_app`), donde ya
-- existe, ve y escribe SOLO lo de la persona que `conUsuario` puso en `app.user_id`. Donde el rol se cree después, la misma regla está en
-- `prisma/migrations_manual/2026-12-rls-guardados.sql`.
ALTER TABLE "productos_guardados" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'membego_app') THEN
    CREATE POLICY membego_dueno ON "productos_guardados" FOR ALL TO membego_app
      USING (current_setting('app.omnisciente', true) = 'on'
             OR "userId" = current_setting('app.user_id', true))
      WITH CHECK (current_setting('app.omnisciente', true) = 'on'
                  OR "userId" = current_setting('app.user_id', true));
  END IF;
END $$;
