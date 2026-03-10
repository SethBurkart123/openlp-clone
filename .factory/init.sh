#!/usr/bin/env bash
set -euo pipefail

repo_root="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
cd "$repo_root"

if [ -f "package.json" ]; then
  bun install
fi

mkdir -p "$repo_root/data"

if [ -f "drizzle.config.ts" ]; then
  bun run --filter @worship-presenter/server db:migrate
fi

echo "Environment setup complete at $repo_root"
