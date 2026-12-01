-- 201 · «Otra agencia» → envío «Casillero» (01-12, el dueño): tercera opción junto a Cobro Destino y Pagado en Origen.
-- Solo amplía la restricción de me_pagos.agencia_cobro ('destino' | 'origen' | 'casillero'). envio_metodo guarda
-- 'Casillero' (los otros dos siguen guardando 'Cobro a destino' / 'Pagado en origen' como el portal de MercadoEnvíos).
-- Compatible con la versión anterior (la vieja solo escribe destino/origen). Idempotente.
ALTER TABLE me_pagos DROP CONSTRAINT IF EXISTS me_pagos_agencia_cobro_check;
ALTER TABLE me_pagos ADD CONSTRAINT me_pagos_agencia_cobro_check
  CHECK (agencia_cobro IS NULL OR agencia_cobro IN ('destino', 'origen', 'casillero'));
