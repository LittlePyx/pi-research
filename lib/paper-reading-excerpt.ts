import { isAbstractPlaceholder, isPossiblyTruncatedAbstract } from "./abstract-integrity";

type Bilingual = { zh: string; en: string };
type Focus = "result" | "method";
type Candidate = { text: string; focus: Focus; sourceUrl: string; location: Bilingual; note?: Bilingual; score: number };
export type ReadingExcerpt = {
  kind: "source-excerpt"; zh: string; en: string; sourceUrl: string;
  locatorZh: string; locatorEn: string; contextZh: string; contextEn: string;
  contextKind: "interpretation" | "reading-note"; quoteLanguage?: "zh"; expandAbstract: true;
};
export type ExcerptPaper = {
  abstractText: string; doi: string | null; url: string; source: string; verificationStatus: string; verificationJson: string;
  methodZh: string; methodEn: string; contributionZh: string; contributionEn: string;
};
export type FulltextExcerptClaim = {
  kind: string; quote: string; claimZh: string; claimEn: string; section: string; locator: string; url: string;
};

const segmenter = new Intl.Segmenter(["en", "zh"], { granularity: "sentence" });
const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
const han = /\p{Script=Han}/u;
const knownAbstractSources = new Set(["crossref", "openalex", "semantic_scholar", "arxiv", "datacite"]);
const abbreviation = /\b(?:e\.g|i\.e|et al|vs|cf|figs?|refs?|eqs?|secs?|arts?|dr|prof|no|vol|approx)\.$|(?:^|\s)[A-Z]\.$/i;
const exclude = /^(?:in (?:earlier|previous|prior) (?:work|studies)|(?:earlier|previous|prior) (?:work|studies|research)|(?:further|more) (?:work|research)|据(?:既有|此前)研究)|\b(?:has|have) been (?:previously )?(?:reported|studied)\b/i;
const resultCue = /\b(?:we (?:also |further |first )?(?:find|found|show|prove|establish|demonstrate|observe|observed|obtain|achieve|measured|identify|derive|report|determine)|(?:results?|experiments?|simulations?|measurements?|analysis) (?:show|indicate|reveal|confirm|demonstrate)|(?:is|are) (?:proved|shown)|(?:achieved|outperform(?:s|ed)?|improved|reduced|increased)|(?:upper|lower) bound)\b|(?:结果表明|结果显示|实验表明|实测|(?:我们|本文)证明|我们发现|提高了|降低了|上界|下界)/i;
const methodCue = /\b(?:we (?:propose|introduce|present|develop|design|use|apply|employ|combine|implement|formulate|construct|train|evaluate|compare|conduct)|(?:method|approach|algorithm|framework|model|protocol) (?:uses|combines|applies|relies|integrates)|randomized controlled|cross-validation|finite element|monte carlo)\b|(?:提出了?|采用了?|构建了?|通过.{2,25}(?:实现|估计|测量))/i;
const measuredRange = /\bfrom\s+(\d+(?:\.\d+)?(?:\s?%)?)\s+to\s+(\d+(?:\.\d+)?(?:\s?%)?)/i;
const explicitResult = /\b(?:is|are) (?:equal to|bounded (?:by|above|below)|strictly (?:larger|smaller|higher|lower))\b|(?:等于|严格大于|严格小于)/i;

function completeSentences(text: string) {
  const sentences: string[] = [];
  let start = 0;
  for (const { segment, index } of segmenter.segment(text)) {
    const end = index + segment.length;
    if (abbreviation.test(segment.trim())) continue;
    const sentence = text.slice(start, end).trim().replace(/^(?:(?:background|objective|methods?|results?|conclusions?|目的|方法|结果|结论)\s*[:：]\s*)/i, "");
    start = end;
    if (sentence && /[.!。！][”"’')\]）]*$/.test(sentence) && !/(?:…|\.{2,}|<[^>]*>)/.test(sentence)) sentences.push(sentence);
  }
  return sentences;
}

function validQuote(sentence: string) {
  const chinese = han.test(sentence) && (sentence.match(/\p{Script=Han}/gu)?.length || 0) >= 12;
  return sentence.length <= 700 && (chinese || sentence.split(/\s+/).length >= 7)
    && /^[\p{Lu}\p{N}\p{Script=Han}"“(（]/u.test(sentence) && !exclude.test(sentence);
}

function safeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

function reviewAnchors(paper: ExcerptPaper) {
  if (!["verified", "revised"].includes(paper.verificationStatus)) return [];
  try {
    const checks = JSON.parse(paper.verificationJson)?.claimChecks;
    if (!Array.isArray(checks)) return [];
    return checks.slice(0, 40).flatMap(check => {
      if (!check?.grounded || check.verdict !== "supported" || !["contribution","method"].includes(check.field)) return [];
      if (typeof check.evidenceQuote !== "string" || typeof check.claimExcerpt !== "string") return [];
      const quote = normalize(check.evidenceQuote);
      if (quote.length < 20) return [];
      const method = check.field === "method";
      const supported = normalize(check.claimExcerpt);
      const en = method ? paper.methodEn : paper.contributionEn;
      const zh = method ? paper.methodZh : paper.contributionZh;
      const cn = han.test(supported) ? supported : supported && supported === normalize(en) ? zh : "";
      const sentence = completeSentences(cn).find(s => han.test(s) && s.length <= 170);
      return [{ quote, focus: method ? "method" as const : "result" as const, note: sentence ? { zh: sentence, en: supported === normalize(en) && en ? en : "" } : undefined }];
    });
  } catch { return []; }
}

function readingNote({ text, focus }: Candidate): Bilingual {
  const range = text.match(measuredRange);
  if (range) return { zh: `这句给出从 ${range[1]} 到 ${range[2]} 的数值，读时可以核对它们所对应的指标和条件。`, en: `The excerpt gives values from ${range[1]} to ${range[2]}. Check the metric and conditions before comparing them.` };
  if (/\b(?:is|are) equal to\b|等于/i.test(text)) return { zh: "这句给出了结果的等式，读时可以核对式中各参数的定义和成立条件。", en: "This sentence states the result as an equality. Check its parameters and assumptions." };
  const bound = text.match(/\b(upper|lower) bound\b/i)?.[1].toLowerCase();
  if (bound) return { zh: `这句给出了一个${bound === "upper" ? "上界" : "下界"}，可对照证明确认它约束的量和成立假设。`, en: `This is a ${bound} bound. Check the quantity bounded and the assumptions in the proof.` };
  if (focus === "method" && /\brandomi[sz]ed (?:controlled |clinical )?(?:trial|study|experiment|design)\b/i.test(text)) return { zh: "这句说明了随机分配的设计，读方法时可核对分配单位和对照组设置。", en: "This sentence describes a randomized design. Check the unit of assignment and control group." };
  if (focus === "method" && /\bcross-validation\b/i.test(text)) return { zh: "这句说明了交叉验证的做法，读方法时可核对训练和验证数据如何划分。", en: "This sentence describes cross-validation. Check how training and validation data were split." };
  if (focus === "method") return { zh: "这句交代了作者用来回答研究问题的方法，读正文时可以接着核对它的输入和验证方式。", en: "This sentence identifies the method. Check its inputs and how it is validated in the paper." };
  if (/\bsimulati(?:on|ons|ed)\b|仿真/.test(text.toLowerCase())) return { zh: "这句报告的是仿真结果，读正文时可以核对它所用的模型假设和参数范围。", en: "This is a simulation result. Check the model assumptions and parameter range." };
  return { zh: "这句给出作者报告的结果，读正文时可以核对比较基线和结论所用的条件。", en: "This sentence reports a result. Check the comparison baseline and the conditions behind the claim." };
}

function kindFocus(kind: string): Focus | undefined {
  if (/^(?:results?|findings?|contributions?|theorem|conclusions?)$/i.test(kind)) return "result";
  if (/^(?:methods?|approach|algorithm|protocol)$/i.test(kind)) return "method";
}

function abstractSourceLink(paper: ExcerptPaper, recoveredUrl: string) {
  const doiUrl = paper.doi && /^10\.\d+\//.test(paper.doi) ? safeUrl("https://doi.org/" + paper.doi) : "";
  const recovered = safeUrl(recoveredUrl);
  if (recovered) {
    const host = new URL(recovered).hostname;
    return doiUrl && ["api.crossref.org","api.openalex.org"].includes(host) ? doiUrl : recovered;
  }
  if (!knownAbstractSources.has(paper.source)) return "";
  const landing = safeUrl(paper.url.replace(/^http:\/\/arxiv\.org\//i,"https://arxiv.org/"));
  return paper.source === "arxiv" || paper.source === "datacite" ? (landing || doiUrl) : (doiUrl || landing);
}

export function selectReadingExcerpt(paper: ExcerptPaper, recoveredUrl: string, claims: FulltextExcerptClaim[]): ReadingExcerpt | undefined {
  const candidates: Candidate[] = [];
  const classify = (text: string): Focus | undefined => resultCue.test(text) || explicitResult.test(text) ? "result" : methodCue.test(text) ? "method" : undefined;
  const scoreFocus = (focus: Focus, text: string) => (focus === "result" ? 100 : 0) +
    (explicitResult.test(text) || measuredRange.test(text) ? 12 : /\d/.test(text) ? 4 : 0);
  const sourceLink = abstractSourceLink(paper, recoveredUrl);
  if (sourceLink && !isAbstractPlaceholder(paper.abstractText)) {
    const anchors = reviewAnchors(paper);
    const sentences = completeSentences(paper.abstractText);
    for (const [index,text] of sentences.entries()) {
      if (!validQuote(text) || (index === sentences.length - 1 && isPossiblyTruncatedAbstract(paper.abstractText))) continue;
      const normalized = normalize(text);
      const matches = anchors.filter(a => normalized.includes(a.quote) || a.quote.includes(normalized));
      const focus = matches.find(a => a.focus === "result")?.focus || classify(text) || matches[0]?.focus;
      if (!focus) continue;
      const anchor = matches.find(a => a.focus === focus && a.note);
      candidates.push({ text, focus, sourceUrl: sourceLink, location: {
        zh: focus === "result" ? "摘要 · 结果" : "摘要 · 方法", en: focus === "result" ? "Abstract · Result" : "Abstract · Method" },
        note: anchor?.note, score: scoreFocus(focus, text) + (anchor ? 8 : 0) });
    }
  }
  for (const claim of claims) {
    const url = safeUrl(claim.url);
    const location = [...new Set([claim.section.trim(),claim.locator.trim()].filter(Boolean))].join(" · ");
    const sentences = completeSentences(claim.quote);
    if (!url || !location) continue;
    for (const text of sentences) {
      const focus = classify(text) || kindFocus(claim.kind);
      if (!focus || !validQuote(text)) continue;
      const chinese = completeSentences(claim.claimZh).find(s => han.test(s) && s.length <= 170);
      const note = sentences.length === 1 && chinese ? { zh: chinese, en: claim.claimEn } : undefined;
      candidates.push({ text, focus, sourceUrl: url, location: { zh: location, en: location }, note,
        score: scoreFocus(focus, text) + 20 + (note ? 8 : 0) });
    }
  }
  const best = candidates.sort((left,right) => right.score - left.score)[0];
  if (!best) return undefined;
  const context = best.note || readingNote(best);
  return {
    kind: "source-excerpt", zh: best.text, en: best.text, sourceUrl: best.sourceUrl, locatorZh: best.location.zh, locatorEn: best.location.en,
    contextZh: context.zh, contextEn: context.en || readingNote(best).en, contextKind: best.note ? "interpretation" : "reading-note",
    quoteLanguage: han.test(best.text) ? "zh" : undefined, expandAbstract: true,
  };
}
