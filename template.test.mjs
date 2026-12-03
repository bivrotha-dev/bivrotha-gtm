// Structural validator for template.tpl (a real GTM import needs an account): sections, ___TERMS___-style
// section parsing, JSON validity, permissions vs required APIs, and the sandboxed JS run against mocks.
// Run: node --test sdk/gtm
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const src = readFileSync(new URL("./template.tpl", import.meta.url), "utf8");
const parts = src.split(/^___([A-Z_]+)___$/m);
const sec = Object.fromEntries(
  Array.from({ length: (parts.length - 1) / 2 }, (_, i) => [
    parts[2 * i + 1],
    parts[2 * i + 2].trim(),
  ]),
);
const names = Object.keys(sec);

test("sections are the expected ones, in GTM order, each non-empty and unique", () => {
  assert.deepEqual(names, [
    "INFO",
    "TEMPLATE_PARAMETERS",
    "SANDBOXED_JS_FOR_SERVER",
    "SERVER_PERMISSIONS",
  ]);
  assert.equal(parts[0].trim(), "");
  for (const n of names) assert.ok(sec[n].length > 0, n);
});

test("INFO is a valid server TAG", () => {
  const info = JSON.parse(sec.INFO);
  assert.equal(info.type, "TAG");
  assert.deepEqual(info.containerContexts, ["SERVER"]);
  assert.match(info.id, /^cvt_[a-z0-9_]+$/);
  assert.ok(Number.isInteger(info.version) && info.displayName && info.description);
});

const params = JSON.parse(sec.TEMPLATE_PARAMETERS);
test("parameters: unique names, known types, validators well-formed", () => {
  assert.deepEqual(params.map((p) => p.name).sort(), ["endpoint", "secret"]);
  for (const p of params) {
    assert.equal(p.type, "TEXT");
    assert.ok(p.displayName);
    for (const v of p.valueValidators ?? []) {
      assert.ok(["NON_EMPTY", "REGEX"].includes(v.type));
      if (v.type === "REGEX") new RegExp(v.args[0]);
    }
  }
  const re = new RegExp(params[0].valueValidators.find((v) => v.type === "REGEX").args[0]);
  assert.ok(re.test("https://e/v1/connectors/generic?source=x") && !re.test("http://e"));
});

test("every require() is a GTM API and has its permission", () => {
  const perms = JSON.parse(sec.SERVER_PERMISSIONS).map((p) => p.instance.key.publicId);
  const needs = { getAllEventData: "read_event_data", sendHttpRequest: "send_http" };
  const apis = ["getAllEventData", "sendHttpRequest", "JSON", "getTimestampMillis", "sha256Sync"];
  const used = [...sec.SANDBOXED_JS_FOR_SERVER.matchAll(/require\('(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(used.length > 0);
  for (const u of used) {
    assert.ok(apis.includes(u), `unknown API ${u}`);
    if (needs[u]) assert.ok(perms.includes(needs[u]), `missing permission for ${u}`);
  }
  assert.equal(new Set(perms).size, perms.length);
  for (const p of JSON.parse(sec.SERVER_PERMISSIONS)) assert.equal(p.instance.key.versionId, "1");
});

// Real exported-.tpl schema (GTM Template Editor): enums for categories, contexts, param types, and the
// permission param grammar (type 1 = string, 2 = list, 3 = boolean, 4 = integer, 5 = map).
const CATEGORIES = new Set([
  "ANALYTICS",
  "ATTRIBUTION",
  "ADVERTISING",
  "AFFILIATE_MARKETING",
  "CONVERSIONS",
  "REMARKETING",
  "PERSONALIZATION",
  "SURVEY",
  "TAG_MANAGEMENT",
  "UTILITY",
  "EMAIL",
  "LIVE_CHAT",
  "MARKETING",
  "A_B_TESTING",
  "DASHBOARD",
  "CRM",
  "SESSION_RECORDING",
  "TAG_MANAGEMENT",
  "TRACKING",
]);
const PARAM_TYPES = new Set([
  "TEXT",
  "CHECKBOX",
  "SELECT",
  "RADIO",
  "SIMPLE_TABLE",
  "PARAM_TABLE",
  "GROUP",
  "LABEL",
  "TEXT_AREA",
]);

test("INFO matches the exported-template schema", () => {
  const info = JSON.parse(sec.INFO);
  for (const c of info.categories) assert.ok(CATEGORIES.has(c), `bad category ${c}`);
  assert.ok(info.displayName.length <= 100 && info.description.length <= 1000);
  assert.deepEqual(
    Object.keys(info).filter(
      (k) =>
        ![
          "type",
          "id",
          "version",
          "displayName",
          "description",
          "categories",
          "containerContexts",
          "securityGroups",
          "brand",
        ].includes(k),
    ),
    [],
  );
});

test("parameter fields are real template-editor fields", () => {
  for (const p of params) {
    assert.ok(PARAM_TYPES.has(p.type), p.type);
    assert.match(p.name, /^[a-zA-Z][a-zA-Z0-9_]*$/);
    assert.equal(p.simpleValueType, true);
    assert.deepEqual(
      Object.keys(p).filter(
        (k) =>
          ![
            "type",
            "name",
            "displayName",
            "simpleValueType",
            "valueValidators",
            "help",
            "defaultValue",
            "alwaysInSummary",
            "canBeEmptyString",
            "valueHint",
            "enablingConditions",
            "lineCount",
            "notSetText",
          ].includes(k),
      ),
      [],
    );
    // every data.<x> the JS reads must be a declared parameter (or a GTM callback)
  }
  const used = new Set(
    [...sec.SANDBOXED_JS_FOR_SERVER.matchAll(/\bdata\.(\w+)/g)].map((m) => m[1]),
  );
  const declared = new Set([...params.map((p) => p.name), "gtmOnSuccess", "gtmOnFailure"]);
  for (const u of used) assert.ok(declared.has(u), `data.${u} undeclared`);
  for (const p of params) assert.ok(used.has(p.name), `param ${p.name} unused`);
});

test("permissions use the real param grammar", () => {
  const modes = {
    read_event_data: ["eventDataAccess", ["any", "specific"]],
    send_http: ["allowedUrls", ["any", "specific", "google"]],
  };
  for (const p of JSON.parse(sec.SERVER_PERMISSIONS)) {
    const [key, allowed] = modes[p.instance.key.publicId];
    const prm = p.instance.param.find((x) => x.key === key);
    assert.equal(prm.value.type, 1);
    assert.ok(allowed.includes(prm.value.string));
    assert.equal(p.isRequired, true);
    if (prm.value.string === "specific")
      assert.ok(p.instance.param.some((x) => x.value.type === 2));
  }
});

test("every code path reports gtmOnSuccess or gtmOnFailure", () => {
  const js = sec.SANDBOXED_JS_FOR_SERVER;
  assert.ok(/gtmOnFailure\(\);\s*return/.test(js));
  assert.ok(js.includes("gtmOnSuccess()") && js.includes("gtmOnFailure()"));
});

function run(ev, status = 200) {
  const calls = { ok: 0, fail: 0, req: null };
  const data = {
    endpoint: "https://e/v1/connectors/generic?source=s",
    secret: "sek",
    gtmOnSuccess: () => calls.ok++,
    gtmOnFailure: () => calls.fail++,
  };
  const mods = {
    getAllEventData: () => ev,
    sendHttpRequest: (url, opts, body) => {
      calls.req = { url, opts, body };
      // biome-ignore lint/suspicious/noThenProperty: mocks the GTM sandbox thenable
      return { then: (f) => f({ statusCode: status }) };
    },
    JSON,
    getTimestampMillis: () => 1700000000000,
    sha256Sync: () => "hash",
  };
  // Sandboxed JS is a function body (top-level return), so wrap it the way GTM does.
  vm.runInNewContext(`(function(data, require){${sec.SANDBOXED_JS_FOR_SERVER}\n})`)(
    data,
    (n) => mods[n],
  );
  return calls;
}

test("sandboxed JS posts the mapped body with the secret header and reports success", () => {
  const c = run({ event_name: "purchase", user_id: "u1", user_data: { email_address: "a@b.c" } });
  assert.equal(c.ok, 1);
  assert.equal(c.req.url, "https://e/v1/connectors/generic?source=s");
  assert.equal(c.req.opts.headers["X-Bivrotha-Secret"], "sek");
  const b = JSON.parse(c.req.body);
  assert.deepEqual(
    [b.evt, b.user.id, b.user.mail, b.id, b.ts],
    ["purchase", "u1", "a@b.c", "hash", 1700000000],
  );
});

test("sandboxed JS fails without a user and on non-2xx", () => {
  assert.equal(run({ event_name: "x" }).fail, 1);
  assert.equal(run({ event_name: "x", client_id: "c" }, 500).fail, 1);
});
