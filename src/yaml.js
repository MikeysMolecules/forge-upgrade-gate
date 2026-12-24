// Minimal deterministic YAML 1.1-subset parser for Atlassian Forge manifest.yml files.
// Supports: nested block maps, block sequences of scalars/maps/sequences, inline flow
// sequences [a, b] and flow maps {a: b}, single/double quoted strings, comments,
// booleans, null, integers, floats, and literal/folded block scalars (| and >).
// Anchors, aliases, tags, multiple documents and tab indentation are rejected with a
// YamlParseError carrying the 1-based line number. Zero dependencies.

export class YamlParseError extends Error {
  constructor(message, line) {
    super(line ? `YAML parse error at line ${line}: ${message}` : `YAML parse error: ${message}`);
    this.name = "YamlParseError";
    this.line = line ?? null;
  }
}

function stripComment(s, lineNo) {
  let quote = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote === '"') {
      if (c === "\\") { i++; continue; }
      if (c === '"') quote = null;
      continue;
    }
    if (quote === "'") {
      if (c === "'" && s[i + 1] === "'") { i++; continue; }
      if (c === "'") quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      if (i === 0 || /[\s\[\{,:]/.test(s[i - 1])) quote = c;
      continue;
    }
    if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
  }
  if (quote) throw new YamlParseError("unterminated quoted string", lineNo);
  return s;
}

function splitKey(s) {
  // Return index of the ':' that separates a mapping key from its value, or -1.
  let quote = null;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote === '"') { if (c === "\\") { i++; continue; } if (c === '"') quote = null; continue; }
    if (quote === "'") { if (c === "'" && s[i + 1] === "'") { i++; continue; } if (c === "'") quote = null; continue; }
    if ((c === '"' || c === "'") && (i === 0 || /[\s\[\{,:]/.test(s[i - 1]))) { quote = c; continue; }
    if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") depth--;
    else if (c === ":" && depth === 0 && (i + 1 === s.length || /\s/.test(s[i + 1]))) return i;
  }
  return -1;
}

function parseDoubleQuoted(s, lineNo) {
  let out = "";
  for (let i = 1; i < s.length - 1; i++) {
    const c = s[i];
    if (c !== "\\") { out += c; continue; }
    const n = s[++i];
    switch (n) {
      case "n": out += "\n"; break;
      case "t": out += "\t"; break;
      case "r": out += "\r"; break;
      case "0": out += "\0"; break;
      case '"': out += '"'; break;
      case "\\": out += "\\"; break;
      case "/": out += "/"; break;
      case " ": out += " "; break;
      case "x": out += String.fromCharCode(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; break;
      case "u": out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; break;
      default: throw new YamlParseError(`unsupported escape \\${n} in double quoted string`, lineNo);
    }
  }
  return out;
}

function parseScalar(raw, lineNo) {
  const s = raw.trim();
  if (s === "") return null;
  if (s[0] === '"' ) {
    if (s.length < 2 || s[s.length - 1] !== '"') throw new YamlParseError("unterminated double quoted string", lineNo);
    return parseDoubleQuoted(s, lineNo);
  }
  if (s[0] === "'") {
    if (s.length < 2 || s[s.length - 1] !== "'") throw new YamlParseError("unterminated single quoted string", lineNo);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s[0] === "&" || s[0] === "*" || s[0] === "!") throw new YamlParseError(`anchors, aliases and tags are not supported (${s})`, lineNo);
  if (s === "~" || s === "null" || s === "Null" || s === "NULL") return null;
  if (/^(true|True|TRUE)$/.test(s)) return true;
  if (/^(false|False|FALSE)$/.test(s)) return false;
  if (/^[-+]?\d+$/.test(s)) return Number(s);
  if (/^[-+]?(\d+\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(s)) return Number(s);
  return s;
}

// Flow collections: [a, b] and {a: b, c: [d]}
function parseFlow(s, lineNo) {
  let i = 0;
  const skip = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  function readQuoted() {
    const q = s[i];
    let j = i + 1;
    while (j < s.length) {
      if (q === '"' && s[j] === "\\") { j += 2; continue; }
      if (q === "'" && s[j] === "'" && s[j + 1] === "'") { j += 2; continue; }
      if (s[j] === q) break;
      j++;
    }
    if (j >= s.length) throw new YamlParseError("unterminated quoted string in flow collection", lineNo);
    const raw = s.slice(i, j + 1);
    i = j + 1;
    return parseScalar(raw, lineNo);
  }
  function readPlain(stops) {
    let j = i;
    let quote = null;
    let depth = 0;
    while (j < s.length) {
      const c = s[j];
      if (depth === 0 && stops.includes(c)) break;
      if (c === "[" || c === "{") depth++;
      if (c === "]" || c === "}") depth--;
      j++;
    }
    const raw = s.slice(i, j).trim();
    i = j;
    return raw;
  }
  function value() {
    skip();
    if (s[i] === "[") return seq();
    if (s[i] === "{") return map();
    if (s[i] === '"' || s[i] === "'") return readQuoted();
    return parseScalar(readPlain([",", "]", "}"]), lineNo);
  }
  function seq() {
    i++; // [
    const out = [];
    skip();
    if (s[i] === "]") { i++; return out; }
    for (;;) {
      out.push(value());
      skip();
      if (s[i] === ",") { i++; skip(); if (s[i] === "]") { i++; return out; } continue; }
      if (s[i] === "]") { i++; return out; }
      throw new YamlParseError("expected ',' or ']' in flow sequence", lineNo);
    }
  }
  function map() {
    i++; // {
    const out = {};
    skip();
    if (s[i] === "}") { i++; return out; }
    for (;;) {
      skip();
      let key;
      if (s[i] === '"' || s[i] === "'") key = String(readQuoted());
      else key = readPlain([":", ",", "}"]);
      skip();
      let v = null;
      if (s[i] === ":") { i++; v = value(); }
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new YamlParseError(`duplicate key '${key}'`, lineNo);
      out[key] = v;
      skip();
      if (s[i] === ",") { i++; skip(); if (s[i] === "}") { i++; return out; } continue; }
      if (s[i] === "}") { i++; return out; }
      throw new YamlParseError("expected ',' or '}' in flow mapping", lineNo);
    }
  }
  const result = value();
  skip();
  if (i !== s.length) throw new YamlParseError(`unexpected text after flow collection: ${s.slice(i)}`, lineNo);
  return result;
}

class Parser {
  constructor(text) {
    const rawLines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
    this.lines = [];
    let docMarkers = 0;
    rawLines.forEach((raw, idx) => {
      const lineNo = idx + 1;
      const lead = raw.match(/^[ \t]*/)[0];
      if (lead.includes("\t")) throw new YamlParseError("tab characters are not allowed for indentation", lineNo);
      const body = raw.slice(lead.length);
      if (/^---\s*$/.test(body) ) { docMarkers++; if (docMarkers > 1) throw new YamlParseError("multiple documents are not supported", lineNo); return; }
      if (/^\.\.\.\s*$/.test(body)) return;
      if (body.trim() === "" && !lead) { this.lines.push({ indent: lead.length, text: "", lineNo, blank: true, raw }); return; }
      const stripped = stripComment(body, lineNo).replace(/\s+$/, "");
      if (stripped === "") { this.lines.push({ indent: lead.length, text: "", lineNo, blank: true, raw }); return; }
      this.lines.push({ indent: lead.length, text: stripped, lineNo, blank: false, raw });
    });
    this.pos = 0;
  }
  peek() {
    while (this.pos < this.lines.length && this.lines[this.pos].blank) this.pos++;
    return this.pos < this.lines.length ? this.lines[this.pos] : null;
  }
  blockScalar(indicator, parentIndent, keyLineNo) {
    const style = indicator[0];
    const chomp = indicator.includes("-") ? "strip" : indicator.includes("+") ? "keep" : "clip";
    const collected = [];
    let blockIndent = null;
    while (this.pos < this.lines.length) {
      const ln = this.lines[this.pos];
      const rawIndent = (ln.raw.match(/^ */) || [""])[0].length;
      if (ln.raw.trim() === "") { collected.push(""); this.pos++; continue; }
      if (rawIndent <= parentIndent) break;
      if (blockIndent === null) blockIndent = rawIndent;
      if (rawIndent < blockIndent) break;
      collected.push(ln.raw.slice(blockIndent));
      this.pos++;
    }
    while (collected.length && collected[collected.length - 1] === "") collected.pop();
    let text;
    if (style === "|") text = collected.join("\n");
    else {
      text = "";
      for (let k = 0; k < collected.length; k++) {
        const cur = collected[k];
        if (k === 0) { text = cur; continue; }
        const prev = collected[k - 1];
        if (cur === "" ) text += "\n";
        else if (prev === "") text += cur;
        else if (/^\s/.test(cur) || /^\s/.test(prev)) text += "\n" + cur;
        else text += " " + cur;
      }
    }
    if (chomp !== "strip" && collected.length) text += "\n";
    if (chomp === "keep") { /* trailing blanks already dropped; acceptable for manifests */ }
    void keyLineNo;
    return text;
  }
  parseValueAfterKey(rest, indent, lineNo) {
    if (rest === "") {
      const nxt = this.peek();
      if (nxt && nxt.indent > indent) return this.parseNode(nxt.indent);
      if (nxt && nxt.indent === indent && (nxt.text === "-" || nxt.text.startsWith("- "))) return this.parseNode(indent);
      return null;
    }
    if (/^[|>][+-]?$/.test(rest)) return this.blockScalar(rest, indent, lineNo);
    if (rest[0] === "[" || rest[0] === "{") return parseFlow(rest, lineNo);
    return parseScalar(rest, lineNo);
  }
  parseNode(indent) {
    const ln = this.peek();
    if (!ln) return null;
    if (ln.text === "-" || ln.text.startsWith("- ")) return this.parseSeq(indent);
    return this.parseMap(indent);
  }
  parseSeq(indent) {
    const out = [];
    for (;;) {
      const ln = this.peek();
      if (!ln || ln.indent < indent) break;
      if (ln.indent > indent) throw new YamlParseError("unexpected indentation in sequence", ln.lineNo);
      if (!(ln.text === "-" || ln.text.startsWith("- "))) break;
      this.pos++;
      const rest = ln.text === "-" ? "" : ln.text.slice(2).trim();
      if (rest === "") {
        const nxt = this.peek();
        out.push(nxt && nxt.indent > indent ? this.parseNode(nxt.indent) : null);
        continue;
      }
      const k = splitKey(rest);
      const isMapStart = k !== -1 && rest[0] !== "[" && rest[0] !== "{";
      if (isMapStart) {
        // Sequence item that is a map; rewrite as a virtual map line at column indent+2.
        const col = ln.indent + (ln.text.length - ln.text.slice(1).trimStart().length) + 0;
        const itemIndent = indent + 2 + (rest.length - rest.trimStart().length) - 0;
        void col;
        const virtual = { indent: itemIndent, text: rest, lineNo: ln.lineNo, blank: false, raw: " ".repeat(itemIndent) + rest };
        this.lines.splice(this.pos, 0, virtual);
        out.push(this.parseMap(itemIndent));
        continue;
      }
      if (rest[0] === "[" || rest[0] === "{") { out.push(parseFlow(rest, ln.lineNo)); continue; }
      if (/^[|>][+-]?$/.test(rest)) { out.push(this.blockScalar(rest, indent, ln.lineNo)); continue; }
      out.push(parseScalar(rest, ln.lineNo));
      const nxt = this.peek();
      if (nxt && nxt.indent > indent) throw new YamlParseError("unexpected nested content after scalar sequence item", nxt.lineNo);
    }
    return out;
  }
  parseMap(indent) {
    const out = {};
    for (;;) {
      const ln = this.peek();
      if (!ln || ln.indent < indent) break;
      if (ln.indent > indent) throw new YamlParseError("unexpected indentation", ln.lineNo);
      if (ln.text === "-" || ln.text.startsWith("- ")) break;
      this.pos++;
      const k = splitKey(ln.text);
      if (k === -1) throw new YamlParseError(`expected 'key: value' mapping entry, got: ${ln.text}`, ln.lineNo);
      let key = ln.text.slice(0, k).trim();
      if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = String(parseScalar(key, ln.lineNo));
      if (key === "") throw new YamlParseError("empty mapping key", ln.lineNo);
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new YamlParseError(`duplicate key '${key}'`, ln.lineNo);
      const rest = ln.text.slice(k + 1).trim();
      out[key] = this.parseValueAfterKey(rest, indent, ln.lineNo);
    }
    return out;
  }
}

export function parseYaml(text) {
  if (typeof text !== "string") throw new YamlParseError("input must be a string");
  const p = new Parser(text);
  const first = p.peek();
  if (!first) return null;
  const result = p.parseNode(first.indent);
  const extra = p.peek();
  if (extra) throw new YamlParseError(`unexpected content: ${extra.text}`, extra.lineNo);
  return result;
}
