-- 218 · Stock en ML: publicaciones en Full (09-12-2026, SOLO cuentas de Colombia; lib/fullCO.ts).
-- En Full el stock es lo que hay en la bodega de MercadoLibre: no se cambia por la API ("Cannot update item").
-- La marca la pone solo la revisión de cuentas que NO son MLV; en Venezuela queda siempre FALSE.
-- Idempotente; solo agrega (compatible con la versión anterior durante la subida sin corte).
ALTER TABLE ml_stock_alertas ADD COLUMN IF NOT EXISTS en_full BOOLEAN NOT NULL DEFAULT FALSE;
