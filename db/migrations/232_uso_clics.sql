-- 232 · Gestor de eventos (21-12-2026, el dueño; sigue a la 211/212). Tres cosas, todas solo agregan (compatibles con la
-- subida sin corte) e idempotentes:
--  1) tipo 'clic' en uso_eventos: clave «/ruta#botón», UNA fila por usuario + botón + día (veces suma).
--  2) tipo 'boton' en uso_eventos: el botón SE MOSTRÓ en esa pantalla (catálogo vivo, una vez por pantalla y día por
--     navegador). «Nunca usado» = botones mostrados que nadie tocó.
--  3) uso_automaticos: cuántas veces corrió cada automatización (IA, calificaciones, Pagos ME…) por empresa y día.
--     GLOBAL (sin RLS, como uso_eventos): solo la lee Plataforma. empresa_id 0 = del sistema (sin empresa).
ALTER TABLE uso_eventos DROP CONSTRAINT IF EXISTS uso_eventos_tipo_check;
ALTER TABLE uso_eventos ADD CONSTRAINT uso_eventos_tipo_check CHECK (tipo IN ('vista', 'accion', 'radar', 'clic', 'boton'));

CREATE TABLE IF NOT EXISTS uso_automaticos (
  empresa_id  INTEGER     NOT NULL,
  clave       TEXT        NOT NULL CHECK (length(clave) BETWEEN 1 AND 60),
  dia         DATE        NOT NULL,
  ejecuciones INTEGER     NOT NULL DEFAULT 0,
  items       INTEGER     NOT NULL DEFAULT 0,
  fallos      INTEGER     NOT NULL DEFAULT 0,
  ultima      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, clave, dia)
);
CREATE INDEX IF NOT EXISTS uso_automaticos_dia_idx ON uso_automaticos (dia);
GRANT SELECT, INSERT, UPDATE, DELETE ON uso_automaticos TO inventory_app;
