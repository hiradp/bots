import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import hooks from "../codex/hooks.json" with { type: "json" };

const home = mkdtempSync(join(tmpdir(), "codex-home-"));
after(() => rmSync(home, { recursive: true, force: true }));
mkdirSync(join(home, ".codex"));
symlinkSync(
  new URL("../codex/guardrails.mjs", import.meta.url),
  join(home, ".codex/guardrails.mjs"),
);
symlinkSync(
  new URL("../claude/hooks/workspace-context.sh", import.meta.url),
  join(home, ".codex/workspace-context.sh"),
);
function guard(command, cwd = home, workdir) {
  const hook = hooks.hooks.PreToolUse[0].hooks[0];
  const result = spawnSync("sh", ["-c", hook.command], {
    input: JSON.stringify({ cwd, tool_name: "Bash", tool_input: { command, workdir } }),
    env: { ...process.env, HOME: home, GIT_CONFIG_GLOBAL: "/dev/null" },
    encoding: "utf8",
  });
  return { code: result.status, reason: result.stderr };
}

test("PreToolUse leaves reads alone and redirects publishing to the app", () => {
  for (const command of [
    "gh pr view 42",
    "gh api repos/x/y/pulls/1/comments",
    "echo 'gh pr review'",
  ]) {
    assert.equal(guard(command).code, 0, command);
  }
  for (const command of [
    "gh pr comment 42",
    "bash -lc 'gh pr review 42 --approve'",
    "gh api -X POST repos/x/y/pulls/1/reviews",
    "env FOO=1 gh -R x/y pr review 42",
  ]) {
    const result = guard(command);
    assert.equal(result.code, 2);
    assert.match(result.reason, /GitHub app/);
  }
  assert.match(guard("true && npx wrangler@latest deploy").reason, /Blocked command/);
});

test("uses the target checkout and blocks both default branch commits and push destinations", (t) => {
  const root = mkdtempSync(join(tmpdir(), "codex-branch-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const owner of ["hiradp", "other"]) {
    const repo = join(root, owner);
    const git = (...args) => execFileSync("git", ["-C", repo, ...args]);
    mkdirSync(repo);
    git("init", "-b", "main");
    git("remote", "add", "origin", "git@github.com:" + owner + "/example.git");
  }
  const personal = join(root, "hiradp");
  const other = join(root, "other");
  assert.equal(guard("git commit -m example", personal).code, 0);
  assert.equal(guard("git push origin main", personal).code, 0);
  assert.match(guard("git commit -m example", personal, other).reason, /default branch/);
  assert.match(guard("git -C ../other commit", personal).reason, /default branch/);
  assert.match(guard("cd ../other && git commit", personal).reason, /default branch/);
  execFileSync("git", ["-C", other, "symbolic-ref", "HEAD", "refs/heads/topic"]);
  assert.equal(guard("git push origin topic", other).code, 0);
  assert.match(guard("git push origin HEAD:main", other).reason, /default branch/);
});

test("Forest context points at the handoff from a nested checkout without including its contents", (t) => {
  const root = mkdtempSync(join(tmpdir(), "codex-forest-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const workspace = join(root, ".workspaces", "example");
  const cwd = join(workspace, "repo", "subdir");
  mkdirSync(cwd, { recursive: true });
  const hook = hooks.hooks.SessionStart[1].hooks[0];
  const run = () =>
    execFileSync("sh", ["-c", hook.command], {
      cwd,
      env: { ...process.env, HOME: home },
      encoding: "utf8",
    });
  assert.doesNotMatch(run(), /CONTEXT\.md/);
  writeFileSync(join(workspace, "CONTEXT.md"), "private handoff");
  assert.match(run(), /example\/CONTEXT.md/);
  assert.doesNotMatch(run(), /private handoff/);
});
