-- CARRITOS COMPARTIDOS POR ENLACE (diseño nuevo, fase 4 · entrega 4.2).
--
-- Un código corto, qué opciones y cuántas, y cuándo vence. No guarda precios, teléfono, dirección ni forma de pago: los precios y las
-- existencias se leen al abrir el enlace.
--
-- Solo crea una tabla vacía. No reescribe ni borra datos; el diseño de hoy no la lee.

CREATE TABLE "carritos_compartidos" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lineas" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "venceEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "carritos_compartidos_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "carritos_compartidos_codigo_key" ON "carritos_compartidos"("codigo");
CREATE INDEX "carritos_compartidos_userId_createdAt_idx" ON "carritos_compartidos"("userId", "createdAt");
CREATE INDEX "carritos_compartidos_venceEn_idx" ON "carritos_compartidos"("venceEn");

ALTER TABLE "carritos_compartidos"
ADD CONSTRAINT "carritos_compartidos_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PERMISOS. Encendida y sin política, la API pública de Supabase no ve ni una fila. El rol de la aplicación (`membego_app`), donde ya
-- existe, ve y escribe SOLO los carritos de la persona que `conUsuario` puso en `app.user_id`. Abrir el enlace de otra persona es una tarea
-- del sistema (`sinEmpresa`) que pide UN código exacto. Donde el rol se cree después, la misma regla está en
-- `prisma/migrations_manual/2026-12-rls-carritos-compartidos.sql`.
ALTER TABLE "carritos_compartidos" ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'membego_app') THEN
    CREATE POLICY membego_dueno ON "carritos_compartidos" FOR ALL TO membego_app
      USING (current_setting('app.omnisciente', true) = 'on'
             OR "userId" = current_setting('app.user_id', true))
      WITH CHECK (current_setting('app.omnisciente', true) = 'on'
                  OR "userId" = current_setting('app.user_id', true));
  END IF;
END $$;
