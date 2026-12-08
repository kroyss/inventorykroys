-- 214 · Una cuenta de MercadoLibre puede pasar de una empresa a otra (08-12-2026, el dueño).
-- Antes: ml_conexiones tenía un único GLOBAL por ml_user_id. «Desconectar» deja la fila guardada (con sus datos, para que
-- al reconectar en la misma empresa vuelva todo), así que una cuenta desconectada en una empresa NO se podía conectar en
-- otra («ya está conectada en otra empresa»).
-- Ahora:
--   · una fila por empresa y cuenta  → uq_ml_conexiones_empresa_user (empresa_id, ml_user_id)
--   · UNA sola ACTIVA por cuenta     → uq_ml_conexiones_user_activa (ml_user_id) WHERE estado = 'activa'
--     (así nunca hay dos empresas renovando el mismo token ni respondiendo lo mismo)
--   · ml_cuenta_pasar(): al conectar, si la cuenta está ACTIVA en otra empresa devuelve cuál (y no se conecta); si solo
--     está desconectada allá, marca esas filas 'Pasada a otra empresa' (dejan de avisar «reconecta») y sigue. Los datos
--     guardados de la empresa vieja NO se borran: si vuelve allá (desconectándola primero de la nueva), recupera todo.
-- El único global viejo (uq_ml_conexiones_user) se borra en la 215, DESPUÉS de subir el código nuevo (la versión anterior
-- usa ON CONFLICT (ml_user_id)). Solo agrega. Idempotente. Se corre como postgres.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ml_conexiones_empresa_user ON ml_conexiones (empresa_id, ml_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ml_conexiones_user_activa ON ml_conexiones (ml_user_id) WHERE estado = 'activa';

DROP FUNCTION IF EXISTS ml_cuenta_pasar(BIGINT, INTEGER);
CREATE FUNCTION ml_cuenta_pasar(p_ml_user_id BIGINT, p_empresa INTEGER)
RETURNS TABLE (empresa_id INTEGER, empresa_nombre TEXT, organizacion_id INTEGER)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  -- ¿Activa en otra empresa? → se devuelve cuál y no se toca nada.
  RETURN QUERY
    SELECT c.empresa_id, e.nombre::text, e.organizacion_id
    FROM ml_conexiones c JOIN empresas e ON e.id = c.empresa_id
    WHERE c.ml_user_id = p_ml_user_id AND c.empresa_id <> p_empresa AND c.estado = 'activa'
    LIMIT 1;
  IF FOUND THEN RETURN; END IF;
  -- Solo desconectada allá: queda guardada, marcada como pasada (sin avisos de «reconecta»).
  UPDATE ml_conexiones SET ultimo_error = 'Pasada a otra empresa', updated_at = NOW()
  WHERE ml_user_id = p_ml_user_id AND empresa_id <> p_empresa AND estado = 'desconectada';
END $$;
REVOKE ALL ON FUNCTION ml_cuenta_pasar(BIGINT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ml_cuenta_pasar(BIGINT, INTEGER) TO inventory_app;
COMMIT;
