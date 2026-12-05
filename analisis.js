/* analisis.js — Pestaña "Análisis" para descuentos.html
   Uso: <script src="analisis.js"></script> justo ANTES de <script src="i18n.js"></script>
   No toca tu código: se engancha a window.descuentos / window.empleados. */
(function () {
  const g = id => document.getElementById(id);
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const money = n => '$' + n.toFixed(2);
  const dmy = f => f ? f.split('-').reverse().join('/') : '';

  /* AN-REDISENO-2026 */
  /* ---------- iconos Lucide + helpers ---------- */
  const ic = (p, s) => '<svg class="ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  const P = {
    chart: '<path d="M12 16v5"/><path d="M16 14v7"/><path d="M20 10v11"/><path d="m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15"/><path d="M4 18v3"/><path d="M8 14v7"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    sheet: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>',
    cal: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
    pkg: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    usd: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    col: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>'
  };
  const niceStep = (raw, entero) => {
    if (!(raw > 0)) return 1;
    const e = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / e;
    let s = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
    if (entero && s < 1) s = 1;
    return s;
  };

  /* ---------- estilos ---------- */
  const st = document.createElement('style');
  st.textContent = `
  .an-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
  .an-chip{border:1px solid var(--line);background:var(--card);color:var(--text);border-radius:99px;padding:7px 14px;font-weight:700;font-size:.8rem;cursor:pointer;font-family:inherit;transition:all .2s var(--ease)}
  .an-chip:hover{border-color:var(--g);background:var(--gbg)}
  .an-chip.on{background:var(--gd);color:#fff;border-color:var(--gd)}
  [data-theme=dark] .an-chip.on{background:var(--g)}
  .an-2{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:20px;align-items:start}
  #tab-analisis,#tab-analisis .card{min-width:0;max-width:100%}
  @media(max-width:1100px){.an-2{grid-template-columns:minmax(0,1fr)}}
  .an-2 .tw table{font-size:.8rem}
  .an-2 .tw th,.an-2 .tw td{white-space:normal;padding:8px 9px}
  .an-2 .tw th:nth-child(n+3),.an-2 .tw td:nth-child(n+3){white-space:nowrap}
  .an-bw{flex:1;width:100%;display:flex;align-items:flex-end;min-height:0}
  #tab-analisis .shead .row{flex-wrap:wrap}
  @media(max-width:600px){.an-chart{height:190px!important}.an-chips{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.an-chip{flex:none}.an-2 .tw th,.an-2 .tw td{padding:8px}.an-wd{grid-template-columns:repeat(4,minmax(0,1fr))}.an-w b{font-size:.78rem}.an-2 .tw td.an-prods{min-width:140px}#anTblEmp td:first-child{min-width:120px}}
  @media(max-width:400px){.an-wd{grid-template-columns:repeat(3,minmax(0,1fr))}}
  .an-chart{display:flex;align-items:flex-end;gap:6px;height:230px;overflow-x:auto;padding:10px 4px 0;border-bottom:1px solid var(--line)}
  .an-col{flex:1 0 38px;max-width:90px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px}
  .an-bar{width:100%;background:linear-gradient(180deg,var(--g),var(--gd));border-radius:6px 6px 0 0;min-height:2px;transition:height .5s var(--ease)}
  .an-col small{font-size:.66rem;color:var(--muted);white-space:nowrap}
  .an-col b{font-size:.68rem;color:var(--title)}
  .an-lbls{display:flex;gap:6px;overflow-x:auto;padding:6px 4px 0}
  .an-lbls span{flex:0 0 auto;min-width:34px;text-align:center;font-size:.66rem;color:var(--muted);white-space:nowrap}
  tr.an-click{cursor:pointer}
  tr.an-click.an-fijo{cursor:text}
  #anTblEmp td,#anTblProd td{user-select:text}
  .an-bar.top{background:linear-gradient(180deg,var(--y),#c98a00)}
  .an-d{display:block;font-style:normal;font-size:.7rem;font-weight:700;margin-top:2px}
  .an-d.up{color:#16a34a}.an-d.dn{color:#e53935}
  .an-wd{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin-top:14px}
  .an-w{border-radius:10px;padding:8px 2px;text-align:center;border:1px solid var(--line);background:rgba(46,125,50,calc(.06 + var(--a) * .55))}
  .an-w small{display:block;color:var(--muted);font-size:.68rem;font-weight:700}
  .an-w b{color:var(--title);font-size:.85rem}
  .an-rk{font-size:1.15rem;text-align:center;width:40px}
  .an-who{display:flex;align-items:center;gap:10px}
  .an-av{flex:none;width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,var(--g),var(--gd));color:#fff;display:grid;place-items:center;font-weight:800}
  .an-2 .tw td.an-prods{white-space:normal;min-width:180px;font-size:.78rem;line-height:1.4}
  #anTblEmp td:first-child{min-width:150px}
  .an-inline{display:inline-block;height:8px;border-radius:4px;background:var(--g);vertical-align:middle;margin-left:8px}
  `;
  st.textContent += `  /* ===== AN-REDISENO-2026 ===== */
  #tab-analisis .an-head{margin-bottom:16px}
  #tab-analisis .an-acts{display:flex;gap:12px;flex-wrap:nowrap}
  #tab-analisis .an-head .btn{height:48px;padding:0 22px;border-radius:12px;font-size:.98rem;white-space:nowrap}
  #tab-analisis .an-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

  #tab-analisis .an-filt{padding:16px 20px 20px;margin-bottom:16px}
  #tab-analisis .an-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
  #tab-analisis .an-chips{margin:0;gap:10px}
  #tab-analisis .an-chip{height:38px;padding:0 20px;border:1px solid var(--line);border-radius:99px;background:var(--card);color:var(--text);font-weight:600;font-size:.9rem}
  #tab-analisis .an-chip:hover{border-color:var(--g);background:var(--gbg)}
  #tab-analisis .an-chip.on,[data-theme=dark] #tab-analisis .an-chip.on{background:var(--gbg);border:1.5px solid var(--g);color:var(--title);font-weight:700}
  #tab-analisis .an-more-btn{display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 16px;border:1px solid var(--line);border-radius:99px;background:transparent;color:var(--muted);font:600 .88rem 'Inter',system-ui,sans-serif;cursor:pointer;transition:border-color .2s,color .2s,background .2s}
  #tab-analisis .an-more-btn:hover,#tab-analisis .an-more-btn.act{border-color:var(--g);color:var(--title)}
  #tab-analisis .an-more-btn.act{background:var(--gbg)}

  #tab-analisis .an-fr{display:grid;grid-template-columns:minmax(150px,.75fr) minmax(150px,.75fr) 1px minmax(0,1.4fr) minmax(0,1.4fr) minmax(150px,.9fr);gap:16px;align-items:end}
  #tab-analisis .an-sepv{align-self:stretch;width:1px;background:var(--line)}
  #tab-analisis .an-fld{min-width:0}
  #tab-analisis .an-fld label{display:block;margin:0 0 6px;font-size:.88rem;font-weight:700;color:var(--text)}
  #tab-analisis .an-in{position:relative}
  #tab-analisis .an-in>svg{position:absolute;left:13px;top:50%;transform:translateY(-50%);width:18px;height:18px;color:var(--text);pointer-events:none}
  #tab-analisis .an-in input{height:44px;padding:0 12px 0 40px;border-radius:10px;font-size:.92rem}
  #tab-analisis .an-fld select{height:44px;padding:0 12px;border-radius:10px;font-size:.92rem}
  [data-theme=dark] #tab-analisis input[type=date]{color-scheme:dark}
  #tab-analisis .an-more{display:none;margin-top:16px;padding-top:16px;border-top:1px dashed var(--line)}
  #tab-analisis .an-more.open{display:grid;grid-template-columns:minmax(150px,260px)}

  #tab-analisis .an-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:16px}
  #tab-analisis .an-k{display:flex;align-items:center;gap:16px;min-width:0;padding:18px 22px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}
  #tab-analisis .an-ki{flex:none;width:56px;height:56px;border-radius:50%;background:var(--gbg);color:var(--g);display:grid;place-items:center}
  #tab-analisis .an-k.warn .an-ki{background:var(--amberbg);color:#F59E0B}
  #tab-analisis .an-k b{display:block;font-size:1.7rem;font-weight:800;line-height:1.1;color:var(--title);overflow-wrap:anywhere}
  #tab-analisis .an-k small{display:block;margin-top:3px;font-size:.92rem;font-weight:500;color:var(--muted);text-transform:none;letter-spacing:0}

  #tab-analisis .an-main{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:16px;align-items:start}
  #tab-analisis .an-main .card{margin-bottom:0}
  #tab-analisis .an-ch{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
  #tab-analisis .an-ttl{display:flex;align-items:center;gap:10px;margin:0;font-size:1.15rem;font-weight:800;color:var(--title)}
  #tab-analisis .an-ttl svg{color:var(--g);flex:none}
  #tab-analisis .an-ctl{display:flex;gap:8px;align-items:center}
  #tab-analisis .an-ctl select{width:auto;height:36px;padding:0 10px;border-radius:10px;font-size:.84rem}

  #tab-analisis .an-cw{display:flex;align-items:flex-start;gap:8px}
  #tab-analisis .an-y{flex:none;position:relative;width:38px;height:240px}
  #tab-analisis .an-y span{position:absolute;right:6px;transform:translateY(50%);font-size:.78rem;color:var(--muted);line-height:1}
  #tab-analisis .an-sc{flex:1;min-width:0;overflow-x:auto;padding-bottom:4px}
  #tab-analisis .an-area{position:relative;height:240px;border-left:1px solid var(--line);border-bottom:1px solid var(--line)}
  #tab-analisis .an-gl{position:absolute;left:0;right:0;height:0;border-top:1px solid var(--line);opacity:.7}
  #tab-analisis .an-bars{position:absolute;inset:0;display:flex;align-items:flex-end;gap:4px;padding:0 6px}
  #tab-analisis .an-c{flex:1 1 0;min-width:0;height:100%;display:flex;align-items:flex-end}
  #tab-analisis .an-br{width:100%;min-height:2px;background:var(--g);border-radius:3px 3px 0 0;transition:height .5s var(--ease),background .2s}
  #tab-analisis .an-c:hover .an-br{background:var(--gd)}
  [data-theme=dark] #tab-analisis .an-br{background:#22a04c}
  [data-theme=dark] #tab-analisis .an-c:hover .an-br{background:#34c463}
  #tab-analisis .an-xl{display:flex;gap:4px;padding:8px 6px 0}
  #tab-analisis .an-xl span{flex:1 1 0;min-width:0;display:flex;justify-content:center;font-size:.78rem;color:var(--muted)}
  #tab-analisis .an-xl i{font-style:normal;white-space:nowrap;flex:none}
  #tab-analisis .an-empty{width:100%;color:var(--muted);padding:70px 10px!important}

  #tab-analisis .an-seg{display:flex;gap:4px;padding:4px;margin-bottom:16px;background:var(--gbg);border-radius:12px}
  #tab-analisis .an-seg button{flex:1;height:38px;padding:0 8px;border:0;border-radius:9px;background:transparent;color:var(--muted);font:700 .88rem 'Inter',system-ui,sans-serif;cursor:pointer;transition:background .2s,color .2s}
  #tab-analisis .an-seg button:hover{color:var(--title)}
  #tab-analisis .an-seg button.on{background:var(--card);color:var(--title);box-shadow:var(--shadow)}
  #tab-analisis .an-view[hidden]{display:none}
  #tab-analisis .an-res .tw{border:0;border-radius:10px;max-height:430px;overflow:auto}
  #tab-analisis .an-res table{font-size:.9rem}
  #tab-analisis .an-res th{position:sticky;top:0;z-index:1;background:var(--gbg);color:var(--title);font-size:.88rem;font-weight:700;padding:11px 14px;white-space:nowrap;border-bottom:0}
  #tab-analisis .an-res td{padding:11px 14px;border-bottom:1px solid var(--line);white-space:nowrap}
  #tab-analisis .an-res th:first-child{border-radius:10px 0 0 10px}
  #tab-analisis .an-res th:last-child{border-radius:0 10px 10px 0}
  #tab-analisis .an-res th:nth-child(n+3),#tab-analisis .an-res td:nth-child(n+3){text-align:right}
  #tab-analisis .an-res td:first-child{white-space:normal;min-width:150px}
  #tab-analisis .an-res td.an-prods{white-space:normal;min-width:190px;font-size:.78rem;line-height:1.4;text-align:left}
  #tab-analisis .an-res th:nth-child(2){text-align:left}
  #tab-analisis .an-res td.empty{text-align:center}
  #tab-analisis .an-res .an-inline{margin:0 8px 0 0;height:7px}
  #tab-analisis .an-res .count{font-size:.8rem}
  #tab-analisis .an-hint{color:var(--muted);font-size:.78rem;margin:10px 0 0}

  @media(max-width:1100px){
    #tab-analisis .an-main{grid-template-columns:minmax(0,1fr)}
    #tab-analisis .an-fr{grid-template-columns:repeat(2,minmax(0,1fr))}
    #tab-analisis .an-sepv{display:none}
  }
  @media(max-width:900px){
    #tab-analisis .an-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
    #tab-analisis .an-acts{width:100%}
    #tab-analisis .an-head .btn{flex:1;justify-content:center;padding:0 12px}
  }
  @media(max-width:600px){
    #tab-analisis .an-fr{grid-template-columns:minmax(0,1fr)}
    #tab-analisis .an-k{padding:14px 16px;gap:12px}
    #tab-analisis .an-ki{width:46px;height:46px}
    #tab-analisis .an-k b{font-size:1.35rem}
    #tab-analisis .an-more-btn{margin-left:auto}
  }
  @media(max-width:420px){#tab-analisis .an-kpis{grid-template-columns:minmax(0,1fr)}}
  `;
  document.head.appendChild(st);

  /* ---------- pestaña + panel ---------- */
  const nav = document.querySelector('nav.tabs');
  const btn = document.createElement('button');
  btn.className = 'tab'; btn.dataset.tab = 'analisis'; btn.innerHTML = ic(P.chart, 20) + '<span class="tl">Análisis</span>';
  nav.appendChild(btn);
  btn.onclick = () => {
    document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === btn));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-analisis'));
    render();
  };

  const panel = document.createElement('div');
  panel.id = 'tab-analisis'; panel.className = 'panel';
  panel.innerHTML = `
  <section class="ph-asig an-head">
    <div class="ph-ico">${ic(P.chart, 34)}</div>
    <div class="ph-txt"><h2>Análisis de consumo</h2><p>Consulta las asignaciones, importes y movimientos del personal.</p></div>
    <div class="row an-acts">
      <button type="button" class="btn btn-outg" id="anLimpiar">${ic(P.refresh, 20)}Limpiar filtros</button>
      <button type="button" class="btn btn-new" id="anExcel">${ic(P.sheet, 22)}Exportar Excel</button>
    </div>
  </section>

  <div class="card an-filt">
    <div class="an-top">
      <div class="an-chips" id="anChips">
        <button type="button" class="an-chip" data-p="hoy">Hoy</button><button type="button" class="an-chip" data-p="ayer">Ayer</button>
        <button type="button" class="an-chip" data-p="semana">Esta semana</button><button type="button" class="an-chip" data-p="7d">Últimos 7 días</button>
        <button type="button" class="an-chip" data-p="mes">Este mes</button><button type="button" class="an-chip" data-p="30d">Últimos 30 días</button>
        <button type="button" class="an-chip" data-p="anio">Este año</button><button type="button" class="an-chip" data-p="todo">Todo</button>
      </div>
      <button type="button" class="an-more-btn" id="anMoreBtn" aria-expanded="false" aria-controls="anMore">${ic(P.sliders, 18)}Más filtros</button>
    </div>
    <div class="an-fr">
      <div class="an-fld"><label for="anDesde">Desde</label><div class="an-in">${ic(P.cal, 18)}<input type="date" id="anDesde"></div></div>
      <div class="an-fld"><label for="anHasta">Hasta</label><div class="an-in">${ic(P.cal, 18)}<input type="date" id="anHasta"></div></div>
      <div class="an-sepv" aria-hidden="true"></div>
      <div class="an-fld"><label for="anProd">Producto</label><div class="an-in">${ic(P.search, 18)}<input id="anProd" list="anProdList" placeholder="Buscar producto..." autocomplete="off"><datalist id="anProdList"></datalist></div></div>
      <div class="an-fld"><label for="anEmp">Empleado</label><div class="an-in">${ic(P.search, 18)}<input id="anEmp" placeholder="Buscar empleado..." autocomplete="off"></div></div>
      <div class="an-fld"><label for="anCargo">Cargo</label><select id="anCargo"><option value="">Todos</option></select></div>
    </div>
    <div class="an-more" id="anMore">
      <div class="an-fld"><label for="anEstatus">Estatus</label><select id="anEstatus"><option value="">Todos</option><option value="pend">Pendiente</option><option value="par">Parcial</option><option value="liq">Liquidado</option></select></div>
    </div>
  </div>

  <section class="an-kpis" id="anKpis"></section>

  <div class="an-main">
    <div class="card">
      <div class="an-ch">
        <h3 class="an-ttl">${ic(P.col, 22)}<span id="anSerieTit">Asignaciones por día</span></h3>
        <div class="an-ctl">
          <label class="an-sr" for="anGran">Agrupar por</label>
          <select id="anGran"><option value="dia">Día</option><option value="semana">Semana</option><option value="mes">Mes</option><option value="anio">Año</option></select>
          <label class="an-sr" for="anMetrica">Métrica</label>
          <select id="anMetrica"><option value="uni">Unidades</option><option value="monto">Monto ($)</option></select>
        </div>
      </div>
      <div class="an-cw" id="anChart"></div>
    </div>

    <div class="card an-res">
      <div class="an-seg" id="anSeg" role="tablist">
        <button type="button" role="tab" class="on" aria-selected="true" data-v="prod">Productos más movidos</button>
        <button type="button" role="tab" aria-selected="false" data-v="emp">Quién se lo llevó</button>
      </div>
      <div class="an-view" data-view="prod">
        <div class="an-ch"><h3 class="an-ttl">${ic(P.trophy, 22)}Productos más movidos</h3><span class="count" id="anCntProd" title="Productos distintos">0</span></div>
        <div class="tw"><table><thead><tr><th>Producto</th><th>Código</th><th>Unid.</th><th>Monto</th><th>Empleados</th></tr></thead><tbody id="anTblProd"></tbody></table></div>
        <p class="an-hint">Haz clic en una fila para filtrar por ese producto.</p>
      </div>
      <div class="an-view" data-view="emp" hidden>
        <div class="an-ch"><h3 class="an-ttl">${ic(P.users, 22)}Quién se lo llevó</h3><span class="count" id="anCntEmp" title="Empleados">0</span></div>
        <div class="tw"><table><thead><tr><th>Empleado</th><th>Producto(s)</th><th>Unid.</th><th>Monto</th><th>Última vez</th></tr></thead><tbody id="anTblEmp"></tbody></table></div>
        <p class="an-hint">Haz clic en una fila para filtrar por ese empleado.</p>
      </div>
    </div>
  </div>`;
  document.querySelector('main').appendChild(panel);

  /* ---------- rangos rápidos ---------- */
  function preset(p) {
    const t = new Date(), h = iso(t); let d = h, gr = 'dia';
    const back = n => { const x = new Date(t); x.setDate(x.getDate() - n); return iso(x); };
    if (p === 'ayer') d = back(1);
    else if (p === 'semana') { const x = new Date(t); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); d = iso(x); }
    else if (p === '7d') d = back(6);
    else if (p === 'mes') d = h.slice(0, 8) + '01';
    else if (p === '30d') d = back(29);
    else if (p === 'anio') { d = h.slice(0, 4) + '-01-01'; gr = 'mes'; }
    else if (p === 'todo') { g('anDesde').value = ''; g('anHasta').value = ''; g('anGran').value = 'mes'; return marcar(p); }
    g('anDesde').value = d; g('anHasta').value = p === 'ayer' ? d : h; g('anGran').value = gr; marcar(p);
  }
  function marcar(p) { document.querySelectorAll('.an-chip').forEach(c => c.classList.toggle('on', c.dataset.p === p)); }

  /* ---------- datos ---------- */
  function filtrar(ov) {
    const d = ov ? ov.d : g('anDesde').value, h = ov ? ov.h : g('anHasta').value, p = norm(g('anProd').value), e = norm(g('anEmp').value),
      c = g('anCargo').value, s = g('anEstatus').value;
    const cargo = new Map(window.empleados.map(x => [String(x.cedula), x.cargo]));
    const out = [];
    window.descuentos.forEach(it => {
      const f = fechaISO(it.fecha); if (!f) return;
      if ((d && f < d) || (h && f > h)) return;
      const desc = it.descripcionArticulo || parseProducto(it.producto).desc;
      let cod = it.codigoArticulo; if (!cod || cod === 'S/C') cod = buscarCodigo(desc);
      if (p && !norm(desc + ' ' + cod).includes(p)) return;
      if (e && !norm(it.nombreEmpleado + ' ' + it.cedula).includes(e)) return;
      const cg = cargo.get(String(it.cedula)) || 'N/D';
      if (c && cg !== c) return;
      const est = num(it.saldoPendiente) <= .01 ? 'liq' : num(it.abonado) > .01 ? 'par' : 'pend';
      if (s && est !== s) return;
      out.push({ f, est, abon: num(it.abonado), desc, cod, cant: parseInt(it.cantidad) || 1, monto: num(it.totalADeber), saldo: num(it.saldoPendiente), ced: String(it.cedula || '').trim(), nom: it.nombreEmpleado, cargo: cg });
    });
    return out;
  }
  function agrupar(rows, keyFn) {
    const m = new Map();
    rows.forEach(r => {
      const k = keyFn(r); let o = m.get(k);
      if (!o) { o = { k, uni: 0, monto: 0, emps: new Set(), ult: '', r }; m.set(k, o); }
      o.uni += r.cant; o.monto += r.monto; o.emps.add(r.ced); if (r.f > o.ult) o.ult = r.f;
    });
    return [...m.values()];
  }
  function bucket(f, gr) {
    if (gr === 'dia') return f; if (gr === 'mes') return f.slice(0, 7); if (gr === 'anio') return f.slice(0, 4);
    const [y, m, d] = f.split('-').map(Number), dt = new Date(y, m - 1, d); dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); return iso(dt);
  }
  function etiqueta(k, gr) {
    if (gr === 'dia') return k.slice(8) + '/' + k.slice(5, 7);
    if (gr === 'semana') return 'S ' + k.slice(8) + '/' + k.slice(5, 7);
    if (gr === 'mes') return k.slice(5) + '/' + k.slice(2, 4);
    return k;
  }

  /* ---------- render ---------- */
  let cache = { emp: [], prod: [], serie: [] };
  function render() {
    if (!g('tab-analisis').classList.contains('active')) return;
    // listas dinámicas
    const cargos = [...new Set(window.empleados.map(e => e.cargo))].sort(), cs = g('anCargo'), cv = cs.value;
    if (cs.options.length !== cargos.length + 1) { cs.innerHTML = '<option value="">Todos</option>' + cargos.map(c => '<option>' + esc(c) + '</option>').join(''); cs.value = cv; }
    const dl = g('anProdList'), nombres = [...new Set(window.descuentos.map(d => d.descripcionArticulo || parseProducto(d.producto).desc))].sort();
    if (dl.options.length !== nombres.length) dl.innerHTML = nombres.map(n => '<option value="' + esc(n) + '">').join('');

    const rows = filtrar(), gr = g('anGran').value, met = g('anMetrica').value;
    const uni = rows.reduce((a, r) => a + r.cant, 0), monto = rows.reduce((a, r) => a + r.monto, 0), saldo = rows.reduce((a, r) => a + r.saldo, 0);
    const nEmp = new Set(rows.map(r => r.ced)).size, nProd = new Set(rows.map(r => r.desc)).size;
    const kp = (p, l, v, w) => '<div class="an-k' + (w ? ' warn' : '') + '"><span class="an-ki">' + ic(p, 26) + '</span><div><b>' + v + '</b><small>' + l + '</small></div></div>';
    g('anKpis').innerHTML = kp(P.pkg, 'Unidades asignadas', uni) + kp(P.usd, 'Monto asignado', money(monto)) + kp(P.users, 'Empleados', nEmp) + kp(P.wallet, 'Por cobrar', money(saldo), true);

    // serie temporal
    const serie = agrupar(rows, r => bucket(r.f, gr)).sort((a, b) => a.k.localeCompare(b.k));
    const val = o => met === 'uni' ? o.uni : o.monto, mx = Math.max(1, ...serie.map(val));
    g('anSerieTit').textContent = 'Asignaciones por ' + ({ dia: 'día', semana: 'semana', mes: 'mes', anio: 'año' }[gr] || 'día');
    if (!serie.length) {
      g('anChart').innerHTML = '<div class="empty an-empty">Sin datos para este filtro.</div>';
    } else {
      const stp = niceStep(mx / 4, met === 'uni'), nt = Math.max(1, Math.ceil(mx / stp)), top = stp * nt;
      const fv = v => { const r = +v.toFixed(2); return Number.isInteger(r) ? String(r) : r.toFixed(2); };
      let yl = '', gl = '';
      for (let i = 0; i <= nt; i++) {
        const b = (i / nt * 100).toFixed(2);
        yl += '<span style="bottom:' + b + '%">' + fv(stp * i) + '</span>';
        if (i) gl += '<i class="an-gl" style="bottom:' + b + '%"></i>';
      }
      const sl = serie.length <= 12 ? 1 : Math.ceil(serie.length / 10);
      g('anChart').innerHTML = '<div class="an-y">' + yl + '</div><div class="an-sc"><div style="min-width:' + serie.length * 18 + 'px"><div class="an-area">' + gl +
        '<div class="an-bars">' + serie.map(o => '<div class="an-c" title="' + esc(o.k) + ': ' + o.uni + ' unid. · ' + money(o.monto) + '"><div class="an-br" style="height:' + (val(o) / top * 100).toFixed(2) + '%"></div></div>').join('') +
        '</div></div><div class="an-xl">' + serie.map((o, i) => '<span>' + (i % sl === 0 ? '<i>' + etiqueta(o.k, gr) + '</i>' : '') + '</span>').join('') + '</div></div></div>';
    }

    // empleados (con los productos que se llevó cada uno)
    const emp = agrupar(rows, r => r.ced).sort((a, b) => b.uni - a.uni), em = Math.max(1, ...emp.map(o => o.uni));
    const porEmp = new Map();
    rows.forEach(r => { let m = porEmp.get(r.ced); if (!m) porEmp.set(r.ced, m = new Map()); m.set(r.desc, (m.get(r.desc) || 0) + r.cant); });
    const lista = c => { const a = [...porEmp.get(c)].sort((x, y) => y[1] - x[1]); return a.slice(0, 4).map(([n, q]) => esc(n) + ' <b>×' + q + '</b>').join(' · ') + (a.length > 4 ? ' <small style="color:var(--muted)">+' + (a.length - 4) + ' más</small>' : ''); };
    g('anCntEmp').textContent = emp.length;
    g('anTblEmp').innerHTML = emp.length ? emp.slice(0, 100).map(o => '<tr class="an-click' + (g('anEmp').value.trim() === String(o.r.ced) ? ' an-fijo' : '') + '" data-emp="' + esc(o.r.ced) + '"><td><strong>' + esc(o.r.nom) + '</strong><br><small style="color:var(--muted)">' + esc(o.r.ced) + ' · ' + esc(o.r.cargo) + '</small></td><td class="an-prods">' + lista(o.r.ced) + '</td><td><strong>' + o.uni + '</strong></td><td>' + money(o.monto) + '</td><td>' + dmy(o.ult) + '</td></tr>').join('') : '<tr><td colspan="5" class="empty">Nadie coincide.</td></tr>';

    // productos
    const prod = agrupar(rows, r => r.desc.toLowerCase()).sort((a, b) => b.uni - a.uni), pm = Math.max(1, ...prod.map(o => o.uni));
    g('anCntProd').textContent = prod.length;
    g('anTblProd').innerHTML = prod.length ? prod.slice(0, 100).map(o => '<tr class="an-click' + (norm(g('anProd').value) === norm(o.r.desc) ? ' an-fijo' : '') + '" data-prod="' + esc(o.r.desc) + '"><td><strong>' + esc(o.r.desc) + '</strong></td><td><code>' + esc(o.r.cod) + '</code></td><td><span class="an-inline" style="width:' + Math.max(3, o.uni / pm * 56).toFixed(1) + 'px"></span><strong>' + o.uni + '</strong></td><td>' + money(o.monto) + '</td><td>' + o.emps.size + '</td></tr>').join('') : '<tr><td colspan="5" class="empty">Sin productos.</td></tr>';

    cache = { emp, prod, serie, gr };
  }

  /* ---------- eventos ---------- */
  let tm; const dif = () => { clearTimeout(tm); tm = setTimeout(render, 200); };
  ['anProd', 'anEmp'].forEach(id => g(id).addEventListener('input', dif));
  ['anDesde', 'anHasta'].forEach(id => g(id).addEventListener('change', () => { marcar(''); render(); }));
  ['anCargo', 'anEstatus', 'anGran', 'anMetrica'].forEach(id => g(id).addEventListener('change', render));
  g('anChips').addEventListener('click', e => { const b = e.target.closest('.an-chip'); if (b) { preset(b.dataset.p); render(); } });
  g('anLimpiar').onclick = () => { ['anProd', 'anEmp', 'anCargo', 'anEstatus'].forEach(i => g(i).value = ''); preset('mes'); syncMore(); render(); };
  g('anTblEmp').addEventListener('click', e => { const r = e.target.closest('tr[data-emp]'); if (r && g('anEmp').value.trim() !== r.dataset.emp) { g('anEmp').value = r.dataset.emp; render(); } });
  g('anTblProd').addEventListener('click', e => { const r = e.target.closest('tr[data-prod]'); if (r && norm(g('anProd').value) !== norm(r.dataset.prod)) { g('anProd').value = r.dataset.prod; render(); } });

  /* AN-REDISENO-2026: vistas intercambiables + "Más filtros" */
  function syncMore() {
    const act = !!g('anEstatus').value, box = g('anMore'), b = g('anMoreBtn');
    if (act) box.classList.add('open');
    b.classList.toggle('act', act);
    b.setAttribute('aria-expanded', box.classList.contains('open'));
  }
  g('anMoreBtn').addEventListener('click', () => {
    const box = g('anMore'); box.classList.toggle('open');
    g('anMoreBtn').setAttribute('aria-expanded', box.classList.contains('open'));
  });
  g('anEstatus').addEventListener('change', syncMore);
  g('anSeg').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    g('anSeg').querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
    panel.querySelectorAll('.an-view').forEach(v => { v.hidden = v.dataset.view !== b.dataset.v; });
  });

  g('anExcel').onclick = () => {
    if (typeof XLSX === 'undefined') return toast('Librería Excel no disponible', true);
    const rows = filtrar().sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'es') || a.f.localeCompare(b.f) || a.desc.localeCompare(b.desc, 'es'));
    if (!rows.length) return toast('No hay datos para exportar', true);
    const ET = { pend: 'Pendiente', par: 'Parcial', liq: 'Liquidado' }, sum = (l, f) => +l.reduce((a, r) => a + f(r), 0).toFixed(2);
    const wb = XLSX.utils.book_new();
    const add = (n, a, w, filtro) => {
      const ws = XLSX.utils.aoa_to_sheet(a); ws['!cols'] = w.map(x => ({ wch: x }));
      if (filtro) ws['!autofilter'] = { ref: filtro };
      XLSX.utils.book_append_sheet(wb, ws, n);
    };
    // 1) Detalle: una fila por producto que se llevó cada empleado
    add('Detalle', [['Fecha', 'Cédula', 'Empleado', 'Cargo', 'Código', 'Producto', 'Cantidad', 'Monto ($)', 'Abonado ($)', 'Saldo ($)', 'Estatus']]
      .concat(rows.map(r => [dmy(r.f), r.ced, r.nom, r.cargo, r.cod, r.desc, r.cant, +r.monto.toFixed(2), +r.abon.toFixed(2), +r.saldo.toFixed(2), ET[r.est]]))
      .concat([['', '', '', '', '', 'TOTAL', sum(rows, r => r.cant), sum(rows, r => r.monto), sum(rows, r => r.abon), sum(rows, r => r.saldo), '']]),
      [11, 12, 34, 22, 16, 40, 10, 11, 12, 11, 12], 'A1:K' + (rows.length + 1));
    // 2) Por empleado: todo lo que se llevó, en una sola celda
    const emp = agrupar(rows, r => r.ced).sort((a, b) => String(a.r.nom).localeCompare(String(b.r.nom), 'es'));
    const pe = new Map(); rows.forEach(r => { let m = pe.get(r.ced); if (!m) pe.set(r.ced, m = new Map()); m.set(r.desc, (m.get(r.desc) || 0) + r.cant); });
    add('Por empleado', [['Cédula', 'Empleado', 'Cargo', 'Productos que se llevó', 'Unidades', 'Monto ($)', 'Última vez']]
      .concat(emp.map(o => [o.r.ced, o.r.nom, o.r.cargo, [...pe.get(o.r.ced)].map(([n, q]) => n + ' (x' + q + ')').join('; '), o.uni, +o.monto.toFixed(2), dmy(o.ult)])),
      [12, 34, 22, 70, 10, 11, 12], 'A1:G' + (emp.length + 1));
    // 3) Por producto: quién se lo llevó
    const pp = new Map(); rows.forEach(r => { const k = r.desc.toLowerCase(); let m = pp.get(k); if (!m) pp.set(k, m = new Map()); m.set(r.nom, (m.get(r.nom) || 0) + r.cant); });
    const prod = agrupar(rows, r => r.desc.toLowerCase()).sort((a, b) => b.uni - a.uni);
    add('Por producto', [['Producto', 'Código', 'Unidades', 'Monto ($)', 'Empleados', 'Quién se lo llevó']]
      .concat(prod.map(o => [o.r.desc, o.r.cod, o.uni, +o.monto.toFixed(2), o.emps.size, [...pp.get(o.r.desc.toLowerCase())].map(([n, q]) => n + ' (x' + q + ')').join('; ')])),
      [40, 16, 10, 11, 10, 80], 'A1:F' + (prod.length + 1));
    // 4) Evolución
    const gr = g('anGran').value;
    add('Evolución', [['Periodo', 'Unidades', 'Monto ($)']].concat(agrupar(rows, r => bucket(r.f, gr)).sort((a, b) => a.k.localeCompare(b.k)).map(o => [etiqueta(o.k, gr), o.uni, +o.monto.toFixed(2)])), [14, 10, 11]);
    // 5) Filtros usados
    add('Filtros', [['Filtro', 'Valor'], ['Desde', dmy(g('anDesde').value) || 'Todo'], ['Hasta', dmy(g('anHasta').value) || 'Todo'], ['Producto', g('anProd').value || 'Todos'], ['Empleado', g('anEmp').value || 'Todos'],
    ['Cargo', g('anCargo').value || 'Todos'], ['Estatus', ET[g('anEstatus').value] || 'Todos'], ['Generado', new Date().toLocaleString('es-VE')]], [14, 40]);
    XLSX.writeFile(wb, 'analisis_descuentos_' + iso(new Date()) + '.xlsx');
  };

  /* ---------- engancharse al refresco del módulo ---------- */
  const orig = window.actualizarContadoresYTablas;
  if (typeof orig === 'function') window.actualizarContadoresYTablas = function () { orig.apply(this, arguments); render(); };
  preset('mes');
})();