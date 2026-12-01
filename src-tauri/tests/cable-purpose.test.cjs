const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../../app.js"), "utf8");
const start = source.indexOf("function suggestedCablePurpose(");
const end = source.indexOf("/**\n * Opens the cable form", start);
assert.ok(start >= 0 && end > start);
const context = {
  CABLE_SPEC_CONSTRUCTIONS: ["conductor", "pair"],
  cableType: (id) => ({
    conductor: { specCount: 3, specConstruction: "conductor", specGroundShield: true },
    pair: { specCount: 2, specConstruction: "pair" },
  })[id],
};
vm.createContext(context);
vm.runInContext(source.slice(source.indexOf("function shiftVoltage("), source.indexOf("function formatVoltage(")), context);
vm.runInContext(source.slice(start, end), context);

test("suggests available electrical details and cable conductors, excluding ground", () => {
  assert.equal(context.suggestedCablePurpose("480", "Three", context.cableType("conductor")), "480V, 3PH, 3W");
  assert.equal(context.suggestedCablePurpose("120", "Single", context.cableType("pair")), "");
  assert.equal(context.suggestedCablePurpose("120", "Single", { specConstruction: "pair" }), "");
  assert.equal(context.suggestedCablePurpose("", "", undefined), "");
  assert.equal(context.suggestedCablePurpose("24", "", { specType: "3/C #12 AWG W/GND" }), "24V, 3W");
  assert.equal(context.suggestedCablePurpose("24", "Single", { specType: "2PR #18 AWG SH" }), "");
  assert.equal(context.suggestedCablePurpose("480", "Three", { specType: "unrecognized" }), "480V, 3PH");
  assert.equal(context.suggestedCablePurpose("13.8kV", "Three", { specType: "unrecognized" }), "13800V, 3PH");
});

test("updates automatic purposes but never overwrites a manual edit, even when cleared", () => {
  const fields = {
    purpose: { value: "", dataset: { customized: "false" } },
    voltage: { value: "480" },
    phase: { value: "Three" },
    cableTypeId: { value: "conductor" },
  };
  const form = { elements: { namedItem: (name) => fields[name] } };
  context.updateCablePurpose(form);
  assert.equal(fields.purpose.value, "480V, 3PH, 3W");
  fields.phase.value = "Single";
  context.updateCablePurpose(form);
  assert.equal(fields.purpose.value, "480V, 1PH, 3W");
  fields.cableTypeId.value = "pair";
  context.updateCablePurpose(form);
  assert.equal(fields.purpose.value, "");
  fields.purpose.value = "Instrumentation";
  fields.purpose.dataset.customized = "true";
  fields.cableTypeId.value = "conductor";
  context.updateCablePurpose(form);
  assert.equal(fields.purpose.value, "Instrumentation");
  fields.purpose.value = "";
  fields.purpose.dataset.customized = "true";
  fields.voltage.value = "120";
  context.updateCablePurpose(form);
  assert.equal(fields.purpose.value, "");
});

test("cable forms save numeric volts and reject invalid voltages", () => {
  const saved = [];
  const errors = [];
  const formContext = {
    state: { cables: [] },
    FormData: class {
      constructor(form) { this.values = form.values; }
      entries() { return Object.entries(this.values)[Symbol.iterator](); }
      getAll() { return []; }
    },
    MAX_PARALLEL_SETS: 99,
    CABLE_RATINGS: [],
    CABLE_PHASES: [],
    makeId: () => `c${saved.length + 1}`,
    saveAndClose: () => saved.push(formContext.state.cables.at(-1)),
    showToast: (message) => errors.push(message),
  };
  vm.createContext(formContext);
  vm.runInContext(source.slice(source.indexOf("function shiftVoltage("), source.indexOf("function formatVoltage(")), formContext);
  vm.runInContext(source.slice(source.indexOf("function handleSubmit("), source.indexOf("\n/**\n * Checks if", source.indexOf("function handleSubmit("))), formContext);
  const submit = (voltage, number) => formContext.handleSubmit({
    preventDefault() {},
    target: {
      matches: () => true,
      dataset: { form: "new-cable" },
      values: { number, parallelSets: "1", voltage, loadAmps: "", length: "", purpose: "", cableRating: "", phase: "" },
    },
  });
  submit("13.8kV", "C1");
  submit("480", "C2");
  submit("", "C3");
  submit("oops", "C4");
  assert.deepEqual(saved.map((cable) => cable.voltage), [13800, 480, null]);
  assert.match(errors[0], /positive voltage/);
  assert.equal(formContext.state.cables.length, 3);
});

test("the voltage input formats valid values on leaving the field", () => {
  let onFocusOut;
  const formContext = { document: { addEventListener: (name, handler) => { onFocusOut = handler; } } };
  vm.createContext(formContext);
  vm.runInContext(source.slice(source.indexOf("function shiftVoltage("), source.indexOf("function normalizeCableVoltages(")), formContext);
  const start = source.lastIndexOf('document.addEventListener("focusout"');
  vm.runInContext(source.slice(start, source.indexOf('document.querySelector("#export-trigger")', start)), formContext);
  const input = {
    name: "voltage",
    value: "13800",
    closest: () => ({ dataset: { form: "new-cable" } }),
  };
  onFocusOut({ target: input });
  assert.equal(input.value, "13.8kV");
  input.value = "invalid";
  onFocusOut({ target: input });
  assert.equal(input.value, "invalid");
});
