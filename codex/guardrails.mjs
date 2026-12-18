// Codex PreToolUse adapter for the deterministic Pi shell policies.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  expandHome,
  parseShellSegments,
  shellSegmentInvocation,
} from "../pi/extensions/guardrails/command-parser.ts";
import { parseGuardrailsSettings } from "../pi/extensions/guardrails/config.ts";
import { blockedCommandsPolicy } from "../pi/extensions/guardrails/policies/blocked-commands.ts";
import { defaultBranchPolicy } from "../pi/extensions/guardrails/policies/default-branch.ts";

const settings = new URL("../pi/settings.json", import.meta.url);
const { config, valid } = parseGuardrailsSettings(JSON.parse(readFileSync(settings, "utf8")));
if (!valid) throw new Error("Invalid Pi guardrails configuration");

const work = new URL("../.generated/codex-guardrails.mjs", import.meta.url);
const workPolicy = existsSync(work) ? await import(work) : undefined;

// Pi's branch policy only needs a local Git reader. Never execute the proposed command.
const pi = {
  async exec(command, args, { cwd, timeout }) {
    const result = spawnSync(command, args, { cwd, timeout, encoding: "utf8" });
    if (result.error) throw result.error;
    return { code: result.status, stdout: result.stdout };
  },
};

function publishing(args) {
  const pr = args.indexOf("pr");
  if (pr >= 0 && args.slice(pr + 1).some((arg) => ["comment", "review"].includes(arg))) return true;
  if (!args.includes("api")) return false;
  const method = args.findIndex((arg) => arg === "-X" || arg === "--method");
  const write =
    method >= 0
      ? !/^(GET|HEAD)$/i.test(args[method + 1])
      : args.some((arg) =>
          /^(?:-[fF]|--(?:field|raw-field|input)\b|(?:-X|--method=)(?:POST|PUT|PATCH))/i.test(arg),
        );
  if (
    args.some((arg) =>
      /\b(addPullRequestReview|submitPullRequestReview|addComment|addPullRequestReviewThread)\b/.test(
        arg,
      ),
    )
  )
    return true;
  return write && args.some((arg) => /\/(issues|pulls)\/[^/]+\/(comments|reviews)\b/.test(arg));
}

async function check(command, cwd) {
  for (const segment of parseShellSegments(command)) {
    const invocation = shellSegmentInvocation(segment);
    if (!invocation) continue;
    const { command: name, args } = invocation;
    if (name === "cd" && args.length) cwd = resolve(cwd, expandHome(args.at(-1)));
    if (["bash", "sh", "zsh", "dash"].includes(name)) {
      const index = args.findIndex((arg) => /^-[a-z]*c[a-z]*$/i.test(arg));
      if (index >= 0 && args[index + 1]) {
        const reason = await check(args[index + 1], cwd);
        if (reason) return reason;
      }
    }
    if (name === "gh" && publishing(args)) return "Use the GitHub app for manual approval.";
    const denied = workPolicy?.default(invocation, segment);
    if (denied) return denied;
    const action = { source: "agent", toolName: "bash", input: { command: segment.text } };
    for (const guard of [blockedCommandsPolicy, defaultBranchPolicy]) {
      const decision = await guard.check(action, { pi, config, cwd });
      if (decision?.outcome === "block") return decision.reason;
    }
  }
}

if (process.argv[2] === "--context") {
  if (workPolicy?.guidance) console.log(workPolicy.guidance);
} else {
  const { cwd, tool_input } = JSON.parse(readFileSync(0, "utf8"));
  const reason = await check(tool_input.command, resolve(cwd, tool_input.workdir ?? "."));
  if (reason) {
    console.error(reason);
    process.exitCode = 2;
  }
}
