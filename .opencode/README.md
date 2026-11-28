# OpenCode Skills — Full Set (v3.5)

A coordinated set of seven reusable skills for repository Q&A, feature planning and implementation, bug fixing, model handoff, token discipline, and Git operations, plus a short `AGENTS.md` with the always-on core rules.

## What changed in v3.5

- **`feature-workflow` flags guide drift.** Its final report has a `Codebase guide` line (only when the project has a guide): `unchanged`, or `may need an update` with the affected area, so you know when to run the update workflow.

### Using these skills with generated codebase skills

The codebase prompts (`TASK_Analyze_Codebase_and_Generate_SKILL_v5_4.md` and `TASK_Update_Existing_Skills_from_Code_Changes_v5_4.md`, shipped separately) generate project knowledge into `<repo>/.opencode/skills/`. Recommended layout: install these seven workflow skills **globally** (`~/.config/opencode/skills/`) and keep the project folder for generated skills only. The v5.4 prompts also exclude these seven skills explicitly, so a project-level install is safe too. Dependencies run one way: the workflow skills load the project's codebase guide if present; the generated guide does not refer to them.

## What changed in v3.4

- **Fuller commit messages.** `git-commit-push` previously asked only for a short body, and only when several change types were involved, so single-type changes got a subject line alone. The body is now required (overview plus grouped `Added:` / `Fixed:` / `Improved:` bullets taken from the staged diff) unless the change is trivial, and it no longer shrinks to match a terse commit history.
- **Multi-line messages are committed through a temporary file** (`git commit -F`), because a multi-line `-m` string is often cut down to the subject by shell quoting, especially in PowerShell.
- **Changelog entries and the final report** carry the same level of detail as the commit body, and the report shows the full commit message.

## What changed in v3.3

- **One consistent way to use the project's codebase guide.** `token-discipline`, `project-qa`, `feature-planning`, `feature-workflow`, and now `bugfix-workflow` load it once if present, and refer to `token-discipline` for the details. The wording is "the project's codebase guide (normally `codebase-guide`)", so a project-qualified ID such as `<project-slug>-codebase-guide` still works.
- **Load only when it pays off.** The guide is skipped for commits, handoffs, and trivial edits, and specialized skills are reached through the guide's own pointers instead of being listed here.
- **Code wins.** If the guide conflicts with code you read, trust the code and report the drift so the guide can be updated.
- **`AGENTS.md`** has one extra line with the same rule, so it applies even when the model never loads a skill.

## What changed in v3.2

- **Shorter `AGENTS.md`.** The routing table now points to the skills for thresholds instead of repeating them, and the Git rule is one line.
- **Less duplication.** Feature-planning thresholds live only in the skills, and the changelog rule lives only in `git-commit-push` section 4. This README and `AGENTS.md` refer to them.
- **`git-commit-push` is hidden from the model's skill list** (`opencode/autoinvoke: "false"`), so the model does not pick it on its own. You invoke it explicitly. See [Git safety](#git-safety-opencode-v2).
- **Permission rules** for `git push`, `git commit`, and `git reset` (V2 format) are included below.

Earlier versions: v3.4 required a full commit-message body. v3.3 unified how workflows use the project's codebase guide. v3.2 shortened `AGENTS.md`, removed duplicated rules, and added the Git permission rules and the explicit-only `git-commit-push`. v3.1 made resolved handoffs non-resumable without an explicit reopen and made changelog edits opt-in. v3 fixed the plan-approval deadlock, added path re-checks and the class D routing, made `token-discipline` the single source for the Loop Guard, and introduced `AGENTS.md`.

## Included skills

| Skill | Use it when | Main boundary |
|---|---|---|
| `token-discipline` | Any coding, debugging, refactoring, or code-review task | Keeps exploration, edits, output, and retries focused; does not replace task-specific instructions. |
| `project-qa` | Asking how the current project works, where code lives, or what a change affects | Read-only; never edits files. |
| `feature-planning` | A feature is large, cross-cutting, risky, or not yet clear | Creates a concise plan and waits for explicit approval; does not implement. |
| `feature-workflow` | Adding or extending a feature | Implements small, low-risk changes directly; routes larger work through an approved plan. |
| `bugfix-workflow` | Fixing a defect, error, crash, or failing test | Reproduces and diagnoses before making the smallest justified fix. |
| `handoff` | The user requests a handoff, or work must stop under the Loop Guard | Writes or reads `.opencode/handoff.md`; does not reset or clean the working tree. |
| `git-commit-push` | The user explicitly requests changelog, commit, push, or a clearly specified combination | Performs only the Git actions the user authorized; never assumes push. |

`codebase-guide` and any project-generated skills are not included. If a repository has a codebase guide, the workflows load it once as optional project context (see `token-discipline`, rule 2).

## Install

Extract the ZIP first. Run the commands below from the extracted `opencode-skills-full-v3.5` directory.

### Project-level install — Windows PowerShell

Replace `<your-repo>` with the repository path:

```powershell
$dest = "<your-repo>\.opencode\skills"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Recurse -Force ".\skills\*" $dest
```

### Global install — Windows PowerShell

```powershell
$dest = Join-Path $env:USERPROFILE ".config\opencode\skills"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -Recurse -Force ".\skills\*" $dest
```

### Global install — macOS / Linux

```bash
mkdir -p ~/.config/opencode/skills
cp -R skills/* ~/.config/opencode/skills/
```

### AGENTS.md (recommended)

Skills are only loaded when the agent decides to call them, so a model may skip `token-discipline`. `AGENTS.md` is always in context and keeps the core rules and the Loop Guard active either way.

- Project-level: copy `AGENTS.md` to the repository root. If the repository already has an `AGENTS.md`, merge the sections instead of overwriting it.
- Global: copy or merge it into `~/.config/opencode/AGENTS.md` (Windows: `%USERPROFILE%\.config\opencode\AGENTS.md`). If that file already exists, preserve its current rules and merge these sections manually; do not overwrite it blindly. Consider making a backup before editing.

Project skills go in `<repo>/.opencode/skills/`. Global skills go in `~/.config/opencode/skills/`. OpenCode also supports compatible `.claude/skills/` and `.agents/skills/` locations; see the official [OpenCode Skills documentation](https://opencode.ai/docs/skills).

The directory name determines the Skill ID used for discovery. In OpenCode V2 the frontmatter `name` is only a display label and may differ from the directory name; this package keeps them identical, which also satisfies V1. Start a new OpenCode session after installation or replacement so the available skill list is refreshed.

If your project wants the changelog updated on every commit, say so in the project's `AGENTS.md`, for example:

```markdown
## Changelog policy
Every commit with a user-visible change must update CHANGELOG.md.
```

`git-commit-push` treats that as documented project policy. Without such a line, it edits the changelog only when you ask.

### Git safety (OpenCode V2)

Two guards that do not depend on the model following instructions.

**1. Permission rules.** Add to `opencode.jsonc` (project) or `~/.config/opencode/opencode.jsonc` (global). V2 uses `permissions` and `shell`; V1 uses different names (`permission`, `bash`).

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "shell", "resource": "git push *", "effect": "ask" },
    { "action": "shell", "resource": "git commit *", "effect": "ask" },
    { "action": "shell", "resource": "git reset *", "effect": "ask" }
  ]
}
```

The last matching rule wins, and `git push *` also matches a bare `git push`. When prompted, choose **Allow once**: **Allow always** saves a permanent pattern for the project. Use `"deny"` instead of `"ask"` for anything the agent should never run.

**2. Explicit-only Git skill.** `git-commit-push` sets `metadata.opencode/autoinvoke: "false"`. In V2 this hides it from the model's available-skill list; it can still be loaded by ID. Invoke it yourself with `@git-commit-push`. In V1 the field is ignored and the skill is listed normally, so the "only when explicitly requested" rule in the skill is the only guard there.

## Recommended workflow

### Small feature

```text
Use the feature-workflow skill: add a Copy button to the result panel.
```

A low-risk change touching at most three files can proceed with a brief plan. Larger or cross-cutting work is routed to `feature-planning` and pauses until the plan is explicitly approved.

### Larger feature

```text
Use the feature-planning skill: add user accounts with email login.
```

Review the generated plan (normally under `docs/plans/`). Approve or request changes. After approval:

```text
The plan is approved. Use feature-workflow to implement it.
```

### Bug

```text
Use the bugfix-workflow skill: <paste the exact error or observed behavior>.
```

### Project question — no changes

```text
Use the project-qa skill: how does the export-to-PDF flow work?
```

### Handoff to another model or session

```text
Use the handoff skill in WRITE mode and prepare a concise handoff note.
```

In the next session:

```text
Use the handoff skill in READ mode and continue from .opencode/handoff.md.
```

The handoff file is temporary working context. Consider adding this entry to the repository's `.gitignore`:

```gitignore
.opencode/handoff.md
```

### Git operations

Invoke the skill explicitly (`@git-commit-push`) and name the action:

```text
@git-commit-push Update the changelog only. Do not commit or push.
@git-commit-push Commit the current task changes. Do not push.
@git-commit-push Push the already-created commits on the current branch. Do not create a new commit.
@git-commit-push Commit and push the current task changes.
@git-commit-push Update the changelog, commit, and push all relevant changes. Review the changes first and make sure the changelog accurately reflects them. When done, report the changes, the commit message, and the push status.
```

The last form explicitly asks for the changelog, which is what authorizes the edit (see section 4 of the skill). If you leave "changelog" out, the skill does not touch it unless the project's `AGENTS.md` requires it.

The Git skill does not interpret a vague request such as “publish it” as permission to commit, push, tag, or create a pull request. It asks what publication action is intended.

## Coordination rules

- `token-discipline` is the single source for efficiency rules and the Loop Guard (attempt limit, stop signals, stop procedure). A verification command may be run again after a meaningful code, configuration, or input change; repeating it without such a change is not a new attempt.
- `feature-planning` owns the approval gate for large, cross-cutting, risky, or ambiguous features; the thresholds are defined in the two feature skills. `feature-workflow` must not bypass that gate, but may mark a draft plan `approved` when the user explicitly states approval. If scope grows during implementation, it pauses and returns to `feature-planning`.
- A failure caused by the feature being implemented stays in `feature-workflow`; an unrelated or independently reported defect is reported to the user and handled with `bugfix-workflow`.
- `handoff` records the current state and prior attempts. It must not erase, stash, reset, or silently revert work.
- `git-commit-push` obeys the user's exact authorization: a request to commit is not permission to push, and a request to update the changelog is not permission to commit. The changelog rule itself is in the skill, section 4.

## Notes

- Changelog entries follow the language and format already used by the repository. Commit messages are in English.
- Do not put secrets, access tokens, credentials, or `.env` contents in plans, reports, logs, or handoff notes.
- Do not run destructive commands, deploy, modify production data, or change Git history unless the user explicitly authorizes the specific action.
- If a skill does not appear, check the path, exact filename `SKILL.md`, folder name, frontmatter, and OpenCode skill permissions/configuration.
- When maintaining this package, preserve the seven skill IDs unless a deliberate migration is intended.
