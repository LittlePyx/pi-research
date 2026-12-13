import test from 'node:test';
import assert from 'node:assert/strict';
import {activityDay,activityTimestamp,activityDateTime,publicationDateLabel,dateDescribesPreprint} from '../lib/workspace-time.ts';

test('a note, a saved comparison and a notification share the daily brief date across the UTC boundary',()=>{
  for(const stamp of ['2026-12-12 16:00:00','2026-12-12T16:00:00.000Z','2026-12-13T00:00:00+08:00','2026-12-12T11:00:00-05:00']){
    assert.equal(activityDay(stamp),'2026-12-13');
    assert.equal(activityTimestamp(stamp),Date.parse('2026-12-12T16:00Z'));
    assert.match(activityDateTime(stamp,'zh'),/12月13日.*00:00/);
    assert.match(activityDateTime(stamp,'en'),/Dec 13.*00:00/);
  }
  assert.equal(activityDay('2026-12-12 15:59:59.999'),'2026-12-12');
  assert.equal(activityDay('2026-12-31 17:40:21'),'2027-01-01');
  assert.equal(activityDay('2028-02-29'),'2028-02-29');
});
test('unknown times render explicitly, and a bibliographic date never shifts to a different day',()=>{
  for(const invalid of [null,undefined,'','unknown','2025-02-29','2026-00-98','2026-01-02 25:00:00']){
    assert.equal(activityDay(invalid),'');
    assert.equal(activityDateTime(invalid,'en'),'Time unavailable');
    assert.equal(activityDateTime(invalid,'zh'),'时间未提供');
  }
  assert.equal(publicationDateLabel('2026-12-12','en'),'Dec 12, 2026');
  assert.equal(publicationDateLabel('2026-12-12T23:30:00Z','zh'),'2026年12月12日');
  assert.equal(publicationDateLabel('2026-02-30','zh'),'日期未提供');
  assert.equal(publicationDateLabel(null,'en'),'Date unavailable');
});

test('publication months and years do not acquire an invented first day',()=>{
  assert.equal(publicationDateLabel('1959','zh'),'1959年');
  assert.equal(publicationDateLabel('1959','en'),'1959');
  assert.equal(publicationDateLabel('1976-01','zh'),'1976年1月');
  assert.equal(publicationDateLabel('1976-01','en'),'Jan 1976');
  assert.equal(publicationDateLabel('2024-13','zh'),'日期未提供');
  assert.equal(publicationDateLabel('2024-00','en'),'Date unavailable');
});

test('a publication link does not turn a repository date into the journal date',()=>{
  const record={doi:'10.1234/article',venue:'arXiv · cs.IR',publishedAt:'2025-10-22',preprintPublishedAt:'2025-10-22',
    url:'https://doi.org/10.1234/article',preprintUrl:'https://arxiv.org/abs/2510.00000'};
  assert.equal(dateDescribesPreprint(record),true);
  assert.equal(dateDescribesPreprint({...record,preprintPublishedAt:null}),true);
  assert.equal(dateDescribesPreprint({...record,publishedAt:'2026-05-22',journalPublishedOnline:'2026-05-22'}),false);
  assert.equal(dateDescribesPreprint({...record,journalPublishedAt:'2025-10-22'}),false);
  assert.equal(dateDescribesPreprint({...record,venue:'Journal',publishedAt:'2026-05'}),false);
  assert.equal(dateDescribesPreprint({publishedAt:'2023',url:'https://arxiv.org/abs/2310.12345'}),true);
  assert.equal(dateDescribesPreprint(null),false);
});
