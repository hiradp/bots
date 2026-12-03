# Multi-reviewer report format

The synthesized report of a multi-reviewer command such as `/review-code` or `/review-plan` is read in a terminal first. Make it scannable: the verdict and the findings table should be enough to decide what to do, and every section below them should stay short. This layout replaces the report format in `SKILL.md`. Its rules on severity, validation, backticks, and clickable PR links still apply.

Mark severity with color, and use the same marker everywhere:

| Severity | Marker |
|---|---|
| P0 | ⛔ P0 |
| P1 | 🔴 P1 |
| P2 | 🟠 P2 |
| P3 | 🟡 P3 |

Use no other emoji except the section headings below.

## Layout

For a PR target, start with the `## PR summary` from `SKILL.md`. Then:

```markdown
**Verdict:** <one sentence: whether it can ship as is, and the one thing that matters most>

🔴 1 · 🟠 5 · 🟡 2

| # | Severity | Finding | Where | Raised by |
|---|---|---|---|---|
| 1 | 🔴 P1 | <title, under 60 characters> | `PLAN.md:67` | all |
| 2 | 🟠 P2 | … | `pkg/foo.go:12` | Astra, Neon |

## Findings

### 🔴 1 · <title>

`PLAN.md:67` · <who raised it>

**Problem:** <the failing path and its impact, at most four sentences, citing evidence as `path:line`>

**Fix:** <the correction direction, one or two sentences>

---

### 🟠 2 · <title>

…

## ❓ Questions for you

1. **<topic>:** <the decision, in one or two sentences, with your recommendation>

## ⚠️ Risks to check

- **<topic>:** <one line, with how to check it>

## 🧪 Testing gaps

- **<component>:** <one line per gap>

## ✂️ Redundant tests

- `path/to/test.go:40`: <what it repeats, and why deleting it is safe>

## 🔁 Prior findings

| Finding | Status |
|---|---|
| <title> | Resolved / Still present / Partially resolved / No longer applicable |

## 🗑️ Dropped

- **<pass>:** <the allegation> (<why it was dropped>)

## 📋 Coverage

- **Reviewed:** <plan path, or target and SHAs>
- **Passes:** <"all usable", or which pass was limited and how>
- **Not checked:** <what wasn't verified>
```

## Rules

- Count line: list only the severities present, in order. With no confirmed findings, replace the count line, table, and `## Findings` with `✅ No confirmed findings.` and keep the other sections that apply.
- Number findings in severity order and keep the numbers the same in the table and the headings, so the user can refer to "finding 3".
- `Raised by` is `all`, or the pass names. Add the focus when the passes differ in focus, such as `Astra (correctness)`.
- Keep the `---` rule between findings; it is what separates them in the terminal.
- Number the questions so the user can answer by number. Put any decision that changes the plan or the change here, not in a finding.
- Skip empty sections. Keep each bullet to one line where you can; move detail into a finding instead of growing a bullet.
- In `📋 Coverage`, give repository versions inline, one line per group, rather than one bullet per repository.
