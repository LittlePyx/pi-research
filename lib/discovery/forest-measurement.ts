// A forest correlation, a BAO detection and a distance measurement are
// different claims. Require quotations from the measurement itself.
const forest=/\b(?:lyman|ly)[‐‑– -]?(?:alpha|a|α)(?: \((?:lya|lyα)\))?[ -]forest\b|莱曼[- ]?(?:阿尔法|α)森林/iu;
const acoustic=/\b(?:baryon acoustic oscillations?|BAO)\b|重子声学振荡/iu;
const distance=/\bdistances?\b|\bD_?\{?[AMHV]\}?\s*\(\s*z|距离/iu;
const expansion=/\b(?:expansion(?: rate| history)?|Hubble (?:parameter|rate))\b|\bH\s*\(\s*z|膨胀率|哈勃参数/iu;
const prospective=/\b(?:forecast\w*|projected|predict\w*|future|potential|prospects?|expected|aim\w* to|plan\w* to|propose to|may|might|could|would|can|should|if)\b|预报|预计|预测|预期|未来|有望|拟测/iu;
const measurement=/\b(?:measur\w*|observations?|observed|constrain\w*|estimate\w*|determined|inferred)\b|实测|测量|观测|测得|约束|估计/iu;
const synthetic=/\b(?:simulat\w*|synthetic|mocks?)\b|模拟|仿真|合成数据/iu;
const attributed=/\b(?:previous\w*|prior|earlier|others?|another|quoted|quote(?! (?:both )?(?:the |our )?(?:statistical|systematic|theoretical) (?:and |errors?|uncertaint\w*))|adopt\w*|reproduc\w*|literature|companion|et al|borrow\w*|published (?:measurements?|results?)|no|not|never|cannot|failed|fail|incorrect|retract\w*|invalid\w*|unreliable|didn't)\b|之前|已有|他人|前人|以往|此前|文献中|引用|未能|未测|无法|没有|并未|并非|不成立/iu;
const different=/\b(?:galax(?:ies|y)|supernovae?|C[- ]?IV|velocity acoustic|21[- ]?cm|different (?:tracer|sample|survey|data)|(?:primary )?CMB|fiducial model|cosmic microwave background|new (?:tracer|sample|survey)|switch\w* to|instead)\b|星系样本|超新星|另一(?:样本|数据|巡天)|换用/iu;
const assertResult=/\b(?:we|this (?:paper|study|work)|our (?:analysis|measurements?|results?)) (?:also |directly |have )?(?:measur(?:es?|ed)|determin(?:es?|ed)|constrain(?:s|ed)?|obtain(?:s|ed)?|infer(?:s|red)?|report(?:s|ed)?|present(?:s|ed)?|finds?|found|yields?|provides?)\b|(?:我们|本文|本研究|本工作).{0,85}(?:测得|测量|得到|给出|获得|确定|约束)了?/iu;
const clean=(s:string)=>s.replaceAll("$","").replace(/\\alpha\b/gu,"α").replace(/\s+/gu," ");

export function requestsForestMeasurement(request:string) {
  const s=clean(request);
  return forest.test(s)&&acoustic.test(s)&&measurement.test(s)&&(distance.test(s)||expansion.test(s))&&
    !prospective.test(s)&&!synthetic.test(s);
}

type Passage={quote:string;row:string;unit:{id:string;text:string;sourceUrl?:string}};

function observable(request:string,quote:string) {
  const d=distance.test(request)&&distance.test(quote);
  const h=expansion.test(request)&&expansion.test(quote);
  if (!d&&!h) return false;
  if (/\btransverse\b|横向/iu.test(request)&&!/\btransverse\b|\bD_?\{?M\b|横向/iu.test(quote)) return false;
  const verb=assertResult.exec(quote);
  if (!verb||/\b(?:to (?:measure|determine|constrain)|(?:is|are) defined)\b|用于测量/iu.test(quote)) return false;
  const target=quote.slice(verb.index+verb[0].length).trim();
  // Check the observable on the left of each numerical result. A value
  // for a different quantity cannot turn a definition into a measurement.
  if (/\b(?:D_?\{?[AMHV]\}?|H)\s*\(z/u.test(quote)) {
    const value=/\b(D_?\{?[AMHV]\}?|H)\s*\(z[^)=]{0,38}\)(?:\s*\/\s*r_?\{?d\}?)?\s*=\s*\(?\s*\d/gu;
    return [...target.matchAll(value)].some(m=>m[1]==="H"?h:d);
  }
  // A reported constraint need not contain a number. It must still be
  // about the requested quantity itself, not its covariance or precision.
  const object=target.replace(/^(?:(?:the|a|an|our|new|first|precise|direct|tight|improved|\d+(?:\.\d+)?\\?%) )+/iu,"")
    .replace(/^(?:measurements?|constraints?|estimates?|values?) (?:of|on|for) (?:the )?/iu,"");
  const named=d&&/^(?:(?:transverse|radial|comoving|angular[- ]diameter|hubble|isotropic|BAO|cosmological) ){0,3}distances?\b|^(?:横向|径向|共动|角直径){0,2}距离/iu.test(object)||
    h&&/^(?:(?:cosmic |cosmological )?expansion(?: rate)?|hubble (?:parameter|rate))\b|^(?:宇宙)?(?:膨胀率|哈勃参数)/iu.test(object);
  return named&&(measurement.test(quote)||/\b(?:a value|a precision|at redshift)\b|得到|获得/iu.test(quote));
}

function sameStudy(sample:Passage,result:Passage,abstract:string) {
  if (sample===result) return true;
  const text=sample.unit.id===result.unit.id?sample.unit.text:
    !sample.unit.sourceUrl&&!result.unit.sourceUrl?abstract:"";
  const i=text.indexOf(sample.quote),j=text.indexOf(result.quote);
  if (i<0||j<i+sample.quote.length||i!==text.lastIndexOf(sample.quote)||j!==text.lastIndexOf(result.quote)) return false;
  const between=clean(text.slice(i+sample.quote.length,j));
  // Tests on synthetic data may validate the method before unblinding.
  // They must never supply a measurement or introduce a simulated sample.
  return between.split(/(?<=[.!?。])\s+(?=[A-Z])/u).every(line=>{
    if (different.test(line)||attributed.test(line)||/\b(?:forecast\w*|predict\w*|projected|future)\b|预测|预报/iu.test(line)) return false;
    return !synthetic.test(line)||/\b(?:validat\w*|tested|tests?|unblinding)\b|验证/iu.test(line)&&
      !/\b(?:yield\w*|giv\w*|obtain\w*|provide\w*|derive\w*|measure(?:d|s)?|following)\b|测得|给出/iu.test(line);
  });
}

export function supportsForestMeasurement(request:string,parts:Passage[],abstract:string) {
  const cites=parts.filter(t=>{
    const row=clean(t.row);
    if (/\b(?:distances?|expansion(?: rate)?) (?:covariance|bias|errors?|uncertaint\w*|residuals?|to the best[- ]fit\w*)\b|(?:距离|膨胀率)(?:误差|偏差|协方差)/iu.test(row)) return false;
    return !synthetic.test(row)&&!different.test(row)&&!attributed.test(row)&&!prospective.test(row);
  });
  return cites.some(sample=>{
    const s=clean(sample.quote);
    if (!forest.test(s)||!acoustic.test(s)||!/\b(?:data(?:set)?s?|survey|spectra|observations?|measurements?|measur(?:e|ed)|observed)\b|数据|光谱|实测|观测/iu.test(s)) return false;
    return cites.some(result=>observable(clean(request),clean(result.quote))&&sameStudy(sample,result,abstract));
  });
}
