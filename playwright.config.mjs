import {defineConfig} from '@playwright/test';
const acceptancePort=process.env.PI_BROWSER_TEST_PORT||8146;
const controlPort=process.env.PI_BROWSER_TEST_CONTROL_PORT||8147;
export default defineConfig({
  testDir:'./tests/browser',fullyParallel:false,workers:1,retries:0,timeout:60000,
  expect:{timeout:15000},outputDir:'outputs/browser-acceptance/results',
  reporter:[['list'],['html',{outputFolder:'outputs/browser-acceptance/report',open:'never'}]],
  use:{baseURL:`http://127.0.0.1:${acceptancePort}`,trace:'retain-on-failure',screenshot:'only-on-failure'},
  projects:[{name:'desktop',use:{viewport:{width:1280,height:900}}},{name:'mobile',use:{viewport:{width:390,height:844},isMobile:true,hasTouch:true}}],
  webServer:{command:'node scripts/preview-library-acceptance.mjs',url:`http://127.0.0.1:${controlPort}/counts`,reuseExistingServer:false,timeout:60000},
});
