const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const releaseScript = path.resolve(__dirname, "../../.github/scripts/release.js");
const versionScript = path.resolve(__dirname, "../../.github/scripts/desktop-version.js");

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trurun-release-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, ".github/scripts"), { recursive: true });
  fs.mkdirSync(path.join(root, "data"));
  fs.mkdirSync(path.join(root, "bin"));
  fs.copyFileSync(versionScript, path.join(root, ".github/scripts/desktop-version.js"));
  fs.writeFileSync(path.join(root, "data/version-history.js"), 'const VERSION_HISTORY = [\n  { version: "2026.11.21", changes: ["Old change."] },\n  { version: "2026.11.22", changes: ["First change.", "Second change."] },\n];\n');
  fs.writeFileSync(path.join(root, "bin/git"), `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2).join(" ");
let output = "";
if (args === "rev-parse --show-toplevel") output = process.env.TEST_ROOT;
else if (args === "status --porcelain") output = process.env.TEST_DIRTY || "";
else if (args === "branch --show-current") output = "main";
else if (args === "rev-parse HEAD") output = "1234567890abcdef";
else if (args === "ls-remote --refs origin refs/heads/main") output = "1234567890abcdef\\trefs/heads/main";
else if (args.startsWith("tag --list ")) output = process.env.TEST_LOCAL_TAG || "";
else if (args === "remote get-url origin") output = "https://github.com/eaconner/ConduitCableSchedule.git";
else if (args.startsWith("ls-remote --tags")) {
  if (process.env.TEST_REMOTE_TAG || fs.existsSync(process.env.TEST_ROOT + "/published")) {
    output = "1234567890abcdef\\trefs/tags/v2026.11.22";
  }
} else { console.error("Unexpected git call: " + args); process.exit(1); }
console.log(output);
`, { mode: 0o755 });
  fs.writeFileSync(path.join(root, "bin/gh"), `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "repo" && args[1] === "view") {
  if (args[2] !== "eaconner/ConduitCableSchedule") process.exit(1);
  console.log(JSON.stringify({nameWithOwner: "eaconner/TruRun", url: "https://github.com/eaconner/TruRun"}));
} else if (args[0] === "release" && args[1] === "view") {
  console.log(JSON.stringify({tagName: "v2026.11.21"}));
} else if (args[0] === "release" && args[1] === "create") {
  fs.writeFileSync(process.env.TEST_ROOT + "/args.json", JSON.stringify(args));
  fs.writeFileSync(process.env.TEST_ROOT + "/published", "");
  console.log("https://github.com/eaconner/TruRun/releases/tag/v2026.11.22");
} else { console.error("Unexpected gh call"); process.exit(1); }
`, { mode: 0o755 });
  return {
    root,
    run(env = {}, tag = "v2026.11.22") {
      return spawnSync(process.execPath, [releaseScript, tag], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, ...env, TEST_ROOT: root, PATH: `${path.join(root, "bin")}${path.delimiter}${process.env.PATH}` },
      });
    },
  };
}

test("publishes the latest version history changes and a previous-release changelog", (t) => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const args = JSON.parse(fs.readFileSync(path.join(f.root, "args.json"), "utf8"));
  assert.equal(args[args.indexOf("--target") + 1], "1234567890abcdef");
  assert.equal(args[args.indexOf("--title") + 1], "v2026.11.22");
  assert.equal(args[args.indexOf("--notes") + 1], "- First change.\n- Second change.\n\n**Full Changelog**: https://github.com/eaconner/TruRun/compare/v2026.11.21...v2026.11.22");
});

test("desktop version command still accepts a history path and normalizes its version", (t) => {
  const f = fixture(t);
  const source = path.join(f.root, "custom-history.js");
  fs.writeFileSync(source, 'const VERSION_HISTORY = [\n  { version: "2026.01.01" },\n];\n');
  const result = spawnSync(process.execPath, [versionScript, source], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "2026.1.1");
});

test("point releases use their full version for release notes and the base version for desktop builds", (t) => {
  const f = fixture(t);
  const history = path.join(f.root, "data/version-history.js");
  fs.writeFileSync(history, 'const VERSION_HISTORY = [\n  { version: "2026.11.22.1", changes: ["Point release change."] },\n];\n');
  const desktop = spawnSync(process.execPath, [versionScript, history], { encoding: "utf8" });
  assert.equal(desktop.status, 0, desktop.stderr);
  assert.equal(desktop.stdout.trim(), "2026.11.22");

  for (const tag of ["v2026.11.22", "v2026.11.22.2"]) {
    const mismatch = f.run({}, tag);
    assert.notEqual(mismatch.status, 0);
    assert.match(mismatch.stderr, /does not match the latest app version/);
    assert.equal(fs.existsSync(path.join(f.root, "published")), false);
  }
  const result = f.run({}, "v2026.11.22.1");
  assert.equal(result.status, 0, result.stderr);
  const args = JSON.parse(fs.readFileSync(path.join(f.root, "args.json"), "utf8"));
  assert.equal(args[args.indexOf("--title") + 1], "v2026.11.22.1");
  assert.match(args[args.indexOf("--notes") + 1], /^- Point release change\./);
});

test("refuses to publish missing or invalid version history changes", (t) => {
  const f = fixture(t);
  for (const changes of ["undefined", "[]", '["Valid", "  "]', '["Valid", 42]']) {
    fs.writeFileSync(path.join(f.root, "data/version-history.js"), `const VERSION_HISTORY = [\n  { version: "2026.11.22", changes: ${changes} },\n];\n`);
    const result = f.run();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /nonempty list of change descriptions/);
    assert.equal(fs.existsSync(path.join(f.root, "published")), false);
  }
});
test("refuses dirty trees, mismatched versions, and existing tags before publishing", (t) => {
  const f = fixture(t);
  for (const [env, tag, message] of [
    [{ TEST_DIRTY: " M app.js" }, "v2026.11.22", /working tree must be clean/],
    [{}, "v2026.11.23", /does not match the latest app version/],
    [{ TEST_LOCAL_TAG: "v2026.11.22" }, "v2026.11.22", /Local tag .* already exists/],
    [{ TEST_REMOTE_TAG: "1" }, "v2026.11.22", /Remote tag .* already exists/],
  ]) {
    const result = f.run(env, tag);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
    assert.equal(fs.existsSync(path.join(f.root, "published")), false);
  }
});
