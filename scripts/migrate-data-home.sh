#!/usr/bin/env bash
# One-time migration: move hub user data out of a combined repo checkout into the
# data home (HUB_ROOT or ~/.hub). Idempotent; backs up before moving.
set -euo pipefail

REPO="${1:-$HOME/Developer/hub}"
DEST="${HUB_ROOT:-$HOME/.hub}"
ITEMS=(inbox.md inbox.archive.md registry.md themes.md relations.md notes ideas)

mkdir -p "$DEST" "$DEST/.state"
BACKUP="$REPO/.migration-backup-$(date +%s)"
mkdir -p "$BACKUP"
echo "Migrating hub data: $REPO -> $DEST (backup: $BACKUP)"

for it in "${ITEMS[@]}"; do
  if [ -e "$REPO/$it" ]; then
    cp -R "$REPO/$it" "$BACKUP/"
    if [ -e "$DEST/$it" ]; then
      echo "  skip (already at dest): $it"
    else
      mv "$REPO/$it" "$DEST/"
      echo "  moved: $it"
    fi
  fi
done

# Stop tracking the data files in git (no error if untracked).
( cd "$REPO" && git rm -r --cached --ignore-unmatch "${ITEMS[@]}" >/dev/null 2>&1 || true )

# Seed the dispatcher CLAUDE.md if absent.
if [ ! -e "$DEST/CLAUDE.md" ] && [ -e "$REPO/templates/data-home-CLAUDE.md" ]; then
  cp "$REPO/templates/data-home-CLAUDE.md" "$DEST/CLAUDE.md"
  echo "  seeded: CLAUDE.md (dispatcher)"
fi

echo "Done. Review $DEST, then commit the .gitignore change in $REPO."
