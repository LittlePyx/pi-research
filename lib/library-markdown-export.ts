export type MarkdownExportPaper = {
  id: string;
  title: string;
  authors?: string;
  venue?: string;
  publishedAt?: string | null;
  doi?: string | null;
  url?: string;
  readingStatus?: string;
  readingNote?: string;
  summaryZh?: string;
  summaryEn?: string;
  whyReadZh?: string;
  whyReadEn?: string;
  readingFocusZh?: string;
  readingFocusEn?: string;
  limitationsZh?: string;
  limitationsEn?: string;
  qualityStage?: string;
};

function yamlSafe(value: string) {
  return JSON.stringify(value.replace(/\r?\n/g, " ").trim());
}

function cleanBlock(value: string | null | undefined) {
  return (value || "").replace(/\r\n/g, "\n").trim();
}

export function formatObsidianLibraryHeader(spaceName: string, exportedAt: string) {
  return [
    "---",
    "type: pi-research-library",
    `space: ${yamlSafe(spaceName)}`,
    `exported_at: ${yamlSafe(exportedAt)}`,
    "tags:",
    "  - pi-research",
    "  - literature",
    "---",
    "",
    `# ${spaceName} — Research Library`,
    "",
    `> Exported from Pi Research at ${exportedAt}`,
    "",
  ].join("\n");
}

export function formatObsidianPaperCard(paper: MarkdownExportPaper) {
  const lines: string[] = [];
  const title = cleanBlock(paper.title) || "Untitled paper";
  lines.push(`## ${title}`);
  lines.push("");

  const meta: string[] = [];
  if (cleanBlock(paper.authors)) meta.push(`- **Authors**: ${cleanBlock(paper.authors)}`);
  if (cleanBlock(paper.venue)) meta.push(`- **Venue**: ${cleanBlock(paper.venue)}`);
  if (cleanBlock(paper.publishedAt)) meta.push(`- **Published**: ${cleanBlock(paper.publishedAt)}`);
  if (cleanBlock(paper.doi)) meta.push(`- **DOI**: [${cleanBlock(paper.doi)}](https://doi.org/${cleanBlock(paper.doi)})`);
  if (cleanBlock(paper.url)) meta.push(`- **Source**: ${cleanBlock(paper.url)}`);
  if (cleanBlock(paper.readingStatus)) meta.push(`- **Reading Status**: \`${cleanBlock(paper.readingStatus)}\``);
  if (meta.length) {
    lines.push(...meta);
    lines.push("");
  }

  const summary = cleanBlock(paper.summaryZh) || cleanBlock(paper.summaryEn);
  if (summary) {
    lines.push("### Overview");
    lines.push(summary);
    lines.push("");
  }

  const whyRead = cleanBlock(paper.whyReadZh) || cleanBlock(paper.whyReadEn);
  if (whyRead) {
    lines.push("### Relevance");
    lines.push(whyRead);
    lines.push("");
  }

  const focus = cleanBlock(paper.readingFocusZh) || cleanBlock(paper.readingFocusEn);
  if (focus) {
    lines.push("### Reading Focus");
    lines.push(focus);
    lines.push("");
  }

  const limits = cleanBlock(paper.limitationsZh) || cleanBlock(paper.limitationsEn);
  if (limits) {
    lines.push("### Limitations & Boundaries");
    lines.push(limits);
    lines.push("");
  }

  const note = cleanBlock(paper.readingNote);
  if (note) {
    lines.push("> [!note] My Reading Notes");
    for (const line of note.split("\n")) {
      lines.push(`> ${line}`);
    }
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  return lines.join("\n");
}
