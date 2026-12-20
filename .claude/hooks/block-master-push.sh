#!/usr/bin/env bash
# Blocks any `git push` that would land on master/main.
#
# Enforces the working agreement in CLAUDE.md: Claude branches and opens a PR;
# Adrian merges. A push to master deploys straight to production, so this is a
# hook rather than a convention.
#
# Pushing a feature branch is allowed and expected.
#
# Wired up as a PreToolUse hook on Bash in .claude/settings.json.
# Exit 0 = allow, exit 2 = block (stderr is shown to Claude).

set -uo pipefail

payload=$(cat)

# Read one field (a dotted path) out of the hook payload. Node is always present
# here (this is a Node project) and avoids depending on python3 / Xcode CLT.
field() {
  printf '%s' "$payload" | node -e '
    let s = "";
    process.stdin.on("data", d => s += d).on("end", () => {
      try {
        const v = process.argv[1].split(".").reduce((o, k) => o?.[k], JSON.parse(s));
        process.stdout.write(typeof v === "string" ? v : "");
      } catch { process.stdout.write(""); }
    });
  ' "$1" 2>/dev/null
}

command=$(field tool_input.command)

# `git push` or `git -C <dir> push`; the dir may be quoted.
push_re='git[[:space:]]+(-C[[:space:]]+("[^"]*"|'"'"'[^'"'"']*'"'"'|[^[:space:]]+)[[:space:]]+)?push'

# Not a push? Nothing to do.
if ! printf '%s' "$command" | grep -Eq "$push_re"; then
  exit 0
fi

# Case 1: master/main named explicitly.
# Catches `git push origin master`, `git push -f origin HEAD:main`, etc.
if printf '%s' "$command" | grep -Eq "${push_re}([^&|;]*)\b(master|main)\b"; then
  echo "BLOCKED: that command pushes to master/main." >&2
  echo "Push a feature branch and open a PR instead — see the working agreement in CLAUDE.md." >&2
  exit 2
fi

# Case 2: a bare `git push` while sitting on master/main.
# Check the repo the push actually runs in: the session's own cwd from the
# payload (a worktree has its own branch, unlike $CLAUDE_PROJECT_DIR, which is
# the main checkout), or the `-C <dir>` the command names.
dir=$(field cwd)
dir=${dir:-${CLAUDE_PROJECT_DIR:-.}}
if [[ "$command" =~ $push_re ]] && [ -n "${BASH_REMATCH[2]}" ]; then
  c_dir=${BASH_REMATCH[2]}
  c_dir=${c_dir#[\"\']}; c_dir=${c_dir%[\"\']}
  case "$c_dir" in
    "~"|"~/"*) c_dir="$HOME${c_dir#\~}" ;;
  esac
  case "$c_dir" in
    /*) dir=$c_dir ;;
    *) dir="$dir/$c_dir" ;;
  esac
fi

branch=$(git -C "$dir" rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
if [ "$branch" = "master" ] || [ "$branch" = "main" ]; then
  echo "BLOCKED: current branch is '$branch', so this push would land on it." >&2
  echo "Create a feature branch and open a PR instead — see the working agreement in CLAUDE.md." >&2
  exit 2
fi

exit 0
