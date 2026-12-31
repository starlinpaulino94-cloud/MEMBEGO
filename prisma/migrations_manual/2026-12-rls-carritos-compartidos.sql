-- ============================================================================
-- RLS · CARRITOS COMPARTIDOS — cada persona ve y cambia solo los que ella compartió
-- ============================================================================
--
-- CUÁNDO: después de `2026-07-rls-capa2-aislamiento.sql`, que crea el rol `membego_app`. La migración 20261231_carritos_compartidos ya pone
-- esta misma regla donde el rol existe; este archivo es para donde se creó después. Se puede correr las veces que haga falta.
--
-- QUIÉN VE: la persona de `app.user_id` (lo fija `conUsuario`) y las tareas del sistema (`sinEmpresa`): abrir el enlace de otra persona es
-- una de ellas, y pide un código exacto (`src/modules/checkout/compartir.ts`). Una empresa, no.

DROP POLICY IF EXISTS membego_dueno ON "carritos_compartidos";
CREATE POLICY membego_dueno ON "carritos_compartidos" FOR ALL TO membego_app
  USING (current_setting('app.omnisciente', true) = 'on'
         OR "userId" = current_setting('app.user_id', true))
  WITH CHECK (current_setting('app.omnisciente', true) = 'on'
              OR "userId" = current_setting('app.user_id', true));

-- MARCHA ATRÁS:
--   drop policy if exists membego_dueno on carritos_compartidos;
