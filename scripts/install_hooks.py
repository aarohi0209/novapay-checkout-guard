#!/usr/bin/env python3
"""
Install NovaPay git hooks.

Run once after cloning:
  python scripts/install_hooks.py
"""
from __future__ import annotations

import shutil
import stat
import sys
from pathlib import Path

ROOT       = Path(__file__).resolve().parent.parent
HOOKS_DIR  = ROOT / ".git" / "hooks"
SCRIPTS    = ROOT / "scripts"

HOOKS = {
    "pre-push": SCRIPTS / "pre-push",
}


def install() -> None:
    if not HOOKS_DIR.exists():
        print("❌  .git/hooks not found — are you in the repo root?")
        sys.exit(1)

    for hook_name, src in HOOKS.items():
        dst = HOOKS_DIR / hook_name
        shutil.copy2(src, dst)
        # Make executable (no-op on Windows, required on Unix/macOS/Git Bash)
        dst.chmod(dst.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        print(f"✅  Installed {hook_name} → {dst}")

    print("\nHooks installed. The pre-push guard will run before every `git push`.")
    print("Bypass with: git push --no-verify")


if __name__ == "__main__":
    install()
