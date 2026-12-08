-- 216 · «Ver una sola cuenta» (08-12-2026, el dueño; pedido de una clienta con 3 cuentas de ML y un empleado por cuenta).
-- Cada usuario, en cada empresa, puede elegir ver UNA cuenta de MercadoLibre en vez de todas (selector en el botón
-- «Cuentas de MercadoLibre» de Automatizaciones y en el aviso «Viendo solo X»). Es un FILTRO de lo que se ve, no un
-- bloqueo: cualquiera vuelve a «Todas». Se guarda en el usuario (no en el aparato): en el celular y en la PC ve lo mismo.
--   cuenta_vista = ml_conexiones.id elegido · NULL = todas (lo de siempre, el valor de todos al subir esto).
-- Sin FK: ml_conexiones es por empresa (RLS) y la app solo usa el valor si esa cuenta sigue ACTIVA en la empresa
-- (lib/cuentaVista.ts); si se desconecta, el usuario vuelve a ver todas solo. Solo agrega. Idempotente.
ALTER TABLE usuario_empresas ADD COLUMN IF NOT EXISTS cuenta_vista INTEGER;
