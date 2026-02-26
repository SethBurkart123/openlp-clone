#!/bin/bash
set -e

cd /Users/sethburkart/Documents/Coding/openlp-clone

# Install dependencies (idempotent)
if [ -f "package.json" ]; then
  bun install
fi

# Create data directory for SQLite if it doesn't exist
mkdir -p data

# Run database migrations if migration files exist
if [ -d "drizzle" ]; then
  bun run packages/server/src/db/migrate.ts 2>/dev/null || true
fi

echo "Environment setup complete."
