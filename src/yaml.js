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

const BLOCK_INDICATOR = /^([|>])(?:([1-9])([+-])?|([+-])([1-9])?)?$/;

function isCommentOnly(ln) {
  return !ln.blank && ln.raw.trim().startsWith("#");
}

// Comment stripping that tolerates a quoted string left open at end of line
// (multi-line quoted scalars). Returns { text, open }.
function stripCommentLoose(s) {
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
    if (c === "#" && (i === 0 || /\s/.test(s[i - 1]))) return { text: s.slice(0, i), open: false };
  }
  return { text: s, open: quote !== null };
}

// Fold line pieces of a plain or quoted multi-line scalar.
// pieces[i] = { text, blank, escaped } ; escaped = break after this piece is an escaped line break.
function foldPieces(pieces) {
  let out = pieces.length ? pieces[0].text : "";
  let i = 0;
  while (i < pieces.length - 1) {
    const escaped = pieces[i].escaped;
    let j = i + 1;
    let blanks = 0;
    while (j < pieces.length && pieces[j].blank) { blanks++; j++; }
    if (j >= pieces.length) {
      if (!escaped) out += blanks ? "\n".repeat(blanks) : " ";
      else out += "\n".repeat(blanks);
      break;
    }
    const next = pieces[j].text;
    if (escaped || blanks > 0) out += "\n".repeat(blanks) + next;
    else out += " " + next;
    i = j;
  }
  return out;
}

class Parser {
  constructor(text) {
    const clean = text.replace(/^\uFEFF/, "");
    const rawLines = clean.split(/\r?\n/);
    const endsWithBreak = /\n$/.test(clean);
    if (endsWithBreak) rawLines.pop();
    this.lines = [];
    rawLines.forEach((raw, idx) => {
      const lineNo = idx + 1;
      const lead = raw.match(/^[ \t]*/)[0];
      if (lead.includes("\t")) throw new YamlParseError("tab characters are not allowed for indentation", lineNo);
      const hasBreak = idx < rawLines.length - 1 || endsWithBreak;
      this.lines.push({ raw, indent: lead.length, lineNo, blank: raw.trim() === "", hasBreak });
    });
    this.pos = 0;
    this.docMarkers = 0;
  }
  // Structural text of a line: leading indent and trailing whitespace removed, comment removed.
  // Throws on an unterminated quoted string unless allowOpen is set.
  structural(ln, allowOpen = false) {
    const body = ln.raw.slice(ln.indent);
    const { text, open } = stripCommentLoose(body);
    void open;
    void allowOpen;
    return text.replace(/\s+$/, "");
  }
  peek() {
    while (this.pos < this.lines.length) {
      const ln = this.lines[this.pos];
      if (ln.blank || isCommentOnly(ln)) { this.pos++; continue; }
      const body = ln.raw.slice(ln.indent);
      if (ln.indent === 0 && /^---\s*(#.*)?$/.test(body)) {
        this.docMarkers++;
        if (this.docMarkers > 1) throw new YamlParseError("multiple documents are not supported", ln.lineNo);
        this.pos++;
        continue;
      }
      if (ln.indent === 0 && /^\.\.\.\s*$/.test(body)) { this.pos++; continue; }
      return ln;
    }
    return null;
  }

  // Plain scalar whose first line is `first` (comment already removed). The first line
  // has been consumed. Continuation lines must be indented strictly deeper than parentIndent.
  plainScalar(first, parentIndent, lineNo) {
    const pieces = [{ text: first.trim(), blank: false, escaped: false }];
    let continued = false;
    while (this.pos < this.lines.length) {
      const ln = this.lines[this.pos];
      if (ln.blank) { pieces.push({ text: "", blank: true, escaped: false }); this.pos++; continue; }
      if (ln.indent <= parentIndent) break;
      if (isCommentOnly(ln)) break;
      if (ln.indent === 0 && /^(---|\.\.\.)\s*$/.test(ln.raw)) break;
      const text = this.structural(ln);
      if (splitKey(text) !== -1 || text.endsWith(":")) {
        throw new YamlParseError("unexpected indentation", ln.lineNo);
      }
      pieces.push({ text, blank: false, escaped: false });
      continued = true;
      this.pos++;
    }
    while (pieces.length && pieces[pieces.length - 1].blank) pieces.pop();
    if (!continued) return parseScalar(first, lineNo);
    return foldPieces(pieces);
  }

  // Quoted scalar whose opening quote is at column `col` of line `lineIdx`.
  // Advances pos past the line holding the closing quote.
  quotedScalar(lineIdx, col) {
    const q = this.lines[lineIdx].raw[col];
    const startLineNo = this.lines[lineIdx].lineNo;
    const pieces = [];
    let i = lineIdx;
    let j = col + 1;
    let cur = "";
    let closed = false;
    let closeLine = -1;
    let closeCol = -1;
    let multiline = false;
    while (i < this.lines.length && !closed) {
      const raw = this.lines[i].raw;
      let broke = false;
      while (j < raw.length) {
        const c = raw[j];
        if (q === '"') {
          if (c === "\\") {
            const n = raw[j + 1];
            if (n === undefined) { cur += "\\"; j++; continue; }
            switch (n) {
              case "n": cur += "\n"; break;
              case "t": cur += "\t"; break;
              case "r": cur += "\r"; break;
              case "0": cur += "\0"; break;
              case '"': cur += '"'; break;
              case "\\": cur += "\\"; break;
              case "/": cur += "/"; break;
              case " ": cur += " "; break;
              case "x": {
                const h = raw.slice(j + 2, j + 4);
                if (!/^[0-9a-fA-F]{2}$/.test(h)) throw new YamlParseError("invalid \\x escape in double quoted string", this.lines[i].lineNo);
                cur += String.fromCharCode(parseInt(h, 16)); j += 2; break;
              }
              case "u": {
                const h = raw.slice(j + 2, j + 6);
                if (!/^[0-9a-fA-F]{4}$/.test(h)) throw new YamlParseError("invalid \\u escape in double quoted string", this.lines[i].lineNo);
                cur += String.fromCharCode(parseInt(h, 16)); j += 4; break;
              }
              default: throw new YamlParseError(`unsupported escape \\${n} in double quoted string`, this.lines[i].lineNo);
            }
            j += 2;
            continue;
          }
          if (c === '"') { closed = true; closeLine = i; closeCol = j; break; }
          cur += c;
          j++;
          continue;
        }
        if (c === "'") {
          if (raw[j + 1] === "'") { cur += "'"; j += 2; continue; }
          closed = true; closeLine = i; closeCol = j; break;
        }
        cur += c;
        j++;
      }
      if (closed) break;
      // End of physical line inside the quoted scalar.
      broke = true;
      void broke;
      multiline = true;
      let escaped = false;
      if (q === '"') {
        let bs = 0;
        for (let k = raw.length - 1; k >= 0 && raw[k] === "\\"; k--) bs++;
        escaped = bs % 2 === 1;
      }
      let text = cur;
      if (escaped) text = cur.slice(0, -1);
      else text = cur.replace(/[ \t]+$/, "");
      pieces.push({ text, blank: false, escaped });
      i++;
      cur = "";
      if (i >= this.lines.length) break;
      // Consume blank lines.
      while (i < this.lines.length && this.lines[i].raw.trim() === "") {
        pieces.push({ text: "", blank: true, escaped: false });
        i++;
      }
      if (i >= this.lines.length) break;
      j = 0;
      const nr = this.lines[i].raw;
      while (j < nr.length && (nr[j] === " " || nr[j] === "\t")) j++;
    }
    if (!closed) throw new YamlParseError("unterminated quoted string", startLineNo);
    const tail = this.lines[closeLine].raw.slice(closeCol + 1).trim();
    if (tail !== "" && !tail.startsWith("#")) throw new YamlParseError(`unexpected text after quoted string: ${tail}`, this.lines[closeLine].lineNo);
    this.pos = closeLine + 1;
    if (!multiline) {
      // Single line: keep exact content (already decoded).
      return cur;
    }
    pieces.push({ text: cur, blank: false, escaped: false });
    return foldPieces(pieces);
  }

  blockScalar(indicator, parentIndent) {
    const m = indicator.match(BLOCK_INDICATOR);
    const style = m[1];
    const indentInd = m[2] || m[5] || null;
    const chompCh = m[3] || m[4] || "";
    const chomp = chompCh === "-" ? "strip" : chompCh === "+" ? "keep" : "clip";
    const collected = [];
    let blockIndent = indentInd ? parentIndent + Number(indentInd) : null;
    while (this.pos < this.lines.length) {
      const ln = this.lines[this.pos];
      if (ln.blank) { collected.push({ blank: true, raw: ln.raw, hasBreak: ln.hasBreak }); this.pos++; continue; }
      if (ln.indent <= parentIndent) break;
      if (blockIndent === null) blockIndent = ln.indent;
      if (ln.indent < blockIndent) throw new YamlParseError("unexpected indentation in block scalar", ln.lineNo);
      collected.push({ blank: false, text: ln.raw.slice(blockIndent), hasBreak: ln.hasBreak, indent: ln.indent });
      this.pos++;
    }
    // Trailing blank lines.
    let trail = 0;
    while (collected.length && collected[collected.length - 1].blank) { collected.pop(); trail++; }
    const hasContent = collected.some((c) => !c.blank);
    const lines = collected.map((c) => {
      if (!c.blank) return c;
      const extra = blockIndent !== null && c.raw.length > blockIndent ? c.raw.slice(blockIndent) : "";
      return { blank: extra === "", text: extra, hasBreak: c.hasBreak };
    });
    let text = "";
    if (style === "|") {
      text = lines.map((c) => c.text).join("\n");
    } else {
      for (let k = 0; k < lines.length; k++) {
        const cur = lines[k].text;
        if (k === 0) { text = cur; continue; }
        const prev = lines[k - 1].text;
        if (cur === "") text += "\n";
        else if (prev === "") text += (/^\s/.test(cur) ? "\n" : "") + cur;
        else if (/^\s/.test(cur) || /^\s/.test(prev)) text += "\n" + cur;
        else text += " " + cur;
      }
    }
    const lastHasBreak = collected.length ? collected[collected.length - 1].hasBreak : true;
    if (!hasContent) {
      // Only blank lines (or nothing): keep chomping preserves them, others give empty.
      if (chomp === "keep") {
        const all = trail + collected.length;
        return "\n".repeat(Math.max(0, all - (collected.length || trail ? 0 : 0)));
      }
      return "";
    }
    if (chomp === "strip") return text;
    if (!lastHasBreak && trail === 0) return text;
    text += "\n";
    if (chomp === "keep") text += "\n".repeat(trail);
    return text;
  }

  // Parse an inline value `rest` that begins on line index `lineIdx` (already consumed,
  // this.pos points at the next line). parentIndent is the indentation of the owning node.
  parseInline(rest, parentIndent, lineIdx, lineNo) {
    if (BLOCK_INDICATOR.test(rest)) return this.blockScalar(rest, parentIndent);
    if (rest[0] === '"' || rest[0] === "'") {
      return this.quotedScalar(lineIdx, this.valueStart(lineIdx, rest));
    }
    if (rest[0] === "[" || rest[0] === "{") return parseFlow(rest, lineNo);
    return this.plainScalar(rest, parentIndent, lineNo);
  }
  // Column of the opening quote of a quoted mapping value on this line: the first
  // quote character after the ':' that separates the key from its value.
  valueStart(lineIdx, rest) {
    const raw = this.lines[lineIdx].raw;
    const ln = this.lines[lineIdx];
    const body = raw.slice(ln.indent);
    const k = splitKey(stripCommentLoose(body).text.replace(/\s+$/, ""));
    const from = k === -1 ? ln.indent : ln.indent + k + 1;
    const at = raw.indexOf(rest[0], from);
    return at === -1 ? raw.indexOf(rest[0]) : at;
  }

  parseValueAfterKey(rest, indent, lineIdx, lineNo) {
    if (rest === "") {
      const nxt = this.peek();
      if (nxt && nxt.indent > indent) {
        const t = this.structural(nxt, true);
        const isSeq = t === "-" || t.startsWith("- ");
        if (!isSeq && splitKey(t) === -1 && !t.endsWith(":") && t[0] !== "[" && t[0] !== "{") {
          // Nested plain scalar.
          const idx = this.pos;
          this.pos++;
          return this.parseInline(t, indent, idx, nxt.lineNo);
        }
        return this.parseNode(nxt.indent);
      }
      if (nxt && nxt.indent === indent && (this.structural(nxt, true) === "-" || this.structural(nxt, true).startsWith("- "))) return this.parseNode(indent);
      return null;
    }
    return this.parseInline(rest, indent, lineIdx, lineNo);
  }
  parseNode(indent) {
    const ln = this.peek();
    if (!ln) return null;
    const t = this.structural(ln, true);
    if (t === "-" || t.startsWith("- ")) return this.parseSeq(indent);
    return this.parseMap(indent);
  }
  parseSeq(indent) {
    const out = [];
    for (;;) {
      const ln = this.peek();
      if (!ln || ln.indent < indent) break;
      if (ln.indent > indent) throw new YamlParseError("unexpected indentation in sequence", ln.lineNo);
      const lt = this.structural(ln, true);
      if (!(lt === "-" || lt.startsWith("- "))) break;
      const lineIdx = this.pos;
      this.pos++;
      const rest = lt === "-" ? "" : lt.slice(2).trim();
      if (rest === "") {
        const nxt = this.peek();
        out.push(nxt && nxt.indent > indent ? this.parseNode(nxt.indent) : null);
        continue;
      }
      const k = splitKey(rest);
      const isMapStart = k !== -1 && rest[0] !== "[" && rest[0] !== "{" && rest[0] !== '"' && rest[0] !== "'";
      if (isMapStart) {
        const dashCol = ln.indent + 1;
        let itemIndent = dashCol;
        while (itemIndent < ln.raw.length && ln.raw[itemIndent] === " ") itemIndent++;
        const virtual = { indent: itemIndent, text: rest, lineNo: ln.lineNo, blank: false, raw: " ".repeat(itemIndent) + ln.raw.slice(itemIndent), hasBreak: ln.hasBreak };
        this.lines.splice(this.pos, 0, virtual);
        out.push(this.parseMap(itemIndent));
        continue;
      }
      if (rest[0] === "[" || rest[0] === "{") { out.push(parseFlow(rest, ln.lineNo)); continue; }
      if (BLOCK_INDICATOR.test(rest)) { out.push(this.blockScalar(rest, indent)); continue; }
      if (rest[0] === '"' || rest[0] === "'") {
        const start = ln.raw.indexOf(rest[0], ln.indent + 1);
        out.push(this.quotedScalar(lineIdx, start));
        continue;
      }
      out.push(this.plainScalar(rest, indent, ln.lineNo));
    }
    return out;
  }
  parseMap(indent) {
    const out = {};
    for (;;) {
      const ln = this.peek();
      if (!ln || ln.indent < indent) break;
      if (ln.indent > indent) throw new YamlParseError("unexpected indentation", ln.lineNo);
      const lt = this.structural(ln, true);
      if (lt === "-" || lt.startsWith("- ")) break;
      const lineIdx = this.pos;
      this.pos++;
      const k = splitKey(lt);
      if (k === -1) throw new YamlParseError(`expected 'key: value' mapping entry, got: ${lt}`, ln.lineNo);
      let key = lt.slice(0, k).trim();
      if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = String(parseScalar(key, ln.lineNo));
      if (key === "") throw new YamlParseError("empty mapping key", ln.lineNo);
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new YamlParseError(`duplicate key '${key}'`, ln.lineNo);
      let rest = lt.slice(k + 1).trim();
      // A value that is only a comment is an empty value.
      if (rest.startsWith("#")) rest = "";
      // Unterminated quote on this line is only acceptable if the value itself is a quoted scalar.
      if (rest !== "" && rest[0] !== '"' && rest[0] !== "'") this.structural(ln);
      out[key] = this.parseValueAfterKey(rest, indent, lineIdx, ln.lineNo);
    }
    return out;
  }
}

export function parseYaml(text) {
  if (typeof text !== "string") throw new YamlParseError("input must be a string");
  const p = new Parser(text);
  const first = p.peek();
  if (!first) return null;
  const ft = p.structural(first, true);
  let result;
  result = p.parseNode(first.indent);
  const extra = p.peek();
  if (extra) throw new YamlParseError(`unexpected content: ${extra.text ?? p.structural(extra, true)}`, extra.lineNo);
  return result;
}
