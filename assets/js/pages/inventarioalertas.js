(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let zh = localStorage.getItem('hipergalerias_lang') === 'zh';
  const t = (es, cn) => zh ? cn : es;
  let locale,format,labels,columns,headings,sorts;
  const date = value => value ? new Date(value).toLocaleString(locale,{timeZone:'America/Caracas'}) : t('Sin corte','无数据');
  const normalize = text => text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  function translateData() {
    locale = t('es-VE','zh-CN');
    format = new Intl.NumberFormat(locale,{maximumFractionDigits:3});
    labels = {
    all:t('Todos','全部'), critical:t('Críticos','紧急'), negative:t('Negativo','负库存'), empty:t('Agotado','缺货'),
    warning:t('Bajo','库存低'), excess:t('Exceso','库存过高'), normal:t('Normal','正常'), missing:t('Sin datos','数据不全')
  };
    columns = [t('Producto','商品'),t('Código interno','内部编码'),t('Código de barras','条码'),t('Presentación','包装'),
    t('Inventario total','总库存'),t('Ventas 30 días','30天销量'),t('Stock mínimo','最低库存'),t('Stock máximo','最高库存'),t('Estado','状态')];
    headings = [columns[0],t('Stock actual','当前库存'),columns[5],t('Mín. / Máx.','最低 / 最高'),columns[8]];
    sorts = sortOptions();
  }
  const narrow = matchMedia('(max-width:1100px)');
  let storageKey, userId, syncing = false, partial = false, signedOut = false;
  let saved = {};
  let size = 50, selected, compact = false;
  const detail = $('detail');
  let inventory = [], results = [], page = 1, snapshot, worker;
  const number = n => n == null ? t('Sin datos','无数据') : format.format(n);
  const fields = r => [r.nombre,r.id,r.codes,r.pack,r.total,r.ventas,r.min,r.max,labels[r.status]];

  function classify(row) {
    const {ventas,total,minimo,maximo} = row;
    const min = minimo > 0 ? minimo : ventas == null ? null : Math.ceil(Math.max(0,ventas)*2/3);
    const max = maximo > 1 ? maximo : ventas == null ? null : Math.ceil(Math.max(0,ventas)*1.5);
    const status = total == null ? 'missing' : total < 0 ? 'negative' : total === 0 ? 'empty' :
      min == null || max == null ? 'missing' : total < min ? 'warning' : total > max ? 'excess' : 'normal';
    const codes = (row.barras || []).join(', ');
    const pack = [row.unidad,row.factor > 1 ? `× ${row.factor}` : ''].filter(Boolean).join(' ');
    const department = row.depto_id?.trim() || (row.departamento?.trim() ? `name:${row.departamento.trim()}` : 'missing');
    return {id:row.id,nombre:row.nombre,departamento:row.departamento,depto_id:row.depto_id,
      total,ventas,min,max,status,codes,pack,department,key:normalize(`${row.nombre} ${row.id} ${codes}`)};
  }

  function element(tag,text,cls) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  function markSelection(id) {
    selected = id;
    for (const tr of $('rows').rows) {
      const active = tr.dataset.id === String(id);
      tr.classList.toggle('selected',active);
      tr.querySelector('button').setAttribute('aria-expanded',active);
    }
  }

  function deliveryQuery() {
    return supabaseClient.from('articulo_proveedor').select('item_id,supply_id,fecha')
      .order('item_id')
      .order('fecha',{ascending:false,nullsFirst:false})
      .order('auto',{ascending:false,nullsFirst:false})
      .order('supply_id',{ascending:false});
  }

  async function lastDelivery(id) {
    const signal = AbortSignal.timeout(15000);
    const {data:entry,error} = await deliveryQuery().eq('item_id',id).limit(1).abortSignal(signal).maybeSingle();
    if (error) throw error;
    if (!entry) return {};
    const {data:provider,error:lookupError} = await supabaseClient.from('proveedores')
      .select('nombre').eq('supply_id',entry.supply_id).abortSignal(signal).maybeSingle();
    if (lookupError) throw lookupError;
    return {name:provider?.nombre,day:entry.fecha};
  }

  let currentDetail;
  async function showDelivery(row) {
    currentDetail = row;
    const missing = t('Sin registro','暂无记录');
    $('supplier').textContent = t('Consultando…','查询中…');
    $('entryDate').textContent = '';
    try {
      row.delivery ??= lastDelivery(row.id);
      const {name,day} = await row.delivery;
      if (currentDetail!==row) return;
      $('supplier').textContent = name || missing;
      $('entryDate').textContent = day ? (zh ? day : day.split('-').reverse().join('/')) : missing;
    } catch {
      delete row.delivery;
      if (currentDetail===row) $('supplier').textContent = t('No se pudo consultar la entrada.','无法查询进货记录。');
    }
  }

  function showDetail(row) {
    markSelection(row.id);
    showDelivery(row);
    $('name').textContent = row.nombre;
    $('status').className = `state ${row.status}`;
    $('status').textContent = labels[row.status];
    $('feedback').textContent = '';
    $('identity').replaceChildren();
    $('metrics').replaceChildren();
    fields(row).forEach((value,i)=>{
      if (!i || i===8) return;
      const dd = element('dd',i>=4 ? number(value) : value || '-');
      if (i===4) dd.className = row.status;
      if (i<=2 && value) {
        const copy = element('button','','copy');
        copy.title = copy.ariaLabel = t('Copiar ','复制') + columns[i];
        copy.onclick = async ()=>{
          try {
            await navigator.clipboard.writeText(String(value));
            $('feedback').textContent = t('Copiado: ','已复制：') + value;
          } catch { $('feedback').textContent = t('No se pudo copiar. Selecciona el código manualmente.','无法复制，请手动选择。'); }
        };
        dd.append(copy);
      }
      $(i<4?'identity':'metrics').append(element('dt',i===4?t('Inventario actual','当前库存'):columns[i]),dd);
    });
    if (!detail.open) {
      if (narrow.matches) detail.showModal();
      else detail.open = true;
    }
    detail.scrollTop = 0;
  }

  function render(scroll=0) {
    const pages = Math.ceil(results.length/size);
    page = Math.max(1,Math.min(page,pages));
    const start = (page-1)*size;
    $('page').max = pages || 1;
    $('page').value = page;
    $('pages').textContent = t(`de ${number(pages)}`,`/ ${number(pages)}`);
    $('prev').disabled = page===1;
    $('next').disabled = page>=pages;
    $('page').parentElement.hidden = !pages;
    $('excel').disabled = partial || !pages || !!worker;
    const range = `${number(start+1)}–${number(Math.min(start+size,results.length))}`;
    $('result').textContent = pages ? t(`${range} de ${number(results.length)}`,`第 ${range} 项，共 ${number(results.length)} 项`) : t('Sin resultados','无结果');
    $('rows').replaceChildren();
    const visible = results.slice(start,start+size);
    for (const row of visible) {
      const tr = $('rows').insertRow();
      tr.dataset.id = row.id;
      const product = element('button',row.nombre);
      product.setAttribute('aria-controls','detail');
      product.setAttribute('aria-expanded','false');
      product.append(element('small',[row.id,row.pack].filter(Boolean).join(' · ')));
      tr.insertCell().append(product);
      [number(row.total),number(row.ventas),`${number(row.min)} / ${number(row.max)}`].forEach((value,i)=>{
        const cell = tr.insertCell();
        cell.dataset.label = headings[i+1];
        cell.textContent = value;
      });
      tr.insertCell().append(element('span',labels[row.status],`state ${row.status}`));
      tr.onclick = ()=>showDetail(row);
    }
    const current = visible.find(r=>r.id===selected);
    if (current && detail.open) {
      const top = detail.scrollTop;
      showDetail(current);
      detail.scrollTop = top;
    } else if (visible.length && !narrow.matches && selected!==null) showDetail(current || visible[0]);
    else if (detail.open) detail.close();
    $('viewport').scrollTop = scroll;
  }

  const collator = new Intl.Collator('es-VE');
  function sortOptions() {
    return {
    name:[t('Nombre A-Z','名称升序'),t('Nombre Z-A','名称降序'),(a,b)=>collator.compare(a.nombre,b.nombre)],
    stock:[t('Menor stock','库存从低到高'),t('Mayor stock','库存从高到低'),(a,b)=>a.total-b.total,'total'],
    sales:[t('Mayor venta','销量从高到低'),t('Menor venta','销量从低到高'),(a,b)=>b.ventas-a.ventas,'ventas'],
    limits:[t('Menor mínimo','最低库存升序'),t('Mayor mínimo','最低库存降序'),(a,b)=>a.min-b.min || a.max-b.max,'min'],
    priority:[t('Urgencia','紧急程度'),t('Menor urgencia','紧急程度升序'),(a,b)=>rank.indexOf(a.status)-rank.indexOf(b.status) || a.total-b.total]
    };
  }
  translateData();
  const rank = Object.keys(labels);
  function matches(r,state) {
    if (state==='critical') return r.status==='negative'||r.status==='empty';
    return state==='all'||r.status===state;
  }
  const department = $('department');
  let scoped = [];
  function loadDepartments(previous) {
    const names = new Map();
    for (const row of inventory) {
      const name = row.departamento?.trim() || row.depto_id?.trim() || t('Sin departamento','未分配部门');
      names.set(row.department,name);
    }
    department.disabled = !inventory.some(row=>row.depto_id || row.departamento);
    department.replaceChildren(new Option(department.disabled ? t('No disponible','暂不可用') : t('Todos los departamentos','全部部门'),''));
    if (!department.disabled) {
      for (const [id,name] of [...names].sort((a,b)=>collator.compare(a[1],b[1]))) department.add(new Option(name,id));
      if (names.has(previous)) department.value = previous;
    }
    scopeDepartment();
  }
  function scopeDepartment() {
    const id = department.value;
    scoped = id ? inventory.filter(r=>r.department===id) : inventory;
    for (const button of $('summary').children) {
      const count = scoped.filter(r=>matches(r,button.className)).length;
      button.querySelector('span').textContent = partial ? '' : number(count);
    }
  }
  function filter(restore=false,scroll=saved.scroll) {
    const query = normalize($('search').value.trim()), state = $('filter').value;
    const [key,reverse] = $('sort').value.split(':');
    const [,,compare,field] = sorts[key];
    const slow = $('slow').checked;
    results = scoped.filter(r=>matches(r,state) && (!slow || r.ventas!=null && r.ventas<=0) && r.key.includes(query));
    results.sort((a,b)=>{
      if (field && (a[field]==null || b[field]==null)) return Number(a[field]==null)-Number(b[field]==null);
      return reverse ? compare(b,a) : compare(a,b);
    });
    updateIndicators();
    if (!restore) page = 1;
    render(restore ? scroll : 0);
  }
  function updateIndicators() {
    const [key,reverse] = $('sort').value.split(':');
    const state = $('filter').value;
    const slow = $('slow').checked;
    for (const th of $('heads').children) {
      if (th.dataset.key!==key) th.removeAttribute('aria-sort');
      else th.ariaSort = (key==='sales')!==!!reverse ? 'descending':'ascending';
    }
    for (const button of $('summary').children) button.setAttribute('aria-pressed',button.className===state);
    $('filters').classList.toggle('active',!!department.value || slow || !document.querySelector(`#summary .${state}`));
  }

  function showDates() {
    if (!snapshot) return;
    const {stock,catalogo} = snapshot;
    const stale = syncFailed || !stock || !catalogo || Date.now()-Date.parse(stock)>300000 || Date.now()-Date.parse(catalogo)>7200000;
    $('dates').classList.toggle('stale',stale);
    const timeZone = 'America/Caracas';
    const day = d=>new Date(d).toLocaleDateString(locale,{timeZone});
    const time = new Date(stock).toLocaleTimeString(locale,{timeZone,hour:'numeric',minute:'2-digit'});
    const when = day(stock)===day(Date.now()) ? t('hoy','今天') : day(stock);
    $('dates').hidden = false;
    $('dates').textContent = (stale ? t('Datos desactualizados','数据已过期') : t('Actualizado','更新于')) + (stock ? ` ${when}, ${time}` : '');
    $('cuts').textContent = `${t('Inventario','库存')}: ${date(stock)} (VE)\n${t('Catálogo','目录')}: ${date(catalogo)} (VE)`;
  }

  async function rpc(name,params) {
    const {data,error} = await supabaseClient.rpc(name,params).abortSignal(AbortSignal.timeout(30000));
    if (signedOut) throw new Error('Session ended');
    if (error) throw error;
    return data;
  }

  // Solo se guarda el corte completo, sin promesas ni datos de proveedores.
  async function cache(action,value) {
    if (!userId) return;
    let db;
    try {
      db = await new Promise((resolve,reject)=>{
        const request = indexedDB.open('hg-inventarioalertas',1);
        request.onupgradeneeded = ()=>request.result.createObjectStore('snapshots');
        request.onerror = request.onblocked = reject;
        request.onsuccess = ()=>resolve(request.result);
      });
      if (signedOut && action!=='delete') return;
      const result = await new Promise((resolve,reject)=>{
        const tx = db.transaction('snapshots',action==='get'?'readonly':'readwrite');
        const store = tx.objectStore('snapshots');
        const req = action==='put' ? store.put(JSON.stringify(value),userId) : store[action](userId);
        tx.oncomplete = ()=>resolve(req.result);
        tx.onabort = tx.onerror = reject;
      });
      if (action==='get' && result) return JSON.parse(result);
    } catch { /* Si el navegador bloquea IndexedDB, se usa la memoria de la pestaña. */ }
    finally { db?.close(); }
  }

  let rawRows, syncFailed = false, loaded = 0;
  function progress() {
    $('progress').textContent = partial ? t(`Resultados parciales: ${number(loaded)} productos cargados`, `部分结果：已加载 ${number(loaded)} 件商品`) :
      syncing ? (snapshot ? t('Sincronizando…','正在同步…') : t('Consultando inventario…','正在查询库存…')) : '';
  }

  function display(rows,meta,preview=false) {
    const first = !snapshot;
    const scroll = first ? saved.scroll : $('viewport').scrollTop;
    const previous = first ? saved.department : department.value;
    partial = preview;
    snapshot = meta;
    inventory = rows.map(classify);
    if (!preview) rawRows = rows;
    showDates();
    progress();
    loadDepartments(previous);
    $('panel').hidden = false;
    filter(true,scroll);
  }

  function discard() {
    detail.close();
    $('panel').hidden = $('dates').hidden = true;
    $('excel').disabled = true;
    $('rows').replaceChildren();
    worker?.terminate();
    worker = snapshot = rawRows = currentDetail = null;
    inventory = results = scoped = [];
    partial = false;
    void cache('delete');
  }

  async function refreshStock(rows,meta) {
    const {totales,...latest} = await rpc('pedidos_alertas_estado',{catalogo_local:meta.catalogKey});
    if (!totales || latest.catalogKey!==meta.catalogKey) return false;
    const updated = rows.map(row=>({...row,total:Object.hasOwn(totales,row.id) ? totales[row.id] : null}));
    display(updated,latest);
    await cache('put',{rows:updated,meta:latest});
    return true;
  }

  async function synchronize() {
    let first, remote;
    const pageData = (desde,version_esperada)=>rpc('pedidos_alertas',{desde,version_esperada});
    try {
      remote = await rpc('pedidos_alertas_estado',{catalogo_local:null});
    } catch (error) {
      if (error.code!=='PGRST202') throw error;
      // Compatibilidad con instalaciones que todavía exponen solo la consulta paginada.
      first = await pageData(null,null);
      remote = first;
    }
    if (!remote?.catalogo || !remote.version) throw Error('Missing catalog');
    const local = rawRows ? {rows:rawRows,meta:snapshot} : await cache('get');
    if (signedOut) return;
    const same = local?.meta?.version===remote.version;
    const allowed = same || (remote.scope && local?.meta?.scope===remote.scope);
    if (allowed && Array.isArray(local.rows)) {
      if (!rawRows) display(local.rows,local.meta);
      if (same) return;
      if (!first && remote.catalogKey===local.meta.catalogKey) {
        if (await refreshStock(local.rows,remote)) return;
        return 'retry';
      }
    } else if (local || partial) discard();

    const rows = [];
    let block = first || await pageData(null,remote.catalogKey);
    const initialVersion = block.version;
    let stockChanged = false;
    while (true) {
      if (block.cambio) return 'retry';
      if (snapshot && snapshot.scope!==block.scope) discard();
      stockChanged ||= block.version!==initialVersion;
      rows.push(...block.filas);
      loaded = rows.length;
      if (!block.mas) break;
      if (!snapshot && !saved.department && !(saved.page>1)) display(rows,block,true);
      else if (partial && rows.length>=inventory.length+9000 && !stockChanged) display(rows,block,true);
      progress();
      block = await pageData(rows.at(-1).id,block.catalogKey || block.version);
    }
    const {version,catalogKey,scope,catalogo,stock} = block;
    const meta = {version,catalogKey,scope,catalogo,stock};
    if (stockChanged) return await refreshStock(rows,meta) ? undefined : 'retry';
    display(rows,meta);
    await cache('put',{rows,meta});
  }

  async function load() {
    if (syncing || signedOut || !userId) return;
    syncing = true;
    syncFailed = false;
    loaded = 0;
    $('refresh').disabled = true;
    $('error').textContent = '';
    progress();
    try {
      await rpc('pedidos_activar');
      if (await synchronize()==='retry') {
        if (partial) discard();
        if (await synchronize()==='retry') throw Error('Snapshot changed');
      }
    } catch (error) {
      if (signedOut) return;
      if (error.code==='42501' || error.code==='PGRST301') return leave();
      if (partial) discard();
      syncFailed = true;
      $('error').textContent = t('No se pudo actualizar. Revisa la conexión y reintenta.','无法刷新。请检查连接后重试。');
    } finally {
      syncing = false;
      showDates();
      progress();
      $('refresh').disabled = false;
    }
  }

  async function exportDeliveries(rows,job,missing) {
    async function readPages(query,visit,stage) {
      const seen = new Set();
      let offset = 0, width = 1000;
      const read = async start=>{
        const {data,error} = await query().range(start,start+width-1).abortSignal(AbortSignal.timeout(30000));
        if (start>0 && error?.code==='PGRST103') return [];
        if (error) throw error;
        return data;
      };
      while (worker===job && !signedOut) {
        const pages = await Promise.all(Array.from({length:offset ? 4 : 1},(_,i)=>read(offset+i*width)));
        if (worker!==job || signedOut) return;
        for (const data of pages) {
          if (!data.length) return;
          const key = JSON.stringify([data[0].item_id,data[0].supply_id]);
          if (seen.has(key)) throw Error('Repeated supplier page');
          seen.add(key);
          if (!offset) width = data.length;
          data.forEach(visit);
          offset += data.length;
          $('excel').querySelector('span').textContent = `${stage}: ${number(offset)}`;
          if (data.length<width) return;
        }
      }
    }
    const ids = new Set(rows.map(row=>row[1]));
    const entries = new Map(), names = new Map();
    await readPages(()=>ids.size<=150 ? deliveryQuery().in('item_id',[...ids]) : deliveryQuery(),entry=>{
      if (ids.has(entry.item_id) && !entries.has(entry.item_id)) entries.set(entry.item_id,entry);
    },t('Entradas','进货记录'));
    const suppliers = [...new Set([...entries.values()].map(entry=>entry.supply_id))];
    if (suppliers.length) await readPages(()=>{
      const query = supabaseClient.from('proveedores').select('supply_id,nombre').order('supply_id');
      return suppliers.length<=150 ? query.in('supply_id',suppliers) : query;
    },provider=>names.set(provider.supply_id,provider.nombre),t('Proveedores','供应商'));
    for (const row of rows) {
      const entry = entries.get(row[1]);
      row.push(names.get(entry?.supply_id) || missing,entry?.fecha ? new Date(entry.fecha+'T00:00:00Z') : null);
    }
  }

  async function exportExcel() {
    if (worker || partial || !results.length) return;
    const cut = snapshot.stock;
    let job, timer;
    const finish = failed => {
      clearTimeout(timer);
      if (job && worker!==job) return;
      job?.terminate();
      worker = null;
      $('excel').disabled = partial || !results.length;
      $('excel').querySelector('span').textContent = t('Exportar Excel','导出 Excel');
      if (failed) $('error').textContent = t('No se pudo generar Excel. Reintenta.','Excel 导出失败，请重试。');
    };
    try {
      if (!syncFailed) $('error').textContent = '';
      job = worker = new Worker('assets/js/pages/inventarioalertas-export.js');
      timer = setTimeout(()=>finish(true),120000);
      $('excel').disabled = true;
      $('excel').querySelector('span').textContent = t('Generando Excel…','正在导出…');
      worker.onerror = worker.onmessageerror = () => finish(true);
      worker.onmessage = ({data}) => {
        if (worker!==job) return;
        if (!data) return finish(true);
        try {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
        link.download = `Alertas_Inventario_${cut?.slice(0,10) || 'sin_corte'}.xlsx`;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        finish(false);
        } catch { finish(true); }
      };
      const headers = ['N°',...columns,t('Corte de inventario (VE)','库存时间 (VE)'),
        t('Último proveedor','最近供应商'),t('Última fecha de entrada','最近进货日期')];
      const cutText = date(cut);
      const rows = results.map(row=>[...fields(row),cutText]);
      await exportDeliveries(rows,job,t('Sin registro','暂无记录'));
      if (worker!==job) return;
      $('excel').querySelector('span').textContent = t('Creando archivo…','正在生成文件…');
      job.postMessage({headers,rows});
    } catch { finish(true); }
  }

  function theme(dark) {
    document.body.classList.toggle('dark',dark);
    $('theme').ariaLabel = $('theme').title = dark ? t('Modo claro','浅色模式') : t('Modo oscuro','深色模式');
    localStorage.setItem('hipergalerias_theme',dark?'dark':'light');
  }
  theme(localStorage.getItem('hipergalerias_theme')==='dark');
  $('theme').onclick = ()=>theme(!document.body.classList.contains('dark'));
  const translations = [...document.querySelectorAll('[data-zh]')].map(el=>[el,el.textContent]);
  $('language').onclick = ()=>{
    zh = !zh;
    localStorage.setItem('hipergalerias_lang',zh?'zh':'es');
    translateData();
    translateView({size,sort:$('sort').value,filter:$('filter').value});
    if (snapshot) {
      showDates();
      loadDepartments(department.value);
      render($('viewport').scrollTop);
    }
    progress();
  };
  function translateView(values) {
    document.documentElement.lang = t('es','zh-CN');
    document.title = t('Alertas de inventario','库存预警')+' · Galería Hipermarket';
    for (const [el,es] of translations) el.textContent = t(es,el.dataset.zh);
    $('language').textContent = t('中文','Español');
    theme(document.body.classList.contains('dark'));
    if (worker) $('excel').querySelector('span').textContent = t('Generando Excel…','正在导出…');
    if (syncFailed) $('error').textContent = t('No se pudo actualizar. Revisa la conexión y reintenta.','无法刷新。请检查连接后重试。');
    for (const id of ['sort','heads','filter','summary','size']) $(id).replaceChildren();
    buildControls();
    for (const [id,fallback] of Object.entries({size:'50',sort:'sales',filter:'all'})) {
      $(id).value = values[id] || fallback;
      if (!$(id).value) $(id).value = fallback;
    }
    size = Number($('size').value);
    $('search').placeholder = document.querySelector('.search span').textContent;
    updateIndicators();
  }
  function buildControls() {
  for (const [i,key] of Object.keys(sorts).entries()) {
    const [first,second] = sorts[key];
    $('sort').add(new Option(first,key));
    $('sort').add(new Option(second,key+':reverse'));
    const th = document.createElement('th');
    th.dataset.key = key;
    const button = element('button',headings[i]);
    button.onclick = ()=>{
      $('sort').value = $('sort').value===key ? key+':reverse' : key;
      filter();
    };
    th.append(button);
    $('heads').append(th);
  }
  for (const key of rank) {
    $('filter').add(new Option(labels[key],key));
    if (['all','critical','warning','excess'].includes(key)) {
      const button = document.createElement('button');
      button.className = key;
      button.append(key==='warning'?t('Alertas','预警'):labels[key],element('span',''));
      button.onclick = ()=>{ $('filter').value=key; filter(); };
      $('summary').append(button);
    }
  }
  for (const n of [25,50,100]) $('size').add(new Option(t(`${n} por página`,`每页 ${n} 项`),n));
  }
  window.addEventListener('pagehide',()=>{
    if (!snapshot || partial || signedOut) return;
    sessionStorage.setItem(storageKey,JSON.stringify({page,size,selected,compact,scroll:$('viewport').scrollTop,
      department:department.value,search:$('search').value,sort:$('sort').value,filter:$('filter').value,slow:$('slow').checked}));
  });
  $('search').oninput = $('sort').onchange = $('filter').onchange = $('slow').onchange = ()=>filter();
  department.onchange = ()=>{ scopeDepartment(); filter(); };
  $('clear').onclick = ()=>{
    department.value = '';
    scopeDepartment();
    $('filter').value = 'all';
    $('slow').checked = false;
    $('options').hidePopover();
    filter();
  };
  for (const id of ['dates','filters']) {
    const pop = $(id).popoverTargetElement;
    pop.ontoggle = ()=>{
      const rect = $(id).getBoundingClientRect();
      pop.style.left = `${Math.max(10,Math.min(rect.left,innerWidth-pop.offsetWidth-10))}px`;
      pop.style.top = `${Math.max(10,Math.min(rect.bottom+4,innerHeight-pop.offsetHeight-10))}px`;
    };
  }
  function setCompact(value) {
    compact = value;
    $('viewport').classList.toggle('compact',compact);
    $('compact').setAttribute('aria-pressed',compact);
  }
  $('compact').onclick = ()=>setCompact(!compact);
  $('size').onchange = ()=>{
    const start = (page-1)*size;
    size = Number($('size').value);
    page = Math.floor(start/size)+1;
    render();
  };
  function closeDetail() {
    const trigger = document.querySelector('tr.selected button');
    detail.close();
    markSelection(null);
    if (detail.contains(document.activeElement)) trigger?.focus();
  }
  $('close').onclick = closeDetail;
  detail.oncancel = closeDetail;
  narrow.onchange = ()=>{
    if (detail.open) detail.close();
    if (snapshot) render($('viewport').scrollTop);
  };
  document.addEventListener('keydown',event=>{
    if (event.key==='Escape' && detail.open && !document.querySelector(':popover-open')) closeDetail();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k' && snapshot) {
      event.preventDefault();
      if (detail.matches(':modal')) closeDetail();
      $('options').hidePopover();
      $('search').focus();
      $('search').select();
    }
  });
  $('prev').onclick = ()=>{page--; render();};
  $('next').onclick = ()=>{page++; render();};
  $('page').onchange = ()=>{page=Math.trunc(Number($('page').value)); render();};
  $('excel').onclick = exportExcel;
  $('refresh').onclick = ()=>load();
  setInterval(showDates,30000);
  function leave() {
    if (signedOut) return;
    signedOut = true;
    discard();
    if (storageKey) sessionStorage.removeItem(storageKey);
    location.replace('index.html');
  }
  function showAccount(user) {
    const meta = user.user_metadata || {};
    const name = [meta.display_name,meta.full_name,user.email?.split('@')[0]]
      .find(value=>typeof value==='string' && value.trim())?.trim();
    $('accountName').textContent = name || '';
    $('accountEmail').textContent = user.email || '';
    $('userTrigger').querySelector('.avatar').textContent = Array.from(name || 'U')[0].toUpperCase();
    $('userTrigger').hidden = false;
  }
  $('logout').onclick = async ()=>{
    $('logout').disabled = true;
    $('logoutError').hidden = true;
    try {
      const {error} = await supabaseClient.auth.signOut({scope:'local'});
      if (error) throw error;
      leave();
    } catch {
      $('logoutError').hidden = false;
      $('logout').disabled = false;
    }
  };
  supabaseClient.auth.onAuthStateChange((event,session)=>{
    if (event==='SIGNED_OUT' || (userId && session?.user && session.user.id!==userId)) leave();
  });
  supabaseClient.auth.getSession().then(({data})=>{
    userId = data.session?.user?.id;
    if (!userId || signedOut) return leave();
    showAccount(data.session.user);
    storageKey = `inventarioalertas.view.${userId}`;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey)) || {}; } catch {}
    selected = saved.selected;
    page = Number(saved.page) || 1;
    setCompact(!!saved.compact);
    $('slow').checked = !!saved.slow;
    $('search').value = saved.search || '';
    translateView(saved);
    load();
  });
  setInterval(()=>{if (!document.hidden) load();}, 180000);
  window.addEventListener('online',()=>load());
})();
