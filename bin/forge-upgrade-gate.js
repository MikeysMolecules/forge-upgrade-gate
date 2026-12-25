#!/usr/bin/env node
// forge-upgrade-gate CLI. Exit codes: 0 clean or review only, 2 blocker, 1 usage/parse error.
import { readFileSync } from "node:fs";
import { parseYaml, YamlParseError } from "../src/yaml.js";
import { analyzeForgeUpgrade, GateInputError, normalizeNow, TOOL_VERSION } from "../src/checker.js";
import { format } from "../src/formatter.js";

const USAGE = `Usage: forge-upgrade-gate --manifest <manifest.yml> [options]
       forge-upgrade-gate <manifest.yml> [options]
       forge-upgrade-gate --connect <atlassian-connect.json> [options]

Options:
  --manifest <path>     Forge manifest.yml to check (or positional)
  --prev <path>         Previous (deployed) manifest.yml to diff against
  --connect <path>      Connect atlassian-connect.json for a Connect to Forge EOS readiness audit
  --exceptions <path>   JSON expiring exceptions: [{rule_id, target, approved_by, until, reason}]
  --format <fmt>        text (default), md, or json
  --now <YYYY-MM-DD>    Date used to evaluate exception expiry (default: today UTC)
  --help                Show this help
  --version             Show version

Exit codes: 0 clean or review only, 2 major version / admin approval risk or Connect EOS blocker, 1 usage or parse error.
`;

class UsageError extends Error {}

const SINGLE_VALUE_OPTIONS = new Set(["--manifest", "--prev", "--connect", "--exceptions", "--format", "--now"]);

function parseArgs(argv) {
  const opts = { format: "text" };
  const positional = [];
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const need = (name) => { if (i + 1 >= argv.length) throw new UsageError(`${name} needs a value`); return argv[++i]; };
    // Fail closed on a repeated single value option: silently keeping one value could let a
    // second --manifest hide the file that was meant to be checked.
    if (SINGLE_VALUE_OPTIONS.has(a)) {
      if (seen.has(a)) throw new UsageError(`${a} was given more than once; provide it only once`);
      seen.add(a);
    }
    if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--version") opts.version = true;
    else if (a === "--manifest") opts.manifest = need(a);
    else if (a === "--prev") opts.prev = need(a);
    else if (a === "--connect") opts.connect = need(a);
    else if (a === "--exceptions") opts.exceptions = need(a);
    else if (a === "--format") opts.format = need(a);
    else if (a === "--now") opts.now = need(a);
    else if (a.startsWith("--")) throw new UsageError(`unknown option: ${a}`);
    else positional.push(a);
  }
  if (positional.length > 1) throw new UsageError("only one positional manifest path is allowed");
  if (positional.length === 1) {
    if (seen.has("--manifest")) throw new UsageError("manifest given both positionally and with --manifest; provide it only once");
    opts.manifest = positional[0];
  }
  if (!["text", "md", "json"].includes(opts.format)) throw new UsageError(`--format must be text, md, or json (got ${opts.format})`);
  return opts;
}

function readText(path, label) {
  try { return readFileSync(path, "utf8"); }
  catch (e) { throw new UsageError(`cannot read ${label} '${path}': ${e.code ?? e.message}`); }
}

function readYaml(path, label) {
  const text = readText(path, label);
  try { return parseYaml(text); }
  catch (e) { if (e instanceof YamlParseError) throw new UsageError(`${label} '${path}': ${e.message}`); throw e; }
}

function readJson(path, label) {
  const text = readText(path, label);
  try { return JSON.parse(text); }
  catch (e) { throw new UsageError(`${label} '${path}': JSON parse error: ${e.message}`); }
}

export function run(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const t0 = process.hrtime.bigint();
  const elapsed = () => Number(process.hrtime.bigint() - t0) / 1e6;
  let fmt = "text";
  try {
    const opts = parseArgs(argv);
    fmt = opts.format;
    if (opts.help) { io.out(USAGE); return 0; }
    if (opts.version) { io.out(TOOL_VERSION + "\n"); return 0; }
    if (!opts.manifest && !opts.connect) throw new UsageError("a manifest (--manifest <path> or positional) or --connect <path> is required");
    if (opts.prev && !opts.manifest) throw new UsageError("--prev requires a manifest");
    const now = normalizeNow(opts.now);
    const manifest = opts.manifest ? readYaml(opts.manifest, "manifest") : null;
    const prevManifest = opts.prev ? readYaml(opts.prev, "previous manifest") : null;
    // Track whether --connect was supplied separately from the parsed JSON. A file whose
    // JSON is null must not be treated as "no Connect descriptor given".
    const connectSupplied = opts.connect !== undefined;
    const connectDescriptor = connectSupplied ? readJson(opts.connect, "Connect descriptor") : undefined;
    if (connectSupplied && (connectDescriptor === null || typeof connectDescriptor !== "object" || Array.isArray(connectDescriptor))) {
      throw new GateInputError("Connect descriptor must be a JSON object");
    }
    const exceptions = opts.exceptions ? readJson(opts.exceptions, "exceptions") : null;
    const report = analyzeForgeUpgrade(connectSupplied
      ? { manifest, prevManifest, connectDescriptor, exceptions, now }
      : { manifest, prevManifest, exceptions, now });
    report.inputs = { manifest: opts.manifest ?? null, prev: opts.prev ?? null, connect: opts.connect ?? null, exceptions: opts.exceptions ?? null };
    report.elapsed_ms = Math.round(elapsed() * 1000) / 1000;
    io.out(format(report, fmt));
    return report.exit_code;
  } catch (e) {
    const isKnown = e instanceof UsageError || e instanceof GateInputError;
    const report = { tool: "forge-upgrade-gate", version: TOOL_VERSION, status: "error", exit_code: 1, error: isKnown ? e.message : `unexpected error: ${e.message}`, elapsed_ms: Math.round(elapsed() * 1000) / 1000 };
    io.out(format(report, fmt));
    if (fmt !== "json") io.err(USAGE);
    return 1;
  }
}

const invokedDirectly = (() => {
  try { return import.meta.url === new URL(`file://${process.argv[1]}`).href || process.argv[1]?.endsWith("forge-upgrade-gate.js") || process.argv[1]?.endsWith("forge-upgrade-gate"); }
  catch { return false; }
})();
if (invokedDirectly) process.exitCode = run(process.argv.slice(2));
