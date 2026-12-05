#!/bin/sh
# 05-12-2026 (mig 210): carga la tasa BCV con decimales (official_exacta) en los días que ya tienen fila y no la tienen,
# desde el histórico de dolarapi. Solo la usa la conciliación de la factura de ML. Idempotente (solo llena vacías).
# Uso en el VPS:  ./scripts/tasa-exacta-historico.sh [contenedor] [base]   (por defecto inventory_db / inventory)
set -e
CONT=${1:-inventory_db}
BASE=${2:-inventory}
curl -sf -m 30 "https://ve.dolarapi.com/v1/historicos/dolares/oficial" | python3 -c '
import json, sys
d = json.load(sys.stdin)
print("BEGIN;")
n = 0
for x in d:
    f, p = x.get("fecha"), x.get("promedio")
    if f and p and f >= "2026-01-01":
        print("UPDATE venezuela_exchange_rates SET official_exacta = %.4f WHERE rate_date = DATE %s AND official_exacta IS NULL;" % (float(p), chr(39) + f + chr(39)))
        n += 1
print("COMMIT;")
print("SELECT COUNT(*) FILTER (WHERE official_exacta IS NOT NULL) AS con_decimales, COUNT(*) AS filas FROM venezuela_exchange_rates WHERE rate_date >= DATE %s;" % (chr(39) + "2026-01-01" + chr(39)))
sys.stderr.write("dias en el historico: %d\n" % n)
' | docker exec -i "$CONT" psql -q -U postgres -d "$BASE" -v ON_ERROR_STOP=1
