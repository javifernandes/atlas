---
id: spec-workstream-atlas.operating-practice.usage-guide
kind: artifact
title: Atlas Usage Guide
parent: spec-workstream-atlas.operating-practice
status: shaping
horizon: now
---

Use Atlas to see what a project is becoming, what work is planned, and which
changes landed. Start with one item and one plan in the repository that owns
the project.

- **Workspace** is where a team brings its Sources together. Its name labels
  the root of the workspace map.
- **Source** is where Atlas reads the project's records, such as a connected
  GitHub repository.
- **Project** is an Atlas item with `kind: project` that represents a product
  or system. It can span several repositories. Declare it in Markdown if it
  belongs on the map as a Project.

### 1. Add an item and a plan

In your project repository, add these two files. Replace `my-project` and the
example titles and paths with your own.

- `atlas/items/my-project.md` describes your project as it exists today. Give it
  a stable `id: my-project`, `title: My Project`, and `kind: project`. Set
  `relatedPlans` to a list containing `plans/next/01-first-improvement.md`.
- `plans/next/01-first-improvement.md` describes the next change. Start with a
  title and `Status: next`. Capture the problem, what someone should be able to
  do after the change, and how to verify it.

Review the files in GitHub and merge them into the repository's default branch.
See the [source shape reference](https://github.com/javifernandes/atlas/blob/main/atlas/SOURCE-SHAPE.md)
and [plan workflow](https://github.com/javifernandes/atlas/blob/main/docs/plan-execution-workflow.md)
when you need more options.

### 2. Connect the repository and verify the import

Create or open the Workspace that should own the Source. As a Workspace
manager, go to **Settings → Sources → Add repository**. Select
your repository and click **Add**. If it is missing, use **Manage GitHub
access** and check that the Atlas GitHub App can access the repository.

Once the import completes, open **My Project** in Atlas, follow the related
plan, and confirm that both point to the expected source files. If they
are missing, check **Settings → History** for the import result and verify that
the files are on the default branch.

### 3. Link implementation evidence when work lands

Move a plan to `plans/current/` and update its status when work starts.
When a PR implements it, put the plan reference in the PR body, for example
`Atlas-Implements: plans/current/01-first-improvement.md`. After the PR merges,
look for it under **Merged PRs** in the plan's **Overview**.
Use [evidence binding guidelines](https://github.com/javifernandes/atlas/blob/main/docs/atlas-evidence-binding-guidelines.md)
for item changes and cross-repository references.
