-- ============================================================================
-- RLS · CAPA 2 — aislamiento real entre empresas   (auditoría · A-01)
-- ============================================================================
--
-- ESTO NO SE APLICA SOLO. Léelo entero antes de correrlo, y lee docs/RLS.md.
-- No está en `prisma/migrations/` a propósito: crea un rol con contraseña y
-- cambia por qué usuario se conecta la aplicación. Eso no va en un archivo
-- versionado ni se dispara solo en un despliegue.
--
-- ────────────────────────────────────────────────────────────────────────────
-- QUÉ PROBLEMA RESUELVE, Y POR QUÉ LA CAPA 1 NO BASTA
--
-- La Capa 1 (`20260771_rls_barrera_publica`) le quitó a `anon` el acceso a
-- `public`. Eso cierra la puerta de PostgREST, que era la grave.
--
-- Pero NO protege contra el fallo que más veces ocurre de verdad: alguien
-- escribe una consulta nueva y se le olvida el `where companyId`. Prisma se
-- conecta como `postgres`, que en Supabase tiene el atributo BYPASSRLS: se
-- salta RLS por completo. Con la Capa 1 puesta, esa consulta seguiría
-- devolviendo los clientes de todas las empresas.
--
-- Para que RLS proteja de eso hacen falta dos cosas, y las dos duelen:
--
--   1. Que la aplicación se conecte con un rol que NO se salte RLS.
--   2. Que cada consulta diga en qué empresa está trabajando.
--
-- El (2) es lo caro: PostgreSQL no sabe quién es el usuario de la aplicación.
-- Hay que decírselo en cada transacción con `SET LOCAL app.company_id`. En
-- MembeGo eso son 765 puntos de consulta. Por eso esta capa se entrega
-- montada y probada, pero APAGADA: se enciende con `conEmpresa()` módulo a
-- módulo, no de golpe. Ver `src/lib/tenant.ts` y docs/RLS.md § 4.
--
-- ────────────────────────────────────────────────────────────────────────────
-- CÓMO SE DECIDE QUÉ POLÍTICA LLEVA CADA TABLA
--
-- No hay una lista escrita a mano de 112 tablas: se deduce del esquema, y por
-- eso no se desincroniza.
--
--   NIVEL 0 · la tabla tiene columna `companyId`  → política directa.
--             Son 80 de 112.
--   NIVEL N · la tabla no la tiene, pero una de sus claves foráneas apunta a
--             una tabla ya cubierta → política por EXISTS a través de esa
--             clave. Se repite hasta que no se cubre ninguna más.
--             Ejemplo: `visits` no tiene `companyId`, pero tiene `clienteId`,
--             y `clientes` sí lo tiene.
--   SIN RUTA· lo que quede sin camino fiable se INFORMA por pantalla y se
--             queda accesible solo en modo omnisciente. No se inventa una
--             regla: una política mal puesta es peor que ninguna, porque
--             parece que protege.
--
-- Solo se usan claves foráneas NOT NULL. Con una nullable, las filas
-- huérfanas quedarían fuera de toda empresa y habría que decidir si se ven o
-- no; se prefiere informarlo antes que elegir en silencio.
--
-- ────────────────────────────────────────────────────────────────────────────
-- LA VÁLVULA DE ESCAPE, Y SU LÍMITE HONESTO
--
-- Muchísimo de MembeGo cruza empresas por diseño y con razón: el marketplace
-- público, el panel del superadmin, el cron que recorre todas las empresas.
-- Para eso está `app.omnisciente = 'on'`.
--
-- Esa válvula la puede abrir la propia aplicación. Es decir: esto NO defiende
-- de un servidor comprometido —quien ejecute código en el servidor puede
-- abrirla— y no pretende hacerlo. Defiende de un `where` olvidado, que es el
-- fallo que de verdad pasa. Un `where` olvidado nunca escribe
-- `app.omnisciente`.
--
-- Si algún día quieres la versión fuerte, se cambia la válvula por un SEGUNDO
-- ROL (`membego_admin`) con su propia cadena de conexión, y entonces el código
-- de inquilino no puede alcanzarla ni queriendo. Cuesta dos clientes de Prisma.
-- ============================================================================


-- ── 1. El rol de la aplicación ──────────────────────────────────────────────
--
-- NOBYPASSRLS es todo el punto de esta capa. Si este rol se saltara RLS, todo
-- lo demás sería decorado.
--
-- CAMBIA LA CONTRASEÑA en la línea marcada de abajo antes de ejecutar esto.
-- No la guardes en el repositorio: escríbela, ejecuta, y deshaz el cambio.
--
-- Aquí NO se usa `\set` de psql. El editor SQL de Supabase no es psql: manda el
-- texto tal cual al servidor, y una línea que empieza por `\` es un error de
-- sintaxis. Todo lo que este archivo necesita va en SQL puro, para que se pueda
-- pegar igual en el editor de Supabase que en psql.
--
-- Y si nadie cambia la clave, esto FALLA en vez de crear un rol con una
-- contraseña que está escrita en el repositorio.
DO $$
DECLARE
  clave text := 'CAMBIA-ESTA-CLAVE';   -- ← LA CONTRASEÑA VA AQUÍ
BEGIN
  /*
   * UNA SALIDA PARA QUIEN NO PUEDE EDITAR EL ARCHIVO.
   *
   * El guardia de abajo está pensado para una persona: si no cambia el
   * marcador, esto falla en vez de crear un rol con la contraseña escrita en
   * el repositorio. Perfecto para quien lo pega en el editor de Supabase.
   *
   * Pero hay un ejecutor que NO es una persona: el trabajo «Esquema de base de
   * datos» de CI levanta un Postgres de usar y tirar y corre este archivo
   * entero para comprobar que las 137 políticas se aplican y que el
   * aislamiento aguanta (`npm run rls:probar`). Ahí nadie va a editar nada.
   *
   * CI intentaba pasarla con `psql -v clave=ci`, y no funciona: psql NO
   * sustituye sus variables dentro de comillas de dólar, así que el marcador
   * llegaba intacto y el guardia disparaba. Comprobado contra PostgreSQL 16:
   * con `-v clave=ci`, dentro del bloque `clave` seguía valiendo
   * «CAMBIA-ESTA-CLAVE». El resultado era CI en rojo y, peor, el paso moría
   * antes de llegar a la prueba de aislamiento — las políticas dejaban de
   * comprobarse sin que nadie lo notara.
   *
   * `current_setting` sí es SQL puro, así que sirve para los dos: quien pega
   * el archivo en Supabase no ve ninguna diferencia, y un automatismo puede
   * mandar la contraseña con `SET membego.clave = '…'` antes de ejecutarlo.
   * Sin ese ajuste, `current_setting(..., true)` devuelve NULL y todo sigue
   * exactamente como estaba: el marcador, y el guardia.
   */
  clave := coalesce(current_setting('membego.clave', true), clave);

  -- Dos casos distintos, dos mensajes distintos: «no la cambiaste» y «la
  -- cambiaste pero es corta» se arreglan de forma diferente, y un único texto
  -- para ambos deja a quien lo ejecuta mirando la misma línea sin saber cuál
  -- de las dos le está pasando.
  IF clave = 'CAMBIA-ESTA-CLAVE' THEN
    RAISE EXCEPTION
      'La contraseña sigue siendo el marcador. Cambia CAMBIA-ESTA-CLAVE por una tuya en la línea `clave text := ...` (unas 20 líneas más abajo del inicio de este bloque).';
  END IF;
  IF length(clave) < 16 THEN
    RAISE EXCEPTION
      'La contraseña tiene % caracteres y hacen falta 16 o más.', length(clave);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'membego_app') THEN
    EXECUTE format('CREATE ROLE membego_app LOGIN NOBYPASSRLS PASSWORD %L', clave);
    RAISE NOTICE 'Rol membego_app creado.';
  ELSE
    -- NOBYPASSRLS se reafirma siempre: si alguien se lo quitó, esta capa
    -- entera sería decorado y nadie se enteraría.
    EXECUTE format('ALTER ROLE membego_app NOBYPASSRLS PASSWORD %L', clave);
    RAISE NOTICE 'Rol membego_app ya existía; se reafirma NOBYPASSRLS y se fija la contraseña.';
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO membego_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO membego_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO membego_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO membego_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO membego_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO membego_app;

-- `_prisma_migrations` no: migrar es cosa del rol de despliegue, no de la app.
-- Va guardado porque en una base creada con `db push` esa tabla no existe.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='_prisma_migrations') THEN
    REVOKE ALL ON TABLE public._prisma_migrations FROM membego_app;
  END IF;
END $$;


-- ── 2. Las políticas, deducidas del esquema ─────────────────────────────────
DO $$
DECLARE
  cubiertas  text[] := ARRAY[]::text[];
  ronda      integer := 0;
  nuevas     integer;
  t          record;
  fk         record;
  sin_ruta   text[] := ARRAY[]::text[];
  cond       text;
BEGIN
  -- Se parte de cero para poder recorrer el archivo las veces que haga falta.
  -- Se callan los avisos de "no existe, se omite": en la primera pasada son
  -- 112 líneas de ruido que tapan el resumen del final, que es lo que hay que
  -- leer.
  SET LOCAL client_min_messages = warning;
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS membego_inquilino ON public.%I', t.tablename);
  END LOOP;
  RESET client_min_messages;

  -- ── Nivel 0: la tabla lleva `companyId` encima ────────────────────────────
  FOR t IN
    SELECT c.relname AS tabla
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'companyId' AND a.attnum > 0
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     ORDER BY c.relname
  LOOP
    cond := '(current_setting(''app.omnisciente'', true) = ''on'''
         || ' OR "companyId" = current_setting(''app.company_id'', true))';
    EXECUTE format(
      'CREATE POLICY membego_inquilino ON public.%I FOR ALL TO membego_app USING (%s) WITH CHECK (%s)',
      t.tabla, cond, cond);
    cubiertas := cubiertas || t.tabla;
  END LOOP;

  RAISE NOTICE 'Nivel 0 — tablas con companyId propio: %', cardinality(cubiertas);

  -- `companies` es la tabla de empresas: su propia clave ES el inquilino.
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='companies') THEN
    cond := '(current_setting(''app.omnisciente'', true) = ''on'''
         || ' OR id = current_setting(''app.company_id'', true))';
    EXECUTE format(
      'CREATE POLICY membego_inquilino ON public.companies FOR ALL TO membego_app USING (%s) WITH CHECK (%s)',
      cond, cond);
    -- El `::text` no es adorno: sin él PostgreSQL elige `array || array` e
    -- intenta leer 'companies' como literal de array.
    cubiertas := cubiertas || 'companies'::text;
    RAISE NOTICE 'companies cubierta por su propia clave primaria.';
  END IF;

  -- ── Nivel 0.5: la tabla apunta DIRECTO a `companies` ──────────────────────
  --
  -- POR QUÉ ESTE NIVEL EXISTE, Y QUÉ FALLO REAL TAPA
  --
  -- Las rondas de abajo recorren las claves foráneas en orden ALFABÉTICO de
  -- columna y se quedan con la primera que llega a una tabla ya cubierta. Eso
  -- basta cuando hay un solo camino, y elige mal cuando hay varios.
  --
  -- Pasó con Membego Supply (medido el 25-09-2026). `supply_derechos` tiene
  -- tres claves NOT NULL: `clienteId`, `loteId` y `proveedorId`. Alfabéticamente
  -- gana `clienteId`, así que la política ataba el derecho a la empresa donde
  -- la PERSONA tiene su ficha — y no es la misma empresa que lo cumple: alguien
  -- registrado en Car Town puede recibir una pizza de Litre Pizza. Dos
  -- consecuencias, las dos malas:
  --
  --   · Litre Pizza, mirando su propio portal, no vería NI UNO de sus derechos
  --     ni de sus entregas. El módulo se apaga para el proveedor.
  --   · Y Car Town SÍ podría leer esas filas, que llevan `costoUnitario` — lo
  --     que Membego negoció con OTRA empresa. Una fuga entre inquilinos por el
  --     camino que se eligió sin mirar.
  --
  -- La regla es la que ya estaba implícita en el resto del esquema: si una
  -- tabla tiene una clave foránea NOT NULL a `companies`, ESA es su empresa.
  -- No hay que deducir nada por un tercero.
  --
  -- Medido antes de escribirlo, y esto es lo que lo hace seguro: de las 77
  -- tablas con clave directa a `companies`, 75 ya resolvían por `companyId`
  -- propio o por este mismo camino. Las ÚNICAS dos que cambian son
  -- `supply_derechos` y `supply_redenciones`, que son las que estaban mal.
  -- Ninguna tabla tiene dos claves NOT NULL a `companies`, así que la elección
  -- nunca es ambigua.
  nuevas := 0;   -- se declara sin valor, y NULL + 1 es NULL: el recuento saldría vacío.
  FOR fk IN
    SELECT hija.relname AS tabla, att.attname AS columna
      FROM pg_constraint con
      JOIN pg_class  hija  ON hija.oid  = con.conrelid
      JOIN pg_class  madre ON madre.oid = con.confrelid
      JOIN pg_namespace n  ON n.oid     = hija.relnamespace
      JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
     WHERE con.contype = 'f'
       AND n.nspname = 'public'
       AND cardinality(con.conkey) = 1
       AND att.attnotnull
       AND madre.relname = 'companies'
       AND hija.relname <> 'companies'
       AND NOT (hija.relname = ANY (cubiertas))
     ORDER BY hija.relname, att.attname
  LOOP
    CONTINUE WHEN fk.tabla = ANY (cubiertas);
    cond := format(
      '(current_setting(''app.omnisciente'', true) = ''on'' OR EXISTS ('
      || 'SELECT 1 FROM public.companies p WHERE p.id = public.%I.%I))',
      fk.tabla, fk.columna);
    EXECUTE format(
      'CREATE POLICY membego_inquilino ON public.%I FOR ALL TO membego_app USING (%s) WITH CHECK (%s)',
      fk.tabla, cond, cond);
    cubiertas := cubiertas || fk.tabla;
    nuevas    := nuevas + 1;
  END LOOP;

  RAISE NOTICE 'Nivel 0.5 — con clave foránea directa a companies: %', nuevas;
  nuevas := 0;

  -- ── Niveles 1..N: se llega al inquilino por una clave foránea NOT NULL ────
  LOOP
    ronda  := ronda + 1;
    nuevas := 0;

    FOR fk IN
      SELECT hija.relname   AS tabla,
             att.attname    AS columna,
             madre.relname  AS padre,
             pk.attname     AS columna_padre
        FROM pg_constraint con
        JOIN pg_class  hija  ON hija.oid  = con.conrelid
        JOIN pg_class  madre ON madre.oid = con.confrelid
        JOIN pg_namespace n  ON n.oid     = hija.relnamespace
        JOIN pg_attribute att ON att.attrelid = con.conrelid  AND att.attnum = con.conkey[1]
        JOIN pg_attribute pk  ON pk.attrelid  = con.confrelid AND pk.attnum  = con.confkey[1]
       WHERE con.contype = 'f'
         AND n.nspname = 'public'
         AND cardinality(con.conkey) = 1     -- solo claves de una columna
         AND att.attnotnull                  -- solo NOT NULL: ver la nota de arriba
         AND NOT (hija.relname  = ANY (cubiertas))
         AND      madre.relname = ANY (cubiertas)
         AND hija.relname <> madre.relname   -- nada de autorreferencias
       ORDER BY hija.relname, att.attname
    LOOP
      CONTINUE WHEN fk.tabla = ANY (cubiertas);   -- ya cubierta en esta ronda

      cond := format(
        '(current_setting(''app.omnisciente'', true) = ''on'' OR EXISTS ('
        || 'SELECT 1 FROM public.%I p WHERE p.%I = public.%I.%I))',
        fk.padre, fk.columna_padre, fk.tabla, fk.columna);

      EXECUTE format(
        'CREATE POLICY membego_inquilino ON public.%I FOR ALL TO membego_app USING (%s) WITH CHECK (%s)',
        fk.tabla, cond, cond);

      cubiertas := cubiertas || fk.tabla;
      nuevas    := nuevas + 1;
    END LOOP;

    RAISE NOTICE 'Ronda % — cubiertas por clave foránea: %', ronda, nuevas;
    EXIT WHEN nuevas = 0 OR ronda > 10;
  END LOOP;

  -- ── `visits`: companyId propio pero NULLABLE (Fase 5 de reportes) ─────────
  --
  -- La columna llegó en 2026-09 COPIADA de la membresía, para que el reporte
  -- de operación no recorra la tabla que más crece del sistema, y es NULLABLE
  -- a propósito: las visitas anteriores al backfill la tienen en null hasta
  -- que el lote las alcanza. El Nivel 0 reclama la tabla por tener `companyId`,
  -- pero la igualdad a secas convierte ese null en invisibilidad: la empresa
  -- deja de ver sus propias visitas antiguas y no puede marcar la reversa de
  -- ninguna de ellas. La empresa de una visita es su `companyId` SI está
  -- escrito, y si no, la de su membresía — que es exactamente lo que documenta
  -- el modelo. Cuando el backfill termine, la rama del null no encontrará
  -- filas y la política queda, en la práctica, igual que la del Nivel 0.
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='visits') THEN
    DROP POLICY IF EXISTS membego_inquilino ON public.visits;
    cond := '(current_setting(''app.omnisciente'', true) = ''on'''
         || ' OR "companyId" = current_setting(''app.company_id'', true)'
         || ' OR ("companyId" IS NULL AND EXISTS ('
         ||     'SELECT 1 FROM public.memberships m'
         ||     ' WHERE m.id = public.visits."membershipId"'
         ||     ' AND m."companyId" = current_setting(''app.company_id'', true))))';
    EXECUTE format(
      'CREATE POLICY membego_inquilino ON public.visits FOR ALL TO membego_app USING (%s) WITH CHECK (%s)',
      cond, cond);
    RAISE NOTICE 'visits: companyId propio, con respaldo por membresía mientras dure el backfill.';
  END IF;

  -- ── Las que no tienen inquilino porque no les toca ────────────────────────
  --
  -- Estas tablas se quedaron sin camino, y se miraron una por una. No se dejan
  -- denegadas: si lo estuvieran, el listado de categorías saldría vacío y el POS
  -- no podría numerar un ticket.
  --
  -- Son CATÁLOGOS GLOBALES: los administra MembeGo y los lee todo el mundo
  -- (incluido el SSO y el despacho de eventos a sistemas satélite). Lectura
  -- para cualquier inquilino; escritura solo en modo omnisciente.
  --
  -- `tipos_negocio` y `sistemas_tipos_negocio` entran por el mismo motivo, y
  -- dejarlas fuera sería peor que en los otros casos: la decisión de acceso a un
  -- sistema (`modules/plataforma/acceso.ts`) compara el vertical de la empresa
  -- contra esa relación, así que una lectura vacía no daría una lista vacía en
  -- pantalla — cerraría TODOS los accesos a TODOS los satélites, y el motivo
  -- que quedaría en el log sería «vertical incompatible».
  --
  -- `conectores` (Membego Connect) es el CATÁLOGO de conectores disponibles:
  -- slug, nombre, categoría, scopes. No tiene `companyId` porque no es de nadie;
  -- lo administra MembeGo y lo lee toda empresa que abre el hub de integraciones.
  -- Se añadió después de escribir esta capa, así que el preflight la marcaba
  -- «sin ruta»: sin esta decisión, con `membego_app` el catálogo saldría vacío.
  --
  -- `supply_v2_vehicle_categories` son las categorías de vehículo de PLATAFORMA
  -- (sedán, SUV, pickup, comercial) con las que Supply 2.0 pone precio por tipo
  -- de carro. No tiene `companyId` A PROPÓSITO, y no por descuido: un proveedor
  -- de Supply puede ser externo y no tener empresa en Membego, así que exigirle
  -- una obligaría a inventarse una arbitraria. Lo administra Membego y lo lee
  -- cualquiera que mire una oferta. Denegarla dejaría toda oferta cobrando el
  -- precio base sin que nada lo avisara: el fail-open del precio por categoría
  -- es por diseño, así que el síntoma NO sería un error sino cobrar de menos en
  -- silencio, que es justo lo que este trabajo venía a evitar.
  FOREACH cond IN ARRAY ARRAY[
    'business_categories', 'campanas_globales', 'sistemas_conectados',
    'tipos_negocio', 'sistemas_tipos_negocio', 'conectores',
    'supply_v2_vehicle_categories'
  ] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_catalogo_lee ON public.%I', cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_catalogo_escribe ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_catalogo_lee ON public.%I FOR SELECT TO membego_app USING (true)', cond);
    EXECUTE format(
      'CREATE POLICY membego_catalogo_escribe ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'') '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'')', cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Catálogos globales: lectura abierta, escritura solo omnisciente.';

  -- `transaction_counters` es (id, seq) y nada más: contadores atómicos. Su
  -- `id` es un ámbito, no un dato — `TX:<fecha>` es global y `TICKET:<empresa>`
  -- es de una empresa (ver `nextCounter` en transaction-service.ts).
  --
  -- Abrirla entera dejaría que una empresa leyera cuántos tickets lleva otra.
  -- Es poco, pero es innecesario: la regla puede ser exacta.
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='transaction_counters') THEN
    cond := '(current_setting(''app.omnisciente'', true) = ''on'''
         || ' OR id LIKE ''TX:%'''
         || ' OR id = ''TICKET:'' || current_setting(''app.company_id'', true))';
    EXECUTE format(
      'CREATE POLICY membego_inquilino ON public.transaction_counters FOR ALL TO membego_app '
      || 'USING (%s) WITH CHECK (%s)', cond, cond);
    cubiertas := cubiertas || 'transaction_counters'::text;
    RAISE NOTICE 'transaction_counters: ámbito global TX:* + TICKET del propio inquilino.';
  END IF;

  -- ── Solo omnisciente: ni de un inquilino ni de todos ──────────────────────
  --
  -- `credenciales_sistema` guarda con qué se autentica cada satélite contra
  -- `/api/platform/v1`. No lleva `companyId` —una credencial es de un SISTEMA,
  -- que atiende a muchas empresas— y NO es un catálogo: abrirla a lectura
  -- general dejaría que una empresa viera los hashes y los scopes de otra.
  --
  -- Es la única categoría que faltaba: sin ruta al inquilino Y sin lectura
  -- pública. Y no puede quedarse sin política, porque entonces RLS la deniega
  -- también en modo omnisciente y la API no autenticaría a NADIE: fallo
  -- cerrado, sí, pero cerrado del todo y sin decir por qué.
  -- ── Membego Supply · el cobro de la PLATAFORMA ────────────────────────────
  --
  -- `supply_cuentas_cobro` son las cuentas bancarias de MEMBEGO, y
  -- `supply_pedidos` lo que un cliente le paga a MEMBEGO por una unidad que
  -- Membego ya le compró al comercio. Ninguna de las dos es de ninguna empresa.
  --
  -- `supply_pedidos` ESTÁ AQUÍ POR UN MOTIVO QUE NO SE VE, Y ES EL IMPORTANTE.
  --
  -- El preflight no la marca: tiene `clienteId` NOT NULL, así que la derivación
  -- automática le da una política sola, por la empresa donde el CLIENTE tiene su
  -- ficha. Esa política está mal, y es el mismo fallo que se encontró en
  -- `supply_derechos` el 25-09-2026: la fila lleva `monto` —lo que Membego cobra
  -- por revender lo que compró a RD$300—, y con esa política la empresa donde
  -- Carlos se registró podría leer el margen de Membego sobre una compra en la
  -- que no participa.
  --
  -- Por eso se declara a mano y se DEJA CAER la política derivada: aquí no basta
  -- con añadir una regla, hay que quitar la que la derivación puso. Un pedido no
  -- se lee nunca en modo inquilino, solo en omnisciente, que es como lo consulta
  -- `modules/supply/cobro.ts`.
  FOREACH cond IN ARRAY ARRAY['supply_cuentas_cobro', 'supply_pedidos'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    -- La derivada, si la hubo. `supply_pedidos` la tiene; la otra no.
    EXECUTE format('DROP POLICY IF EXISTS membego_inquilino ON public.%I', cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_omnisciente ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_omnisciente ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'') '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'')', cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Cobro de plataforma (cuentas y pedidos): solo en modo omnisciente.';

  -- `config_plataforma` (ajustes de la plataforma, p. ej. la promoción de
  -- bienvenida de toda cuenta nueva) cae aquí por lo mismo: sin `companyId` y
  -- sin lectura pública. Solo el superadmin y el registro la tocan, y ambos
  -- pasan por `sinEmpresa` (omnisciente).
  FOREACH cond IN ARRAY ARRAY['credenciales_sistema', 'config_plataforma', 'cardnet_webhook_eventos'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_omnisciente ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_omnisciente ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'') '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'')', cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Credenciales de sistema: solo en modo omnisciente.';

  -- ── Membego Supply 2.0 · el NÚCLEO OPERATIVO (Slice 9) ────────────────────
  --
  -- `supply_v2_external_events` es lo que una pasarela de pago le manda a
  -- MEMBEGO, y `supply_v2_outbox_events` los efectos que Membego se debe a sí
  -- misma. Ninguna de las dos es de una empresa:
  --
  --   · No llevan `companyId`, y no es un olvido: un aviso de pago llega a
  --     Membego, no a un inquilino. La empresa aparece —si aparece— al final de
  --     la cadena, a través de la orden del cliente.
  --   · Darles camino por `orderId` sería peor que no dárselo: `orderId` es
  --     NULL justo en las filas que importan al investigar —el evento que llegó
  --     con una referencia que no existe—, y una política que deriva del
  --     inquilino dejaría esas filas invisibles para todos salvo en modo
  --     omnisciente, con el resto visibles. Media tabla con una regla y media
  --     con otra es exactamente lo que no se quiere al perseguir un pago.
  --   · Y abrirlas a lectura de inquilino filtraría de una empresa a otra: el
  --     `payload` y el `correlationId` de un evento nombran la operación de un
  --     cliente y el proveedor que la sirve.
  --
  -- Nadie las lee en modo inquilino: el inbox y el outbox corren en
  -- `sinEmpresa` (`modules/supply-v2/operations/`), igual que el resto del
  -- motor de Supply 2.0, y el panel que las mostrará es de plataforma.
  FOREACH cond IN ARRAY ARRAY['supply_v2_external_events', 'supply_v2_outbox_events'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    -- La derivada, si alguna vez la hubo (`orderId` es opcional, así que hoy no
    -- la hay; se deja caer por si una columna futura se la ganara).
    EXECUTE format('DROP POLICY IF EXISTS membego_inquilino ON public.%I', cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_omnisciente ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_omnisciente ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'') '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'')', cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Supply 2.0 · inbox y outbox: solo en modo omnisciente.';

  -- ── Membego Supply 2.0 · CONCILIACIÓN DE PAGOS EXTERNOS (Slice 9, bloque 3) ─
  --
  -- `supply_v2_payment_reconciliations` es la comprobación de lo que una
  -- pasarela dice haber cobrado contra lo que Membego tiene escrito. Por los
  -- mismos motivos que el inbox y el outbox: no lleva `companyId`, su `orderId`
  -- es NULL justo en las filas que más importan —el cobro de una compra que no
  -- existe— y su contenido nombra la operación de un cliente y el importe que
  -- se cobró. La lee el camino del webhook y el barrido, los dos en
  -- `sinEmpresa`, y el panel que la mostrará es de plataforma.
  --
  -- Los INCIDENTES (`supply_v2_finance_incidents`) no están aquí a propósito:
  -- esa tabla ya tenía su política derivada por `supplierId`, y desde el bloque
  -- 3 esa columna admite NULL. Una fila sin proveedor queda fuera de la
  -- política del inquilino —invisible salvo en modo omnisciente—, que es
  -- exactamente lo que debe pasarle a un incidente de plataforma.
  FOREACH cond IN ARRAY ARRAY['supply_v2_payment_reconciliations'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_inquilino ON public.%I', cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_omnisciente ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_omnisciente ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'') '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'')', cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Supply 2.0 · conciliación de pagos externos: solo en modo omnisciente.';

  -- ── Membego Supply 2.0 · INCIDENCIAS FINANCIERAS, con DOS dueños posibles ──
  --
  -- Esta tabla tenía política DERIVADA por `supplierId`, que era NOT NULL. El
  -- bloque 3 del Slice 9 la hizo opcional —un aviso de pago de una pasarela
  -- puede llegar para una compra cuyo proveedor no se resuelve, o para una
  -- referencia que no existe—, y la derivación solo sigue claves NOT NULL (ver
  -- la nota de los niveles 1..N). Sin esto, la tabla se quedaría SIN política:
  -- RLS la denegaría entera y el panel de incidencias del Slice 5 aparecería
  -- vacío sin un solo error en los logs.
  --
  -- Se declara a mano con la MISMA forma que tenía la derivada, más la
  -- condición que la columna opcional exige:
  --
  --   · con proveedor  → se ve si su proveedor se ve (igual que antes);
  --   · sin proveedor  → solo en modo omnisciente, que es lo que debe pasarle
  --     a un incidente de plataforma: su `payload` y su importe hablan de la
  --     operación de un cliente y del cobro de una pasarela.
  FOREACH cond IN ARRAY ARRAY['supply_v2_finance_incidents'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_inquilino ON public.%I', cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_omnisciente ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_inquilino ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'' OR ('
      || '"supplierId" IS NOT NULL AND EXISTS (SELECT 1 FROM public.supply_v2_suppliers p '
      || 'WHERE p.id = public.%I."supplierId"))) '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'' OR ('
      || '"supplierId" IS NOT NULL AND EXISTS (SELECT 1 FROM public.supply_v2_suppliers p '
      || 'WHERE p.id = public.%I."supplierId")))', cond, cond, cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Supply 2.0 · incidencias: del proveedor si lo tienen, de plataforma si no.';

  -- ── Membego Supply 2.0 · OPERACIÓN (Slice 9, bloque 4) ────────────────────
  --
  -- `supply_v2_operational_switches` son los interruptores de la PLATAFORMA
  -- —apagar los pagos externos no es una decisión de un inquilino— y
  -- `supply_v2_operational_alerts` son las condiciones que vigila el Centro de
  -- Operaciones, que es de superadmin. Ninguna de las dos lleva `companyId` y
  -- ninguna debe verse en modo inquilino: una alerta dice cuántos efectos van
  -- atrasados en todo Membego, y un interruptor es un control global.
  FOREACH cond IN ARRAY ARRAY['supply_v2_operational_switches', 'supply_v2_operational_alerts'] LOOP
    CONTINUE WHEN NOT EXISTS (
      SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename=cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_inquilino ON public.%I', cond);
    EXECUTE format('DROP POLICY IF EXISTS membego_omnisciente ON public.%I', cond);
    EXECUTE format(
      'CREATE POLICY membego_omnisciente ON public.%I FOR ALL TO membego_app '
      || 'USING (current_setting(''app.omnisciente'', true) = ''on'') '
      || 'WITH CHECK (current_setting(''app.omnisciente'', true) = ''on'')', cond);
    cubiertas := cubiertas || cond;
  END LOOP;
  RAISE NOTICE 'Supply 2.0 · interruptores y alertas: solo en modo omnisciente.';

  -- ── Lo que quedó fuera ────────────────────────────────────────────────────
  --
  -- Sin política, RLS deniega. Aquí no debería quedar nada: si aparece algo, es
  -- una tabla NUEVA sin camino al inquilino, y hay que decidirlo a mano igual
  -- que se decidieron las tres de arriba. No se inventa una regla por defecto:
  -- una política mal puesta es peor que ninguna, porque parece que protege.
  SELECT array_agg(tablename ORDER BY tablename) INTO sin_ruta
    FROM pg_tables
   WHERE schemaname = 'public'
     AND tablename <> '_prisma_migrations'
     AND NOT (tablename = ANY (cubiertas));

  RAISE NOTICE '────────────────────────────────────────────────';
  RAISE NOTICE 'Cubiertas por política de inquilino: % de %',
    cardinality(cubiertas),
    (SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations');
  RAISE NOTICE 'SIN ruta al inquilino (solo omnisciente): %',
    COALESCE(array_to_string(sin_ruta, ', '), 'ninguna');
  RAISE NOTICE '────────────────────────────────────────────────';
  RAISE NOTICE 'Revisa esa lista. Si ahí aparece una tabla con datos de una';
  RAISE NOTICE 'empresa concreta, le falta camino y hay que dárselo a mano.';
END $$;


-- ── 3. Encender RLS ─────────────────────────────────────────────────────────
--
-- SIN ESTO, TODO LO DE ARRIBA ES DECORADO. Una política no se aplica sola: si
-- la tabla no tiene `ENABLE ROW LEVEL SECURITY`, PostgreSQL ni la mira. Se
-- crean las 137 políticas, `pg_policies` las enseña, y una empresa sigue viendo
-- a otra entera. Comprobado: con las políticas puestas y sin este paso,
-- `npm run rls:probar` daba 1 de 6, y la que pasaba lo hacía por casualidad
-- (el modo omnisciente ve todo, que es justo lo que pasa cuando RLS está
-- apagado).
--
-- Se encienden TODAS las tablas, también las que quedaron sin política: sin
-- política, RLS deniega, y eso es lo que se quiere para una tabla nueva que
-- nadie ha decidido cómo aislar. Fallar cerrado.
--
-- NO se usa FORCE ROW LEVEL SECURITY. FORCE aplicaría RLS también al DUEÑO de
-- la tabla, que es quien migra y quien siembra; y en Supabase ese dueño es
-- superusuario, así que FORCE ni siquiera lo alcanzaría. Lo único que
-- conseguiría es romper despliegues sin añadir aislamiento.
DO $$
DECLARE
  t          record;
  encendidas integer := 0;
  faltan     text[];
BEGIN
  FOR t IN
    SELECT c.relname
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
       AND c.relkind = 'r'
       AND c.relname <> '_prisma_migrations'
       AND NOT c.relrowsecurity
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
    encendidas := encendidas + 1;
  END LOOP;

  -- Y se comprueba, en vez de suponerlo. Este archivo ya estuvo una vez
  -- creando políticas inertes sin que nada lo dijera; que no vuelva a pasar
  -- en silencio.
  SELECT array_agg(c.relname ORDER BY c.relname) INTO faltan
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind = 'r'
     AND c.relname <> '_prisma_migrations'
     AND NOT c.relrowsecurity;

  IF faltan IS NOT NULL THEN
    RAISE EXCEPTION 'RLS quedó apagado en: %', array_to_string(faltan, ', ');
  END IF;

  RAISE NOTICE '────────────────────────────────────────────────';
  RAISE NOTICE 'RLS ENCENDIDO. Tablas activadas en esta pasada: %', encendidas;
  RAISE NOTICE 'Total con RLS activo: %',
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity);
  RAISE NOTICE '────────────────────────────────────────────────';
END $$;


-- ============================================================================
-- VERIFICACIÓN — el aislamiento, comprobado y no supuesto.
--
--   -- Con la empresa c1 puesta, no debe verse ni una fila de c2.
--   set role membego_app;
--   set local app.company_id = 'c1';
--   select count(*) from clientes;                       -- solo las de c1
--   select count(*) from clientes where "companyId"='c2'; -- tiene que dar 0
--   reset role;
--
-- La versión automática de esto es `npm run rls:probar`, que siembra dos
-- empresas y falla si una ve a la otra. Corre en CI.
--
-- ────────────────────────────────────────────────────────────────────────────
-- MARCHA ATRÁS:
--
-- LA BUENA, y la que hay que usar con la aplicación en marcha: devolver
-- `DATABASE_URL` al rol `postgres`. Ese rol se salta RLS, así que desactiva la
-- Capa 2 entera sin borrar nada y sin tocar la base. Un cambio de variable de
-- entorno, sin despliegue y reversible en el otro sentido.
--
-- LA DESTRUCTIVA, solo si de verdad quieres quitarlo de la base. APAGA RLS
-- ANTES de borrar las políticas, no después: una tabla con RLS encendido y sin
-- políticas DENIEGA TODO a `membego_app`, así que hacerlo al revés deja la
-- aplicación con cero filas en todas partes hasta que termines.
--
--   do $$ declare t record; begin
--     for t in select tablename from pg_tables
--               where schemaname='public' and tablename <> '_prisma_migrations' loop
--       execute format('alter table public.%I disable row level security', t.tablename);
--       execute format('drop policy if exists membego_inquilino    on public.%I', t.tablename);
--       execute format('drop policy if exists membego_catalogo_lee on public.%I', t.tablename);
--       execute format('drop policy if exists membego_catalogo_escribe on public.%I', t.tablename);
--       execute format('drop policy if exists membego_omnisciente  on public.%I', t.tablename);
--     end loop;
--   end $$;
-- ============================================================================
