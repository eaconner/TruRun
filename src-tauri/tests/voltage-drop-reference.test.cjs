const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");

function sourceBetween(startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start, `Could not find ${startMarker}`);
  return source.slice(start, end);
}

function voltageDropContext(example) {
  const context = {
    state: {
      settings: {
        powerFactor: example.powerFactor,
        cableTypes: [{
          id: "type",
          specConstruction: "conductor",
          specCount: 1,
          specSize: example.size,
          cableMaterial: example.material,
        }],
      },
      conduits: [{ racewayType: example.raceway, cableIds: ["cable"] }],
    },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(root, "data/voltage-drop-data.js"), "utf8"), context);
  vm.runInContext([
    sourceBetween("const CABLE_MATERIALS =", "const MAX_PARALLEL_SETS ="),
    sourceBetween("function hasScheduledLength(", "\n/**"),
    sourceBetween("function cableType(", "\n/**"),
    sourceBetween("function calculateCableVoltageDrop(", "\n// --- Conduit Schedule ---"),
  ].join("\n"), context);
  return context;
}

// Published values are rounded; allow 0.01 V and 0.01 percentage points unless noted.
const examples = [
  {
    name: "Field PM: single-phase copper in PVC",
    source: "https://www.field-pm.com/charts/nec-conductor-resistance-reactance",
    size: "12 AWG", material: "Copper", raceway: "pvc-s40",
    voltage: 120, loadAmps: 16, length: 100, phase: "Single", powerFactor: 0.85,
    dropVolts: 5.53, dropPercent: 5.53 / 120 * 100,
  },
  {
    name: "Allumiax: single-phase aluminum in PVC",
    source: "https://www.allumiax.com/voltage-drop-calculator",
    size: "3/0 AWG", material: "Aluminum", raceway: "pvc-s40",
    voltage: 120, loadAmps: 225, length: 100, phase: "Single", powerFactor: 0.85,
    dropVolts: 5.967, dropPercent: 4.973,
  },
  {
    name: "Allumiax: three-phase copper in steel",
    source: "https://www.allumiax.com/voltage-drop-calculator",
    size: "3/0 AWG", material: "Copper", raceway: "emt",
    voltage: 480, loadAmps: 225, length: 600, phase: "Three", powerFactor: 1,
    dropVolts: 18.47, dropPercent: 3.85,
  },
  {
    name: "EngiCalcsHub: three-phase motor feeder",
    source: "https://engicalchub.com/guides/voltage-drop-power-factor-guide/",
    size: "1/0 AWG", material: "Copper", raceway: "emt",
    voltage: 460, loadAmps: 96, length: 300, phase: "Three", powerFactor: 0.87,
    // The source uses 0.0547 ohm/kft reactance and rounds intermediate results;
    // the app's Table 9 value is 0.055 ohm/kft.
    dropVolts: 6.54, dropPercent: 1.42, voltageTolerance: 0.03,
  },
  {
    name: "Table 9: 1/0 aluminum resistance in steel",
    source: "NEC Table 9 (75°C basis)",
    size: "1/0 AWG", material: "Aluminum", raceway: "emt",
    voltage: 120, loadAmps: 100, length: 100, phase: "Single", powerFactor: 1,
    // At unity power factor, 0.20 ohm/kft gives 2 × 100 A × 100 ft × 0.20 / 1,000 = 4 V.
    dropVolts: 4, dropPercent: 4 / 120 * 100,
  },
];

for (const example of examples) {
  test(`voltage drop agrees with ${example.name}`, () => {
    const context = voltageDropContext(example);
    const result = context.calculateCableVoltageDrop([{
      id: "cable",
      cableTypeId: "type",
      length: example.length,
      voltage: example.voltage,
      loadAmps: example.loadAmps,
      phase: example.phase,
      cableRating: "75",
    }]);

    assert.ok(Number.isFinite(result.percent), `${example.source}: ${result.reason}`);
    assert.equal(result.approximate, false);
    assert.ok(Math.abs(result.percent - example.dropPercent) <= 0.01,
      `${example.source}: expected ${example.dropPercent}%, got ${result.percent}%`);
    const dropVolts = result.percent * example.voltage / 100;
    assert.ok(Math.abs(dropVolts - example.dropVolts) <= (example.voltageTolerance ?? 0.01),
      `${example.source}: expected ${example.dropVolts} V, got ${dropVolts} V`);
  });
}

test("parallel sets use the worst assigned raceway and require each cable to be routed", () => {
  const context = voltageDropContext({
    size: "3/0 AWG", material: "Copper", raceway: "emt", powerFactor: 0.85,
  });
  const cable = { id: "cable", cableTypeId: "type", length: 100, voltage: 480, loadAmps: 200, phase: "Three", cableRating: "75" };
  const second = { ...cable, id: "second" };
  const steelDrop = context.calculateCableVoltageDrop([cable]).percent;
  context.state.conduits = [
    { racewayType: "pvc-s40", cableIds: ["cable"] },
    { racewayType: "emt", cableIds: ["second"] },
  ];
  const parallel = context.calculateCableVoltageDrop([cable, second]);
  assert.ok(Math.abs(parallel.percent - steelDrop / 2) < 1e-12);
  context.state.conduits.pop();
  const missingRoute = context.calculateCableVoltageDrop([cable, second]);
  assert.equal(missingRoute.percent, null);
  assert.match(missingRoute.reason, /Assign each cable/);
  context.state.conduits.push({ racewayType: "other", cableIds: ["second"] });
  assert.match(context.calculateCableVoltageDrop([cable, second]).reason, /EMT, RMC, or PVC/);
});

test("voltage drop accounts for temperature, zero load, and missing inputs", () => {
  const context = voltageDropContext({
    size: "1/0 AWG", material: "Aluminum", raceway: "emt", powerFactor: 1,
  });
  const cable = { id: "cable", cableTypeId: "type", length: 100, voltage: 120, loadAmps: 100, phase: "Single", cableRating: "75" };
  for (const rating of [60, 75, 90]) {
    const result = context.calculateCableVoltageDrop([{ ...cable, cableRating: String(rating) }]);
    const expected = (4 / 120 * 100) * (228.1 + rating) / (228.1 + 75);
    assert.ok(Math.abs(result.percent - expected) < 1e-10);
  }
  assert.equal(context.calculateCableVoltageDrop([{ ...cable, loadAmps: 0 }]).percent, 0);
  for (const [changes, reason] of [
    [{ length: null }, /length/],
    [{ voltage: 0 }, /voltage/],
    [{ loadAmps: null }, /load/],
    [{ phase: "" }, /phase/],
    [{ cableRating: "" }, /temperature/],
  ]) {
    const result = context.calculateCableVoltageDrop([{ ...cable, ...changes }]);
    assert.equal(result.percent, null);
    assert.match(result.reason, reason);
  }
  context.state.settings.cableTypes[0].specConstruction = "pair";
  context.state.settings.cableTypes[0].specCount = 2;
  assert.equal(context.calculateCableVoltageDrop([cable]).approximate, true);
});

test("voltage drop table displays and sorts scheduled cable lengths", () => {
  const groups = [
    [{ id: "long", number: "P1", length: 120 }],
    [{ id: "missing", number: "P2", length: null }],
    [{ id: "parallel-1", number: "P3", length: 45.5 }, { id: "parallel-2", number: "P4", length: 45.5 }],
    [{ id: "zero", number: "P5", length: 0 }],
  ];
  const context = {
    state: { settings: { maxVoltageDropPercent: 3 } },
    numberCollator: new Intl.Collator(undefined, { numeric: true }),
    tableSortState: { voltageDrop: { column: "length", direction: "asc" } },
    cableDisplayGroups: () => groups,
    paginateRows: (rows) => rows,
    renderPaginationControls: () => "",
    escapeHtml: (value) => String(value),
    locationName: (id) => ({ source: "CP-1", load: "JB-1" })[id] || "Location removed",
    voltageDropStatusClass: () => "fill-pass",
    voltageDropRowData: (cables) => ({
      cable: cables[0], cableNumbers: cables.map((cable) => cable.number).join(", "),
      type: { specType: "1/C" }, material: "Copper", voltage: "120", numericLoadAmps: 1,
      loadAmps: "1 A", cableAmpacity: "20 A", overheadClass: "fill-pass", ampacityOverhead: 19,
      parallelSets: cables.length, rating: "75°C", phase: "Single",
      voltageDrop: { percent: 1 }, voltageDropClass: "fill-pass", voltageDropTitle: "",
    }),
  };
  vm.createContext(context);
  vm.runInContext([
    sourceBetween("function shiftVoltage(", "\nfunction normalizeCableVoltages"),
    sourceBetween("function formatNumber(", "\n/**\n * Sums all scheduled"),
    sourceBetween("function sortVoltageDropRows(", "\n// --- Notifications"),
    sourceBetween("function renderVoltageDrop()", "\n/**"),
    sourceBetween("function renderVoltageDropRow(", "\nfunction voltageDropRowData"),
  ].join("\n"), context);

  const html = context.renderVoltageDrop();
  assert.match(html, /data-sort-column="specType"[^>]*>Spec Type<\/th><th[^>]*data-sort-column="length"[^>]*>Cable<br>Length ▲<\/th><th>From \/ To<\/th><th[^>]*data-sort-column="material"/);
  assert.match(html, /<td class="primary-cell">P3, P4<\/td>\s*<td>1\/C<\/td>\s*<td>45\.5 FT<\/td>/);
  assert.match(html, /<td class="primary-cell">P2<\/td>\s*<td>1\/C<\/td>\s*<td><span class="tag tbd">TBD<\/span><\/td>/);
  assert.match(html, /<td class="primary-cell">P5<\/td>\s*<td>1\/C<\/td>\s*<td>0 FT<\/td>/);
  assert.deepEqual(Array.from(context.sortVoltageDropRows(groups, "length", "desc"), (group) => group[0].id),
    ["long", "parallel-1", "missing", "zero"]);
});

test("voltage drop rows show only the cable's from and to locations", () => {
  const cable = { id: "c1", fromLocationId: "source", toLocationId: "load" };
  const context = {
    locationName: (id) => ({ source: "CP-1", load: "JB-1 <A>" })[id] || "Location removed",
    renderScheduledLength: () => "TBD",
    voltageDropRowData: () => ({
      cable, cableNumbers: "C1", material: "Copper", voltage: "—", numericLoadAmps: null,
      cableAmpacity: "—", overheadClass: "neutral", ampacityOverhead: null,
      parallelSets: 1, rating: "—", phase: "—", voltageDrop: { percent: null },
    }),
  };
  vm.createContext(context);
  vm.runInContext(sourceBetween("function shiftVoltage(", "\nfunction normalizeCableVoltages"), context);
  vm.runInContext(sourceBetween("function escapeHtml(", "\n/**"), context);
  vm.runInContext(sourceBetween("function renderVoltageDropRow(", "\nfunction voltageDropRowData"), context);
  assert.match(context.renderVoltageDropRow([cable]), /<td>CP-1 → JB-1 &lt;A&gt;<\/td>/);
  cable.toLocationId = "missing";
  assert.match(context.renderVoltageDropRow([cable]), /<td>CP-1 → Location removed<\/td>/);
});

test("voltage formatting, numeric sorting, and report outputs use consistent units", () => {
  const context = {
    numberCollator: new Intl.Collator(undefined, { numeric: true }),
    voltageDropRowData: (group) => group[0],
    locationName: () => "Location",
    voltageDropReportData: () => [{
      cable: { length: 10, cableRating: "75" }, cableNumbers: "C1",
      type: { specType: "1/C" }, material: "Copper", voltage: 13800, numericLoadAmps: 1,
      loadAmps: "1 A", cableAmpacity: "20 A", cableAmpacityValue: 20,
      overheadClass: "neutral", ampacityOverhead: 19, parallelSets: 1,
      rating: "75°C", phase: "Single", voltageDrop: { percent: 1 }, voltageDropClass: "fill-pass",
    }],
    state: { settings: { powerFactor: 0.9, maxVoltageDropPercent: 3 } },
    escapeHtml: String,
    renderReportPrintHeader: () => "",
    detail: () => "",
  };
  vm.createContext(context);
  vm.runInContext([
    sourceBetween("function shiftVoltage(", "\nfunction normalizeCableVoltages"),
    sourceBetween("function formatNumber(", "\n/**\n * Sums all scheduled"),
    sourceBetween("function sortVoltageDropRows(", "\n// --- Notifications"),
    sourceBetween("function renderVoltageDropRow(", "\nfunction voltageDropRowData"),
    sourceBetween("function voltageDropExportRows(", "\nfunction calculateCableVoltageDrop"),
    sourceBetween("function renderVoltageDropPrint(", "\n/**"),
  ].join("\n"), context);
  for (const [value, expected] of [[13800, "13.8kV"], [480, "480V"], [120, "120V"], [null, "—"]]) {
    assert.equal(context.formatVoltage(value), expected);
  }
  assert.equal(context.parseVoltage("13.8kV"), 13800);
  assert.equal(context.parseVoltage("13.803kV"), 13803);
  assert.equal(context.formatVoltage(13800.1), "13.8001kV");
  assert.ok(Number.isNaN(context.parseVoltage("480 bananas")));
  const groups = [13800, 480, 120].map((voltage) => [{ voltage }]);
  assert.deepEqual(Array.from(context.sortVoltageDropRows(groups, "voltage"), (group) => group[0].voltage), [120, 480, 13800]);
  assert.match(context.renderVoltageDropRow(context.voltageDropReportData()), /<td>13\.8kV<\/td>/);
  assert.equal(context.voltageDropExportRows()[1][4], 13800);
  assert.match(context.renderVoltageDropPrint(), /<td>13\.8kV<\/td>/);
});

test("voltage drop CSV, print, and master reports include cable length after spec type", () => {
  const rows = [125.5, 0, null].map((length, index) => ({
    cable: { length, cableRating: "75" }, cableNumbers: `P${index + 1}`,
    type: { specType: "1/C" }, material: "Copper", voltage: "120", numericLoadAmps: 1,
    loadAmps: "1 A", cableAmpacity: "20 A", cableAmpacityValue: 20,
    overheadClass: "fill-pass", ampacityOverhead: 19, parallelSets: index === 0 ? 2 : 1,
    rating: "75°C", phase: "Single", voltageDrop: { percent: 1 }, voltageDropClass: "fill-pass",
  }));
  const context = {
    state: { settings: { powerFactor: 0.85, maxVoltageDropPercent: 3 } },
    voltageDropReportData: () => rows,
    renderReportPrintHeader: () => "",
    renderConduitCablePrint: () => "",
    renderConduitFillPrint: () => "",
    renderBillOfMaterialsPrint: () => "",
    detail: () => "",
    escapeHtml: (value) => String(value),
  };
  vm.createContext(context);
  vm.runInContext([
    sourceBetween("function shiftVoltage(", "\nfunction normalizeCableVoltages"),
    sourceBetween("function formatNumber(", "\n/**\n * Sums all scheduled"),
    sourceBetween("function voltageDropExportRows(", "\nfunction calculateCableVoltageDrop"),
    sourceBetween("function renderVoltageDropPrint(", "\n/**"),
    sourceBetween("function renderMasterReport(", "\n/**"),
  ].join("\n"), context);

  const exported = context.voltageDropExportRows();
  assert.deepEqual(Array.from(exported[0]).slice(0, 4), ["Cable Numbers", "Spec Type", "Cable Length (FT)", "Cable Material"]);
  assert.deepEqual(Array.from(exported.slice(1), (row) => row[2]), ["125.5 FT", "0 FT", ""]);
  for (const html of [context.renderVoltageDropPrint(), context.renderMasterReport()]) {
    assert.match(html, /<th>SPEC<br>TYPE<\/th><th>CABLE LENGTH<br>\(FT\)<\/th><th>CABLE<br>MATERIAL<\/th>/);
    assert.match(html, /<td>P1<\/td>\s*<td>1\/C<\/td>\s*<td>125\.5 FT<\/td>\s*<td>Copper<\/td>/);
    assert.match(html, /<td>P2<\/td>\s*<td>1\/C<\/td>\s*<td>0 FT<\/td>/);
    assert.match(html, /<td>P3<\/td>\s*<td>1\/C<\/td>\s*<td><span class="tag tbd">TBD<\/span><\/td>/);
  }
  context.voltageDropReportData = () => [];
  assert.match(context.renderVoltageDropPrint(), /colspan="12"/);
});
