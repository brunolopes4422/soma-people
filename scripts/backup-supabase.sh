#!/usr/bin/env bash
# Backup completo e criptografado do Supabase (Soma People).
# Entradas (variáveis de ambiente):
#   DB_URL             string de conexão Postgres (Session pooler do Supabase, porta 5432)
#   BACKUP_PASSPHRASE  senha para criptografar o arquivo final (AES-256)
#   OUT_DIR            pasta de saída (padrão: ./backup-out)
# Gera:  $OUT_DIR/soma-backup-<data>.tar.gz.enc  (+ .sha256)
set -euo pipefail

: "${DB_URL:?DB_URL não definida}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE não definida}"
OUT_DIR="${OUT_DIR:-./backup-out}"
TS="$(date -u +%Y-%m-%d_%H%M)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$OUT_DIR" "$WORK/pkg"

echo "▶ 1/5 Dump do schema public (estrutura + dados, formato custom)"
pg_dump "$DB_URL" --schema=public --format=custom --no-owner --no-privileges -f "$WORK/pkg/public.dump"

echo "▶ 2/5 Dump dos dados de auth (usuários/logins) e storage (metadados)"
{
  echo "SET session_replication_role = replica;"
  pg_dump "$DB_URL" --data-only --schema=auth --schema=storage --no-owner --no-privileges
} > "$WORK/pkg/auth_storage_data.sql"

echo "▶ 3/5 Validação"
pg_restore --list "$WORK/pkg/public.dump" > "$WORK/pkg/public.lista.txt"
[ "$(stat -c %s "$WORK/pkg/public.dump")" -gt 10000 ] || { echo "❌ dump do public pequeno demais"; exit 1; }
grep -q "COPY auth.users" "$WORK/pkg/auth_storage_data.sql" || { echo "❌ dump de auth sem a tabela de usuários"; exit 1; }
# Inventário de linhas por tabela (para conferir depois da restauração)
psql "$DB_URL" -Atc "select schemaname||'.'||relname||'|'||n_live_tup from pg_stat_user_tables where schemaname in ('public','auth') order by 1" > "$WORK/pkg/contagens.txt"
echo "gerado_em_utc=$TS" > "$WORK/pkg/INFO.txt"

echo "▶ 4/5 Compactando"
tar -C "$WORK/pkg" -czf "$WORK/soma-backup-$TS.tar.gz" .

echo "▶ 5/5 Criptografando (AES-256, PBKDF2)"
ENC="$OUT_DIR/soma-backup-$TS.tar.gz.enc"
openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSPHRASE -in "$WORK/soma-backup-$TS.tar.gz" -out "$ENC"
( cd "$OUT_DIR" && sha256sum "$(basename "$ENC")" > "$(basename "$ENC").sha256" )

echo "✅ Backup pronto: $ENC ($(du -h "$ENC" | cut -f1))"
echo "ARQUIVO=$ENC" >> "${GITHUB_OUTPUT:-/dev/null}"