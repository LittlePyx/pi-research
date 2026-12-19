// Keep paper IDs, evaluation cases and human judgments out of the worker.
export const DOMAIN_PROFILES = Object.freeze({
  information_theory: {
    label: "Information theory & communications",
    facets: [
      {
        id: "rate_distortion",
        label: "rate-distortion and lossy source coding",
        terms: ["rate distortion", "rate-distortion", "lossy source coding", "distortion function"],
      },
      {
        id: "semantic_task",
        label: "semantic and task-oriented compression",
        terms: ["semantic compression", "semantic communication", "task oriented compression", "task-oriented compression", "side information"],
      },
      {
        id: "coding_limits",
        label: "coding limits and finite blocklength",
        terms: ["finite blocklength", "channel coding", "source coding", "error exponent", "coding theorem"],
      },
      {
        id: "information_measures",
        label: "information measures and data processing",
        terms: ["mutual information", "information bottleneck", "data processing inequality", "sufficiency", "entropy"],
      },
    ],
    baselineQueries: {
      days: [
        "rate-distortion semantic compression side information",
        "finite blocklength channel coding error exponent",
        "information bottleneck data processing inequality",
      ],
      months: [
        "rate-distortion-perception Gaussian sources",
        "task-oriented compression semantic communication",
        "joint source channel coding finite blocklength",
      ],
      years: [
        "rate-distortion theory source coding foundations",
        "mutual information sufficiency data processing inequality",
        "information bottleneck coding theorem",
      ],
    },
    exclusionSignals: [
      "clinical guideline", "patient", "intensive care", "object detection", "self-driving car", "adversarial example", "document recognition",
      "veterinary", "case report", "tapir", "gas chamber", "hydrogen delivery", "protein structure", "alphafold",
    ],
  },
  applied_mathematics: {
    label: "Applied mathematics & analysis",
    facets: [
      {
        id: "optimal_transport",
        label: "optimal transport and Wasserstein geometry",
        terms: ["optimal transport", "optimal transportation", "wasserstein", "monge ampere", "monge-ampere"],
      },
      {
        id: "functional_inequalities",
        label: "functional inequalities and concentration",
        terms: ["functional inequality", "log sobolev", "logarithmic sobolev", "brunn minkowski", "poincare inequality", "concentration inequality", "isoperimetry"],
      },
      {
        id: "stochastic_localization",
        label: "stochastic localization and high-dimensional geometry",
        terms: ["stochastic localization", "kls conjecture", "kls", "kannan lovasz simonovits", "logconcave", "log-concave"],
      },
      {
        id: "pde_diffusion",
        label: "PDE, diffusion, and variational methods",
        terms: ["partial differential equation", "elliptic equation", "parabolic equation", "fokker planck", "fokker-planck", "langevin diffusion", "gradient flow"],
      },
    ],
    baselineQueries: {
      days: [
        "stochastic localization KLS isoperimetry concentration",
        "Wasserstein gradient flow Fokker-Planck log-Sobolev",
        "optimal transport stability elliptic parabolic inverse problems",
      ],
      months: [
        "functional inequalities stochastic localization log-concave",
        "optimal transport Wasserstein stability partial differential equations",
        "Langevin diffusion sampling log-Sobolev inequality",
      ],
      years: [
        "Eldan stochastic localization KLS conjecture",
        "optimal transportation controlled stochastic dynamics",
        "free boundaries optimal transport Monge-Ampere",
      ],
    },
    exclusionSignals: [
      "medical imaging", "patient", "clinical", "biochemical network", "nanofluidic", "brownian motor", "optical gas chamber",
      "veterinary", "case report", "tapir", "hydrogen delivery", "fuel supply chain", "partially observable", "model predictive control",
    ],
  },
});

function profileFor(key) {
  return Object.hasOwn(DOMAIN_PROFILES, key) ? DOMAIN_PROFILES[key] : null;
}

function terms(value) {
  return String(value || "")
    .normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Match whole phrases, allowing inflection of a final noun.
function includesPhrase(text, phrase) {
  const term = terms(phrase);
  if (!term) return false;
  // The acronym alone can also refer to a clinical condition.
  if (term === "kls" && !/ (?:convex|geometr\w+|isoperimetr\w+|isotrop\w+|logconcav\w+|spectral|conjecture|inequalit\w+) /.test(text)) return false;
  if (text.includes(" " + term + " ")) return true;
  if (term.length < 5 || term.endsWith("s")) return false;
  const plural = term.endsWith("y") ? term.slice(0, -1) + "ies" : term + "s";
  return text.includes(" " + plural + " ");
}

export function discoveryCalibrationSignals(profileKey, record) {
  const profile = profileFor(profileKey);
  const facetIds = [];
  const exclusionSignals = [];
  let titleMatch = false;
  if (profile) {
    // A journal name and words spanning two fields cannot establish a subject.
    const title = " " + terms(record?.title) + " ";
    const abstract = " " + terms(record?.abstractText || record?.abstract) + " ";
    const inTitle = (term) => includesPhrase(title, term);
    const inAbstract = (term) => includesPhrase(abstract, term);
    const matches = (term) => inTitle(term) || inAbstract(term);
    for (const facet of profile.facets) {
      const direct = facet.terms.some(inTitle);
      if (direct) titleMatch = true;
      if (direct || facet.terms.some(inAbstract)) facetIds.push(facet.id);
    }
    for (const signal of profile.exclusionSignals) {
      if (matches(signal)) exclusionSignals.push(signal);
    }
  }
  const likelyWrongType = exclusionSignals.length > 0 && facetIds.length === 0;
  const facetScore = Math.min(4, facetIds.length);
  return {
    facetIds, facetScore, exclusionSignals, likelyWrongType,
    // Give a concept in the title the weight of one focus term, once.
    // This changes triage order only. Evidence checks still run independently.
    priorityBoost: likelyWrongType ? -240 : Math.min(90, facetScore * 32 + (titleMatch ? 20 : 0)),
  };
}

export function domainPriority(score, signals) {
  const raw = score + signals.priorityBoost;
  return Math.max(0, signals.likelyWrongType ? Math.min(5, raw) : raw);
}

function stableIndex(value, length) {
  if (!length) return 0;
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.codePointAt(0) || 0;
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % length;
}

/** @returns {Record<'days'|'months'|'years', string[]>} */
export function mergeDomainQueryCoverage(profileKey, queries, selector = "", limit = 4) {
  const profile = profileFor(profileKey);
  return Object.fromEntries(["days", "months", "years"].map((horizon) => {
    const planned = Array.isArray(queries?.[horizon]) ? queries[horizon] : [];
    const choices = profile?.baselineQueries?.[horizon] || [];
    const seen = new Set();
    const unique = planned.map((query) => String(query || "").trim()).filter((query) => {
      const key = query.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    // Older plans prepend a rotating query. Keep the user route first on cache
    // hits too, so a protected problem branch cannot displace it at limit 2.
    const specific = unique.filter((query) => !choices.includes(query));
    const ids = (title) => discoveryCalibrationSignals(profileKey, { title }).facetIds;
    const facets = new Set(specific.flatMap(ids));
    const related = specific.length ? choices.filter((query) => ids(query).some((id) => facets.has(id))) : choices;
    const fallback = related[stableIndex(selector + ":" + horizon, related.length)];
    const ordered = specific.length ? specific : unique;
    if (fallback && !ordered.includes(fallback)) ordered.push(fallback);
    return [horizon, ordered.slice(0, limit)];
  }));
}

export function domainCoveragePrompt(profileKey) {
  const profile = profileFor(profileKey);
  if (!profile) return "Rely on the supplied research-space evidence.";
  return [
    "Within the user's stated scope only, consider related terminology in " + profile.label + ".",
    profile.facets.map((facet) => facet.label + " [" + facet.terms.slice(0, 3).join(", ") + "]").join("; ") + ".",
    "Possible off-topic usages include " + profile.exclusionSignals.join(", ") + ".",
    "Prioritize the user's question. Vocabulary alone can neither support nor rule out a recommendation. Require the supplied paper evidence.",
  ].join(" ");
}
