#!/bin/bash
set -eu
cd "$(dirname "$0")"
node_modules/.bin/vite build --config vite.private.ts
cp index.html dist/
