import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {renderToStaticMarkup} from 'react-dom/server';
import React from 'react';

const output=await build({entryPoints:['app/components/today-discovery-status.tsx'],bundle:true,write:false,format:'cjs',platform:'node',external:['react','react/jsx-runtime'],jsx:'automatic'});
const mod={exports:{}};
new Function('require','module','exports',output.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
const {TodayDiscoveryStatus,discoveryTriggerLabel}=mod.exports;
const render=props=>renderToStaticMarkup(React.createElement(TodayDiscoveryStatus,{
 state:'running',phase:'正在核对推荐依据',trigger:'自动接续已有候选',locale:'zh',...props
}));

test('Today shows the review phase and trigger in one status message',()=>{
 const html=render();
 assert.match(html,/role="status"/);
 assert.match(html,/正在核对推荐依据/);
 assert.match(html,/自动接续已有候选/);
 assert.doesNotMatch(html,/<a\b/);
 assert.doesNotMatch(html,/正在寻找新的文献|已找到|预计|分钟后/);
});

test('paused discovery has a status message and idle discovery is silent',()=>{
 const failed=render({state:'error'});
 assert.match(failed,/暂时中断/);
 assert.doesNotMatch(failed,/正在核对|自动接续/);
 assert.equal(render({state:'idle'}),'');
});

test('quality review, retries and fresh searches use distinct trigger labels',()=>{
 const label=(scanMode,triggerSource,resumeOfJobId)=>discoveryTriggerLabel({scanMode,triggerSource,resumeOfJobId},'zh');
 assert.equal(label('quality_queue','visit'),'自动接续已有候选');
 assert.equal(label('quality_queue','scheduled','earlier'),'自动接续已有候选');
 assert.equal(label('quality_queue','manual'),'手动评审已有候选');
 assert.equal(label('full','visit','earlier'),'自动恢复上次扫描');
 assert.equal(label('full','manual','earlier'),'手动恢复上次扫描');
 assert.equal(label('full','visit'),'今日首次检索');
 assert.equal(label('full','manual'),'手动扫描');
 assert.equal(discoveryTriggerLabel(null,'zh'),'');
});

test('a paused space identifies the previous balance failure without implying a new scan',()=>{
 const failed=render({state:'error',autoSearchOff:true,balanceFailure:true});
 assert.match(failed,/上次扫描因模型余额不足中断/);
 assert.match(failed,/自动搜索已关闭/);
 assert.doesNotMatch(failed,/自动接续|正在核对/);
});
