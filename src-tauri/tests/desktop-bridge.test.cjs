const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../../app.js"), "utf8");
const start = source.indexOf("async function downloadBlob(");
const end = source.indexOf('\ndocument.addEventListener("click"', start);
assert.ok(start >= 0 && end > start, "downloadBlob must be present");
const downloadSource = source.slice(start, end);
const clickStart = source.indexOf("  const externalLink =", end);
const pageStart = source.indexOf("  const pageLink =", clickStart);
assert.ok(clickStart > end && pageStart > clickStart, "external link handler must be present");
const linkSource = `(event) => { ${source.slice(clickStart, pageStart)} return false; }`;
const printStart = source.indexOf("let nativePdfInProgress = false;");
const printEnd = source.indexOf("// --- CSV export and project backups ---", printStart);
assert.ok(printStart >= 0 && printEnd > printStart, "printReport must be present");
const printSource = source.slice(printStart, printEnd);

test("local desktop builds use the latest application version", () => {
  const root = path.join(__dirname, "../..");
  const version = execFileSync(process.execPath, [path.join(root, ".github/scripts/desktop-version.js")], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "../tauri.conf.json"), "utf8"));
  assert.equal(config.version, version);
  const manifest = fs.readFileSync(path.join(__dirname, "../Cargo.toml"), "utf8");
  assert.match(manifest, new RegExp(`^version = "${version.replaceAll(".", "\\.")}"$`, "m"));
});

test("version history loads before the app and is included in the desktop frontend", () => {
  const root = path.join(__dirname, "../..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g)].map((match) => match[1]);
  const historyIndex = scripts.indexOf("data/version-history.js");
  assert.ok(historyIndex >= 0 && historyIndex < scripts.indexOf("app.js"));

  const copies = [];
  const preparePath = path.join(root, "src-tauri/prepare.cjs");
  vm.runInNewContext(fs.readFileSync(preparePath, "utf8"), {
    __dirname: path.dirname(preparePath),
    require: (name) => name === "node:fs" ? {
      readdirSync: fs.readdirSync,
      mkdirSync() {},
      copyFileSync: (from, to) => copies.push(path.relative(path.join(root, "src-tauri/dist"), to)),
    } : require(name),
  });
  assert.ok(copies.includes("data/version-history.js"));

  const elements = {};
  const context = {
    state: { settings: {}, cables: [], conduits: [] },
    document: { querySelector: (selector) => elements[selector] ||= {} },
    escapeHtml: (text) => text,
    showAllVersionHistory: false,
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, scripts[historyIndex]), "utf8"), context);
  const history = vm.runInContext("VERSION_HISTORY", context);
  const workspaceStart = source.indexOf("function updateWorkspace()");
  const workspaceEnd = source.indexOf("\n/**", workspaceStart);
  const historyStart = source.indexOf("function renderVersionHistory()");
  const historyEnd = source.indexOf("\n/**", historyStart);
  assert.ok(workspaceStart >= 0 && workspaceEnd > workspaceStart && historyStart >= 0 && historyEnd > historyStart);
  vm.runInContext(source.slice(workspaceStart, workspaceEnd) + source.slice(historyStart, historyEnd), context);
  context.updateWorkspace();
  assert.equal(elements["#sidebar-version"].textContent, `v${history.at(-1).version}`);
  assert.ok(context.renderVersionHistory().includes(`v${history.at(-1).version}`));
  assert.ok(!context.renderVersionHistory().includes(`v${history[0].version}`));
  context.showAllVersionHistory = true;
  assert.ok(context.renderVersionHistory().includes(`v${history[0].version}`));
});

function createContext(invoke) {
  const toasts = [];
  const errors = [];
  const downloads = [];
  const menu = { hidden: false };
  const trigger = { setAttribute() {} };
  const context = {
    Blob,
    Uint8Array,
    window: invoke ? { __TAURI__: { core: { invoke } } } : {},
    document: {
      querySelector: (selector) => selector === "#export-menu" ? menu : trigger,
      createElement: () => ({ click() { downloads.push(this.download); } }),
    },
    URL: { createObjectURL: () => "blob:test", revokeObjectURL() {} },
    setTimeout: (callback) => callback(),
    console: { error: (...args) => errors.push(args) },
    showToast: (...args) => toasts.push(args),
  };
  vm.createContext(context);
  vm.runInContext(downloadSource, context);
  return { context, toasts, errors, downloads, menu };
}

test("desktop export sends the file to the native save dialog", async () => {
  const calls = [];
  const result = createContext(async (...args) => { calls.push(args); return true; });
  await result.context.downloadBlob("project.ccs", new Blob(["hello"]));

  assert.equal(calls[0][0], "save_export");
  assert.equal(calls[0][1].filename, "project.ccs");
  assert.deepEqual(Array.from(calls[0][1].contents), [104, 101, 108, 108, 111]);
  assert.equal(result.toasts[0][0], "project.ccs exported.");
  assert.equal(result.menu.hidden, true);
  assert.deepEqual(result.downloads, []);
});

test("cancelling or failing a desktop export never reports success", async () => {
  const cancelled = createContext(async () => false);
  await cancelled.context.downloadBlob("project.ccs", new Blob(["hello"]));
  assert.equal(cancelled.toasts.length, 0);

  const failed = createContext(async () => { throw new Error("write failed"); });
  await failed.context.downloadBlob("project.ccs", new Blob(["hello"]));
  assert.deepEqual(failed.toasts[0], ["Could not export the file.", true]);
  assert.equal(failed.errors.length, 1);
});

test("web export retains the browser download behavior", async () => {
  const result = createContext();
  await result.context.downloadBlob("project.csv", new Blob(["hello"]));
  assert.deepEqual(result.downloads, ["project.csv"]);
  assert.equal(result.toasts[0][0], "project.csv exported.");
});

test("desktop external links use the system browser and report errors", async () => {
  const calls = [];
  const result = createContext(async (...args) => { calls.push(args); throw new Error("open failed"); });
  const handler = vm.runInContext(linkSource, result.context);
  let prevented = false;
  handler({
    target: { closest: () => ({ href: "https://example.com/" }) },
    preventDefault: () => { prevented = true; },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(prevented, true);
  assert.equal(calls[0][0], "open_external");
  assert.equal(calls[0][1].url, "https://example.com/");
  assert.deepEqual(result.toasts[0], ["Could not open the link.", true]);
});

test("web external links keep their normal behavior", () => {
  const result = createContext();
  const handler = vm.runInContext(linkSource, result.context);
  let prevented = false;
  handler({
    target: { closest: () => ({ href: "https://example.com/" }) },
    preventDefault: () => { prevented = true; },
  });
  assert.equal(prevented, false);
});

function createPrintContext(invoke, platform = "Win32") {
  const toasts = [];
  const errors = [];
  const shell = { inert: false };
  const listeners = {};
  const calls = [];
  const classes = new Set();
  const window = {
    ...(invoke ? { __TAURI__: { core: { invoke } } } : {}),
    addEventListener: (name, callback) => { listeners[name] = callback; },
    print: () => calls.push("print"),
  };
  const document = {
    title: "Original",
    querySelector: () => shell,
    documentElement: { classList: { add: (value) => classes.add(value), remove: (value) => classes.delete(value) } },
  };
  const context = {
    window, document, navigator: { platform },
    projectFileName: (extension, type) => `${type}.${extension}`,
    projectFileBaseName: (type) => type,
    showToast: (...args) => toasts.push(args),
    console: { error: (...args) => errors.push(args) },
  };
  vm.createContext(context);
  vm.runInContext(printSource, context);
  return { context, shell, toasts, errors, listeners, calls, document, classes };
}

test("desktop reports export PDFs with the expected orientation and cleanup", async () => {
  for (const [report, landscape] of [["Bill of Materials", false], ["Conduit Fill Report", true], ["Master Report", true]]) {
    let finish;
    const calls = [];
    const result = createPrintContext((...args) => {
      calls.push(args);
      return new Promise((resolve) => { finish = resolve; });
    });
    let cleaned = false;
    const exporting = result.context.printReport(report, () => { cleaned = true; });
    assert.equal(result.shell.inert, true);
    assert.equal(calls[0][0], "save_pdf");
    assert.equal(calls[0][1].filename, `${report}.pdf`);
    assert.equal(calls[0][1].landscape, landscape);
    finish(true);
    await exporting;
    assert.equal(result.shell.inert, false);
    assert.equal(cleaned, true);
    assert.equal(result.toasts[0][0], "PDF exported.");
  }
});

test("cancelled and failed PDF exports clean up without reporting success", async () => {
  for (const failing of [false, true]) {
    const result = createPrintContext(async () => {
      if (failing) throw new Error("PDF failed");
      return false;
    });
    let cleaned = false;
    await result.context.printReport("Master Report", () => { cleaned = true; });
    assert.equal(result.shell.inert, false);
    assert.equal(cleaned, true);
    assert.equal(result.toasts.length, failing ? 1 : 0);
    assert.equal(result.errors.length, failing ? 1 : 0);
  }
});

test("macOS PDF scaling applies only during export and is removed on success or failure", async () => {
  for (const fail of [false, true]) {
    let finish;
    const result = createPrintContext(() => new Promise((resolve, reject) => {
      finish = () => fail ? reject(new Error("PDF failed")) : resolve(true);
    }), "MacIntel");
    const exporting = result.context.printReport("Master Report");
    assert.equal(result.classes.has("macos-pdf-print"), true);
    finish();
    await exporting;
    assert.equal(result.classes.has("macos-pdf-print"), false);
  }
  const windows = createPrintContext(async () => true);
  await windows.context.printReport("Master Report");
  assert.equal(windows.classes.has("macos-pdf-print"), false);
});

test("web reports continue using the print dialog and afterprint cleanup", async () => {
  const result = createPrintContext();
  let cleaned = false;
  await result.context.printReport("Master Report", () => { cleaned = true; });
  assert.deepEqual(result.calls, ["print"]);
  assert.equal(result.document.title, "Master Report");
  assert.equal(cleaned, false);
  result.listeners.afterprint();
  assert.equal(result.document.title, "Original");
  assert.equal(cleaned, true);
});

test("conduit fill actions export CSV and prepare and clean up print output", () => {
  const classes = new Set();
  const root = { innerHTML: "", replaceChildren() { this.innerHTML = ""; } };
  const menu = { hidden: false };
  const trigger = { setAttribute(name, value) { this[name] = value; } };
  const exported = [];
  let printCallback;
  const context = {
    nativePdfInProgress: false,
    document: {
      querySelector: (selector) => ({ "#print-root": root, "#export-menu": menu, "#export-trigger": trigger })[selector],
      body: { classList: { add: (value) => classes.add(value), remove: (value) => classes.delete(value) } },
    },
    projectFileName: (extension, type) => `${type}.${extension}`,
    conduitFillExportRows: () => [["Conduit Number"], ["P1"]],
    exportCsv: (...args) => exported.push(args),
    renderConduitFillPrint: () => "<table>fill report</table>",
    printReport: (name, callback) => { assert.equal(name, "Conduit Fill Report"); printCallback = callback; },
  };
  vm.createContext(context);
  for (const name of ["handleAction", "printConduitFillReport"]) {
    const start = source.indexOf(`function ${name}(`);
    const end = source.indexOf("\n}", start);
    assert.ok(start >= 0 && end > start);
    vm.runInContext(source.slice(start, end + 2), context);
  }
  context.handleAction("export-conduit-fill");
  assert.equal(exported[0][0], "Conduit Fill Report.csv");
  assert.deepEqual(exported[0][1], [["Conduit Number"], ["P1"]]);
  context.handleAction("print-conduit-fill");
  assert.equal(root.innerHTML, "<table>fill report</table>");
  assert.equal(menu.hidden, true);
  assert.equal(trigger["aria-expanded"], "false");
  assert.equal(classes.has("printing-conduit-fill"), true);
  printCallback();
  assert.equal(root.innerHTML, "");
  assert.equal(classes.has("printing-conduit-fill"), false);
  context.nativePdfInProgress = true;
  let warning;
  context.showToast = (message) => { warning = message; };
  context.handleAction("print-conduit-fill");
  assert.match(warning, /already in progress/);
});

test("standalone and master BOM reports share the report header without changing the screen header", () => {
  const context = {
    state: { settings: { clientName: "Example", clientProjectNumber: "EX-002", internalProjectNumber: "INT-002", revisionNumber: "1", editorName: "Designer" } },
    billOfMaterialsGroups: () => ({ usedCableTypes: [], usedConduitGroups: [] }),
    escapeHtml: (value) => String(value),
    titleCaseHeading: (value) => value,
    projectName: () => "Conduit Tee",
    detail: (label, value) => `<label>${label}</label><span>${value}</span>`,
    renderConduitCablePrint: () => "",
    renderConduitFillPrint: () => "",
    renderVoltageDropPrint: () => "",
  };
  vm.createContext(context);
  for (const name of ["renderReportPrintHeader", "renderBillOfMaterials", "renderBillOfMaterialsPrint", "renderMasterReport"]) {
    const start = source.indexOf(`function ${name}(`);
    const end = source.indexOf("\n}", start);
    assert.ok(start >= 0 && end > start, `${name} must be present`);
    vm.runInContext(source.slice(start, end + 2), context);
  }
  const screen = context.renderBillOfMaterials();
  const master = context.renderMasterReport();
  const header = context.renderReportPrintHeader("Bill of Materials");
  assert.ok(screen.includes(`<div class="bom-print-header">${header}</div>`));
  assert.ok(screen.includes('<section class="content-card bom-project-card">'));
  assert.ok(master.includes(header));
  assert.match(header, /<h1>Bill of Materials<\/h1>[\s\S]*Generated [\s\S]*<h2>Conduit Tee<\/h2>/);
  for (const value of ["Example", "EX-002", "INT-002", "Designer"]) assert.ok(header.includes(value));
});

test("BOM screen, print, and master reports show grouped totals in material order", () => {
  const types = [
    { id: "long", manufacturer: "Acme Cable", specNumber: "A1", specType: "3/C" },
    { id: "ten", manufacturer: "Acme", specNumber: "Z10", specType: "1/C" },
    { id: "two", manufacturer: "Acme", specNumber: "Z2", specType: "1/C" },
  ];
  const context = {
    state: {
      settings: {},
      cables: [
        { cableTypeId: "long", length: 10 }, { cableTypeId: "ten", length: 20 },
        { cableTypeId: "two", length: 30 }, { cableTypeId: "two", length: null },
      ],
      conduits: [
        { size: '4"', racewayType: "Steel", length: 40 },
        { size: '1/2"', racewayType: "Steel", length: 10 },
        { size: '1/2"', racewayType: "Steel", length: 20 },
        { size: '3/4"', racewayType: "Steel", length: 0 },
      ],
    },
    numberCollator: new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }),
    cableType: (id) => types.find((type) => type.id === id),
    racewayTypeLabel: (type) => type,
    escapeHtml: (value) => String(value),
    titleCaseHeading: (value) => value,
    projectName: () => "Project",
    detail: () => "",
    renderReportPrintHeader: () => "",
    renderConduitCablePrint: () => "",
    renderConduitFillPrint: () => "",
    renderVoltageDropPrint: () => "",
  };
  vm.createContext(context);
  const sizes = source.match(/^const CONDUIT_SIZES = .*;$/m);
  assert.ok(sizes);
  vm.runInContext(sizes[0], context);
  const lengthsStart = source.indexOf("function formatNumber(");
  const lengthsEnd = source.indexOf("// --- Table sorting helpers ---", lengthsStart);
  assert.ok(lengthsStart >= 0 && lengthsEnd > lengthsStart);
  vm.runInContext(source.slice(lengthsStart, lengthsEnd), context);
  for (const name of ["billOfMaterialsGroups", "renderBillOfMaterials", "renderBillOfMaterialsPrint", "renderMasterReport"]) {
    const first = source.indexOf(`function ${name}(`);
    const last = source.indexOf("\n}", first);
    assert.ok(first >= 0 && last > first);
    vm.runInContext(source.slice(first, last + 2), context);
  }
  for (const html of [context.renderBillOfMaterials(), context.renderBillOfMaterialsPrint(), context.renderMasterReport()]) {
    const cableRows = html.match(/<h2>Cable Materials<\/h2>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/);
    const conduitRows = html.match(/<h2>Conduit Materials<\/h2>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/);
    assert.ok(cableRows && conduitRows);
    assert.match(cableRows[1], /Acme<\/td><td>Z2<\/td><td>30 FT \+ <span class="tag tbd">TBD<\/span>[\s\S]*Acme<\/td><td>Z10<\/td>[\s\S]*Acme Cable<\/td><td>A1<\/td>/);
    assert.match(conduitRows[1], /1\/2"<\/td><td>Steel<\/td><td>30 FT<\/td>[\s\S]*3\/4"<\/td><td>Steel<\/td><td>0 FT<\/td>[\s\S]*4"<\/td><td>Steel<\/td><td>40 FT<\/td>/);
  }
});
