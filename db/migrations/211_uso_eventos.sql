-- 211 · Quién usa qué (06-12-2026, el dueño): cada pantalla que abre cada usuario y unos pocos momentos clave
-- (abrir Ayuda, Actualizar desde ML, guardar el Catálogo PDF…). GLOBAL (sin RLS, como soporte_accesos): solo la lee
-- Plataforma. UNA fila por usuario + pantalla + día (veces = cuántas veces entró ese día, con 3 min entre una y otra):
-- con las cuentas de hoy son pocos miles de filas por día. Se borra lo de más de 12 meses (lib/uso.ts).
-- Solo agrega (compatible con la versión anterior durante la subida sin corte). Idempotente.
CREATE TABLE IF NOT EXISTS uso_eventos (
  empresa_id INTEGER     NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
  user_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo       TEXT        NOT NULL CHECK (tipo IN ('vista', 'accion')),
  clave      TEXT        NOT NULL CHECK (length(clave) BETWEEN 1 AND 120),
  dia        DATE        NOT NULL,
  veces      INTEGER     NOT NULL DEFAULT 1,
  primera    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultima     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, user_id, tipo, clave, dia)
);
CREATE INDEX IF NOT EXISTS uso_eventos_dia_idx ON uso_eventos (dia);
CREATE INDEX IF NOT EXISTS uso_eventos_clave_idx ON uso_eventos (tipo, clave, dia);
GRANT SELECT, INSERT, UPDATE, DELETE ON uso_eventos TO inventory_app;
