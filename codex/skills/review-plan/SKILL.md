---
name: review-plan
description: Run Pi’s three parallel implementation plan reviews and verify the findings. Use only when the user explicitly requests review-plan. Never dispatch from a reviewer task or for an ordinary review.
---

# Review plan

Run one read-only round with two independent Astra 6.3 passes and Gemini 4 Neon.

Use the plan the user identifies or the latest complete implementation plan in this conversation. Ask if the plan is missing or ambiguous. Use the matching plan file when available. Leave investigation to the reviewers.

Create a private directory with `mktemp -d` outside the repository. Write `task.md` there with the absolute repository root, original requirements, scope, additional instructions, prior findings, paths to relevant context and the **complete plan text**. A file path or summary alone is insufficient. Ask each reviewer to verify the full plan independently against the repository.

Run once from the target repository root. Substitute the absolute temporary directory below. The CLIs need network access and their own session directories. If the outer sandbox restricts either, request approval for the launch up front. Keep the reviewers' read-only restrictions in place.

```bash
bash "${CODEX_HOME:-$HOME/.codex}/review.sh" plan "<temporary directory>"
```

Wait for completion. Read the three full `results/*.md` reviews. A nonzero exit or any missing, refused, unsupported, empty, partial or truncated review makes the round incomplete. Identify failed or unstarted passes and stop. Never retry, substitute reviewers or synthesize a partial verdict.

After success, load the shared `review` skill. Verify every allegation against the plan and repository, classifying prior findings first. Merge duplicates, drop unsupported claims and keep substantive disagreements as questions. Follow `report.md` beside the shared skill. Attribute findings by reviewer and report the plan reviewed, all three outcomes and coverage limits. Deliver the report before handling follow-ups. Stop without revising the plan or running another round.
