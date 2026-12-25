// Forge Upgrade & Manifest Readiness Gate: reusable checker module.
// Every rule is grounded in published Atlassian documentation or the cited Atlassian
// Developer Community threads. See README.md "Rule sources" for the references.
// Zero dependencies, offline, deterministic (date only enters through `now`).

export const TOOL_NAME = "forge-upgrade-gate";
export const TOOL_VERSION = "1.0.0";

export const SOURCES = Object.freeze({
  VERSIONS: "https://developer.atlassian.com/platform/forge/versions/",
  PERMISSIONS: "https://developer.atlassian.com/platform/forge/manifest-reference/permissions/",
  MANIFEST: "https://developer.atlassian.com/platform/forge/manifest-reference/",
  RUNTIME: "https://developer.atlassian.com/platform/forge/runtime-reference/",
  REMOTES: "https://developer.atlassian.com/platform/forge/manifest-reference/remotes/",
  LIMITATIONS: "https://developer.atlassian.com/platform/adopting-forge-from-connect/limitations-and-differences",
  HOW_TO_ADOPT: "https://developer.atlassian.com/platform/adopting-forge-from-connect/how-to-adopt",
  MIGRATION_MODULE: "https://developer.atlassian.com/platform/adopting-forge-from-connect/connect-to-forge-migration-module/",
  CONNECT_SCOPES_JIRA: "https://developer.atlassian.com/cloud/jira/platform/scopes-for-connect-apps/",
  CONNECT_DESCRIPTOR: "https://developer.atlassian.com/cloud/jira/platform/connect-app-descriptor/",
  CONNECT_RETIREMENT: "https://www.atlassian.com/blog/add-ons/connect-retirement",
  THREAD_100552: "https://community.developer.atlassian.com/t/major-version-trap-adding-storage-app-to-your-forge-manifest-requires-admin-approval-for-upgrades-made-after-april-30/100552",
  THREAD_100817: "https://community.developer.atlassian.com/t/new-this-app-might-stop-working-soon-banner-in-all-our-uis/100817",
  THREAD_103279: "https://community.developer.atlassian.com/t/atlassian-your-connect-eos-warnings-are-jeopardizing-enterprise-sales-for-real-now/103279",
  THREAD_SANDBOX: "https://community.developer.atlassian.com/t/reminder-upcoming-sandbox-runtime-and-ui-kit-1-deprecations/89214",
});

// blocker  -> major version needing site admin approval, deploy blocker, or Connect EOS blocker (exit 2)
// review   -> migration readiness gap that needs a decision but is not itself a proven blocker (exit 0)
// info     -> context worth knowing (exit 0)
export const SEVERITY_ORDER = Object.freeze({ blocker: 0, review: 1, info: 2 });

export const RULES = Object.freeze({
  SCOPE_ADDED: { severity: "blocker", title: "Scope added" },
  SCOPE_REMOVED: { severity: "blocker", title: "Scope removed" },
  SCOPE_SWAPPED: { severity: "blocker", title: "Scope swapped" },
  SCOPE_ELEVATED: { severity: "blocker", title: "Scope elevated" },
  STORAGE_APP_ADDED: { severity: "blocker", title: "storage:app added (major version trap)" },
  SCOPE_IMPERSONATION_ENABLED: { severity: "review", title: "Offline user impersonation enabled on a scope" },
  EGRESS_ADDED: { severity: "blocker", title: "External permission added" },
  EGRESS_SWAPPED: { severity: "blocker", title: "External permission swapped" },
  EGRESS_WILDCARD_ADDED: { severity: "blocker", title: "Wildcard external permission added" },
  EGRESS_CATEGORY_CHANGED: { severity: "blocker", title: "Egress category added or modified" },
  EGRESS_INSCOPE_EUD_TRUE: { severity: "blocker", title: "inScopeEUD changed from false to true" },
  CONTENT_CSP_ADDED: { severity: "blocker", title: "Content CSP option added" },
  CONTENT_CSP_SWAPPED: { severity: "blocker", title: "Content CSP option swapped" },
  CONTENT_UNSAFE_CSP: { severity: "review", title: "Unsafe CSP option in content permissions" },
  EXTERNAL_CONFIGURABLE_ENABLED: { severity: "blocker", title: "Customer managed egress enabled" },
  LICENSING_ENABLED: { severity: "blocker", title: "Licensing enabled" },
  PROVIDER_ADDED: { severity: "blocker", title: "Provider added" },
  PROVIDER_REMOVED: { severity: "blocker", title: "Provider removed" },
  PROVIDER_CLIENT_ID_CHANGED: { severity: "blocker", title: "Provider client ID changed" },
  REMOTE_ADDED: { severity: "review", title: "Remote added" },
  REMOTE_BASEURL_CHANGED: { severity: "review", title: "Remote baseUrl changed" },
  WEBTRIGGER_DYNAMIC_ADDED: { severity: "blocker", title: "Dynamic web trigger added or enabled" },
  RUNTIME_CHANGED: { severity: "info", title: "Runtime changed" },
  RUNTIME_SANDBOX_DEPRECATED: { severity: "blocker", title: "Deprecated sandbox runtime" },
  RUNTIME_UNSUPPORTED: { severity: "review", title: "Runtime not listed in current manifest reference" },
  CONNECT_MODULES_PRESENT: { severity: "review", title: "Connect modules still declared (hybrid app)" },
  CONNECT_MISSING_MIGRATION_DECLARATION: { severity: "review", title: "No connectToForgeMigration declaration" },
  CONNECT_APP_KEY_MISSING: { severity: "blocker", title: "app.connect.key missing while connectModules present" },
  CONNECT_APP_REMOTE_MISSING: { severity: "blocker", title: "app.connect.remote missing while connectModules present" },
  CONNECT_DESCRIPTOR_WITHOUT_MANIFEST: { severity: "blocker", title: "Connect descriptor supplied without a Forge manifest" },
  CONNECT_MODULE_UNMAPPED: { severity: "blocker", title: "Connect module not migrated to a Forge module" },
  CONNECT_SCOPE_LEGACY: { severity: "review", title: "Legacy Connect scope" },
  CONNECT_SCOPE_NOT_DECLARED: { severity: "review", title: "Connect scope not declared in the Forge manifest" },
  CONNECT_JWT_AUTH: { severity: "review", title: "Connect JWT authentication and lifecycle callbacks on external host" },
  CONNECT_BASEURL_INSECURE: { severity: "blocker", title: "Connect baseUrl is not https" },
  CONNECT_REMOTE_BASEURL_MISMATCH: { severity: "review", title: "Connect baseUrl differs from the Forge connect remote" },
  CONNECT_LICENSING_MISMATCH: { severity: "blocker", title: "Licensing differs between Connect descriptor and Forge manifest" },
  EXCEPTION_EXPIRED: { severity: "blocker", title: "Exception expired" },
  EXCEPTION_INVALID: { severity: "blocker", title: "Exception invalid" },
});

export const EGRESS_CATEGORIES = Object.freeze([
  "fetch.backend", "fetch.client", "images", "scripts", "styles", "fonts", "frames", "media",
]);
export const CONTENT_CATEGORIES = Object.freeze(["scripts", "styles"]);
export const SUPPORTED_RUNTIMES = Object.freeze(["nodejs22.x", "nodejs24.x", "nodejs26.x"]);
export const CONNECT_EOS_DATE = "2027-01-31";

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const asArray = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const uniqSorted = (arr) => [...new Set(arr)].sort();

export class GateInputError extends Error {
  constructor(message) { super(message); this.name = "GateInputError"; }
}

// ---------- manifest extraction ----------

function describeType(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "a list";
  if (typeof v === "object") return "a mapping";
  return `a ${typeof v} (${JSON.stringify(v)})`;
}

// Fail closed on scope entries the gate cannot read. Silently dropping them could hide
// an added scope (for example a numeric or boolean entry) and let a major upgrade exit 0.
function validateScopes(manifest, label) {
  const perms = manifest?.permissions;
  if (perms === undefined || perms === null) return;
  if (!isObj(perms)) throw new GateInputError(`${label} permissions must be a mapping (got ${describeType(perms)})`);
  const scopes = perms.scopes;
  if (scopes === undefined || scopes === null) return;
  if (Array.isArray(scopes)) {
    scopes.forEach((s, i) => {
      if (typeof s === "string") {
        if (s.trim() === "") throw new GateInputError(`${label} permissions.scopes[${i}] is an empty scope string`);
        return;
      }
      if (isObj(s)) {
        if (Object.keys(s).length === 0) throw new GateInputError(`${label} permissions.scopes[${i}] is an empty mapping, not a scope`);
        return;
      }
      throw new GateInputError(`${label} permissions.scopes[${i}] must be a scope string or a scope mapping, got ${describeType(s)}`);
    });
    return;
  }
  if (isObj(scopes)) return;
  throw new GateInputError(`${label} permissions.scopes must be a list or a mapping, got ${describeType(scopes)}`);
}

export function extractScopes(manifest) {
  const scopes = manifest?.permissions?.scopes;
  const out = new Map(); // name -> { allowImpersonation }
  if (Array.isArray(scopes)) {
    for (const s of scopes) {
      if (typeof s === "string") out.set(s, { allowImpersonation: false });
      else if (isObj(s)) for (const [k, v] of Object.entries(s)) out.set(k, { allowImpersonation: isObj(v) && v.allowImpersonation === true });
    }
  } else if (isObj(scopes)) {
    for (const [k, v] of Object.entries(scopes)) out.set(k, { allowImpersonation: isObj(v) && v.allowImpersonation === true });
  }
  return out;
}

function egressEntry(e) {
  if (typeof e === "string") return { address: e, category: null, inScopeEUD: null, remote: null };
  if (isObj(e)) {
    if (typeof e.remote === "string") return { address: `remote:${e.remote}`, category: e.category ?? null, inScopeEUD: typeof e.inScopeEUD === "boolean" ? e.inScopeEUD : null, remote: e.remote };
    if (typeof e.address === "string") return { address: e.address, category: e.category ?? null, inScopeEUD: typeof e.inScopeEUD === "boolean" ? e.inScopeEUD : null, remote: null };
  }
  return null;
}

// Legitimate Forge external permission object keys. Anything else (for example a
// capitalized "Address" or "url") is rejected instead of being silently dropped.
const EGRESS_OBJECT_KEYS = new Set(["address", "remote", "category", "inScopeEUD", "description"]);

function validateEgressList(list, where) {
  if (list === undefined || list === null) return;
  const entries = Array.isArray(list) ? list : [list];
  entries.forEach((e, i) => {
    const at = Array.isArray(list) ? `${where}[${i}]` : where;
    if (typeof e === "string") {
      if (e.trim() === "") throw new GateInputError(`${at} is an empty external permission string`);
      return;
    }
    if (!isObj(e)) throw new GateInputError(`${at} must be an address string or an external permission mapping, got ${describeType(e)}`);
    const keys = Object.keys(e);
    if (keys.length === 0) throw new GateInputError(`${at} is an empty mapping, not an external permission`);
    const unexpected = keys.filter((k) => !EGRESS_OBJECT_KEYS.has(k));
    if (unexpected.length) throw new GateInputError(`${at} has unexpected key(s): ${unexpected.join(", ")} (expected address or remote, optionally with category, inScopeEUD or description)`);
    const hasAddress = Object.prototype.hasOwnProperty.call(e, "address");
    const hasRemote = Object.prototype.hasOwnProperty.call(e, "remote");
    if (!hasAddress && !hasRemote) throw new GateInputError(`${at} must include address or remote`);
    if (hasAddress && (typeof e.address !== "string" || e.address.trim() === "")) throw new GateInputError(`${at}.address must be a non-empty string, got ${describeType(e.address)}`);
    if (hasRemote && (typeof e.remote !== "string" || e.remote.trim() === "")) throw new GateInputError(`${at}.remote must be a non-empty string, got ${describeType(e.remote)}`);
  });
}

// Fail closed on external permission entries the gate cannot read, so a malformed
// entry can never hide an added egress permission and let a major upgrade exit 0.
function validateEgress(manifest, label) {
  const ext = manifest?.permissions?.external;
  if (!isObj(ext)) return;
  if (isObj(ext.fetch)) {
    validateEgressList(ext.fetch.backend, `${label} permissions.external.fetch.backend`);
    validateEgressList(ext.fetch.client, `${label} permissions.external.fetch.client`);
  }
  for (const cat of ["images", "scripts", "styles", "fonts", "frames", "media"]) validateEgressList(ext[cat], `${label} permissions.external.${cat}`);
}

export function extractEgress(manifest) {
  const ext = manifest?.permissions?.external;
  const out = {};
  for (const cat of EGRESS_CATEGORIES) out[cat] = new Map();
  if (!isObj(ext)) return out;
  const put = (cat, list) => { for (const e of asArray(list)) { const n = egressEntry(e); if (n) out[cat].set(n.address, n); } };
  if (isObj(ext.fetch)) { put("fetch.backend", ext.fetch.backend); put("fetch.client", ext.fetch.client); }
  for (const cat of ["images", "scripts", "styles", "fonts", "frames", "media"]) put(cat, ext[cat]);
  return out;
}

export function extractContent(manifest) {
  const c = manifest?.permissions?.content;
  const out = {};
  for (const cat of CONTENT_CATEGORIES) out[cat] = new Set();
  if (!isObj(c)) return out;
  for (const cat of CONTENT_CATEGORIES) for (const v of asArray(c[cat])) if (typeof v === "string") out[cat].add(v);
  return out;
}

function providers(manifest) {
  const p = manifest?.providers;
  const out = new Map();
  if (isObj(p)) {
    for (const [group, val] of Object.entries(p)) {
      if (isObj(val)) for (const [name, cfg] of Object.entries(val)) out.set(`${group}.${name}`, isObj(cfg) ? cfg : {});
    }
  }
  return out;
}

function remotes(manifest) {
  const out = new Map();
  for (const r of asArray(manifest?.remotes)) if (isObj(r) && typeof r.key === "string") out.set(r.key, r);
  return out;
}

function moduleEntries(container) {
  const out = [];
  if (!isObj(container)) return out;
  for (const [type, val] of Object.entries(container)) {
    for (const m of asArray(val)) out.push({ type, key: isObj(m) && typeof m.key === "string" ? m.key : null, def: m });
  }
  return out;
}

function webTriggers(manifest) {
  const out = new Map();
  for (const m of moduleEntries(manifest?.modules)) {
    if (m.type === "webtrigger" || m.type === "webTrigger") {
      const dynamic = isObj(m.def) && (m.def.response === "dynamic" || isObj(m.def.response) || m.def.dynamic === true);
      out.set(m.key ?? "(no key)", { dynamic });
    }
  }
  return out;
}

function privilege(scope) {
  const m = /^(read|write|manage|delete|admin):/.exec(scope);
  if (!m) return null;
  return { level: m[1], rank: { read: 1, write: 2, manage: 3, delete: 3, admin: 4 }[m[1]], rest: scope.slice(m[0].length) };
}

// Host part of an egress address: scheme removed case-insensitively, then userinfo,
// path, query, fragment and port removed, lowercased. So HTTPS://*.EXAMPLE.COM,
// https://*/path and https://*.example.com:443/api?x=1 all reduce to a wildcard host.
export function egressHost(address) {
  // Scheme removed case-insensitively; a scheme-relative address (//*.example.com/img/*)
  // has its leading // removed too, so its wildcard host is still detected.
  let a = String(address).trim().replace(/^(?:(?:https?|wss?):)?\/\//i, "");
  a = a.split(/[/?#]/, 1)[0];
  const at = a.lastIndexOf("@");
  if (at !== -1) a = a.slice(at + 1);
  a = a.replace(/:\d*$/, "");
  return a.toLowerCase();
}

export function isWildcard(address) {
  const a = egressHost(address);
  return a === "*" || a.startsWith("*.") || a.includes("*");
}

// ---------- findings ----------

function finding(rule_id, target, message, impact, sources, extra = {}) {
  const rule = RULES[rule_id];
  if (!rule) throw new Error(`unknown rule ${rule_id}`);
  return { rule_id, severity: rule.severity, title: rule.title, target, message, impact, sources, ...extra };
}

function diffScopes(prev, next, out) {
  const a = extractScopes(prev);
  const b = extractScopes(next);
  const added = uniqSorted([...b.keys()].filter((k) => !a.has(k)));
  const removed = uniqSorted([...a.keys()].filter((k) => !b.has(k)));
  const unchanged = uniqSorted([...b.keys()].filter((k) => a.has(k)));
  const elevated = [];
  const usedAdded = new Set();
  const usedRemoved = new Set();
  for (const r of removed) {
    const pr = privilege(r);
    if (!pr) continue;
    for (const ad of added) {
      if (usedAdded.has(ad)) continue;
      const pa = privilege(ad);
      if (pa && pa.rest === pr.rest && pa.rank > pr.rank) {
        elevated.push({ from: r, to: ad });
        usedAdded.add(ad); usedRemoved.add(r);
        break;
      }
    }
  }
  for (const e of elevated) {
    out.push(finding("SCOPE_ELEVATED", `permissions.scopes:${e.from}->${e.to}`,
      `Scope elevated from ${e.from} to ${e.to}.`,
      "Adding a scope or swapping a scope for one not already listed is a major version upgrade, which by default waits for each site admin to approve it.",
      [SOURCES.VERSIONS], { from: e.from, to: e.to }));
  }
  const restAdded = added.filter((s) => !usedAdded.has(s));
  const restRemoved = removed.filter((s) => !usedRemoved.has(s));
  const swapped = restAdded.length > 0 && restRemoved.length > 0;
  for (const s of restAdded) {
    if (s === "storage:app") {
      out.push(finding("STORAGE_APP_ADDED", "permissions.scopes:storage:app",
        "storage:app was added to permissions.scopes.",
        "Adding a scope is a major version upgrade. Community thread 100552 reported that adding storage:app began requiring site admin approval for upgrades after April 30, 2026; Atlassian replied on May 6, 2026 that it treats this as a bug and said on May 22, 2026 that the issue was resolved. Treat any added scope as an admin approval risk and confirm with forge deploy --verbose before release.",
        [SOURCES.VERSIONS, SOURCES.THREAD_100552]));
    } else {
      out.push(finding(swapped ? "SCOPE_SWAPPED" : "SCOPE_ADDED", `permissions.scopes:${s}`,
        swapped ? `Scope ${s} was added while ${restRemoved.join(", ")} was removed (scope swap).` : `Scope ${s} was added.`,
        "Adding a scope or swapping a scope for one not already listed is a major version upgrade, which by default waits for each site admin to approve it.",
        [SOURCES.VERSIONS]));
    }
  }
  for (const s of swapped ? [] : restRemoved) {
    out.push(finding("SCOPE_REMOVED", `permissions.scopes:${s}`, `Scope ${s} was removed.`,
      "Removing a scope is listed by Atlassian as a major version upgrade.",
      [SOURCES.VERSIONS]));
  }
  for (const s of unchanged) {
    if (!a.get(s).allowImpersonation && b.get(s).allowImpersonation) {
      out.push(finding("SCOPE_IMPERSONATION_ENABLED", `permissions.scopes:${s}.allowImpersonation`,
        `allowImpersonation was enabled on scope ${s}.`,
        "Offline user impersonation lets the app act as a user from scheduled triggers. Review the consent impact before release.",
        [SOURCES.PERMISSIONS]));
    }
  }
  return { added, removed, elevated, unchanged };
}

function diffEgress(prev, next, out) {
  const a = extractEgress(prev);
  const b = extractEgress(next);
  const added = [];
  const removed = [];
  for (const cat of EGRESS_CATEGORIES) {
    const add = uniqSorted([...b[cat].keys()].filter((k) => !a[cat].has(k)));
    const rem = uniqSorted([...a[cat].keys()].filter((k) => !b[cat].has(k)));
    for (const x of add) added.push({ category: cat, address: x });
    for (const x of rem) removed.push({ category: cat, address: x });
    const swapped = add.length > 0 && rem.length > 0;
    for (const x of add) {
      // Documented exception: a new URL in fetch.client that already exists in fetch.backend is a minor change.
      const minorClientDup = cat === "fetch.client" && a["fetch.backend"].has(x);
      if (minorClientDup) {
        added[added.length - 1].minor_exception = "fetch.client URL already present in fetch.backend";
        continue;
      }
      out.push(finding(swapped ? "EGRESS_SWAPPED" : "EGRESS_ADDED", `permissions.external.${cat}:${x}`,
        swapped ? `External permission ${x} was added to ${cat} while ${rem.join(", ")} was removed (swap).` : `External permission ${x} was added to ${cat}.`,
        "Adding an external permission CSP option or URL, or swapping one for a URL not already listed, is a major version upgrade that by default waits for site admin approval.",
        [SOURCES.VERSIONS, SOURCES.PERMISSIONS], { category: cat }));
      if (isWildcard(x)) {
        out.push(finding("EGRESS_WILDCARD_ADDED", `permissions.external.${cat}:${x}`,
          `Wildcard external permission ${x} was added to ${cat}.`,
          egressHost(x) === "*" ? "A generic wildcard '*' allows every domain, which widens egress to any external host." : "A wildcard domain allows all nested subdomains, which widens egress.",
          [SOURCES.PERMISSIONS], { category: cat }));
      }
    }
    for (const k of b[cat].keys()) {
      if (!a[cat].has(k)) continue;
      const pa = a[cat].get(k); const pb = b[cat].get(k);
      if ((pb.category ?? null) !== (pa.category ?? null) && pb.category) {
        out.push(finding("EGRESS_CATEGORY_CHANGED", `permissions.external.${cat}:${k}.category`,
          `Egress category for ${k} in ${cat} changed from ${pa.category ?? "(none)"} to ${pb.category}.`,
          "Adding or modifying the category of an existing egress permission is a major version upgrade.",
          [SOURCES.VERSIONS], { category: cat }));
      }
      if (pa.inScopeEUD === false && pb.inScopeEUD !== false) {
        out.push(finding("EGRESS_INSCOPE_EUD_TRUE", `permissions.external.${cat}:${k}.inScopeEUD`,
          `inScopeEUD for ${k} in ${cat} changed from false to ${pb.inScopeEUD === null ? "(unset, defaults to true for analytics)" : "true"}.`,
          "Modifying inScopeEUD from false to true for an egress permission for the first time is a major version upgrade.",
          [SOURCES.VERSIONS], { category: cat }));
      }
    }
  }
  const ca = prev?.permissions?.external?.configurable?.enabled === true;
  const cb = next?.permissions?.external?.configurable?.enabled === true;
  if (!ca && cb) {
    out.push(finding("EXTERNAL_CONFIGURABLE_ENABLED", "permissions.external.configurable.enabled",
      "permissions.external.configurable.enabled was added.",
      "Adding permissions.external.configurable.enabled (customer managed egress) is a major version upgrade, and the field cannot be removed once deployed to production.",
      [SOURCES.VERSIONS, SOURCES.PERMISSIONS]));
  }
  return { added, removed };
}

function diffContent(prev, next, out) {
  const a = extractContent(prev);
  const b = extractContent(next);
  const added = [];
  for (const cat of CONTENT_CATEGORIES) {
    const add = uniqSorted([...b[cat]].filter((k) => !a[cat].has(k)));
    const rem = uniqSorted([...a[cat]].filter((k) => !b[cat].has(k)));
    const swapped = add.length > 0 && rem.length > 0;
    for (const x of add) {
      added.push({ category: cat, option: x });
      out.push(finding(swapped ? "CONTENT_CSP_SWAPPED" : "CONTENT_CSP_ADDED", `permissions.content.${cat}:${x}`,
        `Content permission ${x} was added to content.${cat}.`,
        "Adding a content permission CSP option, or swapping one for an option not already listed, is a major version upgrade.",
        [SOURCES.VERSIONS, SOURCES.PERMISSIONS]));
    }
  }
  return { added };
}

function auditContentUnsafe(next, out) {
  const c = extractContent(next);
  for (const cat of CONTENT_CATEGORIES) for (const x of uniqSorted([...c[cat]])) {
    if (x === "unsafe-inline" || x === "unsafe-eval") {
      out.push(finding("CONTENT_UNSAFE_CSP", `permissions.content.${cat}:${x}`,
        `Content permission ${cat} allows ${x}.`,
        x === "unsafe-inline" ? "unsafe-inline allows inline scripts or styles in Custom UI." : "unsafe-eval allows eval() and similar string to code methods in Custom UI.",
        [SOURCES.PERMISSIONS]));
    }
  }
}

function diffAppLevel(prev, next, out) {
  const la = prev?.app?.licensing?.enabled === true;
  const lb = next?.app?.licensing?.enabled === true;
  if (!la && lb) {
    out.push(finding("LICENSING_ENABLED", "app.licensing.enabled", "app.licensing.enabled changed to true.",
      "Enabling licensing creates a new version that requires approval of the Marketplace listing, making it a major version upgrade.",
      [SOURCES.VERSIONS]));
  }
  const pa = providers(prev); const pb = providers(next);
  for (const k of uniqSorted([...pb.keys()].filter((x) => !pa.has(x)))) {
    out.push(finding("PROVIDER_ADDED", `providers.${k}`, `Provider ${k} was added.`, "Adding a provider is a major version upgrade.", [SOURCES.VERSIONS]));
  }
  for (const k of uniqSorted([...pa.keys()].filter((x) => !pb.has(x)))) {
    out.push(finding("PROVIDER_REMOVED", `providers.${k}`, `Provider ${k} was removed.`, "Removing a provider is a major version upgrade.", [SOURCES.VERSIONS]));
  }
  for (const k of uniqSorted([...pb.keys()].filter((x) => pa.has(x)))) {
    const ca = pa.get(k).clientId; const cb = pb.get(k).clientId;
    if (ca !== undefined && cb !== undefined && ca !== cb) {
      out.push(finding("PROVIDER_CLIENT_ID_CHANGED", `providers.${k}.clientId`, `Provider ${k} client ID changed.`, "Changing a provider client ID is a major version upgrade.", [SOURCES.VERSIONS]));
    }
  }
  const ra = remotes(prev); const rb = remotes(next);
  for (const k of uniqSorted([...rb.keys()].filter((x) => !ra.has(x)))) {
    out.push(finding("REMOTE_ADDED", `remotes.${k}`, `Remote ${k} was added.`, "In most cases, updating remote backends results in a new major version. Confirm with forge deploy --verbose.", [SOURCES.VERSIONS, SOURCES.REMOTES]));
  }
  for (const k of uniqSorted([...rb.keys()].filter((x) => ra.has(x)))) {
    if (ra.get(k).baseUrl !== rb.get(k).baseUrl) {
      out.push(finding("REMOTE_BASEURL_CHANGED", `remotes.${k}.baseUrl`, `Remote ${k} baseUrl changed from ${ra.get(k).baseUrl} to ${rb.get(k).baseUrl}.`, "In most cases, updating remote backends results in a new major version. Confirm with forge deploy --verbose.", [SOURCES.VERSIONS, SOURCES.REMOTES]));
    }
  }
  const wa = webTriggers(prev); const wb = webTriggers(next);
  for (const k of uniqSorted([...wb.keys()])) {
    if (!wb.get(k).dynamic) continue;
    const before = wa.get(k);
    if (!before || !before.dynamic) {
      out.push(finding("WEBTRIGGER_DYNAMIC_ADDED", `modules.webtrigger.${k}`,
        before ? `Web trigger ${k} changed from static to dynamic.` : `Dynamic web trigger ${k} was added.`,
        "Adding a new dynamic web trigger, or modifying a static web trigger to dynamic, is a major version upgrade.",
        [SOURCES.VERSIONS]));
    }
  }
}

function auditRuntime(next, out) {
  const rt = next?.app?.runtime?.name;
  if (typeof rt !== "string") return;
  if (rt === "sandbox") {
    out.push(finding("RUNTIME_SANDBOX_DEPRECATED", "app.runtime.name", "Runtime is the legacy sandbox runtime.",
      "The sandbox runtime was deprecated on February 28, 2025; deployments to staging and production that still use it are blocked with a manifest validation error. Migrate to a supported Node.js runtime.",
      [SOURCES.THREAD_SANDBOX, SOURCES.RUNTIME]));
  } else if (!SUPPORTED_RUNTIMES.includes(rt)) {
    out.push(finding("RUNTIME_UNSUPPORTED", "app.runtime.name", `Runtime ${rt} is not one of the values listed in the current manifest reference (${SUPPORTED_RUNTIMES.join(", ")}).`,
      "Check the Forge runtime reference before deploying.", [SOURCES.MANIFEST]));
  }
}

function connectModulesInfo(manifest) {
  const cm = manifest?.connectModules;
  const entries = moduleEntries(cm);
  return { present: isObj(cm) && entries.length > 0, entries };
}

function auditHybrid(next, out) {
  const { present, entries } = connectModulesInfo(next);
  if (!present) return { present: false, modules: [] };
  const mods = entries.map((e) => `${e.type}${e.key ? ":" + e.key : ""}`).sort();
  out.push(finding("CONNECT_MODULES_PRESENT", "connectModules",
    `Manifest still declares ${entries.length} Connect module(s): ${mods.join(", ")}.`,
    `The app is hybrid (Connect on Forge). Connect end of support is January 31, 2027, Connect modules stop working after Connect retirement, and Connect EOS banners shown in app UIs are the subject of community threads 100817 and 103279.`,
    [SOURCES.MANIFEST, SOURCES.MIGRATION_MODULE, SOURCES.CONNECT_RETIREMENT, SOURCES.THREAD_100817, SOURCES.THREAD_103279]));
  const declared = moduleEntries(next?.modules).some((m) => m.type === "connectToForgeMigration");
  if (!declared) {
    out.push(finding("CONNECT_MISSING_MIGRATION_DECLARATION", "modules.connectToForgeMigration",
      "No connectToForgeMigration module is declared.",
      "Without this declaration admins see the generic Connect end of support warning, with no app specific migration guide link or commitment status.",
      [SOURCES.MIGRATION_MODULE, SOURCES.THREAD_103279]));
  }
  const conn = next?.app?.connect;
  if (!isObj(conn) || typeof conn.key !== "string" || conn.key === "") {
    out.push(finding("CONNECT_APP_KEY_MISSING", "app.connect.key", "connectModules is present but app.connect.key is missing.",
      "app.connect is required when the manifest has connectModules, and app.connect.key cannot be changed in later production deployments.",
      [SOURCES.MANIFEST, SOURCES.HOW_TO_ADOPT]));
  }
  if (!isObj(conn) || typeof conn.remote !== "string" || conn.remote === "") {
    out.push(finding("CONNECT_APP_REMOTE_MISSING", "app.connect.remote", "connectModules is present but app.connect.remote is missing.",
      "app.connect.remote (the remotes entry holding the Connect app baseUrl) is required when the manifest has connectModules.",
      [SOURCES.MANIFEST]));
  }
  return { present: true, modules: mods };
}

const CONNECT_SCOPE_NOTES = Object.freeze({
  NONE: "Access app defined data; does not need to be declared.",
  READ: "View, browse and read information.",
  WRITE: "Create or edit content, but not delete.",
  DELETE: "Delete content.",
  PROJECT_ADMIN: "Administer a Jira project.",
  SPACE_ADMIN: "Administer a Confluence space.",
  ADMIN: "Administer the Jira site or the entire Confluence instance.",
  ACT_AS_USER: "Access content using the permissions of the user running the app.",
  ACCESS_EMAIL_ADDRESSES: "Get the email addresses of users.",
});

function hasOwnProtoKey(v) {
  if (v === null || typeof v !== "object") return false;
  if (!Array.isArray(v) && Object.getOwnPropertyNames(v).includes("__proto__")) return true;
  return Object.values(v).some((x) => hasOwnProtoKey(x));
}

// Fail closed on Connect descriptors the gate cannot read. A scopes string, a modules
// list, null or non-string scope entries, or a "__proto__" key would otherwise be
// skipped and let the Connect EOS audit exit 0 with scopes or modules missing.
function validateConnectDescriptor(descriptor) {
  if (!isObj(descriptor)) throw new GateInputError("Connect descriptor must be a JSON object");
  if (hasOwnProtoKey(descriptor)) throw new GateInputError("Connect descriptor contains a '__proto__' key");
  const scopes = descriptor.scopes;
  if (scopes !== undefined && scopes !== null) {
    if (!Array.isArray(scopes)) throw new GateInputError(`Connect descriptor scopes must be a list, got ${describeType(scopes)}`);
    scopes.forEach((sc, i) => {
      if (typeof sc !== "string" || sc.trim() === "") throw new GateInputError(`Connect descriptor scopes[${i}] must be a non-empty scope string, got ${describeType(sc)}`);
    });
  }
  const modules = descriptor.modules;
  if (modules !== undefined && modules !== null && !isObj(modules)) {
    throw new GateInputError(`Connect descriptor modules must be a mapping of module type to module list, got ${describeType(modules)}`);
  }
}

function auditConnectDescriptor(descriptor, manifest, out) {
  validateConnectDescriptor(descriptor);
  const result = { key: descriptor.key ?? null, baseUrl: descriptor.baseUrl ?? null, modules: [], unmapped_modules: [], scopes: [] };
  const descModules = moduleEntries(descriptor.modules);
  const { present, entries: cmEntries } = manifest ? connectModulesInfo(manifest) : { present: false, entries: [] };
  const normType = (t) => String(t).replace(/^(jira|confluence|connect-jira|connect-confluence):/i, '').toLowerCase();
  const cmKeys = new Set(cmEntries.map((e) => normType(e.type) + ':' + (e.key ?? '')));
  // Connect webhooks carry no key; match them by type when any Connect webhook remains.
  const cmTypesNoKey = new Set(cmEntries.filter((e) => e.key === null).map((e) => normType(e.type)));
  const forgeKeys = new Set(manifest ? moduleEntries(manifest.modules).filter((e) => e.key).map((e) => e.key) : []);
  if (!manifest) {
    out.push(finding("CONNECT_DESCRIPTOR_WITHOUT_MANIFEST", "connect",
      "A Connect descriptor was supplied without a Forge manifest to compare against.",
      "Connect end of support is January 31, 2027. Adopt a Forge manifest and migrate Connect modules to Forge modules.",
      [SOURCES.CONNECT_RETIREMENT, SOURCES.HOW_TO_ADOPT]));
  }
  for (const m of descModules) {
    const id = `${m.type}${m.key ? ":" + m.key : ""}`;
    result.modules.push(id);
    const stillConnect = m.key === null ? cmTypesNoKey.has(normType(m.type)) : cmKeys.has(normType(m.type) + ':' + m.key);
    const movedToForge = m.key !== null && forgeKeys.has(m.key);
    let state;
    if (!manifest) state = "connect_only";
    else if (movedToForge && !stillConnect) state = "migrated_to_forge";
    else if (stillConnect) state = "still_connect_module";
    else state = "missing_from_manifest";
    if (state !== "migrated_to_forge") {
      result.unmapped_modules.push(id);
      if (manifest) {
        out.push(finding("CONNECT_MODULE_UNMAPPED", `connectModules.${id}`,
          state === "still_connect_module"
            ? `Connect module ${id} is still declared under connectModules.`
            : `Connect module ${id} has no Forge module with the same key and is not under connectModules.`,
          "Connect modules that remain on Connect stop working after Connect retirement, and remaining Connect surface is what triggers Connect end of support messaging (threads 100817 and 103279). Migrate it to a Forge module or record a dated migration plan.",
          [SOURCES.MANIFEST, SOURCES.CONNECT_RETIREMENT, SOURCES.THREAD_100817, SOURCES.THREAD_103279], { state }));
      }
    }
  }
  result.modules.sort(); result.unmapped_modules.sort();
  const manifestScopes = manifest ? extractScopes(manifest) : new Map();
  const manifestScopeLower = new Set([...manifestScopes.keys()].map((s) => s.toLowerCase()));
  const cmScopes = new Set(asArray(manifest?.connectModules?.["connect-jira:lifecycle"] ? [] : []).map(String));
  void cmScopes;
  for (const raw of asArray(descriptor.scopes)) {
    if (typeof raw !== "string") continue;
    const s = raw.toUpperCase();
    result.scopes.push(s);
    if (CONNECT_SCOPE_NOTES[s]) {
      out.push(finding("CONNECT_SCOPE_LEGACY", `connect.scopes:${s}`,
        `Connect scope ${s}: ${CONNECT_SCOPE_NOTES[s]}`,
        "This is a legacy Connect scope. Forge uses OAuth 2.0 scopes; legacy Connect scopes may appear in permissions.scopes when inserted by @atlassian/connect-to-forge, and can be listed alongside OAuth 2.0 scopes during incremental adoption. Confirm the Forge OAuth 2.0 scopes your migrated code needs.",
        [SOURCES.CONNECT_SCOPES_JIRA, SOURCES.PERMISSIONS]));
    }
    if (manifest && !manifestScopeLower.has(s.toLowerCase())) {
      out.push(finding("CONNECT_SCOPE_NOT_DECLARED", `connect.scopes:${s}`,
        `Connect scope ${s} is not declared in the Forge manifest permissions.scopes.`,
        "The connect-to-forge conversion moves Connect scopes into the manifest. Check that the converted manifest kept every scope the Connect app relies on.",
        [SOURCES.HOW_TO_ADOPT, SOURCES.PERMISSIONS]));
    }
  }
  result.scopes.sort();
  const authType = typeof descriptor.authentication?.type === "string" ? descriptor.authentication.type.toLowerCase() : "jwt";
  const lifecycle = isObj(descriptor.lifecycle) ? Object.keys(descriptor.lifecycle).sort() : [];
  if (authType === "jwt") {
    out.push(finding("CONNECT_JWT_AUTH", "connect.authentication.type",
      `Connect descriptor uses JWT authentication${lifecycle.length ? ` with lifecycle callbacks (${lifecycle.join(", ")})` : ""}${typeof descriptor.baseUrl === "string" ? ` on external host ${descriptor.baseUrl}` : ""}.`,
      "Connect signs requests to the app with JWT. Forge remote migration hooks use Forge Invocation Tokens (FIT) instead of JWT, so remote endpoints that validate JWT need a FIT validation path. Once registered with Forge, the enabled and disabled Connect lifecycle events are no longer sent.",
      [SOURCES.CONNECT_DESCRIPTOR, SOURCES.LIMITATIONS]));
  }
  if (typeof descriptor.baseUrl === "string" && !/^https:\/\//i.test(descriptor.baseUrl)) {
    out.push(finding("CONNECT_BASEURL_INSECURE", "connect.baseUrl", `Connect baseUrl ${descriptor.baseUrl} does not start with https://.`,
      "The Connect baseUrl must start with https:// so all data is sent securely.", [SOURCES.CONNECT_DESCRIPTOR]));
  }
  if (manifest) {
    const remoteKey = manifest?.app?.connect?.remote;
    const r = typeof remoteKey === "string" ? remotes(manifest).get(remoteKey) : undefined;
    if (r && typeof descriptor.baseUrl === "string" && typeof r.baseUrl === "string" && r.baseUrl.replace(/\/$/, "") !== descriptor.baseUrl.replace(/\/$/, "")) {
      out.push(finding("CONNECT_REMOTE_BASEURL_MISMATCH", `remotes.${remoteKey}.baseUrl`,
        `Forge connect remote baseUrl ${r.baseUrl} differs from Connect descriptor baseUrl ${descriptor.baseUrl}.`,
        "app.connect.remote should point at the remotes entry that holds the Connect app baseUrl.", [SOURCES.MANIFEST]));
    }
    const paidConnect = descriptor.enableLicensing === true;
    const paidForge = manifest?.app?.licensing?.enabled === true;
    if (paidConnect !== paidForge) {
      out.push(finding("CONNECT_LICENSING_MISMATCH", "app.licensing.enabled",
        `Connect enableLicensing is ${paidConnect} but Forge app.licensing.enabled is ${paidForge}.`,
        "When registering an existing Connect app on Forge, licensing must stay consistent: a paid Connect app must be replaced by a paid Forge app, and an unpaid Connect app by an unpaid Forge app.",
        [SOURCES.LIMITATIONS]));
    }
  }
  void present;
  return result;
}

// ---------- exceptions ----------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function validDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function normalizeNow(now) {
  if (now === undefined || now === null) return new Date().toISOString().slice(0, 10);
  if (now instanceof Date) return now.toISOString().slice(0, 10);
  if (!validDate(now)) throw new GateInputError(`--now must be a valid date in YYYY-MM-DD format, got: ${now}`);
  return now;
}

export function applyExceptions(findings, exceptions, today) {
  const active = [];
  const suppressed = [];
  const exceptionReport = [];
  const list = exceptions === undefined || exceptions === null ? [] : Array.isArray(exceptions) ? exceptions : exceptions.exceptions;
  if (!Array.isArray(list)) throw new GateInputError("exceptions file must be a JSON array or an object with an 'exceptions' array");
  const used = new Set();
  const problems = [];
  list.forEach((ex, idx) => {
    const label = `exceptions[${idx}]`;
    if (!isObj(ex)) { problems.push({ idx, reason: `${label} is not an object` }); return; }
    const missing = ["rule_id", "approved_by", "until"].filter((k) => typeof ex[k] !== "string" || ex[k].trim() === "");
    if (missing.length) { problems.push({ idx, ex, reason: `${label} missing required field(s): ${missing.join(", ")}` }); return; }
    if (!RULES[ex.rule_id]) { problems.push({ idx, ex, reason: `${label} has unknown rule_id '${ex.rule_id}'` }); return; }
    if (!validDate(ex.until)) { problems.push({ idx, ex, reason: `${label} has invalid until '${ex.until}' (expected YYYY-MM-DD)` }); return; }
    if (ex.until < today) { problems.push({ idx, ex, reason: `${label} (${ex.rule_id}) expired on ${ex.until}; today is ${today}`, expired: true }); return; }
    exceptionReport.push({ index: idx, rule_id: ex.rule_id, target: ex.target ?? "*", approved_by: ex.approved_by, until: ex.until, reason: ex.reason ?? null, status: "valid", matched: 0 });
  });
  for (const f of findings) {
    let hit = null;
    for (const rep of exceptionReport) {
      const ex = list[rep.index];
      const target = ex.target ?? "*";
      if (ex.rule_id === f.rule_id && (target === "*" || target === f.target)) { hit = rep; break; }
    }
    if (hit) { hit.matched++; used.add(hit.index); suppressed.push({ ...f, suppressed_by: { approved_by: hit.approved_by, until: hit.until, reason: hit.reason } }); }
    else active.push(f);
  }
  for (const p of problems) {
    active.push(finding(p.expired ? "EXCEPTION_EXPIRED" : "EXCEPTION_INVALID", `exceptions[${p.idx}]`, p.reason,
      "Exceptions must carry approved_by and an unexpired until date (YYYY-MM-DD). Invalid or expired exceptions never suppress findings.", []));
    exceptionReport.push({ index: p.idx, rule_id: p.ex?.rule_id ?? null, target: p.ex?.target ?? null, approved_by: p.ex?.approved_by ?? null, until: p.ex?.until ?? null, reason: p.ex?.reason ?? null, status: p.expired ? "expired" : "invalid", matched: 0 });
  }
  exceptionReport.sort((a, b) => a.index - b.index);
  return { active, suppressed, exceptionReport };
}

// ---------- main ----------

function sortFindings(list) {
  return [...list].sort((a, b) =>
    (SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]) ||
    a.rule_id.localeCompare(b.rule_id) ||
    String(a.target).localeCompare(String(b.target)));
}

/**
 * Analyze a Forge manifest (optionally against a previous manifest and/or a Connect descriptor).
 * @param {object} opts
 * @param {object} opts.manifest parsed manifest.yml (required)
 * @param {object|null} [opts.prevManifest] parsed previous manifest.yml
 * @param {object|null} [opts.connectDescriptor] parsed atlassian-connect.json
 * @param {Array|object|null} [opts.exceptions] expiring exceptions
 * @param {string|Date} [opts.now] YYYY-MM-DD used to evaluate exception expiry (default: today UTC)
 * @returns {object} report (without elapsed_ms, which the caller adds)
 */
export function analyzeForgeUpgrade({ manifest, prevManifest = null, connectDescriptor, exceptions = null, now } = {}) {
  // A supplied descriptor (including explicit null) is distinct from an omitted one.
  // The default used to be null, which made a supplied JSON null look absent and skipped the audit.
  const connectSupplied = connectDescriptor !== undefined;
  if (!connectSupplied && !isObj(manifest)) throw new GateInputError("manifest must be a YAML mapping");
  if (connectSupplied && !isObj(connectDescriptor)) throw new GateInputError("Connect descriptor must be a JSON object");
  if (manifest !== null && manifest !== undefined && !isObj(manifest)) throw new GateInputError("manifest must be a YAML mapping");
  if (prevManifest !== null && prevManifest !== undefined && !isObj(prevManifest)) throw new GateInputError("previous manifest must be a YAML mapping");
  if (isObj(manifest)) { validateScopes(manifest, "manifest:"); validateEgress(manifest, "manifest:"); }
  if (isObj(prevManifest)) { validateScopes(prevManifest, "previous manifest:"); validateEgress(prevManifest, "previous manifest:"); }
  const today = normalizeNow(now);
  const findings = [];
  let scopeDiff = null; let egressDiff = null; let contentDiff = null;
  if (isObj(manifest)) {
    if (isObj(prevManifest)) {
      scopeDiff = diffScopes(prevManifest, manifest, findings);
      egressDiff = diffEgress(prevManifest, manifest, findings);
      contentDiff = diffContent(prevManifest, manifest, findings);
      diffAppLevel(prevManifest, manifest, findings);
    }
    auditContentUnsafe(manifest, findings);
    auditRuntime(manifest, findings);
  }
  const hybrid = isObj(manifest) ? auditHybrid(manifest, findings) : { present: false, modules: [] };
  const connect = connectSupplied ? auditConnectDescriptor(connectDescriptor, isObj(manifest) ? manifest : null, findings) : null;
  const { active, suppressed, exceptionReport } = applyExceptions(findings, exceptions, today);
  const sorted = sortFindings(active);
  const blockers = sorted.filter((f) => f.severity === "blocker");
  const exit_code = blockers.length > 0 ? 2 : 0;
  return {
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    evaluated_on: today,
    mode: { diff: isObj(prevManifest), connect_audit: connectSupplied, manifest: isObj(manifest) },
    status: exit_code === 2 ? "blocked" : sorted.length > 0 ? "review" : "clean",
    exit_code,
    summary: {
      blockers: blockers.length,
      review: sorted.filter((f) => f.severity === "review").length,
      info: sorted.filter((f) => f.severity === "info").length,
      suppressed: suppressed.length,
      major_version_admin_approval_risk: blockers.some((f) => !f.rule_id.startsWith("CONNECT_") && !f.rule_id.startsWith("EXCEPTION_") && f.rule_id !== "RUNTIME_SANDBOX_DEPRECATED"),
      connect_eos_blocker: blockers.some((f) => f.rule_id.startsWith("CONNECT_")),
    },
    scope_diff: scopeDiff,
    egress_diff: egressDiff,
    content_diff: contentDiff,
    hybrid,
    connect,
    findings: sorted,
    suppressed: sortFindings(suppressed),
    exceptions: exceptionReport,
  };
}
