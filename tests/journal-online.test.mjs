import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverOnlineJournalWorks} from '../lib/discovery/journal-online.ts';

const dates = {'date-parts':[[2026,12,8]]};
const venue = (issn, name, id, subject='stellar magnetic spectra') => ({ ISSN:[issn], 'container-title':[name], DOI:id, title:[subject] });
const online = (id,text,extra={}) => ({ DOI:id, title:['A newly measured quantity'], 'published-online':dates, abstract:text.repeat(5), ...extra });
for(const [topic,issn] of [['planet transit velocity mass','1234-567X'],['functional inequality transport theorem','2345-678X']]) {
  test('journal directory independently retrieves '+topic,async()=>{
    const history = [venue(issn,'Research &amp; Methods','old-one',topic),venue(issn,'Research &amp; Methods','old-two',topic),
      venue('9999-1234','One-off','repeat',topic),venue('9999-1234','One-off','repeat',topic),
      venue('1234-8888','Off topic','x','unrelated'),venue('1234-8888','Off topic','y','unrelated')];
    const other=online('unrelated','record of temperatures and mechanical strength ');
    const calls=[];
    const result=await discoverOnlineJournalWorks([topic],'2026-12-09',async u=>{
      calls.push(u);
      if(u.pathname==='/works'){
        assert.match(u.searchParams.get('filter'),/until-pub-date:2026-12-06/);
        return {items:history,'total-results':history.length};
      }
      assert.equal(u.pathname,'/journals/'+issn+'/works');assert.equal(u.searchParams.has('query.bibliographic'),false);
      assert.match(u.searchParams.get('filter'),/from-online-pub-date:2026-12-07,until-online-pub-date:2026-12-09/);
      return {items:Number(u.searchParams.get('offset'))===0?Array(80).fill(other):
        [online('correct',topic+' from actual results ',{published:{'date-parts':[[2026]]}}),online('digitized',topic,{'published-print':{'date-parts':[[1991]]}})],'total-results':82};
    });
    assert.equal(calls.length,3);assert.deepEqual(result.seedErrors,[]);
    assert.equal(result.feeds[0].venue,'Research & Methods');
    assert.deepEqual(result.feeds[0].works.map(r=>r.DOI),['correct']);
  });
}
test('one incomplete directory retains earlier hits and records its coverage limit', async()=>{
  const found=online('measured','magnetic field strength stellar spectra ');
  const r=await discoverOnlineJournalWorks(['stellar magnetic spectra'],'2026-12-09',async u=>{
    if(u.pathname==='/works')return {items:[venue('1234-5555','J','a'),venue('1234-5555','J','b')],'total-results':2};
    if(u.searchParams.get('offset')==='0')return {items:Array(80).fill(found),'total-results':90};
    throw new Error('HTTP 429');
  });
  assert.deepEqual(r.feeds[0].works.map(w=>w.DOI),['measured']);assert.match(r.feeds[0].error,/429/);
});
test('journal directory fills each free slot without waiting for an unrelated slow journal', async()=>{
  const topic='planet transit velocity mass', names=['1000-0001','1000-0002','1000-0003'];
  const works=names.flatMap((id,index)=>[venue(id,id,'a'+index,topic),venue(id,id,'b'+index,topic)]);
  const started=[], gate=Promise.withResolvers();
  let active=0,peak=0;
  const read=async url=>{
    if(url.pathname==='/works')return {items:works,'total-results':works.length};
    const id=url.pathname.split('/')[2];
    started.push(id);active++;peak=Math.max(peak,active);
    if(started.length===1) await gate.promise;
    active--;return {items:[],'total-results':0};
  };
  const result=discoverOnlineJournalWorks([topic],'2026-12-09',read);
  await new Promise(resolve=>setImmediate(resolve));
  const beforeRelease=started.length;
  gate.resolve();
  const {feeds}=await result;
  assert.equal(beforeRelease,3);assert.equal(peak,2);
  assert.deepEqual(feeds.map(f=>f.issn),started);
});
