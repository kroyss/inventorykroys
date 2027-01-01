-- 245 · [VE] Copias por activar (01-01-2027, el dueño): reconocer en Mis publicaciones las copias recién duplicadas.
--   - ml_publicaciones_copias.revisada_at: NULL = pendiente. Se llena al activarla (desde el sistema o desde MercadoLibre) o con
--     «Ya la revisé». Si después se pausa, no vuelve a salir como copia nueva.
--   - trigger en ml_catalogo: solo cuando pasa a activa. Los 45 s evitan tomar por «activada» una lectura vieja de ML mientras nace.
-- Solo agrega: compatible con la versión anterior. Colombia: no tiene copias, nada cambia. Idempotente.
BEGIN;
ALTER TABLE ml_publicaciones_copias ADD COLUMN IF NOT EXISTS revisada_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_ml_copias_nuevo ON ml_publicaciones_copias (empresa_id, nuevo_item);

CREATE OR REPLACE FUNCTION copia_activada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE ml_publicaciones_copias SET revisada_at = NOW()
  WHERE empresa_id = NEW.empresa_id AND nuevo_item = NEW.item_id AND revisada_at IS NULL AND creado_at < NOW() - INTERVAL '45 seconds';
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_copia_activada ON ml_catalogo;
CREATE TRIGGER trg_copia_activada AFTER UPDATE ON ml_catalogo FOR EACH ROW
  WHEN (NEW.estado = 'active' AND OLD.estado IS DISTINCT FROM NEW.estado) EXECUTE FUNCTION copia_activada();

-- Las que ya se activaron no quedan pendientes.
UPDATE ml_publicaciones_copias c SET revisada_at = NOW() FROM ml_catalogo m
WHERE c.revisada_at IS NULL AND m.empresa_id = c.empresa_id AND m.item_id = c.nuevo_item AND m.estado = 'active';
COMMIT;
