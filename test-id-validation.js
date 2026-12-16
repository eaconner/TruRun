// Verify the isId validator used in validateBackupData works correctly.
const isId = (value) => typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value);

const validIds = [
  "550e8400-e29b-41d4-a716-446655440000", // UUID (crypto.randomUUID output)
  "abc123",
  "test-id_123",
  "__trurun_cable_tray__",                // sentinel location id
];

const invalidIds = [
  '"/><img src=x onerror=alert(1)>',      // attribute-breakout XSS attempt
  'test"foo',                          // raw quote
  "a<b>c",                            // angle brackets
  "",                                 // empty string
  null,                              // null
  undefined,                       // undefined
  123,                           // non-string
];

let failures = 0;
for (const id of validIds) {
  if (!isId(id)) { console.error("FAIL: valid id rejected:", JSON.stringify(id)); failures += 1; }
}
for (const id of invalidIds) {
  if (isId(id)) { console.error("FAIL: invalid id accepted:", JSON.stringify(id)); failures += 1; }
}

console.log(failures === 0 ? "All ID validation tests passed" : `${failures} test(s) failed`);
process.exit(failures === 0 ? 0 : 1);