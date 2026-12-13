import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {workbookLookup} from '../lib/workbook-lookup.ts';

// Use the same decoder, alias lookup and retry policy as the client. Only the
// transport is supplied by the scenario so no workspace or server is required.
const source=readFileSync(new URL('../lib/saved-read.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
export function savedReadsWith(workspaceFetch){
 const saved={};
 new Function('require','exports',compiled)(name=>{
  if(name==='./workspace-request')return {workspaceFetch};
  if(name==='./workbook-lookup')return {workbookLookup};
  throw Error('Unexpected saved-read dependency '+name);
 },saved);
 return saved;
}
