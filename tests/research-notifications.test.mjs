import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationCards, priorityIds, missingPriorityIds } from '../lib/research-notifications.ts';

const now=Date.parse('2026-12-15T09:00:00Z');
const row={id:'alert-day',kind:'must_read',priority:'high',title_zh:'old',title_en:'old',
  body_zh:'old claim',body_en:'old claim',action_view:'today',entity_id:null,
  read_at:null,created_at:'2026-12-14 08:00:00',edition_ids:'["priority"]'};
const paper={id:'priority',title:'A published paper',quality_stage:'recommended',recommendation_tier:'must_read',
  analysis_source:'deepseek',verification_status:'verified',feedback:null,snoozed_until:null,reading_status:'unread'};

test('priority reminders require papers from that edition that are still suitable to read',()=>{
  for(const change of [
    {id:'different'}, {quality_stage:'reviewed'}, {analysis_source:'manual_editorial'}, {recommendation_tier:'browse'},
    {verification_status:'degraded'},{publicationStatus:'retraction'},{publicationStatus:'notice'},
    {reading_status:'read'}, {reading_status:'cited'}, {reading_status:'mastered'},
    {feedback:'not_relevant'}, {snoozed_until:'2026-12-16T08:00:00Z'},
  ]) assert.deepEqual(notificationCards([row],[{...paper,...change}],now),[],JSON.stringify(change));
  for(const change of [{},{reading_status:'reading'},{feedback:'relevant'},{verification_status:'revised'},
    {snoozed_until:'2026-12-15T08:00:00Z'}]){
    const [item]=notificationCards([row],[{...paper,...change}],now);
    assert.equal(item.entityId,paper.id);
    assert.equal(item.bodyZh,paper.title);assert.equal(item.bodyEn,paper.title);
    assert.equal(item.actionView,'today');
    assert(!JSON.stringify(item).includes('old'));
  }
  for(const ids of [null,'','{','{}','[{},null,1,false,""]']){
    const wrong={...row,edition_ids:ids};
    assert.deepEqual(priorityIds(wrong),[]);
    assert.deepEqual(notificationCards([wrong],[paper],now),[]);
  }
});

test('a read receipt cannot resurrect a second older priority alert for the same paper',()=>{
  const latest={...row,id:'alert-new',created_at:'2026-12-15 08:00:00',read_at:'2026-12-15 08:15:00'};
  const paper2={...paper,id:'p2',title:'An independent result'};
  for(const list of [[row,latest],[latest,row]]){
    const cards=notificationCards(list,[paper,paper2],now);
    assert.equal(cards.length,1);
    assert.equal(cards[0].id,latest.id);
    assert.equal(cards[0].readAt,latest.read_at);
  }
  const older={...row,edition_ids:'["priority","p2","p2"]'};
  const cards=notificationCards([older,latest],[paper,paper2],now);
  assert.deepEqual(cards.map(c=>[c.id,c.entityId]),[[older.id,paper2.id],[latest.id,paper.id]]);
  assert.equal(cards[0].titleEn,'Read first');
  assert.equal(cards[0].readAt,null);
  assert.equal(older.body_en,'old claim');
});

test('a group links only its verified, available papers in edition order',()=>{
  const second={...paper,id:'second',title:'Another paper'};
  const third={...paper,id:'third',title:'Hold for review',publicationStatus:'hold'};
  const source={...row,edition_ids:'["second","third","second","missing","priority"]'};
  const [group]=notificationCards([source],[paper,second,third],now);
  assert.deepEqual(group.paperIds,['second','priority']);
  assert.equal(group.entityId,second.id);
  assert.equal(group.titleEn,'2 priority papers');
  assert.equal(group.bodyZh,second.title);
  const [single]=notificationCards([source],[paper,{...second,feedback:'not_relevant'},third],now);
  assert.equal(single.entityId,paper.id);
  assert.equal(single.paperIds,undefined);
});

test('a paper-specific reminder must name a member of its own ready edition',()=>{
  const notice={...row,entity_id:'second',edition_ids:'["priority","second"]'};
  const second={...paper,id:'second',title:'Another paper'};
  assert.deepEqual(priorityIds(notice),['second']);
  const [item]=notificationCards([notice],[paper,second],now);
  assert.equal(item.entityId,'second');
  assert.equal(item.titleEn,'Read first');
  for(const change of [{entity_id:'unknown'},{entity_id:''},{edition_ids:'["priority"]'}]) {
    assert.deepEqual(notificationCards([{...notice,...change}],[paper,second],now),[]);
  }
  // Old group and new paper can have identical timestamps in SQLite.
  const legacy={...notice,id:'older',entity_id:null,read_at:'2026-12-14 08:00:00'};
  for(const alerts of [[legacy,notice],[notice,legacy]]) {
    assert.deepEqual(notificationCards(alerts,[paper,second],now).filter(n=>!n.readAt).map(a=>a.entityId),['second']);
  }
});

test('only edition members outside the loaded library need a second lookup',()=>{
  const known=Array.from({length:2000},(_,i)=>({id:'new-'+i}));
  const edition={...row,edition_ids:JSON.stringify(['new-0','old','old','new-1999','earlier'])};
  const alerts=[edition,{...edition,entity_id:'old'},{...edition,entity_id:'unrelated'},
    {...row,kind:'weekly_review'},{...row,edition_ids:'bad json'}];
  assert.deepEqual(missingPriorityIds(alerts,known),['old','earlier']);
  assert.deepEqual(missingPriorityIds(alerts,[...known,{id:'old'},{id:'earlier'}]),[]);
  assert.deepEqual(missingPriorityIds(alerts),['new-0','old','new-1999','earlier']);
  assert.deepEqual(missingPriorityIds([{...edition,entity_id:'earlier'}],known),['earlier']);
});
