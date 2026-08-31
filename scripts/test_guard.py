#!/usr/bin/env python3
"""
NovaPay Test Guard — pytest runner with Claude Code integration.

Usage:
  python scripts/test_guard.py              # semi mode (default)
  python scripts/test_guard.py --mode manual
  python scripts/test_guard.py --mode semi
  python scripts/test_guard.py --mode auto
  python scripts/test_guard.py --pdb        # drop into pdb on first failure

Modes:
  manual   Run tests, print failures, stop. You fix it.
  semi     Run tests, ask "Debug with pdb? y/N", then "Run Claude Code? y/N".
  auto     Run tests, auto-invoke claude (no permission prompts), re-run up to
           3 rounds. Fully hands-off.

--pdb flag:
  Runs pytest once (capturing output for Claude Code), then reruns the same
  test suite interactively with --pdb -s so you can step through the failure.
  Works with any mode. The pre-push hook does NOT pass --pdb (non-interactive).

Claude Code must be installed and on PATH (https://claude.ai/download).
"""
from __future__ import annotations

import argparse
import subprocess
import sys
import os
from pathlib import Path

# ── Paths ──────────────────────────────────────────────────────────────────────
ROOT    = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"

# ── Config ─────────────────────────────────────────────────────────────────────
MAX_AUTO_ROUNDS = 3
PYTEST_FLAGS    = ["tests/", "-v", "--tb=short"]


# ── Helpers ───────────────────────────────────────────────────────────────────

def run_tests() -> tuple[int, str]:
    """Run pytest (output captured) and return (exit_code, combined_output)."""
    result = subprocess.run(
        [sys.executable, "-m", "pytest"] + PYTEST_FLAGS,
        cwd=BACKEND,
        capture_output=True,
        text=True,
    )
    return result.returncode, result.stdout + result.stderr


def run_tests_interactive_pdb() -> int:
    """Rerun pytest with --pdb -s so the debugger drops in on first failure.
    Output is NOT captured — it flows directly to the terminal so pdb is usable.
    Returns the pytest exit code."""
    print("\n🐛  Launching pdb session (pytest --pdb -s) …")
    print("    Commands inside pdb: n (next), s (step), c (continue), q (quit)\n")
    result = subprocess.run(
        [sys.executable, "-m", "pytest"] + PYTEST_FLAGS + ["--pdb", "-s"],
        cwd=BACKEND,
        # No capture — stdin/stdout/stderr stay connected to the terminal
    )
    return result.returncode


def build_claude_prompt(pytest_output: str) -> str:
    return f"""\
Fix the failing pytest tests in the NovaPay backend.

Project context:
- Python 3.9.5, FastAPI backend at ./backend/
- Models  : backend/models.py  (Pydantic v2, snake_case → camelCase via alias_generator)
- Agents  : backend/agents/tier1_router.py, tier2_concierge.py, tier3_risk.py,
            tier4_compliance.py, tier5_auditor.py
- Tests   : backend/tests/
- All files use `from __future__ import annotations` for PEP 563 compat.

Rules:
1. Fix source files (agents or models.py). Do NOT edit test files unless a test
   is asserting something demonstrably wrong about the implementation.
2. Never touch backend/.env or any file containing secrets.
3. After each fix, confirm it is consistent with the Pydantic model definitions.

Full pytest output:
---
{pytest_output}
---
"""


def find_claude() -> str | None:
    """Find the claude executable, trying common names and Windows variants."""
    import shutil
    import glob

    # Explicit override always wins
    if os.environ.get("CLAUDE_CMD"):
        return os.environ["CLAUDE_CMD"]

    # Standard PATH lookup
    candidates = ["claude", "claude.cmd", "claude.exe"] if sys.platform == "win32" else ["claude"]
    for name in candidates:
        if shutil.which(name):
            return name

    # Windows packaged-app fallback: Claude Code installs under a versioned path
    # that isn't always on PATH. Find the highest version automatically.
    if sys.platform == "win32":
        pattern = os.path.expandvars(
            r"%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude\claude-code\*\claude.exe"
        )
        matches = sorted(glob.glob(pattern))  # sorted → last entry = highest version
        if matches:
            return matches[-1]

    return None


def invoke_claude(prompt: str, *, auto: bool) -> None:
    """
    Launch `claude` CLI with the given prompt.
    auto=True  → adds --dangerously-skip-permissions (no per-tool confirmations).
    auto=False → fully interactive; user watches and can intervene.
    Output flows straight to the terminal — no capture.
    """
    claude_bin = find_claude()
    if not claude_bin:
        print(
            "\n⚠️   Claude Code CLI not found.\n"
            "    Tried: claude, claude.cmd, claude.exe\n"
            "    Options:\n"
            "      1. Install from https://claude.ai/download\n"
            "      2. Set CLAUDE_CMD env var to the full path of your claude binary\n"
            "         e.g.  set CLAUDE_CMD=C:\\path\\to\\claude.exe\n"
        )
        sys.exit(1)

    cmd = [claude_bin]
    if auto:
        cmd.append("--dangerously-skip-permissions")
    cmd.append(prompt)

    subprocess.run(cmd, cwd=ROOT)


def print_banner(mode: str) -> None:
    width = 60
    print("=" * width)
    print(f"  🧪  NovaPay Test Guard  |  mode: {mode}")
    print("=" * width)


# ── Main ──────────────────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(description="NovaPay test runner with Claude Code integration.")
    parser.add_argument(
        "--mode",
        choices=["manual", "semi", "auto"],
        default="semi",
        help="Fix mode (default: semi)",
    )
    parser.add_argument(
        "--pdb",
        action="store_true",
        default=False,
        help="On failure: rerun pytest interactively with --pdb -s before Claude Code prompt",
    )
    args = parser.parse_args()
    mode: str = args.mode
    use_pdb: bool = args.pdb

    print_banner(mode)
    print()

    # ── Initial test run ──────────────────────────────────────────────────────
    exit_code, output = run_tests()
    print(output)

    if exit_code == 0:
        print("✅  All tests passed.\n")
        sys.exit(0)

    # Count failures for the summary line
    fail_count = sum(1 for line in output.splitlines() if " FAILED" in line or " ERROR" in line)
    print(f"❌  {fail_count} test(s) failed.\n")

    # ── pdb pass (any mode) ───────────────────────────────────────────────────
    if use_pdb:
        try:
            pdb_answer = input("→  Drop into pdb debugger now? (y/N): ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            pdb_answer = "n"
        if pdb_answer == "y":
            run_tests_interactive_pdb()
            print()  # spacer after pdb session

    # ── Manual ────────────────────────────────────────────────────────────────
    if mode == "manual":
        print("Manual mode — review the output above and fix by hand.")
        sys.exit(exit_code)

    # ── Semi ──────────────────────────────────────────────────────────────────
    elif mode == "semi":
        try:
            answer = input("→  Run Claude Code to diagnose and fix? (y/N): ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            print("\nAborted.")
            sys.exit(exit_code)

        if answer != "y":
            print("Skipped. Fix manually or re-run with --mode auto.")
            sys.exit(exit_code)

        print("\n🤖  Launching Claude Code (interactive)…\n")
        invoke_claude(build_claude_prompt(output), auto=False)
        # After Claude exits, let the user re-run manually or via pre-push
        print("\nDone. Re-run `python scripts/test_guard.py` to verify the fix.")

    # ── Auto ──────────────────────────────────────────────────────────────────
    elif mode == "auto":
        for round_num in range(1, MAX_AUTO_ROUNDS + 1):
            print(f"\n🤖  Auto-fix round {round_num}/{MAX_AUTO_ROUNDS}…\n")
            invoke_claude(build_claude_prompt(output), auto=True)

            print(f"\n🔄  Re-running tests after round {round_num}…\n")
            exit_code, output = run_tests()
            print(output)

            if exit_code == 0:
                print(f"✅  All tests passed after {round_num} auto-fix round(s).\n")
                sys.exit(0)

            fail_count = sum(1 for line in output.splitlines() if " FAILED" in line or " ERROR" in line)
            print(f"❌  Still {fail_count} failure(s) after round {round_num}.")

        print(
            f"\n⛔  Could not fix all failures in {MAX_AUTO_ROUNDS} rounds.\n"
            "    Run `python scripts/test_guard.py --mode semi` to step through manually."
        )
        sys.exit(1)


if __name__ == "__main__":
    main()
