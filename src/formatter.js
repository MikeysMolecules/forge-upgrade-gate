// Output formatters for the Forge Upgrade & Manifest Readiness Gate.

const EXIT_LEGEND = "Exit codes: 0 clean or review only, 2 major version / admin approval risk or Connect EOS blocker, 1 usage or parse error.";

function diffLines(report) {
  const lines = [];
  if (report.scope_diff) {
    const d = report.scope_diff;
    lines.push(`Scopes added: ${d.added.join(", ") || "(none)"}`);
    lines.push(`Scopes removed: ${d.removed.join(", ") || "(none)"}`);
    lines.push(`Scopes elevated: ${d.elevated.map((e) => `${e.from} -> ${e.to}`).join(", ") || "(none)"}`);
  }
  if (report.egress_diff) {
    const fmt = (x) => `${x.category}:${x.address}${x.minor_exception ? " (minor: already in fetch.backend)" : ""}`;
    lines.push(`External permissions added: ${report.egress_diff.added.map(fmt).join(", ") || "(none)"}`);
    lines.push(`External permissions removed: ${report.egress_diff.removed.map(fmt).join(", ") || "(none)"}`);
  }
  return lines;
}

function findingBlock(f, md) {
  const head = md
    ? `- **[${f.severity.toUpperCase()}] ${f.rule_id}** \`${f.target}\``
    : `[${f.severity.toUpperCase()}] ${f.rule_id}  ${f.target}`;
  const out = [head, `    ${f.message}`, `    Impact: ${f.impact}`];
  if (f.suppressed_by) out.push(`    Suppressed by exception approved_by=${f.suppressed_by.approved_by} until=${f.suppressed_by.until}`);
  if (f.sources && f.sources.length) out.push(`    Sources: ${f.sources.join(" ")}`);
  return out;
}

export function formatText(report) {
  if (report.exit_code === 1) {
    return [`forge-upgrade-gate: ERROR`, `  ${report.error}`, `elapsed_ms: ${report.elapsed_ms}`, EXIT_LEGEND, ""].join("\n");
  }
  const s = report.summary;
  const lines = [];
  lines.push(`Forge Upgrade & Manifest Readiness Gate v${report.version}`);
  lines.push(`Status: ${report.status.toUpperCase()} (exit ${report.exit_code})   evaluated_on: ${report.evaluated_on}`);
  lines.push(`Mode: diff=${report.mode.diff} connect_audit=${report.mode.connect_audit}`);
  lines.push(`Findings: ${s.blockers} blocker, ${s.review} review, ${s.info} info, ${s.suppressed} suppressed`);
  lines.push(`Major version admin approval risk: ${s.major_version_admin_approval_risk ? "YES" : "no"}   Connect EOS blocker: ${s.connect_eos_blocker ? "YES" : "no"}`);
  const dl = diffLines(report);
  if (dl.length) { lines.push(""); lines.push(...dl); }
  lines.push("");
  if (report.findings.length === 0) lines.push("No active findings.");
  for (const f of report.findings) lines.push(...findingBlock(f, false));
  if (report.suppressed.length) {
    lines.push("");
    lines.push("Suppressed by valid exceptions:");
    for (const f of report.suppressed) lines.push(...findingBlock(f, false));
  }
  lines.push("");
  lines.push(`elapsed_ms: ${report.elapsed_ms}`);
  lines.push(EXIT_LEGEND);
  return lines.join("\n") + "\n";
}

export function formatMarkdown(report) {
  if (report.exit_code === 1) {
    return [`# Forge Upgrade & Manifest Readiness Gate: ERROR`, "", report.error, "", `elapsed_ms: ${report.elapsed_ms}`, "", EXIT_LEGEND, ""].join("\n");
  }
  const s = report.summary;
  const lines = [];
  lines.push("# Forge Upgrade & Manifest Readiness Gate");
  lines.push("");
  lines.push(`| Field | Value |\n| --- | --- |`);
  lines.push(`| Status | ${report.status.toUpperCase()} (exit ${report.exit_code}) |`);
  lines.push(`| Evaluated on | ${report.evaluated_on} |`);
  lines.push(`| Diff mode | ${report.mode.diff} |`);
  lines.push(`| Connect audit | ${report.mode.connect_audit} |`);
  lines.push(`| Blockers / review / info / suppressed | ${s.blockers} / ${s.review} / ${s.info} / ${s.suppressed} |`);
  lines.push(`| Major version admin approval risk | ${s.major_version_admin_approval_risk ? "YES" : "no"} |`);
  lines.push(`| Connect EOS blocker | ${s.connect_eos_blocker ? "YES" : "no"} |`);
  lines.push(`| elapsed_ms | ${report.elapsed_ms} |`);
  const dl = diffLines(report);
  if (dl.length) { lines.push(""); lines.push("## Diff"); lines.push(""); for (const l of dl) lines.push(`- ${l}`); }
  lines.push("");
  lines.push("## Findings");
  lines.push("");
  if (report.findings.length === 0) lines.push("No active findings.");
  for (const f of report.findings) lines.push(...findingBlock(f, true));
  if (report.suppressed.length) {
    lines.push("");
    lines.push("## Suppressed by valid exceptions");
    lines.push("");
    for (const f of report.suppressed) lines.push(...findingBlock(f, true));
  }
  lines.push("");
  lines.push(EXIT_LEGEND);
  return lines.join("\n") + "\n";
}

export function formatJson(report) {
  return JSON.stringify(report, null, 2) + "\n";
}

export function format(report, fmt) {
  if (fmt === "json") return formatJson(report);
  if (fmt === "md") return formatMarkdown(report);
  if (fmt === "text") return formatText(report);
  throw new Error(`unknown format: ${fmt}`);
}
