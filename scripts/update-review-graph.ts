import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

type ModuleRole =
  | "app-entry"
  | "engine"
  | "test"
  | "ui-component"
  | "ui-primitive"
  | "lib"
  | "api";

type ModuleNode = {
  id: string;
  filePath: string;
  role: ModuleRole;
  lines: number;
  exports: string[];
  internalImports: string[];
  externalImports: string[];
};

const ROOT = process.cwd();
const GRAPH_MD_PATH = path.join(ROOT, "CODE_REVIEW_GRAPH.md");
const GRAPH_JSON_PATH = path.join(ROOT, "code-review-graph.json");
const START_MARKER = "<!-- GRAPH:START -->";
const END_MARKER = "<!-- GRAPH:END -->";

const SCAN_DIRS = ["src", "api"];
const EXTENSIONS = [".ts", ".tsx"];

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function walkFiles(dirAbs: string, out: string[] = []): string[] {
  if (!fs.existsSync(dirAbs)) return out;
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (
      EXTENSIONS.some((ext) => entry.name.endsWith(ext)) &&
      !entry.name.endsWith(".d.ts")
    ) {
      out.push(full);
    }
  }
  return out;
}

function classifyRole(relPath: string): ModuleRole {
  if (relPath.startsWith("api/")) return "api";
  if (relPath.includes("/__tests__/") || relPath.endsWith(".test.ts") || relPath.endsWith(".test.tsx")) {
    return "test";
  }
  if (relPath.startsWith("src/engine/")) return "engine";
  if (relPath.startsWith("src/components/ui/")) return "ui-primitive";
  if (relPath.startsWith("src/components/")) return "ui-component";
  if (relPath.startsWith("src/lib/")) return "lib";
  return "app-entry";
}

function resolveImportSpecifier(fromFileAbs: string, specifier: string): string | null {
  let baseAbs: string | null = null;
  if (specifier.startsWith("@/")) {
    baseAbs = path.join(ROOT, "src", specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    baseAbs = path.resolve(path.dirname(fromFileAbs), specifier);
  } else {
    return null;
  }

  const candidates = [
    baseAbs,
    ...EXTENSIONS.map((ext) => `${baseAbs}${ext}`),
    ...EXTENSIONS.map((ext) => path.join(baseAbs!, `index${ext}`)),
  ];

  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return toPosix(path.relative(ROOT, cand));
    }
  }
  return null;
}

function hasExportModifier(node: ts.Node): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  const mods = ts.getModifiers(node);
  return Boolean(mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function extractExports(sf: ts.SourceFile): string[] {
  const names = new Set<string>();

  for (const stmt of sf.statements) {
    if (ts.isExportAssignment(stmt)) {
      names.add("default");
      continue;
    }

    if (ts.isExportDeclaration(stmt)) {
      if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
        for (const spec of stmt.exportClause.elements) {
          names.add(spec.name.text);
        }
      } else {
        names.add("*");
      }
      continue;
    }

    if (!hasExportModifier(stmt)) continue;

    if (
      (ts.isFunctionDeclaration(stmt) ||
        ts.isClassDeclaration(stmt) ||
        ts.isInterfaceDeclaration(stmt) ||
        ts.isTypeAliasDeclaration(stmt) ||
        ts.isEnumDeclaration(stmt)) &&
      stmt.name
    ) {
      names.add(stmt.name.text);
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          names.add(decl.name.text);
        }
      }
    }
  }

  return [...names];
}

function extractImports(
  sf: ts.SourceFile,
  fileAbs: string
): { internal: string[]; external: string[] } {
  const internal = new Set<string>();
  const external = new Set<string>();

  for (const stmt of sf.statements) {
    let specifierText: string | null = null;
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      specifierText = stmt.moduleSpecifier.text;
    } else if (
      ts.isExportDeclaration(stmt) &&
      stmt.moduleSpecifier &&
      ts.isStringLiteral(stmt.moduleSpecifier)
    ) {
      specifierText = stmt.moduleSpecifier.text;
    }

    if (!specifierText) continue;

    const resolved = resolveImportSpecifier(fileAbs, specifierText);
    if (resolved) {
      internal.add(resolved);
    } else if (!specifierText.startsWith(".") && !specifierText.startsWith("@/")) {
      external.add(specifierText);
    }
  }

  return {
    internal: [...internal].sort(),
    external: [...external].sort(),
  };
}

function analyzeWorkspace(): ModuleNode[] {
  const absFiles = SCAN_DIRS.flatMap((dir) => walkFiles(path.join(ROOT, dir)));
  const nodes: ModuleNode[] = [];

  for (const absPath of absFiles) {
    const relPath = toPosix(path.relative(ROOT, absPath));
    const sourceText = fs.readFileSync(absPath, "utf8");
    const lines = sourceText.split(/\r?\n/).length;
    const scriptKind = relPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(relPath, sourceText, ts.ScriptTarget.ES2022, true, scriptKind);
    const { internal, external } = extractImports(sf, absPath);

    nodes.push({
      id: relPath.replace(/[^a-zA-Z0-9]/g, "_"),
      filePath: relPath,
      role: classifyRole(relPath),
      lines,
      exports: extractExports(sf),
      internalImports: internal,
      externalImports: external,
    });
  }

  return nodes.sort((a, b) => a.filePath.localeCompare(b.filePath));
}

function buildMermaidGraph(nodes: ModuleNode[]): string {
  const nonTests = nodes.filter((n) => n.role !== "test");
  const groups: { title: string; roles: ModuleRole[] }[] = [
    { title: "App Entry", roles: ["app-entry"] },
    { title: "UI Components", roles: ["ui-component", "ui-primitive"] },
    { title: "Analysis Engine", roles: ["engine"] },
    { title: "Utilities & API", roles: ["lib", "api"] },
  ];

  const lines: string[] = ["```mermaid", "flowchart LR"];

  for (const g of groups) {
    const members = nonTests.filter((n) => g.roles.includes(n.role));
    if (members.length === 0) continue;
    lines.push(`  subgraph ${g.title.replace(/\s+/g, "_")}[${g.title}]`);
    for (const m of members) {
      const shortName = m.filePath.replace(/^src\//, "");
      lines.push(`    ${m.id}["${shortName}"]`);
    }
    lines.push("  end");
  }

  const nonTestIds = new Set(nonTests.map((n) => n.filePath));
  const nodeByPath = new Map(nonTests.map((n) => [n.filePath, n]));

  for (const m of nonTests) {
    for (const imp of m.internalImports) {
      if (!nonTestIds.has(imp)) continue;
      const target = nodeByPath.get(imp);
      if (target) {
        lines.push(`  ${m.id} --> ${target.id}`);
      }
    }
  }

  lines.push("```");
  return lines.join("\n");
}

function buildModuleTable(nodes: ModuleNode[]): string {
  const importedBy = new Map<string, string[]>();
  for (const n of nodes) {
    for (const imp of n.internalImports) {
      const list = importedBy.get(imp) ?? [];
      list.push(n.filePath);
      importedBy.set(imp, list);
    }
  }

  const rows: string[] = [
    "| File | Role | Lines | Exports | Imports | Imported By |",
    "| :--- | :--- | ---: | :--- | :--- | :--- |",
  ];

  for (const n of nodes) {
    const expStr = n.exports.length > 0 ? n.exports.map((e) => `\`${e}\``).join(", ") : "—";
    const impStr =
      n.internalImports.length > 0
        ? n.internalImports.map((i) => `\`${i.replace(/^src\//, "")}\``).join(", ")
        : "—";
    const usedBy = importedBy.get(n.filePath) ?? [];
    const usedByStr =
      usedBy.length > 0
        ? usedBy.map((u) => `\`${u.replace(/^src\//, "")}\``).join(", ")
        : "—";

    rows.push(
      `| [\`${n.filePath}\`](${n.filePath}) | ${n.role} | ${n.lines} | ${expStr} | ${impStr} | ${usedByStr} |`
    );
  }

  return rows.join("\n");
}

function renderGeneratedSection(nodes: ModuleNode[]): string {
  return [
    START_MARKER,
    `<!-- Auto-generated by scripts/update-review-graph.ts (${nodes.length} modules). Do not edit manually. -->`,
    "",
    "### Live Module Dependency Graph",
    "",
    buildMermaidGraph(nodes),
    "",
    "### Live File, Export & Edge Index",
    "",
    buildModuleTable(nodes),
    "",
    END_MARKER,
  ].join("\n");
}

function buildJsonPayload(nodes: ModuleNode[]): string {
  const importedBy: Record<string, string[]> = {};
  for (const n of nodes) {
    importedBy[n.filePath] = [];
  }
  for (const n of nodes) {
    for (const imp of n.internalImports) {
      if (!importedBy[imp]) importedBy[imp] = [];
      importedBy[imp].push(n.filePath);
    }
  }

  const payload = {
    schemaVersion: 1,
    moduleCount: nodes.length,
    modules: nodes.map((n) => ({
      filePath: n.filePath,
      role: n.role,
      lines: n.lines,
      exports: n.exports,
      internalImports: n.internalImports,
      externalImports: n.externalImports,
      importedBy: (importedBy[n.filePath] ?? []).sort(),
    })),
  };

  return `${JSON.stringify(payload, null, 2)}\n`;
}

function main(): void {
  const isCheck = process.argv.includes("--check");
  const nodes = analyzeWorkspace();
  const generatedSection = renderGeneratedSection(nodes);
  const generatedJson = buildJsonPayload(nodes);

  if (!fs.existsSync(GRAPH_MD_PATH)) {
    if (isCheck) {
      const currentJson = fs.existsSync(GRAPH_JSON_PATH)
        ? fs.readFileSync(GRAPH_JSON_PATH, "utf8")
        : "";
      if (currentJson !== generatedJson) {
        console.error("code-review-graph.json is stale. Run `npm run graph:update` to refresh it.");
        process.exit(1);
      }
      console.log(`Code review graph JSON is up to date (${nodes.length} modules).`);
      return;
    }
    console.error("CODE_REVIEW_GRAPH.md not found. Create it with GRAPH:START and GRAPH:END markers first.");
    process.exit(1);
  }

  const currentMd = fs.readFileSync(GRAPH_MD_PATH, "utf8");
  const startIdx = currentMd.indexOf(START_MARKER);
  const endIdx = currentMd.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    console.error("CODE_REVIEW_GRAPH.md is missing valid <!-- GRAPH:START --> / <!-- GRAPH:END --> markers.");
    process.exit(1);
  }

  const nextMd =
    currentMd.slice(0, startIdx) +
    generatedSection +
    currentMd.slice(endIdx + END_MARKER.length);

  if (isCheck) {
    const currentJson = fs.existsSync(GRAPH_JSON_PATH)
      ? fs.readFileSync(GRAPH_JSON_PATH, "utf8")
      : "";
    if (currentMd !== nextMd || currentJson !== generatedJson) {
      console.error("Code review graph is stale. Run `npm run graph:update` to refresh it.");
      process.exit(1);
    }
    console.log(`Code review graph is up to date (${nodes.length} modules).`);
    return;
  }

  fs.writeFileSync(GRAPH_MD_PATH, nextMd, "utf8");
  fs.writeFileSync(GRAPH_JSON_PATH, generatedJson, "utf8");
  console.log(`Updated CODE_REVIEW_GRAPH.md and code-review-graph.json (${nodes.length} modules).`);
}

main();
