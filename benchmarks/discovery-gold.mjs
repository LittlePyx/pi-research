// Offline labels only. The worker owns the vocabulary and never imports this file.
// DOI records were checked against Crossref or DataCite. Preserve subtitles
// when the registrar supplies them, even if an older fixture omitted one.
import { DOMAIN_PROFILES } from "../lib/discovery/domain-coverage.mjs";

export const DISCOVERY_BENCHMARK_VERSION = "2026-12-13.v3";

export const DISCOVERY_BENCHMARK_GATES = Object.freeze({
  recallAtK: 0.8,
  precisionAt10: 0.7,
  wrongTypeRate: 0.05,
  facetCoverage: 0.75,
});

export const DISCOVERY_GOLD_SETS = Object.freeze({
  information_theory: {
    ...DOMAIN_PROFILES.information_theory,
    positives: [
      {
        title: "Rate-Distortion-Perception Tradeoff for Gaussian Vector Sources",
        doi: "10.1109/jsait.2024.3509420",
        venue: "IEEE Journal on Selected Areas in Information Theory",
        facet: "rate_distortion",
        liveCheck: true,
      },
      {
        title: "On the Computation of the Gaussian Rate-Distortion-Perception Function",
        doi: "10.1109/jsait.2024.3381230",
        venue: "IEEE Journal on Selected Areas in Information Theory",
        aliases: ["On the Computation of the Gaussian Rate–Distortion–Perception Function"],
        facet: "rate_distortion",
        liveCheck: true,
      },
      {
        title: "On Information and Sufficiency",
        doi: "10.1214/aoms/1177729694",
        venue: "The Annals of Mathematical Statistics",
        facet: "information_measures",
        liveCheck: true,
      },
      {
        title: "Rate-Distortion Limits for Task-Oriented Compression with Side Information",
        doi: "10.3390/e28060593",
        venue: "Entropy",
        facet: "semantic_task",
        liveCheck: true,
      },
      {
        title: "The Information Bottleneck Method",
        doi: "10.48550/arxiv.physics/0004057",
        venue: "arXiv",
        facet: "information_measures",
        liveCheck: true,
      },
      {
        title: "The Rate-Distortion Function for Source Coding with Side Information at the Decoder",
        doi: "10.1109/tit.1976.1055508",
        venue: "IEEE Transactions on Information Theory",
        facet: "semantic_task",
        liveCheck: false,
      },
      {
        title: "Channel Coding Rate in the Finite Blocklength Regime",
        doi: "10.1109/tit.2010.2043769",
        venue: "IEEE Transactions on Information Theory",
        facet: "coding_limits",
        liveCheck: false,
      },
      {
        title: "Finite-Blocklength Information Theory",
        doi: "10.1016/j.fmre.2025.12.032",
        venue: "Fundamental Research",
        facet: "coding_limits",
        liveCheck: false,
      },
      {
        title: "Strong Data Processing Inequalities and Phi-Sobolev Inequalities for Discrete Channels",
        doi: "10.1109/tit.2016.2549542",
        venue: "IEEE Transactions on Information Theory",
        aliases: ["Strong Data Processing Inequalities and Φ-Sobolev Inequalities for Discrete Channels"],
        facet: "information_measures",
        liveCheck: false,
      },
      {
        title: "The CEO problem [multiterminal source coding]",
        doi: "10.1109/18.490552",
        venue: "IEEE Transactions on Information Theory",
        facet: "rate_distortion",
        liveCheck: false,
      },
    ],
    hardNegatives: [
      { title: "Gradient-based learning applied to document recognition", doi: "10.1109/5.726791", venue: "Proceedings of the IEEE", reason: "computer vision, not the configured information-theory problem" },
      { title: "Feature Squeezing: Detecting Adversarial Examples in Deep Neural Networks", doi: "10.14722/ndss.2018.23198", venue: "Proceedings 2018 Network and Distributed System Security Symposium", reason: "adversarial machine learning" },
      { title: "Deep learning for object detection and scene perception in self-driving cars: Survey, challenges, and open issues", doi: "10.1016/j.array.2021.100057", venue: "Array", reason: "computer-vision survey" },
      { title: "Consensus on circulatory shock and hemodynamic monitoring. Task force of the European Society of Intensive Care Medicine", doi: "10.1007/s00134-014-3525-z", venue: "Intensive Care Medicine", reason: "clinical guideline" },
      { title: "Highly accurate protein structure prediction with AlphaFold", doi: "10.1038/s41586-021-03819-2", venue: "Nature", reason: "protein structure prediction" },
    ],
  },
  applied_mathematics: {
    ...DOMAIN_PROFILES.applied_mathematics,
    positives: [
      {
        title: "Eldan's Stochastic Localization and the KLS Conjecture: Isoperimetry, Concentration and Mixing",
        doi: "10.4007/annals.2024.199.3.2",
        venue: "Annals of Mathematics",
        aliases: ["Eldan’s Stochastic Localization and the KLS Conjecture: Isoperimetry, Concentration and Mixing"],
        facet: "stochastic_localization",
        liveCheck: true,
      },
      {
        title: "An Almost Constant Lower Bound of the Isoperimetric Coefficient in the KLS Conjecture",
        doi: "10.1007/s00039-021-00558-4",
        venue: "Geometric and Functional Analysis",
        facet: "stochastic_localization",
        liveCheck: true,
      },
      {
        title: "Optimal transportation under controlled stochastic dynamics",
        doi: "10.1214/12-aop797",
        venue: "The Annals of Probability",
        facet: "optimal_transport",
        liveCheck: true,
      },
      {
        title: "Free boundaries in optimal transport and Monge-Ampere obstacle problems",
        doi: "10.4007/annals.2010.171.673",
        venue: "Annals of Mathematics",
        aliases: ["Free boundaries in optimal transport and Monge–Ampère obstacle problems"],
        facet: "optimal_transport",
        liveCheck: true,
      },
      {
        title: "A note on Talagrand's transportation inequality and logarithmic Sobolev inequality",
        doi: "10.1007/s00440-009-0231-9",
        venue: "Probability Theory and Related Fields",
        aliases: ["A note on Talagrand’s transportation inequality and logarithmic Sobolev inequality"],
        facet: "functional_inequalities",
        liveCheck: true,
      },
      {
        title: "The Brunn-Minkowski inequality",
        doi: "10.1090/s0273-0979-02-00941-2",
        venue: "Bulletin of the American Mathematical Society",
        facet: "functional_inequalities",
        liveCheck: false,
      },
      {
        title: "A User's Guide to Optimal Transport",
        doi: "10.1007/978-3-642-32160-3_1",
        venue: "Lecture Notes in Mathematics",
        aliases: ["A User’s Guide to Optimal Transport"],
        facet: "optimal_transport",
        liveCheck: false,
      },
      {
        title: "Euclidean, metric, and Wasserstein gradient flows: an overview",
        doi: "10.1007/s13373-017-0101-1",
        venue: "Bulletin of Mathematical Sciences",
        aliases: ["{Euclidean, metric, and Wasserstein} gradient flows: an overview"],
        facet: "pde_diffusion",
        liveCheck: false,
      },
      {
        title: "Gaussian Cooling and Dikin Walks: The Interior-Point Method for Logconcave Sampling",
        doi: "10.48550/arxiv.2307.12943",
        venue: "arXiv",
        facet: "stochastic_localization",
        liveCheck: false,
      },
      {
        title: "Reducing Isotropy and Volume to KLS: Faster Rounding and Volume Algorithms",
        doi: "10.1145/3795687",
        venue: "Journal of the ACM",
        facet: "stochastic_localization",
        liveCheck: false,
      },
    ],
    hardNegatives: [
      { title: "Stochastic resonance", doi: "10.1103/revmodphys.70.223", venue: "Reviews of Modern Physics", reason: "broad physics match without the configured mathematical route" },
      { title: "Artificial Brownian motors: Controlling transport on the nanoscale", doi: "10.1103/revmodphys.81.387", venue: "Reviews of Modern Physics", reason: "nanophysics transport" },
      { title: "Optimal Signal Processing in Small Stochastic Biochemical Networks", doi: "10.1371/journal.pone.0001077", venue: "PLoS ONE", reason: "biochemical network application" },
      { title: "Transport phenomena in nanofluidics", doi: "10.1103/revmodphys.80.839", venue: "Reviews of Modern Physics", reason: "nanofluidics review" },
      { title: "Optical tomography in medical imaging", doi: "10.1088/0266-5611/15/2/022", venue: "Inverse Problems", reason: "medical imaging" },
      { title: "Planning and acting in partially observable stochastic domains", doi: "10.1016/s0004-3702(98)00023-x", venue: "Artificial Intelligence", reason: "AI planning rather than the configured analysis routes" },
      { title: "Stochastic Model Predictive Control: An Overview and Perspectives for Future Research", doi: "10.1109/mcs.2016.2602087", venue: "IEEE Control Systems", reason: "control survey rather than the configured analysis routes" },
    ],
  },
});

export function discoveryGoldSet(profileKey) {
  return Object.hasOwn(DISCOVERY_GOLD_SETS, profileKey) ? DISCOVERY_GOLD_SETS[profileKey] : null;
}
