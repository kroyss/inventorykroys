-- 212 · Quién usa qué en el Radar (06-12-2026, el dueño; sigue a la 211). El Radar anota en uso_eventos (tipo 'radar')
-- qué pantallas abre cada cuenta y qué filtros usa, con radar_uso_anotar() (rol radar_auth, como radar_prueba_reportar).
-- La empresa es la primera de la persona (las de solo Radar también tienen la suya). Plataforma lo muestra junto al resto.
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;
ALTER TABLE uso_eventos DROP CONSTRAINT IF EXISTS uso_eventos_tipo_check;
ALTER TABLE uso_eventos ADD CONSTRAINT uso_eventos_tipo_check CHECK (tipo IN ('vista', 'accion', 'radar'));

CREATE OR REPLACE FUNCTION radar_uso_anotar(p_user INTEGER, p_claves TEXT[])
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO uso_eventos (empresa_id, user_id, tipo, clave, dia)
  SELECT e.empresa_id, p_user, 'radar', left(c, 120), (NOW() AT TIME ZONE 'America/Caracas')::date
  FROM (SELECT DISTINCT c FROM unnest(p_claves[1:20]) AS c WHERE c ~ '^[a-zA-Z0-9_:/?=.-]{1,120}$') k
  CROSS JOIN LATERAL (SELECT ue.empresa_id FROM usuario_empresas ue JOIN empresas em ON em.id = ue.empresa_id
                      WHERE ue.user_id = p_user AND em.is_active ORDER BY ue.empresa_id LIMIT 1) e
  ON CONFLICT (empresa_id, user_id, tipo, clave, dia) DO UPDATE SET veces = uso_eventos.veces + 1, ultima = NOW()
$$;
REVOKE ALL ON FUNCTION radar_uso_anotar(INTEGER, TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION radar_uso_anotar(INTEGER, TEXT[]) TO radar_auth;
COMMIT;
