import { getActiveWorkspaceModelProfile, workspaceChatCompletion } from "./workspace-llm.ts";
// Keep the issuer alongside each browser credential through every asynchronous model call.
const BAILIAN_PREFIX = 'bailian-cn:';
const BAILIAN_BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
export const BAILIAN_FLASH = 'deepseek-v4.1-flash';
export function bailianCredential(key) { return BAILIAN_PREFIX + key; }
export function usesBailian(credential) { return credential.startsWith(BAILIAN_PREFIX); }
export function bareModelKey(credential) { return usesBailian(credential) ? credential.slice(BAILIAN_PREFIX.length) : credential; }

/** @param {typeof fetch} send @param {string} url @param {RequestInit} init @param {import("./model-router.ts").ModelStage|"probe"} [stage] */
export function deepSeekFetch(send,url,init,stage='deep_review') {
  const headers=new Headers(init.headers);
  const token=(headers.get('authorization') || '').replace(/^Bearer /i,'');
  const profile = getActiveWorkspaceModelProfile();
  if (stage!=="probe" && profile?.source && !usesBailian(token) &&
      url==="https://api.deepseek.com/chat/completions" && (token==="pi-routed-model" || token===profile.apiKey || token==="ollama-local")) {
    return workspaceChatCompletion(stage,token,JSON.parse(String(init.body)),{fetchImpl:send,signal:init.signal??undefined});
  }
  if(token==="pi-routed-model") throw Error("Missing model request context");
  if(!usesBailian(token)) return send(url,init);
  const path=new URL(url).pathname;
  if(path!=='/models' && path!=='/chat/completions') throw new Error('Unsupported Bailian model request');
  headers.set('Authorization','Bearer '+bareModelKey(token));
  let body=init.body;
  if(path==='/chat/completions'){
    const payload=JSON.parse(String(body));
    if(!['deepseek-flash','deepseek-v4-flash','deepseek-v4-pro','deepseek-chat','deepseek-reasoner',BAILIAN_FLASH].includes(payload.model))throw new Error('Unsupported Bailian model');
    payload.model=payload.model==='deepseek-v4-pro'?'deepseek-v4-pro':BAILIAN_FLASH;
    payload.enable_thinking=payload.thinking?.type==='enabled' || Boolean(payload.reasoning_effort && payload.thinking?.type!=='disabled');
    delete payload.thinking;
    if(!payload.enable_thinking)delete payload.reasoning_effort;
    body=JSON.stringify(payload);
  }
  // Workers support manual redirects. Return any 3xx to the caller as a failed response.
  return send(BAILIAN_BASE+path,{...init,headers,body,redirect:'manual'});
}
