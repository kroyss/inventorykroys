-- 233 · Centro de control, Fase 1: errores centralizados (21-12-2026, el dueño). Antes los errores solo iban al log de Docker
-- ([API ERROR ref] y unos 170 console.error). Ahora se AGRUPAN por huella (mensaje sin números/ids + módulo + pantalla):
-- una fila por error distinto con cuántas veces, desde cuándo y qué empresas afecta. GLOBAL (sin RLS, como uso_eventos):
-- solo la lee Plataforma. Las copias de la app juntan en memoria y escriben en lote cada 30 s (lib/errores.ts).
-- empresa_id 0 = sin empresa (cron, Radar sin cuenta…). Solo agrega e idempotente (compatible con la subida sin corte).
CREATE TABLE IF NOT EXISTS errores_grupos (
  huella     TEXT        PRIMARY KEY,
  origen     TEXT        NOT NULL CHECK (origen IN ('servidor', 'navegador', 'ml', 'auto', 'radar')),
  modulo     TEXT        NOT NULL,
  ruta       TEXT,
  mensaje    TEXT        NOT NULL,
  stack      TEXT,
  veces      INTEGER     NOT NULL DEFAULT 1,
  primera    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultima     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  estado     TEXT        NOT NULL DEFAULT 'nuevo' CHECK (estado IN ('nuevo', 'visto', 'resuelto', 'ignorado')),
  reaparecio INTEGER     NOT NULL DEFAULT 0,
  version    TEXT,
  nota       TEXT
);
CREATE INDEX IF NOT EXISTS errores_grupos_ultima_idx ON errores_grupos (ultima DESC);
CREATE INDEX IF NOT EXISTS errores_grupos_estado_idx ON errores_grupos (estado, modulo);

CREATE TABLE IF NOT EXISTS errores_empresas (
  huella     TEXT        NOT NULL REFERENCES errores_grupos(huella) ON DELETE CASCADE,
  empresa_id INTEGER     NOT NULL,
  veces      INTEGER     NOT NULL DEFAULT 1,
  ultima     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (huella, empresa_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON errores_grupos, errores_empresas TO inventory_app;

-- Radar (otra aplicación, rol radar_auth): su error entra por esta función, igual que radar_uso_anotar (mig. 212).
-- La huella se calcula aquí (md5 del mensaje sin números + pantalla); lo recibido se recorta y se limita.
CREATE OR REPLACE FUNCTION radar_error_anotar(p_user INTEGER, p_modulo TEXT, p_ruta TEXT, p_mensaje TEXT, p_stack TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_modulo  TEXT := CASE WHEN p_modulo IN ('radar_catalogo', 'radar_maquina') THEN p_modulo ELSE 'radar_catalogo' END;
  v_ruta    TEXT := left(COALESCE(p_ruta, ''), 120);
  v_mensaje TEXT := left(regexp_replace(COALESCE(p_mensaje, ''), '[[:cntrl:]]', ' ', 'g'), 300);
  v_huella  TEXT;
  v_emp     INTEGER := 0;
BEGIN
  IF length(v_mensaje) = 0 THEN RETURN; END IF;
  v_huella := left(md5('radar|' || v_modulo || '|' || v_ruta || '|' || regexp_replace(v_mensaje, '[0-9]+', '#', 'g')), 16);
  IF p_user IS NOT NULL THEN
    SELECT ue.empresa_id INTO v_emp FROM usuario_empresas ue JOIN empresas em ON em.id = ue.empresa_id
      WHERE ue.user_id = p_user AND em.is_active ORDER BY ue.empresa_id LIMIT 1;
  END IF;
  INSERT INTO errores_grupos (huella, origen, modulo, ruta, mensaje, stack)
  VALUES (v_huella, 'radar', v_modulo, NULLIF(v_ruta, ''), v_mensaje, left(p_stack, 1500))
  ON CONFLICT (huella) DO UPDATE SET veces = errores_grupos.veces + 1, ultima = NOW(),
    estado = CASE WHEN errores_grupos.estado = 'resuelto' THEN 'nuevo' ELSE errores_grupos.estado END,
    reaparecio = errores_grupos.reaparecio + (CASE WHEN errores_grupos.estado = 'resuelto' THEN 1 ELSE 0 END);
  INSERT INTO errores_empresas (huella, empresa_id) VALUES (v_huella, COALESCE(v_emp, 0))
  ON CONFLICT (huella, empresa_id) DO UPDATE SET veces = errores_empresas.veces + 1, ultima = NOW();
END $$;
REVOKE ALL ON FUNCTION radar_error_anotar(INTEGER, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION radar_error_anotar(INTEGER, TEXT, TEXT, TEXT, TEXT) TO radar_auth;
