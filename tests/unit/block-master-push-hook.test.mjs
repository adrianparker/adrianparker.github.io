import { expect } from "chai";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// The PreToolUse hook in .claude/settings.json that stops Claude pushing to
// master. It has to read the branch of the repo the push runs in: the session's
// own cwd (a worktree has its own branch) or a `git -C <dir>`, never just
// $CLAUDE_PROJECT_DIR, which is the main checkout.
const HOOK = resolve(".claude/hooks/block-master-push.sh");
const PUSH = ["git", "push"].join(" ");

function initRepo(dir, branch) {
  execFileSync("git", ["init", "-q", "-b", branch, dir]);
  // An unborn branch has no HEAD to read, so give it one commit.
  execFileSync("git", ["-C", dir, "-c", "user.name=test", "-c", "user.email=test@example.com",
    "commit", "-q", "--allow-empty", "-m", "init"]);
}

describe("block-master-push hook", () => {
  let root, onMaster, onFeature;

  before(() => {
    root = mkdtempSync(join(tmpdir(), "push-hook-"));
    onMaster = join(root, "main-checkout");
    onFeature = join(root, "worktree");
    initRepo(onMaster, "master");
    initRepo(onFeature, "feature");
  });

  after(() => rmSync(root, { recursive: true, force: true }));

  function hook(command, { cwd, projectDir = onMaster } = {}) {
    const payload = { tool_input: { command } };
    if (cwd) payload.cwd = cwd;
    return spawnSync("bash", [HOOK], {
      input: JSON.stringify(payload),
      env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
      encoding: "utf8"
    }).status;
  }

  it("is committed as executable", () => {
    const entry = execFileSync("git", ["ls-files", "-s", ".claude/hooks/block-master-push.sh"], { encoding: "utf8" });
    expect(entry.split(" ")[0]).to.equal("100755");
  });

  it("allows commands that are not a push", () => {
    expect(hook("ls -la", { cwd: onMaster })).to.equal(0);
    expect(hook("git commit -m 'push it'", { cwd: onMaster })).to.equal(0);
  });

  it("allows a bare push from a session whose cwd is on a feature branch", () => {
    expect(hook(PUSH, { cwd: onFeature })).to.equal(0);
    expect(hook(`${PUSH} -u origin feature`, { cwd: onFeature })).to.equal(0);
  });

  it("blocks a bare push from a session whose cwd is on master", () => {
    expect(hook(PUSH, { cwd: onMaster, projectDir: onFeature })).to.equal(2);
  });

  it("blocks naming master or main explicitly, whatever the branch", () => {
    expect(hook(`${PUSH} origin master`, { cwd: onFeature })).to.equal(2);
    expect(hook(`${PUSH} -f origin HEAD:main`, { cwd: onFeature })).to.equal(2);
    expect(hook(`git -C ${onFeature} push origin main`, { cwd: onFeature })).to.equal(2);
  });

  it("checks the repo named by git -C, absolute, quoted or relative", () => {
    expect(hook(`git -C ${onMaster} push`, { cwd: onFeature })).to.equal(2);
    expect(hook(`git -C "${onFeature}" push`, { cwd: onMaster })).to.equal(0);
    expect(hook(`git -C '${onFeature}' push`, { cwd: onMaster })).to.equal(0);
    expect(hook("git -C ../main-checkout push", { cwd: onFeature })).to.equal(2);
    expect(hook("git -C worktree push", { cwd: root })).to.equal(0);
  });

  it("falls back to $CLAUDE_PROJECT_DIR when the payload has no cwd", () => {
    expect(hook(PUSH, { projectDir: onMaster })).to.equal(2);
    expect(hook(PUSH, { projectDir: onFeature })).to.equal(0);
  });
});
