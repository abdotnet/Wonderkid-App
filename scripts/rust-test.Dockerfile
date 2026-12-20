# Compiles and tests the Rust core on Linux, for machines without the Windows C++ tools.
# This does not prove the Windows build.
FROM rust:1-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends \
    libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev
