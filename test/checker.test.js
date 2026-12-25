import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseYaml } from "../src/yaml.js";
import { analyzeForgeUpgrade, GateInputError } from "../src/checker.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const fx = (n) => path.join(here, "..", "fixtures", n);
const yml = (n) => parseYaml(readFileSync(fx(n), "utf8"));
const json = (n) => JSON.parse(readFileSync(fx(n), "utf8"));
const ids = (r) => r.findings.map((f) => f.rule_id);
const NOW = "2026-12-24";

const base = (extra = "") => parseYaml(`app:
  id: ari:cloud:ecosystem::app/test
  runtime:
    name: nodejs22.x
modules:
  function:
    - key: main
      handler: index.run
permissions:
  scopes:
    - read:jira-work
${extra}`);

test("clean minor upgrade: exit 0 and zero findings", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("minor-clean-next.yml"), prevManifest: yml("minor-clean-prev.yml"), now: NOW });
  assert.equal(r.exit_code, 0);
  assert.equal(r.status, "clean");
  assert.deepEqual(r.findings, []);
  assert.equal(r.egress_diff.added[0].minor_exception, "fetch.client URL already present in fetch.backend");
});

test("storage:app major version trap: exit 2 and cites thread 100552 and the April 30 rule", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), now: NOW });
  assert.equal(r.exit_code, 2);
  assert.deepEqual(ids(r), ["STORAGE_APP_ADDED"]);
  assert.deepEqual(r.scope_diff.added, ["storage:app"]);
  const f = r.findings[0];
  assert.match(f.impact, /100552/);
  assert.match(f.impact, /April 30/);
  assert.ok(f.sources.some((s) => s.includes("/100552")));
  assert.equal(r.summary.major_version_admin_approval_risk, true);
});

test("scope escalation and egress additions: exact added/removed/elevated diffs", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("scope-and-egress-next.yml"), prevManifest: yml("scope-and-egress-prev.yml"), now: NOW });
  assert.equal(r.exit_code, 2);
  assert.deepEqual(r.scope_diff.added, ["write:jira-work"]);
  assert.deepEqual(r.scope_diff.removed, ["read:jira-work"]);
  assert.deepEqual(r.scope_diff.elevated, [{ from: "read:jira-work", to: "write:jira-work" }]);
  assert.deepEqual(r.scope_diff.unchanged, ["read:jira-user"]);
  assert.deepEqual(r.egress_diff.added, [
    { category: "fetch.backend", address: "*" },
    { category: "fetch.backend", address: "https://hooks.partner.example.net" },
  ]);
  assert.deepEqual(ids(r), ["CONTENT_CSP_ADDED", "EGRESS_ADDED", "EGRESS_ADDED", "EGRESS_WILDCARD_ADDED", "SCOPE_ELEVATED", "CONTENT_UNSAFE_CSP"]);
});

for (const hi of ["write", "manage", "delete"]) {
  test(`scope elevation read:jira-work -> ${hi}:jira-work is detected`, () => {
    const prev = base();
    const next = parseYaml(`permissions:\n  scopes:\n    - ${hi}:jira-work\n`);
    const r = analyzeForgeUpgrade({ manifest: next, prevManifest: prev, now: NOW });
    assert.deepEqual(r.scope_diff.elevated, [{ from: "read:jira-work", to: `${hi}:jira-work` }]);
    assert.equal(r.exit_code, 2);
  });
}

test("scope removal and swap are major version findings", () => {
  const prev = parseYaml("permissions:\n  scopes: [read:jira-work, read:jira-user]\n");
  const removed = analyzeForgeUpgrade({ manifest: parseYaml("permissions:\n  scopes: [read:jira-work]\n"), prevManifest: prev, now: NOW });
  assert.deepEqual(ids(removed), ["SCOPE_REMOVED"]);
  const swapped = analyzeForgeUpgrade({ manifest: parseYaml("permissions:\n  scopes: [read:jira-work, read:confluence-content.all]\n"), prevManifest: prev, now: NOW });
  assert.deepEqual(ids(swapped), ["SCOPE_SWAPPED"]);
  assert.equal(swapped.exit_code, 2);
});

test("scope map form with allowImpersonation is read correctly", () => {
  const prev = parseYaml("permissions:\n  scopes:\n    read:jira-work: {}\n");
  const next = parseYaml("permissions:\n  scopes:\n    read:jira-work:\n      allowImpersonation: true\n    write:confluence-content: {}\n");
  const r = analyzeForgeUpgrade({ manifest: next, prevManifest: prev, now: NOW });
  assert.deepEqual(r.scope_diff.added, ["write:confluence-content"]);
  assert.ok(ids(r).includes("SCOPE_ADDED"));
  assert.ok(ids(r).includes("SCOPE_IMPERSONATION_ENABLED"));
});

test("every external permission category addition is a blocker, wildcards flagged", () => {
  const prev = base();
  const next = base(`  external:
    fetch:
      backend: ["https://a.example.com"]
      client: ["https://b.example.com"]
    images: ["https://img.example.com"]
    scripts: ["https://js.example.com"]
    styles: ["https://css.example.com"]
    fonts: ["https://font.example.com"]
    frames: ["*.frames.example.com"]
    media: [{ address: "https://media.example.com" }]
`);
  const r = analyzeForgeUpgrade({ manifest: next, prevManifest: prev, now: NOW });
  const cats = r.findings.filter((f) => f.rule_id === "EGRESS_ADDED").map((f) => f.category).sort();
  assert.deepEqual(cats, ["fetch.backend", "fetch.client", "fonts", "frames", "images", "media", "scripts", "styles"]);
  const wild = r.findings.filter((f) => f.rule_id === "EGRESS_WILDCARD_ADDED");
  assert.equal(wild.length, 1);
  assert.equal(wild[0].category, "frames");
  assert.equal(r.exit_code, 2);
});

test("remote references in fetch are tracked as remote:<key>", () => {
  const prev = base();
  const next = base("  external:\n    fetch:\n      backend:\n        - remote: api-backend\n");
  const r = analyzeForgeUpgrade({ manifest: next, prevManifest: prev, now: NOW });
  assert.deepEqual(r.egress_diff.added, [{ category: "fetch.backend", address: "remote:api-backend" }]);
});

test("egress category change and inScopeEUD false to true are blockers", () => {
  const prev = base("  external:\n    fetch:\n      backend:\n        - address: https://a.example.com\n          inScopeEUD: false\n");
  const next = base("  external:\n    fetch:\n      backend:\n        - address: https://a.example.com\n          category: analytics\n");
  const r = analyzeForgeUpgrade({ manifest: next, prevManifest: prev, now: NOW });
  assert.ok(ids(r).includes("EGRESS_CATEGORY_CHANGED"));
  assert.ok(ids(r).includes("EGRESS_INSCOPE_EUD_TRUE"));
  assert.equal(r.exit_code, 2);
});

test("licensing, customer managed egress, providers and dynamic web triggers", () => {
  const prev = base();
  const next = parseYaml(`app:
  id: ari:cloud:ecosystem::app/test
  runtime:
    name: nodejs22.x
  licensing:
    enabled: true
modules:
  function:
    - key: main
      handler: index.run
  webtrigger:
    - key: hook
      function: main
      response: dynamic
permissions:
  scopes:
    - read:jira-work
  external:
    configurable:
      enabled: true
providers:
  auth:
    google:
      clientId: abc
`);
  const r = analyzeForgeUpgrade({ manifest: next, prevManifest: prev, now: NOW });
  for (const id of ["LICENSING_ENABLED", "EXTERNAL_CONFIGURABLE_ENABLED", "PROVIDER_ADDED", "WEBTRIGGER_DYNAMIC_ADDED"]) assert.ok(ids(r).includes(id), id);
  assert.equal(r.exit_code, 2);
  const removedProvider = analyzeForgeUpgrade({ manifest: prev, prevManifest: next, now: NOW });
  assert.ok(ids(removedProvider).includes("PROVIDER_REMOVED"));
  const changed = parseYaml("providers:\n  auth:\n    google:\n      clientId: xyz\n");
  const pc = analyzeForgeUpgrade({ manifest: changed, prevManifest: parseYaml("providers:\n  auth:\n    google:\n      clientId: abc\n"), now: NOW });
  assert.deepEqual(ids(pc), ["PROVIDER_CLIENT_ID_CHANGED"]);
});

test("deprecated sandbox runtime is a blocker; unsafe-eval is a review finding", () => {
  const m = parseYaml("app:\n  runtime:\n    name: sandbox\npermissions:\n  content:\n    scripts: [unsafe-eval]\n");
  const r = analyzeForgeUpgrade({ manifest: m, now: NOW });
  assert.ok(ids(r).includes("RUNTIME_SANDBOX_DEPRECATED"));
  assert.ok(ids(r).includes("CONTENT_UNSAFE_CSP"));
  assert.equal(r.exit_code, 2);
});

test("Connect EOS migration: unmapped modules, legacy scopes, JWT lifecycle, hybrid state, licensing", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("connect-hybrid-manifest.yml"), connectDescriptor: json("connect-eos-descriptor.json"), now: NOW });
  assert.equal(r.exit_code, 2);
  assert.equal(r.summary.connect_eos_blocker, true);
  assert.deepEqual(r.connect.unmapped_modules, ["generalPages:reports-page", "webhooks"]);
  assert.ok(!r.connect.unmapped_modules.includes("jiraIssueTabPanels:issue-report-tab"));
  for (const id of ["CONNECT_MODULE_UNMAPPED", "CONNECT_LICENSING_MISMATCH"]) assert.ok(ids(r).includes(id), id);
  for (const id of ["CONNECT_MODULES_PRESENT", "CONNECT_MISSING_MIGRATION_DECLARATION", "CONNECT_JWT_AUTH", "CONNECT_SCOPE_LEGACY"]) assert.ok(ids(r).includes(id), id);
  const legacy = r.findings.filter((f) => f.rule_id === "CONNECT_SCOPE_LEGACY").map((f) => f.target);
  assert.ok(legacy.includes("connect.scopes:ACT_AS_USER") && legacy.includes("connect.scopes:ADMIN"));
  const jwt = r.findings.find((f) => f.rule_id === "CONNECT_JWT_AUTH");
  assert.match(jwt.message, /lifecycle callbacks \(disabled, enabled, installed\)/);
  assert.match(jwt.message, /https:\/\/connect\.acme-example\.com/);
  const hybrid = r.findings.find((f) => f.rule_id === "CONNECT_MODULES_PRESENT");
  assert.ok(hybrid.sources.some((s) => s.includes("/100817")) && hybrid.sources.some((s) => s.includes("/103279")));
});

test("Connect descriptor alone is an EOS blocker; insecure baseUrl flagged", () => {
  const d = { ...json("connect-eos-descriptor.json"), baseUrl: "http://connect.acme-example.com" };
  const r = analyzeForgeUpgrade({ manifest: null, connectDescriptor: d, now: NOW });
  assert.equal(r.exit_code, 2);
  assert.ok(ids(r).includes("CONNECT_DESCRIPTOR_WITHOUT_MANIFEST"));
  assert.ok(ids(r).includes("CONNECT_BASEURL_INSECURE"));
});

test("hybrid manifest missing app.connect key and remote is a blocker", () => {
  const m = parseYaml("connectModules:\n  jira:webPanels:\n    - key: wp\nmodules:\n  connectToForgeMigration:\n    - key: d\n");
  const r = analyzeForgeUpgrade({ manifest: m, now: NOW });
  assert.ok(ids(r).includes("CONNECT_APP_KEY_MISSING"));
  assert.ok(ids(r).includes("CONNECT_APP_REMOTE_MISSING"));
  assert.ok(!ids(r).includes("CONNECT_MISSING_MIGRATION_DECLARATION"));
  assert.equal(r.exit_code, 2);
});

test("valid future exception with approved_by suppresses the finding", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: json("exceptions-valid.json"), now: NOW });
  assert.equal(r.exit_code, 0);
  assert.deepEqual(r.findings, []);
  assert.equal(r.suppressed.length, 1);
  assert.equal(r.suppressed[0].suppressed_by.approved_by, "release-owner");
  assert.equal(r.exceptions[0].status, "valid");
});

test("exception expiring today is still valid (inclusive), next day it is expired", () => {
  const ex = [{ rule_id: "STORAGE_APP_ADDED", approved_by: "owner", until: NOW }];
  const ok = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: ex, now: NOW });
  assert.equal(ok.exit_code, 0);
  const later = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: ex, now: "2026-12-25" });
  assert.equal(later.exit_code, 2);
});

test("expired exception fails deterministically", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: json("exceptions-expired.json"), now: NOW });
  assert.equal(r.exit_code, 2);
  assert.deepEqual(ids(r), ["EXCEPTION_EXPIRED", "STORAGE_APP_ADDED"]);
  assert.equal(r.suppressed.length, 0);
});

test("exception without approved_by fails deterministically", () => {
  const r = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: json("exceptions-missing-approver.json"), now: NOW });
  assert.equal(r.exit_code, 2);
  assert.deepEqual(ids(r), ["EXCEPTION_INVALID", "STORAGE_APP_ADDED"]);
});

test("exception without until, bad date, or unknown rule is invalid", () => {
  for (const ex of [
    [{ rule_id: "STORAGE_APP_ADDED", approved_by: "x" }],
    [{ rule_id: "STORAGE_APP_ADDED", approved_by: "x", until: "31-01-2027" }],
    [{ rule_id: "STORAGE_APP_ADDED", approved_by: "x", until: "2027-02-30" }],
    [{ rule_id: "NOPE", approved_by: "x", until: "2027-01-31" }],
  ]) {
    const r = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: ex, now: NOW });
    assert.ok(ids(r).includes("EXCEPTION_INVALID"));
    assert.equal(r.exit_code, 2);
  }
});

test("exception target must match when given; wildcard target matches all", () => {
  const miss = analyzeForgeUpgrade({ manifest: yml("storage-app-trap-next.yml"), prevManifest: yml("storage-app-trap-prev.yml"), exceptions: [{ rule_id: "STORAGE_APP_ADDED", target: "other", approved_by: "x", until: "2027-01-31" }], now: NOW });
  assert.equal(miss.exit_code, 2);
  const all = analyzeForgeUpgrade({ manifest: yml("scope-and-egress-next.yml"), prevManifest: yml("scope-and-egress-prev.yml"), exceptions: { exceptions: [
    { rule_id: "EGRESS_ADDED", target: "*", approved_by: "x", until: "2027-01-31" },
    { rule_id: "EGRESS_WILDCARD_ADDED", approved_by: "x", until: "2027-01-31" },
    { rule_id: "SCOPE_ELEVATED", approved_by: "x", until: "2027-01-31" },
    { rule_id: "CONTENT_CSP_ADDED", approved_by: "x", until: "2027-01-31" },
  ] }, now: NOW });
  assert.equal(all.exit_code, 0);
  assert.equal(all.suppressed.length, 5);
});

test("invalid now or non mapping manifest is an input error", () => {
  assert.throws(() => analyzeForgeUpgrade({ manifest: {}, now: "2026-13-01" }), GateInputError);
  assert.throws(() => analyzeForgeUpgrade({ manifest: ["a"], now: NOW }), GateInputError);
});

test("analysis is deterministic for the same inputs", () => {
  const a = analyzeForgeUpgrade({ manifest: yml("scope-and-egress-next.yml"), prevManifest: yml("scope-and-egress-prev.yml"), now: NOW });
  const b = analyzeForgeUpgrade({ manifest: yml("scope-and-egress-next.yml"), prevManifest: yml("scope-and-egress-prev.yml"), now: NOW });
  assert.deepEqual(a, b);
});

// Sanitized Rovo agent / action / workflow validator manifest with multi-line
// plain descriptions and a folded prompt. Fake app id only.
const rovoPrev = `modules:
  rovo:agent:
    - key: sample-agent
      name: Sample Gate
      description: Reviews a release request for a tracked issue and explains the
        result in plain language for the reviewer.
      prompt: >
        You are a sample release assistant.
        Ask for the issue key if it is missing.
      actions:
        - run-check
  action:
    - key: run-check
      name: Run check
      function: runCheck
      actionVerb: TRIGGER
      description: Runs the sample checks and logs the verdict
        as a comment on the issue.
  jira:workflowValidator:
    - key: sample-validator
      name: Sample release check
      description: Blocks the transition (for example into Released) unless the
        release passes every sample check.
      function: validateRelease
app:
  runtime:
    name: nodejs22.x
  id: ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000
permissions:
  scopes:
    - read:jira-work
`;

test("sanitized Rovo/validator manifest with multi-line scalars: unchanged diff is clean (exit 0)", () => {
  const r = analyzeForgeUpgrade({ manifest: parseYaml(rovoPrev), prevManifest: parseYaml(rovoPrev), now: NOW });
  assert.equal(r.exit_code, 0);
  assert.deepEqual(r.findings, []);
});

test("sanitized Rovo/validator manifest diff catches storage:app, scope and external permission additions (exit 2)", () => {
  const next = rovoPrev.replace("    - read:jira-work\n", "    - read:jira-work\n    - write:jira-work\n    - storage:app\n  external:\n    fetch:\n      backend:\n        - address: https://api.example.com\n");
  const r = analyzeForgeUpgrade({ manifest: parseYaml(next), prevManifest: parseYaml(rovoPrev), now: NOW });
  assert.equal(r.exit_code, 2);
  assert.ok(ids(r).includes("STORAGE_APP_ADDED"));
  assert.ok(ids(r).includes("SCOPE_ADDED"));
  assert.ok(ids(r).includes("EGRESS_ADDED"));
  assert.deepEqual(r.scope_diff.added, ["storage:app", "write:jira-work"]);
  assert.deepEqual(r.egress_diff.added, [{ category: "fetch.backend", address: "https://api.example.com" }]);
});

// ---------- hardening v2 regression tests ----------
import { isWildcard, egressHost } from "../src/checker.js";

const egressManifest = (entries) => parseYaml(`app:
  id: ari:cloud:ecosystem::app/test
  runtime:
    name: nodejs22.x
permissions:
  scopes:
    - read:jira-work
  external:
    fetch:
      backend:
${entries.map((e) => "        - " + JSON.stringify(e)).join("\n")}
`);
const scopeManifest = (scopeLines) => parseYaml(`app:
  id: ari:cloud:ecosystem::app/test
  runtime:
    name: nodejs22.x
permissions:
  scopes:
${scopeLines}
`);
const prevPlain = scopeManifest("    - read:jira-work");

test("hardening: uppercase wildcard scheme is flagged EGRESS_WILDCARD_ADDED", () => {
  for (const addr of ["HTTPS://*.EXAMPLE.COM", "Https://*", "WSS://*.Example.com", "HTTPS://*.EXAMPLE.COM/"]) {
    const r = analyzeForgeUpgrade({ manifest: egressManifest([addr]), prevManifest: egressManifest([]), now: NOW });
    assert.equal(r.exit_code, 2, addr);
    assert.ok(ids(r).includes("EGRESS_WILDCARD_ADDED"), addr);
  }
});

test("hardening: wildcard with path, query, fragment, port or userinfo is flagged EGRESS_WILDCARD_ADDED", () => {
  for (const addr of ["https://*/path", "https://*.example.com/api/*", "HTTPS://*/a/b?x=1#frag", "https://*.example.com:443", "https://*:8443/path", "https://user@*.example.com/x", "*.example.com/path", "https://example.*"]) {
    const r = analyzeForgeUpgrade({ manifest: egressManifest([addr]), prevManifest: egressManifest([]), now: NOW });
    assert.equal(r.exit_code, 2, addr);
    assert.ok(ids(r).includes("EGRESS_WILDCARD_ADDED"), addr);
  }
  assert.equal(egressHost("HTTPS://*.EXAMPLE.COM/api?x=1"), "*.example.com");
  assert.equal(isWildcard("https://api.example.com/path/*"), false);
  assert.equal(isWildcard("https://api.example.com"), false);
});

test("hardening: non-string or non-mapping scope entries fail closed with GateInputError", () => {
  const bad = ["    - 123", "    - true", "    - false", "    - null", "    -", "    - [read:jira-work]", "    - {}", "    - 1.5"];
  for (const line of bad) {
    const m = scopeManifest("    - read:jira-work\n" + line);
    assert.throws(() => analyzeForgeUpgrade({ manifest: m, prevManifest: prevPlain, now: NOW }), GateInputError, line);
    assert.throws(() => analyzeForgeUpgrade({ manifest: m, now: NOW }), GateInputError, "standalone " + line);
    assert.throws(() => analyzeForgeUpgrade({ manifest: prevPlain, prevManifest: m, now: NOW }), GateInputError, "prev " + line);
  }
  for (const whole of [" 123", " true", " read:jira-work"]) {
    const m = parseYaml("app:\n  id: x\npermissions:\n  scopes:" + whole + "\n");
    assert.throws(() => analyzeForgeUpgrade({ manifest: m, now: NOW }), GateInputError, "scalar scopes " + whole);
  }
});

test("hardening: valid scope forms still work (strings, object form, empty list, null scopes)", () => {
  const ok = [
    scopeManifest("    - read:jira-work\n    - storage:app"),
    scopeManifest("    - read:jira-work\n    - storage:app:\n        allowImpersonation: true"),
    parseYaml("app:\n  id: x\npermissions:\n  scopes: []\n"),
    parseYaml("app:\n  id: x\npermissions:\n  scopes:\n    read:jira-work: null\n    storage:app:\n      allowImpersonation: true\n"),
    parseYaml("app:\n  id: x\npermissions:\n  scopes: ~\n"),
    parseYaml("app:\n  id: x\npermissions: {}\n"),
  ];
  for (const m of ok) {
    const r = analyzeForgeUpgrade({ manifest: m, prevManifest: prevPlain, now: NOW });
    assert.ok(r.exit_code === 0 || r.exit_code === 2);
  }
  const added = analyzeForgeUpgrade({ manifest: ok[1], prevManifest: prevPlain, now: NOW });
  assert.equal(added.exit_code, 2);
  assert.ok(ids(added).includes("STORAGE_APP_ADDED"));
});


// ---------- v1.0.0 edge case regression tests ----------

test("v1: scheme-relative wildcard egress is flagged EGRESS_WILDCARD_ADDED", () => {
  for (const addr of ["//*.example.com/img/*", "//*/path", "//*.example.com", "//*", "//*.EXAMPLE.COM/a?b=1#c", "//user@*.example.com/x"]) {
    const r = analyzeForgeUpgrade({ manifest: egressManifest([addr]), prevManifest: egressManifest([]), now: NOW });
    assert.equal(r.exit_code, 2, addr);
    assert.ok(ids(r).includes("EGRESS_ADDED"), addr);
    assert.ok(ids(r).includes("EGRESS_WILDCARD_ADDED"), addr);
  }
  const img = (entry) => parseYaml("app:\n  id: x\npermissions:\n  external:\n    images:\n" + (entry ? "      - " + JSON.stringify(entry) + "\n" : ""));
  const ri = analyzeForgeUpgrade({ manifest: img("//*.example.com/img/*"), prevManifest: img(null), now: NOW });
  assert.equal(ri.exit_code, 2);
  assert.ok(ids(ri).includes("EGRESS_WILDCARD_ADDED"));
  assert.equal(egressHost("//*.example.com/img/*"), "*.example.com");
  assert.equal(egressHost("//*/path"), "*");
  assert.equal(isWildcard("//api.example.com/img/*"), false);
  assert.equal(isWildcard("https://api.example.com//x"), false);
});

const egressImages = (lines) => parseYaml("app:\n  id: x\npermissions:\n  external:\n    images:\n" + lines);
const egressPrevPlain = egressManifest([]);

test("v1: capitalized or unexpected egress object keys fail closed with GateInputError", () => {
  const bad = [
    '      - Address: https://api.example.com\n',
    '      - url: https://api.example.com\n',
    '      - {}\n',
    '      - address: https://api.example.com\n        Address: https://evil.example.com\n',
    '      - category: analytics\n',
    '      - address: 123\n',
    '      - remote: ""\n',
    '      - 123\n',
    '      - null\n',
    '      - [https://api.example.com]\n',
    '      - ""\n',
  ];
  for (const lines of bad) {
    const m = egressImages(lines);
    assert.throws(() => analyzeForgeUpgrade({ manifest: m, prevManifest: egressPrevPlain, now: NOW }), GateInputError, lines);
    assert.throws(() => analyzeForgeUpgrade({ manifest: m, now: NOW }), GateInputError, "standalone " + lines);
    assert.throws(() => analyzeForgeUpgrade({ manifest: egressPrevPlain, prevManifest: m, now: NOW }), GateInputError, "prev " + lines);
  }
  const badBackend = parseYaml("app:\n  id: x\npermissions:\n  external:\n    fetch:\n      backend:\n        - Address: https://*.example.com\n");
  assert.throws(() => analyzeForgeUpgrade({ manifest: badBackend, prevManifest: egressPrevPlain, now: NOW }), GateInputError);
  const badClient = parseYaml("app:\n  id: x\npermissions:\n  external:\n    fetch:\n      client:\n        - url: https://api.example.com\n");
  assert.throws(() => analyzeForgeUpgrade({ manifest: badClient, prevManifest: egressPrevPlain, now: NOW }), GateInputError);
});

test("v1: legitimate egress object forms still work", () => {
  const ok = [
    '      - address: https://api.example.com\n',
    '      - address: https://api.example.com\n        category: analytics\n        inScopeEUD: false\n',
    '      - address: https://api.example.com\n        description: Partner API\n',
    '      - remote: api-backend\n',
    '      - remote: api-backend\n        category: analytics\n',
    '      - https://api.example.com\n',
    '      - "*.example.com"\n',
  ];
  for (const lines of ok) {
    const r = analyzeForgeUpgrade({ manifest: egressImages(lines), prevManifest: egressPrevPlain, now: NOW });
    assert.equal(r.exit_code, 2, lines);
    assert.ok(ids(r).includes("EGRESS_ADDED"), lines);
  }
  const single = parseYaml("app:\n  id: x\npermissions:\n  external:\n    images:\n      address: https://api.example.com\n");
  assert.equal(analyzeForgeUpgrade({ manifest: single, prevManifest: egressPrevPlain, now: NOW }).exit_code, 2);
  const empty = parseYaml("app:\n  id: x\npermissions:\n  scopes:\n    - read:jira-work\n  external: {}\n");
  assert.equal(analyzeForgeUpgrade({ manifest: empty, prevManifest: egressPrevPlain, now: NOW }).exit_code, 0);
});

const plainManifest = { app: { id: "x" } };
const connBase = { key: "fake", baseUrl: "https://app.example.com", authentication: { type: "jwt" } };

test("v1: malformed Connect descriptors fail closed with GateInputError", () => {
  const bad = [
    { ...connBase, scopes: "ADMIN", modules: {} },
    { ...connBase, scopes: ["READ"], modules: [{ webhooks: {} }] },
    JSON.parse('{"key":"fake","baseUrl":"https://app.example.com","__proto__":{"scopes":["ADMIN"]},"authentication":{"type":"jwt"}}'),
    JSON.parse('{"key":"fake","modules":{"webhooks":[{"__proto__":{"x":1}}]},"authentication":{"type":"jwt"}}'),
    { ...connBase, scopes: [null, {}], authentication: { type: "none" } },
    { ...connBase, scopes: ["READ", null] },
    { ...connBase, scopes: ["READ", 5] },
    { ...connBase, scopes: ["READ", ""] },
    { ...connBase, scopes: { READ: true } },
    { ...connBase, modules: "webhooks" },
  ];
  for (const d of bad) {
    assert.throws(() => analyzeForgeUpgrade({ manifest: plainManifest, connectDescriptor: d, now: NOW }), GateInputError, JSON.stringify(d));
    assert.throws(() => analyzeForgeUpgrade({ manifest: null, connectDescriptor: d, now: NOW }), GateInputError, "alone " + JSON.stringify(d));
  }
});

test("v1: legitimate Connect descriptors still audit", () => {
  const ok = [
    { ...connBase, scopes: ["READ", "WRITE"], modules: {} },
    { ...connBase, scopes: ["READ"], authentication: { type: "none" } },
    { ...connBase },
    { ...connBase, scopes: null, modules: null },
    { ...connBase, scopes: [], modules: { webhooks: [{ event: "jira:issue_updated", url: "/w" }] } },
  ];
  for (const d of ok) {
    const r = analyzeForgeUpgrade({ manifest: plainManifest, connectDescriptor: d, now: NOW });
    assert.ok(r.exit_code === 0 || r.exit_code === 2, JSON.stringify(d));
  }
  const legacy = analyzeForgeUpgrade({ manifest: plainManifest, connectDescriptor: { ...connBase, scopes: ["ADMIN"] }, now: NOW });
  assert.ok(ids(legacy).includes("CONNECT_SCOPE_LEGACY"));
});

test("v1: programmatic null or non-object Connect descriptor fails closed with GateInputError", () => {
  for (const d of [null, [], "connect", 5, true]) {
    assert.throws(() => analyzeForgeUpgrade({ manifest: plainManifest, connectDescriptor: d, now: NOW }), GateInputError, JSON.stringify(d));
    assert.throws(() => analyzeForgeUpgrade({ manifest: null, connectDescriptor: d, now: NOW }), GateInputError, "alone " + JSON.stringify(d));
  }
  const omitted = analyzeForgeUpgrade({ manifest: plainManifest, now: NOW });
  assert.equal(omitted.exit_code, 0);
  assert.equal(omitted.mode.connect_audit, false);
});
