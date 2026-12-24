import test from "node:test";
import assert from "node:assert/strict";
import { parseYaml, YamlParseError } from "../src/yaml.js";

test("parses nested maps", () => {
  assert.deepEqual(parseYaml("app:\n  runtime:\n    name: nodejs22.x\n  licensing:\n    enabled: true\n"),
    { app: { runtime: { name: "nodejs22.x" }, licensing: { enabled: true } } });
});

test("parses sequences of scalars and maps", () => {
  const doc = parseYaml("permissions:\n  scopes:\n    - read:jira-work\n    - write:jira-work:\n        allowImpersonation: true\nmodules:\n  function:\n    - key: main\n      handler: index.run\n    - key: other\n      handler: index.other\n");
  assert.deepEqual(doc.permissions.scopes, ["read:jira-work", { "write:jira-work": { allowImpersonation: true } }]);
  assert.deepEqual(doc.modules.function, [{ key: "main", handler: "index.run" }, { key: "other", handler: "index.other" }]);
});

test("parses inline flow arrays and maps", () => {
  assert.deepEqual(parseYaml("a: [x, 'y z', \"w\", 3]\nb: {k: v, n: [1, 2]}\nc: []\n"), { a: ["x", "y z", "w", 3], b: { k: "v", n: [1, 2] }, c: [] });
});

test("handles comments, quotes, booleans, numbers, null and URLs with fragments", () => {
  const doc = parseYaml("# header\nurl: https://x.com/#frag # trailing\nq: \"Panel: main\"\ns: 'it''s'\nt: true\nf: false\nn: 42\nz: ~\nnothing:\n");
  assert.deepEqual(doc, { url: "https://x.com/#frag", q: "Panel: main", s: "it's", t: true, f: false, n: 42, z: null, nothing: null });
});

test("parses block scalars", () => {
  assert.deepEqual(parseYaml("d: |\n  one\n  two\ne: >\n  a\n  b\n"), { d: "one\ntwo\n", e: "a b\n" });
});

test("parses sequence of sequences and top level sequences", () => {
  assert.deepEqual(parseYaml("- a\n- b\n"), ["a", "b"]);
});

for (const [name, src, re] of [
  ["unterminated flow sequence", "a: [1, 2\n", /flow sequence/],
  ["tab indentation", "a:\n\tb: 1\n", /tab/],
  ["duplicate key", "a: 1\na: 2\n", /duplicate key/],
  ["unterminated quote", "a: 'open\n", /unterminated/],
  ["missing colon", "just text\n", /mapping entry/],
  ["anchors", "a: &x 1\n", /anchors/],
  ["bad indentation", "a: 1\n  b: 2\n", /unexpected/],
]) {
  test(`rejects malformed YAML: ${name}`, () => {
    assert.throws(() => parseYaml(src), (e) => e instanceof YamlParseError && re.test(e.message) && typeof e.line === "number");
  });
}
