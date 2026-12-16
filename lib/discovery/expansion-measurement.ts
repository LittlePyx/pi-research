import {absentResult, externalResult} from "./statement-context.ts";

// An expansion can be a series, an unrelated observation, or a means
// of measuring another quantity. This check can veto a specific method
// claim. It cannot establish relevance or replace independent review.
type Passage = {text:string;quote:string};
const boundary = /[;；。!?！？]|(?<!\b(?:e\.g|i\.e|et al|Fig|Eq|Dr))\.(?=\s|$)/iu;
const fold = (s:string)=>s.normalize("NFKC").replace(/[–‐‑]/gu,"-").replace(/\s+/gu," ").toLowerCase().trim();
const viscosity = /\bviscosit(?:y|ies)\b|[黏粘](?:度|滞系数)/u;
const shear = /\bshear[- ]viscosit(?:y|ies)\b|剪切[黏粘](?:度|滞系数)/u;
const expansion = /\b(?:expansions?|expanding|expands?)\b|膨胀/u;
const gas = /\b(?:fermi(?:onic)? (?:gas(?:es)?|cloud)|gas of fermions)\b|费米(?:子)?(?:气体?|原子云)/u;
const unitary = /\b(?:unitarity|unitary|resonant(?:ly)? interact\w*|resonant fermi gas)\b|幺正|共振相互作用/u;
const low = /\blow[- ]temperatures?\b|低温/u;
const high = /\bhigh[- ]temperatures?\b|高温/u;

const measurement = /\b(?:measur\w*|observ\w*|empirical|experimentally|experimental (?:extraction|determination|estimate)|experiments? (?:to )?(?:measure|determine|extract))\b|实测|测[得量定]|实验确定/u;
const indirect = /\b(?:re-?analy\w+|review|survey|previous\w*|archiv\w*|published|existing|theory|how to|theoretical|simulat\w*|numerical|prediction|propose\w*|proposals?|ability|methods? (?:for|of)|feasibility)\b|引用|他人|前人|已有|既有|再分析|综述|模拟|理论|设想|方法研究/u;
const alternative = /\b(?:or|not|without|no|whether|could|would|can|might|will)\b|未(?:测|实测)|能否|是否|不要求|不需要|或者?|仅讨论/u;
const otherAim = /\b(?:uncertainty|dependence|effect|bounds?|errors?|limits?) (?:of|in|on)|\bas a function of|protocol|future measurement|by a separate experiment|估计误差|引起的|影响|的?上下?限/u;
function asks(row:string) {
  // A final exclusion is not an alternative sought by the reader.
  const text=row.split(/,?\s+not (?:only |just |a |an )|[,，]不要/u)[0];
  return !otherAim.test(text) && measurement.test(text) && shear.test(text) && expansion.test(text) &&
    !indirect.test(text) && !alternative.test(text);
}

// Require a complete, affirmative experimental statement. In particular,
// a promise to measure something is not a measurement.
const incomplete = /\b(?:could|would|should|might|may|will|can|not|without|never|fail\w*|unable|intend\w*|expect\w*|whether|seek|aim\w*|plan\w*|instead|no|possible|attempt\w*|tri(?:es|ed)|try|hope\w*|wish\w*|nearly|develop\w*|dispute\w*|future)\b|并非|而非|尝试|希望|想[要通过利用]|是否|试图|打算|尚未|不[是能曾用通]|未|没有|可能|拟用|未来|将[在以用]|计划|有望|提出|否认|若能|可用于/u;
const artificial = /\b(?:synthetic|mock|in silico|compute\w*|predic\w*|theor\w*|calculate\w*|monte carlo)\b|预测|仿真|数值|计算机生成/u;
const otherWork = /\b(?:re-?(?:examin|visit)\w*|older|earlier|prior|literature|(?:the )?work of|public data\w*|other (?:authors|groups?)|another (?:group|team|study)|discuss\w*|explain\w*|colleagues|elsewhere|et al|ref|quot(?:e[sd]?|ing)|cit(?:e[sd]?|ing))\b|引述|转述|别的团队|其[他它](?:团队|小组|研究组|课题组)|以往|旧的|此前|文献数据|公开的?/u;
const borrowed = /\b(?:data|datasets?|measurements?|observations?) (?:of ref\.|(?:taken|made available|collected|reported|obtained|provided|supplied|published|made|recorded) by (?!us|our))|(?:已有|他人|前人|其他(?:研究|团队)).{0,16}(?:数据|测量)/u;
function reports(text:string) {
  return ![incomplete,artificial,otherWork,indirect,borrowed].some(re=>re.test(text)) &&
    !externalResult(text) && !absentResult(text);
}

const otherSystem = /\b(?:weakly interacting|non[- ]?unitary|(?:far|away|outside|remote) (?:from )?(?:the )?unitar\w*|(?:bose|pion|electron|classical|molecular) (?:gas|fluid)|water|gas model)\b|远离幺正|非幺正|玻色|弱相互作用|水的剪切/u;
const otherQuantity = /\bbulk viscosity\b|体[粘黏]度/u;
const otherMethod = /\b(?:damping|oscillat\w*|spectroscopy|modes?|attenuation|pendulum|sound waves?|expansion (?:factor|of another gas)|absence|independent\w* of|respectively)\b|阻尼|声衰减|衰减法|振荡法|膨胀后|噪声谱|干涉法/u;
const series = /expansion of (?:the |a )?(?:hydrodynamic |model |governing )?(?:equations?|functions?|series|polynomial|collision)|(?:virial|temperature|skeleton|knudsen|series|order|fugacity|[εϵ]|epsilon|large[- ]n|taylor|perturbative|light[- ]cone|kinetic)[- ]expansion|expansion (?:in powers|parameter)|维里|级数|展开式/u;
const competing = /\b(?:densit\w*|conductivity|equation of state|diffusivity|harmonics?|contact|temperature|radius|frequency|correction|shift|slope|pressure|entropy|ratio)\b|密度|热导|频率|半径|修正|温度|熵|比值|耗散/u;
const differentClause = /\b(?:instead of|but|whereas|while|and (?:we |the |then )?(?:measur|use|find|determin|track|observ|record|study|explore))\b|而非|同时|另用|并用/u;

const active = /\b(?:measur(?:e[ds]?|ing)|determin(?:e[ds]?|ing)|extract(?:ed|ing|s)?|infer(?:s|red|ring)?|deduc(?:e[ds]?|ing)|find|found|obtain(?:ed|ing|s)?|yield(?:ed|s)?|give[sn]?)\s+(?:(?:the|its|a|our|their|absolute|gas|dynamic|direct|local|average|trap[- ]averaged)\s+){0,3}(?:shear[- ])?viscosity\b/u;
const reported = /\b(?:our(?: first)?|this study reports (?:a|the)|we (?:report|present) (?:a|the)(?: first)?) measurements? of (?:the |its )?(?:shear[- ])?viscosity\b/u;
const passive = /\b(?:shear[- ])?viscosity\b.{0,80}\b(?:is|was|has been)\s+(?:directly |experimentally )?(?:measured|extracted|obtained|determined)\b/u;
const activeZh = /(?:实测|测得|测量|测定|提取|确定|得到|获得|拟合)(?:了|出)?[^。；，,]{0,24}(?:剪切)?[粘黏](?:度|滞系数)/u;
const passiveZh = /剪切[粘黏](?:度|滞系数)(?:是)?由.{0,22}膨胀(?:测得|测定|测量)/u;
const author = /\b(?:we|our|(?:the|this) (?:experiment|study|work)|the authors|us)\b|我们|本文|本研究|作者|本工作|本实验/u;
const observed = /\b(?:measur\w*|observ\w*|experiments?|our laboratory|expansion (?:profile|data))\b|(?:we|authors) (?:employ(?:ed)?|use[ds]?|perform(?:ed)?|directly determined|directly obtained)\b|测[量定得]|观测|实测|实验|膨胀图像/u;
const link = /\b(?:by|from|using|use[ds]?|via|employ\w*|through|observ\w*|performed|with|during|in|of|our|monitor|fitting|based on) (?:\S{1,22} ){0,6}expan(?:sion|ding)|\bexpansion.{0,55}\b(?:to|allows?|allowed|yields?|provides?|measurements?)|(?:用|通过|以|据|从|在|实测|测量|由|记录).{0,22}膨胀/u;
const nounEnd = /viscosity(?=$|[,.;]|\s+(?:at|by|in|during|through|using|from|based|for|via|on|with|of|and|as|is|was|has)\b)|[粘黏](?:度|滞系数)(?=$|[。，,]|是?由)/u;

function direct(text:string) {
  if (!expansion.test(text) || !viscosity.test(text) || !reports(text) || !link.test(text) ||
      !observed.test(text) || !nounEnd.test(text) ||
      [otherSystem,otherQuantity,otherMethod,series].some(re=>re.test(text))) return false;
  const object = active.exec(text) || reported.exec(text) || passive.exec(text) || activeZh.exec(text) || passiveZh.exec(text);
  if (!object || !(author.test(text) || passive.test(text) || activeZh.test(text) || passiveZh.test(text))) return false;
  const a = text.search(expansion), b = text.search(viscosity);
  const between = text.slice(Math.min(a,b),Math.max(a,b)).replace(/aspect ratio/gu,"");
  if (competing.test(between) || competing.test(object[0]) || differentClause.test(between)) return false;
  return !/\b(?:measured|determined|obtained|extracted) by\s+(?!(?:us\b|using|(?:an? |the |observing |studying |measuring |cloud |free |anisotropic )*(?:expan|release)))/u.test(text);
}

// Keep comparisons after the result out of the attribution. Only a
// consecutive pair can give meaning to a reference to "the viscosity".
function externalContext(row:string,article:string) {
  // An isolated positive quote cannot overturn explicit provenance
  // or a qualification immediately introducing that statement.
  const at=article.indexOf(row);
  if (at<=0 || at!==article.lastIndexOf(row)) return false;
  const prev=article.slice(0,at).split(boundary).map(s=>s.trim()).filter(Boolean).at(-1)||"";
  return /\b(?:reproduce|re-?analy\w*|synthetic|only simulat\w*|simulations? (?:show|only)|review|thought experiment|not what we did|following (?:statement|claim) is (?:untrue|false)|work of (?:the|a) group)\b|模拟结果|只[是做]?模拟|以下(?:说法|陈述).{0,4}(?:错误|不正确)/u.test(prev);
}
function supports(wanted:string, article:string, passage:Passage) {
  const quote=fold(passage.quote);
  if (!viscosity.test(quote) || !expansion.test(quote)) return false;
  const rows=fold(passage.text).split(boundary).map(s=>s.trim()).filter(Boolean);
  const system = (s:string)=>(!gas.test(wanted)||gas.test(s))&&(!unitary.test(wanted)||unitary.test(s));
  return rows.some((row,i)=>{
    const line = row
      .replace(/^(?:unlike|to see|与).{1,80}?[,，] *(?=we |我们)/u,"")
      .replace(/^.+?(?:,\s+(?:while|but) |,在(?=高温|低温))(?=.{0,29}(?:we |实测))/u,"")
      .replace(/^we (?:simulate|predict|calculate)\w* .{1,55}? and (?=measured )/u,"we ")
      .replace("both numerical fits and observations of","observations of")
      .replace(/^we compared .{1,60}? and (?=(?:by|using|through|from) )/u,"we ");
    const text = line.split(/(?:,? (?:and |but )?(?:we )?(?:compare|compared|unlike|versus) |[,，](?:并)?与|[,，]而(?:用|通过))|(?:,?\s+(?:rather than|and compare|which (?:agrees|exhibits)|in agreement with|compared with)\b|，(?:并与|与理论))/u)[0];
    if (externalContext(row,article) || !direct(text) || low.test(wanted) && !low.test(text) || high.test(wanted) && !high.test(text)) return false;
    if (shear.test(text)) return system(text);
    const prior=rows[i-1];
    if (!prior || !shear.test(prior) || !reports(prior) || !observed.test(prior) ||
        otherSystem.test(article) || otherQuantity.test(article) || !article.includes(prior) || !article.includes(row)) return false;
    return system(text) || /the cloud|the gas|this gas|its expansion|该气体|原子云/u.test(text) &&
      article.split(boundary).some(line=>system(line)&&shear.test(line));
  });
}

export function expansionMeasurementConflict(claim:string,citations:Passage[],abstract="") {
  if (!/[黏粘]|viscos/i.test(claim)) return false;
  const wanted=fold(claim);
  const target=wanted.split(boundary).filter(asks);
  if (!target.length) return false;
  const article=fold(abstract);
  const otherData=borrowed.test(article);
  // Data collection and a determination from those data are separate
  // claims. An explicit reanalysis does not imply a new experiment.
  const ownData=/\b(?:own|personally|collected by|direct(?:ly)?|performed by)\b|亲自|自己|自行|自采|直接/u;
  const analysis=/\bwe (?:determine|infer|extract|obtain|derive|estimate)\b.{0,130}\b(?:using|from|with|based on) (?:\S+ ){0,4}expansion (?:measurements|data)\b|(?:我们|作者|本文).{0,12}膨胀数据.{0,16}(?:推断|确定|提取|估计|得到)/u;
  const requireOwn=/\b(?:own (?:\w+ ){0,3}(?:measurements?|data|observations?|experiments?)|personally (?:collect|record|perform)\w*)\b|亲自|自己(?:记录|采集)|自行采集|自采/u.test(wanted);
  if (requireOwn && (otherData || !citations.some(c=>claimsCollection(fold(c.quote)) &&
    claimsCollection(fold(c.text)) && reports(fold(c.text))))) return true;
  const credited=citations.some(c=>borrowed.test(fold(c.quote)) && article.includes(fold(c.quote)));
  return target.some(t=>!citations.some(c=>
    (!otherData || credited && !ownData.test(t) && analysis.test(fold(c.quote))) && supports(t,article,c)));
}

// An author can analyse another group's experimental data. A statement
// about who collected them must itself be documented.
function claimsCollection(s:string) {
  if (!expansion.test(s)||/\b(?:not|never|without)\b|没有|并非|未曾/u.test(s)) return false;
  if (/\bexpansion (?:data|measurements|observations) (?:were )?(?:collected|taken|obtained|recorded) by (?:us|our (?:group|team))\b|膨胀(?:实验)?数据由(?:我们|本组|作者)(?:采集|记录)/u.test(s)) return true;
  return /\b(?:their|our|its) own (?:cloud )?expansion (?:data|measurements|observations)\b|\b(?:we|the authors|our (?:group|team)|the team) (?:also |personally |directly )?(?:collect\w*|took|take|record\w*|perform\w*|obtain\w*|conduct\w*) (?:a |an |new |the |our |their |cloud |own |free |anisotropic )*(?:expansion (?:data|experiments?|measurements?)|expansion of the cloud)\b|(?:我们|本(?:研究|团队|文)|作者|该团队)(?:(?:自行|自己|首次|亲自|独立|重新|直接|使用|采用|通过|用|在(?:自己|本组|我们的)的?实验室)){0,4}(?:采集|取得|记录|亲自完成|完成).{0,16}膨胀/u.test(s);
}
export function collectionConflict(claim:string,citations:string[]) {
  if (!/expan|膨胀/iu.test(claim)||!claimsCollection(fold(claim)))return false;
  return !citations.some(c=>claimsCollection(fold(c))&&!borrowed.test(fold(c)));
}
