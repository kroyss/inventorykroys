-- 200 · «Otra agencia» (29-11, el dueño): ventas de MercadoLibre que el comprador pide enviar por MRW, Domesa u otra
-- agencia (cobro a destino o pagado en origen). No llenan el formulario de MercadoEnvíos, así que no entraban a Pagos ME
-- ni a Despachos y les seguían llegando los recordatorios de pago.
--
-- Pagos ME (me_pagos): el pedido se crea desde Mensajes con origen = 'agencia'. Se reutilizan las columnas de siempre:
--   carrier       = nombre de la agencia normalizado (MRW, DOMESA…)
--   envio_metodo  = 'Cobro a destino' / 'Pagado en origen'
--   envio_opcion  = 'Otra agencia'
--   guia_path     = la etiqueta que arma el sistema (PDF) · comprobante_path = imagen del chat o archivo subido
-- y se agregan:
--   origen        'me' (traído del portal, lo de siempre) o 'agencia'
--   agencia_datos los datos de envío tal cual se pegaron
--   agencia_cobro 'destino' / 'origen'
-- El Vigilante no pisa un pedido con origen 'agencia' (route vigilante/orden).
--
-- Despachos: la etiqueta entra con carrier = 'AGENCIA' y su agencia; un manifiesto por agencia (manifest_agencias:
-- {"MRW": "/ruta.pdf"}). guia_final pasa a 40 caracteres (las guías de MRW son más largas y alfanuméricas).
--
-- Compatible con la versión anterior (solo agrega; ampliar un VARCHAR no reescribe la tabla). Idempotente.
ALTER TABLE me_pagos ADD COLUMN IF NOT EXISTS origen TEXT NOT NULL DEFAULT 'me';
ALTER TABLE me_pagos ADD COLUMN IF NOT EXISTS agencia_datos TEXT;
ALTER TABLE me_pagos ADD COLUMN IF NOT EXISTS agencia_cobro TEXT;
ALTER TABLE me_pagos ADD COLUMN IF NOT EXISTS agencia_por INTEGER REFERENCES users(id);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'me_pagos_origen_check') THEN
    ALTER TABLE me_pagos ADD CONSTRAINT me_pagos_origen_check CHECK (origen IN ('me', 'agencia'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'me_pagos_agencia_cobro_check') THEN
    ALTER TABLE me_pagos ADD CONSTRAINT me_pagos_agencia_cobro_check CHECK (agencia_cobro IS NULL OR agencia_cobro IN ('destino', 'origen'));
  END IF;
END $$;

ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS agencia TEXT;
ALTER TABLE despacho_etiquetas ALTER COLUMN guia_final TYPE VARCHAR(40);
ALTER TABLE despacho_jornadas  ADD COLUMN IF NOT EXISTS manifest_agencias JSONB;
