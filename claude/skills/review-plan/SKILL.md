---
name: review-plan
description: Review an implementation plan with five parallel reviewers (Opus, Fable, GPT-6.2 Astra, GPT-6.2 Sol, and Gemini 4 Neon), then verify and merge their findings. Use only when the user invokes /review-plan or asks for review-plan by name, including as one step of a larger request. Do not use for generic review requests or routine self-checking.
argument-hint: "[plan path or additional instructions]"
---

# Review plan

Each invocation runs exactly one read-only review pass over the plan named in $ARGUMENTS, or the latest complete implementation plan in this conversation when none is named. Do not bypass an unavailable backend, retry a failed pass, or silently omit a reviewer.

| Pass | Runs as |
|---|---|
| Opus | `plan-reviewer` subagent |
| Fable | `plan-reviewer` subagent, model `fable` |
| Astra | `codex exec`, model `gpt-6.2-astra` |
| Sol | `codex exec`, model `gpt-6.2-sol` |
| Neon | `pi --print`, model `google/gemini-4-neon` |

These files live under the Claude config dir, `${CLAUDE_CONFIG_DIR:-$HOME/.claude}`. Expand them to absolute paths before dispatch, without resolving symlinks:

- Review skill: `<config dir>/skills/review/SKILL.md`
- Reviewer brief: `<config dir>/agents/plan-reviewer.md`
- Report format: `<config dir>/skills/review/report.md`

## 1. Establish the plan

Identify the complete plan, the original requirements, the repository it targets, and any prior review findings. If the plan is missing, incomplete, or ambiguous, ask rather than reviewing the wrong artifact.

Every reviewer reads the plan from a file. Use the existing plan file, such as the one plan mode wrote, when it matches the intended plan. Otherwise write the complete conversational plan to a file in the scratchpad directory, verbatim.

Keep pre-dispatch work bounded to identifying the plan and known context paths. Do not pre-review the plan, investigate its implementation claims, or compose an evidence packet. Reviewers investigate independently; you verify their findings afterwards.

## 2. Write the tasks

Write one task per pass to a file in the scratchpad directory. Each task starts with:

```text
Review authorization: /review-plan
Plan: <absolute path>
Review skill: <absolute path>
```

Then give every pass the same content: repository root, original requirements, additional instructions, prior findings, and paths to existing context documents or known relevant source files. Pass files by path rather than pasting their contents. Ask for a full independent plan review, and never include another reviewer's output.

The GPT and Neon passes run outside Claude Code, so include the reviewer brief in each of their task headers:

```text
Reviewer brief: <absolute path>. Read it before anything else and follow it as your instructions; ignore its frontmatter.
```

## 3. Dispatch all five passes in one message

- **Opus:** an Agent call with subagent type `plan-reviewer` and the Opus task as its prompt.
- **Fable:** an Agent call with subagent type `plan-reviewer`, model `fable`, and the Fable task as its prompt.
- **Astra and Sol:** one background Bash call per pass, with `<model>` set to `gpt-6.2-astra` or `gpt-6.2-sol`:

  ```bash
  codex exec --sandbox read-only -C "<repo root>" -m <model> \
    -c model_reasoning_effort=high -o "<scratch>/<model>.md" - \
    < "<scratch>/task-<model>.md" > "<scratch>/<model>.log" 2>&1
  ```

  Don't add `--ephemeral`: the saved Codex session is how `bots report` counts the pass's usage. Never add flags that widen the sandbox, such as `--add-dir`, `--sandbox workspace-write`, or `--dangerously-bypass-approvals-and-sandbox`. The read-only sandbox lets the reviewer read any path, including a plan outside the repository, and run read-only Git commands. It blocks writes.

- **Neon:** one background Bash call using Pi's configured Google credential and only read-only file tools:

  ```bash
  cd "<repo root>" && pi --print --model google/gemini-4-neon --no-mcp --tools read,grep,find,ls \
    < "<scratch>/task-neon.md" > "<scratch>/neon.md" 2> "<scratch>/neon.log"
  ```

## 4. Wait for every pass

A failed, canceled, timed-out, empty, unsupported, or truncated pass makes the review incomplete. A GPT pass is usable only when `codex exec` exits 0 and its `-o` file holds the review; use the log only to diagnose failures. For Neon, require exit 0 and a complete review in `neon.md`, not a refusal, error, or partial answer; use `neon.log` for diagnostics only. If any pass is unusable, report which passes failed or did not start and stop without retrying, synthesizing a review from the rest, or saying `No confirmed findings.` An incomplete review also ends a requested review/fix loop; running it again is the user's call.

## 5. Verify and synthesize

After all five passes return usable output, load the `review` skill and verify each allegation against the plan and the repository. Deduplicate overlaps, discard ungrounded claims, and keep meaningful disagreements as questions.

Write the report in the layout from the report format file. Attribute each finding to its reviewers, and give each discarded pass allegation a one-line reason under `Dropped`. In coverage, record the plan reviewed, the pass outcomes (with detail only for a failed or limited pass), and any coverage limitations.

Synthesis is mandatory after a successful dispatch. If new input arrives after the results but before synthesis, present the review first and defer the new request.

Do not edit the plan, repository files, Git state, or external systems during the pass. Stop after reporting unless the user's request explicitly asks for more.

## 6. Revise and repeat, only when asked

When the user explicitly asked to fix findings, revise the plan for the confirmed ones after the report; do not start implementing it. When they also asked to repeat until clean, invoke this skill again on the revised plan and pass the earlier findings and their outcomes as prior findings. Stop when a pass has no confirmed findings, or when a finding can't be reconciled: it needs the user's decision, conflicts with the requirements or another reviewer, or returns after a fix. Report that finding instead of looping on it.
