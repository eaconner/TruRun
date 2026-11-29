const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.join(__dirname, "../..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");

function referenceContext() {
  const context = {
    modalRoot: { innerHTML: "", querySelector: () => ({ focus() {} }) },
    escapeHtml: (value) => String(value),
    racewayTypeLabel: (type) => vm.runInContext("RACEWAY_TYPES", context).find((item) => item.value === type)?.label || "",
  };
  vm.createContext(context);
  for (const file of ["ampacity-data.js", "raceway-data.js", "voltage-drop-data.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, "data", file), "utf8"), context);
  }
  const sizes = source.match(/^const CONDUIT_SIZES = .*;$/m);
  assert.ok(sizes);
  vm.runInContext(sizes[0], context);
  const start = source.indexOf("function openNecReferenceTable(kind)");
  const end = source.indexOf("\n/**", start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext(source.slice(start, end), context);
  return context;
}

function displayedRows(html) {
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/);
  assert.ok(body);
  return [...body[1].matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) =>
    [...row.matchAll(/<(?:th scope="row"|td)>(.*?)<\/(?:th|td)>/g)].map(([, value]) => value));
}

const displayValues = (values) => values.map((value) => value == null ? "—" : String(value));

test("NEC reference dialogs display every supplied lookup value", () => {
  const context = referenceContext();
  const ampacity = vm.runInContext("CABLE_AMPACITY_TABLE", context);
  context.openNecReferenceTable("ampacity");
  assert.deepEqual(displayedRows(context.modalRoot.innerHTML), Object.entries(ampacity).map(([size, value]) =>
    displayValues([size, ...value.Copper, ...value.Aluminum])));

  const areas = vm.runInContext("RACEWAY_INTERNAL_AREAS", context);
  context.openNecReferenceTable("raceway");
  const racewayRows = displayedRows(context.modalRoot.innerHTML);
  const allSizes = new Set(Object.values(areas).flatMap((values) => Object.keys(values)));
  assert.equal(racewayRows.length, allSizes.size);
  for (const [size, ...values] of racewayRows) {
    assert.ok(allSizes.delete(size));
    assert.deepEqual(values, displayValues(Object.values(areas).map((area) => area[size])));
  }
  assert.equal(allSizes.size, 0);

  const impedance = vm.runInContext("CABLE_AC_IMPEDANCE_TABLE", context);
  context.openNecReferenceTable("impedance");
  assert.deepEqual(displayedRows(context.modalRoot.innerHTML), Object.entries(impedance).map(([size, value]) =>
    displayValues([size, value.reactance.nm, value.reactance.steel, value.resistance.Copper.nm,
      value.resistance.Copper.steel, value.resistance.Aluminum.nm, value.resistance.Aluminum.steel])));
  assert.match(context.modalRoot.innerHTML, /data-action="close-modal"/);
  assert.doesNotMatch(context.modalRoot.innerHTML, /<input|<form/);
});

function fillContext() {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, "data/raceway-data.js"), "utf8"), context);
  vm.runInContext(source.slice(source.indexOf("const NEC_EDITIONS"), source.indexOf("const CABLE_MATERIALS")), context);
  const conditions = source.match(/^const CONDUIT_FILL_CONDITIONS = .*;$/m);
  assert.ok(conditions);
  vm.runInContext(conditions[0], context);
  vm.runInContext(source.slice(source.indexOf("function cableType("), source.indexOf("// --- Dashboard ---")), context);
  return context;
}

test("conduit fill applies the one, two, three-cable and nipple limits at their boundaries", () => {
  const context = fillContext();
  context.state = {
    settings: { necEdition: "2023", cableTypes: [{ id: "type", fillClassification: "multiconductor", diameter: 0.5 }] },
    cables: [1, 2, 3].map((id) => ({ id, number: `C${id}`, cableTypeId: "type" })),
  };
  const conduit = { size: '1"', racewayType: "emt", cableIds: [], fillCondition: "standard" };
  const cableArea = Math.PI * 0.25 ** 2;
  for (const [count, condition, limit] of [[1, "standard", 53], [2, "standard", 31], [3, "standard", 40], [3, "nipple", 60]]) {
    const example = {
      ...conduit, cableIds: context.state.cables.slice(0, count).map((cable) => cable.id),
      fillCondition: condition, nippleLengthInches: 24,
      racewayArea: count * cableArea / (limit / 100),
    };
    const atLimit = context.conduitFillAnalysis(example);
    assert.equal(atLimit.allowedPercent, limit);
    assert.ok(Math.abs(atLimit.fillPercent - limit) < 1e-10);
    assert.equal(atLimit.status, "pass");
    assert.equal(context.conduitFillAnalysis({ ...example, racewayArea: example.racewayArea * 0.999 }).status, "fail");
  }
});

test("conduit fill reports missing or inconsistent inputs instead of passing", () => {
  const context = fillContext();
  context.state = {
    settings: { necEdition: "2023", cableTypes: [{ id: "type", fillClassification: "individual", diameter: 0.25 }] },
    cables: [{ id: "c1", number: "C1", cableTypeId: "type" }],
  };
  const conduit = { size: '1"', racewayType: "emt", racewayArea: 0.864, cableIds: ["c1"] };
  assert.equal(context.conduitFillAnalysis({ ...conduit, cableIds: [] }).status, "not-applicable");
  for (const [changes, reason] of [
    [{ size: "" }, /trade size/],
    [{ racewayType: "missing" }, /raceway type/],
    [{ racewayArea: 0 }, /internal area/],
    [{ cableIds: ["c1", "c1"] }, /duplicate/],
    [{ cableIds: ["missing"] }, /unavailable/],
    [{ fillCondition: "nipple", nippleLengthInches: 24.01 }, /nipple length/],
  ]) {
    const result = context.conduitFillAnalysis({ ...conduit, ...changes });
    assert.equal(result.status, "needs-data");
    assert.match(result.reason, reason);
  }
  context.state.settings.cableTypes[0].diameter = 0;
  assert.match(context.conduitFillAnalysis(conduit).reason, /diameter/);
});
