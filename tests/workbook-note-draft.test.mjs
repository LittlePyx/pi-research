import assert from 'node:assert/strict';
import test from 'node:test';
import {workbookSample} from './fixtures/research-workbook.mjs';
import {matchesSavedNotes,noteDraft,previewNotes,restoreNotes} from '../lib/workbook-note-draft.ts';

const saved={decision:'Keep distinct',unresolved:'Check the feedback assumption.',observations:{},links:[],
  practice:{activeId:'task-1',entries:{'task-1':{result:'New work',unresolved:'',completed:false}}}};
const legacy=JSON.stringify({...saved,practice:{activeId:'task-0',entries:{}}});

test('a confirmed judgment cannot become pending when a separate practice task changes',()=>{
  assert.equal(matchesSavedNotes(legacy,saved),true);
  const raw=noteDraft(saved);
  assert.equal(matchesSavedNotes(raw,saved),true);
  assert.equal(raw.includes('New work'),false);
  for(const change of [{decision:''},{unresolved:''},{observations:{other:'input'}},{links:[{taskId:'task-0'}]},{unrecognized:1}]){
    assert.equal(matchesSavedNotes(JSON.stringify({...saved,...change}),saved),false);
  }
  assert.equal(matchesSavedNotes('[unreadable',saved),false);
});

test('restoring a local edit retains the current practice and validates links before editing',()=>{
  const raw=JSON.stringify({...JSON.parse(legacy),decision:'Local edit'});
  const restored=restoreNotes(raw,saved,workbookSample());
  assert.deepEqual(restored,{...saved,decision:'Local edit'});
  assert.match(previewNotes(raw,false),/Local edit/);
  assert.doesNotMatch(previewNotes(raw,true),/practice|observations|task-0/);
  for(const change of [{links:[{taskId:'invented'}]},{observations:null},{observations:['invalid']},{unresolved:false}]){
    assert.throws(()=>restoreNotes(JSON.stringify({...saved,...change}),saved,workbookSample()));
  }
});
