// Сгенерировано esm-styles v2 из src/ts-plugin.ts — не редактировать.
const __esm_styles_url = require("node:url").pathToFileURL(__filename).href;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// v2/src/ts-plugin.ts
var ts_plugin_exports = {};
__export(ts_plugin_exports, {
  default: () => ts_plugin_default
});
module.exports = __toCommonJS(ts_plugin_exports);
var import_node_path4 = __toESM(require("node:path"), 1);

// v2/src/pipeline.ts
var import_node_path2 = __toESM(require("node:path"), 1);
var import_typescript2 = __toESM(require("typescript"), 1);

// v2/src/skeleton.ts
var import_typescript = __toESM(require("typescript"), 1);
var kebabToCamel = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
var isClassWord = (c) => /^[A-Za-z][A-Za-z0-9-]*$/.test(c);
var words = (text) => text.split(/\s+/).filter(Boolean);
var constInitializer = (sf, name) => {
  let found;
  const search = (node) => {
    if (found) return;
    if (import_typescript.default.isVariableDeclaration(node) && import_typescript.default.isIdentifier(node.name) && node.name.text === name && node.initializer) {
      found = node.initializer;
      return;
    }
    node.forEachChild(search);
  };
  search(sf);
  return found;
};
var readClassExpr = (node, out, seen) => {
  if (import_typescript.default.isJsxExpression(node)) {
    if (node.expression) readClassExpr(node.expression, out, seen);
    return;
  }
  if (import_typescript.default.isParenthesizedExpression(node) || import_typescript.default.isAsExpression(node) || import_typescript.default.isSatisfiesExpression(node) || import_typescript.default.isNonNullExpression(node) || import_typescript.default.isSpreadElement(node)) {
    readClassExpr(node.expression, out, seen);
    return;
  }
  if (import_typescript.default.isStringLiteral(node) || import_typescript.default.isNoSubstitutionTemplateLiteral(node)) {
    out.words.push(...words(node.text));
    return;
  }
  if (import_typescript.default.isTemplateExpression(node)) {
    out.words.push(...words(node.head.text));
    for (const span of node.templateSpans) {
      readClassExpr(span.expression, out, seen);
      out.words.push(...words(span.literal.text));
    }
    return;
  }
  if (import_typescript.default.isObjectLiteralExpression(node)) {
    for (const p of node.properties) {
      if ((import_typescript.default.isPropertyAssignment(p) || import_typescript.default.isShorthandPropertyAssignment(p)) && (import_typescript.default.isIdentifier(p.name) || import_typescript.default.isStringLiteral(p.name))) {
        out.words.push(...words(p.name.text));
        continue;
      }
      out.open = true;
    }
    return;
  }
  if (import_typescript.default.isArrayLiteralExpression(node)) {
    for (const el of node.elements) readClassExpr(el, out, seen);
    return;
  }
  if (import_typescript.default.isConditionalExpression(node)) {
    readClassExpr(node.whenTrue, out, seen);
    readClassExpr(node.whenFalse, out, seen);
    return;
  }
  if (import_typescript.default.isBinaryExpression(node)) {
    const kind = node.operatorToken.kind;
    if (kind === import_typescript.default.SyntaxKind.AmpersandAmpersandToken) {
      readClassExpr(node.right, out, seen);
      return;
    }
    if (kind === import_typescript.default.SyntaxKind.BarBarToken || kind === import_typescript.default.SyntaxKind.QuestionQuestionToken || kind === import_typescript.default.SyntaxKind.PlusToken) {
      readClassExpr(node.left, out, seen);
      readClassExpr(node.right, out, seen);
      return;
    }
    out.open = true;
    return;
  }
  if (import_typescript.default.isCallExpression(node)) {
    if (import_typescript.default.isPropertyAccessExpression(node.expression)) {
      readClassExpr(node.expression.expression, out, seen);
      if (node.expression.name.text === "concat") {
        for (const arg of node.arguments) readClassExpr(arg, out, seen);
      }
      return;
    }
    for (const arg of node.arguments) readClassExpr(arg, out, seen);
    return;
  }
  if (import_typescript.default.isIdentifier(node)) {
    if (node.text === "undefined") return;
    const sf = node.getSourceFile();
    const key = `${sf.fileName}::${node.text}`;
    if (seen.has(key)) return;
    seen.add(key);
    const init2 = constInitializer(sf, node.text);
    if (init2) readClassExpr(init2, out, seen);
    else out.open = true;
    return;
  }
  if (node.kind === import_typescript.default.SyntaxKind.TrueKeyword || node.kind === import_typescript.default.SyntaxKind.FalseKeyword || node.kind === import_typescript.default.SyntaxKind.NullKeyword || import_typescript.default.isNumericLiteral(node)) {
    return;
  }
  out.open = true;
};
var readClasses = (initializer) => {
  const out = { words: [], open: false };
  readClassExpr(initializer, out, /* @__PURE__ */ new Set());
  out.words = [...new Set(out.words)].filter(isClassWord).map(kebabToCamel);
  return out;
};
var collectJsxIn = (node, out) => {
  if (import_typescript.default.isJsxElement(node) || import_typescript.default.isJsxSelfClosingElement(node)) {
    out.push(node);
    return;
  }
  node.forEachChild((child) => collectJsxIn(child, out));
};
var mergeNode = (target, source) => {
  for (const cls of source.classes)
    if (!target.classes.includes(cls)) target.classes.push(cls);
  for (const usage of source.components) {
    const existing = target.components.find((u) => u.name === usage.name);
    if (!existing) target.components.push(usage);
    else if (usage.slot) {
      if (existing.slot) mergeNode(existing.slot, usage.slot);
      else existing.slot = usage.slot;
    }
  }
  target.free = target.free || source.free;
  target.openClasses = target.openClasses || source.openClasses;
  target.slot = target.slot || source.slot;
  for (const child of source.children) {
    const existing = target.children.find((c) => c.tag === child.tag);
    if (existing) mergeNode(existing, child);
    else target.children.push(child);
  }
};
var emptyNode = (tag) => ({
  tag,
  classes: [],
  children: [],
  components: [],
  free: false,
  openClasses: false,
  slot: false
});
var attachElement = (el, parent) => {
  const opening = import_typescript.default.isJsxElement(el) ? el.openingElement : el;
  const tag = opening.tagName.getText();
  if (tag.includes(".")) {
    if (import_typescript.default.isJsxElement(el)) {
      for (const child of el.children) visitJsxChild(child, parent);
    }
    return;
  }
  if (/^[A-Z]/.test(tag)) {
    let slot;
    if (import_typescript.default.isJsxElement(el) && el.children.length) {
      const content = emptyNode("#slot");
      for (const child of el.children) visitJsxChild(child, content);
      if (content.children.length || content.components.length || content.free)
        slot = content;
    }
    let read = { words: [], open: false };
    for (const attr of opening.attributes.properties) {
      if (import_typescript.default.isJsxAttribute(attr) && attr.name.getText() === "className" && attr.initializer) {
        read = readClasses(attr.initializer);
      }
    }
    const classes = read.words;
    const existing2 = parent.components.find((u) => u.name === tag);
    if (!existing2) {
      parent.components.push({ name: tag, slot, classes, open: read.open });
    } else {
      existing2.open = existing2.open || read.open;
      if (slot) {
        if (existing2.slot) mergeNode(existing2.slot, slot);
        else existing2.slot = slot;
      }
      for (const cls of classes) {
        if (!existing2.classes?.includes(cls)) {
          existing2.classes = [...existing2.classes ?? [], cls];
        }
      }
    }
    return;
  }
  const node = buildNode(el);
  if (!node) return;
  const existing = parent.children.find((c) => c.tag === node.tag);
  if (existing) mergeNode(existing, node);
  else parent.children.push(node);
};
var visitJsxChild = (child, parent) => {
  if (import_typescript.default.isJsxElement(child) || import_typescript.default.isJsxSelfClosingElement(child)) {
    attachElement(child, parent);
    return;
  }
  if (import_typescript.default.isJsxFragment(child)) {
    for (const c of child.children) visitJsxChild(c, parent);
    return;
  }
  if (import_typescript.default.isJsxExpression(child) && child.expression) {
    if (import_typescript.default.isIdentifier(child.expression) && child.expression.text === "children") {
      parent.slot = true;
      return;
    }
    const found = [];
    collectJsxIn(child.expression, found);
    for (const el of found) attachElement(el, parent);
  }
};
var buildNode = (jsx, dynamicTag = false) => {
  const opening = import_typescript.default.isJsxElement(jsx) ? jsx.openingElement : jsx;
  const tag = opening.tagName.getText();
  if (/^[A-Z]/.test(tag) && !dynamicTag) return void 0;
  const node = emptyNode(dynamicTag ? "" : tag);
  for (const attr of opening.attributes.properties) {
    if (!import_typescript.default.isJsxAttribute(attr)) continue;
    const attrName = attr.name.getText();
    if (attrName === "className" && attr.initializer) {
      const read = readClasses(attr.initializer);
      node.classes.push(...read.words);
      node.openClasses = node.openClasses || read.open;
    }
    if (attrName === "dangerouslySetInnerHTML" || attrName === "data-content")
      node.free = true;
  }
  node.classes = [...new Set(node.classes)].filter(isClassWord).map(kebabToCamel);
  if (import_typescript.default.isJsxElement(jsx)) {
    for (const child of jsx.children) visitJsxChild(child, node);
  }
  return node;
};
var unwrapJsx = (expr) => {
  let e = expr;
  while (import_typescript.default.isParenthesizedExpression(e)) e = e.expression;
  if (import_typescript.default.isJsxElement(e) || import_typescript.default.isJsxSelfClosingElement(e) || import_typescript.default.isJsxFragment(e))
    return e;
  return void 0;
};
var slotsOfChildren = (jsx) => {
  const slots = [];
  const children = import_typescript.default.isJsxElement(jsx) ? jsx.children : import_typescript.default.isJsxFragment(jsx) ? jsx.children : [];
  for (const child of children) {
    if (import_typescript.default.isJsxElement(child) || import_typescript.default.isJsxSelfClosingElement(child)) {
      slots.push([child]);
      continue;
    }
    if (import_typescript.default.isJsxFragment(child)) {
      slots.push(...slotsOfChildren(child));
      continue;
    }
    if (import_typescript.default.isJsxExpression(child) && child.expression) {
      const found = [];
      collectJsxIn(child.expression, found);
      if (found.length) slots.push(found);
    }
  }
  return slots;
};
var carriesClass = (el, name) => {
  const opening = import_typescript.default.isJsxElement(el) ? el.openingElement : el;
  for (const attr of opening.attributes.properties) {
    if (import_typescript.default.isJsxAttribute(attr) && attr.name.getText() === "className" && attr.initializer && readClasses(attr.initializer).words.includes(name)) {
      return true;
    }
  }
  return false;
};
var tagNameOf = (el) => (import_typescript.default.isJsxElement(el) ? el.openingElement : el).tagName.getText();
var isComponentEl = (el) => /^[A-Z]/.test(tagNameOf(el));
var isDynamicTag = (el, known) => isComponentEl(el) && !known.has(tagNameOf(el).split(".")[0]);
var findBoundary = (rootJsx, name, known) => {
  let level = import_typescript.default.isJsxFragment(rootJsx) ? slotsOfChildren(rootJsx) : [[rootJsx]];
  while (level.length) {
    const bearing = level.filter(
      (slot) => slot.some((el) => carriesClass(el, name))
    );
    if (bearing.length > 1) return { kind: "none" };
    if (bearing.length === 1) {
      const alternatives = bearing[0].filter((el) => carriesClass(el, name));
      const elements = alternatives.filter(
        (el) => !isComponentEl(el) || isDynamicTag(el, known)
      );
      if (!elements.length) return { kind: "forwarded" };
      const nodes = elements.map((el) => buildNode(el, isDynamicTag(el, known))).filter((n) => !!n);
      if (!nodes.length) return { kind: "forwarded" };
      const node = nodes[0];
      const tagKnown = !!node.tag && nodes.every((n) => n.tag === node.tag);
      for (const other of nodes.slice(1)) mergeNode(node, other);
      return { kind: "element", node, tagKnown };
    }
    const next = [];
    for (const slot of level) {
      for (const el of slot) next.push(...slotsOfChildren(el));
    }
    level = next;
  }
  return { kind: "none" };
};
var unwrapHoc = (expr) => {
  if (import_typescript.default.isArrowFunction(expr) || import_typescript.default.isFunctionExpression(expr)) return expr;
  if (import_typescript.default.isCallExpression(expr)) {
    for (const arg of expr.arguments) {
      const inner = unwrapHoc(arg);
      if (inner) return inner;
    }
  }
  return void 0;
};
var findRootJsx = (fn) => {
  const body = fn.body;
  if (!body) return void 0;
  if (import_typescript.default.isBlock(body)) {
    for (const statement of body.statements) {
      if (import_typescript.default.isReturnStatement(statement) && statement.expression) {
        return unwrapJsx(statement.expression);
      }
    }
    return void 0;
  }
  return unwrapJsx(body);
};
var extractComponents = (filePath, sourceText) => {
  const sourceFile = import_typescript.default.createSourceFile(
    filePath,
    sourceText,
    import_typescript.default.ScriptTarget.Latest,
    true,
    import_typescript.default.ScriptKind.TSX
  );
  const candidates = [];
  const known = /* @__PURE__ */ new Set();
  sourceFile.forEachChild((node) => {
    if (import_typescript.default.isImportDeclaration(node) && node.importClause) {
      const clause = node.importClause;
      if (clause.name) known.add(clause.name.text);
      const bindings = clause.namedBindings;
      if (bindings && import_typescript.default.isNamedImports(bindings)) {
        for (const el of bindings.elements) known.add(el.name.text);
      }
      if (bindings && import_typescript.default.isNamespaceImport(bindings)) {
        known.add(bindings.name.text);
      }
    }
    if (import_typescript.default.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (!import_typescript.default.isIdentifier(decl.name)) continue;
        known.add(decl.name.text);
        if (!decl.initializer) continue;
        const fn = unwrapHoc(decl.initializer);
        if (fn) candidates.push({ name: decl.name.text, fn });
      }
    }
    if (import_typescript.default.isFunctionDeclaration(node) && node.name) {
      known.add(node.name.text);
      candidates.push({ name: node.name.text, fn: node });
    }
  });
  const skeletons = [];
  for (const { name, fn } of candidates) {
    if (!/^[A-Z]/.test(name)) continue;
    let jsx = findRootJsx(fn);
    if (!jsx) continue;
    const found = findBoundary(jsx, name, known);
    if (found.kind === "forwarded") {
      const root2 = emptyNode("");
      root2.openClasses = true;
      root2.unknownTree = true;
      skeletons.push({ name, root: root2, styled: true, rootTagKnown: false });
      continue;
    }
    if (found.kind === "none") {
      const plain = !import_typescript.default.isJsxFragment(jsx) && !isComponentEl(jsx);
      const root2 = plain ? buildNode(jsx) : emptyNode("#fragment");
      if (!root2) continue;
      if (!plain) {
        const children = import_typescript.default.isJsxFragment(jsx) ? jsx.children : [jsx];
        for (const child of children) visitJsxChild(child, root2);
      }
      skeletons.push({ name, root: root2, styled: false, rootTagKnown: true });
      continue;
    }
    const root = found.node;
    root.classes = root.classes.filter((c) => c !== name);
    skeletons.push({ name, root, styled: true, rootTagKnown: found.tagKnown });
  }
  return skeletons;
};
var extractImports = (filePath, sourceText) => {
  const sourceFile = import_typescript.default.createSourceFile(
    filePath,
    sourceText,
    import_typescript.default.ScriptTarget.Latest,
    true,
    import_typescript.default.ScriptKind.TSX
  );
  const imports = /* @__PURE__ */ new Map();
  sourceFile.forEachChild((node) => {
    if (!import_typescript.default.isImportDeclaration(node) || !node.importClause) return;
    if (!import_typescript.default.isStringLiteral(node.moduleSpecifier)) return;
    const spec = node.moduleSpecifier.text;
    const clause = node.importClause;
    if (clause.name) imports.set(clause.name.text, spec);
    if (clause.namedBindings && import_typescript.default.isNamedImports(clause.namedBindings)) {
      for (const el of clause.namedBindings.elements) {
        imports.set(el.name.text, spec);
      }
    }
  });
  return imports;
};

// v2/src/host.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var diskHost = {
  readFile: (abs) => {
    try {
      return import_node_fs.default.readFileSync(abs, "utf8");
    } catch {
      return void 0;
    }
  },
  listFiles: (dir, extensions) => {
    try {
      return import_node_fs.default.readdirSync(dir, { recursive: true }).map((f) => import_node_path.default.normalize(f)).filter((f) => extensions.some((ext) => f.endsWith(ext)));
    } catch {
      return [];
    }
  },
  fileExists: (abs) => {
    try {
      return import_node_fs.default.statSync(abs).isFile();
    } catch {
      return false;
    }
  }
};

// v2/src/pipeline.ts
var cloneNode = (node) => ({
  tag: node.tag,
  classes: [...node.classes],
  children: node.children.map(cloneNode),
  components: node.components.map((u) => ({
    name: u.name,
    slot: u.slot ? cloneNode(u.slot) : void 0,
    classes: u.classes ? [...u.classes] : void 0,
    open: u.open
  })),
  free: node.free,
  openClasses: node.openClasses,
  unknownTree: node.unknownTree,
  slot: node.slot
});
var attachChild = (parent, child) => {
  const existing = parent.children.find((c) => c.tag === child.tag);
  if (existing) mergeNode(existing, child);
  else parent.children.push(child);
};
var findSlot = (node) => {
  if (node.slot) return node;
  for (const child of node.children) {
    const found = findSlot(child);
    if (found) return found;
  }
  return void 0;
};
var loadProject = (appRoot, renders = {}, host = diskHost) => {
  const tsxFiles = host.listFiles(appRoot, [".tsx"]).filter((f) => !f.includes("node_modules") && !f.startsWith(".")).sort();
  const components = [];
  const importsBySource = /* @__PURE__ */ new Map();
  for (const rel of tsxFiles) {
    const abs = import_node_path2.default.join(appRoot, rel);
    const text = host.readFile(abs);
    if (text === void 0) continue;
    for (const skeleton of extractComponents(abs, text)) {
      components.push({ ...skeleton, source: rel });
    }
    importsBySource.set(rel, extractImports(abs, text));
  }
  const fileSet = new Set(tsxFiles);
  const byName = /* @__PURE__ */ new Map();
  for (const c of components) {
    if (!byName.has(c.name)) byName.set(c.name, []);
    byName.get(c.name).push(c);
  }
  for (const [name, list] of byName) {
    const styledDupes = list.filter((c) => c.styled);
    if (styledDupes.length > 1) {
      throw new Error(
        `\u0414\u0432\u0430 \u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u0430-\u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0441 \u0438\u043C\u0435\u043D\u0435\u043C ${name}: ` + styledDupes.map((c) => c.source).join(", ")
      );
    }
  }
  const aliases = [];
  const tsconfigFile = import_node_path2.default.join(appRoot, "tsconfig.json");
  const tsconfigText = host.readFile(tsconfigFile);
  if (tsconfigText !== void 0) {
    const { config } = import_typescript2.default.readConfigFile(tsconfigFile, () => tsconfigText);
    const paths = config?.compilerOptions?.paths ?? {};
    for (const [pattern, targets] of Object.entries(paths)) {
      const target = Array.isArray(targets) ? targets[0] : void 0;
      if (!pattern.endsWith("/*") || typeof target !== "string") continue;
      if (!target.endsWith("/*")) continue;
      aliases.push({ prefix: pattern.slice(0, -1), target: target.slice(0, -1) });
    }
  }
  const resolveImportSource = (fromSource, spec) => {
    let raw;
    if (spec.startsWith(".")) {
      raw = import_node_path2.default.join(import_node_path2.default.dirname(fromSource), spec);
    } else {
      const alias = aliases.find((a) => spec.startsWith(a.prefix));
      if (alias) raw = import_node_path2.default.join(alias.target, spec.slice(alias.prefix.length));
    }
    if (!raw) return void 0;
    const base = import_node_path2.default.normalize(raw);
    const variants = [
      base,
      `${base}.tsx`,
      import_node_path2.default.join(base, "index.tsx"),
      base.replace(/\.(js|jsx|ts)$/, ".tsx")
    ];
    return variants.find((v) => fileSet.has(v));
  };
  const resolveUsageTarget = (name, fromSource) => {
    const list = byName.get(name);
    if (!list) return void 0;
    const local = list.find((c) => c.source === fromSource);
    if (local) return local;
    const spec = importsBySource.get(fromSource)?.get(name);
    if (spec) {
      const target = resolveImportSource(fromSource, spec);
      const imported = target && list.find((c) => c.source === target);
      if (imported) return imported;
    }
    if (list.length === 1) return list[0];
    console.warn(
      `\u043F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0435: \xAB${name}\xBB \u043E\u043F\u0440\u0435\u0434\u0435\u043B\u0451\u043D \u0432 \u043D\u0435\u0441\u043A\u043E\u043B\u044C\u043A\u0438\u0445 \u0444\u0430\u0439\u043B\u0430\u0445 (${list.map((c) => c.source).join(", ")}), \u0438\u043C\u043F\u043E\u0440\u0442 \u0432 ${fromSource} \u043D\u0435 \u0443\u043A\u0430\u0437\u0430\u043B \u043D\u0430 \u043E\u0434\u0438\u043D \u0438\u0437 \u043D\u0438\u0445 \u2014 \u0441\u0447\u0438\u0442\u0430\u044E \u0433\u0440\u0430\u043D\u0438\u0446\u0435\u0439`
    );
    return void 0;
  };
  const resolving = /* @__PURE__ */ new Set();
  const resolved = /* @__PURE__ */ new Map();
  const spliceSlot = (sub, content) => {
    const target = findSlot(sub);
    if (!target) {
      console.warn(
        `\u043F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0435: \u0443 \u043F\u0440\u043E\u0437\u0440\u0430\u0447\u043D\u043E\u0433\u043E \u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u0430 \u043D\u0435\u0442 {children}-\u0441\u043B\u043E\u0442\u0430, \u043F\u0435\u0440\u0435\u0434\u0430\u043D\u043D\u044B\u0435 \u0434\u0435\u0442\u0438 \u043D\u0435 \u043F\u043E\u043F\u0430\u043B\u0438 \u0432 \u0441\u043A\u0435\u043B\u0435\u0442`
      );
      return;
    }
    target.free = target.free || content.free;
    for (const usage of content.components) {
      const existing = target.components.find((u) => u.name === usage.name);
      if (!existing) target.components.push(usage);
    }
    for (const child of content.children) attachChild(target, child);
  };
  const inlineTransparent = (node, fromSource) => {
    const boundaries = [];
    for (const usage of node.components) {
      if (renders[usage.name]) {
        const element = {
          tag: renders[usage.name],
          classes: [...usage.classes ?? []],
          children: [],
          components: [],
          free: false,
          openClasses: usage.open ?? false,
          slot: false
        };
        if (usage.slot) {
          element.free = usage.slot.free;
          for (const child of usage.slot.children)
            attachChild(element, cloneNode(child));
          for (const inner of usage.slot.components)
            element.components.push(inner);
        }
        inlineTransparent(element, fromSource);
        attachChild(node, element);
        continue;
      }
      const entry = resolveUsageTarget(usage.name, fromSource);
      if (!entry || entry.styled) {
        if (!boundaries.find((u) => u.name === usage.name))
          boundaries.push(usage);
        continue;
      }
      const sub = cloneNode(resolveComponent(entry));
      if (usage.slot) spliceSlot(sub, usage.slot);
      if (sub.tag === "#fragment") {
        node.free = node.free || sub.free;
        for (const boundary of sub.components)
          if (!boundaries.find((u) => u.name === boundary.name))
            boundaries.push(boundary);
        for (const child of sub.children) attachChild(node, child);
      } else {
        attachChild(node, sub);
      }
    }
    node.components = boundaries;
    for (const child of node.children) inlineTransparent(child, fromSource);
  };
  const resolveComponent = (entry) => {
    if (resolved.has(entry)) return resolved.get(entry);
    if (resolving.has(entry)) {
      throw new Error(`\u0426\u0438\u043A\u043B \u043F\u0440\u043E\u0437\u0440\u0430\u0447\u043D\u044B\u0445 \u0441\u0443\u0431\u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u043E\u0432 \u0447\u0435\u0440\u0435\u0437 ${entry.name}`);
    }
    resolving.add(entry);
    const root = cloneNode(entry.root);
    inlineTransparent(root, entry.source);
    resolving.delete(entry);
    resolved.set(entry, root);
    return root;
  };
  const styled = components.filter((c) => c.styled).map((c) => ({ ...c, root: resolveComponent(c) }));
  const transparent = components.filter((c) => !c.styled);
  return { components, styled, transparent };
};

// v2/src/lint-core.ts
var import_node_path3 = __toESM(require("node:path"), 1);
var import_typescript3 = __toESM(require("typescript"), 1);

// v2/src/css-props.ts
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_module = require("node:module");
var cssPropertyNames = (() => {
  const names = /* @__PURE__ */ new Set();
  try {
    const file = (0, import_node_module.createRequire)(__esm_styles_url).resolve("csstype/index.d.ts");
    const text = import_node_fs2.default.readFileSync(file, "utf8");
    for (const m of text.matchAll(/^\s+"?([a-z][A-Za-z0-9]*)"?\?:/gm)) {
      names.add(m[1]);
    }
  } catch {
  }
  return names;
})();
var htmlTags = new Set(
  "a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr svg circle ellipse line path polygon polyline rect text g defs use".split(" ")
);
var cssPropertiesKnown = cssPropertyNames.size > 0;

// v2/src/lint-core.ts
var plural = (n, one, few, many) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return many;
  const mod10 = n % 10;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
};
var isCssPropertyName = (key) => key.startsWith("--") || /^[A-Z]/.test(key) || cssPropertyNames.has(key);
var rootLabel = (c) => c.rootTagKnown && c.root.tag ? c.root.tag : `.${c.name}`;
var usesComponent = (node, name) => node.components.some((u) => u.name === name) || node.children.some((child) => usesComponent(child, name));
var findDescendants = (node, tag, prefix, results, chain = []) => {
  for (const child of node.children) {
    const childPath = [...prefix, child.tag];
    if (child.tag === tag) {
      results.push({ node: child, path: childPath, skipped: chain });
    }
    findDescendants(child, tag, childPath, results, [...chain, child]);
  }
};
var lintProject = (project, opts) => {
  const cwd = opts.cwd ?? process.cwd();
  const host = opts.host ?? diskHost;
  const markedKeys = /* @__PURE__ */ new Set();
  const mark = opts.onKey ? (name, kind) => {
    const start = name.getStart();
    const fileName = name.getSourceFile().fileName;
    const at = `${fileName}:${start}`;
    if (markedKeys.has(at)) return;
    markedKeys.add(at);
    opts.onKey({ fileName, start, length: name.getEnd() - start, kind });
  } : () => {
  };
  const skeletons = new Map(project.styled.map((c) => [c.name, c]));
  const warnings = [];
  const warn = (fallback, node, message, severity = "warning") => {
    if (!node) {
      warnings.push({
        file: import_node_path3.default.relative(cwd, fallback),
        fileName: fallback,
        line: 1,
        col: 1,
        start: 0,
        length: 0,
        message,
        severity
      });
      return;
    }
    const sf = node.getSourceFile();
    const start = node.getStart();
    const { line, character } = sf.getLineAndCharacterOfPosition(start);
    warnings.push({
      file: import_node_path3.default.relative(cwd, sf.fileName),
      fileName: sf.fileName,
      line: line + 1,
      col: character + 1,
      start,
      length: node.getEnd() - start,
      message,
      severity
    });
  };
  const coverage = /* @__PURE__ */ new Map();
  const styledExports = /* @__PURE__ */ new Set();
  const coverageOf = (name) => {
    if (!coverage.has(name)) {
      coverage.set(name, { nodes: /* @__PURE__ */ new Set(), classes: /* @__PURE__ */ new Set() });
    }
    return coverage.get(name);
  };
  const sourceCache = /* @__PURE__ */ new Map();
  const loadSource = (abs) => {
    if (!sourceCache.has(abs)) {
      const text = host.readFile(abs);
      sourceCache.set(
        abs,
        text === void 0 ? null : import_typescript3.default.createSourceFile(abs, text, import_typescript3.default.ScriptTarget.Latest, true)
      );
    }
    return sourceCache.get(abs);
  };
  const unwrapExpr = (e) => import_typescript3.default.isSatisfiesExpression(e) || import_typescript3.default.isAsExpression(e) || import_typescript3.default.isParenthesizedExpression(e) ? unwrapExpr(e.expression) : e;
  const constInFile = (sf, name) => {
    let found;
    sf.forEachChild((st) => {
      if (!import_typescript3.default.isVariableStatement(st)) return;
      for (const d of st.declarationList.declarations) {
        if (import_typescript3.default.isIdentifier(d.name) && d.name.text === name && d.initializer) {
          found = d.initializer;
        }
      }
    });
    return found;
  };
  const importOf = (sf, name) => {
    let spec;
    let exported = name;
    sf.forEachChild((st) => {
      if (!import_typescript3.default.isImportDeclaration(st) || !st.importClause) return;
      if (!import_typescript3.default.isStringLiteral(st.moduleSpecifier)) return;
      const nb = st.importClause.namedBindings;
      if (nb && import_typescript3.default.isNamedImports(nb)) {
        for (const el of nb.elements) {
          if (el.name.text === name) {
            spec = st.moduleSpecifier.text;
            exported = el.propertyName?.text ?? name;
          }
        }
      }
      if (st.importClause.name?.text === name) spec = st.moduleSpecifier.text;
    });
    if (!spec || !spec.startsWith(".")) return void 0;
    const base = import_node_path3.default.resolve(import_node_path3.default.dirname(sf.fileName), spec);
    for (const abs of [base, `${base}.ts`]) {
      if (host.fileExists(abs)) {
        const source = loadSource(abs);
        if (source) return { source, exported };
      }
    }
    return void 0;
  };
  const resolvingRefs = /* @__PURE__ */ new Set();
  const literalOf = (expr) => {
    const e = unwrapExpr(expr);
    if (import_typescript3.default.isObjectLiteralExpression(e)) return e;
    if (import_typescript3.default.isIdentifier(e)) {
      const sf = e.getSourceFile();
      const refKey = `${sf.fileName}::${e.text}`;
      if (resolvingRefs.has(refKey)) return void 0;
      resolvingRefs.add(refKey);
      try {
        const local = constInFile(sf, e.text);
        if (local) return literalOf(local);
        const imported = importOf(sf, e.text);
        const init2 = imported && constInFile(imported.source, imported.exported);
        return init2 ? literalOf(init2) : void 0;
      } finally {
        resolvingRefs.delete(refKey);
      }
    }
    if (import_typescript3.default.isPropertyAccessExpression(e)) {
      const base = literalOf(e.expression);
      if (!base) return void 0;
      for (const p of base.properties) {
        if (!import_typescript3.default.isPropertyAssignment(p)) continue;
        const n = import_typescript3.default.isStringLiteral(p.name) ? p.name.text : p.name.getText();
        if (n === e.name.text) return literalOf(p.initializer);
      }
      return void 0;
    }
    return void 0;
  };
  const freeNode = () => ({
    tag: "",
    classes: [],
    children: [],
    components: [],
    free: true,
    openClasses: false,
    slot: false
  });
  const walkStyle = (obj, node, nodePath, component, file, loose = false) => {
    const cov = coverageOf(component);
    cov.nodes.add(node);
    for (const prop of obj.properties) {
      let key;
      let value;
      if (import_typescript3.default.isPropertyAssignment(prop)) {
        key = import_typescript3.default.isStringLiteral(prop.name) ? prop.name.text : prop.name.getText();
        const lit = literalOf(prop.initializer);
        if (!lit) {
          if (cssPropertiesKnown && (loose || node.free || node.openClasses) && !isCssPropertyName(key)) {
            const init2 = prop.initializer;
            const isPlainValue = import_typescript3.default.isStringLiteral(init2) || import_typescript3.default.isNumericLiteral(init2) || import_typescript3.default.isTemplateExpression(init2) || import_typescript3.default.isNoSubstitutionTemplateLiteral(init2);
            if (isPlainValue) {
              warn(
                file,
                prop.name,
                `${component}: \u043D\u0435\u0442 CSS-\u0441\u0432\u043E\u0439\u0441\u0442\u0432\u0430 \xAB${key}\xBB (\u0443\u0437\u0435\u043B \u0431\u0435\u0437 \u0442\u043E\u0447\u043D\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u2014 tsc \u0437\u0434\u0435\u0441\u044C \u043C\u043E\u043B\u0447\u0438\u0442)`,
                "error"
              );
            }
          }
          if (isCssPropertyName(key)) mark(prop.name, "property");
          continue;
        }
        value = lit;
      } else if (import_typescript3.default.isShorthandPropertyAssignment(prop)) {
        key = prop.name.text;
        const lit = literalOf(prop.name);
        if (!lit) continue;
        value = lit;
      } else if (import_typescript3.default.isSpreadAssignment(prop)) {
        const lit = literalOf(prop.expression);
        if (lit) walkStyle(lit, node, nodePath, component, file, loose);
        continue;
      } else {
        continue;
      }
      if (key.startsWith("@keyframes") || key.startsWith("@property")) {
        mark(prop.name, "special");
        continue;
      }
      if (/^_/.test(key)) {
        warn(
          file,
          prop.name,
          `${component}: \xAB${key}\xBB \u2014 \u043D\u043E\u0442\u0430\u0446\u0438\u044F v1; \u0432 v2 \u0441\u0434\u0432\u0438\u0433 \u0432\u043D\u0438\u0437 \u0432\u044B\u0440\u0430\u0436\u0430\u0435\u0442\u0441\u044F \u0432\u043B\u043E\u0436\u0435\u043D\u043D\u043E\u0441\u0442\u044C\u044E, \u0430 \u043A\u043B\u0430\u0441\u0441 \u043F\u0438\u0448\u0435\u0442\u0441\u044F \u0441\u0432\u043E\u0438\u043C \u0438\u043C\u0435\u043D\u0435\u043C`,
          "error"
        );
        continue;
      }
      if (/^[:@[]/.test(key)) {
        mark(prop.name, "special");
        walkStyle(value, node, nodePath, component, file, loose);
        continue;
      }
      if (/^[>+~\s]/.test(key)) {
        mark(prop.name, "special");
        walkStyle(value, freeNode(), nodePath, component, file, true);
        continue;
      }
      if (key.startsWith(".")) {
        mark(prop.name, "class");
        cov.classes.add(`${nodePath.join(" > ")}::${key.slice(1)}`);
        walkStyle(value, node, nodePath, component, file, loose);
        continue;
      }
      if (node.classes.includes(key)) {
        mark(prop.name, "class");
        cov.classes.add(`${nodePath.join(" > ")}::${key}`);
        if (cssPropertyNames.has(key) || htmlTags.has(key)) {
          warn(
            file,
            prop.name,
            `${component}: \xAB${key}\xBB \u2014 \u043A\u043B\u0430\u0441\u0441-\u0442\u0451\u0437\u043A\u0430 ${htmlTags.has(key) ? "\u0442\u0435\u0433\u0430" : "CSS-\u0441\u0432\u043E\u0439\u0441\u0442\u0432\u0430"}; \u043A\u0430\u043D\u043E\u043D \u2014 \xAB'.${key}'\xBB, \u0438\u043D\u0430\u0447\u0435 \u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u0434\u0432\u0443\u0441\u043C\u044B\u0441\u043B\u0435\u043D\u043D\u043E`
          );
        }
        walkStyle(value, node, nodePath, component, file, loose);
        continue;
      }
      if (node.free) {
        mark(prop.name, htmlTags.has(key) ? "tag" : "class");
        walkStyle(value, node, nodePath, component, file, loose);
        continue;
      }
      if (key.includes(",")) {
        const parts = key.split(",").map((p) => p.trim()).filter(Boolean);
        for (const part of parts) {
          if (node.classes.includes(part)) {
            cov.classes.add(`${nodePath.join(" > ")}::${part}`);
            walkStyle(value, node, nodePath, component, file, loose);
            continue;
          }
          if (/^[A-Z]/.test(part)) continue;
          const partChild = node.children.find((c) => c.tag === part);
          if (partChild) {
            walkStyle(value, partChild, [...nodePath, part], component, file, loose);
            continue;
          }
          const partMatches = [];
          findDescendants(node, part, nodePath, partMatches);
          if (!partMatches.length) {
            if (node.unknownTree) continue;
            warn(
              file,
              prop.name,
              `${component}: \u0432 \xAB${key}\xBB \u0447\u0430\u0441\u0442\u044C \xAB${part}\xBB \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430 \u0432 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0435 (\u0442\u0438\u043F\u044B \u043A\u043E\u043C\u043C\u0430-\u043A\u043B\u044E\u0447\u0438 \u043D\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u044F\u044E\u0442 \u2014 \u044D\u0442\u043E \u043A\u043E \u043C\u043D\u0435)`
            );
            continue;
          }
          if (partMatches.length > 1) {
            warn(
              file,
              prop.name,
              `${component}: \u043D\u0435\u043E\u0434\u043D\u043E\u0437\u043D\u0430\u0447\u043D\u044B\u0439 \u043F\u0443\u0442\u044C \xAB${part}\xBB \u0432 \xAB${key}\xBB \u2014 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442 \u0441 ${partMatches.map((m) => m.path.join(" > ")).join(" \u0438 \u0441 ")}; \u0443\u0442\u043E\u0447\u043D\u0438 \u043F\u0440\u043E\u043C\u0435\u0436\u0443\u0442\u043E\u0447\u043D\u044B\u043C \u0442\u0435\u0433\u043E\u043C`
            );
          }
          for (const m of partMatches) {
            for (const skipped of m.skipped) cov.nodes.add(skipped);
            walkStyle(value, m.node, m.path, component, file, true);
          }
        }
        continue;
      }
      if (/^[A-Z]/.test(key)) {
        mark(prop.name, "boundary");
        if (!node.unknownTree && !usesComponent(node, key)) {
          warn(
            file,
            prop.name,
            `${component}: \u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442\u0430 \xAB${key}\xBB \u043D\u0435\u0442 \u0432 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0435 ${nodePath.join(" > ")} \u2014 \u043F\u0440\u0430\u0432\u0438\u043B\u043E \u0441\u043A\u043E\u043C\u043F\u0438\u043B\u0438\u0440\u0443\u0435\u0442\u0441\u044F \u043F\u043E\u0442\u043E\u043C\u043A\u043E\u0432\u044B\u043C \u0441\u0435\u043B\u0435\u043A\u0442\u043E\u0440\u043E\u043C \u0438, \u0441\u043A\u043E\u0440\u0435\u0435 \u0432\u0441\u0435\u0433\u043E, \u043D\u0438 \u0441 \u0447\u0435\u043C \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0451\u0442`
          );
        }
        continue;
      }
      const child = node.children.find((c) => c.tag === key);
      if (child) {
        mark(prop.name, "tag");
        walkStyle(value, child, [...nodePath, key], component, file, loose);
        continue;
      }
      const matches = [];
      findDescendants(node, key, nodePath, matches);
      if (matches.length > 1) {
        warn(
          file,
          prop.name,
          `${component}: \u043D\u0435\u043E\u0434\u043D\u043E\u0437\u043D\u0430\u0447\u043D\u044B\u0439 \u043F\u0443\u0442\u044C \xAB${key}\xBB \u2014 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442 \u0441 ${matches.map((m) => m.path.join(" > ")).join(" \u0438 \u0441 ")}; \u0443\u0442\u043E\u0447\u043D\u0438 \u043F\u0440\u043E\u043C\u0435\u0436\u0443\u0442\u043E\u0447\u043D\u044B\u043C \u0442\u0435\u0433\u043E\u043C`
        );
      }
      if (matches.length) mark(prop.name, "tag");
      for (const match of matches) {
        for (const skipped of match.skipped) cov.nodes.add(skipped);
        walkStyle(value, match.node, match.path, component, file, true);
      }
      if (!matches.length) {
        mark(prop.name, htmlTags.has(key) ? "tag" : "class");
        if (htmlTags.has(key) && !node.unknownTree) {
          warn(
            file,
            prop.name,
            `${component}: \xAB${key}\xBB \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0435 ${nodePath.join(" > ")} \u2014 \u043F\u0440\u0430\u0432\u0438\u043B\u043E \u0441\u043A\u043E\u043C\u043F\u0438\u043B\u0438\u0440\u0443\u0435\u0442\u0441\u044F \u043F\u0440\u044F\u043C\u044B\u043C \u0440\u0435\u0431\u0451\u043D\u043A\u043E\u043C \u0438, \u0441\u043A\u043E\u0440\u0435\u0435 \u0432\u0441\u0435\u0433\u043E, \u043D\u0438 \u0441 \u0447\u0435\u043C \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0451\u0442`
          );
        } else if (node.openClasses) {
          walkStyle(value, node, nodePath, component, file);
        }
      }
    }
  };
  const styleFiles = host.listFiles(opts.stylesDir, [".styles.ts"]).filter((f) => !f.includes("node_modules")).sort();
  const sources = styleFiles.map((rel) => {
    const abs = import_node_path3.default.join(opts.stylesDir, rel);
    return { abs, sf: loadSource(abs) };
  }).filter((s) => !!s.sf);
  const kebabToCamel2 = (s) => s.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
  const globallyStyled = /* @__PURE__ */ new Set();
  const collectGlobalClasses = (obj) => {
    for (const prop of obj.properties) {
      if (!import_typescript3.default.isPropertyAssignment(prop)) continue;
      const key = import_typescript3.default.isStringLiteral(prop.name) ? prop.name.text : prop.name.getText();
      for (const m of key.matchAll(/\.([A-Za-z][\w-]*)/g)) {
        globallyStyled.add(kebabToCamel2(m[1]));
      }
      if (import_typescript3.default.isObjectLiteralExpression(prop.initializer)) {
        collectGlobalClasses(prop.initializer);
      }
    }
  };
  for (const { sf } of sources) {
    sf.forEachChild((statement) => {
      if (!import_typescript3.default.isVariableStatement(statement)) return;
      for (const decl of statement.declarationList.declarations) {
        if (!decl.initializer || !import_typescript3.default.isSatisfiesExpression(decl.initializer)) {
          continue;
        }
        if (decl.initializer.type.getText() !== "GlobalStyle") continue;
        const obj = decl.initializer.expression;
        if (import_typescript3.default.isObjectLiteralExpression(obj)) collectGlobalClasses(obj);
      }
    });
  }
  for (const { abs, sf } of sources) {
    sf.forEachChild((statement) => {
      if (!import_typescript3.default.isVariableStatement(statement)) return;
      for (const decl of statement.declarationList.declarations) {
        if (!decl.initializer || !import_typescript3.default.isIdentifier(decl.name)) continue;
        if (!import_typescript3.default.isSatisfiesExpression(decl.initializer)) continue;
        const typeText = decl.initializer.type.getText();
        if (typeText === "GlobalStyle") {
          const obj2 = decl.initializer.expression;
          if (import_typescript3.default.isObjectLiteralExpression(obj2)) {
            walkStyle(obj2, freeNode(), [decl.name.text], decl.name.text, abs, true);
          }
          continue;
        }
        const match = typeText.match(/^StyleOf<\s*Markup\.(\w+)\s*>$/);
        if (!match) continue;
        const componentName = match[1];
        const skeleton = skeletons.get(componentName);
        if (!skeleton) continue;
        styledExports.add(componentName);
        if (decl.name.text !== componentName) {
          warn(
            abs,
            decl.name,
            `\u044D\u043A\u0441\u043F\u043E\u0440\u0442 \xAB${decl.name.text}\xBB \u0441\u0442\u0438\u043B\u0438\u0437\u0443\u0435\u0442 ${componentName} \u2014 \u0438\u043C\u0435\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u044B \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0442\u044C`
          );
        }
        const obj = decl.initializer.expression;
        if (!import_typescript3.default.isObjectLiteralExpression(obj)) continue;
        walkStyle(
          obj,
          skeleton.root,
          [rootLabel(skeleton)],
          componentName,
          abs
        );
        const cov = coverageOf(componentName);
        const missingClasses = [];
        const missingNodes = [];
        const inspect = (node, nodePath) => {
          if (!cov.nodes.has(node)) missingNodes.push(nodePath.join(" > "));
          for (const cls of node.classes) {
            if (globallyStyled.has(cls)) continue;
            if (!cov.classes.has(`${nodePath.join(" > ")}::${cls}`)) {
              missingClasses.push(`${nodePath.join(" > ")}.${cls}`);
            }
          }
          if (node.free) return;
          for (const child of node.children) {
            inspect(child, [...nodePath, child.tag]);
          }
        };
        inspect(skeleton.root, [rootLabel(skeleton)]);
        const missing = opts.all ? [...missingClasses, ...missingNodes] : missingClasses;
        if (missing.length) {
          const shown = missing.slice(0, 8);
          const rest = missing.length - shown.length;
          warn(
            abs,
            decl.name,
            `${componentName}: \u043D\u0435 \u0441\u0442\u0438\u043B\u0438\u0437\u043E\u0432\u0430\u043D\u044B: ${shown.join(", ")}` + (rest ? ` \u0438 \u0435\u0449\u0451 ${rest}` : "") + (!opts.all && missingNodes.length ? `; \u043F\u043B\u044E\u0441 ${missingNodes.length} ${plural(
              missingNodes.length,
              "\u044D\u043B\u0435\u043C\u0435\u043D\u0442",
              "\u044D\u043B\u0435\u043C\u0435\u043D\u0442\u0430",
              "\u044D\u043B\u0435\u043C\u0435\u043D\u0442\u043E\u0432"
            )} \u0431\u0435\u0437 \u043F\u0440\u0430\u0432\u0438\u043B (\u044D\u0442\u043E \u043D\u043E\u0440\u043C\u0430 \u2014 \u0441\u043C\u043E\u0442\u0440\u0435\u0442\u044C \u043F\u043E \xABlint --all\xBB)` : "")
          );
        }
      }
    });
  }
  for (const component of project.styled) {
    if (!styledExports.has(component.name)) {
      const abs = import_node_path3.default.join(opts.appRoot, component.source);
      warnings.push({
        file: import_node_path3.default.relative(cwd, abs),
        fileName: abs,
        line: 1,
        col: 1,
        start: 0,
        length: 0,
        message: `${component.name}: \u043A\u043E\u043C\u043F\u043E\u043D\u0435\u043D\u0442-\u0433\u0440\u0430\u043D\u0438\u0446\u0430 \u0431\u0435\u0437 \u0435\u0434\u0438\u043D\u043E\u0433\u043E \u0441\u0442\u0438\u043B\u044F`
      });
    }
  }
  return warnings;
};

// v2/src/ts-plugin.ts
var TOKEN_TYPES = [
  "class",
  "enum",
  "interface",
  "namespace",
  "typeParameter",
  "type",
  "parameter",
  "variable",
  "enumMember",
  "property",
  "function",
  "member"
];
var DEFAULT_HIGHLIGHT = {
  property: "property",
  tag: "type",
  class: "enumMember",
  boundary: "function",
  special: false
};
var DIAGNOSTIC_CODE = 900001;
var SOURCE = "esm-styles";
var init = ({ typescript: tsMod }) => {
  const create = (info) => {
    const log = (message) => info.project.projectService.logger.info(`[esm-styles] ${message}`);
    const config = info.config ?? {};
    const projectDir = info.project.getCurrentDirectory();
    const host = {
      readFile: (abs) => {
        const snapshot = info.languageServiceHost.getScriptSnapshot(abs);
        if (snapshot) return snapshot.getText(0, snapshot.getLength());
        return info.languageServiceHost.readFile?.(abs) ?? void 0;
      },
      fileExists: (abs) => info.languageServiceHost.fileExists?.(abs) ?? false,
      listFiles: (dir, extensions) => {
        const found = info.languageServiceHost.readDirectory?.(
          dir,
          extensions,
          void 0,
          void 0,
          /* depth */
          void 0
        ) ?? [];
        return found.map((abs) => import_node_path4.default.relative(dir, abs));
      }
    };
    const readConfigFile = (file) => {
      const text = host.readFile(file);
      if (text === void 0) {
        log(`\u043A\u043E\u043D\u0444\u0438\u0433 \u043D\u0435 \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u043D: ${file}`);
        return {};
      }
      const sf = tsMod.createSourceFile(
        file,
        text,
        tsMod.ScriptTarget.Latest,
        true
      );
      const unwrap = (e) => tsMod.isSatisfiesExpression(e) || tsMod.isAsExpression(e) || tsMod.isParenthesizedExpression(e) ? unwrap(e.expression) : e;
      let literal;
      sf.forEachChild((st) => {
        if (!tsMod.isExportAssignment(st) || st.isExportEquals) return;
        const e = unwrap(st.expression);
        if (tsMod.isObjectLiteralExpression(e)) literal = e;
      });
      if (!literal) {
        log(`\u0432 \u043A\u043E\u043D\u0444\u0438\u0433\u0435 ${file} \u043D\u0435\u0442 \u043E\u0431\u044A\u0435\u043A\u0442\u043D\u043E\u0433\u043E default-\u044D\u043A\u0441\u043F\u043E\u0440\u0442\u0430`);
        return {};
      }
      const props = /* @__PURE__ */ new Map();
      for (const p of literal.properties) {
        if (!tsMod.isPropertyAssignment(p)) continue;
        const name = tsMod.isStringLiteral(p.name) ? p.name.text : p.name.getText();
        props.set(name, p.initializer);
      }
      const str = (name) => {
        const e = props.get(name);
        return e && tsMod.isStringLiteralLike(e) ? e.text : void 0;
      };
      const renders2 = {};
      const rendersExpr = props.get("renders");
      if (rendersExpr && tsMod.isObjectLiteralExpression(rendersExpr)) {
        for (const p of rendersExpr.properties) {
          if (!tsMod.isPropertyAssignment(p)) continue;
          const name = tsMod.isStringLiteral(p.name) ? p.name.text : p.name.getText();
          if (tsMod.isStringLiteralLike(p.initializer)) {
            renders2[name] = p.initializer.text;
          }
        }
      }
      return {
        basePath: str("basePath"),
        stylesPath: str("stylesPath"),
        renders: Object.keys(renders2).length ? renders2 : void 0
      };
    };
    const configFile = config.config ? import_node_path4.default.resolve(projectDir, config.config) : void 0;
    const fromFile = configFile ? readConfigFile(configFile) : {};
    const configDir = configFile ? import_node_path4.default.dirname(configFile) : projectDir;
    const appRoot = config.basePath ? import_node_path4.default.resolve(projectDir, config.basePath) : import_node_path4.default.resolve(configDir, fromFile.basePath ?? ".");
    const stylesDir = import_node_path4.default.resolve(
      appRoot,
      config.stylesPath ?? fromFile.stylesPath ?? "./styles"
    );
    const renders = config.renders ?? fromFile.renders ?? {};
    const MAX_AGE = 1500;
    let cache;
    const picture = (fileName) => {
      const version = info.project.getProjectVersion();
      if (cache?.version !== version || Date.now() - cache.at > MAX_AGE) {
        const started = Date.now();
        const byFile = /* @__PURE__ */ new Map();
        const tokens = /* @__PURE__ */ new Map();
        try {
          const project = loadProject(appRoot, renders, host);
          const warnings = lintProject(project, {
            appRoot,
            stylesDir,
            cwd: appRoot,
            all: config.all,
            host,
            onKey: (token) => {
              const list = tokens.get(token.fileName);
              if (list) list.push(token);
              else tokens.set(token.fileName, [token]);
            }
          });
          for (const w of warnings) {
            const list = byFile.get(w.fileName);
            if (list) list.push(w);
            else byFile.set(w.fileName, [w]);
          }
          log(
            `${project.styled.length} \u0433\u0440\u0430\u043D\u0438\u0446, ${warnings.length} \u0436\u0451\u043B\u0442\u044B\u0445 \u0437\u0430 ${Date.now() - started} \u043C\u0441`
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          log(`\u0441\u0431\u043E\u0439: ${message}`);
          byFile.set(fileName, [
            {
              file: fileName,
              fileName,
              line: 1,
              col: 1,
              start: 0,
              length: 0,
              message: `esm-styles: ${message}`,
              severity: "error"
            }
          ]);
        }
        cache = { version, at: Date.now(), byFile, tokens };
      }
      return cache;
    };
    const warningsFor = (fileName) => picture(fileName).byFile.get(fileName) ?? [];
    const toDiagnostic = (w, file) => {
      const max = file.text.length;
      const start = Math.min(w.start, max);
      return {
        file,
        start,
        length: Math.min(w.length, max - start),
        messageText: w.message,
        category: w.severity === "error" ? tsMod.DiagnosticCategory.Error : tsMod.DiagnosticCategory.Warning,
        code: DIAGNOSTIC_CODE,
        source: SOURCE
      };
    };
    const proxy = /* @__PURE__ */ Object.create(null);
    for (const key of Object.keys(info.languageService)) {
      const original = info.languageService[key];
      if (typeof original !== "function") continue;
      proxy[key] = (...args) => original.apply(info.languageService, args);
    }
    proxy.getSemanticDiagnostics = (fileName) => {
      const prior = info.languageService.getSemanticDiagnostics(fileName);
      const file = info.languageService.getProgram()?.getSourceFile(fileName);
      if (!file) return prior;
      const ours = warningsFor(fileName).map((w) => toDiagnostic(w, file));
      return ours.length ? [...prior, ...ours] : prior;
    };
    const highlight = config.highlight === false ? { property: false, tag: false, class: false, boundary: false, special: false } : { ...DEFAULT_HIGHLIGHT, ...config.highlight };
    const encoded = (name) => TOKEN_TYPES.indexOf(name) + 1 << 8;
    proxy.getEncodedSemanticClassifications = (fileName, span, format) => {
      const prior = info.languageService.getEncodedSemanticClassifications(
        fileName,
        span,
        format
      );
      if (format !== tsMod.SemanticClassificationFormat.TwentyTwenty) {
        return prior;
      }
      const ours = [];
      const taken = [];
      for (const token of picture(fileName).tokens.get(fileName) ?? []) {
        if (token.start < span.start || token.start >= span.start + span.length) {
          continue;
        }
        const type = highlight[token.kind];
        if (!type) continue;
        ours.push(token.start, token.length, encoded(type));
        taken.push([token.start, token.start + token.length]);
      }
      if (!ours.length) return prior;
      const triples = [];
      for (let i = 0; i + 3 <= prior.spans.length; i += 3) {
        const start = prior.spans[i];
        if (taken.some(([from, to]) => start >= from && start < to)) continue;
        triples.push([start, prior.spans[i + 1], prior.spans[i + 2]]);
      }
      for (let i = 0; i + 3 <= ours.length; i += 3) {
        triples.push([ours[i], ours[i + 1], ours[i + 2]]);
      }
      triples.sort((a, b) => a[0] - b[0]);
      return { spans: triples.flat(), endOfLineState: prior.endOfLineState };
    };
    log(`\u0432\u043A\u043B\u044E\u0447\u0451\u043D: \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0430 ${appRoot}, \u0441\u0442\u0438\u043B\u0438 ${stylesDir}`);
    return proxy;
  };
  return { create };
};
var ts_plugin_default = init;
module.exports = module.exports.default
