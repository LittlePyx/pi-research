import test from "node:test";
import assert from "node:assert/strict";
import {glob} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {Miniflare} from "miniflare";
import {enqueueMonitorCandidates} from "../lib/monitor-candidate-queue.ts";
import {qualityQueueCountsSql} from "../lib/monitor-quality-status-sql.mjs";

test("a library paper requires an owned space and a stable preview, keeps notes and cannot generate a recommendation",{timeout:120000},async()=>{
  const root=fileURLToPath(new URL("../dist/server/",import.meta.url)),modules=[];
  for await(const name of glob("**/*.js",{cwd:root}))modules.push({type:"ESModule",path:root+name});
  const calls=[],doi="10.5555/library.001",id="2305.12345";
  const title="An example with $n<r$ and $k>n$",abstract="Only for 0 < ε < 1 and r > k. Proof in Section 3.";
  const manualId="2305.23456",manualDoi="10.5555/linked-manual",manualTitle="Probing the feasibility of an instrument";
  const earlier="We show that the observed signal changes with the calibration of the instrument. ".repeat(7).trim();
  const manuscriptDoi="10.5555/sample.preprint",journalDoi="10.5555/sample.journal";
  const editionTitle="Improving the uncertainty of a satellite measurement of seasonal waves";
  const draftTitle="Improving the uncertainty of a satellite measurement of seasonal surface waves";
  const mf=new Miniflare({cf:false,d1Databases:["DB"],compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],modulesRoot:root,
    modules:[{type:"ESModule",path:root+"library-add-test.js",contents:"export {default} from './index.js'"},...modules],
    outboundService:async r=>{
      const target=new URL(r.url);
      calls.push([target.hostname,decodeURIComponent(target.pathname),target.search,r.headers.has("Cookie"),r.headers.has("Authorization")]);
      for(const name of [manuscriptDoi,journalDoi]){
        if(target.hostname!=="api.crossref.org" || decodeURIComponent(target.pathname)!=="/works/"+name)continue;
        const draft=name===manuscriptDoi;
        return Response.json({message:{
          type:draft?"posted-content":"journal-article",subtype:draft?"preprint":undefined,DOI:name,
          title:[draft?draftTitle:editionTitle],author:[{family:"Lo",given:"Jules"}],
          relation:{[draft?"is-preprint-of":"has-preprint"]:[{id:draft?journalDoi:manuscriptDoi,"id-type":"doi"}]},
          published:{"date-parts":[[draft?2023:2024]]},"container-title":draft?[]:["Example Journal"],
          abstract:draft?"Older result. ".repeat(58):"Results as revised."}});
      }
      if(target.hostname==="api.crossref.org" && decodeURIComponent(target.pathname)==="/works/"+doi)
        return Response.json({message:{type:"journal-article",DOI:doi,title:[title],author:[{family:"Li",given:"Ada"}],
          abstract:"<jats:p>"+abstract+"</jats:p>","published-online":{"date-parts":[[2024,3]]},"container-title":["Fixture Journal"]}});
      if(target.hostname==="api.datacite.org" && decodeURIComponent(target.pathname)==="/dois/10.48550/arxiv."+manualId)
        return Response.json({data:{id:"10.48550/arxiv."+manualId,attributes:{
          url:"https://arxiv.org/abs/"+manualId,publicationYear:2023,descriptions:[{descriptionType:"Abstract",description:earlier}],
          titles:[{title:manualTitle}],creators:[{name:"Li, Ada",familyName:"Li",givenName:"Ada"}],
          relatedIdentifiers:[{relatedIdentifierType:"DOI",relationType:"IsVersionOf",relatedIdentifier:manualDoi}]
        }}});
      if(target.hostname==="api.datacite.org" && decodeURIComponent(target.pathname)==="/dois/10.48550/arxiv."+id)
        return Response.json({data:{id:"10.48550/arxiv."+id,attributes:{url:"https://arxiv.org/abs/"+id,publicationYear:2023,
          titles:[{title}],creators:[{familyName:"Li",givenName:"Ada",name:"Li, Ada"}]}}});
      return Response.json({error:"Unplanned request"},{status:404});
    }});
  const owner="library-add-owner-111111",visitor="library-add-guest-222222";
  const call=(path,body,actor=owner,method=body?"POST":"GET",origin="http://localhost")=>mf.dispatchFetch("http://localhost"+path,{
    method,headers:{cookie:"pi_anonymous_workspace="+actor,origin,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
  const endpoint="/api/library/add",preview={spaceId:"s",action:"preview",reference:"https://doi.org/"+doi+"?private=token#xyz"};
  const check=async(response,status=200)=>{
    const text=await response.text();assert.equal(response.status,status,text.slice(0,300));return JSON.parse(text);
  };
  try{
    await (await call("/api/library/search?spaceId=s")).text();
    const db=await mf.getD1Database("DB");
    const row=(query,...args)=>db.prepare(query).bind(...args).first();
    const addSpace=(space,actor)=>db.prepare("INSERT INTO research_spaces(id,owner_user_id,name,member_name) VALUES(?,?,?,?)")
       .bind(space,"anonymous:"+actor,"Library test "+space,"Tester").run();
    await addSpace("s",owner);
    await addSpace("other",visitor);
    await db.prepare("CREATE TABLE IF NOT EXISTS research_space_deletions(space_id TEXT PRIMARY KEY, deleted_at TEXT DEFAULT CURRENT_TIMESTAMP)").run();
    await check(await call(endpoint,preview,visitor),404);
    await check(await call(endpoint,preview,owner,"POST","https://other.example"),403);
    await check(await call(endpoint,{...preview,reference:"Not an identifier"}),400);
    await check(await call(endpoint,{...preview,action:"save"}),400);
    await check(await call(endpoint,{...preview,padding:"文".repeat(1800)}),400);
    const streamed=new ReadableStream({start(controller){
      const data=new TextEncoder().encode(JSON.stringify({...preview,extra:" ".repeat(6000)}));
      controller.enqueue(data.slice(0,80));controller.enqueue(data.slice(80));controller.close();
    }});
    await check(await mf.dispatchFetch("http://localhost"+endpoint,{
      method:"POST",headers:{cookie:"pi_anonymous_workspace="+owner,"Content-Type":"application/json"},body:streamed,duplex:"half",
    }),400);
    assert.equal(calls.length,0);
    const draft=await check(await call(endpoint,preview));
    assert.equal(draft.kind,"preview");assert.equal(draft.preview.title,title);
    assert.equal(draft.preview.hasAbstract,true);assert.equal(draft.preview.publishedAt,"2024-03");
    const save={...preview,action:"save",fingerprint:draft.fingerprint,title:"Not registered",url:"https://other.example",abstractText:"fabricated"};
    const stale=await check(await call(endpoint,{...save,fingerprint:"0".repeat(64)}),409);
    assert.equal(stale.kind,"preview");assert.equal(stale.changed,true);
    const count=async()=>Number((await row("SELECT count(*) AS n FROM monitored_papers")).n);
    assert.equal(await count(),0);
    const results=await Promise.all([call(endpoint,save).then(r=>check(r)),call(endpoint,save).then(r=>check(r))]);
    assert.deepEqual(results.map(r=>r.kind).sort(),["existing","saved"]);
    const paperId=results[0].entry.paperId;
    assert.equal(results[1].entry.paperId,paperId);
    const paper=()=>row("SELECT p.title,i.abstract_text,i.analysis_source,i.analysis_model,i.llm_recommended,i.ever_recommended "+
       "FROM monitored_papers p JOIN paper_insights i ON i.paper_id=p.id WHERE p.id=?",paperId);
    const stored=await paper();
    assert.equal(stored.title,title);assert.equal(stored.abstract_text,abstract);
    assert.equal(stored.analysis_source,"library");assert.equal(stored.analysis_model,"");
    assert.equal(stored.llm_recommended,0);assert.equal(stored.ever_recommended,0);
    assert.equal(await count(),1);
    const note="A saved note about ε with no AI processing.";
    await check(await call("/api/library",{spaceId:"s",paperId,status:"reading",note,analyze:false},owner,"PATCH"));
    assert.equal((await check(await call(endpoint,save))).kind,"existing");
    await check(await call(endpoint,save,visitor),404);
    const search=()=>call("/api/library/search?spaceId=s&q="+encodeURIComponent(doi)).then(r=>check(r));
    const found=await search();
    assert.equal(found.total,1);
    assert.equal(found.papers[0].analysisSource,"library");
    assert.equal(found.papers[0].readingNote,note);
    assert.equal(found.papers[0].discoverySources[0].key,"library");
    // The focused route returns one owned record and no unrelated private state.
    const focus="/api/monitor?spaceId=s&view=paper&paperId="+paperId;
    const response=await call(focus);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    const {monitor}=await check(response);
    assert.deepEqual(Object.keys(monitor).sort(),["historyPapers","resolvedPaperId"]);
    assert.equal(monitor.resolvedPaperId,paperId);
    assert.equal(monitor.historyPapers.length,1);
    assert.equal(monitor.historyPapers[0].readingNote,note);
    assert.equal(monitor.historyPapers[0].title,title);
    assert.equal(monitor.historyPapers[0].savedAbstract,undefined,"too short to classify as complete");
    for(const [target,who,expected] of [[focus,visitor,404],[focus+"-missing",owner,404],[focus.replace("spaceId=s","spaceId=other"),visitor,404],["/api/monitor?spaceId=s&view=paper",owner,400]]){
      const failed=await call(target,undefined,who);
      assert.equal(failed.status,expected);assert.ok(!(await failed.text()).includes(note));
    }
    const complete="Full text of a saved abstract. ".repeat(8);
    for(const [text,expected] of [[complete,complete],["Abstract not available. "+complete,undefined],["A".repeat(2200),undefined]]){
      await db.prepare("UPDATE paper_insights SET abstract_text=? WHERE paper_id=?").bind(text,paperId).run();
      const result=await check(await call(focus));
      assert.equal(result.monitor.historyPapers[0].savedAbstract,expected);
    }
    await db.prepare("UPDATE paper_insights SET abstract_text=? WHERE paper_id=?").bind(abstract,paperId).run();
    const bib=await (await call("/api/library?spaceId=s&format=bibtex&scope=all")).text();
    assert.match(bib,/^@article/);assert.ok(bib.includes(doi));assert.match(bib,/year = \{2024\}/);
    const manuscript=await check(await call(endpoint,{...preview,reference:"arXiv:"+id}));
    assert.equal(manuscript.kind,"preview");assert.equal(manuscript.similar?.paperId,paperId);
    assert.equal(await count(),1);
    assert.ok(calls.every(([host,path,query,cookie,auth])=>
      ((host==="api.crossref.org"&&path==="/works/"+doi)||(host==="api.datacite.org"&&path==="/dois/10.48550/arxiv."+id))
       && !query&&!cookie&&!auth),JSON.stringify(calls));
    // The read-only queue and the monitoring pipeline share this predicate.
    await db.prepare("CREATE TABLE IF NOT EXISTS paper_abstract_recovery(paper_id TEXT PRIMARY KEY,retry_at INTEGER,lease_until INTEGER)").run();
    const pending=()=>row(qualityQueueCountsSql("1=1"),"2026-01-01","2026-01-01","s");
    assert.equal((await pending()).pendingCount,0);
    const queued=await enqueueMonitorCandidates(db,"s",[{canonicalId:"doi:"+doi,doi,title,authors:"Ada Li",venue:"Fixture Journal",
      url:"https://doi.org/"+doi,publishedAt:"2024-03",abstractText:abstract,source:"crossref",horizon:"years",
      citationCount:0,relevanceScore:60,qualityScore:50,priorityVenue:false,provenance:[]}]);
    assert.equal(queued.queuedForReviewCount,1);assert.equal(queued.recommendedCount,0);
    assert.equal((await pending()).pendingCount,1);assert.equal((await paper()).analysis_source,"metadata");
    assert.equal((await search()).papers[0].readingNote,note);
    await db.prepare("INSERT INTO research_space_deletions(space_id) VALUES('s')").run();
    const inaccessible=await call(endpoint,save);
    assert.ok([404,410,409].includes(inaccessible.status));await inaccessible.text();
    assert.equal(await count(),1);
    // Manual imports use a separate atomic insert from the monitor queue.
    // A declared DOI does not turn the text of the draft into publisher text.
    await addSpace("manual",owner);
    const source="https://arxiv.org/abs/"+manualId;
    const input={spaceId:"manual",reference:source,action:"preview"};
    const manuscriptPreview=await check(await call(endpoint,input));
    assert.equal(manuscriptPreview.preview.relatedDoi,manualDoi);
    const savedDraft=await check(await call(endpoint,{...input,action:"save",fingerprint:manuscriptPreview.fingerprint}));
    const key=savedDraft.entry.paperId;
    const readPath="/api/paper-reading?spaceId=manual&paperId="+key;
    const readManual=async()=> (await check(await call(readPath))).paper;
    await check(await call(readPath,undefined,visitor),404);
    const initialManual=await readManual();
    assert.equal(initialManual.abstractText,earlier);
    assert.equal(initialManual.abstractPreprintUrl,source);
    assert.equal(initialManual.readingSummary.sourceUrl,source);
    await check(await call("/api/library",{spaceId:"manual",paperId:key,status:"reading",note:"keep this",analyze:false},owner,"PATCH"));
    const finalText="The measurement was confirmed only under the new calibration. ".repeat(4).trim();
    const updated={canonicalId:"doi:"+manualDoi,doi:manualDoi,title:manualTitle,authors:"Ada Li",venue:"Test Journal",
      url:"https://doi.org/"+manualDoi,abstractText:finalText,publishedAt:"2024-05-01",source:"crossref",
      horizon:"years",priorityVenue:false,citationCount:0,relevanceScore:60,qualityScore:60,provenance:[]};
    await enqueueMonitorCandidates(db,"manual",[{...updated,authors:"A Different Person"}]);
    assert.equal((await readManual()).abstractText,earlier);
    assert.equal((await row("SELECT authors FROM monitored_papers WHERE id=?",key)).authors,"Ada Li");
    await enqueueMonitorCandidates(db,"manual",[updated]);
    const finalRecord=await readManual();
    assert.equal(finalRecord.abstractText,finalText);
    assert.equal(finalRecord.abstractPreprintUrl,undefined);
    const restored=await check(await call("/api/library/search?spaceId=manual&q="+encodeURIComponent(manualDoi)));
    assert.equal(restored.papers[0].readingNote,"keep this");
    assert.equal(restored.papers[0].id,key);

    for(const [first,second] of [[journalDoi,manuscriptDoi],[manuscriptDoi,journalDoi]]){
      const spaceId=first===journalDoi?"journal-first":"preprint-first";
      await addSpace(spaceId,owner);
      const initial={...preview,spaceId,reference:first};
      const draft=await check(await call(endpoint,initial));
      assert.equal(draft.kind,"preview");
      assert.equal(draft.preview.preprintUrl,"https://doi.org/"+manuscriptDoi);
      assert.equal(draft.preview.title,editionTitle);
      const saved=await check(await call(endpoint,{...initial,action:"save",fingerprint:draft.fingerprint}));
      assert.equal(saved.kind,"saved");
      const key=saved.entry.paperId;
      const memo=spaceId+" note";
      await check(await call("/api/library",{spaceId,paperId:key,status:"reading",note:memo,analyze:false},owner,"PATCH"));
      const linked=await check(await call(endpoint,{...initial,reference:second}));
      assert.equal(linked.kind,"existing");
      assert.equal(linked.entry.paperId,key);
      // A later discovery may return only the older manuscript.
      await enqueueMonitorCandidates(db,spaceId,[{canonicalId:"doi:"+manuscriptDoi,doi:manuscriptDoi,
        version:{preprintUrl:"https://doi.org/"+manuscriptDoi,preprintPublishedAt:"2023",crossrefPeer:journalDoi},
        title:draftTitle,authors:"Jules Lo",venue:"",url:"https://doi.org/"+manuscriptDoi,
        publishedAt:"2023",abstractText:"Older result. ".repeat(58),source:"crossref",horizon:"years",
        citationCount:0,relevanceScore:50,qualityScore:50,priorityVenue:false,provenance:[]}]);
      for(const q of [first,second]){
        const result=await check(await call("/api/library/search?spaceId="+spaceId+"&q="+encodeURIComponent(q)));
        assert.equal(result.total,1);
        const [p]=result.papers;
        assert.equal(p.id,key);
        assert.equal(p.readingNote,memo);
        assert.equal(p.title,editionTitle);
        assert.equal(p.doi,journalDoi);
        assert.equal(p.preprintUrl,"https://doi.org/"+manuscriptDoi);
        const reader=await check(await call("/api/paper-reading?spaceId="+spaceId+"&paperId="+key));
        assert.equal(reader.paper.abstractText,"Results as revised.");
      }
      const exported=await (await call("/api/library?spaceId="+spaceId+"&format=bibtex&scope=all")).text();
      assert.equal(exported.split("@article{").length,2);
      assert.ok(exported.includes(journalDoi));assert.ok(exported.includes(manuscriptDoi));
    }
    // A quick import may save several papers in one database second.
    await addSpace("order",owner);
    for(const id of ["aa","bb","cc","dd","ee"]){
      await db.batch([
        db.prepare(`INSERT INTO monitored_papers
          (id,space_id,canonical_id,title,source,horizon,discovered_at)
          VALUES(?,'order',?,?,'library-arxiv','recent',?)`)
          .bind(id,"work:"+id,"Manually added "+id,id==="ee"?"2026-01-01 13:59:59":"2026-01-01 14:00:00"),
        db.prepare("INSERT INTO paper_insights (paper_id,space_id,analysis_source) VALUES(?,'order','library')").bind(id),
      ]);
    }
    const expected=["dd","cc","bb","aa","ee"];
    const home=await check(await call("/api/monitor?spaceId=order"));
    const lists=[home.monitor.historyPapers];
    for(const sort of ["newest","priority"]){
      lists.push((await check(await call("/api/library/search?spaceId=order&sort="+sort))).papers);
    }
    for(const list of lists){
      assert.deepEqual(list.map(p=>p.id),expected);
      for(const p of list){
        assert.equal(p.qualityStage,"discovered");
        assert.equal(p.analysisSource,"library");
        assert.ok(!("manual_add_order" in p));
      }
    }
  }finally{await mf.dispose()}
});
