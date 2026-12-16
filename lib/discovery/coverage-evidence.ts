// A finite-sample statement under a bound on the density ratio is not
// a guarantee for arbitrary shifts. Only apply this check when one source
// sentence ties the restriction to a coverage result for this setting.
const ratio = /\bdensity[- ]ratios?\b|密度(?:之?比|比值)/iu;
const regime = /\bcovariate[- ]shift\b|\bweighted conformal\b|协变量偏移|加权共形/iu;
const coverage = /\bcoverage\b|覆盖/iu;
const finite = /\bfinite[- ]samples?\b|有限样本/iu;
const bounded = /\bbounded density[- ]ratios?\b|\bdensity[- ]ratios? (?:are |is |to be |must be |remain |being )?(?:uniformly )?bounded\b|\bupper bound on (?:the )?density[- ]ratios?\b|密度比(?:值)?(?:为|须|应|保持|满足|一致|需|必须|具有|的)?(?:有界|有上界|上界有限)|有界的?密度比/iu;
const contrary = /\b(?:unbounded|unrestricted|arbitrary|lower[- ]bounded|bounded (?:away from|(?:from )?below)|no (?:finite |upper |uniform )*bound|without|need not|not (?:necessarily )?(?:be |require |assume |rely on )?(?:uniformly )?bounded|(?:remov\w*|drop\w*|relax\w*|dispens\w*) (?:the |an? )?(?:condition|requirement|assumption|bound))\b|\b(?:of any size|in all cases)\b|(?:无界|没(?:有)?上界|不设上限|无(?:需|须|上界)|不(?:用|需|受限|必|要求|依赖|再|存在)|任意|可无限|取消|去除|去掉|放宽|非有界|正下界)/iu;
const invalid = /\b(?:false|incorrect|invalid|misleading|counterexample|retracted|withdrawn|flawed|conjectur\w*|hypothesi\w*|prior (?:work|studies)|previously|earlier work|cannot|not|might|possibly|would|could)\b|错误|撤回|反例|失效|猜想|未能|已有研究/iu;
const result = /\b(?:guarantee[sd]?|restores?|yields?|achieves?|provides?|ensures?|attains?|establish\w*|obtain\w*|prov(?:e|es|ed)|holds?)\b|保证|恢复|证明|成立|达到|确保|实现|给出/iu;
const mentions = /^(?:.{0,40}\b(?:stud(?:y|ies)|investigat\w*|examin\w*|consider\w*|analy[sz]\w*|discuss\w*)\b|.{0,28}(?:考察|研究|探讨|讨论|分析))/iu;
const asserts = /\b(?:guarantees? (?:valid |the |a )?(?:finite[- ]sample )?(?:marginal |conditional )?coverage|guaranteed|proved|lower bounds? on (?:the )?coverage|coverage follows|restores?|yields?|achieves?|provides?|ensures?|attains?|establish\w*|obtain\w*|prov(?:e|es|ed)|holds?)\b|恢复|证明|成立|达到|确保|实现|给出|保障|覆盖率?下界|保证(?:了|有限样本|覆盖)/iu;
const sentences = (text:string) => text.normalize("NFKC").split(/[;；。!?！？]|\.(?=\s|$)/u);
type Citation = {row:string;quote:string};

function restricted(row:string) {
  return regime.test(row) && coverage.test(row) && finite.test(row) && bounded.test(row) && result.test(row);
}
function grant(row:string) {
  return restricted(row) && !invalid.test(row) && !contrary.test(row);
}
function citesResult(refs:Citation[]) {
  return refs.some(({row,quote})=>sentences(row).some(s=>grant(s) &&
    sentences(quote).some(q=>q.trim() && s.toLowerCase().includes(q.trim().toLowerCase()) && grant(q))));
}

const groups = /\bgroup[- ](?:wise|level|specific|conditional) coverage\b|\bcoverage (?:across|within) groups\b|分组覆盖|群体覆盖|各组覆盖/iu;
const lower = /\blower bounds?\b|下界/iu;
const gap = /\bcoverage (?:gap|disparity|difference)\b|覆盖率?(?:差距|差异|差值)/iu;
const different = /\b(?:marginal|unconditional|individuals?|every (?:person|sample)|all covariates?)\b|边际|无条件|个体|每(?:个|一)样本|所有样本/iu;
const specific = /\b(?:bounds?|guarantee\w*|coverage is|coverage for|equality|equal|achiev\w*|exact|always|perfect)\b|上界|下界|保证|实现|达到|相等|精确|完全|确保/iu;
const stronger = /\b(?:exact|perfect|always|equality|upper bounds?|target coverage)\b|精确|完全|相等|达到.{0,5}目标|上界/iu;

function groupConflict(statement:string,refs:Citation[]) {
  for(const s of sentences(statement)) {
    if(!coverage.test(s) || !specific.test(s)) continue;
    if(gap.test(s) && !different.test(s) && !stronger.test(s) &&
       refs.some(r=>gap.test(r.quote))) continue;
    if(different.test(s) || stronger.test(s) || !groups.test(s)) {
      // A separate result must explicitly name this different target.
      // The group bound and a bound on a gap cannot supply it.
      if(!refs.some(r=>sentences(r.quote).some(q=>coverage.test(q) && !groups.test(q) && !gap.test(q) &&
         !invalid.test(q) && q.trim().length>16 && q.toLowerCase()===s.trim().toLowerCase()))) return true;
    } else if (!lower.test(s) || !refs.some(r=>sentences(r.quote).some(q=>
        groups.test(q) && lower.test(q) && finite.test(q) && !invalid.test(q)))) return true;
  }
  return false;
}

export function coverageGuard(sources:string[]) {
  const relevant=sources.filter(s=>ratio.test(s)&&coverage.test(s)&&sentences(s).some(restricted));
  const groupBound=sources.some(s=>groups.test(s) && sentences(s).some(q=>groups.test(q)&&lower.test(q)&&finite.test(q)));
  if(!relevant.length && !groupBound) return;
  const withdrawn=relevant.some(s=>/\b(?:this|the|our) (?:claim|theorem|guarantee|result) (?:is|was) (?:false|incorrect|invalid|withdrawn)\b/iu.test(s));
  return (statement:string,refs:Citation[],mode:"field"|"excerpt"|"request"="field")=>{
    if(!ratio.test(statement) && !coverage.test(statement)) return false;
    if(groupBound && mode!=="request" && groupConflict(statement,refs)) return true;
    if(!relevant.length) return false;
    let needsResult=false;
    for (const s of sentences(statement)) {
      // Check every sentence. A correct translation, an unrelated bound
      // or an earlier correct statement must not cancel a stronger claim.
      if (ratio.test(s) && (contrary.test(s) || /\b(?:no|not|never)\b/iu.test(s))) return true;
      if (mode==="excerpt") continue;
      const claim=coverage.test(s) && (mode==="request"
        ? finite.test(s) && result.test(s)
        : asserts.test(s) || !mentions.test(s) && /\bcoverage guarantees?\b|覆盖率?保证/iu.test(s));
      if (claim && mode==="field" && !bounded.test(s)) return true;
      if (claim || bounded.test(s)) needsResult=true;
    }
    return needsResult && (withdrawn || !citesResult(refs));
  };
}

// The question can name a stricter target than the surrounding space.
// A control of false discoveries, or a coverage rate in a simulation,
// does not establish a finite-sample guarantee for prediction sets.
const weighted = /(?<!non[- ])\bweighted conformal\b|(?<![未不非])加权共形/iu;
const shift = /\bcovariate[- ]shift\b|协变量偏移/iu;
const assured = /\bguarantee[sd]?\b|保证|保障/iu;
const against = /\b(?:impossible|impossibility|counterexample|unattainable|cannot (?:be |hold|guarantee)|does not (?:hold|provide|guarantee))\b|不可能|反例|无法保证|不能保证|不成立/iu;
const notFinding = /\b(?:prior|previous\w*|earlier|existing|reported by|et al|according to|other (?:work|authors)|conjectur\w*|hypothesi\w*|empiric\w*|simulati\w*|experiments?|might|may|could|would|whether|seek|hope|aim\w*|plan to|in order to|to (?:restore|achieve|prove|establish)|false|incorrect|wrong|invalid|misleading|without)\b|[?？“”"]|仿真|模拟|实验|已有研究|猜想|可能会|尝试|希望|旨在|前人/iu;
const conclusion = /\b(?:we (?:also )?(?:derive|establish|prove|show|obtain|give|demonstrate)|(?:prediction|procedure|method) (?:provides|restores|achieves|ensures|yields|guarantees)|theorem \d+)\b|(?:我们|本文|本研究)(?:还)?(?:证明|给出|推导|得出|建立)|定理\s*\d+/iu;
const outcome = /\bfinite[- ]sample (?:(?:marginal|conditional|group[- ](?:wise|conditional)) )?coverage guarantees?\b|\bfinite[- ]sample lower bounds? on (?:the )?(?:(?:marginal|conditional|group[- ]wise) )?coverage\b|\bguarantees? (?:a )?finite[- ]sample (?:marginal |conditional )?coverage\b|有限样本(?:下的?)?(?:边际|条件|分组)?覆盖率?(?:保证|保障|下界)|保证.{0,12}有限样本(?:边际|条件)?覆盖/iu;
const retract = /\b(?:this|the|our) (?:claim|theorem|guarantee|result) (?:is|was|has been) (?:later )?(?:false|incorrect|invalid|withdrawn|retracted)\b|(?:定理|结论)(?:有误|已撤回)/iu;
// The same citation can contain two sentences about different methods.
// Check the actual sentence, and require distinct adjacent citations for
// multi-step arguments. Keep attribution, negation and comparisons in view.
const another = /\b(?:a (?:different|separate|competing|baseline|second)|another (?:method|procedure|model|approach)|the baseline|instead of|rather than|in contrast (?:with|to)|(?:compar\w*|contrasted) (?:it |them )?(?:with|to)|but (?:prove|show|establish|derive)|absence of (?:a )?covariate|(?:no|before|outside (?:the )?|without (?:any )?) ?covariate[- ]shift|(?:un|non[- ]?)weighted conformal|not impossible)\b|(?:无|不存在|没有|发生前的)协变量偏移|[非未不]加权共形|不同的?方法|另一(?:种|个)?(?:方法|模型)|基准方法|对照组|而非|但只/iu;
const single = (quote:string) => sentences(quote).filter(q=>q.trim()).length===1;
const nearby = (abstract:string,setup:string,result:string) => {
  const at=abstract.indexOf(setup), start=abstract.indexOf(result);
  return at>=0 && at===abstract.lastIndexOf(setup) && start>=at+setup.length &&
    start===abstract.lastIndexOf(result) && !abstract.slice(at+setup.length,start).trim();
};

// A group-wise lower bound may follow the definition of a named
// procedure. Require the actual acronym, not just a shared topic. Read in
// source order and refuse gaps, a change of subject or a different bound.
function namedBound(abstract:string,refs:(Citation & {body?:boolean})[],finding:Citation) {
  if(!/^We (?:derive|establish|prove) finite[- ]sample lower bounds? on group[- ]wise coverage\b/u.test(finding.quote) ||
     /\b(?:different|another|other|baseline|alternative|instead|compare\w*|compet\w*|not)\b/iu.test(finding.row)) return false;
  const span=refs.filter(r=>!r.body && r.row.trim()===r.quote.trim())
    .sort((a,b)=>abstract.indexOf(a.quote)-abstract.indexOf(b.quote));
  const last=span.indexOf(finding);
  if(last<2) return false;
  let method=last-1;
  if(/^The (?:method|procedure) (?:estimates?|uses?|computes?)\b/u.test(span[method].quote)) method--;
  if(method<1) return false;
  const block=span.slice(method-1,last+1);
  for (const [i,c] of block.entries()) {
    if (!single(c.quote) || another.test(c.row) || invalid.test(c.row) || notFinding.test(c.row) || against.test(c.row) ||
        /\b(?:different|another|baseline|alternative|instead|compare\w*|competing|however|but)\b/iu.test(c.row) ||
        (i>0 && !nearby(abstract,block[i-1].quote,c.quote))) return false;
  }
  const [intro,step]=block.map(c=>c.quote);
  const name=/^We (?:introduce|present|propose|develop) [^()]{2,100} \(([$]?[A-Z][A-Z0-9^_-]{1,20}[$]?)\)/u.exec(intro)?.[1];
  return !!name && shift.test(intro) && /\bgroup[- ](?:conditional )?coverage\b/iu.test(intro) &&
    step.startsWith(name+" ") && /^(?:uses|combines|applies|employs) (?:importance[- ])?weighted conformal (?:prediction|calibration)\b/u.test(step.slice(name.length+1));
}

export function coverageTarget(question:string) {
  if (!weighted.test(question) || !shift.test(question) || !finite.test(question) ||
      !coverage.test(question) || !assured.test(question)) return;
  const asksEither=/\b(?:does|can|whether|is there|are there)\b|是否|能否|有无|成立吗/iu.test(question);
  const negative=against.test(question);
  const requested=[/\bconditional coverage\b|条件覆盖/iu,/\bmarginal coverage\b|边际覆盖/iu].filter(r=>r.test(question));
  return (abstract:string,refs:(Citation & {body?:boolean})[])=>{
    if(retract.test(abstract)) return false;
    return refs.some(ref=>{
      const {quote,row,body}=ref;
      if(!single(quote) || another.test(row) || !outcome.test(quote) || !conclusion.test(quote) || notFinding.test(row) ||
          requested.some(r=>!r.test(quote))) return false;
      const opposite=against.test(row);
      if (opposite ? !against.test(quote) || !asksEither && !negative : negative || invalid.test(row)) return false;
      if (weighted.test(quote) && shift.test(quote)) return true;
      if(!body && namedBound(abstract,refs,ref)) return true;
      // Only an explicit reference to the method can connect two
      // consecutive, separately quoted sentences of the same abstract.
      if (body || !/\b(?:this|our) (?:method|procedure|approach)\b|该方法|这一方法/iu.test(quote)) return false;
      return refs.some(setup=>!setup.body && weighted.test(setup.quote) && shift.test(setup.quote) &&
        single(setup.quote) && !another.test(setup.row) && !notFinding.test(setup.row) && !against.test(setup.row) && !invalid.test(setup.row) &&
        /\bwe (?:study|develop|propose|introduce)\b|我们|本文/iu.test(setup.quote) &&
        nearby(abstract,setup.row.trim(),row.trim()));
    });
  };
}
// Give the writer and verifier the same scope limits. This is only
// drafting guidance. The independent evidence checks above still apply.
export function coverageFactRules(texts:string[],audit=false) {
  if (!texts.some(t=>weighted.test(t) || shift.test(t) && /\bconformal\b|共形/iu.test(t))) return [];
  const limits="For conformal prediction, distinguish a finite-sample coverage result from simulated rates and false discovery control. In both languages keep the method, setting, density-ratio assumptions, target and bound direction in each claim. A group-wise lower bound cannot establish exact, individual or marginal coverage. Do not supply missing assumptions or outcomes.";
  return audit
    ? [limits,"For coverage scope checks cite the result sentence itself. If support spans adjacent sentences in the abstract, quote each required step separately in additionalEvidence (up to four), including the named method and the shift. Never borrow another method's result. Mark missing evidence insufficient."]
    : [limits];
}
