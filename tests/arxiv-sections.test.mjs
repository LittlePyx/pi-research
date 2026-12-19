import test from "node:test";
import assert from "node:assert/strict";

import {
  extractArxivId,
  extractBoundedArxivSections,
  fetchBoundedArxivSections,
  resolveArxivHtmlUrl,
} from "../lib/arxiv-sections.ts";

const SAMPLE_LATEXML_HTML = `<!DOCTYPE html>
<html>
<head><title>Sample Paper</title><script>window.evil = 1;</script></head>
<body>
  <article class="ltx_document">
    <section class="ltx_section" id="S1">
      <h2 class="ltx_title ltx_title_section"><span class="ltx_tag">1 </span>Introduction</h2>
      <p>Finite-blocklength capacity bounds govern reliable communication under strict latency constraints. We analyze the erasure regime where feedback alters second-order dispersion.</p>
    </section>
    <section class="ltx_section" id="S2">
      <h2 class="ltx_title ltx_title_section"><span class="ltx_tag">2 </span>Method and Main Theorem</h2>
      <p>We construct an adaptive coding scheme using KL divergence <math><semantics><msub><mi>D</mi><mi>KL</mi></msub><annotation encoding="application/x-tex">D_{\\mathrm{KL}}(P \\| Q)</annotation></semantics></math> and prove a tight converse via meta-converse inequalities.</p>
    </section>
    <section class="ltx_section" id="S3">
      <h2 class="ltx_title ltx_title_section"><span class="ltx_tag">3 </span>Related Work</h2>
      <p>Prior work studied asymptotic rates without finite-blocklength refinement.</p>
    </section>
    <section class="ltx_section" id="S4">
      <h2 class="ltx_title ltx_title_section"><span class="ltx_tag">4 </span>Experiments and Ablation</h2>
      <p>Numerical simulations at blocklength n = 500 demonstrate a 12% gap reduction over non-adaptive baselines across erasure probabilities from 0.1 to 0.5.</p>
    </section>
    <section class="ltx_section" id="S5">
      <h2 class="ltx_title ltx_title_section"><span class="ltx_tag">5 </span>Limitations</h2>
      <p>Our converse assumes memoryless erasure noise and does not yet extend to adversarial or bursty channel states without additional synchronization overhead.</p>
    </section>
    <section class="ltx_bibliography" id="bib">
      <h2>References</h2>
      <p>[1] Shannon 1948.</p>
    </section>
  </article>
</body>
</html>`;

test("extractArxivId and resolveArxivHtmlUrl strictly validate arXiv identifiers and reject SSRF/non-arXiv URLs", () => {
  assert.equal(extractArxivId({ url: "https://arxiv.org/abs/2401.12345v2" }), "2401.12345v2");
  assert.equal(extractArxivId({ url: "https://arxiv.org/pdf/2503.00123.pdf" }), "2503.00123");
  assert.equal(extractArxivId({ doi: "10.48550/arXiv.2405.09876" }), "2405.09876");
  assert.equal(extractArxivId({ canonicalId: "arxiv:math/0309136v1" }), "math/0309136v1");

  assert.deepEqual(resolveArxivHtmlUrl({ url: "https://arxiv.org/abs/2401.12345" }), {
    arxivId: "2401.12345",
    htmlUrl: "https://arxiv.org/html/2401.12345",
  });

  // Reject non-arXiv hosts, path traversal, and arbitrary URLs
  assert.equal(resolveArxivHtmlUrl({ url: "https://evil.example/abs/2401.12345" }), null);
  assert.equal(resolveArxivHtmlUrl({ url: "http://127.0.0.1:8080/abs/2401.12345" }), null);
  assert.equal(resolveArxivHtmlUrl({ url: "https://arxiv.org/abs/../../etc/passwd" }), null);
  assert.equal(resolveArxivHtmlUrl({ doi: "10.1038/s41586-024-00001-x" }), null);
});

test("extractBoundedArxivSections extracts Introduction, Method, Experiments, and Limitations with TeX preserved and strict char bounds", () => {
  const result = extractBoundedArxivSections(SAMPLE_LATEXML_HTML, "2401.12345", {
    maxSectionChars: 240,
    maxTotalChars: 800,
  });

  assert.ok(result);
  assert.equal(result.source, "arxiv_html");
  assert.equal(result.arxivId, "2401.12345");
  assert.equal(result.htmlUrl, "https://arxiv.org/html/2401.12345");
  assert.equal(result.persisted, false);

  assert.deepEqual(
    result.sections.map((s) => s.key),
    ["introduction", "method", "experiments", "limitations"],
  );
  assert.equal(result.sections[1].anchor, "[arXiv HTML §2 Method and Main Theorem]");
  assert.match(result.sections[1].excerpt, /\$D_\{\\mathrm\{KL\}\}\(P \\\| Q\)\$/);
  assert.doesNotMatch(result.sections[0].excerpt, /window\.evil/);
  assert.ok(result.totalChars <= 800);
  for (const section of result.sections) {
    assert.ok(section.excerpt.length <= 240);
  }
});

test("fetchBoundedArxivSections allows strictly same-origin arXiv HTML redirect and rejects cross-origin SSRF redirects", async () => {
  const urls = [];
  const sameOriginFetch = async (url) => {
    urls.push(String(url));
    if (urls.length === 1) {
      return new Response(null, {
        status: 302,
        headers: { location: "https://arxiv.org/html/2401.12345v2" },
      });
    }
    return new Response(SAMPLE_LATEXML_HTML, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  };

  const ok = await fetchBoundedArxivSections(
    { url: "https://arxiv.org/abs/2401.12345" },
    { fetchImpl: sameOriginFetch },
  );
  assert.ok(ok);
  assert.equal(ok.sections.length, 4);
  assert.deepEqual(urls, [
    "https://arxiv.org/html/2401.12345",
    "https://arxiv.org/html/2401.12345v2",
  ]);

  // Cross-origin redirect must fail closed without following
  let followedEvil = false;
  const evilRedirectFetch = async (url) => {
    if (String(url).includes("evil.example")) {
      followedEvil = true;
      return new Response(SAMPLE_LATEXML_HTML, { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response(null, { status: 302, headers: { location: "https://evil.example/html/2401.12345" } });
  };
  const blocked = await fetchBoundedArxivSections(
    { url: "https://arxiv.org/abs/2401.12345" },
    { fetchImpl: evilRedirectFetch },
  );
  assert.equal(blocked, null);
  assert.equal(followedEvil, false);
});

test("fetchBoundedArxivSections fails closed on non-HTML, 404, and network errors", async () => {
  const notFound = await fetchBoundedArxivSections(
    { url: "https://arxiv.org/abs/2401.12345" },
    { fetchImpl: async () => new Response("Not Found", { status: 404 }) },
  );
  assert.equal(notFound, null);

  const pdfContent = await fetchBoundedArxivSections(
    { url: "https://arxiv.org/abs/2401.12345" },
    { fetchImpl: async () => new Response("%PDF-1.7", { status: 200, headers: { "content-type": "application/pdf" } }) },
  );
  assert.equal(pdfContent, null);

  const networkFail = await fetchBoundedArxivSections(
    { url: "https://arxiv.org/abs/2401.12345" },
    { fetchImpl: async () => { throw new Error("network down"); } },
  );
  assert.equal(networkFail, null);
});

test("arXiv HTML redirects cannot switch papers or pinned versions", async () => {
  for (const id of ["2401.12346v1", "2401.12345v2", "2401.12345"]) {
    let calls = 0;
    const result = await fetchBoundedArxivSections({ url: "https://arxiv.org/abs/2401.12345v1" }, {
      fetchImpl: async () => {
        calls++;
        return new Response(null, { status: 302, headers: { location: "/html/" + id } });
      },
    });
    assert.equal(result, null);
    assert.equal(calls, 1);
  }
});
