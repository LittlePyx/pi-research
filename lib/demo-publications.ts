import type { DemoPaper } from "./demo-research.ts";

// Offline bibliography. Dates retain the precision supplied by publishers,
// Crossref and arXiv's v1 submission records. A later digitization is not a
// book's publication date. No lookup or model call runs in a demo workspace.
type Edition = {
  date?: string;
  venue?: string;
  journal?: string;
  doi?: string;
  online?: string;
  url?: string;
  archive?: string;
  submitted?: string;
};

const informationTheory="IEEE Transactions on Information Theory";
const geometricAnalysis="Geometric and Functional Analysis";
const editions:Record<string,Edition> = {
  "kls-survey": {journal:"10.4310/cdm.2017.v2017.n1.a1", venue:"Current Developments in Mathematics", date:"2017", submitted:"2018-07-10"},
  "convex-clt": {journal:"10.1007/s00222-006-0028-8", venue:"Inventiones mathematicae", online:"2007-01-10", submitted:"2006-04-29"},
  "convex-clt-rates": {journal:"10.1016/j.jfa.2006.12.005", venue:"Journal of Functional Analysis", date:"2007-04", submitted:"2006-11-19"},
  "moment-maps": {journal:"10.5802/afst.1366", venue:"Annales de la Faculté des sciences de Toulouse. Mathématiques", online:"2014-02-13", submitted:"2011-04-14"},
  "kls-logarithmic": {submitted:"2023-03-27"},
  "localization-diffusions": {submitted:"2023-05-18"},
  "slips": {venue:"ICML 2024 · PMLR 235", date:"2024", url:"https://proceedings.mlr.press/v235/grenioux24a.html", submitted:"2024-02-16"},
  "parallel-thin-shell": {submitted:"2025-07-21"},
  "lossy-finite": {journal:"10.1109/tit.2012.2186786", venue:informationTheory, date:"2012-06", submitted:"2011-02-19"},
  "joint-finite": {journal:"10.1109/tit.2013.2238657", venue:informationTheory, date:"2013-05", submitted:"2012-09-06"},
  "low-distortion": {journal:"10.1109/tit.2017.2676811", venue:informationTheory, date:"2017-07", submitted:"2015-10-08"},
  "gaussian-memory": {doi:"10.1109/isit62367.2026.11654140", venue:"IEEE International Symposium on Information Theory", date:"2026-06", submitted:"2026-02-09"},
  "sdpi-networks": {doi:"10.1007/978-1-4939-7005-6_7", venue:"The IMA Volumes in Mathematics and its Applications", date:"2017-04-21", submitted:"2015-08-25"},
  "conditional-dispersion": {submitted:"2014-10-10"},
  "interactive-simulation": {journal:"10.1109/tit.2015.2428236", venue:informationTheory, date:"2015-06", submitted:"2012-03-14"},
  "gaussian-bottleneck": {date:"2005-01", url:"https://jmlr.org/papers/v6/chechik05a.html"},
  "cheeger-laplacian": {doi:"10.1515/9781400869312-013", date:"1970"},
  "kls-localization": {journal:"10.1007/bf02574061", online:"1995-06-01"},
  "logconcave-geometry": {journal:"10.1002/rsa.20135", online:"2006-10-13"},
  "eldan-thin-shell": {journal:"10.1007/s00039-013-0214-y", online:"2013-03-22", archive:"1203.0893", submitted:"2012-03-05"},
  "lee-vempala-localization": {journal:"10.4007/annals.2024.199.3.2", online:"2024-05-01", archive:"1612.01507", submitted:"2016-12-05"},
  "chen-kls": {journal:"10.1007/s00039-021-00558-4", venue:geometricAnalysis, online:"2021-03-24", submitted:"2020-11-27"},
  "klartag-lehec-slicing": {journal:"10.1007/s00039-022-00612-9", venue:geometricAnalysis, online:"2022-09-21", submitted:"2022-03-29"},
  "shannon-fidelity": {date:"1959", venue:"IRE International Convention Record", url:"https://gwern.net/doc/cs/algorithm/information/1959-shannon.pdf"},
  "wyner-ziv": {journal:"10.1109/tit.1976.1055508", date:"1976-01"},
  "costa-epi": {journal:"10.1109/tit.1985.1057105", date:"1985-11"},
  "information-bottleneck": {date:"1999", submitted:"2000-04-24"},
  "i-mmse": {journal:"10.1109/tit.2005.844072", date:"2005-04", submitted:"2004-12-23"},
  "finite-blocklength": {journal:"10.1109/tit.2010.2043769", date:"2010-05"},
  "strong-data-processing": {journal:"10.1109/tit.2016.2549542", date:"2016-06", submitted:"2014-11-13"},
};

export function demoPublication(sample:DemoPaper) {
  const edition=editions[sample.id] || {};
  const doi=edition.journal || edition.doi || null;
  const archive=edition.archive ? "https://arxiv.org/abs/"+edition.archive
    : sample.href?.startsWith("https://arxiv.org/abs/") ? sample.href : null;
  return {
    venue:edition.venue || sample.venue, doi,
    url:doi ? "https://doi.org/"+doi : edition.url || archive || sample.href || "",
    publishedAt:edition.online || edition.date || edition.submitted || sample.year,
    journalDoi:edition.journal || null, journalPublishedOnline:edition.online || null,
    preprintUrl:archive, preprintPublishedAt:archive && edition.submitted || null,
  };
}
