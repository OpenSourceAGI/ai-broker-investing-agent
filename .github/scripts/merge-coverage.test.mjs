import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mergeCoverage, rebase, workspaceDirs } from "./merge-coverage.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("workspaceDirs includes every apps/* and packages/* workspace", () => {
  const dirs = workspaceDirs(repoRoot);
  assert.ok(dirs.includes("apps/ai-broker-web"), "expected apps/ai-broker-web");
  assert.ok(
    dirs.includes("apps/ai-broker-native-wrapper"),
    "expected apps/ai-broker-native-wrapper",
  );
  assert.ok(dirs.some((dir) => dir.startsWith("packages/")), "expected packages");
  assert.equal(
    dirs.every((dir) => fs.existsSync(path.join(repoRoot, dir, "package.json"))),
    true,
  );
});

test("workspaceDirs expands apps/* so a new app is discovered", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "merge-coverage-"));
  try {
    fs.writeFileSync(
      path.join(tmp, "package.json"),
      JSON.stringify({ workspaces: ["apps/*", "packages/*"] }),
    );
    fs.mkdirSync(path.join(tmp, "apps", "future-app"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, "apps", "future-app", "package.json"),
      JSON.stringify({ name: "future-app" }),
    );
    fs.mkdirSync(path.join(tmp, "apps", "not-a-workspace"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "packages", "lib-a"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, "packages", "lib-a", "package.json"),
      JSON.stringify({ name: "lib-a" }),
    );

    const dirs = workspaceDirs(tmp);
    assert.deepEqual(dirs, ["apps/future-app", "packages/lib-a"]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("rebase prefixes relative SF paths with the workspace", () => {
  const out = rebase("SF:src/index.ts\nend_of_record\n", "apps/ai-broker-web");
  assert.match(out, /^SF:apps\/ai-broker-web\/src\/index\.ts$/m);
});

test("mergeCoverage concatenates app and package LCOV with root-relative paths", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "merge-coverage-"));
  try {
    fs.writeFileSync(
      path.join(tmp, "package.json"),
      JSON.stringify({ workspaces: ["apps/*", "packages/*"] }),
    );
    for (const workspace of ["apps/demo-app", "packages/demo-lib"]) {
      fs.mkdirSync(path.join(tmp, workspace, "coverage"), { recursive: true });
      fs.writeFileSync(
        path.join(tmp, workspace, "package.json"),
        JSON.stringify({ name: workspace }),
      );
      fs.writeFileSync(
        path.join(tmp, workspace, "coverage", "lcov.info"),
        `SF:src/main.ts\nDA:1,1\nend_of_record\n`,
      );
    }

    const { covered, outputPath } = mergeCoverage(tmp);
    assert.deepEqual(covered, ["apps/demo-app", "packages/demo-lib"]);
    const merged = fs.readFileSync(outputPath, "utf8");
    assert.match(merged, /SF:apps\/demo-app\/src\/main\.ts/);
    assert.match(merged, /SF:packages\/demo-lib\/src\/main\.ts/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
