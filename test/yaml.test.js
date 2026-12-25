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

// Regression tests for multi-line scalars, modelled on the shapes used by Forge
// Rovo agent, action and workflow validator manifests. All identifiers are fake.
const ROVO_MANIFEST = `modules:
  rovo:agent:
    - key: sample-agent
      name: Sample Gate
      description: Reviews a release request for a tracked issue and explains the
        result in plain language for the reviewer.

        Second paragraph stays separate.
      prompt: >
        You are a sample release assistant.
        Ask for the issue key if it is missing.

        Never invent results.
      conversationStarters:
        - Check the release
      actions:
        - run-check
  action:
    - key: run-check
      name: Run check
      function: runCheck
      actionVerb: TRIGGER
      description: Runs the sample checks and logs the verdict
        as a comment on the issue.
      inputs:
        issueKey:
          title: Issue key
          type: string
          required: true
          description: The issue key to log the result on, for example
            SG-1.
  jira:workflowValidator:
    - key: sample-validator
      name: Sample release check
      description: Blocks the transition (for example into Released) unless the
        release passes every sample check.
      function: validateRelease
  function:
    - key: runCheck
      handler: index.runCheck
    - key: validateRelease
      handler: index.validateRelease
app:
  runtime:
    name: nodejs22.x
  id: ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000
permissions:
  scopes:
    - read:jira-work
`;

test("parses multi-line plain description and folded prompt in a Rovo agent, action and workflow validator manifest", () => {
  const doc = parseYaml(ROVO_MANIFEST);
  const agent = doc.modules["rovo:agent"][0];
  assert.equal(agent.description, "Reviews a release request for a tracked issue and explains the result in plain language for the reviewer.\nSecond paragraph stays separate.");
  assert.equal(agent.prompt, "You are a sample release assistant. Ask for the issue key if it is missing.\nNever invent results.\n");
  assert.deepEqual(agent.actions, ["run-check"]);
  const action = doc.modules.action[0];
  assert.equal(action.description, "Runs the sample checks and logs the verdict as a comment on the issue.");
  assert.equal(action.inputs.issueKey.description, "The issue key to log the result on, for example SG-1.");
  assert.equal(action.inputs.issueKey.required, true);
  const validator = doc.modules["jira:workflowValidator"][0];
  assert.equal(validator.description, "Blocks the transition (for example into Released) unless the release passes every sample check.");
  assert.equal(doc.app.id, "ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000");
  assert.deepEqual(doc.permissions.scopes, ["read:jira-work"]);
});

test("parses multi-line plain scalars in mappings and sequence items, including blank lines", () => {
  assert.deepEqual(parseYaml("description: first line\n  second line\nnext: 1\n"), { description: "first line second line", next: 1 });
  assert.deepEqual(parseYaml("- key: first line\n    second line\n  other: x\n- plain item\n  continued\n"),
    [{ key: "first line second line", other: "x" }, "plain item continued"]);
  assert.deepEqual(parseYaml("d: one\n  two\n\n  three\n\n\n  four\n"), { d: "one two\nthree\n\nfour" });
  assert.deepEqual(parseYaml("a:\n  d: x\n   y\n"), { a: { d: "x y" } });
  assert.deepEqual(parseYaml("d: one\n  two # trailing comment\n"), { d: "one two" });
  assert.deepEqual(parseYaml("d: 12\n  34\n"), { d: "12 34" });
});

test("parses multi-line single and double quoted scalars", () => {
  assert.deepEqual(parseYaml('d: "first line\n  second line"\nnext: 1\n'), { d: "first line second line", next: 1 });
  assert.deepEqual(parseYaml("d: 'first line\n  second line'\n"), { d: "first line second line" });
  assert.deepEqual(parseYaml('d: "first\n\n  second"\n'), { d: "first\nsecond" });
  assert.deepEqual(parseYaml("d: 'it''s\n  fine'\n"), { d: "it's fine" });
  assert.deepEqual(parseYaml('d: "a # b\n  c" # after\n'), { d: "a # b c" });
  assert.deepEqual(parseYaml('d: "a \\\n  b"\n'), { d: "a b" });
  assert.deepEqual(parseYaml('- "a\n  b"\n- key: "c\n    d"\n'), ["a b", { key: "c d" }]);
  assert.deepEqual(parseYaml('"a b": "a b\n  c"\n'), { "a b": "a b c" });
});

test("parses folded and literal block scalars with chomping and blank lines", () => {
  assert.deepEqual(parseYaml("p: >\n  a\n  b\n\n  c\n"), { p: "a b\nc\n" });
  assert.deepEqual(parseYaml("p: |\n  a\n  b\n\n  c\n"), { p: "a\nb\n\nc\n" });
  assert.deepEqual(parseYaml("p: >-\n  a\n  b\n\n"), { p: "a b" });
  assert.deepEqual(parseYaml("p: |-\n  a\n  b\n\n"), { p: "a\nb" });
  assert.deepEqual(parseYaml("p: >+\n  a\n  b\n\n\nnext: 1\n"), { p: "a b\n\n\n", next: 1 });
  assert.deepEqual(parseYaml("p: |+\n  a\n  b\n\n\nnext: 1\n"), { p: "a\nb\n\n\n", next: 1 });
  assert.deepEqual(parseYaml("p: |\n  # not a comment\n  a\n"), { p: "# not a comment\na\n" });
  assert.deepEqual(parseYaml("p: > # header comment\n  a\n  b\n"), { p: "a b\n" });
  assert.deepEqual(parseYaml("- key: a\n  prompt: |-\n    x\n\n    y\n  z: 1\n"), [{ key: "a", prompt: "x\n\ny", z: 1 }]);
});

test("parses CRLF line endings in multi-line scalars", () => {
  assert.deepEqual(parseYaml("d: one\r\n  two\r\np: >\r\n  a\r\n  b\r\n"), { d: "one two", p: "a b\n" });
});

test("still rejects malformed multi-line input", () => {
  assert.throws(() => parseYaml('d: "open\n  still open\n'), (e) => e instanceof YamlParseError && /unterminated/.test(e.message));
  assert.throws(() => parseYaml("d: 'open\n  still open\n"), (e) => e instanceof YamlParseError && /unterminated/.test(e.message));
  assert.throws(() => parseYaml("a: 1\n  b: 2\n"), (e) => e instanceof YamlParseError && /unexpected indentation/.test(e.message));
  assert.throws(() => parseYaml("d: one\n  two: three\n"), (e) => e instanceof YamlParseError && /unexpected indentation/.test(e.message));
  assert.throws(() => parseYaml('- key: one\n    two\n   bad: 1\n'), (e) => e instanceof YamlParseError && /unexpected/.test(e.message));
  assert.throws(() => parseYaml('d: "a\n  b" junk\n'), (e) => e instanceof YamlParseError && /unexpected text after quoted string/.test(e.message));
});
