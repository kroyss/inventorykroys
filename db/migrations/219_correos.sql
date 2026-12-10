-- 219 · Correos a los usuarios (10-12-2026, el dueño: Fase 1 + Fase 2 juntas). Todo sale por Resend (lib/correo.ts).
-- Fase 1, correos del sistema: bienvenida con «Confirmar mi correo», la prueba o el plan vence en 3 días, venció,
--   pago aprobado / rechazado. Fase 2, boletines: se escriben y envían desde Plataforma → Comunicación → Correos.
-- users: email_confirmado_at (tocó el enlace del correo), correo_novedades (NULL = no eligió, recibe boletines;
--   FALSE = se dio de baja; TRUE = los pidió) y correo_token (enlaces de confirmar y de baja sin iniciar sesión).
-- correos_enviados: TODOS los correos pasan por aquí (cola + historial). (tipo, clave) único: cada aviso sale UNA vez.
--   El plan gratis de Resend da 100 por día: la cola respeta un tope diario y lo que no entra sale al otro día.
-- correo_boletines: lo que escribe el dueño; al enviarlo se arma una fila por persona en correos_enviados.
-- Tablas GLOBALES (sin empresa_id ni RLS, como users): solo las usa dbGlobal(). Solo agrega. Idempotente.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_confirmado_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS correo_novedades    BOOLEAN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS correo_token        TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_correo_token ON users (correo_token) WHERE correo_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS correo_boletines (
  id           SERIAL PRIMARY KEY,
  asunto       TEXT NOT NULL,
  cuerpo       TEXT NOT NULL,                       -- texto: párrafos separados por línea en blanco, **negrita**, enlaces solos
  boton_texto  TEXT,
  boton_url    TEXT,
  destino      TEXT NOT NULL DEFAULT 'todos' CHECK (destino IN ('todos', 'prueba', 'plan', 'vencidos')),
  estado       TEXT NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'enviando', 'enviado')),
  total        INTEGER,
  creado_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  creado_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  enviado_at   TIMESTAMPTZ
);
GRANT SELECT, INSERT, UPDATE, DELETE ON correo_boletines TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE correo_boletines_id_seq TO inventory_app;

CREATE TABLE IF NOT EXISTS correos_enviados (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  para        TEXT NOT NULL,
  tipo        TEXT NOT NULL,                        -- bienvenida | confirmar | vence | vencio | pago_aprobado | pago_rechazado | boletin
  clave       TEXT NOT NULL,                        -- evita repetir: p. ej. 'u12:o5:2026-12-20'
  asunto      TEXT NOT NULL,
  html        TEXT NOT NULL,
  texto       TEXT NOT NULL,
  boletin_id  INTEGER REFERENCES correo_boletines(id) ON DELETE CASCADE,
  baja_url    TEXT,                                 -- boletines: List-Unsubscribe (baja con un clic)
  estado      TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'enviando', 'enviado', 'error', 'omitido')),
  intentos    SMALLINT NOT NULL DEFAULT 0,
  error       TEXT,
  creado_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tomado_at   TIMESTAMPTZ,                          -- cuándo lo tomó la cola (si se queda «enviando» 10 min, vuelve)
  enviado_at  TIMESTAMPTZ,
  UNIQUE (tipo, clave)
);
CREATE INDEX IF NOT EXISTS idx_correos_enviados_cola ON correos_enviados (estado, id) WHERE estado IN ('pendiente', 'enviando');
CREATE INDEX IF NOT EXISTS idx_correos_enviados_dia ON correos_enviados (enviado_at) WHERE enviado_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_correos_enviados_boletin ON correos_enviados (boletin_id) WHERE boletin_id IS NOT NULL;
GRANT SELECT, INSERT, UPDATE, DELETE ON correos_enviados TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE correos_enviados_id_seq TO inventory_app;
