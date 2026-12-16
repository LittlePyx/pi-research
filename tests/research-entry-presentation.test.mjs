import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {renderToStaticMarkup} from 'react-dom/server';
import React from 'react';
import ts from 'typescript';

const load=createRequire(import.meta.url);
const require=name=>name==='../../lib/paper-source-identity'?load('../lib/paper-source-identity.ts')
 :name==='../../lib/discovery-archive-semantics.mjs'?load('../lib/discovery-archive-semantics.mjs')
 :name==='./use-paper-artwork'?{usePaperArtwork:enabled=>enabled?{
   ...load('../lib/editorial-paper-figure.ts'),...load('../lib/quantum-experiment-preview.mjs'),PaperFigure:()=>null,
 }:null}
 :load(name==='../../lib/discovery/review-summary'?'../lib/discovery/review-summary.ts':name);
const compile=name=>ts.transpileModule(readFileSync(new URL('../app/components/'+name+'.tsx',import.meta.url),'utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},
}).outputText;
const code=compile('research-entry'), bulletin={};
const mathText={MathText:({children})=>children};
const readingTools={};
new Function('require','exports',compile('bulletin-reading-tools'))(name=>name==='./interface-icon'?{InterfaceIcon:()=>null}:require(name),readingTools);
new Function('require','exports',compile('research-bulletin'))(name=>name==='./math-text'?mathText:name==='./bulletin-reading-tools'?readingTools:name.endsWith('.css')?{}:require(name),bulletin);
function render(result,resume,excludedReadingIds=[],demo=true,mode="reading",fallbackPapers=[],extra={}){
 let stateIndex=0;
 const mod={exports:{}};
 const hookReact={...React,useState:initial=>[stateIndex++===0?result:initial,()=>{}],useEffect:()=>{},useRef:value=>({current:value})};
 new Function('require','exports',code)(name=>name==='../../lib/saved-read'?{}:name==='next/image'?{default:()=>null}:name==='../../lib/bulletin-freshness'?require('../lib/bulletin-freshness.ts'):name==='../../lib/research-digest.mjs'?require('../lib/research-digest.mjs'):name==='./digest-overview'?{DigestOverview:()=>null}:name==='./brief-evidence-panel'?{prepareBriefEvidence:()=>{},TaskBriefEvidence:()=>null}:name==='../../lib/task-brief-presentation.mjs'?require('../lib/task-brief-presentation.mjs'):name==='react'?hookReact:name==='./problem-discovery'?{ProblemDiscovery:()=>null}:name==='./math-text'?mathText:name==='./research-bulletin'?bulletin:name.endsWith('.css')?{}:name.includes('workspace-request')?{workspaceFetch:()=>{throw Error('Rendering must not fetch')}}:require(name),mod.exports);
 return renderToStaticMarkup(React.createElement(mod.exports.ResearchEntry,{mode,fallbackPapers,spaceId:'test',locale:'en',demo,refreshKey:'',scanStatus:'',blocked:'',resume,excludedReadingIds,onRead:()=>{},onDiscover:()=>{},onRoute:()=>{},onSaved:()=>{},onReadingList:()=>{},onProgress:()=>{},...extra}));
}
const paper=id=>({id,title:id,whyEn:'Saved reason',focusEn:'Saved focus',checkEn:'Saved check'});
const goal={id:'g',trackId:'t',question:'Current question',status:'active',monitoringStatus:'active'};
test('home shows discovered reading even before a research question is supplied',()=>{
 const html=render({goal:null,papers:[]},null,[],false,'home',[paper('Discovered paper')]);
 assert.match(html,/<h2><button type="button">[^<]*Discovered paper<\/button><\/h2>/);assert.match(html,/Add a research question/);assert.doesNotMatch(html,/<form|Read &amp; take notes/);
 const resumed=render({goal:null,papers:[]},{id:'resume',title:'Saved reading',readingNote:'Original note'},[],false,'home');
 assert.equal(resumed.split('Saved reading').length-1,1);assert.match(resumed,/Original note/);
 assert.doesNotMatch(render({goal:null,papers:[]},null,[],false,'home'),/<form/);
});
test('Saved feedback removes stale question cards immediately while replacement readings load',()=>{
 const result={goal,papers:[paper('Ignored paper'),paper('Deferred paper'),paper('Available paper')]};
 const html=render(result,null,['Ignored paper','Deferred paper']);
 assert.doesNotMatch(html,/Ignored paper|Deferred paper/);
 assert.match(html,/Available paper/);assert.match(html,/Saved focus/);
 const empty=render(result,null,result.papers.map(p=>p.id));
 assert.match(empty,/No further preset papers/);
 assert.doesNotMatch(empty,/Continue your current reading|Available paper/);
 assert.match(render(result,null,[]),/Ignored paper/,'withdrawn feedback can restore the card');
});
test('An in-progress paper appears once in the shared research panel; queued reading stays accessible',()=>{
 const html=render({goal,papers:[paper('In-progress paper'),paper('Next paper')]},{id:'In-progress paper',title:'In-progress paper',readingNote:'Original note'});
 assert.equal(html.split('In-progress paper').length-1,1);
 assert.match(html,/Original note/);assert.match(html,/Continue reading &amp; notes/);
 assert.match(html,/Next paper/);assert.match(html,/Up next/);
 assert.doesNotMatch(html,/Saved focus|Saved check/);
});
test('Without a resume, the first recommendation retains full guidance and later entries are concise',()=>{
 const html=render({goal,papers:[paper('First paper'),paper('Second paper')]},null);
 assert.equal(html.split('Saved focus').length-1,1);
 assert.equal(html.split('Saved check').length-1,1);
 assert.match(html,/Second paper/);
 const loading=render(null,{id:'resume',title:'Preserved reading',readingNote:'Preserved note'});
 assert.match(loading,/Loading your question/);assert.match(loading,/Preserved note/);
});

test('Live linked readings replace the waiting receipt without claiming new search adoption',()=>{
 const html=render({goal,papers:[paper('Matched paper')]},null,[],false);
 assert.match(html,/Related readings are available/);
 assert.doesNotMatch(html,/have not been recalculated|new search completed/);
 const inactive=render({goal:{...goal,status:'paused'},papers:[paper('Matched paper')]},null,[],false);
 assert.match(inactive,/paused or resolved/);
 assert.doesNotMatch(inactive,/Related readings are available/);
});

test('home gives the first three linked papers a shared lead and retains additional reading',()=>{
 const html=render({goal,papers:[paper('First'),paper('Second'),paper('Third'),paper('Fourth'),paper('Fifth')]},null,[],false,'home',[paper('Unrelated')]);
 assert.match(html,/data-edition="topic"/);assert.match(html,/data-count="3"/);
 assert.match(html,/More recommendations[\s\S]*More in this edition[\s\S]*Fifth/);assert.doesNotMatch(html,/pi-reading-poster|Up next|Unrelated|Discovery record/);
 assert.equal(html.split('First').length-1,1);
 const resumed=render({goal,papers:[paper('First'),paper('Second')]},{id:'First',title:'First',readingNote:'User note'},[],false,'home');
 assert.equal(resumed.split('First').length-1,1);assert.match(resumed,/User note/);assert.match(resumed,/Continue reading:/);
});
test('digest includes publication metadata and retains a useful empty edition',()=>{
 const extra={bibliography:[{id:'Paper',venue:'Verified Journal',authors:'Actual Author',publishedAt:'2024-01-01'}]};
 const selected=render({goal,papers:[paper('Paper')]},null,[],false,'home',[],extra);
 assert.match(selected,/Verified Journal · <time dateTime="2024-01-01">2024-01-01<\/time>/);assert.match(selected,/Actual Author/);assert.doesNotMatch(selected,/Discovery leads/);
 const empty=render({goal:null,papers:[]},null,[],false,'home',[],extra);
 assert.match(empty,/pi-research-digest/);assert.doesNotMatch(empty,/<form/);assert.match(empty,/No published reading/);
});

test('home papers show saved relevance, reading guidance and task-bound evidence when available',()=>{
 const records=[{paperId:'A',selected:true,title:'A',review:{researchProblemId:'g',whyReadEn:'Relevant to the actual question',readingFocusEn:'Check the channel assumptions',contributionEn:'A saved result',limitationsEn:'Abstract does not establish a common scale'}}];
 const taskBrief={snapshotId:'frozen',summary:{briefDate:'2026-10-16'},records,scope:{problemId:'g'},currentStates:[{paperId:'A',recommended:true,readingStatus:'unread',feedback:null}]};
 const html=render({goal,papers:[paper('A')]},null,[],false,'home',[],{taskBrief});
 const stale=render({goal,papers:[]},null,[],false,'home',[],{taskBrief});
 assert.doesNotMatch(stale,/Relevant to the actual question/);
 assert.match(html,/Why read/);assert.match(html,/Relevant to the actual question/);assert.match(html,/Start with/);assert.match(html,/Check the channel assumptions/);assert.match(html,/A saved result/);assert.match(html,/Abstract does not establish a common scale/);
 assert.match(html,/<button class="pi-bulletin-evidence"[^>]+aria-expanded="false">Abstract evidence<\/button>/);
 assert.doesNotMatch(html,/View abstract evidence|pi-bulletin-actions/);
 assert.match(html,/<button class="pi-bulletin-guide-toggle"[^>]+aria-expanded="false"/);
 const fallback=render({goal:null,papers:[]},null,[],false,'home',[{...paper('Legacy'),whyEn:'',focusEn:''}]);
 assert.doesNotMatch(fallback,/Why read|No saved reading rationale/);
 assert.match(fallback,/Saved check/);
 assert.doesNotMatch(fallback,/>Abstract evidence</,'no snapshot means no invented citation');
});

test('without a question the field brief keeps multiple readings and a compact continuation, not an empty form',()=>{
 const html=render({goal:null,papers:[]},{id:'resume',title:'Earlier reading',readingNote:'User note'},[],false,'home',[paper('Field recommendation'),paper('Next field reading')],{fieldDescription:'Finite blocklength coding',homeBrief:React.createElement('p',null,'Empty placeholder')});
 assert.match(html,/Field picks/);assert.match(html,/data-edition="independent"/);assert.match(html,/Finite blocklength coding/);assert.match(html,/Field recommendation/);assert.match(html,/Next field reading/);assert.match(html,/Continue reading: /);
 assert.doesNotMatch(html,/<form|Empty placeholder/);assert.equal(html.split('Field recommendation').length-1,1);
});

test('a cancelled question cannot keep its task-only cards or evidence button on the home page',()=>{
 const taskBrief={snapshotId:'old',summary:{briefDate:'2026-10-16'},scope:{problemId:'g'},
  records:[{paperId:'old',selected:true,title:'Old task paper',review:{whyReadEn:'Old task reason'}}],
  currentStates:[{paperId:'old',recommended:true,readingStatus:'unread',feedback:null}]};
 const html=render({goal:null,papers:[]},null,[],false,'home',[paper('Field recommendation')],{taskBrief});
 assert.match(html,/Field recommendation/);
 assert.doesNotMatch(html,/Old task paper|Old task reason|View abstract evidence/);
});
test('question mode never borrows unrelated field recommendations to fill a missing match',()=>{
 const html=render({goal,papers:[]},null,[],false,'home',[paper('Unrelated field paper')]);
 assert.doesNotMatch(html,/Unrelated field paper|FIELD BRIEF/);
});

test('Today keeps candidates with provenance out of recommended reading',()=>{
 const source={key:'crossref',labelZh:'Crossref',labelEn:'Crossref'};
 const searchPapers=[{id:'candidate',title:'Search candidate',qualityStage:'queued',discoverySources:[source]},
  {id:'reviewed',title:'Reviewed lead',qualityStage:'reviewed',screeningReason:'Different assumptions'}];
 const html=render({goal,papers:[paper('Selected')]},null,[],false,'home',[],{searchPapers});
 assert.match(html,/Selected/);
 assert.doesNotMatch(html,/Search candidate|Reviewed lead|Discovery leads/);
});

test('returning readers can resume just below the cover without duplicate titles or notes',()=>{
 const html=render({goal,papers:[paper('Reading now'),paper('Next reading')]},{id:'Reading now',title:'Reading now',readingNote:'Saved note'},[],false,'home');
 assert.ok(html.indexOf('pi-field-resume')>html.indexOf('pi-bulletin-grid'));
 assert.equal(html.split('Reading now').length-1,1);
 assert.equal(html.split('Saved note').length-1,1);
 assert.match(html,/Next reading/);
});

test('an empty home offers a concrete next action and waiting never starts another scan',()=>{
 const fresh=render({goal:null,papers:[]},null,[],false,'home');
 assert.match(fresh,/pi-home-next-action/);
 assert.match(fresh,/Browse paper library/);
 assert.match(fresh,/Add a research question/);
 const saved=render({goal,papers:[]},null,[],false,'home');
 assert.match(saved,/Find related papers/);
 const waiting=render({goal,papers:[]},null,[],false,'home',[],{scanStatus:'Reviewing candidates',blocked:'Scan already running'});
 assert.match(waiting,/View progress &amp; recovery/);
 assert.doesNotMatch(waiting,/>Find related papers</);
 const bannerAlreadyVisible=render({goal,papers:[]},null,[],false,'home',[],{scanStatus:'Reviewing candidates',discoveryNoticeVisible:true});
 assert.doesNotMatch(bannerAlreadyVisible,/pi-home-next-action/);
 const loading=render(null,null,[],false,'home');
 assert.doesNotMatch(loading,/pi-home-next-action/);
});
