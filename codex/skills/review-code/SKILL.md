---
name: review-code
description: Run Pi’s four parallel code review passes and verify the findings. Use only when the user explicitly requests review-code. Never dispatch from a reviewer task or for an ordinary review.
---

# Review code

Run one read-only round. Astra 6.3, Sol 6.2 and Gemini 4 Neon check correctness and completeness. A separate Astra 6.3 pass checks simplicity and redundant tests.

## Prepare

Use the requested target or default to the current working-tree change. Ask if the target or base is ambiguous. Limit preparation to identifying the target, requirements and known context. Leave investigation to the reviewers.

Create a private directory with `mktemp -d` outside the repository. Write `task.md` there with the absolute repository root, exact target, intent, requirements, additional instructions, prior findings and paths to relevant context. Include the following evidence for Neon, which has read-only file tools and no shell. Give absolute paths to the files in the task.

- For local changes, record HEAD, staged and unstaged changes separately, and relevant untracked paths. Save separate staged and unstaged patches in the temporary directory.
- For a branch or PR, resolve the intended base and head to full local commit SHAs. Save the merge-base-to-head patch. For a single commit, use its parent as the base. Point Neon at source for the reviewed head, extracting relevant blobs into the temporary directory if needed. Never substitute a different checkout. Ask if the revision is unavailable.

## Run and report

Run once from the target repository root. Substitute the absolute temporary directory below. The CLIs need network access and their own session directories. If the outer sandbox restricts either, request approval for the launch up front. Keep the reviewers' read-only restrictions in place.

```bash
bash "${CODEX_HOME:-$HOME/.codex}/review.sh" code "<temporary directory>"
```

Wait for completion. Read the four full `results/*.md` reviews. A nonzero exit or any missing, refused, unsupported, empty, partial or truncated review makes the round incomplete. Identify failed or unstarted passes and stop. Never retry, substitute reviewers or synthesize a partial verdict.

After success, load the shared `review` skill. Verify every allegation and redundant-test candidate against the exact change. Recheck working-tree state and disclose drift. Merge duplicates, drop unsupported claims and style preferences, and keep substantive disagreements as questions. Follow `report.md` beside the shared skill. Attribute findings by reviewer and focus, separate redundant tests, and report the target, all four outcomes and coverage limits. Deliver the report before handling follow-ups. Stop without fixes or another round.
