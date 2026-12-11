#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_DIR="${COPILOT_HOME:-$HOME/.copilot}/extensions/ace-attorney"

mkdir -p "$TARGET_DIR/ui"
cp "$REPO_DIR/extension/extension.mjs" "$TARGET_DIR/"
cp "$REPO_DIR/extension/director.mjs" "$TARGET_DIR/"
cp "$REPO_DIR/extension/assets.mjs" "$TARGET_DIR/"
cp "$REPO_DIR/extension/ui/"* "$TARGET_DIR/ui/"

echo "Installed ace-attorney canvas extension to $TARGET_DIR"
echo "Run extensions_reload (or restart Copilot) to pick up changes."
