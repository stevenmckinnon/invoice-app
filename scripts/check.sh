#!/usr/bin/env bash
# The checks a pull request must pass, apart from e2e (`pnpm test:e2e`).
# Works from the main checkout, a worktree or a fresh clone. Runs every check,
# then lists what failed.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit 1

# Set here because the process environment outranks every .env file: this can
# only ever migrate and test the local container, whatever .env.local says.
export DATABASE_URL="postgresql://caley:caley@localhost:55432/caley_dev"
export TEST_DATABASE_URL="$DATABASE_URL"

db_ready() { (exec 3<>/dev/tcp/127.0.0.1/55432) 2>/dev/null; }

# Sets the project up; a failure here makes the checks below meaningless
pnpm install --frozen-lockfile || { echo "check: install failed" >&2; exit 1; }

if ! db_ready; then
  # The container's name is fixed, so a worktree can't `compose up` a second
  # one: start the existing container, and create it only if there is none.
  docker start caley-dev-db 2>/dev/null || docker compose -f compose.yaml up -d --wait
  for _ in $(seq 30); do db_ready && break; sleep 1; done
fi
db_ready || { echo "check: no database on localhost:55432. Is Docker running?" >&2; exit 1; }

pnpm prisma generate || { echo "check: prisma generate failed" >&2; exit 1; }
pnpm prisma migrate deploy || { echo "check: migrations failed" >&2; exit 1; }

# These don't depend on each other, so they run side by side. Each writes to its
# own log, printed whole once it's done, so their output doesn't interleave.
checks=(lint typecheck test)
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
pids=()
for check in "${checks[@]}"; do
  pnpm "$check" >"$logs/$check" 2>&1 &
  pids+=($!)
done

failed=()
for i in "${!checks[@]}"; do
  wait "${pids[$i]}" || failed+=("${checks[$i]}")
  echo "── ${checks[$i]}"
  cat "$logs/${checks[$i]}"
done

if [ ${#failed[@]} -gt 0 ]; then
  echo "check: failed: ${failed[*]}" >&2
  exit 1
fi
echo "check: all passed"
