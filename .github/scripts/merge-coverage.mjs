#!/usr/bin/env node
/**
 * Merge every workspace's LCOV report into one repository-root report.
 *
 * Each workspace runs its own test runner, so `turbo run test:coverage` leaves
 * an `lcov.info` per workspace whose `SF:` paths are relative to *that*
 * workspace (`src/index.ts`, `lib/auth/admin.ts`, ...). Uploading those as-is
 * is ambiguous — `src/index.ts` exists in three packages — so Codecov can
 * attribute a file to the wrong workspace.
 *
 * This rewrites each `SF:` path to be relative to the repository root and
 * concatenates the reports into `coverage/lcov.info`, which is the single file
 * CI uploads. Workspace discovery follows the root `package.json` `workspaces`
 * globs (`apps/*`, `packages/*`), so every app under `apps/` is included — not
 * only packages.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Workspace directories, from the root package.json `workspaces` globs. */
export function workspaceDirs(root = repoRoot) {
  const { workspaces = [] } = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );

  const dirs = workspaces.flatMap((pattern) => {
    // A literal path (`apps/ai-broker-web`) is a workspace itself.
    if (!pattern.endsWith("/*")) {
      return fs.existsSync(path.join(root, pattern)) ? [pattern] : [];
    }

    // Every other glob in this repo is a single `<dir>/*` level (`apps/*`,
    // `packages/*`) — any new app under apps/ is picked up automatically.
    const parent = pattern.replace(/\/\*$/, "");
    const parentPath = path.join(root, parent);
    if (!fs.existsSync(parentPath)) return [];

    return fs
      .readdirSync(parentPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.posix.join(parent, entry.name));
  });

  // Skip stray folders that are not installable workspaces.
  return [...new Set(dirs)]
    .filter((workspace) => fs.existsSync(path.join(root, workspace, "package.json")))
    .sort();
}

/** Rewrite `SF:` paths in an LCOV report so they resolve from the repo root. */
export function rebase(lcov, workspace, root = repoRoot) {
  return lcov.replace(/^SF:(.*)$/gm, (_match, file) => {
    const trimmed = file.trim();
    const relative = path.isAbsolute(trimmed)
      ? path.relative(root, trimmed)
      : path.posix.join(workspace, trimmed);
    return `SF:${relative.split(path.sep).join("/")}`;
  });
}

/** Merge every workspace `coverage/lcov.info` into `coverage/lcov.info` at root. */
export function mergeCoverage(root = repoRoot) {
  const merged = [];
  const covered = [];
  const workspaces = workspaceDirs(root);

  for (const workspace of workspaces) {
    const report = path.join(root, workspace, "coverage", "lcov.info");
    if (!fs.existsSync(report)) continue;

    const lcov = fs.readFileSync(report, "utf8");
    if (!lcov.trim()) continue;

    merged.push(rebase(lcov, workspace, root).trimEnd());
    covered.push(workspace);
  }

  if (merged.length === 0) {
    console.error(
      "[coverage] No workspace produced coverage/lcov.info.\n" +
        "  Run `bun run test:coverage` so the test runners emit their reports first.",
    );
    process.exitCode = 1;
    return { covered: [], outputPath: null };
  }

  const outputPath = path.join(root, "coverage", "lcov.info");
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${merged.join("\n")}\n`);

  const apps = covered.filter((workspace) => workspace.startsWith("apps/"));
  const packages = covered.filter((workspace) => workspace.startsWith("packages/"));

  console.log(`[coverage] Merged ${covered.length} report(s) into coverage/lcov.info`);
  if (apps.length) {
    console.log(`[coverage] Apps (${apps.length}):`);
    for (const workspace of apps) console.log(`  - ${workspace}`);
  } else {
    console.log("[coverage] Apps (0): none produced coverage/lcov.info");
  }
  if (packages.length) {
    console.log(`[coverage] Packages (${packages.length}):`);
    for (const workspace of packages) console.log(`  - ${workspace}`);
  }

  return { covered, outputPath };
}

const isMain =
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isMain) {
  mergeCoverage();
}
