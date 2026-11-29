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
