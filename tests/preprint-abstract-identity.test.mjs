import assert from 'node:assert/strict';
import test from 'node:test';
import {build} from 'esbuild';

const bundle=await build({stdin:{
  contents:'export * from "./lib/abstract-recovery.ts"; export * from "./lib/discovery/admission-abstracts.ts";',
  resolveDir:process.cwd(),
},write:false,bundle:true,platform:'node',format:'esm'});
const {lookupAbstract,completeAdmissionAbstracts,matchesAbstractIdentity}=await import(
  'data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const title='Finite sample bounds for coding at rate R < C';
const doi='10.1234/finite';
const authors=['Ada Lovelace','Grace Hopper'];
const text='Test abstract. We consider a finite sample of observations in independent trials. '.repeat(6).trim();
const paper={title,doi,authors:authors.join(', '),canonicalId:'doi:'+doi,venue:'Journal',publishedAt:'2026-04-03',
  url:'https://doi.org/'+doi,abstractText:'',source:'crossref'};
const id='2504.01234',url='https://arxiv.org/abs/'+id;
function deposit({key=id,name=title,by=authors,versions=[doi],abstract=text,withdrawn=false}={}){
  return {id:'10.48550/arxiv.'+key,attributes:{
    titles:[{title:name}],creators:by.map(name=>({name})),
    relatedIdentifiers:versions.map(relatedIdentifier=>({relationType:'IsVersionOf',relatedIdentifierType:'DOI',relatedIdentifier})),
    descriptions:[{descriptionType:'Abstract',description:abstract},
      ...(withdrawn?[{descriptionType:'Other',description:'This paper was withdrawn by its authors.'}]:[])]
  }};
}
const xml=(comment='',key=id)=>'<entry><id>https://arxiv.org/abs/'+key+'v2</id><title>'+title.replace('<','&lt;')+
  '</title>'+authors.map(a=>'<author><name>'+a+'</name></author>').join('')+'<summary>'+text+'</summary>'+
  '<arxiv:doi>'+doi+'</arxiv:doi><arxiv:comment>'+comment+'</arxiv:comment></entry>';
async function recover(data,{meta,feed='<feed>'+xml()+'</feed>',target=paper}={}){
  const calls=[];
  const result=await lookupAbstract(target,async(raw,provider)=>{
    calls.push([provider,new URL(raw)]);
    if(provider==='datacite')return Response.json({data,meta});
    assert.equal(provider,'arxiv');
    return new Response(feed);
  },true);
  return {...result,calls};
}
async function admit(data,{meta,target=paper}={}){
  const item=structuredClone(target);
  let calls=0;
  const empty=async()=>new Map();
  const [check]=await completeAdmissionAbstracts({},[item],empty,empty,async()=>{
    calls++;
    return Response.json({data,meta});
  });
  assert.equal(calls,1);
  return {item,check,reason:check.attempts.find(a=>a.source==='datacite')?.outcome};
}
for(const [label,change] of [
  ['unrelated title',{name:'Measurements of the temperature of the ocean'}],
  ['reversed inequality',{name:title.replace('<','>')}],
  ['numeric change',{name:title+' 2'}],
  ['wrong author',{by:['Alan Turing','Grace Hopper']}],
  ['missing byline',{by:[]}],
  ['conflicting journal links',{versions:[doi,'10.1234/another']}],
  ['another DOI with the same title and authors',{versions:['10.1234/other']}],
]){
  test('a registry relation cannot supply evidence despite '+label,async()=>{
    const data=[deposit(change)];
    const {item,check}=await admit(data);
    assert.equal(check.ready,false);
    assert.equal(item.abstractText,'');
    assert.equal(item.version,undefined);
    const result=await recover(data);
    assert.equal(result.hit,null);
    assert.ok(['identity_mismatch','ambiguous'].includes(result.diagnostics[0].outcome));
    assert.equal(result.calls.length,1,'a second title search must not erase a known conflict');
  });
}
test('another version without an abstract and paginated replies still count towards ambiguity',async()=>{
  for(const [data,meta] of [
    [[deposit(),deposit({key:'2504.01235',abstract:''})]],
    [[deposit()],{total:3}]
  ]){
    const {check,reason}=await admit(data,{meta});
    assert.equal(check.ready,false);assert.equal(reason,'ambiguous');
    const result=await recover(data,{meta});
    assert.equal(result.hit,null);assert.equal(result.diagnostics[0].outcome,'ambiguous');
    assert.equal(result.calls.length,1);
  }
});
test('a withdrawal beats a stale copy at both entry points without rejecting a different article in a batch',async()=>{
  for(const list of [[deposit(),deposit({withdrawn:true})],[deposit({withdrawn:true}),deposit()]]){
    const {reason,item}=await admit(list);
    assert.equal(reason,'publication_notice');
    assert.equal(item.abstractText,'');
    const result=await recover(list);
    assert.equal(result.hit,null);
    assert.equal(result.diagnostics[0].outcome,'publication_notice');
    assert.equal(result.calls.length,1);
  }
  const unrelated=deposit({key:'2504.01235',withdrawn:true,name:'Another title',versions:['10.1234/another']});
  assert.equal((await admit([unrelated,deposit()])).item.abstractText,text);
});
test('Atom cannot revive a withdrawn or ambiguously selected preprint',async()=>{
  for(const feed of [
    '<feed>'+xml()+xml('This paper was withdrawn by its authors.')+'</feed>',
    '<feed><opensearch:totalResults>4</opensearch:totalResults>'+xml()+'</feed>'
  ])assert.equal((await recover([],{feed})).hit,null);
  const short=deposit({abstract:text.slice(0,201)});
  const result=await recover([short],{feed:'<feed>'+xml('This paper was withdrawn by its authors.')+'</feed>'});
  assert.equal(result.hit,null,'do not fall back to a shorter copy of a withdrawn abstract');
});
test('a registered preprint with compatible initials and the exact version has a single source',async()=>{
  const positive=deposit({by:['A. Lovelace','G. Hopper']});
  const {item,check}=await admit([positive]);
  assert.equal(check.ready,true);assert.equal(item.abstractText,text);
  assert.equal(item.version.journalDoi,doi);assert.equal(item.version.preprintUrl,url);
  const result=await recover([positive]);
  assert.equal(result.hit.preprintUrl,url);
  assert.equal(result.hit.abstractText,text);
  assert.equal(result.calls.length,1);
  assert.equal(matchesAbstractIdentity(paper,{title,authors,doi,url}),true);
});
test('a registry without a version link still needs exact titles and full name evidence',async()=>{
  assert.equal((await admit([deposit({versions:[]})])).item.abstractText,text);
  for(const changes of [{by:['A. Lovelace','G. Hopper']},{name:title.replace('<','>')},{name:'The '+title}]){
    assert.equal((await admit([deposit({versions:[],...changes})])).item.abstractText,'');
  }
});
