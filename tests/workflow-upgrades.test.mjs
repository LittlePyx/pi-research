import assert from "node:assert/strict";
import test from "node:test";
import { formatObsidianLibraryHeader, formatObsidianPaperCard } from "../lib/library-markdown-export.ts";
import { extractBioRxivPdf, extractOpenReviewPdf } from "../lib/open-preprint-extractors.ts";
import { runOfflineRankingDryRun } from "../scripts/run-ranking-dry-run.mjs";

test("Obsidian Markdown export generates valid YAML frontmatter and structured callout cards", () => {
  const header = formatObsidianLibraryHeader("Quantum Info", "2026-12-19T12:00:00Z");
  assert.match(header, /^---\ntype: pi-research-library\nspace: "Quantum Info"/);
  assert.match(header, /# Quantum Info — Research Library/);

  const card = formatObsidianPaperCard({
    id: "p-1",
    title: "Finite-Blocklength Erasure Bounds",
    authors: "Alice Smith, Bob Lee",
    venue: "IEEE TIT",
    publishedAt: "2026-08-10",
    doi: "10.1109/TIT.2026.0001",
    url: "https://arxiv.org/abs/2608.00001",
    readingStatus: "read",
    summaryZh: "证明了有限码长下带反馈擦除信道的紧界。",
    whyReadZh: "直接对应当前信道容量下界比较问题。",
    readingFocusZh: "重点核对定理 2 的正则性假设。",
    limitationsZh: "仅适用于独立同分布擦除模型。",
    readingNote: "第一行笔记\n第二行待验证问题",
  });
  assert.match(card, /## Finite-Blocklength Erasure Bounds/);
  assert.match(card, /\[10\.1109\/TIT\.2026\.0001\]\(https:\/\/doi\.org\/10\.1109\/TIT\.2026\.0001\)/);
  assert.match(card, /### Overview\n证明了有限码长下带反馈擦除信道的紧界。/);
  assert.match(card, /> \[!note\] My Reading Notes\n> 第一行笔记\n> 第二行待验证问题/);
});

test("OpenReview and bioRxiv/medRxiv extractors strictly validate host and identifier before returning public PDFs", () => {
  const orValid = extractOpenReviewPdf("https://openreview.net/forum?id=AbCd1234Ef");
  assert.equal(orValid?.status, "source_only");
  assert.equal(orValid?.sourceNote, "public_pdf");
  assert.equal(orValid?.pdf?.url, "https://openreview.net/pdf?id=AbCd1234Ef");

  assert.equal(extractOpenReviewPdf("https://evil-openreview.net/forum?id=AbCd1234Ef"), null);
  assert.equal(extractOpenReviewPdf("https://openreview.net/forum?id=../../etc/passwd"), null);

  const bioValid = extractBioRxivPdf("10.1101/2026.05.12.593120", "https://www.biorxiv.org/content/10.1101/2026.05.12.593120v1");
  assert.equal(bioValid?.status, "source_only");
  assert.equal(bioValid?.pdf?.url, "https://www.biorxiv.org/content/10.1101/2026.05.12.593120.full.pdf");

  const medValid = extractBioRxivPdf(null, "https://www.medrxiv.org/content/10.1101/2026.06.01.24301111v2");
  assert.equal(medValid?.pdf?.url, "https://www.medrxiv.org/content/10.1101/2026.06.01.24301111.full.pdf");

  assert.equal(extractBioRxivPdf("10.1000/not-biorxiv", "https://example.com/10.1101/2026.05.12.593120"), null);
});

test("offline ranking dry-run diff materializes event log exclusions with zero known leaks", () => {
  const report = runOfflineRankingDryRun({ k: 10 });
  assert.equal(report.passed, true);
  assert.ok(report.profiles.length >= 2);
  for (const profile of report.profiles) {
    assert.equal(profile.passed, true);
    assert.equal(profile.knownExcludedCount, 2);
    assert.equal(profile.diff.knownLeakCount, 0);
    assert.equal(profile.diff.droppedIds.length, 2);
    assert.equal(profile.diff.newlySurfacedIds.length, 0);
    assert.equal(profile.wrongTypeCount,0);
    assert.equal(profile.unfilled,2);
    assert.equal(profile.diff.overlapAtK, 0.8);
  }
});
