import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const bin = path.join(root, "bin", "forge-upgrade-gate.js");
const fx = (n) => path.join(root, "fixtures", n);
const NOW = ["--now", "2026-12-24"];

function cli(...args) {
  const r = spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

test("CLI clean minor upgrade exits 0 (positional manifest)", () => {
  const r = cli(fx("minor-clean-next.yml"), "--prev", fx("minor-clean-prev.yml"), ...NOW);
  assert.equal(r.code, 0);
  assert.match(r.out, /Status: CLEAN \(exit 0\)/);
  assert.match(r.out, /elapsed_ms: \d/);
  assert.equal(r.err, "");
});

test("CLI --manifest form works the same", () => {
  const r = cli("--manifest", fx("minor-clean-next.yml"), "--prev", fx("minor-clean-prev.yml"), ...NOW);
  assert.equal(r.code, 0);
});

test("CLI storage:app trap exits 2", () => {
  const r = cli("--manifest", fx("storage-app-trap-next.yml"), "--prev", fx("storage-app-trap-prev.yml"), ...NOW);
  assert.equal(r.code, 2);
  assert.match(r.out, /STORAGE_APP_ADDED/);
  assert.match(r.out, /100552/);
});

test("CLI scope and egress escalation exits 2", () => {
  const r = cli("--manifest", fx("scope-and-egress-next.yml"), "--prev", fx("scope-and-egress-prev.yml"), ...NOW);
  assert.equal(r.code, 2);
  assert.match(r.out, /SCOPE_ELEVATED/);
  assert.match(r.out, /EGRESS_WILDCARD_ADDED/);
});

test("CLI Connect EOS audit exits 2", () => {
  const r = cli("--manifest", fx("connect-hybrid-manifest.yml"), "--connect", fx("connect-eos-descriptor.json"), ...NOW);
  assert.equal(r.code, 2);
  assert.match(r.out, /CONNECT_MODULE_UNMAPPED/);
});

test("CLI --format json is valid JSON with elapsed_ms and exit_code", () => {
  for (const [args, code] of [
    [[fx("minor-clean-next.yml"), "--prev", fx("minor-clean-prev.yml")], 0],
    [[fx("storage-app-trap-next.yml"), "--prev", fx("storage-app-trap-prev.yml")], 2],
  ]) {
    const r = cli(...args, "--format", "json", ...NOW);
    assert.equal(r.code, code);
    const j = JSON.parse(r.out);
    assert.equal(j.exit_code, code);
    assert.equal(typeof j.elapsed_ms, "number");
    assert.ok(j.elapsed_ms >= 0);
    assert.equal(j.evaluated_on, "2026-12-24");
  }
});

test("CLI --format md renders a Markdown report with elapsed_ms", () => {
  const r = cli(fx("storage-app-trap-next.yml"), "--prev", fx("storage-app-trap-prev.yml"), "--format", "md", ...NOW);
  assert.equal(r.code, 2);
  assert.match(r.out, /^# Forge Upgrade & Manifest Readiness Gate/);
  assert.match(r.out, /\*\*\[BLOCKER\] STORAGE_APP_ADDED\*\*/);
  assert.match(r.out, /\| elapsed_ms \| [\d.]+ \|/);
});

test("CLI text format includes elapsed_ms", () => {
  const r = cli(fx("connect-hybrid-manifest.yml"), "--connect", fx("connect-eos-descriptor.json"), "--format", "text", ...NOW);
  assert.match(r.out, /elapsed_ms: [\d.]+/);
});

test("CLI malformed YAML exits 1 with a parse error", () => {
  const r = cli("--manifest", fx("malformed.yml"), "--format", "json");
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.equal(j.exit_code, 1);
  assert.match(j.error, /YAML parse error at line 7/);
  assert.equal(typeof j.elapsed_ms, "number");
});

test("CLI usage errors exit 1", () => {
  for (const args of [[], ["--bogus"], ["--manifest"], [fx("minor-clean-next.yml"), "--format", "xml"], ["--prev", fx("minor-clean-prev.yml")], [fx("does-not-exist.yml")], [fx("minor-clean-next.yml"), "--now", "yesterday"]]) {
    const r = cli(...args);
    assert.equal(r.code, 1, args.join(" "));
  }
});

test("CLI invalid JSON descriptor or exceptions exits 1", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fug-"));
  const bad = path.join(dir, "bad.json");
  writeFileSync(bad, "{not json");
  assert.equal(cli("--connect", bad).code, 1);
  assert.equal(cli(fx("minor-clean-next.yml"), "--exceptions", bad).code, 1);
});

test("CLI exceptions: valid suppresses (exit 0), expired and missing approver fail (exit 2)", () => {
  const args = [fx("storage-app-trap-next.yml"), "--prev", fx("storage-app-trap-prev.yml"), ...NOW, "--format", "json"];
  const ok = cli(...args, "--exceptions", fx("exceptions-valid.json"));
  assert.equal(ok.code, 0);
  assert.equal(JSON.parse(ok.out).suppressed.length, 1);
  const exp = cli(...args, "--exceptions", fx("exceptions-expired.json"));
  assert.equal(exp.code, 2);
  assert.ok(JSON.parse(exp.out).findings.some((f) => f.rule_id === "EXCEPTION_EXPIRED"));
  const noApprover = cli(...args, "--exceptions", fx("exceptions-missing-approver.json"));
  assert.equal(noApprover.code, 2);
  assert.ok(JSON.parse(noApprover.out).findings.some((f) => f.rule_id === "EXCEPTION_INVALID"));
});

test("CLI --help exits 0", () => {
  const r = cli("--help");
  assert.equal(r.code, 0);
  assert.match(r.out, /Usage: forge-upgrade-gate/);
});

// ---------- hardening v2 regression tests ----------
test("CLI hardening: duplicate single value flags exit 1", () => {
  const clean = fx("minor-clean-next.yml");
  const trap = fx("storage-app-trap-next.yml");
  const prev = fx("storage-app-trap-prev.yml");
  const cases = [
    ["--manifest", trap, "--manifest", clean, "--prev", prev],
    ["--manifest", clean, "--manifest", clean],
    ["--manifest", clean, "--prev", prev, "--prev", prev],
    ["--connect", fx("connect-eos-descriptor.json"), "--connect", fx("connect-eos-descriptor.json")],
    ["--manifest", clean, "--exceptions", fx("exceptions-valid.json"), "--exceptions", fx("exceptions-valid.json")],
    ["--manifest", clean, "--format", "json", "--format", "text"],
    ["--manifest", clean, "--now", "2026-12-24", "--now", "2026-12-24"],
    [trap, "--manifest", clean, "--prev", prev],
    [clean, "--manifest", clean],
    ["--manifest", clean, trap],
  ];
  for (const args of cases) {
    const r = cli(...args, "--format", "json");
    assert.equal(r.code, 1, args.join(" "));
    assert.match(r.out + r.err, /more than once|only once/, args.join(" "));
    assert.doesNotMatch(r.out, /Status: CLEAN/);
  }
});

test("CLI hardening: numeric scope entry exits 1 instead of silently passing", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fug-"));
  const bad = path.join(dir, "numscope.yml");
  writeFileSync(bad, "app:\n  id: ari:cloud:ecosystem::app/test\npermissions:\n  scopes:\n    - read:jira-work\n    - 123\n");
  const r = cli("--manifest", bad, "--prev", fx("minor-clean-prev.yml"), ...NOW, "--format", "json");
  assert.equal(r.code, 1);
  assert.match(JSON.parse(r.out).error, /permissions\.scopes\[1\]/);
});

test("CLI hardening: uppercase and path wildcards raise EGRESS_WILDCARD_ADDED", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fug-"));
  const mk = (name, entry) => {
    const p = path.join(dir, name);
    writeFileSync(p, "app:\n  id: ari:cloud:ecosystem::app/test\npermissions:\n  scopes:\n    - read:jira-work\n" + (entry ? "  external:\n    fetch:\n      backend:\n        - " + JSON.stringify(entry) + "\n" : ""));
    return p;
  };
  const prev = mk("prev.yml", null);
  for (const [i, addr] of ["HTTPS://*.EXAMPLE.COM", "https://*/path", "https://*.example.com/api/*"].entries()) {
    const r = cli(mk("n" + i + ".yml", addr), "--prev", prev, ...NOW, "--format", "json");
    assert.equal(r.code, 2, addr);
    assert.ok(JSON.parse(r.out).findings.some((f) => f.rule_id === "EGRESS_WILDCARD_ADDED"), addr);
  }
});


// ---------- v1.0.0 edge case regression tests ----------
test("CLI v1: scheme-relative wildcard raises EGRESS_WILDCARD_ADDED", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fug-"));
  const mk = (name, entry) => {
    const p = path.join(dir, name);
    writeFileSync(p, "app:\n  id: ari:cloud:ecosystem::app/test\npermissions:\n  scopes:\n    - read:jira-work\n" + (entry ? "  external:\n    images:\n      - " + JSON.stringify(entry) + "\n" : ""));
    return p;
  };
  const prev = mk("prev.yml", null);
  for (const [i, addr] of ["//*.example.com/img/*", "//*/path"].entries()) {
    const r = cli(mk("s" + i + ".yml", addr), "--prev", prev, ...NOW, "--format", "json");
    assert.equal(r.code, 2, addr);
    assert.ok(JSON.parse(r.out).findings.some((f) => f.rule_id === "EGRESS_WILDCARD_ADDED"), addr);
  }
  const bad = path.join(dir, "addr.yml");
  writeFileSync(bad, "app:\n  id: x\npermissions:\n  external:\n    images:\n      - Address: https://api.example.com\n");
  const rb = cli(bad, "--prev", prev, ...NOW, "--format", "json");
  assert.equal(rb.code, 1);
  assert.match(JSON.parse(rb.out).error, /unexpected key/);
});

test("CLI v1: malformed Connect descriptors exit 1", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fug-"));
  const cases = [
    '{"key":"fake","baseUrl":"https://app.example.com","scopes":"ADMIN","modules":{},"authentication":{"type":"jwt"}}',
    '{"key":"fake","baseUrl":"https://app.example.com","scopes":["READ"],"modules":[{"webhooks":{}}],"authentication":{"type":"jwt"}}',
    '{"key":"fake","baseUrl":"https://app.example.com","__proto__":{"scopes":["ADMIN"]},"authentication":{"type":"jwt"}}',
    '{"key":"fake","baseUrl":"https://app.example.com","scopes":[null,{}],"authentication":{"type":"none"}}',
  ];
  cases.forEach((c, i) => {
    const p = path.join(dir, "c" + i + ".json");
    writeFileSync(p, c);
    const r = cli("--manifest", fx("minor-clean-next.yml"), "--connect", p, ...NOW, "--format", "json");
    assert.equal(r.code, 1, c);
    assert.equal(JSON.parse(r.out).exit_code, 1, c);
  });
  const good = cli("--manifest", fx("connect-hybrid-manifest.yml"), "--connect", fx("connect-eos-descriptor.json"), ...NOW);
  assert.equal(good.code, 2);
});

test("v1: supplied Connect descriptor that is JSON null exits 1 with or without a manifest", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "fug-"));
  const nullConnect = path.join(dir, "null.json");
  writeFileSync(nullConnect, "null");
  const withManifest = cli("--manifest", fx("minor-clean-next.yml"), "--connect", nullConnect, ...NOW, "--format", "json");
  assert.equal(withManifest.code, 1);
  const withManifestJson = JSON.parse(withManifest.out);
  assert.equal(withManifestJson.exit_code, 1);
  assert.equal(withManifestJson.status, "error");
  assert.match(withManifestJson.error, /Connect descriptor must be a JSON object/);

  const alone = cli("--connect", nullConnect, ...NOW, "--format", "json");
  assert.equal(alone.code, 1);
  const aloneJson = JSON.parse(alone.out);
  assert.equal(aloneJson.exit_code, 1);
  assert.equal(aloneJson.status, "error");
  assert.match(aloneJson.error, /Connect descriptor must be a JSON object/);

  for (const body of ["[]", '"connect"', "5", "true"]) {
    const p = path.join(dir, "nonobj.json");
    writeFileSync(p, body);
    const r = cli("--manifest", fx("minor-clean-next.yml"), "--connect", p, ...NOW, "--format", "json");
    assert.equal(r.code, 1, body);
    assert.match(JSON.parse(r.out).error, /Connect descriptor must be a JSON object/, body);
  }
});
