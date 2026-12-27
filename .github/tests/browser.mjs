import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const files = Object.fromEntries(await Promise.all(['index.html','updates.js','sw.js','version.json','apple-touch-icon.png','manifest.webmanifest','icon-192.png','icon-512.png'].map(async name => [name, await readFile(name)])));
let release = '1.1.1';
const server = createServer((req,res)=>{
  const path = new URL(req.url,'http://localhost').pathname.split('/').pop() || 'index.html';
  if (!files[path]) {res.writeHead(404).end();return;}
  const type = path.endsWith('.html')?'text/html':(path.endsWith('.json')||path.endsWith('.webmanifest'))?'application/json':path.endsWith('.js')?'application/javascript':'image/png';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});
  res.end(path.endsWith('.png')?files[path]:files[path].toString().replaceAll('1.1.1',release));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url = 'http://127.0.0.1:'+server.address().port+'/TaroScore/';
const browser = await chromium.launch();
const context = await browser.newContext({viewport:{width:360,height:800}});
const page = await context.newPage();
const errors=[];page.on('pageerror',err=>errors.push(err.message));
try {
  await page.goto(url);
  await page.locator('#appVersion').waitFor();
  const cdp=await context.newCDPSession(page);
  await cdp.send('Page.enable');
  const manifest=await cdp.send('Page.getAppManifest');
  assert.equal(manifest.errors.length,0,JSON.stringify(manifest.errors));
  assert.equal(JSON.parse(manifest.data).display,'standalone');
  assert.equal(JSON.parse(manifest.data).id,'/TaroScore/');
  for (const size of [192,512]){
    const png=files['icon-'+size+'.png'];
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  const installability=await cdp.send('Page.getInstallabilityErrors');
  assert.deepEqual(installability.installabilityErrors,[]);
  console.log('PASS: manifeste chargé sans erreur, icônes PNG 192/512, aucun blocage d’installation Chromium.');
  assert.equal(await page.locator('#appVersion').innerText(),'1.1.1');
  await page.locator('#board input').first().fill('Sébastien');
  await page.locator('#btnNew').click();
  assert.equal(await page.locator('#cSuit button').count(),5);
  for(const suit of ['♣ Trèfle','♠ Pique','♥ Cœur','♦ Carreau']){
    await page.getByRole('button',{name:suit,exact:true}).click();
    assert.equal(await page.getByRole('button',{name:suit,exact:true}).getAttribute('aria-pressed'),'true');
  }
  await page.locator('#btnOkDonne').click();
  assert.match(await page.locator('#hist').innerText(),/Couleur demandée : ♦ Carreau/);
  const saved = await page.evaluate(()=>localStorage.getItem('tarot-state'));
  const state = JSON.parse(saved);
  assert.equal(state.donnes[0].suit,'carreau');
  assert.equal(state.players[0].name,'Sébastien');
  assert.equal(Object.values(state.donnes[0].deltas).reduce((a,b)=>a+b,0),0);
  await page.reload();
  assert.equal(await page.evaluate(()=>localStorage.getItem('tarot-state')),saved);
  await page.waitForFunction(()=>navigator.serviceWorker.controller);
  // Nouvelle publication pendant une saisie : pas de rechargement avant validation.
  await page.locator('#btnNew').click();
  await page.getByRole('button',{name:'♥ Cœur',exact:true}).click();
  release='1.1.2';
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForFunction(()=>document.querySelector('#updateStatus').textContent.includes('après la saisie'));
  assert.equal(await page.locator('#appVersion').innerText(),'1.1.1');
  assert.equal(await page.locator('#vDonne').isVisible(),true);
  await page.locator('#btnOkDonne').click();
  await page.waitForFunction(()=>document.querySelector('#appVersion').textContent==='1.1.2');
  const after = JSON.parse(await page.evaluate(()=>localStorage.getItem('tarot-state')));
  assert.equal(after.donnes.length,2);
  assert.deepEqual(after.donnes[0],state.donnes[0]);
  assert.equal(after.donnes[1].suit,'coeur');
  // Ancienne donne sans couleur : compatible, scores conservés.
  await page.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('tarot-state'));
    delete s.donnes[0].suit;localStorage.setItem('tarot-state',JSON.stringify(s));
  });
  await page.reload();
  assert.equal(await page.locator('.hentry').count(),2);
  assert.match(await page.locator('#hist').innerText(),/Couleur demandée : ♥ Cœur/);
  // Shell installé puis navigation et saisie sans réseau.
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return r.active && !r.installing && !r.waiting;});
  await context.setOffline(true);
  await page.reload();
  await page.locator('#btnNew').click();
  await page.getByRole('button',{name:'♣ Trèfle',exact:true}).click();
  await page.locator('#btnOkDonne').click();
  assert.equal(await page.locator('.hentry').count(),3);
  assert.match(await page.locator('#hist').innerText(),/Couleur demandée : ♣ Trèfle/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: 4 couleurs, historique, scores, persistance, compatibilité, mise à jour différée puis automatique, mode hors connexion, mobile 360px.');
}finally{
  await browser.close();server.close();
}
