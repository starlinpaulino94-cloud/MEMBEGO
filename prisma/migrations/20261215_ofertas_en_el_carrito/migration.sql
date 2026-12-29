-- COMMERCE CORE · Ofertas con presupuesto — VARIAS ofertas en un mismo pedido (tarjeta 1.8).
--
-- Hasta aquí un pedido llevaba a lo sumo UN reclamo de oferta (`deal_claims.orderId` único): el cupón
-- de una unidad que crea «Obtener oferta». Ahora el carrito aplica solo la mejor oferta de cada
-- producto, así que un carrito con dos productos en oferta lleva dos reclamos en el mismo pedido.
--
--   · se quitan los dos índices únicos por pedido y queda uno normal. Sigue siendo única la pareja
--     (oferta, cliente): una persona usa una oferta UNA sola vez;
--   · el disparador del reclamo admite un segundo reclamo solo si el pedido ya tiene el de su
--     atribución y lleva de verdad ese producto con el descuento;
--   · el disparador del pedido comprueba TODOS sus reclamos al cerrarlo, no solo uno.
--
-- ADITIVA E IDEMPOTENTE: no toca datos. Todo lo que ya existe cumple las reglas nuevas (un reclamo por
-- pedido, el de su atribución) y el código anterior sigue funcionando con esta base.

DROP INDEX IF EXISTS "deal_claims_orderId_key";
DROP INDEX IF EXISTS "deal_claims_orderId_companyId_key";
CREATE INDEX IF NOT EXISTS "deal_claims_orderId_idx" ON "deal_claims" ("orderId");

CREATE OR REPLACE FUNCTION deal_claims_reglas() RETURNS trigger AS $$
DECLARE
    o RECORD;
    d RECORD;
    a RECORD;
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'deals_inmutable: un reclamo no se borra (reclamo %).', OLD."id"
            USING ERRCODE = 'restrict_violation';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW."status" <> 'CLAIMED' THEN
            RAISE EXCEPTION 'deals_reclamo: un reclamo nace CLAIMED, no %.', NEW."status"
                USING ERRCODE = 'check_violation';
        END IF;
        SELECT "customerId", "origin", "status" INTO o
          FROM "membego_orders" WHERE "id" = NEW."orderId" AND "companyId" = NEW."companyId";
        IF NOT FOUND THEN
            RAISE EXCEPTION 'deals_reclamo: el pedido % no existe en esta empresa.', NEW."orderId"
                USING ERRCODE = 'check_violation';
        END IF;
        IF o."customerId" <> NEW."customerId" OR o."origin" <> 'MARKETPLACE'
           OR o."status" NOT IN ('AWAITING_MERCHANT', 'IN_PROGRESS', 'READY') THEN
            RAISE EXCEPTION 'deals_reclamo: el pedido % debe ser del cliente, de origen MARKETPLACE y estar abierto.', NEW."orderId"
                USING ERRCODE = 'check_violation';
        END IF;
        SELECT "channel", "promotionId" INTO a FROM "order_attributions" WHERE "orderId" = NEW."orderId";
        IF NOT FOUND OR a."channel" <> 'PROMOTION_CLAIM' THEN
            RAISE EXCEPTION 'deals_reclamo: el pedido % debe llevar la atribución PROMOTION_CLAIM de la oferta %.', NEW."orderId", NEW."dealId"
                USING ERRCODE = 'check_violation';
        END IF;
        -- El primer reclamo del pedido es el de la oferta de su atribución. Los demás solo caben en un pedido
        -- del carrito (el cupón de «Obtener oferta», con su origen DEAL_CLAIM, lleva uno y nada más), que ya
        -- tenga ese primero, que lleve la variante de ESTA oferta con al menos su descuento y que no tenga ya
        -- otra oferta sobre esa misma variante.
        IF a."promotionId" IS DISTINCT FROM NEW."dealId" AND NOT (
               EXISTS (SELECT 1 FROM "membego_orders" m WHERE m."id" = NEW."orderId" AND m."companyId" = NEW."companyId" AND m."sourceType" IS DISTINCT FROM 'DEAL_CLAIM')
           AND EXISTS (SELECT 1 FROM "deal_claims" c
                        WHERE c."orderId" = NEW."orderId" AND c."companyId" = NEW."companyId" AND c."dealId" = a."promotionId")
           AND EXISTS (SELECT 1 FROM "deals" dd
                         JOIN "membego_order_lines" l ON l."catalogVariantId" = dd."catalogVariantId" AND l."companyId" = dd."companyId"
                        WHERE dd."id" = NEW."dealId" AND dd."companyId" = NEW."companyId"
                          AND l."orderId" = NEW."orderId" AND l."discount" >= NEW."savings"
                          AND NOT EXISTS (SELECT 1 FROM "deal_claims" otro JOIN "deals" od ON od."id" = otro."dealId"
                                           WHERE otro."orderId" = NEW."orderId" AND od."catalogVariantId" = dd."catalogVariantId"))) THEN
            RAISE EXCEPTION 'deals_reclamo: el pedido % debe llevar la atribución PROMOTION_CLAIM de la oferta %, o ser un carrito que ya la lleva de otra y que incluye su producto con el descuento.', NEW."orderId", NEW."dealId"
                USING ERRCODE = 'check_violation';
        END IF;
        SELECT "feePerRedemption" INTO d FROM "deals" WHERE "id" = NEW."dealId" AND "companyId" = NEW."companyId";
        IF NOT FOUND OR d."feePerRedemption" <> NEW."fee" THEN
            RAISE EXCEPTION 'deals_reclamo: la cuota del reclamo debe ser la de la oferta %.', NEW."dealId"
                USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
    END IF;

    -- UPDATE
    IF NEW."id" <> OLD."id" OR NEW."companyId" <> OLD."companyId" OR NEW."dealId" <> OLD."dealId"
       OR NEW."customerId" <> OLD."customerId" OR NEW."orderId" <> OLD."orderId"
       OR NEW."fee" <> OLD."fee" OR NEW."savings" <> OLD."savings"
       OR NEW."claimedAt" <> OLD."claimedAt" OR NEW."expiresAt" <> OLD."expiresAt" THEN
        RAISE EXCEPTION 'deals_inmutable: el reclamo % no cambia lo que se reclamó.', OLD."id"
            USING ERRCODE = 'restrict_violation';
    END IF;
    IF NEW."status" <> OLD."status" THEN
        IF NOT (   (OLD."status" = 'CLAIMED'  AND NEW."status" IN ('REDEEMED', 'EXPIRED', 'CANCELLED'))
                OR (OLD."status" = 'REDEEMED' AND NEW."status" = 'REFUNDED')) THEN
            RAISE EXCEPTION 'deals_reclamo: el reclamo % no puede pasar de % a %.', OLD."id", OLD."status", NEW."status"
                USING ERRCODE = 'check_violation';
        END IF;
        SELECT "status" INTO o FROM "membego_orders" WHERE "id" = NEW."orderId" AND "companyId" = NEW."companyId";
        IF NOT FOUND
           OR (NEW."status" = 'REDEEMED'  AND o."status" <> 'COMPLETED')
           OR (NEW."status" IN ('EXPIRED', 'CANCELLED') AND o."status" <> 'CANCELLED')
           OR (NEW."status" = 'REFUNDED'  AND o."status" <> 'REFUNDED') THEN
            RAISE EXCEPTION 'deals_reclamo: el reclamo % pasa a % pero su pedido está %.', OLD."id", NEW."status", COALESCE(o."status"::text, 'inexistente')
                USING ERRCODE = 'check_violation';
        END IF;
    ELSIF NEW."redeemedAt" IS DISTINCT FROM OLD."redeemedAt" OR NEW."closedAt" IS DISTINCT FROM OLD."closedAt" THEN
        RAISE EXCEPTION 'deals_inmutable: las fechas de cierre del reclamo % no cambian sin cambiar su estado.', OLD."id"
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION deals_pedido_cuadra() RETURNS trigger AS $$
DECLARE
    c RECORD;
BEGIN
    IF NEW."status" NOT IN ('COMPLETED', 'CANCELLED', 'REFUNDED') OR NEW."status" = OLD."status" THEN
        RETURN NULL;
    END IF;
    -- TODOS los reclamos del pedido, no solo uno: basta uno sin liquidar para rechazar el cierre.
    SELECT "status" INTO c FROM "deal_claims"
     WHERE "orderId" = NEW."id"
       AND (   (NEW."status" = 'COMPLETED' AND "status" <> 'REDEEMED')
            OR (NEW."status" = 'CANCELLED' AND "status" NOT IN ('EXPIRED', 'CANCELLED'))
            OR (NEW."status" = 'REFUNDED'  AND "status" <> 'REFUNDED'))
     LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'deals_pedido: el pedido % (oferta) pasa a % pero su reclamo está %: se liquida en la misma transacción.', NEW."id", NEW."status", c."status"
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
