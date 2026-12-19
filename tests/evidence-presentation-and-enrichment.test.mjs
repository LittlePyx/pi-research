import test from "node:test";
import assert from "node:assert/strict";

import {
  arxivSectionKeyLabel,
  formatAskEvidenceBadge,
  formatAskModelSummary,
} from "../lib/ask-evidence-presentation.ts";
import { enrichMonitorVerificationUnits } from "../lib/monitor-evidence-enrichment.ts";

const SAMPLE_ARXIV_HTML = `<!DOCTYPE html>
<html><body><article class="ltx_document">
  <section class="ltx_section"><h2 class="ltx_title_section">1 Introduction</h2>
    <p>We introduce an adaptive finite-blocklength coding framework for memoryless erasure channels with delayed feedback.</p>
  </section>
  <section class="ltx_section"><h2 class="ltx_title_section">2 Method</h2>
    <p>The scheme bounds error exponents using <math><semantics><mi>D</mi><annotation encoding="application/x-tex">D_{\\mathrm{KL}}(P \\| Q)</annotation></semantics></math> and martingale stopping rules.</p>
  </section>
  <section class="ltx_section"><h2 class="ltx_title_section">4 Limitations</h2>
    <p>Our converse requires stationary memoryless erasures and does not cover adversarial burst errors.</p>
  </section>
</article></body></html>`;

test("formatAskEvidenceBadge formats fulltext section anchors and abstract-only fallback cleanly in both locales", () => {
  const fullZh = formatAskEvidenceBadge({
    evidenceDepth: "fulltext_sections",
    fullTextAnchors: ["[arXiv HTML §1 Introduction]", "[arXiv HTML §2 Method]"],
    locale: "zh",
  });
  assert.deepEqual(fullZh, {
    tone: "fulltext",
    label: "已读取 arXiv HTML 正文节选（仅实时读取）",
    detail: "§1 Introduction · §2 Method",
  });

  const fullEn = formatAskEvidenceBadge({
    evidenceDepth: "fulltext_sections",
    fullTextAnchors: ["[arXiv HTML §2 Method]", "[arXiv HTML §4 Limitations]"],
    locale: "en",
  });
  assert.equal(fullEn?.tone, "fulltext");
  assert.match(fullEn?.label || "", /not stored/i);
  assert.equal(fullEn?.detail, "§2 Method · §4 Limitations");

  const absZh = formatAskEvidenceBadge({
    evidenceDepth: "abstract_only",
    fullTextAnchors: [],
    locale: "zh",
  });
  assert.equal(absZh?.tone, "abstract");
  assert.match(absZh?.label || "", /摘要/);

  assert.equal(formatAskEvidenceBadge({ evidenceDepth: null, locale: "en" }), null);
});

test("formatAskModelSummary includes provider, model, and independent verifier status without duplicating prefixes", () => {
  assert.equal(
    formatAskModelSummary({
      provider: "openai",
      model: "gpt-4.1-mini",
      independentVerification: true,
      locale: "zh",
    }),
    "OpenAI · gpt-4.1-mini · 独立交叉验证已启用",
  );
  assert.equal(
    formatAskModelSummary({
      provider: "ollama",
      model: "qwen2.5:14b",
      independentVerification: false,
      locale: "en",
    }),
    "Ollama · qwen2.5:14b",
  );
  assert.equal(
    formatAskModelSummary({
      provider: "deepseek",
      model: "deepseek-flash",
      independentVerification: true,
      locale: "en",
    }),
    "deepseek-flash · Independent verifier active",
  );
  assert.equal(arxivSectionKeyLabel("method", "zh"), "方法");
  assert.equal(arxivSectionKeyLabel("limitations", "en"), "Limitations & Discussion");
});

test("enrichMonitorVerificationUnits appends live arXiv HTML section units in memory without mutating base abstract units", async () => {
  const baseUnits = [{ id: "arxiv:2401.12345:s1", text: "We study finite-blocklength erasure codes." }];
  const enriched = await enrichMonitorVerificationUnits(
    {
      baseUnits,
      url: "https://arxiv.org/abs/2401.12345",
      canonicalId: "arxiv:2401.12345",
    },
    {
      fetchImpl: async () => new Response(SAMPLE_ARXIV_HTML, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
    },
  );

  assert.equal(enriched.source, "abstract_and_arxiv_html");
  assert.equal(enriched.units.length, 4);
  assert.deepEqual(enriched.units[0], baseUnits[0]);
  assert.equal(enriched.units[1].id, "arxiv:2401.12345:arxiv-html:introduction");
  assert.equal(enriched.units[2].id, "arxiv:2401.12345:arxiv-html:method");
  assert.match(enriched.units[2].text, /\[arXiv HTML §2 Method\]/);
  assert.match(enriched.units[2].text, /\$D_\{\\mathrm\{KL\}\}\(P \\\| Q\)\$/);
  assert.equal(enriched.units[3].id, "arxiv:2401.12345:arxiv-html:limitations");
  assert.deepEqual(enriched.sectionAnchors, [
    "[arXiv HTML §1 Introduction]",
    "[arXiv HTML §2 Method]",
    "[arXiv HTML §4 Limitations]",
  ]);
});

test("enrichMonitorVerificationUnits skips non-arXiv papers with zero network calls and fails closed on errors", async () => {
  let called = 0;
  const baseUnits = [{ id: "doi:10.1000/test:s1", text: "A journal paper abstract." }];

  const nonArxiv = await enrichMonitorVerificationUnits(
    { baseUnits, url: "https://doi.org/10.1000/test", canonicalId: "doi:10.1000/test" },
    { fetchImpl: async () => { called += 1; return new Response("", { status: 200 }); } },
  );
  assert.equal(called, 0);
  assert.equal(nonArxiv.source, "abstract");
  assert.deepEqual(nonArxiv.units, baseUnits);

  const failedArxiv = await enrichMonitorVerificationUnits(
    { baseUnits, url: "https://arxiv.org/abs/2401.99999", canonicalId: "arxiv:2401.99999" },
    { fetchImpl: async () => new Response("not found", { status: 404 }) },
  );
  assert.equal(failedArxiv.source, "abstract");
  assert.deepEqual(failedArxiv.units, baseUnits);
});
