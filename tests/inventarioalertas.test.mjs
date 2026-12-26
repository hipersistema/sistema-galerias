import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);

test('Inventory pages respect permissions, exclusions and snapshot changes',async t=>{
  const db = new (require('@electric-sql/pglite').PGlite)();
  t.after(()=>db.close());
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create function auth.uid() returns uuid language sql as 'select gen_random_uuid()';
    create function public.tiene_rol(text[]) returns boolean language sql as 'select true';
    create table public.perfiles(id uuid,rol text);`);
  for (const file of ['pedidos_compras','pedidos_alertas']) await db.exec(await readFile(`db/${file}.sql`,'utf8'));
  await db.exec(`insert into hg_pedidos.datos select 'catalogo',i::text,'{}' from generate_series(1,3001) i;
    update hg_pedidos.datos set dato='{"depto_id":"03","departamento":"Panadería"}' where id='1';
    insert into hg_pedidos.datos values('catalogo','008073','{}'); set role anon;`);
  await assert.rejects(db.query('select public.pedidos_alertas()'),{code:'42501'});
  await assert.rejects(db.query('select public.pedidos_alertas_estado()'),{code:'42501'});
  await db.exec('set role authenticated');
  const query = async (id=null,version=null)=>(await db.query('select public.pedidos_alertas($1,$2) result',[id,version])).rows[0].result;
  const first = await query();
  assert.equal(first.filas.length,3000);
  assert.equal(first.filas[0].depto_id,'03');
  assert.equal(first.filas[0].departamento,'Panadería');
  const last = await query(first.filas.at(-1).id,first.version);
  assert.equal(last.filas.length,1);
  const state = async (key=null)=>(await db.query('select public.pedidos_alertas_estado($1) result',[key])).rows[0].result;
  assert.equal((await state()).version,first.version);
  await db.exec(`reset role; update hg_pedidos.estado set version=gen_random_uuid() where fuente='stock';
    insert into hg_pedidos.datos values('stock','1','{"total":0}'),('stock','008073','{"total":3}'); set role authenticated;`);
  const stock = await state(first.catalogKey);
  assert.notEqual(stock.version,first.version);
  assert.deepEqual(stock.totales,{'1':0});
  assert.equal((await query(first.filas.at(-1).id,first.catalogKey)).filas.length,1);
  await db.exec(`reset role; update hg_pedidos.estado set version=gen_random_uuid();`);
  assert.equal((await query(null,first.version)).cambio,true);
  assert.equal((await state(first.catalogKey)).totales,undefined);
  await db.exec(`create or replace function public.tiene_rol(text[]) returns boolean language sql as 'select false';`);
  await assert.rejects(query(),{code:'42501'});
});

test('Inventory filters and full Excel download',async t=>{
  const browser = await require('playwright').chromium.launch({channel:process.env.BROWSER_CHANNEL});
  t.after(()=>browser.close());
  const page = await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
  page.setDefaultTimeout(15000);
  await page.route('**/*',route=>{
    const file = new URL(route.request().url()).pathname.slice(1);
    if(file==='inventarioalertas.html') return route.fulfill({path:'pages/'+file});
    if(file.includes('inventarioalertas')) return route.fulfill({path:file});
    if(file.endsWith('exceljs.min.js')) return route.fulfill({path:require.resolve('exceljs/dist/exceljs.min.js'),headers:{'Access-Control-Allow-Origin':'*'}});
    if(file.endsWith('conexion.js')) return route.fulfill({contentType:'application/javascript',body:`
      window.calls=[];
      const observer=new MutationObserver(()=>{
        if(document.querySelector('#rows tr')) {window.firstRows=performance.now();observer.disconnect();}
      });
      observer.observe(document.getElementById('rows'),{childList:true});
      const supabaseClient={auth:{getSession:async()=>({data:{session:{user:{id:sessionStorage.testUser||'A',email:'test@example.org',user_metadata:{display_name:'Prueba'}}}}}),onAuthStateChange(){},
          signOut:async({scope})=>{sessionStorage.scope=scope;return {error:window.fail};}},
        from(table){
          return {
            select(){return this},eq(key,id){this.id=id;return this},order(){return this},limit(){return this},
            in(){return this},range(start){this.offset=start;return this},
            abortSignal(){
              if(this.offset===undefined)return this;
              const rows=table==='proveedores'?[{supply_id:'1',nombre:'Proveedor de prueba'}]:[
                {item_id:'000001',supply_id:'1',fecha:'2026-12-12'},
                {item_id:'000001',supply_id:'2',fecha:'2025-04-01'}];
              return {data:window.repeatPage?rows:rows.slice(this.offset,this.offset+1)};
            },
            async maybeSingle(){
              if(table==='proveedores') return {data:{nombre:'Proveedor de prueba'}};
              if(this.id==='000003') return {error:{}};
              return {data:this.id==='000001'?{supply_id:'1',fecha:'2026-12-12'}:null};
            }
          };
        },
        rpc:(name,args)=>({abortSignal:async()=>{
          window.calls.push(name);
          if(window.fail)return {error:{}};
          if(!args)return {};
          const meta={version:window.stockVersion||'1',scope:'visible',catalogKey:'cat:1',catalogo:new Date(),stock:'2020-01-01'};
          if(name==='pedidos_alertas_estado')return {data:args.catalogo_local?{...meta,totales:{'000001':123}}:meta};
          const offset=Number(args.desde);
          if(offset===3000 && !sessionStorage.started)await new Promise(resolve=>window.resume=resolve);
          return {data:{...meta,mas:offset<30000,
            filas:Array.from({length:offset===30000?1:3000},(_,i)=>({id:String(offset+i+1).padStart(6,'0'),
              depto_id:i<2?'03':'01',departamento:i<2?'Panadería':'Víveres',
              nombre:i?'Pan':'Café',ventas:i===1?10:90,minimo:0,maximo:1,total:i?150:-2,barras:['000123']}))}};
        }})};`});
    return route.fulfill({body:'',contentType:'application/javascript'});
  });
  await page.goto('https://test.local/inventarioalertas.html');
  await page.waitForSelector('#rows tr');
  await page.waitForFunction(()=>!!window.resume);
  assert(await page.isDisabled('#excel'));
  assert.match(await page.innerText('#progress'),/parciales/);
  await page.click('#language');
  assert.match(await page.innerText('#progress'),/部分结果/);
  await page.click('#language');
  await page.evaluate(()=>{sessionStorage.started='1';window.resume();});
  await page.waitForSelector('#refresh:enabled');
  assert.match(await page.innerText('#dates'),/desactualizados/);
  for(const width of [320,375,768,1024,1440]){
    await page.setViewportSize({width,height:width===1440?900:800});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.click('#userTrigger');
    assert.equal(await page.innerText('#accountName'),'Prueba');
    assert.equal(await page.innerText('#accountEmail'),'test@example.org');
    const box=await page.locator('#userDropdown').boundingBox();
    assert(box.x>=0 && box.x+box.width<=width);
    if(width===320) await page.click('#userDropdown .caption button');
    else await page.keyboard.press('Escape');
    assert(await page.isHidden('#userDropdown'));
    if(width===375){
      await page.click('#rows button');
      assert(await page.isVisible('#detail:modal'));
      await page.keyboard.press('Escape');
    }
    await page.click('#theme');
  }
  const visibleRows=await page.evaluate(()=>Array.from(document.querySelectorAll('#rows tr')).filter(row=>
    row.getBoundingClientRect().bottom<=document.querySelector('footer').getBoundingClientRect().top).length);
  t.diagnostic(`${visibleRows} filas completas a 1440 × 900`);
  assert(visibleRows>=11 && visibleRows<=13);
  assert((await page.locator('.search').boundingBox()).width<=540);
  await page.click('#dates'); assert.match(await page.innerText('#cuts'),/Catálogo/);
  await page.keyboard.press('Escape');
  await page.click('#rows button');
  assert.equal(await page.innerText('#status'),'Negativo');
  assert.equal(await page.innerText('#supplier'),'Proveedor de prueba');
  assert.equal(await page.innerText('#entryDate'),'12/12/2026');
  await page.click('#rows tr[data-id="000004"] button');
  assert.equal(await page.innerText('#supplier'),'Sin registro');
  assert.equal(await page.innerText('#entryDate'),'Sin registro');
  await page.click('#rows tr[data-id="000003"] button');
  assert.match(await page.innerText('#supplier'),/No se pudo consultar/);
  await page.click('#rows button');
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.locator('.copy').first().click();
  await page.waitForSelector('#feedback:not(:empty)');
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'000001');
  await page.click('#close');
  await page.click('#heads th:nth-child(2) button');
  assert.equal(await page.inputValue('#sort'),'stock');
  await page.click('#compact');
  assert(!await page.locator('#rows small').first().isVisible());
  await page.click('#compact');
  await page.selectOption('#size','25'); assert.equal(await page.locator('#rows tr').count(),25);
  await page.selectOption('#size','100'); assert.equal(await page.locator('#rows tr').count(),100);
  await page.selectOption('#size','50');
  await page.keyboard.press('Control+k'); assert(await page.locator('#search:focus').count());
  await page.click('#next'); await page.click('#prev');
  await page.fill('#page','3'); await page.press('#page','Enter'); await page.press('#page','Tab');
  await page.fill('#search','nada'); assert(await page.isDisabled('#excel'));
  await page.fill('#search','cafe'); assert.equal(await page.locator('#rows tr').count(),11);
  await page.fill('#search','');
  for(const key of ['critical','warning','excess','all']) await page.click('#summary .'+key);
  await page.click('#filters');
  await page.selectOption('#department',{label:'Panadería'});
  assert.equal(await page.innerText('#summary .all span'),'21');
  assert.equal(await page.innerText('#summary .critical span'),'11');
  await page.keyboard.press('Escape');
  await page.selectOption('#sort','sales:reverse');
  assert.equal(await page.innerText('#rows tr:first-child td:nth-child(3)'),'10');
  await page.reload();
  await page.waitForSelector('#rows tr');
  assert.equal(await page.inputValue('#department'),'03');
  assert.equal(await page.evaluate(()=>calls.includes('pedidos_alertas')),false);
  t.diagnostic(`Caché local: ${Math.round(await page.evaluate(()=>window.firstRows))} ms hasta las primeras filas, con RPC simuladas`);
  await page.selectOption('#sort','sales');
  assert.equal(await page.innerText('#rows tr:first-child td:nth-child(3)'),'90');
  await page.evaluate(()=>window.repeatPage=true);
  await page.click('#excel');
  await page.waitForSelector('#error:not(:empty)');
  assert(await page.isEnabled('#excel'));
  await page.evaluate(()=>window.repeatPage=false);
  await download(21);
  await page.click('#filters');
  await page.check('#slow'); assert(await page.isDisabled('#excel'));
  await page.click('#clear');
  await page.click('#filters');
  await page.selectOption('#filter','critical');
  await page.keyboard.press('Escape');
  await page.selectOption('#sort','stock');
  async function download(count){
    const pending=page.waitForEvent('download',{timeout:60000});
    await page.click('#excel');
    const book=new (require('exceljs').Workbook)();
    await book.xlsx.load(await readFile(await (await pending).path()));
    const sheet=book.worksheets[0];
    assert.equal(sheet.rowCount,count+1);
    assert.equal(sheet.getCell('C2').value,'000001');
    assert.equal(sheet.getCell('F2').value,-2);
    assert.equal(sheet.getCell('H2').value,60);
    assert.equal(sheet.getCell('I2').value,135);
    assert.equal(sheet.getCell('L1').value,'Último proveedor');
    assert.equal(sheet.getCell('M1').value,'Última fecha de entrada');
    assert.equal(sheet.getCell('L2').value,'Proveedor de prueba');
    assert.equal(sheet.getCell('M2').value.toISOString(),'2026-12-12T00:00:00.000Z');
    assert.equal(sheet.getCell('L3').value,'Sin registro');
    assert.equal(sheet.getCell('M3').value,null);
  }
  await download(11); await page.click('#summary .all'); await download(30001);
  await page.evaluate(()=>window.stockVersion='2'); await page.click('#refresh');
  await page.waitForSelector('#refresh:enabled');
  assert.equal(await page.innerText('#rows tr[data-id="000001"] td:nth-child(2)'),'123');
  assert.equal(await page.evaluate(()=>calls.includes('pedidos_alertas')),false);
  await page.evaluate(()=>window.fail=true); await page.click('#refresh');
  await page.waitForSelector('#error:not(:empty)'); assert(await page.isEnabled('#excel'));
  const callsBefore = await page.evaluate(()=>calls.length);
  await page.click('#language'); await page.waitForSelector('#rows tr');
  assert.equal(await page.evaluate(()=>calls.length),callsBefore);
  assert.equal(await page.innerText('h1'),'库存预警');
  await page.evaluate(()=>sessionStorage.testUser='B');
  await page.reload();
  await page.waitForSelector('#rows tr');
  assert(await page.evaluate(()=>calls.includes('pedidos_alertas')));
  await page.click('#userTrigger');
  await page.evaluate(()=>window.fail=true);
  await page.click('#logout');
  assert(await page.isVisible('#logoutError'));
  await page.evaluate(()=>window.fail=false);
  await page.route('**/index.html',route=>route.fulfill({contentType:'text/html',body:'<title>Inicio</title>'}));
  await page.click('#logout');
  await page.waitForURL('**/index.html');
  assert.equal(await page.evaluate(()=>sessionStorage.scope),'local');
  assert.deepEqual(errors,[]);
});
