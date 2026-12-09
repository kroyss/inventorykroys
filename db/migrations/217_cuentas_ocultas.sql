-- 217 · «Ver una sola cuenta» → ojos por cuenta (09-12-2026, el dueño: «un ojo al lado de cada cuenta»).
-- Cada usuario oculta las cuentas de ML que no quiere ver (ojo tachado) y ve las demás: puede ver 1, 2 o todas.
--   cuentas_ocultas = ml_conexiones.id ocultos por ese usuario en esa empresa · NULL/vacío = ve todas (lo normal).
-- Se guardan las OCULTAS (no las visibles): una cuenta que se conecte después aparece visible sola.
-- cuenta_vista (216) queda sin uso y se borra en otra subida (compatibilidad durante la subida sin corte); lo que
-- alguien eligió con ella se pasa aquí: oculta todas las demás cuentas activas de esa empresa. Solo agrega. Idempotente.
BEGIN;
ALTER TABLE usuario_empresas ADD COLUMN IF NOT EXISTS cuentas_ocultas INTEGER[];
UPDATE usuario_empresas ue
SET cuentas_ocultas = (SELECT array_agg(c.id ORDER BY c.id) FROM ml_conexiones c
                       WHERE c.empresa_id = ue.empresa_id AND c.estado = 'activa' AND c.id <> ue.cuenta_vista)
WHERE ue.cuenta_vista IS NOT NULL AND ue.cuentas_ocultas IS NULL;
COMMIT;
