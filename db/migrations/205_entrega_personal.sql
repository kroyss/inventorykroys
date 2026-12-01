-- 205 (01-12-2026, el dueño · pedido de SHOPIT_VE): ENTREGA PERSONAL ya pagada. El comprador paga ANTES y pasa a
-- buscarlo: es un pedido de «Otra agencia» (comprobante → Pagos ME / Por confirmar → etiqueta al lote de Despachos, se
-- imprime con todo lo demás) con agencia 'ENTREGA PERSONAL' y agencia_cobro = 'entrega', y la venta queda además como
-- retiro personal por retirar (ml_ordenes.retiro_estado, mig 203) para cerrarla con Entregado / No retiró.
-- No va a manifiestos, ni a Guías Tealca y otras agencias, ni al Reportador (nadie la transporta).
-- Solo amplía la restricción de me_pagos.agencia_cobro. Compatible con la versión anterior. Idempotente.
BEGIN;
ALTER TABLE me_pagos DROP CONSTRAINT IF EXISTS me_pagos_agencia_cobro_check;
ALTER TABLE me_pagos ADD CONSTRAINT me_pagos_agencia_cobro_check
  CHECK (agencia_cobro IS NULL OR agencia_cobro IN ('destino', 'origen', 'casillero', 'entrega'));
COMMIT;
