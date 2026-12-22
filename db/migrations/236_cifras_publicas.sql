-- 236 · Cifras de la página de inicio pública (22-12-2026, el dueño: «contador automático, que se vea a diario cómo sube»).
-- Solo devuelve TOTALES de todas las empresas (sin las internas: Demo y EmpresaPruebas); ningún dato de nadie. SECURITY
-- DEFINER porque la página no tiene sesión y las tablas llevan RLS. Solo agrega una función. Idempotente.
\set ON_ERROR_STOP on
BEGIN;
CREATE OR REPLACE FUNCTION cifras_publicas()
RETURNS TABLE (guias INT, guias_7d INT, respuestas INT, respuestas_7d INT, pagos INT, pagos_7d INT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH reales AS (SELECT e.id FROM empresas e JOIN organizaciones o ON o.id = e.organizacion_id WHERE NOT o.interna),
  g AS (SELECT count(*)::int n, (count(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days'))::int s
        FROM despacho_etiquetas WHERE empresa_id IN (SELECT id FROM reales)),
  r AS (SELECT count(*)::int n, (count(*) FILTER (WHERE fecha > NOW() - INTERVAL '7 days'))::int s
        FROM ia_uso WHERE modulo IN ('preguntas', 'mensajes') AND empresa_id IN (SELECT id FROM reales)),
  p AS (SELECT count(*)::int n, (count(*) FILTER (WHERE creado_at > NOW() - INTERVAL '7 days'))::int s
        FROM me_pagos WHERE origen = 'me' AND empresa_id IN (SELECT id FROM reales))
  SELECT g.n, g.s, r.n, r.s, p.n, p.s FROM g, r, p
$$;
REVOKE ALL ON FUNCTION cifras_publicas() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cifras_publicas() TO inventory_app;
COMMIT;
