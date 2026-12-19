import { build } from 'esbuild';
// Bundle production parsing, leases, version storage and recovery. The sole
// replacement is the public transport. Tests supply isolated metadata only.
const bundle = await build({
  stdin:{contents:"export * from './lib/abstract-recovery';export {provide} from './lib/external-source-throttle';",resolveDir:process.cwd()},
  bundle:true,write:false,platform:'node',format:'esm',
  plugins:[{name:'metadata-fixture',setup(builder){
    builder.onLoad({filter:/external-source-throttle\.ts$/},()=>({contents:
      "export class ExternalSourceCooldownError extends Error{}; let request; export const provide=fn=>{request=fn}; export const fetchExternalSource=(url,options,context)=>request(context.sourceKey,url);"}));
  }}],
});
export const {recoverPaperAbstract,provide,ABSTRACT_BLOCK_REASON}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
