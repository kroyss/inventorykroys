-- 204 (01-12-2026, el dueño · Retiros, fase 2): APARTADO de una venta LOCAL. El cliente de siempre (WhatsApp, tienda)
-- avisa «mañana paso»: la venta LOCAL se guarda en BORRADOR con apartado_hasta y la mercancía queda comprometida (no se
-- vuelve a ofrecer en ML) hasta que viene. Sale en Despachos → Retiros con su etiqueta:
--   · Entregado  = verificar el pago de la venta LOCAL de siempre (BORRADOR → DESCARGADA_LOCAL: ahí descuenta el stock).
--   · No retiró  = borrar la venta en borrador (nunca tocó el inventario): la mercancía vuelve a estar disponible.
-- Vencido el plazo NO se libera sola: queda en rojo para decidir. Sin tabla nueva: columnas en sales (ya por empresa,
-- con RLS). Compatible con la versión anterior (solo agrega). Idempotente.
BEGIN;

ALTER TABLE sales ADD COLUMN IF NOT EXISTS apartado_hasta      DATE;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS apartado_at         TIMESTAMPTZ;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS apartado_por        INTEGER REFERENCES users(id);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS apartado_impreso_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_sales_apartado ON sales (empresa_id)
  WHERE apartado_hasta IS NOT NULL AND status = 'BORRADOR';

COMMIT;
