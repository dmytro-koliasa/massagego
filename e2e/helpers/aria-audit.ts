/**
 * #243 — rules applied to a Playwright ARIA snapshot (`locator.ariaSnapshot()`).
 * The snapshot is the accessibility tree a screen reader reads, so a missing
 * name or a skipped heading level here is what a screen reader user hits.
 * Findings are stable strings (no dates, names or ids) so they can be listed.
 */

export type AriaNode = {
  role: string;
  /** Accessible name; null when the element has none. */
  name: string | null;
  level: number | null;
  /** Text after the colon, e.g. the value of a textbox. */
  text: string | null;
  /**
   * Inside a `grid` (a calendar, whose free slots change from minute to
   * minute) or a table `cell` (data such as names and emails).
   */
  inGrid: boolean;
};

/** Roles a screen reader announces as controls: each needs a name. */
const NAMED_ROLES = new Set([
  "button",
  "link",
  "textbox",
  "combobox",
  "searchbox",
  "checkbox",
  "radio",
  "switch",
  "tab",
  "slider",
  "spinbutton",
  "dialog",
  "navigation",
  "region",
  "group",
  "tablist",
]);

/** Brand and language labels that are the same in both languages. */
const SAME_IN_BOTH = [/^MassageGo$/, /^ENG$/, /^УКР$/, /^(\d+\. )?Telegram$/];

/**
 * Names of seeded test people and the times in card text are data, not
 * interface text; drop them so a finding is the same on every run.
 */
function withoutFixtureNames(name: string) {
  return name
    .replace(/E2E [A-Za-z ]*?(Masseur|Client)/g, " ")
    .replace(/^\s*[A-Z]{1,3}\s+/, "")
    .replace(/\b(today|tomorrow)\b/g, "today")
    .trim();
}

const LINE = /^(\s*)- '?([a-z]+)(?: "((?:[^"\\]|\\.)*)")?(?: \[level=(\d)\])?[^:]*?(?::\s*(.*))?$/;

export function parseSnapshot(yaml: string): AriaNode[] {
  const nodes: AriaNode[] = [];
  let gridIndent: number | null = null;
  for (const line of yaml.split("\n")) {
    // Options of a country list and URL lines are not part of the checks.
    if (/^\s*- option /.test(line) || /^\s*- \/url:/.test(line)) continue;
    const match = LINE.exec(line);
    if (!match) continue;
    const [, indent, role, name, level, text] = match;
    if (gridIndent !== null && indent.length <= gridIndent) gridIndent = null;
    nodes.push({
      role,
      name: name === undefined ? null : name,
      level: level ? Number(level) : null,
      text: text ? text.replace(/^"|"$/g, "") : null,
      inGrid: gridIndent !== null,
    });
    if ((role === "grid" || role === "cell") && gridIndent === null) {
      gridIndent = indent.length;
    }
  }
  return nodes;
}

function countRole(nodes: AriaNode[], role: string) {
  return nodes.filter((node) => node.role === role).length;
}

/** Rules that need only one snapshot. */
export function auditSnapshot(
  yaml: string,
  expectedLang: "en" | "uk",
  actualLang: string | null,
): string[] {
  const nodes = parseSnapshot(yaml);
  const findings: string[] = [];

  if (actualLang !== expectedLang) {
    findings.push(`html lang is "${actualLang}", expected "${expectedLang}"`);
  }

  // Landmarks and skip link.
  for (const landmark of ["banner", "main", "contentinfo"] as const) {
    const count = countRole(nodes, landmark);
    if (count !== 1) findings.push(`${count} "${landmark}" landmarks, expected 1`);
  }
  if (!/^- link "[^"]+":\n\s+- \/url: "#main-content"/m.test(yaml)) {
    findings.push("first link is not the skip link to #main-content");
  }

  // Headings.
  const headings = nodes.filter((node) => node.role === "heading");
  const h1 = headings.filter((node) => node.level === 1).length;
  if (h1 !== 1) findings.push(`${h1} h1 headings, expected 1`);
  if (headings[0] && headings[0].level !== 1) {
    findings.push(`first heading is h${headings[0].level}, not h1`);
  }
  headings.forEach((heading, index) => {
    const previous = headings[index - 1];
    if (previous && heading.level && previous.level && heading.level > previous.level + 1) {
      findings.push(`heading level jumps from h${previous.level} to h${heading.level}`);
    }
  });
  headings
    .filter((heading) => !heading.name)
    .forEach(() => findings.push("heading without text"));

  // Names of controls and landmarks.
  for (const node of nodes) {
    if (NAMED_ROLES.has(node.role) && !node.name) {
      findings.push(
        `${node.role} has no accessible name${node.text ? ` (value "${node.text}")` : ""}`,
      );
    }
  }

  return [...new Set(findings)].sort();
}

/** Roles compared between languages; plain text and table data are not. */
const COMPARED_ROLES = new Set([
  "button",
  "link",
  "textbox",
  "combobox",
  "searchbox",
  "checkbox",
  "radio",
  "switch",
  "tab",
  "tablist",
  "dialog",
  "navigation",
  "region",
  "group",
  "heading",
  "columnheader",
]);

/** Accepted as the same in Ukrainian ("Email" is written that way). */
const SAME_AS_ENGLISH = [/^Email$/];

function roleCounts(nodes: AriaNode[]) {
  const counts = new Map<string, number>();
  for (const node of nodes) counts.set(node.role, (counts.get(node.role) ?? 0) + 1);
  return counts;
}

/** Names that are the same text in English and Ukrainian but should differ. */
export function untranslated(enYaml: string, ukYaml: string): string[] {
  // Calendar and table cells are left out: a calendar slot can open or close
  // between the two page loads, and table cells hold data, not interface text.
  const compared = (node: AriaNode) => COMPARED_ROLES.has(node.role) && !node.inGrid;
  const en = parseSnapshot(enYaml).filter(compared);
  const uk = parseSnapshot(ukYaml).filter(compared);
  const sameShape =
    en.length === uk.length && en.every((node, i) => node.role === uk[i].role);
  if (!sameShape) {
    const enCounts = roleCounts(en);
    const ukCounts = roleCounts(uk);
    const differing = [...new Set([...enCounts.keys(), ...ukCounts.keys()])]
      .filter((role) => enCounts.get(role) !== ukCounts.get(role))
      .map((role) => `${role} ${enCounts.get(role) ?? 0} vs ${ukCounts.get(role) ?? 0}`);
    return [`structure differs between languages (${differing.join(", ")})`];
  }
  const found = en.flatMap((node, i) => {
    if (!node.name || node.name !== uk[i].name) return [];
    const name = withoutFixtureNames(node.name);
    if (!/[A-Za-z]{3}/.test(name)) return [];
    if ([...SAME_IN_BOTH, ...SAME_AS_ENGLISH].some((pattern) => pattern.test(name))) return [];
    // Times and counts change between runs; keep the finding stable.
    return [`${node.role} "${name.replace(/\d/g, "0")}" is not translated`];
  });
  return [...new Set(found)].sort();
}
