#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Load local env files if present (do not echo values)
set -a
[ -f .env ] && . ./.env
[ -f .env.local ] && . ./.env.local
set +a

REF="${SUPABASE_PROJECT_REF:-noehiymdvjjbgsnemaia}"
export SUPABASE_YES=1

if [ -n "${SUPABASE_ACCESS_TOKEN:-}" ]; then
  echo "Applying migrations via Supabase access token to project $REF ..."
  npx supabase db push --remote="$REF" --yes --include-all
  exit $?
fi

if [ -n "${SUPABASE_DB_PASSWORD:-}" ]; then
  echo "Applying migrations via DB password to project $REF ..."
  # Prefer pooler IPv4; region autodetection via CLI --remote + password
  npx supabase db push --remote="$REF" --password "$SUPABASE_DB_PASSWORD" --yes --include-all
  exit $?
fi

if [ -n "${DATABASE_URL:-}" ]; then
  echo "Applying migrations via DATABASE_URL ..."
  npx supabase db push --db-url "$DATABASE_URL" --yes --include-all
  exit $?
fi

echo "Missing SUPABASE_ACCESS_TOKEN or SUPABASE_DB_PASSWORD (or DATABASE_URL)." >&2
exit 2
