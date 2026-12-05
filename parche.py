#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
parche.py - Rediseño de la pestaña ANÁLISIS (Descuentos a Empleados)

Uso (en la carpeta donde está analisis.js):
    python parche.py                 -> parchea ./analisis.js
    python parche.py ruta/analisis.js

- Hace copia de seguridad: analisis.js.bak
- Es idempotente (si ya se aplicó, no hace nada)
- Es atómico: si algún ancla no coincide, NO escribe nada.
- Conserva IDs, filtros, cálculos, Supabase/datos, exportación Excel, i18n y modo oscuro.
- descuentos.html no necesita cambios.
"""
import sys, shutil, subprocess
from pathlib import Path

MARK = "/* AN-REDISENO-2026 */"

# ---------------------------------------------------------------- iconos / helpers JS
JS_HELPERS = r"""/* AN-REDISENO-2026 */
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

  """

# ---------------------------------------------------------------- CSS nuevo (solo #tab-analisis)
CSS = r"""
  /* ===== AN-REDISENO-2026 ===== */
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
"""

# ---------------------------------------------------------------- HTML del panel (template literal JS)
PANEL = r"""panel.innerHTML = `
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
  """

# ---------------------------------------------------------------- render: KPIs (reemplaza delta/prev/kp)
KPIS = r"""const kp = (p, l, v, w) => '<div class="an-k' + (w ? ' warn' : '') + '"><span class="an-ki">' + ic(p, 26) + '</span><div><b>' + v + '</b><small>' + l + '</small></div></div>';
    g('anKpis').innerHTML = kp(P.pkg, 'Unidades asignadas', uni) + kp(P.usd, 'Monto asignado', money(monto)) + kp(P.users, 'Empleados', nEmp) + kp(P.wallet, 'Por cobrar', money(saldo), true);

    """

# ---------------------------------------------------------------- render: gráfico (reemplaza título + chart + mapa semanal)
CHART = r"""g('anSerieTit').textContent = 'Asignaciones por ' + ({ dia: 'día', semana: 'semana', mes: 'mes', anio: 'año' }[gr] || 'día');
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

    """

# ---------------------------------------------------------------- eventos nuevos (selector de vistas + "Más filtros")
EVENTS = r"""/* AN-REDISENO-2026: vistas intercambiables + "Más filtros" */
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

  """


def between(s, start, end, new, label):
    i = s.find(start)
    if i < 0:
        raise SystemExit("[X] No encontré el ancla de inicio: %s" % label)
    j = s.find(end, i + len(start))
    if j < 0:
        raise SystemExit("[X] No encontré el ancla de fin: %s" % label)
    return s[:i] + new + s[j:]


def rep(s, old, new, label):
    n = s.count(old)
    if n != 1:
        raise SystemExit("[X] Ancla '%s' encontrada %d veces (se esperaba 1). No se modificó nada." % (label, n))
    return s.replace(old, new)


def main():
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "analisis.js")
    if not path.exists():
        raise SystemExit("[X] No existe %s. Ejecuta el script en la carpeta de analisis.js o pasa la ruta." % path)
    src = path.read_text(encoding="utf-8")
    if MARK in src:
        print("[=] El parche ya estaba aplicado. No se hizo nada.")
        return

    s = src
    # 1) iconos + helpers (antes de los estilos)
    s = rep(s, "/* ---------- estilos ---------- */", JS_HELPERS + "/* ---------- estilos ---------- */", "estilos")
    # 2) CSS nuevo
    s = rep(s, "document.head.appendChild(st);", "st.textContent += `" + CSS.lstrip("\n").rstrip().rstrip("`;").rstrip() + "\n  `;\n  document.head.appendChild(st);", "head.appendChild(st)")
    # 3) botón de la barra lateral con icono Lucide
    s = rep(s, "btn.textContent = '📊 Análisis';", "btn.innerHTML = ic(P.chart, 20) + '<span class=\"tl\">Análisis</span>';", "btn texto")
    # 4) HTML del panel
    s = between(s, "panel.innerHTML = `", "document.querySelector('main').appendChild(panel);", PANEL, "panel.innerHTML")
    # 5) KPIs (4 tarjetas, sin deltas)
    s = between(s, "let prev = null;", "// serie temporal", KPIS, "bloque KPIs")
    # 6) gráfico + se retira el mapa por día de la semana
    s = between(s, "g('anSerieTit').textContent", "// empleados (con los productos", CHART, "bloque gráfico")
    # 7) barra proporcional antes del número en "Productos más movidos"
    s = rep(s,
            "<strong>' + o.uni + '</strong><span class=\"an-inline\" style=\"width:' + (o.uni / pm * 60) + 'px\"></span>",
            "<span class=\"an-inline\" style=\"width:' + Math.max(3, o.uni / pm * 56).toFixed(1) + 'px\"></span><strong>' + o.uni + '</strong>",
            "barra producto")
    # 8) limpiar filtros también cierra/actualiza "Más filtros"
    s = rep(s, "preset('mes'); render(); };", "preset('mes'); syncMore(); render(); };", "limpiar")
    # 9) eventos nuevos
    s = rep(s, "g('anExcel').onclick = () => {", EVENTS + "g('anExcel').onclick = () => {", "excel onclick")

    bak = path.with_suffix(path.suffix + ".bak")
    shutil.copy2(path, bak)
    path.write_text(s, encoding="utf-8")
    print("[OK] Parche aplicado a %s (copia en %s)" % (path, bak))

    # validación de sintaxis si hay Node
    try:
        r = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
        if r.returncode == 0:
            print("[OK] Sintaxis JS válida (node --check)")
        else:
            print("[!] node --check reportó errores, restaurando copia:\n" + r.stderr)
            shutil.copy2(bak, path)
    except FileNotFoundError:
        print("[i] Node no está instalado: no se validó la sintaxis. Revisa la consola del navegador.")


if __name__ == "__main__":
    main()