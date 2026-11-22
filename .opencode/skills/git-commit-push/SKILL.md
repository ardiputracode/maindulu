---
name: git-commit-push
description: Use only when the user explicitly requests a changelog update, Git commit, Git push, or a clearly specified combination. Determine the authorized action first; never infer permission to push, publish, or alter history.
metadata:
  opencode/autoinvoke: "false"
---

# Git Operations — Changelog, Commit, and Push

Follow `token-discipline`. This skill is permission-sensitive: perform only the actions the user explicitly authorized. A request for one Git action is not permission for the others.

## 1. Determine the requested mode

Before running commands, classify the user's request:

| Mode | User explicitly asks for | Allowed actions |
|---|---|---|
| **CHANGELOG ONLY** | Update/write the changelog | Review relevant changes and edit the changelog. Do not stage, commit, or push. |
| **COMMIT ONLY** | Commit changes, without asking to push | Review relevant changes, stage specific approved paths, and commit. Changelog only as section 4 allows. Do not push. |
| **PUSH ONLY** | Push existing commits | Push already-created commits on the intended branch. Do not edit the changelog or create a commit unless separately requested. |
| **COMMIT AND PUSH** | Explicitly asks for both | Review relevant changes, stage specific approved paths, commit, then push. Changelog only as section 4 allows. |
| **AMBIGUOUS PUBLISH** | Says only “publish”, “release it”, or similar without specifying the action | Ask whether they mean commit, push, tag/release, create a PR, or a combination. Do not guess. |

If the user explicitly excludes an action (for example, “commit only; do not push”), that exclusion overrides any default workflow. If the request is unclear about which files or changes are in scope, ask before staging.

## 2. Preflight and inspect

For CHANGELOG ONLY, COMMIT ONLY, and COMMIT AND PUSH:

1. Run `git status --short`, `git branch --show-current`, and `git diff --stat`. Inspect staged and unstaged changes separately when needed.
2. Identify which files belong to the requested task. Do not assume every modified or untracked file is part of it. If ownership is unclear, ask before staging.
3. Inspect the relevant diff. Read full diffs only for files whose purpose or impact is unclear.
4. Stop and ask before proceeding if the candidate changes include secrets, credentials, `.env*`, private keys, tokens, unrelated user work, or unexpected generated/build/dependency output. Do not print secret values; name the file/category only.
5. Never stage `.opencode/handoff.md`.
6. Do not run `git add .` or `git add -A`. Stage only explicit paths that have been reviewed and belong to the requested task.

For PUSH ONLY, inspect the current branch, upstream, and outgoing commits first. Do not create a commit to make the push possible. If there are no outgoing commits or the target branch is unclear, report that and ask what the user wants.

## 3. Branch and remote safety

1. For a commit on `main`, `master`, or a branch known by repository policy to be protected, ask whether to create/use a feature branch first unless the user explicitly instructed you to commit directly to that branch.
2. Do not create, delete, rename, or switch branches without authorization when that would change the user's working context. If a new branch is needed, propose a name such as `feat/<short-name>` or `fix/<short-name>` and ask.
3. For push, use the configured upstream when it is clear. If no upstream exists, use `origin` only when it exists and the intended branch is unambiguous; otherwise ask.
4. Do not change Git remotes, credentials, global/local Git configuration, hooks, or signing settings.
5. Never force-push, amend published commits, rebase, reset, or rewrite history unless the user explicitly requests that exact operation. Prefer `--force-with-lease` over `--force` only when a force push is explicitly authorized and the target is confirmed.

## 4. Update the changelog when applicable

For CHANGELOG ONLY, update the changelog because it is the requested task. For COMMIT ONLY and COMMIT AND PUSH, update it only when the user explicitly requested the changelog update or documented repository policy requires an entry for this type of change. The mere existence of a changelog, or a customary but optional practice, is not authorization to edit it. If an optional changelog update seems appropriate, ask first; if the user does not authorize it, proceed without changing the changelog and report that choice. Do not create a changelog solely to make an otherwise routine commit unless the user or documented project policy requires one.

1. Find the existing changelog (`CHANGELOG.md`, `CHANGELOG`, `HISTORY.md`, or the documented equivalent). Read only the relevant top section and nearby entries.
2. Match the existing language, headings, ordering, and style. If no changelog exists and the user explicitly requested one, create `CHANGELOG.md` using the project's documented convention. If documented project policy requires an entry but no changelog exists, stop and ask how the repository expects changelog entries to be recorded; do not invent a new convention. Otherwise, do not create a changelog.
3. Add concise entries supported by the actual diff. Every entry must correspond to a real user-visible change. Do not invent features, fixes, dates, or versions.
4. Do not bump versions or create release headings/tags unless requested or required by a documented project convention.
5. Re-read the new entry and compare it with the diff before continuing.

## 5. Commit

Only for COMMIT ONLY and COMMIT AND PUSH:

1. Review `git log --oneline -5` to match the repository's commit style.
2. Write commit messages in English. Prefer Conventional Commits when no clear local convention exists.
3. Subject format: `type(scope): summary`, imperative mood, 72 characters or fewer. Types include `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, and `chore`.
4. Add a short body grouped by `Added:`, `Fixed:`, or `Improved:` only when multiple change types need explanation.
5. Stage specific reviewed paths using `git add <path> ...`. Re-check `git status --short` and the staged diff before committing.
6. Commit with the reviewed message. If a commit hook fails, inspect the hook output, fix only an in-scope cause, stage the relevant path again, and retry at most twice. Never use `--no-verify` unless the user explicitly asks.
7. If the hook failure is unrelated or cannot be safely resolved, stop and report it. Do not bypass the hook.

For CHANGELOG ONLY and PUSH ONLY, do not create a commit.

## 6. Push

Only for COMMIT AND PUSH or PUSH ONLY:

1. Confirm the target branch and remote from the configured upstream or the unambiguous `origin` remote.
2. Run the normal `git push` (or `git push -u <remote> <branch>` when setting an upstream is necessary and authorized).
3. Never add force flags unless the user explicitly authorized a force push.
4. If push is rejected, do not automatically rebase, merge, reset, or force-push. Report the rejection and ask whether the user wants to inspect divergence and proceed with a rebase or merge.
5. Do not create a tag, release, or pull request unless explicitly requested. Create a PR only when asked and the `gh` CLI is available.

## 7. Report accurately

Report only actions that actually completed:

- **Mode:** changelog only / commit only / push only / commit and push.
- **Changes:** concise summary grouped as Added / Fixed / Improved when useful.
- **Changelog:** file and entry added/updated, or why none was changed.
- **Commit:** short hash and full message, or “not created”.
- **Push:** remote/branch and result, or “not pushed” with the reason.
- **Remaining:** hook failures, rejected pushes, unresolved branch/remote decisions, or other blockers.

## Never

- Commit or push without explicit authorization for that action.
- Treat “update changelog” as permission to commit or push.
- Treat “commit” as permission to push.
- Treat “push” as permission to create a new commit.
- Stage unrelated files or use `git add -A` / `git add .` by default.
- Expose credential-bearing URLs, tokens, private keys, or `.env` values.
- Change Git configuration/remotes or rewrite published history without explicit authorization.
