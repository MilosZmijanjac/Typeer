(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const elements = {
    tabs: $$(".tab"),
    input: $("#inputEditor"),
    output: $("#outputEditor"),
    compare: $("#compareEditor"),
    inputFormat: $("#inputFormat"),
    outputFormat: $("#outputFormat"),
    generatorFormat: $("#generatorFormat"),
    transformAction: $("#transformAction"),
    codecAction: $("#codecAction"),
    rootName: $("#rootName"),
    queryPath: $("#queryPath"),
    mockCount: $("#mockCount"),
    mockKeepShape: $("#mockKeepShape"),
    prettyOutput: $("#prettyOutput"),
    ignoreArrayOrder: $("#ignoreArrayOrder"),
    ignorePaths: $("#ignorePaths"),
    inputLines: $("#inputLines"),
    outputLines: $("#outputLines"),
    inputStats: $("#inputStats"),
    outputStats: $("#outputStats"),
    validationState: $("#validationState"),
    operationState: $("#operationState"),
    detectedBadge: $("#detectedBadge"),
    runBtn: $("#runBtn"),
    clearBtn: $("#clearBtn"),
    sampleBtn: $("#sampleBtn"),
    swapBtn: $("#swapBtn"),
    copyBtn: $("#copyBtn"),
    downloadBtn: $("#downloadBtn"),
    themeBtn: $("#themeBtn"),
    fileInput: $("#fileInput"),
    historyDrawer: $("#historyDrawer"),
    historyList: $("#historyList"),
    openHistoryBtn: $("#openHistoryBtn"),
    clearHistoryBtn: $("#clearHistoryBtn"),
    toast: $("#toast"),
    comparePanel: $("#comparePanel"),
    optionGroups: $$(".output-options")
  };

  const state = {
    activeTab: "convert",
    parsedInput: null,
    detectedFormat: "text",
    toastTimer: null
  };

  const samplePayload = {
    users: [
      {
        id: 101,
        full_name: "Mina Petrović",
        email: "mina@example.com",
        role: "admin",
        active: true,
        balance: 128.75,
        created_at: "2026-07-19T14:22:00Z",
        profile: {
          phone: "+387 61 555 120",
          website: "https://example.com/mina",
          tags: ["backend", "dotnet"]
        }
      },
      {
        id: 102,
        full_name: "Nikola Jović",
        email: "nikola@example.com",
        role: "developer",
        active: false,
        balance: null,
        created_at: "2026-07-20T08:10:00Z",
        profile: {
          phone: null,
          website: "https://example.com/nikola",
          tags: ["go", "redis"]
        },
        last_login_ip: "192.168.10.24"
      }
    ],
    metadata: {
      request_id: "req_01J4QZ8Y1X",
      page: 1,
      page_size: 20,
      total: 2,
      api_key: "sk_demo_secret_value"
    }
  };

  // ---------- General helpers ----------

  const isPlainObject = (value) => Object.prototype.toString.call(value) === "[object Object]";

  function setStatus(element, text, type = "neutral") {
    element.textContent = text;
    element.className = `validation ${type}`;
  }

  function showToast(message, isError = false) {
    clearTimeout(state.toastTimer);
    elements.toast.textContent = message;
    elements.toast.className = `toast show${isError ? " error" : ""}`;
    state.toastTimer = setTimeout(() => {
      elements.toast.className = "toast";
    }, 2600);
  }

  function updateLineNumbers(textarea, gutter) {
    const count = Math.max(1, textarea.value.split("\n").length);
    gutter.textContent = Array.from({ length: count }, (_, index) => index + 1).join("\n");
    gutter.scrollTop = textarea.scrollTop;
  }

  function updateStats() {
    const input = elements.input.value;
    const output = elements.output.value;
    elements.inputStats.textContent = `${input.length.toLocaleString()} characters • ${Math.max(1, input.split("\n").length)} lines`;
    elements.outputStats.textContent = `${output.length.toLocaleString()} characters • ${Math.max(1, output.split("\n").length)} lines`;
    updateLineNumbers(elements.input, elements.inputLines);
    updateLineNumbers(elements.output, elements.outputLines);
  }

  function deepClone(value) {
    return typeof structuredClone === "function"
      ? structuredClone(value)
      : JSON.parse(JSON.stringify(value));
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function indent(level, size = 2) {
    return " ".repeat(level * size);
  }

  function sanitizeIdentifier(value, fallback = "Field") {
    const normalized = String(value ?? "")
      .replace(/[^a-zA-Z0-9_$]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part, index) => index === 0 ? part : capitalize(part))
      .join("")
      .replace(/^[^a-zA-Z_$]+/, "");
    return normalized || fallback;
  }

  function capitalize(value) {
    return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
  }

  function splitWords(value) {
    return String(value)
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[^a-zA-Z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => word.toLowerCase());
  }

  function toCamel(value) {
    const words = splitWords(value);
    return words.map((word, index) => index === 0 ? word : capitalize(word)).join("");
  }

  function toPascal(value) {
    return splitWords(value).map(capitalize).join("");
  }

  function toSnake(value) {
    return splitWords(value).join("_");
  }

  function toKebab(value) {
    return splitWords(value).join("-");
  }

  function safeName(value, fallback = "Root") {
    const result = toPascal(value).replace(/^[^A-Za-z_]+/, "");
    return result || fallback;
  }

  function primitiveToText(value) {
    if (value === null) return "null";
    if (typeof value === "string") return value;
    return String(value);
  }

  // ---------- Format detection and parsing ----------

  function detectFormat(text) {
    const trimmed = text.trim();
    if (!trimmed) return "text";

    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        JSON.parse(trimmed);
        return "json";
      } catch { /* continue */ }
    }

    if (trimmed.startsWith("<") && trimmed.endsWith(">")) {
      const doc = new DOMParser().parseFromString(trimmed, "application/xml");
      if (!doc.querySelector("parsererror")) return "xml";
    }

    if (/^(\?|[A-Za-z0-9_.~-]+=[^\n]*(?:&[A-Za-z0-9_.~-]+=.*)*)$/.test(trimmed) && trimmed.includes("=")) {
      return "query";
    }

    const firstLine = trimmed.split("\n")[0];
    const separators = [",", ";", "\t", "|"];
    for (const separator of separators) {
      if (firstLine.includes(separator)) {
        const rows = parseDelimited(trimmed, separator);
        if (rows.length > 1 && rows[0].length > 1 && rows.every((row) => row.length === rows[0].length)) return "csv";
      }
    }

    if (/^\s*[-\w"']+\s*:\s*.+/m.test(trimmed) || /^\s*-\s+.+/m.test(trimmed)) return "yaml";
    return "text";
  }

  function parseInput(text, requestedFormat = "auto") {
    const format = requestedFormat === "auto" ? detectFormat(text) : requestedFormat;
    let value;

    switch (format) {
      case "json": value = JSON.parse(text); break;
      case "yaml": value = parseYaml(text); break;
      case "xml": value = parseXml(text); break;
      case "csv": value = parseCsv(text); break;
      case "query": value = parseQueryString(text); break;
      case "text": value = text; break;
      default: throw new Error(`Unsupported input format: ${format}`);
    }

    return { format, value };
  }

  function parseDelimited(text, separator = ",") {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;

    for (let index = 0; index < text.length; index++) {
      const char = text[index];
      const next = text[index + 1];

      if (char === '"') {
        if (quoted && next === '"') {
          field += '"';
          index++;
        } else {
          quoted = !quoted;
        }
      } else if (char === separator && !quoted) {
        row.push(field);
        field = "";
      } else if ((char === "\n" || char === "\r") && !quoted) {
        if (char === "\r" && next === "\n") index++;
        row.push(field);
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = "";
      } else {
        field += char;
      }
    }

    row.push(field);
    if (row.some((cell) => cell.length > 0)) rows.push(row);
    return rows;
  }

  function detectCsvSeparator(text) {
    const firstLine = text.split(/\r?\n/)[0] || "";
    const candidates = [",", ";", "\t", "|"];
    return candidates
      .map((separator) => ({ separator, count: parseDelimited(firstLine, separator)[0]?.length || 0 }))
      .sort((a, b) => b.count - a.count)[0].separator;
  }

  function parseCsv(text) {
    const separator = detectCsvSeparator(text);
    const rows = parseDelimited(text.trim(), separator);
    if (!rows.length) return [];
    const headers = rows[0].map((header, index) => header.trim() || `column_${index + 1}`);
    return rows.slice(1).map((row) => {
      const item = {};
      headers.forEach((header, index) => {
        item[header] = parseScalar(row[index] ?? "");
      });
      return item;
    });
  }

  function parseQueryString(text) {
    const value = text.trim().replace(/^\?/, "");
    const params = new URLSearchParams(value);
    const result = {};
    for (const [key, rawValue] of params.entries()) {
      const parsedValue = parseScalar(rawValue);
      if (Object.prototype.hasOwnProperty.call(result, key)) {
        result[key] = Array.isArray(result[key]) ? [...result[key], parsedValue] : [result[key], parsedValue];
      } else {
        result[key] = parsedValue;
      }
    }
    return result;
  }

  function parseScalar(value) {
    const trimmed = String(value).trim();
    if (trimmed === "") return "";
    if (/^(null|~)$/i.test(trimmed)) return null;
    if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === "true";
    if (/^-?\d+$/.test(trimmed) && !/^0\d+/.test(trimmed)) {
      const number = Number(trimmed);
      return Number.isSafeInteger(number) ? number : trimmed;
    }
    if (/^-?(?:\d+\.\d*|\d*\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return Number(trimmed);
    if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
      const quote = trimmed[0];
      const inner = trimmed.slice(1, -1);
      return quote === '"' ? inner.replace(/\\"/g, '"').replace(/\\n/g, "\n") : inner.replace(/''/g, "'");
    }
    return trimmed;
  }

  function parseYaml(text) {
    const rawLines = text.replace(/\t/g, "  ").split(/\r?\n/);
    const lines = rawLines
      .map((raw, index) => ({ raw, index: index + 1 }))
      .filter(({ raw }) => raw.trim() && !raw.trim().startsWith("#"));

    if (!lines.length) return {};

    function stripComment(value) {
      let quote = null;
      for (let i = 0; i < value.length; i++) {
        const char = value[i];
        if ((char === '"' || char === "'") && value[i - 1] !== "\\") quote = quote === char ? null : (quote || char);
        if (char === "#" && !quote && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i).trimEnd();
      }
      return value;
    }

    const prepared = lines.map(({ raw, index }) => {
      const content = stripComment(raw.trimEnd());
      return {
        indent: raw.length - raw.trimStart().length,
        content: content.trimStart(),
        line: index
      };
    });

    function parseBlock(startIndex, baseIndent) {
      let index = startIndex;
      const isArray = prepared[index]?.content.startsWith("- ") || prepared[index]?.content === "-";
      const container = isArray ? [] : {};

      while (index < prepared.length) {
        const current = prepared[index];
        if (current.indent < baseIndent) break;
        if (current.indent > baseIndent) throw new Error(`Unexpected indentation on YAML line ${current.line}`);

        if (isArray) {
          if (!current.content.startsWith("-")) break;
          const itemContent = current.content.slice(1).trim();

          if (!itemContent) {
            if (index + 1 < prepared.length && prepared[index + 1].indent > baseIndent) {
              const nested = parseBlock(index + 1, prepared[index + 1].indent);
              container.push(nested.value);
              index = nested.index;
            } else {
              container.push(null);
              index++;
            }
          } else if (findYamlColon(itemContent) >= 0) {
            const object = {};
            const colon = findYamlColon(itemContent);
            const key = unquoteYamlKey(itemContent.slice(0, colon).trim());
            const rest = itemContent.slice(colon + 1).trim();
            object[key] = rest ? parseYamlInline(rest) : null;
            index++;

            if (index < prepared.length && prepared[index].indent > baseIndent) {
              const childIndent = prepared[index].indent;
              while (index < prepared.length && prepared[index].indent === childIndent && !prepared[index].content.startsWith("-")) {
                const line = prepared[index];
                const nestedColon = findYamlColon(line.content);
                if (nestedColon < 0) throw new Error(`Expected key/value on YAML line ${line.line}`);
                const nestedKey = unquoteYamlKey(line.content.slice(0, nestedColon).trim());
                const nestedRest = line.content.slice(nestedColon + 1).trim();
                if (nestedRest) {
                  object[nestedKey] = parseYamlInline(nestedRest);
                  index++;
                } else if (index + 1 < prepared.length && prepared[index + 1].indent > childIndent) {
                  const nested = parseBlock(index + 1, prepared[index + 1].indent);
                  object[nestedKey] = nested.value;
                  index = nested.index;
                } else {
                  object[nestedKey] = null;
                  index++;
                }
              }
            }
            container.push(object);
          } else {
            container.push(parseYamlInline(itemContent));
            index++;
          }
        } else {
          const colon = findYamlColon(current.content);
          if (colon < 0) throw new Error(`Expected key/value on YAML line ${current.line}`);
          const key = unquoteYamlKey(current.content.slice(0, colon).trim());
          const rest = current.content.slice(colon + 1).trim();

          if (rest) {
            container[key] = parseYamlInline(rest);
            index++;
          } else if (index + 1 < prepared.length && prepared[index + 1].indent > baseIndent) {
            const nested = parseBlock(index + 1, prepared[index + 1].indent);
            container[key] = nested.value;
            index = nested.index;
          } else {
            container[key] = null;
            index++;
          }
        }
      }

      return { value: container, index };
    }

    return parseBlock(0, prepared[0].indent).value;
  }

  function findYamlColon(text) {
    let quote = null;
    let bracketDepth = 0;
    for (let index = 0; index < text.length; index++) {
      const char = text[index];
      if ((char === '"' || char === "'") && text[index - 1] !== "\\") quote = quote === char ? null : (quote || char);
      if (!quote) {
        if (char === "[" || char === "{") bracketDepth++;
        if (char === "]" || char === "}") bracketDepth--;
        if (char === ":" && bracketDepth === 0) return index;
      }
    }
    return -1;
  }

  function unquoteYamlKey(value) {
    const parsed = parseScalar(value);
    return String(parsed);
  }

  function parseYamlInline(value) {
    const trimmed = value.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      return splitInlineCollection(trimmed.slice(1, -1)).map(parseYamlInline);
    }
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      const object = {};
      splitInlineCollection(trimmed.slice(1, -1)).forEach((part) => {
        const colon = findYamlColon(part);
        if (colon >= 0) object[unquoteYamlKey(part.slice(0, colon).trim())] = parseYamlInline(part.slice(colon + 1));
      });
      return object;
    }
    return parseScalar(trimmed);
  }

  function splitInlineCollection(value) {
    const result = [];
    let current = "";
    let quote = null;
    let depth = 0;
    for (let index = 0; index < value.length; index++) {
      const char = value[index];
      if ((char === '"' || char === "'") && value[index - 1] !== "\\") quote = quote === char ? null : (quote || char);
      if (!quote) {
        if (char === "[" || char === "{") depth++;
        if (char === "]" || char === "}") depth--;
        if (char === "," && depth === 0) {
          result.push(current.trim());
          current = "";
          continue;
        }
      }
      current += char;
    }
    if (current.trim()) result.push(current.trim());
    return result;
  }

  function parseXml(text) {
    const documentNode = new DOMParser().parseFromString(text, "application/xml");
    const parserError = documentNode.querySelector("parsererror");
    if (parserError) throw new Error(parserError.textContent.split("\n")[0] || "Invalid XML");
    const root = documentNode.documentElement;
    return { [root.nodeName]: xmlElementToObject(root) };
  }

  function xmlElementToObject(element) {
    const attributes = {};
    for (const attribute of element.attributes || []) attributes[`@${attribute.name}`] = parseScalar(attribute.value);

    const childElements = [...element.children];
    const text = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE)
      .map((node) => node.nodeValue.trim())
      .filter(Boolean)
      .join(" ");

    if (!childElements.length && !Object.keys(attributes).length) return parseScalar(text);

    const result = { ...attributes };
    for (const child of childElements) {
      const value = xmlElementToObject(child);
      if (Object.prototype.hasOwnProperty.call(result, child.nodeName)) {
        result[child.nodeName] = Array.isArray(result[child.nodeName]) ? [...result[child.nodeName], value] : [result[child.nodeName], value];
      } else {
        result[child.nodeName] = value;
      }
    }
    if (text) result["#text"] = parseScalar(text);
    return result;
  }

  // ---------- Serializers ----------

  function serialize(value, format, pretty = true) {
    switch (format) {
      case "json": return JSON.stringify(value, null, pretty ? 2 : 0);
      case "yaml": return toYaml(value);
      case "xml": return toXmlDocument(value, pretty);
      case "csv": return toCsv(value);
      case "query": return toQueryString(value);
      default: return String(value ?? "");
    }
  }

  function toYaml(value, level = 0) {
    if (Array.isArray(value)) {
      if (!value.length) return "[]";
      return value.map((item) => {
        if (isPlainObject(item)) {
          const entries = Object.entries(item);
          if (!entries.length) return `${indent(level)}- {}`;
          const [firstKey, firstValue] = entries[0];
          const first = isComplex(firstValue)
            ? `${indent(level)}- ${yamlKey(firstKey)}:\n${toYaml(firstValue, level + 2)}`
            : `${indent(level)}- ${yamlKey(firstKey)}: ${yamlScalar(firstValue)}`;
          const rest = entries.slice(1).map(([key, val]) => isComplex(val)
            ? `${indent(level + 1)}${yamlKey(key)}:\n${toYaml(val, level + 2)}`
            : `${indent(level + 1)}${yamlKey(key)}: ${yamlScalar(val)}`
          ).join("\n");
          return rest ? `${first}\n${rest}` : first;
        }
        if (Array.isArray(item)) return `${indent(level)}-\n${toYaml(item, level + 1)}`;
        return `${indent(level)}- ${yamlScalar(item)}`;
      }).join("\n");
    }

    if (isPlainObject(value)) {
      const entries = Object.entries(value);
      if (!entries.length) return `${indent(level)}{}`;
      return entries.map(([key, item]) => isComplex(item)
        ? `${indent(level)}${yamlKey(key)}:\n${toYaml(item, level + 1)}`
        : `${indent(level)}${yamlKey(key)}: ${yamlScalar(item)}`
      ).join("\n");
    }

    return `${indent(level)}${yamlScalar(value)}`;
  }

  function isComplex(value) {
    return Array.isArray(value) || isPlainObject(value);
  }

  function yamlKey(value) {
    return /^[A-Za-z_][\w.-]*$/.test(value) ? value : JSON.stringify(value);
  }

  function yamlScalar(value) {
    if (value === null) return "null";
    if (typeof value === "boolean" || typeof value === "number") return String(value);
    if (value === "") return '""';
    const string = String(value);
    if (/^(true|false|null|~|-?\d+(?:\.\d+)?|[\[\]{}&*!|>@`#%,?:-])$/i.test(string) || /[:#\n\r\t]/.test(string) || /^\s|\s$/.test(string)) {
      return JSON.stringify(string);
    }
    return string;
  }

  function toXmlDocument(value, pretty = true) {
    let rootName = "root";
    let rootValue = value;
    if (isPlainObject(value) && Object.keys(value).length === 1) {
      [rootName] = Object.keys(value);
      rootValue = value[rootName];
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${valueToXml(rootValue, sanitizeXmlName(rootName), 0, pretty)}`;
    return xml;
  }

  function valueToXml(value, name, level, pretty) {
    const padding = pretty ? indent(level) : "";
    const newline = pretty ? "\n" : "";

    if (Array.isArray(value)) {
      return value.map((item) => valueToXml(item, singularize(name), level, pretty)).join(newline);
    }

    if (!isPlainObject(value)) {
      return `${padding}<${name}>${escapeXml(value)}</${name}>`;
    }

    const attributes = Object.entries(value).filter(([key]) => key.startsWith("@"));
    const children = Object.entries(value).filter(([key]) => !key.startsWith("@") && key !== "#text");
    const text = value["#text"];
    const attributeText = attributes.map(([key, val]) => ` ${sanitizeXmlName(key.slice(1))}="${escapeXml(val)}"`).join("");

    if (!children.length && (text === undefined || text === null || text === "")) return `${padding}<${name}${attributeText} />`;

    const open = `${padding}<${name}${attributeText}>`;
    const close = `</${name}>`;
    if (!children.length) return `${open}${escapeXml(text)}</${name}>`;

    const childXml = children.flatMap(([key, val]) => {
      if (Array.isArray(val)) return val.map((item) => valueToXml(item, sanitizeXmlName(singularize(key)), level + 1, pretty));
      return [valueToXml(val, sanitizeXmlName(key), level + 1, pretty)];
    }).join(newline);

    const textPart = text !== undefined ? escapeXml(text) : "";
    return `${open}${textPart}${newline}${childXml}${newline}${padding}${close}`;
  }

  function sanitizeXmlName(value) {
    let name = String(value).replace(/[^A-Za-z0-9_.-]/g, "_");
    if (!/^[A-Za-z_]/.test(name)) name = `item_${name}`;
    return name || "item";
  }

  function singularize(value) {
    if (value.endsWith("ies")) return value.slice(0, -3) + "y";
    if (value.endsWith("ses")) return value.slice(0, -2);
    if (value.endsWith("s") && !value.endsWith("ss")) return value.slice(0, -1);
    return "item";
  }

  function escapeXml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function toCsv(value) {
    const rows = Array.isArray(value) ? value : [value];
    if (!rows.length) return "";

    const flattenedRows = rows.map((row) => isPlainObject(row) ? flattenObject(row) : { value: row });
    const headers = [...new Set(flattenedRows.flatMap((row) => Object.keys(row)))];
    const lines = [headers.map(csvCell).join(",")];
    for (const row of flattenedRows) {
      lines.push(headers.map((header) => csvCell(row[header])).join(","));
    }
    return lines.join("\n");
  }

  function csvCell(value) {
    const string = value === undefined || value === null ? "" : (typeof value === "object" ? JSON.stringify(value) : String(value));
    return /[",\n\r]/.test(string) ? `"${string.replace(/"/g, '""')}"` : string;
  }

  function toQueryString(value) {
    const params = new URLSearchParams();
    const flattened = isPlainObject(value) ? flattenObject(value) : { value };
    for (const [key, item] of Object.entries(flattened)) {
      if (Array.isArray(item)) item.forEach((entry) => params.append(key, primitiveToText(entry)));
      else if (item !== undefined) params.append(key, primitiveToText(item));
    }
    return params.toString();
  }

  // ---------- Schema inference ----------

  function createSchema(kind, extra = {}) {
    return { kind, nullable: false, optional: false, ...extra };
  }

  function inferSchema(value, name = "Root") {
    if (value === null) return createSchema("unknown", { nullable: true });
    if (Array.isArray(value)) {
      if (!value.length) return createSchema("array", { item: createSchema("unknown"), name });
      let itemSchema = inferSchema(value[0], singularTypeName(name));
      for (let i = 1; i < value.length; i++) itemSchema = mergeSchemas(itemSchema, inferSchema(value[i], singularTypeName(name)));
      return createSchema("array", { item: itemSchema, name });
    }
    if (isPlainObject(value)) {
      const fields = {};
      for (const [key, item] of Object.entries(value)) fields[key] = inferSchema(item, safeName(key));
      return createSchema("object", { name: safeName(name), fields, samples: 1 });
    }
    if (typeof value === "string") return createSchema(detectStringKind(value));
    if (typeof value === "number") return createSchema(Number.isInteger(value) ? "integer" : "number");
    if (typeof value === "boolean") return createSchema("boolean");
    return createSchema("unknown");
  }

  function detectStringKind(value) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return "datetime";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return "date";
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "email";
    if (/^https?:\/\//i.test(value)) return "url";
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return "uuid";
    return "string";
  }

  function mergeSchemas(a, b) {
    if (!a) return deepClone(b);
    if (!b) return deepClone(a);

    if (a.kind === "unknown" && a.nullable) {
      const result = deepClone(b);
      result.nullable = true;
      return result;
    }
    if (b.kind === "unknown" && b.nullable) {
      const result = deepClone(a);
      result.nullable = true;
      return result;
    }

    if (a.kind === b.kind) {
      const result = deepClone(a);
      result.nullable = Boolean(a.nullable || b.nullable);
      if (a.kind === "object") {
        const fields = {};
        const keys = new Set([...Object.keys(a.fields), ...Object.keys(b.fields)]);
        for (const key of keys) {
          if (a.fields[key] && b.fields[key]) {
            fields[key] = mergeSchemas(a.fields[key], b.fields[key]);
          } else {
            fields[key] = deepClone(a.fields[key] || b.fields[key]);
            fields[key].optional = true;
          }
        }
        result.fields = fields;
        result.samples = (a.samples || 1) + (b.samples || 1);
      } else if (a.kind === "array") {
        result.item = mergeSchemas(a.item, b.item);
      }
      return result;
    }

    const numericKinds = new Set(["integer", "number"]);
    if (numericKinds.has(a.kind) && numericKinds.has(b.kind)) {
      return createSchema("number", { nullable: a.nullable || b.nullable });
    }

    const stringKinds = new Set(["string", "date", "datetime", "email", "url", "uuid"]);
    if (stringKinds.has(a.kind) && stringKinds.has(b.kind)) {
      return createSchema(a.kind === b.kind ? a.kind : "string", { nullable: a.nullable || b.nullable });
    }

    const variants = [];
    const pushVariant = (schema) => {
      if (schema.kind === "union") schema.variants.forEach(pushVariant);
      else if (!variants.some((item) => schemaSignature(item) === schemaSignature(schema))) variants.push(deepClone(schema));
    };
    pushVariant(a);
    pushVariant(b);
    return createSchema("union", { variants, nullable: a.nullable || b.nullable });
  }

  function schemaSignature(schema) {
    if (schema.kind === "object") return `object:${Object.keys(schema.fields).sort().join(",")}`;
    if (schema.kind === "array") return `array:${schemaSignature(schema.item)}`;
    return schema.kind;
  }

  function singularTypeName(name) {
    const value = safeName(name);
    if (value.endsWith("ies")) return value.slice(0, -3) + "y";
    if (value.endsWith("s") && !value.endsWith("ss")) return value.slice(0, -1);
    return `${value}Item`;
  }

  function collectObjectSchemas(schema, preferredName = "Root", registry = new Map()) {
    function visit(node, name) {
      if (!node) return;
      if (node.kind === "object") {
        const typeName = safeName(name || node.name || "Item");
        if (!registry.has(typeName)) registry.set(typeName, node);
        for (const [fieldName, fieldSchema] of Object.entries(node.fields)) {
          if (fieldSchema.kind === "object") visit(fieldSchema, safeName(fieldName));
          else if (fieldSchema.kind === "array") visit(fieldSchema.item, singularTypeName(fieldName));
          else if (fieldSchema.kind === "union") fieldSchema.variants.forEach((variant, index) => visit(variant, `${safeName(fieldName)}Variant${index + 1}`));
        }
      } else if (node.kind === "array") {
        visit(node.item, singularTypeName(name));
      } else if (node.kind === "union") {
        node.variants.forEach((variant, index) => visit(variant, `${safeName(name)}Variant${index + 1}`));
      }
    }
    visit(schema, preferredName);
    return registry;
  }

  function rootSchemaAndName(value, requestedName) {
    const root = safeName(requestedName || "Root");
    const schema = inferSchema(value, root);
    return { schema, root };
  }

  // ---------- Code generators ----------

  function generateCode(value, target, rootName) {
    const { schema, root } = rootSchemaAndName(value, rootName);
    switch (target) {
      case "typescript": return generateTypeScript(schema, root);
      case "csharp": return generateCSharp(schema, root);
      case "go": return generateGo(schema, root);
      case "python": return generatePython(schema, root);
      case "java": return generateJava(schema, root);
      case "kotlin": return generateKotlin(schema, root);
      case "rust": return generateRust(schema, root);
      case "swift": return generateSwift(schema, root);
      case "zod": return generateZod(schema, root);
      case "jsonschema": return JSON.stringify(generateJsonSchema(schema, root), null, 2);
      case "graphql": return generateGraphQl(schema, root);
      case "sql": return generateSql(schema, root);
      case "prisma": return generatePrisma(schema, root);
      default: throw new Error(`Unknown generator: ${target}`);
    }
  }

  function typeForObjectReference(schema, fallback) {
    return safeName(schema.name || fallback || "Item");
  }

  function generateTypeScript(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["// Generated by Typeer", ""];

    const tsType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "date": case "datetime": case "email": case "url": case "uuid": type = "string"; break;
        case "integer": case "number": type = "number"; break;
        case "boolean": type = "boolean"; break;
        case "array": type = `Array<${tsType(node.item, singularTypeName(fieldName))}>`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        case "union": type = node.variants.map((item) => tsType(item, fieldName)).join(" | "); break;
        default: type = "unknown";
      }
      return node.nullable ? `${type} | null` : type;
    };

    if (schema.kind !== "object") lines.push(`export type ${root} = ${tsType(schema, root)};`, "");

    for (const [name, objectSchema] of registry) {
      lines.push(`export interface ${name} {`);
      for (const [key, field] of Object.entries(objectSchema.fields)) {
        const property = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
        lines.push(`  ${property}${field.optional ? "?" : ""}: ${tsType(field, safeName(key))};`);
      }
      lines.push("}", "");
    }
    return lines.join("\n").trim();
  }

  function generateCSharp(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["using System;", "using System.Collections.Generic;", "using System.Text.Json.Serialization;", "", "// Generated by Typeer", ""];

    const csType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": type = "string"; break;
        case "uuid": type = "Guid"; break;
        case "date": case "datetime": type = "DateTime"; break;
        case "integer": type = "long"; break;
        case "number": type = "decimal"; break;
        case "boolean": type = "bool"; break;
        case "array": type = `List<${csType(node.item, singularTypeName(fieldName)).replace(/\?$/, "")}>`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        case "union": type = "object"; break;
        default: type = "object";
      }
      const valueType = ["Guid", "DateTime", "long", "decimal", "bool"].includes(type);
      if (node.nullable || node.optional) return valueType ? `${type}?` : `${type}?`;
      return type;
    };

    if (schema.kind !== "object") {
      lines.push(`public sealed class ${root}Response`, "{", `    public ${csType(schema, root)} Value { get; set; }${csType(schema, root).startsWith("string") || csType(schema, root).startsWith("List") ? " = default!;" : ""}`, "}", "");
    }

    for (const [name, objectSchema] of registry) {
      lines.push(`public sealed class ${name}`, "{");
      for (const [key, field] of Object.entries(objectSchema.fields)) {
        const propertyName = safeName(key);
        if (propertyName !== key) lines.push(`    [JsonPropertyName(${JSON.stringify(key)})]`);
        const type = csType(field, safeName(key));
        const initializer = type === "string" ? " = string.Empty;" : type.startsWith("List<") ? " = new();" : "";
        lines.push(`    public ${type} ${propertyName} { get; set; }${initializer}`);
      }
      lines.push("}", "");
    }
    return lines.join("\n").trim();
  }

  function generateGo(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const usesTime = JSON.stringify(schema).includes('"kind":"date"') || JSON.stringify(schema).includes('"kind":"datetime"');
    const lines = ["package models", ""];
    if (usesTime) lines.push("import \"time\"", "");
    lines.push("// Generated by Typeer", "");

    const goType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": case "uuid": type = "string"; break;
        case "date": case "datetime": type = "time.Time"; break;
        case "integer": type = "int64"; break;
        case "number": type = "float64"; break;
        case "boolean": type = "bool"; break;
        case "array": type = `[]${goType(node.item, singularTypeName(fieldName)).replace(/^\*/, "")}`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        default: type = "any";
      }
      if ((node.nullable || node.optional) && !type.startsWith("[]") && type !== "any") return `*${type}`;
      return type;
    };

    if (schema.kind !== "object") lines.push(`type ${root} ${goType(schema, root)}`, "");
    for (const [name, objectSchema] of registry) {
      lines.push(`type ${name} struct {`);
      for (const [key, field] of Object.entries(objectSchema.fields)) {
        const tag = `${key}${field.optional ? ",omitempty" : ""}`;
        lines.push(`\t${safeName(key)} ${goType(field, safeName(key))} \`json:"${tag}"\``);
      }
      lines.push("}", "");
    }
    return lines.join("\n").trim();
  }

  function generatePython(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["from __future__ import annotations", "", "from dataclasses import dataclass, field", "from datetime import date, datetime", "from typing import Any, Optional", "from uuid import UUID", "", "# Generated by Typeer", ""];

    const pyType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": type = "str"; break;
        case "uuid": type = "UUID"; break;
        case "date": type = "date"; break;
        case "datetime": type = "datetime"; break;
        case "integer": type = "int"; break;
        case "number": type = "float"; break;
        case "boolean": type = "bool"; break;
        case "array": type = `list[${pyType(node.item, singularTypeName(fieldName)).replace(/^Optional\[(.*)\]$/, "$1")}]`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        case "union": type = node.variants.map((item) => pyType(item, fieldName)).join(" | "); break;
        default: type = "Any";
      }
      return (node.nullable || node.optional) ? `Optional[${type}]` : type;
    };

    if (schema.kind !== "object") lines.push(`${root} = ${pyType(schema, root)}`, "");
    for (const [name, objectSchema] of [...registry.entries()].reverse()) {
      lines.push("@dataclass", `class ${name}:`);
      const fields = Object.entries(objectSchema.fields);
      if (!fields.length) lines.push("    pass");
      const ordered = [...fields.filter(([, field]) => !field.optional && !field.nullable), ...fields.filter(([, field]) => field.optional || field.nullable)];
      for (const [key, fieldSchema] of ordered) {
        const pyName = /^[A-Za-z_]\w*$/.test(key) ? key : toSnake(key);
        const defaultValue = fieldSchema.optional || fieldSchema.nullable ? " = None" : "";
        lines.push(`    ${pyName}: ${pyType(fieldSchema, safeName(key))}${defaultValue}`);
      }
      lines.push("");
    }
    return lines.join("\n").trim();
  }

  function generateJava(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["import com.fasterxml.jackson.annotation.JsonProperty;", "import java.math.BigDecimal;", "import java.time.LocalDate;", "import java.time.OffsetDateTime;", "import java.util.List;", "import java.util.UUID;", "", "// Generated by Typeer", ""];

    const javaType = (node, fieldName) => {
      switch (node.kind) {
        case "string": case "email": case "url": return "String";
        case "uuid": return "UUID";
        case "date": return "LocalDate";
        case "datetime": return "OffsetDateTime";
        case "integer": return "Long";
        case "number": return "BigDecimal";
        case "boolean": return "Boolean";
        case "array": return `List<${javaType(node.item, singularTypeName(fieldName))}>`;
        case "object": return typeForObjectReference(node, fieldName);
        default: return "Object";
      }
    };

    if (schema.kind !== "object") lines.push(`record ${root}(${javaType(schema, root)} value) {}`, "");
    for (const [name, objectSchema] of registry) {
      const fields = Object.entries(objectSchema.fields);
      lines.push(`record ${name}(`);
      fields.forEach(([key, field], index) => {
        const propertyName = toCamel(key) || `field${index + 1}`;
        const annotation = propertyName !== key ? `@JsonProperty(${JSON.stringify(key)}) ` : "";
        lines.push(`    ${annotation}${javaType(field, safeName(key))} ${propertyName}${index < fields.length - 1 ? "," : ""}`);
      });
      lines.push(") {}", "");
    }
    return lines.join("\n").trim();
  }

  function generateKotlin(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["import kotlinx.serialization.SerialName", "import kotlinx.serialization.Serializable", "", "// Generated by Typeer", ""];

    const kotlinType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": case "uuid": case "date": case "datetime": type = "String"; break;
        case "integer": type = "Long"; break;
        case "number": type = "Double"; break;
        case "boolean": type = "Boolean"; break;
        case "array": type = `List<${kotlinType(node.item, singularTypeName(fieldName)).replace(/\?$/, "")}>`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        default: type = "Any";
      }
      return (node.nullable || node.optional) ? `${type}?` : type;
    };

    if (schema.kind !== "object") lines.push(`typealias ${root} = ${kotlinType(schema, root)}`, "");
    for (const [name, objectSchema] of registry) {
      const fields = Object.entries(objectSchema.fields);
      lines.push("@Serializable", `data class ${name}(`);
      fields.forEach(([key, field], index) => {
        const propertyName = toCamel(key) || `field${index + 1}`;
        if (propertyName !== key) lines.push(`    @SerialName(${JSON.stringify(key)})`);
        const defaultValue = field.optional || field.nullable ? " = null" : "";
        lines.push(`    val ${propertyName}: ${kotlinType(field, safeName(key))}${defaultValue}${index < fields.length - 1 ? "," : ""}`);
      });
      lines.push(")", "");
    }
    return lines.join("\n").trim();
  }

  function generateRust(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["use chrono::{DateTime, NaiveDate, Utc};", "use serde::{Deserialize, Serialize};", "use uuid::Uuid;", "", "// Generated by Typeer", ""];

    const rustType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": type = "String"; break;
        case "uuid": type = "Uuid"; break;
        case "date": type = "NaiveDate"; break;
        case "datetime": type = "DateTime<Utc>"; break;
        case "integer": type = "i64"; break;
        case "number": type = "f64"; break;
        case "boolean": type = "bool"; break;
        case "array": type = `Vec<${rustType(node.item, singularTypeName(fieldName)).replace(/^Option<(.*)>$/, "$1")}>`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        default: type = "serde_json::Value";
      }
      return (node.nullable || node.optional) ? `Option<${type}>` : type;
    };

    if (schema.kind !== "object") lines.push(`pub type ${root} = ${rustType(schema, root)};`, "");
    for (const [name, objectSchema] of registry) {
      lines.push("#[derive(Debug, Clone, Serialize, Deserialize)]", `pub struct ${name} {`);
      for (const [key, field] of Object.entries(objectSchema.fields)) {
        const property = toSnake(key) || "field";
        if (property !== key) lines.push(`    #[serde(rename = ${JSON.stringify(key)})]`);
        if (field.optional) lines.push("    #[serde(default)]");
        lines.push(`    pub ${property}: ${rustType(field, safeName(key))},`);
      }
      lines.push("}", "");
    }
    return lines.join("\n").trim();
  }

  function generateSwift(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["import Foundation", "", "// Generated by Typeer", ""];

    const swiftType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": case "uuid": type = "String"; break;
        case "date": case "datetime": type = "Date"; break;
        case "integer": type = "Int"; break;
        case "number": type = "Double"; break;
        case "boolean": type = "Bool"; break;
        case "array": type = `[${swiftType(node.item, singularTypeName(fieldName)).replace(/\?$/, "")}]`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        default: type = "String";
      }
      return (node.nullable || node.optional) ? `${type}?` : type;
    };

    if (schema.kind !== "object") lines.push(`typealias ${root} = ${swiftType(schema, root)}`, "");
    for (const [name, objectSchema] of registry) {
      const fields = Object.entries(objectSchema.fields);
      lines.push(`struct ${name}: Codable {`);
      fields.forEach(([key, field]) => lines.push(`    let ${toCamel(key)}: ${swiftType(field, safeName(key))}`));
      const renamed = fields.filter(([key]) => toCamel(key) !== key);
      if (renamed.length) {
        lines.push("", "    enum CodingKeys: String, CodingKey {");
        fields.forEach(([key]) => lines.push(toCamel(key) === key ? `        case ${key}` : `        case ${toCamel(key)} = ${JSON.stringify(key)}`));
        lines.push("    }");
      }
      lines.push("}", "");
    }
    return lines.join("\n").trim();
  }

  function generateZod(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["import { z } from \"zod\";", "", "// Generated by Typeer", ""];

    const zodType = (node, fieldName) => {
      let expression;
      switch (node.kind) {
        case "string": expression = "z.string()"; break;
        case "email": expression = "z.string().email()"; break;
        case "url": expression = "z.string().url()"; break;
        case "uuid": expression = "z.string().uuid()"; break;
        case "date": expression = "z.string().date()"; break;
        case "datetime": expression = "z.string().datetime()"; break;
        case "integer": expression = "z.number().int()"; break;
        case "number": expression = "z.number()"; break;
        case "boolean": expression = "z.boolean()"; break;
        case "array": expression = `z.array(${zodType(node.item, singularTypeName(fieldName))})`; break;
        case "object": expression = `${typeForObjectReference(node, fieldName)}Schema`; break;
        case "union": expression = `z.union([${node.variants.map((item) => zodType(item, fieldName)).join(", ")}])`; break;
        default: expression = "z.unknown()";
      }
      if (node.nullable) expression += ".nullable()";
      if (node.optional) expression += ".optional()";
      return expression;
    };

    for (const [name, objectSchema] of [...registry.entries()].reverse()) {
      lines.push(`export const ${name}Schema = z.object({`);
      for (const [key, field] of Object.entries(objectSchema.fields)) lines.push(`  ${JSON.stringify(key)}: ${zodType(field, safeName(key))},`);
      lines.push("});", `export type ${name} = z.infer<typeof ${name}Schema>;`, "");
    }
    if (schema.kind !== "object") lines.push(`export const ${root}Schema = ${zodType(schema, root)};`, `export type ${root} = z.infer<typeof ${root}Schema>;`);
    return lines.join("\n").trim();
  }

  function generateJsonSchema(schema, root) {
    const convert = (node) => {
      let result;
      switch (node.kind) {
        case "string": result = { type: "string" }; break;
        case "email": result = { type: "string", format: "email" }; break;
        case "url": result = { type: "string", format: "uri" }; break;
        case "uuid": result = { type: "string", format: "uuid" }; break;
        case "date": result = { type: "string", format: "date" }; break;
        case "datetime": result = { type: "string", format: "date-time" }; break;
        case "integer": result = { type: "integer" }; break;
        case "number": result = { type: "number" }; break;
        case "boolean": result = { type: "boolean" }; break;
        case "array": result = { type: "array", items: convert(node.item) }; break;
        case "object": {
          const properties = {};
          const required = [];
          for (const [key, field] of Object.entries(node.fields)) {
            properties[key] = convert(field);
            if (!field.optional) required.push(key);
          }
          result = { type: "object", properties, additionalProperties: false };
          if (required.length) result.required = required;
          break;
        }
        case "union": result = { anyOf: node.variants.map(convert) }; break;
        default: result = {};
      }
      if (node.nullable) {
        if (result.type) result.type = [result.type, "null"];
        else result = { anyOf: [result, { type: "null" }] };
      }
      return result;
    };

    return {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      title: root,
      ...convert(schema)
    };
  }

  function generateGraphQl(schema, root) {
    const registry = collectObjectSchemas(schema, root);
    const lines = ["# Generated by Typeer", ""];

    const gqlType = (node, fieldName) => {
      let type;
      switch (node.kind) {
        case "string": case "email": case "url": type = "String"; break;
        case "uuid": type = "ID"; break;
        case "date": case "datetime": type = "DateTime"; break;
        case "integer": type = "Int"; break;
        case "number": type = "Float"; break;
        case "boolean": type = "Boolean"; break;
        case "array": type = `[${gqlType(node.item, singularTypeName(fieldName)).replace(/!$/, "")}]`; break;
        case "object": type = typeForObjectReference(node, fieldName); break;
        default: type = "JSON";
      }
      return node.nullable || node.optional ? type : `${type}!`;
    };

    if ([...registry.values()].some((object) => Object.values(object.fields).some((field) => field.kind === "date" || field.kind === "datetime"))) lines.push("scalar DateTime", "");
    if (schema.kind !== "object") lines.push(`type Query {`, `  data: ${gqlType(schema, root)}`, `}`, "");
    for (const [name, objectSchema] of registry) {
      lines.push(`type ${name} {`);
      for (const [key, field] of Object.entries(objectSchema.fields)) lines.push(`  ${toCamel(key)}: ${gqlType(field, safeName(key))}`);
      lines.push("}", "");
    }
    return lines.join("\n").trim();
  }

  function generateSql(schema, root) {
    const rootObject = schema.kind === "array" ? schema.item : schema;
    if (rootObject.kind !== "object") throw new Error("SQL generation requires an object or an array of objects.");
    const tableName = toSnake(root) || "generated_table";
    const lines = [`-- Generated by Typeer`, `CREATE TABLE ${quoteSql(tableName)} (`];
    const fields = Object.entries(rootObject.fields);

    fields.forEach(([key, field], index) => {
      const nullable = field.optional || field.nullable ? "" : " NOT NULL";
      const comma = index < fields.length - 1 ? "," : "";
      lines.push(`  ${quoteSql(toSnake(key))} ${sqlType(field)}${nullable}${comma}`);
    });
    lines.push(");");
    return lines.join("\n");
  }

  function sqlType(node) {
    switch (node.kind) {
      case "integer": return "BIGINT";
      case "number": return "DECIMAL(18, 6)";
      case "boolean": return "BOOLEAN";
      case "date": return "DATE";
      case "datetime": return "TIMESTAMP WITH TIME ZONE";
      case "uuid": return "UUID";
      case "object": case "array": case "union": return "JSONB";
      default: return "TEXT";
    }
  }

  function quoteSql(value) {
    return `"${String(value).replace(/"/g, '""')}"`;
  }

  function generatePrisma(schema, root) {
    const rootObject = schema.kind === "array" ? schema.item : schema;
    if (rootObject.kind !== "object") throw new Error("Prisma generation requires an object or an array of objects.");
    const lines = ["// Generated by Typeer", `model ${root} {`];
    const keys = Object.keys(rootObject.fields);
    const hasId = keys.some((key) => key.toLowerCase() === "id");
    if (!hasId) lines.push("  id String @id @default(cuid())");

    for (const [key, field] of Object.entries(rootObject.fields)) {
      const name = toCamel(key);
      const attributes = [];
      if (key.toLowerCase() === "id") attributes.push("@id");
      if (name !== key) attributes.push(`@map(${JSON.stringify(key)})`);
      const optional = field.optional || field.nullable ? "?" : "";
      lines.push(`  ${name} ${prismaType(field)}${optional}${attributes.length ? ` ${attributes.join(" ")}` : ""}`);
    }
    lines.push("}");
    return lines.join("\n");
  }

  function prismaType(node) {
    switch (node.kind) {
      case "integer": return "BigInt";
      case "number": return "Decimal";
      case "boolean": return "Boolean";
      case "date": case "datetime": return "DateTime";
      case "object": case "array": case "union": return "Json";
      default: return "String";
    }
  }

  // ---------- Transformations ----------

  function transformData(value, action) {
    switch (action) {
      case "sort": return sortKeys(value);
      case "flatten": return flattenObject(value);
      case "unflatten": return unflattenObject(value);
      case "remove-null": return cleanData(value, (item) => item === null || item === undefined);
      case "remove-empty": return cleanData(value, isEmptyValue);
      case "camel": return transformKeys(value, toCamel);
      case "pascal": return transformKeys(value, toPascal);
      case "snake": return transformKeys(value, toSnake);
      case "kebab": return transformKeys(value, toKebab);
      case "redact": return redactSecrets(value);
      case "dedupe": return deduplicateArrays(value);
      case "dates": return normalizeDates(value);
      default: return value;
    }
  }

  function sortKeys(value) {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (!isPlainObject(value)) return value;
    return Object.keys(value).sort((a, b) => a.localeCompare(b)).reduce((result, key) => {
      result[key] = sortKeys(value[key]);
      return result;
    }, {});
  }

  function flattenObject(value, prefix = "", result = {}) {
    if (Array.isArray(value)) {
      if (!value.length && prefix) result[prefix] = [];
      value.forEach((item, index) => flattenObject(item, prefix ? `${prefix}[${index}]` : `[${index}]`, result));
    } else if (isPlainObject(value)) {
      const entries = Object.entries(value);
      if (!entries.length && prefix) result[prefix] = {};
      entries.forEach(([key, item]) => flattenObject(item, prefix ? `${prefix}.${key}` : key, result));
    } else if (prefix) {
      result[prefix] = value;
    } else {
      result.value = value;
    }
    return result;
  }

  function unflattenObject(value) {
    if (!isPlainObject(value)) throw new Error("Unflatten expects a JSON object with dot or bracket paths.");
    const result = {};
    for (const [path, item] of Object.entries(value)) {
      const tokens = tokenizePath(path);
      if (!tokens.length) continue;
      let current = result;
      tokens.forEach((token, index) => {
        const last = index === tokens.length - 1;
        const nextToken = tokens[index + 1];
        if (last) {
          current[token] = item;
        } else {
          const shouldBeArray = typeof nextToken === "number";
          if (current[token] === undefined) current[token] = shouldBeArray ? [] : {};
          current = current[token];
        }
      });
    }
    return result;
  }

  function tokenizePath(path) {
    const tokens = [];
    String(path).replace(/(?:^|\.)([^.[\]]+)|\[(\d+)\]/g, (_, property, index) => {
      tokens.push(index !== undefined ? Number(index) : property);
      return "";
    });
    return tokens;
  }

  function cleanData(value, shouldRemove) {
    if (Array.isArray(value)) return value.map((item) => cleanData(item, shouldRemove)).filter((item) => !shouldRemove(item));
    if (!isPlainObject(value)) return value;
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      const cleaned = cleanData(item, shouldRemove);
      if (!shouldRemove(cleaned)) result[key] = cleaned;
    }
    return result;
  }

  function isEmptyValue(value) {
    return value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0) || (isPlainObject(value) && Object.keys(value).length === 0);
  }

  function transformKeys(value, transformer) {
    if (Array.isArray(value)) return value.map((item) => transformKeys(item, transformer));
    if (!isPlainObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [transformer(key), transformKeys(item, transformer)]));
  }

  function redactSecrets(value) {
    const secretPattern = /(?:password|passwd|pwd|secret|token|api[-_]?key|authorization|cookie|private[-_]?key|client[-_]?secret|access[-_]?key)/i;
    if (Array.isArray(value)) return value.map(redactSecrets);
    if (!isPlainObject(value)) return value;
    const result = {};
    for (const [key, item] of Object.entries(value)) result[key] = secretPattern.test(key) ? redactValue(item) : redactSecrets(item);
    return result;
  }

  function redactValue(value) {
    if (value === null || value === undefined) return value;
    const text = String(value);
    if (text.length <= 4) return "••••";
    return `${text.slice(0, 2)}${"•".repeat(Math.min(12, text.length - 4))}${text.slice(-2)}`;
  }

  function deduplicateArrays(value) {
    if (Array.isArray(value)) {
      const seen = new Set();
      return value.map(deduplicateArrays).filter((item) => {
        const key = stableStringify(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    if (!isPlainObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, deduplicateArrays(item)]));
  }

  function stableStringify(value) {
    return JSON.stringify(sortKeys(value));
  }

  function normalizeDates(value) {
    if (Array.isArray(value)) return value.map(normalizeDates);
    if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizeDates(item)]));
    if (typeof value !== "string") return value;
    if (/^\d{10}$/.test(value)) return new Date(Number(value) * 1000).toISOString();
    if (/^\d{13}$/.test(value)) return new Date(Number(value)).toISOString();
    if (/^\d{1,2}[./-]\d{1,2}[./-]\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/.test(value)) {
      const match = value.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
      const date = new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4] || 0), Number(match[5] || 0), Number(match[6] || 0)));
      return Number.isNaN(date.getTime()) ? value : date.toISOString();
    }
    const date = new Date(value);
    return !Number.isNaN(date.getTime()) && /[-T:/]/.test(value) ? date.toISOString() : value;
  }

  // ---------- Compare ----------

  function compareValues(left, right, options = {}) {
    const differences = [];
    const ignored = new Set((options.ignorePaths || []).map((path) => path.trim().replace(/^\$\.?/, "")).filter(Boolean));

    const isIgnored = (path) => {
      const cleanPath = path.replace(/^\$\.?/, "");
      return [...ignored].some((ignoredPath) => cleanPath === ignoredPath || cleanPath.startsWith(`${ignoredPath}.`) || cleanPath.startsWith(`${ignoredPath}[`));
    };

    function walk(a, b, path = "$") {
      if (isIgnored(path)) return;
      if (Object.is(a, b)) return;

      if (Array.isArray(a) && Array.isArray(b)) {
        const leftArray = options.ignoreArrayOrder
          ? [...a].map(sortKeys).sort((x, y) => stableStringify(x).localeCompare(stableStringify(y)))
          : a;
        const rightArray = options.ignoreArrayOrder
          ? [...b].map(sortKeys).sort((x, y) => stableStringify(x).localeCompare(stableStringify(y)))
          : b;
        const max = Math.max(leftArray.length, rightArray.length);
        for (let i = 0; i < max; i++) {
          if (i >= leftArray.length) differences.push({ type: "added", path: `${path}[${i}]`, right: rightArray[i] });
          else if (i >= rightArray.length) differences.push({ type: "removed", path: `${path}[${i}]`, left: leftArray[i] });
          else walk(leftArray[i], rightArray[i], `${path}[${i}]`);
        }
        return;
      }

      if (isPlainObject(a) && isPlainObject(b)) {
        const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
        for (const key of [...keys].sort()) {
          const nextPath = `${path}.${key}`;
          if (!(key in a)) differences.push({ type: "added", path: nextPath, right: b[key] });
          else if (!(key in b)) differences.push({ type: "removed", path: nextPath, left: a[key] });
          else walk(a[key], b[key], nextPath);
        }
        return;
      }

      differences.push({ type: "changed", path, left: a, right: b });
    }

    walk(left, right);
    return differences;
  }

  function formatDiff(differences) {
    if (!differences.length) return "✓ The payloads are structurally identical with the selected comparison options.";
    const summary = differences.reduce((result, item) => {
      result[item.type] = (result[item.type] || 0) + 1;
      return result;
    }, {});
    const lines = [
      `Differences: ${differences.length}`,
      `Added: ${summary.added || 0}  Removed: ${summary.removed || 0}  Changed: ${summary.changed || 0}`,
      ""
    ];
    for (const item of differences) {
      const marker = item.type === "added" ? "+" : item.type === "removed" ? "-" : "~";
      lines.push(`${marker} ${item.path}`);
      if (item.type === "changed" || item.type === "removed") lines.push(`  left:  ${previewValue(item.left)}`);
      if (item.type === "changed" || item.type === "added") lines.push(`  right: ${previewValue(item.right)}`);
      lines.push("");
    }
    return lines.join("\n").trimEnd();
  }

  function previewValue(value) {
    const text = typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value);
    return text && text.length > 180 ? `${text.slice(0, 177)}…` : (text ?? String(value));
  }

  // ---------- JSONPath-lite ----------

  function queryJsonPath(value, expression) {
    const path = expression.trim();
    if (!path.startsWith("$")) throw new Error("Path must start with $.");
    if (path === "$") return value;

    const tokens = [];
    const tokenPattern = /\.([A-Za-z_$][\w$-]*)|\[['"]([^'"]+)['"]\]|\[(\d+)\]|\[\*\]|\.\*/g;
    let match;
    while ((match = tokenPattern.exec(path))) {
      if (match[0] === "[*]" || match[0] === ".*") tokens.push({ type: "wildcard" });
      else if (match[3] !== undefined) tokens.push({ type: "index", value: Number(match[3]) });
      else tokens.push({ type: "property", value: match[1] ?? match[2] });
    }

    const consumed = tokens.map((token) => token.type === "property" ? ".x" : token.type === "index" ? "[0]" : "[*]").join("");
    if (!tokens.length && path !== "$") throw new Error("Unsupported JSONPath expression.");

    let current = [value];
    for (const token of tokens) {
      const next = [];
      for (const item of current) {
        if (token.type === "property" && item != null && Object.prototype.hasOwnProperty.call(Object(item), token.value)) next.push(item[token.value]);
        else if (token.type === "index" && Array.isArray(item) && token.value < item.length) next.push(item[token.value]);
        else if (token.type === "wildcard") {
          if (Array.isArray(item)) next.push(...item);
          else if (isPlainObject(item)) next.push(...Object.values(item));
        }
      }
      current = next;
    }
    return current.length === 1 ? current[0] : current;
  }

  // ---------- Mock data ----------

  const mockPools = {
    firstNames: ["Mina", "Luka", "Sara", "Nikola", "Lejla", "Marko", "Ema", "Ivan", "Ana", "Adnan"],
    lastNames: ["Petrović", "Jović", "Kovačević", "Hadžić", "Nikolić", "Babić", "Milić", "Marković"],
    domains: ["example.com", "devmail.io", "sample.net", "typeer.app"],
    cities: ["Sarajevo", "Banja Luka", "Mostar", "Tuzla", "Belgrade", "Novi Sad", "Zagreb", "Split"],
    countries: ["Bosnia and Herzegovina", "Serbia", "Croatia", "Montenegro"],
    roles: ["admin", "developer", "manager", "operator", "viewer"],
    companies: ["Northstar Labs", "Pixel Forge", "CoreStack", "Orbit Systems", "Blue Peak"]
  };

  function randomItem(items, seed) {
    return items[Math.abs(seed) % items.length];
  }

  function seededNumber(seed) {
    const value = Math.sin(seed * 999.91) * 43758.5453;
    return value - Math.floor(value);
  }

  function generateMock(value, count, keepShape = true) {
    if (Array.isArray(value)) {
      const template = value[0] ?? {};
      return Array.from({ length: count }, (_, index) => mockFromTemplate(template, index + 1, "item"));
    }
    if (keepShape) return Array.from({ length: count }, (_, index) => mockFromTemplate(value, index + 1, "root"));
    const schema = inferSchema(value, "Root");
    return Array.from({ length: count }, (_, index) => mockFromSchema(schema, index + 1, "root"));
  }

  function mockFromTemplate(template, seed, key) {
    if (template === null || template === undefined) return mockValueForKey(key, "string", seed);
    if (Array.isArray(template)) {
      const sample = template[0] ?? "value";
      const length = Math.max(1, Math.min(3, template.length || 2));
      return Array.from({ length }, (_, index) => mockFromTemplate(sample, seed * 7 + index, singularize(key)));
    }
    if (isPlainObject(template)) {
      return Object.fromEntries(Object.entries(template).map(([field, item], index) => [field, mockFromTemplate(item, seed * 31 + index, field)]));
    }
    return mockValueForKey(key, detectStringKind(String(template)) === "string" ? typeof template : detectStringKind(String(template)), seed, template);
  }

  function mockFromSchema(schema, seed, key) {
    switch (schema.kind) {
      case "object": return Object.fromEntries(Object.entries(schema.fields).map(([field, item], index) => [field, mockFromSchema(item, seed * 31 + index, field)]));
      case "array": return Array.from({ length: 2 }, (_, index) => mockFromSchema(schema.item, seed * 7 + index, singularize(key)));
      default: return mockValueForKey(key, schema.kind, seed);
    }
  }

  function mockValueForKey(key, kind, seed, original) {
    const normalized = String(key).toLowerCase();
    const first = randomItem(mockPools.firstNames, seed);
    const last = randomItem(mockPools.lastNames, seed * 3);
    const random = seededNumber(seed);

    if (/^(id|.*_id|.*Id)$/.test(key)) return Math.floor(1000 + random * 900000);
    if (normalized.includes("uuid") || kind === "uuid") return pseudoUuid(seed);
    if (normalized.includes("email") || kind === "email") return `${toSnake(first)}.${toSnake(last)}${seed}@${randomItem(mockPools.domains, seed)}`.toLowerCase();
    if (normalized.includes("first") && normalized.includes("name")) return first;
    if (normalized.includes("last") && normalized.includes("name")) return last;
    if (normalized === "name" || normalized.includes("full_name") || normalized.includes("fullname")) return `${first} ${last}`;
    if (normalized.includes("username")) return `${toSnake(first)}${Math.floor(random * 999)}`;
    if (normalized.includes("phone")) return `+387 6${Math.floor(10 + random * 89)} ${Math.floor(100 + random * 899)} ${Math.floor(100 + seededNumber(seed + 1) * 899)}`;
    if (normalized.includes("city")) return randomItem(mockPools.cities, seed);
    if (normalized.includes("country")) return randomItem(mockPools.countries, seed);
    if (normalized.includes("company") || normalized.includes("organization")) return randomItem(mockPools.companies, seed);
    if (normalized.includes("role")) return randomItem(mockPools.roles, seed);
    if (normalized.includes("url") || normalized.includes("website") || kind === "url") return `https://${randomItem(mockPools.domains, seed)}/users/${toKebab(`${first}-${last}`)}`;
    if (normalized.includes("ip")) return `192.168.${Math.floor(random * 254)}.${Math.floor(seededNumber(seed + 4) * 254) + 1}`;
    if (normalized.includes("date") || normalized.includes("time") || kind === "date" || kind === "datetime") {
      const date = new Date(Date.UTC(2026, 0, 1) + Math.floor(random * 365 * 24 * 60 * 60 * 1000));
      return kind === "date" ? date.toISOString().slice(0, 10) : date.toISOString();
    }
    if (kind === "boolean" || typeof original === "boolean") return random > 0.5;
    if (kind === "integer" || typeof original === "number" && Number.isInteger(original)) return Math.floor(random * 10000);
    if (kind === "number" || typeof original === "number") return Number((random * 10000).toFixed(2));
    return `${capitalize(toCamel(key) || "Value")} ${seed}`;
  }

  function pseudoUuid(seed) {
    const hex = Array.from({ length: 32 }, (_, index) => Math.floor(seededNumber(seed * 31 + index) * 16).toString(16)).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }

  // ---------- Codecs ----------

  async function runCodec(text, action) {
    switch (action) {
      case "base64-encode": return utf8ToBase64(text);
      case "base64-decode": return base64ToUtf8(text.trim());
      case "url-encode": return encodeURIComponent(text);
      case "url-decode": return decodeURIComponent(text.replace(/\+/g, "%20"));
      case "html-encode": return text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
      case "html-decode": {
        const node = document.createElement("textarea");
        node.innerHTML = text;
        return node.value;
      }
      case "js-escape": return JSON.stringify(text).slice(1, -1);
      case "js-unescape": return JSON.parse(`"${text.replace(/"/g, '\\"')}"`);
      case "timestamp": return inspectTimestamp(text);
      case "hash": return sha256(text);
      default: return text;
    }
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
    return btoa(binary);
  }

  function base64ToUtf8(text) {
    const normalized = text.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  function inspectTimestamp(text) {
    const input = text.trim();
    let milliseconds;
    let source;
    if (/^-?\d{10}$/.test(input)) {
      milliseconds = Number(input) * 1000;
      source = "Unix seconds";
    } else if (/^-?\d{13}$/.test(input)) {
      milliseconds = Number(input);
      source = "Unix milliseconds";
    } else {
      milliseconds = Date.parse(input);
      source = "Date string";
    }
    if (!Number.isFinite(milliseconds)) throw new Error("Enter a Unix timestamp or a valid date string.");
    const date = new Date(milliseconds);
    if (Number.isNaN(date.getTime())) throw new Error("Timestamp is outside the supported date range.");
    return [
      `Source: ${source}`,
      `ISO 8601: ${date.toISOString()}`,
      `UTC: ${date.toUTCString()}`,
      `Local: ${date.toString()}`,
      `Unix seconds: ${Math.floor(milliseconds / 1000)}`,
      `Unix milliseconds: ${milliseconds}`
    ].join("\n");
  }

  async function sha256(text) {
    if (!crypto?.subtle) throw new Error("SHA-256 requires a secure browser context or localhost.");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  // ---------- History ----------

  const HISTORY_KEY = "typeer-history-v1";
  const THEME_KEY = "typeer-theme";

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch { return false; }
  }

  function storageRemove(key) {
    try { window.localStorage.removeItem(key); return true; } catch { return false; }
  }

  function getHistory() {
    try { return JSON.parse(storageGet(HISTORY_KEY) || "[]"); }
    catch { return []; }
  }

  function saveHistory(entry) {
    const history = getHistory();
    const compact = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      tab: state.activeTab,
      inputFormat: elements.inputFormat.value,
      outputFormat: elements.outputFormat.value,
      generatorFormat: elements.generatorFormat.value,
      transformAction: elements.transformAction.value,
      input: elements.input.value.slice(0, 250000),
      output: elements.output.value.slice(0, 250000)
    };
    const duplicate = history.findIndex((item) => item.tab === compact.tab && item.input === compact.input && item.output === compact.output);
    if (duplicate >= 0) history.splice(duplicate, 1);
    history.unshift(compact);
    storageSet(HISTORY_KEY, JSON.stringify(history.slice(0, 20)));
  }

  function renderHistory() {
    const history = getHistory();
    if (!history.length) {
      elements.historyList.innerHTML = '<div class="empty-state">No saved operations yet.<br />Run a tool and it will appear here.</div>';
      return;
    }
    elements.historyList.innerHTML = history.map((item) => {
      const time = new Date(item.timestamp).toLocaleString();
      const preview = escapeHtml(item.input.slice(0, 220));
      return `<button class="history-item" data-history-id="${item.id}">
        <span class="history-item-top"><span>${capitalize(item.tab)}</span><small>${escapeHtml(time)}</small></span>
        <pre>${preview}</pre>
      </button>`;
    }).join("");

    $$("[data-history-id]").forEach((button) => button.addEventListener("click", () => {
      const item = history.find((entry) => entry.id === button.dataset.historyId);
      if (!item) return;
      activateTab(item.tab);
      elements.inputFormat.value = item.inputFormat || "auto";
      elements.outputFormat.value = item.outputFormat || "json";
      elements.generatorFormat.value = item.generatorFormat || "typescript";
      elements.transformAction.value = item.transformAction || "sort";
      elements.input.value = item.input;
      elements.output.value = item.output;
      updateStats();
      validateInput();
      closeHistory();
      showToast("History item restored");
    }));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function openHistory() {
    renderHistory();
    elements.historyDrawer.classList.add("open");
    elements.historyDrawer.setAttribute("aria-hidden", "false");
  }

  function closeHistory() {
    elements.historyDrawer.classList.remove("open");
    elements.historyDrawer.setAttribute("aria-hidden", "true");
  }

  // ---------- Main operations ----------

  async function runOperation() {
    const text = elements.input.value;
    if (!text.trim()) {
      showToast("Paste or load some input first", true);
      setStatus(elements.operationState, "Input required", "invalid");
      return;
    }

    setStatus(elements.operationState, "Working", "working");
    elements.runBtn.disabled = true;

    try {
      let output;
      if (state.activeTab === "codecs") {
        output = await runCodec(text, elements.codecAction.value);
      } else {
        const parsed = parseInput(text, elements.inputFormat.value);
        state.parsedInput = parsed.value;
        state.detectedFormat = parsed.format;
        elements.detectedBadge.textContent = `${parsed.format.toUpperCase()} detected`;

        switch (state.activeTab) {
          case "convert":
            output = serialize(parsed.value, elements.outputFormat.value, elements.prettyOutput.checked);
            break;
          case "generate":
            output = generateCode(parsed.value, elements.generatorFormat.value, elements.rootName.value);
            break;
          case "transform":
            output = JSON.stringify(transformData(parsed.value, elements.transformAction.value), null, 2);
            break;
          case "compare": {
            if (!elements.compare.value.trim()) throw new Error("Paste the second payload in the comparison input.");
            const second = parseInput(elements.compare.value, "auto");
            const differences = compareValues(parsed.value, second.value, {
              ignoreArrayOrder: elements.ignoreArrayOrder.checked,
              ignorePaths: elements.ignorePaths.value.split(",")
            });
            output = formatDiff(differences);
            break;
          }
          case "query": {
            const result = queryJsonPath(parsed.value, elements.queryPath.value);
            output = JSON.stringify(result, null, 2);
            break;
          }
          case "mock": {
            const count = Math.max(1, Math.min(1000, Number(elements.mockCount.value) || 5));
            output = JSON.stringify(generateMock(parsed.value, count, elements.mockKeepShape.checked), null, 2);
            break;
          }
          default:
            output = JSON.stringify(parsed.value, null, 2);
        }
      }

      elements.output.value = String(output ?? "");
      updateStats();
      setStatus(elements.operationState, "Completed", "valid");
      saveHistory();
    } catch (error) {
      elements.output.value = `Error: ${error.message || error}`;
      updateStats();
      setStatus(elements.operationState, "Failed", "invalid");
      showToast(error.message || "Operation failed", true);
    } finally {
      elements.runBtn.disabled = false;
    }
  }

  function validateInput() {
    const text = elements.input.value;
    updateStats();
    if (!text.trim()) {
      elements.detectedBadge.textContent = "Waiting for data";
      setStatus(elements.validationState, "No input", "neutral");
      return;
    }

    const requested = elements.inputFormat.value;
    const detected = requested === "auto" ? detectFormat(text) : requested;
    state.detectedFormat = detected;
    elements.detectedBadge.textContent = `${detected.toUpperCase()} detected`;

    if (detected === "text") {
      setStatus(elements.validationState, "Text ready", "valid");
      return;
    }

    try {
      parseInput(text, detected);
      setStatus(elements.validationState, `Valid ${detected.toUpperCase()}`, "valid");
    } catch (error) {
      setStatus(elements.validationState, error.message.slice(0, 72), "invalid");
    }
  }

  function activateTab(tab) {
    state.activeTab = tab;
    elements.tabs.forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
    elements.optionGroups.forEach((group) => group.classList.add("hidden"));
    elements.comparePanel.classList.add("hidden");

    const groupMap = {
      convert: "#convertOptions",
      generate: "#generateOptions",
      transform: "#transformOptions",
      query: "#queryOptions",
      mock: "#mockOptions",
      codecs: "#codecOptions"
    };
    const target = groupMap[tab];
    if (target) $(target).classList.remove("hidden");
    if (tab === "compare") elements.comparePanel.classList.remove("hidden");

    const labels = {
      convert: "Convert",
      generate: "Generate",
      transform: "Transform",
      compare: "Compare",
      query: "Query",
      mock: "Generate",
      codecs: "Run"
    };
    elements.runBtn.querySelector("span").textContent = labels[tab] || "Run";
    elements.output.value = "";
    updateStats();
    setStatus(elements.operationState, "Ready", "neutral");
  }

  function swapInputOutput() {
    if (!elements.output.value) return;
    const previousInput = elements.input.value;
    elements.input.value = elements.output.value;
    elements.output.value = previousInput;
    elements.inputFormat.value = "auto";
    validateInput();
    updateStats();
  }

  function downloadOutput() {
    if (!elements.output.value) return showToast("There is no output to download", true);
    const extensions = {
      json: "json", yaml: "yaml", xml: "xml", csv: "csv", query: "txt",
      typescript: "ts", csharp: "cs", go: "go", python: "py", java: "java", kotlin: "kt",
      rust: "rs", swift: "swift", zod: "ts", jsonschema: "schema.json", graphql: "graphql",
      sql: "sql", prisma: "prisma"
    };
    let key = "txt";
    if (state.activeTab === "convert") key = elements.outputFormat.value;
    else if (state.activeTab === "generate") key = elements.generatorFormat.value;
    const extension = extensions[key] || "txt";
    const blob = new Blob([elements.output.value], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `typeer-output.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function copyOutput() {
    if (!elements.output.value) return showToast("There is no output to copy", true);
    try {
      await navigator.clipboard.writeText(elements.output.value);
      showToast("Copied to clipboard");
    } catch {
      elements.output.select();
      document.execCommand("copy");
      showToast("Copied to clipboard");
    }
  }

  function loadFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      elements.input.value = String(reader.result || "");
      const extension = file.name.split(".").pop().toLowerCase();
      const map = { json: "json", yaml: "yaml", yml: "yaml", xml: "xml", csv: "csv", txt: "auto" };
      elements.inputFormat.value = map[extension] || "auto";
      validateInput();
      showToast(`${file.name} loaded`);
    };
    reader.onerror = () => showToast("Could not read the selected file", true);
    reader.readAsText(file);
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    storageSet(THEME_KEY, next);
    elements.themeBtn.textContent = next === "light" ? "◐" : "☼";
  }

  function initializeTheme() {
    const stored = storageGet(THEME_KEY);
    const preferred = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
    const theme = stored || preferred;
    document.documentElement.dataset.theme = theme;
    elements.themeBtn.textContent = theme === "light" ? "◐" : "☼";
  }

  // ---------- Events ----------

  elements.tabs.forEach((button) => button.addEventListener("click", () => activateTab(button.dataset.tab)));
  elements.runBtn.addEventListener("click", runOperation);
  elements.clearBtn.addEventListener("click", () => {
    elements.input.value = "";
    elements.output.value = "";
    elements.compare.value = "";
    validateInput();
    updateStats();
    setStatus(elements.operationState, "Ready", "neutral");
  });
  elements.sampleBtn.addEventListener("click", () => {
    elements.input.value = JSON.stringify(samplePayload, null, 2);
    elements.inputFormat.value = "json";
    validateInput();
  });
  elements.swapBtn.addEventListener("click", swapInputOutput);
  elements.copyBtn.addEventListener("click", copyOutput);
  elements.downloadBtn.addEventListener("click", downloadOutput);
  elements.themeBtn.addEventListener("click", toggleTheme);
  elements.fileInput.addEventListener("change", (event) => loadFile(event.target.files?.[0]));
  elements.input.addEventListener("input", validateInput);
  elements.input.addEventListener("scroll", () => { elements.inputLines.scrollTop = elements.input.scrollTop; });
  elements.output.addEventListener("scroll", () => { elements.outputLines.scrollTop = elements.output.scrollTop; });
  elements.inputFormat.addEventListener("change", validateInput);
  elements.openHistoryBtn.addEventListener("click", openHistory);
  $$('[data-close-drawer]').forEach((element) => element.addEventListener("click", closeHistory));
  elements.clearHistoryBtn.addEventListener("click", () => {
    storageRemove(HISTORY_KEY);
    renderHistory();
    showToast("History cleared");
  });

  elements.input.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      const start = elements.input.selectionStart;
      const end = elements.input.selectionEnd;
      elements.input.value = `${elements.input.value.slice(0, start)}  ${elements.input.value.slice(end)}`;
      elements.input.selectionStart = elements.input.selectionEnd = start + 2;
      validateInput();
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      runOperation();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "h") {
      event.preventDefault();
      openHistory();
    }
    if (event.key === "Escape") closeHistory();
  });

  // ---------- Initialization ----------

  initializeTheme();
  updateStats();
  validateInput();
})();
