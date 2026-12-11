#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COPILOT_DIR="${COPILOT_HOME:-$HOME/.copilot}"
TARGET_DIR="$COPILOT_DIR/extensions/ace-attorney"
SKILL_DIR="$COPILOT_DIR/skills/ace-attorney"

mkdir -p "$TARGET_DIR/ui" "$SKILL_DIR"
cp "$REPO_DIR/extension/extension.mjs" "$TARGET_DIR/"
cp "$REPO_DIR/extension/director.mjs" "$TARGET_DIR/"
cp "$REPO_DIR/extension/assets.mjs" "$TARGET_DIR/"
cp "$REPO_DIR/extension/ui/"* "$TARGET_DIR/ui/"
cp "$REPO_DIR/skill/SKILL.md" "$SKILL_DIR/SKILL.md"

echo "Installed ace-attorney canvas extension to $TARGET_DIR"
echo "Installed /ace-attorney skill to $SKILL_DIR"
echo "Run extensions_reload (or restart Copilot) to pick up changes."
