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
    await page.locator('#forecast-selected [data-row="gas"] strong').filter({hasNotText:'—'}).waitFor({timeout:15000});
    const shell=()=>page.evaluate(()=>['header','#nav','.logo','header h1','#nav button'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));const initialShell=await shell();for(const tab of ['compare','settings','method','sim']){await page.locator('[data-tab="'+tab+'"]').click();const currentShell=await shell();currentShell.forEach((r,i)=>r.forEach((v,j)=>assert.ok(Math.abs(v-initialShell[i][j])<=1.1,`shell mismatch ${width} ${tab}: ${i}/${j}`)));}

    assert.equal(await page.locator('#applyActual,#measure select[name="before"],#measure select[name="after"]').count(),0);assert.equal(await page.locator('#readingChange').isDisabled(),true);const gas=page.locator('#measure input[name="gas"]');await gas.fill('1234');
    const palette=await page.evaluate(()=>{const bg=s=>getComputedStyle(document.querySelector(s)).backgroundColor;return {active:bg('#scenario-active [data-row="boiler"] .state-value'),activeForecast:bg('#forecast-active [data-row="gas"] .state-value'),history:bg('#scenario-history [data-row="boiler"] .state-value'),selected:bg('#scenario-matrix [data-key="boiler"]'),selectedForecast:bg('#forecast-selected [data-row="gas"] .state-value')}});assert.equal(palette.active,palette.activeForecast);assert.notEqual(palette.active,palette.history);assert.notEqual(palette.selected,palette.active);assert.notEqual(palette.selectedForecast,palette.activeForecast);assert.ok(await page.locator('#scenario-matrix [data-key="boiler"]').evaluate(el=>el.classList.contains('param-same')));

    const check=async()=>{const g=await page.evaluate(()=>{
      const rect=el=>{const r=el.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom]};
      const groups=[...document.querySelectorAll('.state-group')], forecasts=[...document.querySelectorAll('.analytics-grid>.state-table')], tables=[...document.querySelectorAll('.state-group>.state-table')];
      return {groups:groups.map(rect),forecasts:forecasts.map(rect),tables:tables.map(rect),rows:tables.map(t=>[...t.querySelectorAll('.state-item')].map(rect)),forecastRows:forecasts.map(t=>[...t.querySelectorAll('.state-item')].map(rect)),outer:document.documentElement.scrollWidth,inner:innerWidth};
    });const near=(x,y)=>assert.ok(Math.abs(x-y)<=1.1,`axis mismatch ${width}: ${x} vs ${y}`);
    assert.equal(g.groups.length,3);assert.equal(g.forecasts.length,3);assert.equal(g.tables.length,6);
    for(let i=0;i<3;i++){near(g.groups[i][0],g.forecasts[i][0]);near(g.groups[i][1],g.forecasts[i][1]);near(g.groups[i][2],g.groups[0][2]);near(g.groups[i][3],g.groups[0][3]);}
    for(const t of g.tables){near(t[2],g.tables[0][2]);near(t[3],g.tables[0][3]);}
    for(const rows of [g.rows,g.forecastRows])for(const table of rows){assert.equal(table.length,rows[0].length);table.forEach((r,i)=>{near(r[2],rows[0][i][2]);near(r[3],rows[0][i][3]);});}
    assert.ok(g.outer<=g.inner+1,`page overflow ${width}: ${g.outer}`);
    assert.equal(await gas.inputValue(),'1234');if(width===1920||width===2560){const bottom=await page.locator('#analytics-matrix').evaluate(el=>el.getBoundingClientRect().bottom+scrollY);assert.ok(bottom<=1000,'Analytics extends below 1000 px at '+width+': '+bottom);console.log('Analytics bottom '+width+': '+Math.round(bottom)+' px');}assert.equal(await page.locator('#optimization-panel,#toggleLeft,#toggleRight').count(),0);
    };
    for(const mode of ['thermostat','constant','schedule']){await page.locator('#scenario-matrix select[data-key="control"]').selectOption(mode);await check();}
    await page.locator('#scenarioSelect').selectOption({index:1});await check();const controls=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();return ['#scenario-matrix','#reading-matrix','.scenario-action-panel','.reading-action-panel'].map(s=>{const r=box(s);return [r.left,r.right,r.top,r.bottom]})});assert.ok(Math.abs(controls[0][0]-controls[2][0])<2);assert.ok(Math.abs(controls[1][0]-controls[3][0])<2);assert.ok(controls[2][2]>=controls[0][3]);assert.ok(controls[3][2]>=controls[1][3]);await page.locator('.scenario-action-panel .action-more>summary').click();assert.equal(await page.locator('#resetDraft').isVisible(),true);await page.locator('.scenario-action-panel .action-more>summary').click();
    await page.locator('#scenario-matrix input[data-key="boiler"]').fill('45');await page.locator('#scenario-matrix input[data-key="boiler"]').press('Tab');await check();assert.equal(await page.locator('#readingChange').isEnabled(),true);assert.equal(await page.locator('#readingChange').isChecked(),true);await page.locator('#readingChange').uncheck();assert.equal(await page.locator('#recordReading').textContent(),'Записать замер');
    await page.locator('#measure input[name="inside"]').fill('19');await page.locator('#measure input[name="outside"]').fill('-5');await page.locator('#recordReading').click();await page.locator('#reading-active [data-row="gas"] .state-value').filter({hasText:'1'}).waitFor();assert.equal(await page.locator('[data-key="initial"],[data-key="out"],[data-key="days"]').count(),0);assert.equal(await page.locator('#scenario-matrix [data-key="boiler"]').inputValue(),'45');if(width===1920){await page.locator('#forecast-details>summary').click();const grid=page.locator('#results .diagnostic-grid');await grid.waitFor();const left=await grid.locator('.diagnostic-main').boundingBox(),right=await grid.locator('.diagnostic-side').boundingBox();assert.ok(right.x>=left.x+left.width-1);assert.ok(Math.abs(right.y-left.y)<2);assert.ok((await page.locator('#diagnostic svg').boundingBox()).height<=391);await page.locator('#toggleDiagnosticView').click();assert.equal(await page.locator('#forecast-details').evaluate(el=>el.classList.contains('diagnostic-full')),true);await page.keyboard.press('Escape');assert.equal(await page.locator('#forecast-details').evaluate(el=>el.classList.contains('diagnostic-full')),false);await page.locator('#forecast-details>summary').click();}await page.locator('#openCompare').click();assert.equal(await page.locator('[data-pair-condition="initial"]').inputValue(),'19');assert.equal(await page.locator('[data-pair-condition="out"]').inputValue(),'-5');assert.equal(await page.locator('[data-pair-condition="days"]').inputValue(),'7');await page.locator('[data-pair-condition="out"]').fill('-15');await page.locator('[data-pair-condition="out"]').press('Tab');await page.locator('[data-tab="sim"]').click();assert.equal(await page.locator('[data-key="out"]').count(),0);assert.deepEqual(errors,[]);
    console.log('PASS viewport '+width+' · state axes, forecast rows, mode/template, form retention');
    await context.close();
  }
}finally{await browser?.close();server.kill()}
