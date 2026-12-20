#!/bin/sh
# Usage (Git Bash, repository root): sh scripts/rust-test.sh
# Run `npm run build -w apps/desktop` first: Tauri embeds the built UI at compile time.
set -e
docker image inspect desktopgames-rust >/dev/null 2>&1 || docker build -q -t desktopgames-rust -f scripts/rust-test.Dockerfile scripts
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$(pwd -W 2>/dev/null || pwd)/apps/desktop:/app" \
  -v desktopgames-target:/target -v desktopgames-cargo:/usr/local/cargo/registry \
  -e CARGO_TARGET_DIR=/target -w /app/src-tauri desktopgames-rust cargo test
