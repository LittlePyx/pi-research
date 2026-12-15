import {matchesPassiveNull} from "./null-finding.ts";
import {measurementCapability, requestsMeasurement} from "./measurement-results.ts";
import {absentResult, currentClaim, externalResult} from "./statement-context.ts";

const boundary = /[;；。!?！？]|(?<!\b(?:e\.g|i\.e|et al|Fig|Eq|Dr))\.(?=\s|$)/iu;
const measure = /\b(?:measur(?:e[ds]?|ing|ements?)|observations?|observed|detections?|detected)\b|实测|测得|测定|测量|观测|探测/iu;
const any = (...patterns:RegExp[]) => (text:string) => patterns.some(p=>p.test(text));

const historical = any(
  /\b(?:previous|prior|past|earlier|published|existing|archival) (?:[\w-]+ ){0,3}(?:measurements?|observations?|data|experiments?|work|research|studies|study)\b/iu,
  /\b(?:previously|formerly) (?:measured|observed|detected|reported)\b/iu,
  /(?:此前|已有|现有|早期|前人|他人|以往|先前|近期|近日|最近).{0,20}(?:实测|测得|测量|观测|数据|实验|工作|研究)/u,
);
const attributed = any(
  /\b(?:recent|prior|past|previous|earlier|other) (?:[\w-]+ ){0,3}(?:authors?|groups?|studies|papers?|observations?|experiments?|reports?) (?:have |had |also )?(?:report|show|reveal|measur|observ|detect|provide|find|found|present)\w*\b/iu,
  /\b(?:measured|observed|detected|reported) (?:previously|by (?:others|(?:other|another|a different) (?:authors?|groups?|teams?))|in (?:an? )?(?:previous|earlier|prior) (?:work|stud(?:y|ies)|experiments?))\b/iu,
  /\b(?:previous|prior|recent|earlier) (?:[\w-]+ ){0,3}(?:observations?|detections?|measurements?) of\b/iu,
  /(?:此前|早期|前人|他人|以往|先前)(?:的|相关)?(?:研究|工作|实验|观测)?(?:中|已|曾)?(?:发现|显示|报告|测得|实测|观测到)/u,
);
const discussion = any(
  /\b(?:explain|interpret|understand|reproduce|review|discuss|account for|summari[sz]e)\w*\b[^.;]{0,100}\b(?:previous|earlier|recent|published|reported|prior|available|existing|past)\b[^.;]{0,80}\b(?:measurements?|observations?|experiments?|experimental (?:results?|data))\b/iu,
  /(?:解释|理解|分析|回顾|综述|探讨).{0,28}(?:过去|他人|前人|先前|以往|已有|早期|近期|现有|此前).{0,36}(?:实测|测量|观测|实验)/u,
);
const planned = any(
  /\b(?:future|planned|proposed|prospective|forthcoming)\b[^.;]{0,110}\b(?:observations?|detection|measurements?|experiments?|measure|observe|detect)\b/iu,
  /\b(?:(?:aim|goal|objective|intent|plan|purpose)s? (?:is|was) to|(?:aim|plan|intend|propose|hope|expect|seek)(?:s|ed)? to|will) (?:[\w-]+ ){0,5}(?:measur\w*|observ\w*|detect\w*)\b/iu,
  /\b(?:propose[ds]?|design(?:ed)?|outline|develop\w*) (?:[\w-]+ ){0,5}(?:scheme|method|technique|approach|protocol|for)\b[^.;]{0,90}\b(?:detect|observe|measure\w*|measuring)\b/iu,
  /\b(?:would allow|propose[ds]?|feasibility of) (?:[\w-]+ ){0,4}(?:measurements?|measuring|observing|detecting)\b|\b(?:measurements?|observations?) (?:are|were) planned\b/iu,
  /(?:打算|拟在|未来|计划|有望|旨在|预计|将(?:会|在)?).{0,40}(?:测量|实测|测得|测定|探测|观测)/u,
);
const predicted = any(
  /\b(?:we|the authors?|our (?:model|theory)) (?:also )?(?:theoretically|predicts?|forecast\w*|simulate[ds]?)\b/iu,
  /\b(?:make|present|provide) (?:\w+ ){0,2}(?:predictions?|forecasts?) for\b|\b(?:uncertainty|errors?) in (?:the )?predicted\b/iu,
  /\b(?:derive|estimate|compute|calculate|determine|analy[sz]e|prove|model)\w*(?: [\w-]+){0,10} theoretically\b|\b(?:purely|strictly|only) theoretical\b/iu,
  /\btheoretical (?:study|model|investigation|analys[ei]s|prediction|calculations?|estimate|derivation|upper bound|lower bound)\b/iu,
  /(?:我们|本文|模型)(?:预言|预测)|从理论上|理论(?:模型|分析|推导|预测|计算)|数值(?:计算)?模拟/u,
);
const missing = any(
  /\b(?:(?:did|does|do|have|has|was|were|is|are) not|never) (?:[\w-]+ ){0,4}(?:measure|measurements?|measured|observed|detected)\b/iu,
  // No change was measured is a result. No measurement was made is not.
  /\b(?:no|without) (?:[\w-]+ ){0,4}(?:measurements?|observations?)\b/iu,
  /(?:尚未|未曾|未能|并未|没有|从未|未).{0,6}(?:测量|实测|测得|观测|探测)/u,
);

// Consider the authors' own result even when the sentence opens with a
// baseline or a comparison. Analysing archival data can yield a new result.
const subjects = /\b(?:we|the (?:team|authors?|researchers?)|(?:this|our) (?:analysis|paper|study|work)) /.source;
const modifiers = /(?:also |independently |experimentally |directly |precisely |then |now |have |already |additionally |here |quantitatively |confidently |further ){0,4}/.source;
const action = /(?:(?:measure|observe)[ds]?|detect(?:s|ed)?|(?:report|obtain|provide|present|perform|make)(?:s|ed)? (?:[\w-]+ ){0,5}(?:measurements?|detection|observations?))\b/.source;
const researcher = /(?:我们|作者|本文|本工作|本研究)(?:在此|直接|还|也|则|独立|已经|已|首次|重新|实际|进一步)*(?:实测|测得|测量了|观测到|探测到)/u;
const author = new RegExp(subjects+modifiers+action+"|"+researcher.source,"iu");
const completed = any(
  /\b(?:then|and|also|subsequently) (?:independently |directly |experimentally )?(?:measured|detected|observed)\b/iu,
  /\b(?:was|were|has been|have been) (?:also |directly |independently |experimentally |successfully ){0,3}(?:measured|detected|observed)\b/iu,
  /\b(?:we|the authors?) (?:predict|model|calculate|simulate|derive)\w* and (?:also |experimentally )?(?:measure|observe|detect)\w*\b/iu,
  /\bour (?:new )?(?:measurements?|observations?) (?:reveal|suggest|show|confirm|give|yield|establish|indicate)\w*\b/iu,
);
const secondaryVerb = /\b(?:prior|earlier|previous|proposed|simulated|predicted|predictions?|forecasts?|plans?|designs?|methods?|schemes?|guidelines?)\b/iu;
const withExperiment = any(
  /\b(?:determined|tested|found|observed|verified|confirmed|validated) experimentally\b|\bby (?:directly )?measuring\b/iu,
  /\b(?:the )?measured\b[^.;]{0,88}\b(?:agre\w+|consistent|match\w*|compared|theoretical|predict\w*)\b/iu,
  /\b(?:our|experimental|direct) (?:[\w-]+ ){0,3}measurements?\b/iu,
  /实验(?:发现|测得|测定|测量)|(?:实测|测得).{0,32}(?:与.{0,18}(?:一致|吻合)|对比)|(?:直接|实际)测量了/u,
);
function own(text:string) {
  const who = author.exec(text);
  if (who) return !secondaryVerb.test(who[0]);
  return (completed(text) || withExperiment(text)) &&
    !missing(text) && !attributed(text) && !externalResult(text) && !discussion(text);
}

// Only guard explicit requests or assertions. Methods, plans, comparisons
// and analysis of previous measurements are useful results in their own right.
const tentative = /\b(?:how to|whether|could|would|might|may|will|can|feasibility|not|never|no|without|hypothetical|simulated|synthetic)\b|尚未|没有|并未|未曾|没能|未能|未(?:测|实测)|能否|是否|如何|不要求|不需要|模拟|仿真/iu;
const alternatives = /\b(?:prediction|theory|forecast|model|simulation|design|estimate)s?\s+(?:or|and\/or)\b|\bor\s+(?:a |an )?(?:prediction|theory|forecast|model|simulation|design|estimate)s?\b|(?:理论|预测|模拟|计划).{0,10}(?:或|或者)|或.{0,8}(?:理论|预测|模拟|计划)/iu;
const secondary = /\b(?:re-?analy[sz]\w*|meta-analysis|review of|re-?interpret\w*|prospects?|method (?:for|of)|designed to)\b|二次分析|重新分析|回顾|测量方法|可行性|用于测量/iu;
function asksForResult(text:string) {
  if (!(requestsMeasurement(text) || author.test(text) || /\b(?:actual|direct|experimental|new) measurements?\b|测量了|实验证明/iu.test(text))) return false;
  if (measurementCapability(text) || tentative.test(text) || alternatives.test(text)) return false;
  return own(text) || !(secondary.test(text) || historical(text) || nonMeasurement(text));
}

function nonMeasurement(text:string) {
  if (own(text)) return false;
  const line = currentClaim(text);
  return measurementCapability(line) || predicted(line) || planned(line) || discussion(line) ||
    attributed(line) || missing(line) || (measure.test(line) && (absentResult(line) || externalResult(line)));
}

// Compare only identifiable physical observables, including translations.
// These groups allow aliases, they do not turn a shared label into proof.
const quantities = [
  /\btemperatures?\b|温度|亮温|气温/iu,
  /\b(?:thickness(?:es)?|lengths?|distances?|displacements?|wavelengths?|radii|radius|diameters?|heights?|sizes?)\b|厚度|长度|距离|位移|波长|半径|直径|高度|尺寸/iu,
  /\b(?:masses|mass)\b|(?:恒星|天体|分子|太阳|电子|样品|样本|气体|行星|粒子|离子)的?质量/iu,
  /\b(?:energies|energy|work done|heat capacity)\b|能量|热容/iu,
  /\b(?:velocit(?:y|ies)|speeds?)\b|速度|声速|转速|流速/iu,
  /\b(?:frequency|frequencies|periods?|lifetimes?|durations?|time delays?|relaxation times?)\b|频率|周期|寿命|时长|时延|弛豫时间/iu,
  /\b(?:viscosity|viscosities)\b|[粘黏]度/iu,
  /\b(?:thermal conductivity|heat conductivity|diffusivity|diffusion coefficients?)\b|热导率|导热(?:率|系数)|扩散系数/iu,
  /\b(?:density|densities|concentrations?)\b|密度|浓度/iu,
  /\b(?:resistances?|resistivity|electrical conductivity|conductance|impedance)\b|电阻|电导|阻抗/iu,
  /\b(?:voltages?|electric fields?|electric potential)\b|电压|电场|电势/iu,
  /\bcurrents?\b(?=\s*(?:$|[,，;.?!]|and\b|of\b))|电流/iu,
  /\b(?:magnetic fields?|magnetic flux|magneti[sz]ation)\b|磁场|磁通|磁化强度/iu,
  /\b(?:pressure|stress|tensile strength|elastic modulus|young['’]s modulus)\b|压强|压力|应力|抗拉强度|弹性模量/iu,
  /\b(?:forces?|torques?)\b|作用力|扭矩|力矩/iu,
  /\b(?:optical depth|eclipse depth|transit depth|reflectivity|reflectance|albedo|absorbance|transmittance|polarization)\b|\b(?:transit|eclipse)\b[^,;]{0,38}\bdepth\b|光学深度|食.{0,4}深度|食深|反射率|反照率|吸光度|透射率|偏振度/iu,
  /\b(?:auto[- ]?|cross[- ]?)?correlation(?:s| functions?| coefficients?)?\b|[互自]相关|相关函数|相关系数/iu,
  /\b(?:redshifts?|blueshifts?|wave ?numbers?|(?:emission|spectral|absorption) lines?)\b|红移|蓝移|波数|发射线|吸收线|谱线/iu,
];

const verbal = /\b(?:(?:measure|observe)[sd]?|detect(?:s|ed)?|measurements?(?: of)?)\b|实测(?:了|的)?|测得(?:了|的)?|测量了|观测到(?:了)?/iu;
const limits = /[;；。]|\b(?:at(?! (?:a |an )?(?:average |mean )?(?:depth|frequency)\b)|with(?! an? (?:oscillation )?frequency\b)|by|using|under|via|during|from|while|in|and (?:evaluate|compare|test|find|explain|verify|identify|discuss|determine|report|show)|relative to|compared|based on|to determine|as a function of|to study|than|between|not the)\b|[,，](?: not|而非|在|由|[^，。]{1,15}由)|并(?:以|用|据|通过|推|估|预)|相较|作为|从而|用于/iu;
const adjunct = /\b(?:temperature|mass|density|energy|pressure|frequency)[- ](?:independent|dependent|based|controlled|induced|resolved|normalized|driven|weighted|corrected|tuned|integrated|selected|limited)\b/giu;
const unclear = /\b(?:as (?:a )?(?:probe|proxy|measure)|inferred from|in terms of|respectively|indirectly|proportional to|or)\b|或|间接|分别|反演/iu;

function objects(statement:string): RegExp[] {
  // "Others measured current but we measured voltage": only take the latter.
  const who = author.exec(statement);
  const text = who ? statement.slice(who.index) : statement;
  const hit = verbal.exec(text);
  if (!hit || unclear.test(text.split(limits,1)[0])) return [];
  const right = text.slice(hit.index+hit[0].length);
  const head = right.split(limits,1)[0];
  if (unclear.test(head)) return [];
  if (verbal.test(head)) {
    // Two measured quantities in coordinated clauses can both be valid.
    // Leave a comparison with unclear attribution to the reviewer.
    const pair = text.split(/\band (?=(?:(?:we|also|then) )?(?:also )?(?:measur|observ|detect))/iu);
    if (pair.length!==2 || !pair.every(s=>verbal.test(s)) || pair.some(attributed)) return [];
    const measured = pair.map(s=>objects(s));
    return measured.every(q=>q.length) ? measured.flat() : [];
  }
  const before = text.slice(0,hit.index).split(/[,，;；。]/u).at(-1)!.slice(-90);
  const passive = /\b(?:was|were|been|is|are)(?: directly| experimentally| the only)?\s*$/iu.test(before) ||
    (/^measurements?$/iu.test(hit[0]) && !/^\s*of\b/iu.test(right)) ||
    (/实测|测量/u.test(hit[0]) && (!right.trim() || /^(?:结果|数据|值|显示|表明|是|的?量|[。.!！])/.test(right)));
  const object = (passive ? before : head.slice(0,120)).replace(adjunct,"");
  if (/\b(?:data|quality|parameters?|analysis|sensors?|measurements?|relationship|relation|change of|ratio)\b|质量分数|相关性|与.{0,12}关系|质量评估/iu.test(object)) return [];
  return quantities.filter(q=>q.test(object));
}

// A simulation can itself be the subject of a measurement. Only require a
// real observation for an unqualified, explicitly named measured quantity.
export function physicalReading(claim:string) {
  return verbal.test(claim) && !/\b(?:synthetic|simulat\w*|mocks?|numerical|prediction|models?)\b|模拟|仿真|合成数据|数值实验/iu.test(claim) &&
    claim.split(boundary).some(s=>asksForResult(s) && objects(s).length>0);
}

export function measurementConflict(claim:string, citations:string[]) {
  if (!citations.length || !claim.trim() || !/[测验]|检出|\b(?:detec|observ|measur|empirical)\w*/iu.test(claim)) return false;
  const requested = claim.split(boundary).map(s=>s.trim()).filter(asksForResult);
  if (!requested.length) return false;
  // Use only the sentences covered by the citations. One real joint result
  // can substantiate the claim alongside a theory or previous work.
  const statements = citations.flatMap(t=>t.split(boundary)).map(t=>t.trim()).filter(Boolean);
  if (!statements.length) return false;
  const possible = statements.filter(s=>!nonMeasurement(s));
  if (!possible.length) {
    if (requested.length===1 && statements.length===1 && matchesPassiveNull(requested[0],statements[0])) return false;
    return true;
  }
  return requested.some(r=>{
    const wanted = objects(r);
    if (!wanted.length) return false;
    return possible.every(s=>{
      const given = objects(s);
      return given.length > 0 && wanted.every(q=>!given.includes(q));
    });
  });
}

// When a short legacy quote occurs more than once, the full sentence is
// ambiguous. A longer quote or a unit ID must resolve conflicting accounts.
export function ambiguousMeasurementQuote(source:string, quote:string, statements:string[], shared:boolean) {
  if (!quote) return false;
  const text = source.toLowerCase(), key = quote.toLowerCase();
  if (!shared && text.indexOf(key)===text.lastIndexOf(key)) return false;
  const matches = text.split(boundary).filter(sentence=>sentence.includes(key));
  return matches.some(s=>statements.some(c=>measurementConflict(c,[s])));
}
