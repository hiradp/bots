---
name: review-code
description: Review code with five parallel reviewers (Opus, Sonnet, GPT-6.3 Astra, and Gemini 4 Neon), then verify and merge their findings. Use only when the user invokes /review-code or asks for review-code by name, including as one step of a larger request. Do not use for generic review requests or routine self-checking.
argument-hint: "[target or additional instructions]"
---

# Review code

Each invocation runs exactly one read-only review pass over $ARGUMENTS, or the current working-tree change when no target is given. Do not bypass an unavailable backend, retry a failed pass, or silently omit a reviewer.

| Pass | Runs as | Focus |
|---|---|---|
| Correctness · Opus | `code-reviewer` subagent | `correctness/completeness` |
| Simplicity · Sonnet | `code-reviewer` subagent, model `sonnet` | `simplicity` |
| Correctness · Astra | `codex exec` | `correctness/completeness` |
| Simplicity · Astra | `codex exec` | `simplicity` |
| Correctness · Neon | `pi --print`, model `google/gemini-4-neon` | `correctness/completeness` |

These files live under the Claude config dir, `${CLAUDE_CONFIG_DIR:-$HOME/.claude}`. Expand them to absolute paths before dispatch, without resolving symlinks:

- Review skill: `<config dir>/skills/review/SKILL.md`
- Reviewer brief: `<config dir>/agents/code-reviewer.md`
- Report format: `<config dir>/skills/review/report.md`

## 1. Establish the target

Use the conversation and a brief read-only snapshot check to establish the exact target and original requirements. For uncommitted work, record `HEAD`, staged and unstaged state, and relevant untracked paths. For a branch or PR, resolve the intended base and head to full commit SHAs available locally; do not substitute the working tree for a committed target. Ask if the target is ambiguous or unavailable.

Keep pre-dispatch work bounded to target selection and known context paths. Do not perform a preliminary review, trace callers, read every test or log, or compose an evidence packet. Reviewers investigate independently; you verify their findings afterwards.

## 2. Write the tasks

Write one task per pass to a file in the scratchpad directory. Each task starts with:

```text
Review authorization: /review-code
Primary focus: <focus>
Review skill: <absolute path>
```

Then give every pass the same content: repository root, target kind and SHAs (plus staged, unstaged, and untracked state for a working tree), intent and requirements, prior findings, and paths to existing plans, context documents, callers, or test evidence. Pass files by path rather than pasting their contents. Never include another reviewer's output.

For rollout-, version-skew-, feature-flag-, or configuration-sensitive targets, ask the correctness passes to examine plausible partial-rollout, rollback, flag-disable, and schema-admitted configuration paths proportionately. Keep the simplicity pass scoped to changed code and concrete simplifications.

Astra and Neon run outside Claude Code, so include the reviewer brief in each of their task headers:

```text
Reviewer brief: <absolute path>. Read it before anything else and follow it as your instructions; ignore its frontmatter.
```

Neon has file tools but no shell. Give it a scratchpad path to the exact target diff: separate staged and unstaged patches plus relevant untracked paths for a working tree, or the merge-base-to-head patch for a branch or PR. For committed targets, point it to source at the reviewed head rather than a different checkout; report unavailable context as a limitation.

## 3. Dispatch all five passes in one message

- **Opus:** an Agent call with subagent type `code-reviewer` and the Opus task as its prompt.
- **Sonnet:** an Agent call with subagent type `code-reviewer`, model `sonnet`, and the Sonnet task as its prompt.
- **Astra:** one background Bash call per pass:

  ```bash
  codex exec --sandbox read-only -C "<repo root>" -m gpt-6.3-astra \
    -c model_reasoning_effort=high -o "<scratch>/astra-<focus>.md" - \
    < "<scratch>/task-astra-<focus>.md" > "<scratch>/astra-<focus>.log" 2>&1
  ```

  Don't add `--ephemeral`: the saved Codex session is how `bots report` counts the pass's usage. Never add flags that widen the sandbox, such as `--add-dir`, `--sandbox workspace-write`, or `--dangerously-bypass-approvals-and-sandbox`. The read-only sandbox lets Astra read any path and run read-only Git commands. It blocks writes.

- **Neon:** one background Bash call using Pi's configured Google credential and only read-only file tools:

  ```bash
  cd "<repo root>" && pi --print --model google/gemini-4-neon --no-mcp --tools read,grep,find,ls \
    < "<scratch>/task-neon.md" > "<scratch>/neon.md" 2> "<scratch>/neon.log"
  ```

## 4. Wait for every pass

A failed, canceled, timed-out, empty, unsupported, or truncated pass makes the review incomplete. An Astra pass is usable only when `codex exec` exits 0 and its `-o` file holds the review; use the log only to diagnose failures. For Neon, require exit 0 and a complete review in `neon.md`, not a refusal, error, or partial answer; use `neon.log` for diagnostics only. If any pass is unusable, report which passes failed or did not start and stop without retrying, synthesizing a review from the rest, or saying `No confirmed findings.` An incomplete review also ends a requested review/fix loop; running it again is the user's call.

## 5. Verify and synthesize

After all five passes return usable output, load the `review` skill and verify each allegation and redundant-test candidate against the exact target. Deduplicate overlaps, discard ungrounded claims and style preferences, and keep meaningful disagreements as questions. For a working-tree target, check that findings still refer to the reviewed state; disclose changes made during the review rather than claiming the review covers them.

Write the report in the layout from the report format file. Attribute each finding to its reviewers and focus, give each discarded pass allegation a one-line reason under `Dropped`, and keep removable low-value tests separate from defects. In coverage, record the reviewed revision or state, the pass outcomes (with detail only for a failed or limited pass), and the checks that were or weren't run.

Synthesis is mandatory after a successful dispatch. If new input arrives after the results but before synthesis, present the review first and defer the new request.

Do not modify code, Git state, or external systems during the pass. Stop after reporting unless the user's request explicitly asks for more.

## 6. Fix and repeat, only when asked

When the user explicitly asked to fix findings, fix the confirmed ones after the report. When they also asked to repeat until clean, invoke this skill again on the updated target and pass the earlier findings and their outcomes as prior findings. Stop when a pass has no confirmed findings, or when a finding can't be reconciled: it needs the user's decision, conflicts with the requirements or another reviewer, or returns after a fix. Report that finding instead of looping on it.
