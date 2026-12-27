import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const expected = JSON.parse(await readFile('version.json','utf8')).version;
const url = 'https://msprogutile.github.io/TaroScore/';
let deployed=false;
for(let attempt=0;attempt<24;attempt++){
  try{
    const response=await fetch(url+'version.json?t='+Date.now(),{signal:AbortSignal.timeout(10000)});
    if(response.ok && (await response.json()).version===expected){deployed=true;break;}
  }catch{}
  await new Promise(resolve=>setTimeout(resolve,5000));
}
assert.ok(deployed,'Déploiement de la version '+expected+' introuvable');
const browser=await chromium.launch();
try{
  const page=await browser.newPage();
  await page.goto(url+'?v='+expected);
  await page.waitForFunction(v=>document.querySelector('#appVersion')?.textContent===v,expected);
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Page.enable');
  const manifest=await cdp.send('Page.getAppManifest');
  assert.deepEqual(manifest.errors,[]);
  const data=JSON.parse(manifest.data);
  assert.equal(data.display,'standalone');
  assert.equal(data.scope,'/TaroScore/');
  for (const size of [192,512]){
    const image=await page.evaluate(async size=>{
      const img=new Image();
      img.src='icon-'+size+'.png';
      await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    },size);
    assert.deepEqual(image,[size,size]);
  }
  const install=await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(install.installabilityErrors,[]);
  console.log('PASS LIVE: version '+expected+', manifeste valide, icônes décodées 192/512, aucun blocage d’installation Chromium sur '+url);
} finally {await browser.close();}
