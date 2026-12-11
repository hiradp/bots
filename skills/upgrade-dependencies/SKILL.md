---
name: upgrade-dependencies
description: Upgrade the current repository's dependencies, language toolchain pins, and pinned CI actions to current stable versions, check locked packages for security advisories, verify with the repository's own checks, and commit locally without pushing. Use when asked to upgrade, update, or refresh a repository's dependencies, toolchain, or CI pins.
---

# Upgrade Dependencies

Bring the repository in the current directory up to current, safe versions and commit the result locally. A request to run this workflow authorizes dependency installs, code fixes the upgrades require, and local commits. It never authorizes a push. A request to discuss or edit this skill does not authorize running it.

## Preflight

1. Load the `commit` and `test-quality` skills. Read the repository's agent instructions and README for its check commands and commit conventions.
2. Inventory staged, unstaged, and untracked changes before touching anything. Preserve unrelated work: do not stash, reset, pull, or switch branches. Commit on the current branch; if the repository expects feature branches and you are on its main branch, ask first.
3. Detect each ecosystem from its manifest and lockfile. A repository can have several.

   | Ecosystem | Manifest | Lockfile |
   | --- | --- | --- |
   | Rust | `Cargo.toml` | `Cargo.lock` |
   | Go | `go.mod` | `go.sum` |
   | pnpm | `package.json` | `pnpm-lock.yaml` |
   | npm | `package.json` | `package-lock.json` |

   A repository with none of these gets only the toolchain and CI-action steps that apply to it.
4. Find the toolchain the repository declares (`rust-toolchain.toml`, the `go` and `toolchain` lines in `go.mod`, `.nvmrc`, `.tool-versions`, `packageManager` in `package.json`) and confirm the binaries on `PATH` are the ones it selects. If another install shadows a toolchain manager's proxies, such as a system `cargo` ahead of rustup's in `${CARGO_HOME:-$HOME/.cargo}/bin`, put the manager's directory first for each command rather than changing shell configuration.
5. Find the repository's check and test commands (justfile, Makefile, package scripts, or the CI workflow steps) and run them as a baseline. Diagnose baseline failures before upgrading, so you can tell existing failures from regressions.

## Registry policies

Installs may go through a registry proxy or package firewall set up for the machine, such as a registry in `.npmrc` that applies Socket's policies, and through the repository's own rules, such as release-age minimums or build-script allowlists. Treat a refusal as a policy decision, not an error to get past:

- Recognize it: a 403, or a blocked or policy message from the registry, while fetching a package.
- Take the newest version the policy allows that still fits the manifest. If none does, keep the current version and report the package, the refused version, and the reason the registry gave.
- Never work around it: no other registry, `--registry` flag, edits to `.npmrc` or package-manager settings, policy exceptions, tarball or git installs, or disabled checks.
- Never read, print, or copy registry credentials. Find the registry with the package manager's config command (`npm config get registry`) rather than by reading its config files.

## 1. Dependencies

First refresh the lockfile to the newest versions the manifest already allows:

- Rust: `cargo update`.
- Go: `go get -u ./...` then `go mod tidy`. This stays within each module's major version.
- pnpm: `pnpm update`. npm: `npm update`.

Then, for each direct dependency with a newer breaking release (a new major version, a new minor for `0.x` packages, or a new `/vN` module path in Go), read its changelog and upgrade it in the manifest. Find candidates with the ecosystem's own report (`cargo update --verbose`, `go list -m -u` on direct modules, `pnpm outdated`, `npm outdated`) or the registry. Fix breakage in code and tests.

- Skip pre-releases (alpha, beta, rc).
- Keep existing pins. Do not use force flags or blanket fix commands such as `npm audit fix --force`.
- If an upgrade needs a large rewrite or changes behavior users would notice, stop and ask before taking it.

## 2. Advisories

Check every locked package against known advisories. Use an audit tool if one is already installed (`cargo audit`, `govulncheck`, `pnpm audit`, `npm audit`); do not install one. Otherwise send the lockfile's public package names and versions to `https://api.osv.dev/v1/querybatch` with the matching OSV ecosystem (`crates.io`, `Go`, `npm`). Leave private and internal modules out of the query.

Report every hit. Fix it when a compatible patched version exists; otherwise say what blocks the fix.

## 3. Toolchain

Bump the language toolchain pin to the current stable release everywhere it appears: toolchain files, `rust-version` in `Cargo.toml`, the `go` and `toolchain` lines in `go.mod`, `engines` and `packageManager`, CI setup steps, Dockerfiles. Grep for the old version so none is missed.

If the repository publishes a library whose minimum supported version is a promise to its users, ask before raising that minimum.

## 4. CI actions

For every GitHub Action pinned to a commit SHA, resolve the action's latest release to its full commit SHA (for example `gh api repos/OWNER/REPO/releases/latest`, then `gh api repos/OWNER/REPO/commits/TAG`). Read the changes since the current pin and call out security fixes. Keep the existing `@<sha> # <tag>` format. Do not convert actions pinned to tags or branches unless asked; report them.

## 5. Verify

Run the repository's check and test commands on the new toolchain. Review any changes formatters or linters make, and keep only those the upgrade caused. Inspect full results, including skips.

## 6. Commit

Commit only when the checks pass. If they fail and the fix is outside this workflow's scope, stop and report the state of the working tree instead of committing.

Follow the `commit` skill and the repository's commit conventions, staging only upgrade-owned paths or hunks:

1. One commit for the lockfile refresh.
2. One commit per breaking dependency upgrade, with the code changes it needed.
3. One commit for the toolchain and CI-action pins.

Skip any commit that would be empty. Leave unrelated working-tree changes alone. Never push.

## Report

Lead with one table row per direct dependency, toolchain pin, and CI action that changed, then one line counting transitive-only lockfile changes. The Security column says what the new version fixes, if anything.

Rate security confidence:

- **High**: every public locked package was checked against an advisory source, and every hit is fixed.
- **Medium**: some packages could not be checked, or a hit has no compatible fix yet.
- **Low**: no advisory check ran.

Pick the one change most worth knowing about as the highlight: a security fix, a large performance gain, or a new capability the repository could use. Say what it means for this repository, not just what the changelog says.

Example, with illustrative values:

```markdown
Upgraded station: 3 local commits, nothing pushed.

| Change | Before | After | Kind | Security |
| --- | --- | --- | --- | --- |
| ratatui | 0.29.0 | 0.30.0 | breaking | none known |
| tokio | 1.47.1 | 1.48.0 | lockfile | none known |
| crossbeam-channel | 0.5.13 | 0.5.15 | lockfile | fixes RUSTSEC-YYYY-NNNN (double free) |
| Rust toolchain | 1.90.0 | 1.92.0 | toolchain | — |
| actions/checkout | v4.2.2 | v5.0.0 | CI | none |

Plus 23 transitive packages refreshed within their ranges.

Security: high confidence. cargo-audit is not installed, so osv.dev checked all 182 locked crates. One hit, fixed by the crossbeam-channel bump.
Highlight: ratatui 0.30 redraws only changed cells, so the Toolbox list should stop flickering on refresh.
Checks: `just check` and `just test` pass (112 tests, none skipped).
Commits: a1b2c3d refresh Cargo.lock · d4e5f6a upgrade ratatui to 0.30 · 0718293 bump Rust to 1.92 and CI pins
Needs you: clap 5 is out but renames derive attributes across every command; skipped.
Left alone: README.md had unrelated edits before the run.
```

List versions the registry refused under Needs you. Always include Security, Highlight, and Checks; when no change stands out, write `Highlight: nothing notable`. Omit the other lines when they have nothing to say.
