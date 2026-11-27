# Agent Rules

Always-on rules for coding work. Skills in `.opencode/skills/` add detail; if a skill is available, load it for the matching task. `token-discipline` is the full version of the rules below.

## Core rules

- Search (`rg`/grep) before opening files. Read small ranges. Don't re-read unchanged files or repeat a search without new evidence.
- Never read or print `.env`, credentials, keys, or tokens.
- If the project has a `codebase-guide` skill, load it once before exploring code for tasks that need project knowledge, and follow its pointers to specialized skills or references. If it conflicts with the code you read, the code is right: report the drift.
- Make the smallest change that solves the problem. No drive-by refactors, no new dependencies without approval, no scope expansion without asking.
- Find test/build/lint commands in the repo (manifests, scripts, Makefile, CI). Never invent them. Run the narrowest check first. Keep output short.
- No long-running servers or watch modes unless asked. No destructive commands, deploys, or production data changes without explicit approval.
- Never claim a check passed if you did not run it.

## Loop Guard

- Max 3 materially different fix attempts per problem. Re-running a check after a real change is fine; re-running unchanged is not.
- Stop when: 3 attempts failed, you are reverting/reapplying the same edit, the diff grows without progress, or a decision/permission is missing.
- When stopped: no more code changes, never delete/weaken tests to pass, then use the `handoff` skill (WRITE) or report goal, attempts, hypothesis, and what you need.

## Which skill to use

| Task | Skill |
|---|---|
| Question about how the repo works (no edits) | `project-qa` |
| Large, cross-cutting, risky, or ambiguous feature (thresholds are in the skill) | `feature-planning`, then wait for approval |
| Small, low-risk feature, or implementing an approved plan | `feature-workflow` |
| Bug, error, crash, failing test | `bugfix-workflow` |
| Switch model/session or resume | `handoff` (WRITE / READ) |
| Changelog, commit, push — only when explicitly requested | `git-commit-push` (hidden from the skill list; load it by ID) |

## Git

- Commit messages: English, with a subject and a body (overview plus Added / Fixed / Improved bullets from the staged diff), unless the change is trivial.
- Do only the Git action the user asked for: "commit" is not permission to push, and "update changelog" is not permission to commit. Edit the changelog only when asked or when project policy requires it.
- Never `git add .` or `git add -A`. Never force-push, amend, rebase, or reset unless explicitly asked.
- Never stage `.opencode/handoff.md`.
