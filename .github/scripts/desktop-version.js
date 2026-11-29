const fs = require("node:fs");
const vm = require("node:vm");

function latestVersion(sourcePath = "data/version-history.js") {
  const source = fs.readFileSync(sourcePath, "utf8");
  const history = source.match(/^const VERSION_HISTORY = \[[\s\S]*?^\];/m);
  if (!history) {
    throw new Error(`Could not find VERSION_HISTORY in ${sourcePath}`);
  }

  const versions = vm.runInNewContext(`${history[0]}\nVERSION_HISTORY`, {}, { timeout: 1000 });
  const latest = versions.at(-1);
  if (typeof latest?.version !== "string" || !/^\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(latest.version)) {
    throw new Error("Latest VERSION_HISTORY entry must use the YYYY.MM.NN[.N] format");
  }
  return latest;
}

if (require.main === module) {
  console.log(latestVersion(process.argv[2]).version.split(".").slice(0, 3).map(Number).join("."));
}

module.exports = { latestVersion };
