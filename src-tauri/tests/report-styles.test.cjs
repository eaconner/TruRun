const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");

function section(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `${start} must be present`);
  return source.slice(first, last);
}

function createContext() {
  const context = {
    console: { error() {} },
    THEME_PREFERENCES: ["system", "light", "dark"],
    PAGE_SIZE_OPTIONS: [25, 50, 75, 100, "all"],
    PAGINATION_TABLES: ["cables", "conduits", "voltageDrop", "cableTypes", "equipment"],
    NEC_EDITIONS: ["2017", "2020", "2023", "2026"], CABLE_MATERIALS: [], CABLE_FILL_TYPES: [], CABLE_SPEC_CONSTRUCTIONS: [],
    CABLE_SPEC_SIZES: [], RACEWAY_TYPES: [], CONDUIT_FILL_CONDITIONS: [],
    CABLE_TRAY_LOCATION_ID: "tray",
    normalizeCableTrayLocations: (project) => project,
    normalizeCableTypeMaterials: (project) => project,
    normalizedLocationName: (name) => name,
    sortByNumber: (items) => [...items].sort((a, b) => a.number.localeCompare(b.number)),
    locationName: (id) => id,
    cableLocationName: (id) => id,
    cablePurposeDisplay: (cable) => cable.purpose,
    cableType: () => ({ manufacturer: "Maker", specNumber: "Spec", specType: "3/C" }),
    projectFileName: (extension, type) => `${type}.${extension}`,
  };
  vm.createContext(context);
  vm.runInContext(section("const CONDUIT_CABLE_COLUMNS", "// --- Initial project state ---"), context);
  vm.runInContext(section("const emptyState = () =>", "/**\n * Loads application state"), context);
  vm.runInContext(section("function formatNumber(", "/**\n * Sums all scheduled"), context);
  vm.runInContext(section("function cableExportRows(", "/**\n * Generates export rows for conduit schedule"), context);
  vm.runInContext(section("function reportPercent(", "/**\n * Exports data rows to CSV"), context);
  vm.runInContext(section("function exportCsv(", "/**\n * Exports the current project state"), context);
  vm.runInContext(section("function validateBackupData(", "async function importProjectBackup"), context);
  return context;
}

const plain = (value) => JSON.parse(JSON.stringify(value));

test("style help shows a valid example and documents every export field and heading", () => {
  const context = createContext();
  let focused = false;
  context.modalRoot = { innerHTML: "", querySelector: () => ({ focus: () => { focused = true; } }) };
  vm.runInContext(section("function escapeHtml(", "\n/**"), context);
  vm.runInContext(section("function openConduitCableStyleHelp(", "\n/**"), context);
  context.openConduitCableStyleHelp();
  const html = context.modalRoot.innerHTML;
  assert.ok(focused);
  assert.match(html, /role="dialog" aria-modal="true" aria-labelledby="modal-title"/);
  assert.match(html, /data-action="close-modal"/);
  assert.match(source, /data-action="show-conduit-cable-style-help"/);
  assert.match(source, /action === "show-conduit-cable-style-help"\) return openConduitCableStyleHelp\(\)/);

  const example = html.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)[1]
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  assert.equal(context.validateConduitCableStyles([JSON.parse(example)]).length, 1);
  const columns = plain(vm.runInContext("[...CONDUIT_CABLE_COLUMNS, ...CONDUIT_CABLE_EXTRA_COLUMNS].map(({ field, heading }) => ({ field, heading }))", context));
  const rows = [...html.matchAll(/<tr><td><code>([^<]+)<\/code><\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)];
  assert.equal(rows.length, columns.length);
  for (const { field, heading } of columns) {
    const row = rows.find((match) => match[1] === field);
    assert.ok(row, `Missing help for ${field}`);
    assert.equal(row[2], heading.toUpperCase());
    assert.ok(row[3].trim(), `Missing description for ${field}`);
  }
});

test("export menu groups formats and rebuilds a separate custom export list", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const row = html.match(/<div class="export-row"><span class="export-name">Conduit Cable Schedule<\/span>[\s\S]*?<\/div><\/div>/);
  assert.ok(row);
  assert.match(row[0], /data-action="export-conduit-cable-csv"/);
  assert.match(row[0], /data-action="print-conduit-cable"/);
  assert.ok(html.indexOf('id="custom-exports"') > html.indexOf('data-action="print-master-report"'));

  const menu = { hidden: true };
  const customSection = { hidden: true };
  const customList = { innerHTML: "" };
  const trigger = {
    addEventListener: (event, callback) => { trigger.click = callback; },
    setAttribute: (name, value) => { trigger[name] = value; },
  };
  const context = {
    state: { settings: { conduitCableStyles: [{ name: 'Client <A> & "B"' }] } },
    document: {
      querySelector: (selector) => ({
        "#export-menu": menu, "#export-trigger": trigger,
        "#custom-exports": customSection, "#custom-conduit-cable-styles": customList,
      })[selector],
    },
  };
  vm.createContext(context);
  vm.runInContext(section("function escapeHtml(", "\n/**"), context);
  vm.runInContext(section('document.querySelector("#export-trigger").addEventListener', 'document.querySelector("#backup-import-input")'), context);
  trigger.click();
  assert.equal(menu.hidden, false);
  assert.equal(trigger["aria-expanded"], "true");
  assert.equal(customSection.hidden, false);
  assert.match(customList.innerHTML, /data-id="Client &lt;A&gt; &amp; &quot;B&quot;"/);
  assert.match(customList.innerHTML, /aria-label="Custom Conduit Cable Client &lt;A&gt; &amp; &quot;B&quot; CSV"/);
  context.state.settings.conduitCableStyles = [];
  trigger.click();
  assert.equal(menu.hidden, true);
  assert.equal(trigger["aria-expanded"], "false");
  assert.equal(customSection.hidden, true);
  assert.equal(customList.innerHTML, "");
});

test("desktop export format buttons announce PDF instead of print", () => {
  const button = {
    textContent: "PRINT",
    label: "Conduit Fill Report PRINT",
    getAttribute: () => button.label,
    setAttribute: (name, value) => { button.label = value; },
  };
  const context = {
    window: { __TAURI__: {} },
    document: { querySelectorAll: () => [button] },
  };
  const start = source.lastIndexOf("if (window.__TAURI__) {");
  const end = source.indexOf("\n\nupdateWorkspace();", start);
  assert.ok(start >= 0 && end > start);
  vm.runInNewContext(source.slice(start, end), context);
  assert.equal(button.textContent, "PDF");
  assert.equal(button.label, "Conduit Fill Report PDF");
});

test("conduit cable print formats only numeric lengths with feet in standalone and master reports", () => {
  const rows = [
    ["CONDUIT NUMBER", "CONDUIT SIZE", "CONDUIT / CABLE LENGTH", "CABLE NUMBER"],
    ["P1", "1\"", 0, null],
    [null, null, "25.5 FT", "C1"],
    [null, null, "*", "C2"],
    null,
    ["P2", "TBD", "TBD", null],
  ];
  const context = {
    formattedConduitCableRows: () => rows,
    renderReportPrintHeader: () => "",
    renderConduitFillPrint: () => "",
    renderVoltageDropPrint: () => "",
    renderBillOfMaterialsPrint: () => "",
    escapeHtml: (value) => String(value),
  };
  vm.createContext(context);
  vm.runInContext(section("function renderConduitCablePrint(", "\n/**"), context);
  vm.runInContext(section("function renderMasterReport(", "\n/**"), context);
  for (const html of [context.renderConduitCablePrint(), context.renderMasterReport()]) {
    assert.match(html, /<th>CONDUIT<br>\/ CABLE<br>LENGTH<\/th>/);
    assert.match(html, /<td>0 ft<\/td>/);
    assert.match(html, /<td>25\.5 FT<\/td>/);
    assert.match(html, /<td>\*<\/td>/);
    assert.match(html, /<td>TBD<\/td><td><\/td>/);
  }
  assert.equal(rows[1][2], 0);
  assert.equal(rows[2][2], "25.5 FT");
});

test("example style validates and rejects malformed or duplicate layouts", () => {
  const context = createContext();
  const example = JSON.parse(fs.readFileSync(path.join(root, "examples/styles/client-example.json"), "utf8"));
  assert.deepEqual(plain(context.validateConduitCableStyles([example])), [example]);
  for (const invalid of [
    { name: "", columns: [{ field: "cable_number" }] },
    { name: "Example", columns: [] },
    { name: "Example", columns: [{ field: "unknown" }] },
    { name: "Example", columns: [{ field: "cable_number", heading: "" }] },
    { name: "Example", columns: [{ field: "cable_number", extra: true }] },
    { name: "Example", columns: [{ field: "cable_number" }], extra: true },
  ]) assert.throws(() => context.validateConduitCableStyles([invalid]));
  assert.throws(() => context.validateConduitCableStyles([example, { ...example, name: " client example " }]), /Duplicate/);
});

test("custom export reorders existing rows without changing the default or CSV safety", () => {
  const context = createContext();
  const cable = { id: "c1", number: "Cable-a", length: 30, fromLocationId: "source", toLocationId: "load", purpose: "power" };
  context.state = {
    cables: [cable],
    conduits: [
      { number: "P1", size: '1"', length: 10, fromLocationId: "source", toLocationId: "tee", cableIds: ["c1"] },
      { number: "P2", size: '1"', length: 20, fromLocationId: "tee", toLocationId: "load", cableIds: ["c1"] },
    ],
  };
  const downloads = [];
  context.download = (...args) => downloads.push(args);
  context.exportConduitCableCsv();
  const defaultCsv = downloads[0][1];
  assert.match(defaultCsv, /^﻿"CONDUIT NUMBER","CONDUIT SIZE","CONDUIT \/ CABLE LENGTH","CABLE NUMBER"/);
  assert.match(defaultCsv, /"P1","1""","10","","","","","SOURCE","TEE","CONDUIT ROUTING"/);
  assert.match(defaultCsv, /"","","30 FT","Cable-a","MAKER SPEC","1","3\/C","SOURCE","LOAD","POWER"/);
  assert.match(defaultCsv, /"","","\*","Cable-a"/);

  context.exportConduitCableCsv({
    name: "Client",
    columns: [{ field: "cable_number", heading: "=Cable" }, { field: "conduit_number" }, { field: "length" }],
  });
  assert.equal(downloads[1][0], "Conduit Cable Schedule - Client.csv");
  assert.match(downloads[1][1], /^﻿"'=Cable","CONDUIT NUMBER","CONDUIT \/ CABLE LENGTH"/);
  assert.match(downloads[1][1], /"","P1","10"\r\n"Cable-a","","30 FT"\r\n\r\n"","P2","20"\r\n"Cable-a","","\*"/);
  context.exportConduitCableCsv();
  assert.equal(downloads[2][1], defaultCsv);
});

test("cable lengths include FT in schedule CSV and printed rows without changing missing or repeated values", () => {
  const context = createContext();
  const cables = [
    { id: "c1", number: "C1", length: 0 },
    { id: "c2", number: "C2", length: 125.567 },
    { id: "c3", number: "C3", length: null },
  ];
  context.state = {
    cables,
    conduits: [
      { number: "P1", length: 10, cableIds: ["c1", "c2", "c3"] },
      { number: "P2", length: 20, cableIds: ["c2"] },
    ],
  };
  assert.deepEqual(plain(context.cableExportRows()).slice(1).map((row) => row[1]), ["0 FT", "125.567 FT", null]);
  const rows = plain(context.formattedConduitCableRows());
  assert.deepEqual(rows.slice(1).map((row) => row?.[2] ?? null), [10, "0 FT", "125.567 FT", "TBD", null, 20, "*"]);
  context.renderReportPrintHeader = () => "";
  context.escapeHtml = (value) => String(value);
  vm.runInContext(section("function renderConduitCablePrint(", "\n/**"), context);
  const html = context.renderConduitCablePrint();
  assert.match(html, /<td>0 FT<\/td>/);
  assert.match(html, /<td>125\.567 FT<\/td>/);
  assert.match(html, /<td>10 ft<\/td>/);
  assert.match(html, /<td>TBD<\/td>/);
  assert.match(html, /<td>\*<\/td>/);
  assert.equal(cables[1].length, 125.567);
});

test("conduit cable exports join manufacturer and spec without a hyphen separator", () => {
  const context = createContext();
  const types = {
    both: { manufacturer: "Maker-Co", specNumber: "Spec-1" },
    manufacturer: { manufacturer: "Maker-Co" },
    spec: { specNumber: "Spec-1" },
  };
  context.state = {
    cables: Object.keys(types).concat("missing").map((id) => ({ id, number: id, cableTypeId: id })),
    conduits: [{ number: "P1", cableIds: Object.keys(types).concat("missing") }],
  };
  context.cableType = (id) => types[id];
  context.renderReportPrintHeader = () => "";
  context.renderConduitFillPrint = () => "";
  context.renderVoltageDropPrint = () => "";
  context.renderBillOfMaterialsPrint = () => "";
  context.escapeHtml = (value) => String(value);
  vm.runInContext(section("function renderConduitCablePrint(", "\n/**"), context);
  vm.runInContext(section("function renderMasterReport(", "\n/**"), context);

  const values = plain(context.formattedConduitCableRows()).slice(2).map((row) => row[4]);
  assert.deepEqual(values, ["MAKER-CO SPEC-1", "MAKER-CO", "CABLE TYPE UNAVAILABLE", "SPEC-1"]);
  for (const html of [context.renderConduitCablePrint(), context.renderMasterReport()]) {
    assert.match(html, /<td>MAKER-CO SPEC-1<\/td>/);
    assert.doesNotMatch(html, /MAKER-CO - SPEC-1/);
  }
  const downloads = [];
  context.download = (...args) => downloads.push(args);
  context.exportConduitCableCsv({ name: "Manufacturer", columns: [{ field: "cable_manufacturer" }] });
  assert.match(downloads[0][1], /"MAKER-CO SPEC-1"/);
});

test("custom fields export project, conduit, cable and parallel-set calculations on the correct rows", () => {
  const context = createContext();
  const type = {
    manufacturer: "Maker", specNumber: "Spec", specType: "3/C", specCount: 3,
    specConstruction: "conductor", specSize: "12 AWG", cableMaterial: "Copper", diameter: 0.4, netWeight: 200,
  };
  const c1 = { id: "c1", number: "Cable-a", parallelGroupId: "g1", parallelSetIndex: 1, cableTypeId: "t1", voltage: "480", loadAmps: 100, phase: "Three", cableRating: "90" };
  const c2 = { ...c1, id: "c2", number: "Cable-b", parallelSetIndex: 2 };
  const c3 = { id: "c3", number: "Cable-c", cableTypeId: "missing", loadAmps: 0 };
  context.state = {
    settings: { projectName: "Project", clientName: "Client", clientProjectNumber: "CP-1", internalProjectNumber: "IP-2", revisionNumber: "1", editorName: "Designer" },
    cables: [c1, c2, c3],
    conduits: [
      { number: "P1", size: '1"', length: 10, racewayType: "rmc", racewayArea: 0.8, fillCondition: "nipple", nippleLengthInches: 18, cableIds: ["c1", "c2", "c3"] },
      { number: "P2", size: '1"', cableIds: ["c1"] },
    ],
  };
  let electricalCalls = 0;
  Object.assign(context, {
    cableType: (id) => id === "t1" ? type : null,
    cableSpecSizeFromType: (value) => value?.specSize || "",
    racewayTypeLabel: (value) => value === "rmc" ? "RMC" : "",
    parallelGroupMembers: (cable) => cable.parallelGroupId ? [c1, c2] : [cable],
    conduitFillAnalysis: (conduit) => conduit.number === "P1"
      ? { fillPercent: 33.333333, allowedPercent: 60, label: "Pass", reason: "Within limit" }
      : { label: "NEEDS DATA", reason: "Missing inputs" },
    voltageDropRowData: (group) => {
      electricalCalls++;
      return group[0].id === "c1"
        ? { cableAmpacityValue: 100, ampacityOverhead: 0, voltageDrop: { percent: 2.123456 }, calculationNotes: "Estimate: single-conductor Table 9 impedance is used." }
        : { cableAmpacityValue: null, ampacityOverhead: null, voltageDrop: { percent: null }, calculationNotes: "NEEDS DATA: Select a cable type." };
    },
  });
  let rows;
  context.exportCsv = (_name, value) => { rows = plain(value); };
  const fields = vm.runInContext("CONDUIT_CABLE_EXTRA_COLUMNS.map(column => column.field)", context);
  const style = { name: "All fields", columns: [...fields.map((field) => ({ field })), { field: "cable_number" }] };
  context.validateConduitCableStyles([style]);
  context.exportConduitCableCsv(style);
  const values = (row) => Object.fromEntries([...fields, "cable_number"].map((field, index) => [field, row[index] ?? ""]));
  const conduit = values(rows[1]);
  const cable = values(rows[2]);
  const parallelCable = values(rows[3]);
  const missing = values(rows[4]);
  const secondConduit = values(rows[6]);
  assert.equal(rows[5], null);
  assert.equal(conduit.conduit_raceway_type, "RMC");
  assert.equal(conduit.conduit_internal_area, 0.8);
  assert.equal(conduit.conduit_fill_condition, "NIPPLE");
  assert.equal(conduit.conduit_nipple_length, 18);
  assert.equal(conduit.conduit_fill_percent, 33.3333);
  assert.equal(conduit.conduit_fill_limit_percent, 60);
  assert.equal(conduit.conduit_fill_status, "PASS");
  assert.equal(conduit.cable_voltage, "");
  assert.equal(conduit.project_name, "PROJECT");
  assert.equal(cable.project_name, "PROJECT");
  assert.equal(cable.client_project_number, "CP-1");
  assert.equal(cable.conduit_fill_percent, "");
  assert.equal(cable.cable_number, "Cable-a");
  assert.equal(cable.cable_spec_size, "12 AWG");
  assert.equal(cable.cable_spec_count, 3);
  assert.equal(cable.cable_spec_construction, "CONDUCTOR");
  assert.equal(cable.cable_material, "COPPER");
  assert.equal(cable.cable_diameter, 0.4);
  assert.equal(cable.cable_net_weight, 200);
  assert.equal(cable.cable_manufacturer_name, "MAKER");
  assert.equal(cable.cable_spec_number, "SPEC");
  assert.equal(cable.cable_voltage, "480");
  assert.equal(cable.cable_load_amps, 100);
  assert.equal(cable.cable_phase, "THREE");
  assert.equal(cable.cable_rating, "90");
  assert.equal(cable.cable_parallel_sets, 2);
  assert.equal(cable.cable_parallel_set_index, 1);
  assert.equal(parallelCable.cable_parallel_set_index, 2);
  assert.equal(cable.cable_ampacity, 100);
  assert.equal(cable.cable_ampacity_overhead, 0);
  assert.equal(parallelCable.cable_ampacity, 100);
  assert.equal(cable.cable_voltage_drop_percent, 2.1235);
  assert.match(cable.cable_voltage_drop_note, /ESTIMATE/);
  assert.equal(missing.cable_load_amps, 0);
  assert.equal(missing.cable_ampacity, "");
  assert.equal(missing.cable_voltage_drop_percent, "");
  assert.match(missing.cable_voltage_drop_note, /NEEDS DATA/);
  assert.equal(secondConduit.conduit_fill_percent, "");
  assert.equal(secondConduit.conduit_fill_status, "NEEDS DATA");
  assert.equal(electricalCalls, 2);
});

test("project backups retain styles, default old projects, and reject invalid styles", () => {
  const context = createContext();
  const style = { name: "Client", columns: [{ field: "purpose", heading: "Description" }] };
  const backup = { settings: { conduitCableStyles: [style] }, cables: [], conduits: [] };
  const restored = context.validateBackupData(JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(plain(restored.settings.conduitCableStyles), [style]);
  assert.deepEqual(plain(context.validateBackupData({ settings: {}, cables: [], conduits: [] }).settings.conduitCableStyles), []);
  assert.throws(() => context.validateBackupData({ ...backup, settings: { conduitCableStyles: null } }), /styles/);
  assert.throws(() => context.validateBackupData({ ...backup, settings: { conduitCableStyles: [{ ...style, columns: [{ field: "bad" }] }] } }), /field/);
});

test("style import handles duplicates and rolls back if project storage fails", async () => {
  const context = createContext();
  const toasts = [];
  let canPersist = true;
  Object.assign(context, {
    state: { settings: { conduitCableStyles: [] } },
    persist: () => canPersist,
    renderPage() {},
    showToast: (...args) => toasts.push(args),
  });
  const style = { name: "Client", columns: [{ field: "purpose" }] };
  const file = { text: async () => `\uFEFF${JSON.stringify(style)}` };
  await context.importConduitCableStyle(file);
  assert.deepEqual(plain(context.state.settings.conduitCableStyles), [style]);
  await context.importConduitCableStyle(file);
  assert.match(toasts.at(-1)[0], /Duplicate/);
  assert.equal(context.state.settings.conduitCableStyles.length, 1);
  canPersist = false;
  await context.importConduitCableStyle({ text: async () => JSON.stringify({ ...style, name: "Other" }) });
  assert.deepEqual(plain(context.state.settings.conduitCableStyles), [style]);
  await context.importConduitCableStyle({ text: async () => "{" });
  assert.match(toasts.at(-1)[0], /not valid JSON/);
});
