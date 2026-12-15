import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1','--directory','public'],{stdio:'ignore'});
let browser;
try {
  for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765/')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
  browser=await chromium.launch({headless:true});
  for(const width of [1280,1440,1920,2560,768,390]){
    const context=await browser.newContext({viewport:{width,height:1000},locale:'ru-RU'});
    await context.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8765/')?route.continue():route.abort());
    const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:8765/');
    await page.locator('#analytics-matrix').waitFor();
    await page.locator('#analytics-matrix tr[data-row="gas"] td').nth(1).locator('strong').filter({hasNotText:'—'}).waitFor({timeout:15000});
    const gas=page.locator('#measure input[name="gas"]');await gas.fill('1234');
    for(const mode of ['thermostat','constant','schedule']){
      await page.locator('#scenario-matrix select[data-key="control"]').selectOption(mode);
      await page.locator('#scenario-matrix select[data-key="control"]').evaluate(el=>el.blur());
      const g=await page.evaluate(()=>{
        const rect=el=>{const r=el.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom]};
        const tables=['scenario-matrix','analytics-matrix','reading-matrix'].map(id=>document.getElementById(id));
        const edges=tables.map(t=>[...t.querySelectorAll('thead th')].map(rect));
        return {edges,outer:document.documentElement.scrollWidth,inner:innerWidth,rows:tables.map(t=>t.querySelectorAll('tbody tr').length),forecasts:tables[1].querySelectorAll('thead th').length,invalid:tables.some(t=>[...t.rows].some(row=>[...row.cells].some(c=>{const r=c.getBoundingClientRect();return r.width<0||r.height<0})))};
      });
      const [s,a,m]=g.edges;const near=(x,y)=>assert.ok(Math.abs(x-y)<=1.1,`axis mismatch ${width}: ${x} vs ${y}`);
      for(const row of [s,m]){near(row[0][0],a[0][0]);near(row[1][0],a[1][0]);near(row[2][0],a[2][0]);near(row[2][1],a[3][1]);near(row[3][0],a[4][0]);near(row[3][1],a[4][1]);}
      assert.equal(g.forecasts,5);assert.equal(g.invalid,false);assert.ok(g.outer<=g.inner+1,`page overflow ${width}: ${g.outer}`);
      assert.equal(await gas.inputValue(),'1234');assert.equal(await page.locator('#optimization-panel,#toggleLeft,#toggleRight').count(),0);
    }
    await page.locator('#scenarioSelect').selectOption({index:1});
    assert.equal(await gas.inputValue(),'1234');assert.equal(await page.locator('#analytics-matrix thead th').count(),5);
    assert.deepEqual(errors,[]);
    console.log('PASS viewport '+width+' · thermostat, constant, schedule, template, form retention, shared axes');
    await context.close();
  }
}finally{await browser?.close();server.kill()}
