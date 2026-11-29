const { spawnSync } = require("node:child_process");
const { latestVersion } = require("./desktop-version.js");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed: ${result.stderr.trim() || `exit ${result.status}`}`);
  }
  return result.stdout.trim();
}

function main() {
  const [tag, ...extra] = process.argv.slice(2);
  if (!tag || extra.length || !/^v\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(tag)) {
    throw new Error("Usage: node .github/scripts/release.js vYYYY.MM.NN[.N]");
  }

  const root = run("git", ["rev-parse", "--show-toplevel"]);
  process.chdir(root);
  if (run("git", ["status", "--porcelain"])) throw new Error("The working tree must be clean.");
  if (run("git", ["branch", "--show-current"]) !== "main") throw new Error("Check out main before publishing.");

  const head = run("git", ["rev-parse", "HEAD"]);
  const remoteMain = run("git", ["ls-remote", "--refs", "origin", "refs/heads/main"]).split(/\s+/)[0];
  if (head !== remoteMain) throw new Error("HEAD must match origin/main. Push or update main before publishing.");

  const entry = latestVersion();
  const expectedVersion = tag.slice(1).split(".").slice(0, entry.version.split(".").length).map(Number).join(".");
  const appVersion = entry.version.split(".").map(Number).join(".");
  if (expectedVersion !== appVersion) throw new Error(`Tag version does not match the latest app version (${appVersion}).`);
  if (!Array.isArray(entry.changes) || entry.changes.length === 0 ||
      entry.changes.some((change) => typeof change !== "string" || !change.trim())) {
    throw new Error("Latest VERSION_HISTORY entry must contain a nonempty list of change descriptions.");
  }
  const notes = entry.changes.map((change) => `- ${change.trim().replace(/\r?\n/g, "\n  ")}`).join("\n");
  if (run("git", ["tag", "--list", tag])) throw new Error(`Local tag ${tag} already exists.`);
  if (run("git", ["ls-remote", "--tags", "--refs", "origin", `refs/tags/${tag}`])) {
    throw new Error(`Remote tag ${tag} already exists.`);
  }

  const remote = run("git", ["remote", "get-url", "origin"]);
  const match = remote.match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/]+\/[^/]+?)(?:\.git)?$/i);
  if (!match) throw new Error("origin must be a GitHub repository URL.");
  const repo = JSON.parse(run("gh", ["repo", "view", match[1], "--json", "nameWithOwner,url"]));
  const previous = JSON.parse(run("gh", ["release", "view", "--repo", repo.nameWithOwner, "--json", "tagName"])).tagName;
  if (!previous) throw new Error("Could not determine the previous published release.");
  const body = `${notes}\n\n**Full Changelog**: ${repo.url}/compare/${previous}...${tag}`;
  console.log(`Publishing ${tag} at ${head}, compared with ${previous}.`);
  const url = run("gh", [
    "release", "create", tag, "--repo", repo.nameWithOwner, "--target", head,
    "--title", tag, "--notes", body,
  ]);
  console.log(url);
  const remoteTag = run("git", ["ls-remote", "--tags", "origin", `refs/tags/${tag}`, `refs/tags/${tag}^{}`]);
  const tagLines = remoteTag.split("\n").filter(Boolean);
  const target = (tagLines.find((line) => line.endsWith("^{}")) || tagLines[0] || "").split(/\s+/)[0];
  if (target !== head) throw new Error(`Published tag ${tag} does not point to ${head}; inspect the release immediately.`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
