import test from "node:test";
import assert from "node:assert/strict";
import { requestedReviewFinding } from "../lib/discovery/query-evidence.ts";
import { preferRequestedFinding } from "../lib/discovery/review-preference.ts";

const query = "distributed consensus convergence delayed switching networks";
const scope = "Find a convergence guarantee for distributed consensus on delayed switching networks.";
const title = "Distributed consensus over delayed switching networks";
const intro = "We study a family of discrete communication systems and compare several assumptions about connectivity.";
const subject = "a convergence guarantee for distributed consensus on delayed switching networks";
const claim = "We establish "+subject+" under uniform connectivity.";
const aliases = [{subject:["分布式一致性","distributed consensus"],focus:["切换网络","switching networks"]}];
const match = (line, goal=scope, options={},topics=undefined) => requestedReviewFinding(goal,[query],topics)?.({
  title, abstractText:intro+" "+line, ...options,
});
const plan = {queries:{days:[query],months:[query],years:[query]}};
const make = (id, candidate, extra={}) => ({
  canonicalId:id,horizon:"days",directionKey:"distributed",score:10,isCurrentDiscovery:true,
  isRouteOrigin:false,qualityQueueLane:"",evidenceReady:true,primary:{relevanceScore:81,qualityScore:76},
  candidate:{priorityVenue:false,title,abstractText:intro+" "+claim,...candidate},...extra,
});
const adjacent = make("adjacent",{title:"Consensus in fixed graphs",abstractText:intro+" We study agreement under fixed delays."});
const result = make("result",{});

test("a single guarantee or sufficient condition must be the authors' own result",()=>{
  assert.equal(match(claim),"requested");
  const chinese = "请找有通信延迟的切换网络上分布式一致性的收敛保证。";
  assert.equal(match(claim,chinese,{},aliases),"requested");
  assert.notEqual(match(claim,chinese),"requested");
  assert.notEqual(match(claim,chinese,{},[...aliases,...aliases]),"requested");
  assert.notEqual(match(claim,"请找另一类切换网络的收敛保证。",{},aliases),"requested");
  assert.notEqual(match(claim,"请找分布式一致性在时不变网络中的保证。",{},aliases),"requested");
  const ask = "Find a sufficient condition for convergence of distributed consensus on delayed switching networks.";
  assert.equal(match("We derive a sufficient condition for convergence of distributed consensus on delayed switching networks.",ask),"requested");
  assert.equal(match("We derive a sufficient condition for convergence of distributed consensus on delayed switching networks.",
    "请给出延迟切换网络上分布式一致性收敛的充分条件。",{},aliases),"requested");
  assert.equal(match("Our method yields "+subject+" (Theorem 2).",scope,{abstractText:"Two main results are established concerning distributed systems. Our method yields "+subject+" (Theorem 2)."}),"requested");
  assert.notEqual(match("Jones obtains "+subject+" (Theorem 2)."),"requested");
  assert.notEqual(match(claim,scope,{title:"Consensus algorithms"}),"requested");
  assert.notEqual(match(claim,scope,{abstractText:intro+" "+claim+" An unfinished statement..."}),"requested");
  assert.notEqual(match(claim,scope,{abstractText:"No abstract available."}),"requested");
});

test("a contrary statement, unrelated result, attribution or experiment is not a guarantee",()=>{
  for(const line of [
    "We show numerical evidence for "+subject+".",
    "We derive an empirical convergence guarantee for distributed consensus on delayed switching networks.",
    "We establish "+subject+" in a simulator.",
    "We obtain "+subject+" for instantaneous updates instead of delayed ones.",
    "We do not prove "+subject+".",
    "We establish "+subject+" only for instantaneous updates.",
    "We establish "+subject+" in future work.",
    "We show that Smith proves "+subject+".",
    "We show "+subject+" based on training examples.",
    "We prove that "+subject+" is impossible.",
    "We establish "+subject+" according to Lee [12].",
    "We prove "+subject+" cannot hold in general.",
    "We establish "+subject+" as a conjecture.",
    "We derive "+subject+" from a prior paper.",
    "We establish a convergence guarantee for centralized algorithms on fixed graphs.",
    "We prove a guarantee for distributed consensus on fixed networks. Delayed switching convergence is open.",
    "We establish a guarantee for convergence of distributed consensus on non-switching networks.",
    "We derive "+subject+" without considering the effect of delays.",
    "We prove "+subject+". This claim was subsequently withdrawn.",
    "We recall the classical result that proves "+subject+" (Theorem 3).",
  ]) assert.notEqual(match(line),"requested",line);
});

test("do not infer a research requirement from a mismatched, optional or ambiguous query",()=>{
  for(const goal of [
    "We do not require "+subject+".",
    "Find a guarantee for monotone graph coloring.",
    "Find "+subject+" above 99%.",
    scope+" Also require packet loss.",
    "Find "+subject+" with stochastic delays and adversarial nodes.",
    "Find "+subject+" or an empirical comparison.",
    "Is there "+subject+"?",
    "Exclude guarantees about delayed consensus.",
    "不需要收敛保证，只看实测。","请说明是否存在收敛保证。","请查反例，需要多个模型同时满足保证。",
  ]) assert.notEqual(match(claim,goal),"requested",goal);
  for (const queries of [[],["consensus guarantee"],[query,query],["distributed consensus OR convergence delayed switching networks"]])
    assert.equal(requestedReviewFinding(scope,queries),undefined);
});

test("replace one unreserved position at most within an equally strong direction",()=>{
  const run=(first=adjacent,other=result,pinned=[],search=plan)=>{
    const list=[first], pool=[first,other];
    const selected=preferRequestedFinding(list,pool,new Set(pinned),scope,search);
    assert.deepEqual(list,[first]);
    assert.deepEqual(pool,[first,other]);
    return selected.map(x=>x.canonicalId);
  };
  assert.deepEqual(run(),["result"]);
  for(const change of [
    {qualityQueueLane:"gap"},{isRouteOrigin:true},{isCurrentDiscovery:false},{horizon:"years"},
    {directionKey:"unrelated"},{primary:undefined},{evidenceReady:false},
    {primary:{relevanceScore:80,qualityScore:96}},{primary:{relevanceScore:99,qualityScore:75}},
    {candidate:{...result.candidate,verificationPending:true}},
  ]) assert.deepEqual(run(adjacent,{...result,...change}),["adjacent"]);
  for(const change of [{qualityQueueLane:"learning"},{isRouteOrigin:true},{primary:undefined},
    {candidate:{...adjacent.candidate,priorityVenue:true}},{candidate:{...adjacent.candidate,verificationPending:true}}])
    assert.deepEqual(run({...adjacent,...change}),["adjacent"]);
  for(const id of ["result","adjacent"])assert.deepEqual(run(adjacent,result,[id]),["adjacent"]);
  assert.deepEqual(run(adjacent,result,[],{queries:{days:[query,"another search"]}}),["adjacent"]);
  assert.deepEqual(run(adjacent,result,[],{queries:{days:[]},problemQueries:{days:query}}),["result"]);
  assert.deepEqual(run({...adjacent,candidate:{...adjacent.candidate,abstractText:intro+" A theorem on delayed consensus is given."}}),["adjacent"]);
  assert.deepEqual(preferRequestedFinding([adjacent,result],[adjacent,result,make("another",{})],new Set(),scope,plan),[adjacent,result]);
  const second = {...adjacent,canonicalId:"second"}, last = {...result,canonicalId:"last",score:9};
  assert.deepEqual(preferRequestedFinding([adjacent,second],[adjacent,second,result,last],new Set(),scope,plan),[adjacent,result]);
});

test("a quantified observation can take the place of simulations but not other observed data",()=>{
  const goal="Direct measurement of the stellar velocity dispersion width in a dense molecular cloud.";
  const q="dense molecular cloud stellar velocity dispersion width measurement";
  const title="Dense molecular cloud stellar velocity dispersion measurement";
  const context="Our instrument performs a measurement of stellar velocity dispersion (SVD) inside a molecular cloud. The experiment checks the range of the instrument and covers the entire spectrum. ";
  const observed=make("data",{title,abstractText:context+"We measure the SVD width = 4.25 ± 0.35 units."});
  const exercise=make("method",{title,abstractText:context+"We forecast the SVD width in simulations."});
  const evaluate = (paper, other=exercise, ask=goal)=>preferRequestedFinding([other],[other,paper],
    new Set(),ask,{queries:{days:[q]}})[0].canonicalId;
  assert.equal(evaluate(observed),"data");
  for (const line of [
    "We measure the SVD width = 4.25 units.",
    "We measure the SVD width = 4.25 ± 0.35 for simulations.",
    "We measure the SVD flux = 4.25 ± 0.35 at this width.",
    "We measure a different SVD width = 4.25 ± 0.35.",
    "We measure the SVD width = 4.25 ± 0.35, as reported by others.",
  ]) assert.equal(evaluate(make("invalid",{title,abstractText:context+line})),"method",line);
  assert.equal(evaluate(observed,make("prior",{title,abstractText:context+"We apply simulations to real data."})),"prior");
  assert.equal(evaluate(observed,exercise,"How can this dispersion be measured?"),"method");
  assert.equal(evaluate(observed,exercise,"Direct measurement of the galaxy rotation curve in a nearby cluster."),"method");

  const repeated = {...exercise,directionKey:"branch:archive:q"};
  const alternate = {...observed,directionKey:"branch:journal:x"};
  const peer = {...repeated,canonicalId:"other"};
  const choose = (pair,challenger=alternate,spare=true)=>preferRequestedFinding(pair,[...pair,challenger],
    new Set(),goal,{queries:{days:[q]}},spare).map(row=>row.canonicalId);
  assert.deepEqual(choose([repeated,peer]),["method","data"]);
  assert.deepEqual(choose([repeated,peer],alternate,false),["method","other"]);
  assert.deepEqual(choose([repeated]),["method"]);
  assert.deepEqual(choose([repeated,{...peer,directionKey:"branch:other"}]),["method","other"]);
  assert.deepEqual(choose([repeated,{...peer,isRouteOrigin:true}]),["method","other"]);
  assert.deepEqual(choose([repeated,peer],{...alternate,directionKey:"topic:distinct"}),["method","other"]);
  const explicit = {...alternate,candidate:{...alternate.candidate,provenance:[{queryText:"Different question"}]}};
  assert.deepEqual(choose([repeated,peer],explicit),["method","other"]);
  const partial = {...repeated,candidate:{...repeated.candidate,abstractText:context+"We use simulations."}};
  assert.deepEqual(choose([partial,{...partial,canonicalId:"other"}]),["method","other"]);
});

test("an explicit observational result can replace a sensitivity shortfall, not a second measurement",()=>{
  const q="river gauge seasonal water oscillations";
  const goal="Find observational evidence for seasonal water oscillations in river gauge data.";
  const title="Seasonal water oscillations in river gauge data";
  const background=" We evaluate several sites in this region and account for variation between instruments.";
  const item=(id,text,extra={})=>make(id,{title,abstractText:text+background},extra);
  const finding="We report evidence for seasonal water oscillations in river gauge data.";
  const data=item("observed",finding);
  const limited=item("limited","This river gauge analysis does not reach the sensitivity needed to detect seasonal water oscillations.");
  const nullResult=item("limit","We found no significant evidence for seasonal water oscillations in river gauge data.");
  const choose=(first,second,scope=goal)=>preferRequestedFinding([first],[first,second],new Set(),scope,
    {queries:{days:[q]}})[0].canonicalId;
  assert.equal(choose(limited,data),"observed");
  const linked="We report evidence for oscillations in the river gauge observations. These oscillations follow the seasonal water distribution.";
  assert.equal(choose(limited,item("linked",linked)),"linked");
  assert.equal(choose(limited,item("weak",finding,{primary:{qualityScore:75,relevanceScore:95}})),"limited");
  assert.equal(choose(limited,item("other",finding,{directionKey:"other"})),"limited");
  assert.equal(choose(limited,item("queued",finding,{qualityQueueLane:"verification"})),"limited");
  assert.equal(choose(nullResult,data),"limit");
  assert.equal(choose(nullResult,data,goal+" Limits without evidence are adjacent."),"observed");
  assert.equal(choose(nullResult,data,goal+" Limits are not adjacent."),"limit");
  assert.equal(choose(nullResult,data,goal+" Models beyond temperature limits are adjacent."),"limit");
  assert.equal(choose(item("other","We measure water oscillations with several river gauge networks."),data),"other");
  for (const text of [
    finding.replace("evidence","weak evidence"),finding.replace("river","simulated river"),
    finding+" These findings could not be replicated.",finding+" This was a sampling artifact.",
    linked.replace("follow","fail to follow"),linked.replace("These oscillations","These estimates"),
    "Earlier studies report evidence for seasonal water oscillations in river gauge data.",
  ]) assert.equal(choose(limited,item("invalid",text)),"limited",text);
  for (const scope of [
    goal.replace("in river","in southern river"),goal.replace("in river","in 2025 river"),
    goal.replace("in river","in UK river"),goal+" Survey coverage is also required.",
    goal.replace("evidence","evidence for the absence of an anomaly or evidence"),
  ]) assert.equal(choose(limited,data,scope),"limited",scope);
});

test("a general guarantee cannot outrank the specified one solely on catalogue features",()=>{
  const q="distributed consensus convergence delayed switching directed networks";
  const goal="Find a convergence guarantee for distributed consensus on delayed switching directed networks.";
  const assess=requestedReviewFinding(goal,[q]);
  const paper=extra=>({title:"Consensus in fixed networks",abstractText:intro+" A stability guarantee is discussed for small delays. "+extra});
  assert.equal(assess(paper("")),"indirect");
  for (const extra of ["We prove bounds on the error.","This is Theorem 4.","A proof is included.","The MFG method is applied."])
    assert.equal(assess(paper(extra)),undefined,extra);
  const article={title:"Distributed consensus in delayed switching directed networks",
    abstractText:intro+" We establish a convergence guarantee for distributed consensus on delayed switching directed networks."};
  assert.equal(assess(article),"requested");
  for (const extra of [" The delay must exceed 12 steps."," Require a rate bound."," The case with losses is also required."])
    assert.notEqual(requestedReviewFinding(goal+extra,[q])?.(article),"requested");
});

test("a shorthand in an empirical result is not itself a guarantee",()=>{
  const q="distributed consensus convergence delayed switching directed networks";
  const goal="Find a convergence guarantee for distributed consensus on delayed switching directed networks.";
  const search={queries:{days:[q]}};
  const study=make("study",{title:"Consensus in fixed networks",
    abstractText:intro+" Our DI statistic performed well in simulations across several control experiments."});
  const proof=make("proof",{title:"Distributed consensus in delayed switching directed networks",
    abstractText:intro+" We establish a convergence guarantee for distributed consensus on delayed switching directed networks."});
  const choose=a=>preferRequestedFinding([a],[a,proof],new Set(),goal,search)[0].canonicalId;
  assert.equal(choose(study),"proof");
  const ambiguous=make("ambiguous",{...study.candidate,abstractText:intro+" The MFG method has a stability guarantee under these assumptions."});
  assert.equal(choose(ambiguous),"ambiguous");
});

test("only a clear detour may trade places with a later reported result in the same review batch",()=>{
  const same={directionKey:"topic:distributed+consensus"};
  const prior={...adjacent,...same}, next={...result,...same};
  const other={...adjacent,directionKey:"topic:other",canonicalId:"other"};
  const run=(rows,ids=[],search=plan,extra=[])=>{
    const before=rows.slice();
    const out=preferRequestedFinding(rows,[...rows,...extra],new Set(ids),scope,search);
    assert.deepEqual(rows,before);
    assert.deepEqual(out.map(x=>x.canonicalId).sort(),rows.map(x=>x.canonicalId).sort());
    return out;
  };
  assert.deepEqual(run([prior,other,next]),[next,other,prior]);
  assert.deepEqual(run([next,prior]),[next,prior]);
  for(const id of [prior.canonicalId,next.canonicalId])assert.deepEqual(run([prior,next],[id]),[prior,next]);
  for(const change of [{horizon:"years"},{isCurrentDiscovery:false},{directionKey:"topic:other"},
    {isRouteOrigin:true},{qualityQueueLane:"learning"},{evidenceReady:false},{primary:undefined},
    {primary:{relevanceScore:80,qualityScore:95}},{primary:{relevanceScore:95,qualityScore:75}},
    {candidate:{...next.candidate,verificationPending:true}}]){
    const candidate={...next,...change};
    assert.deepEqual(run([prior,candidate]),[prior,candidate]);
  }
  for(const change of [{isRouteOrigin:true},{qualityQueueLane:"gap"},{evidenceReady:false},{primary:undefined},
    {candidate:{...prior.candidate,priorityVenue:true}},{candidate:{...prior.candidate,verificationPending:true}},
    {candidate:{...prior.candidate,abstractText:intro+" A theorem on delayed consensus is given."}}]){
    const candidate={...prior,...change};
    assert.deepEqual(run([candidate,next]),[candidate,next]);
  }
  for(const directionKey of ["","channel:general","route:corpus"]){
    const list=[prior,next].map(row=>({...row,directionKey}));
    assert.deepEqual(run(list),list);
  }
  assert.deepEqual(run([prior,next],[],{queries:{days:[query,"other"]}}),[prior,next]);
  const latter={...next,canonicalId:"later"},second={...prior,canonicalId:"second"};
  assert.deepEqual(run([prior,second,next,latter]),[next,second,prior,latter]);
  assert.deepEqual(run([prior,second,next],[],plan,[latter]),[next,second,prior]);
});
