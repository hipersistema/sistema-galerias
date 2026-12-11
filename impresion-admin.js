/* GALERIA — MVP: autorización y rechazo de solicitudes de habladores. */
(() => {
  'use strict';
  if (window.__hgImpresionAdmin) return;
  window.__hgImpresionAdmin = true;
  const panelBar = document.querySelector('.tb-right');
  const bar = panelBar || document.querySelector('#app .header-tools');
  const consultaApp = panelBar ? null : document.getElementById('app');
  const db = panelBar ? (typeof supabaseClient !== 'undefined' ? supabaseClient : window.supabaseClient) : (typeof sb !== 'undefined' ? sb : null);
  if (!db || !bar) return;
  const css = document.createElement('style');
  css.textContent = `
  #hgPrintBell{position:relative;flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:12px;background:transparent;color:var(--tx);cursor:pointer} #hgPrintBell svg{width:23px;height:23px} #hgPrintBell:hover{background:var(--soft,var(--fill))} #hgPrintBell[hidden],#hgPrintCount[hidden]{display:none!important}
  #hgPrintCount{position:absolute;right:-3px;top:-3px;background:#dc2626;color:white;border-radius:999px;min-width:19px;height:19px;padding:0 4px;display:grid;place-items:center;font:700 11px Inter,system-ui,sans-serif;border:2px solid var(--surface,var(--card));box-sizing:content-box}
  #hgPrintBell.attention{color:#dc2626} #hgPrintBell.attention svg{animation:hgPrintShake 1.3s ease-in-out infinite;transform-origin:50% 10%}
  @keyframes hgPrintShake{0%,55%,100%{transform:none}10%,30%{transform:rotate(-16deg)}20%,40%{transform:rotate(16deg)}}
  #hgPrintDialog{width:min(680px,calc(100% - 24px));max-height:85dvh;overflow:auto;border:1px solid var(--line);border-radius:20px;padding:22px;background:var(--surface,var(--card));color:var(--tx);box-shadow:0 20px 70px #0005;font-family:inherit}
  #hgPrintDialog::backdrop{background:#08140e99;backdrop-filter:blur(4px)}
  #hgPrintDialog h2{font-size:21px;margin:0;letter-spacing:-.025em} #hgPrintDialog h3{font-size:16px;margin:18px 0 10px}
  #hgPrintDialog .hp-head,#hgPrintDialog .hp-actions,#hgPrintDialog .hp-line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  #hgPrintDialog .hp-sub{color:var(--mu,var(--mut));font-size:13px;line-height:1.5;margin:7px 0} #hgPrintDialog .hp-card{border:1px solid var(--line);border-radius:14px;padding:14px;margin:10px 0;overflow-wrap:anywhere}
  #hgPrintDialog .hp-card.hp-new{border-color:#e9a94e} #hgPrintDialog .hp-state{font-size:12px;font-weight:700;color:var(--g5,var(--ac))} body.dark-mode #hgPrintDialog .hp-state{color:#86efac}
  #hgPrintDialog .hp-new .hp-state{color:#b45309} body.dark-mode #hgPrintDialog .hp-new .hp-state{color:#fbbf24}
  #hgPrintDialog .hp-metrics{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0} #hgPrintDialog .hp-metrics div{background:var(--soft,var(--fill));padding:10px;border-radius:10px} #hgPrintDialog .hp-metrics b{display:block;font-size:24px;font-variant-numeric:tabular-nums}
  #hgPrintDialog button{font:600 14px Inter,system-ui,sans-serif;cursor:pointer;border:0;border-radius:10px;padding:11px 14px;min-height:44px;background:var(--soft,var(--fill));color:var(--tx)} #hgPrintDialog button.hp-primary{background:#16763b;color:white} #hgPrintDialog button[hidden]{display:none!important} #hgPrintDialog button:disabled{opacity:.5;cursor:not-allowed}
  #hgPrintDialog .hp-detail{border-top:1px solid var(--line);margin-top:12px;padding-top:8px} #hgPrintDialog .hp-product{border-bottom:1px solid var(--line);padding:8px 0;font-size:14px} #hgPrintDialog .hp-error{color:#b91c1c;font-weight:600} body.dark-mode #hgPrintDialog .hp-error{color:#fca5a5}
  #hgPrintDialog .hp-footer{justify-content:flex-end;position:sticky;bottom:-22px;background:var(--surface,var(--card));padding:12px 0;border-top:1px solid var(--line)}
  #hgPrintDialog .hp-review-table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0;font-size:13px}
  #hgPrintDialog .hp-review-table th{color:var(--mu,var(--mut));font-weight:600;text-align:left;padding:8px 3px}
  #hgPrintDialog .hp-review-table td{padding:10px 3px;border-bottom:1px solid var(--line);vertical-align:middle;overflow-wrap:anywhere}
  #hgPrintDialog .hp-review-table th:nth-child(2),#hgPrintDialog .hp-review-table td:nth-child(2){width:76px;text-align:right}
  #hgPrintDialog .hp-review-table th:last-child,#hgPrintDialog .hp-review-table td:last-child{width:98px;text-align:center}
  #hgPrintDialog .hp-qty{display:inline-flex;align-items:center;width:80px;min-height:44px;border:1px solid #d6ddd8;border-radius:999px;background:white;color:#10201a;padding:2px 4px 2px 8px}
  #hgPrintDialog .hp-qty input{appearance:textfield;-moz-appearance:textfield;width:38px;min-width:0;min-height:0;border:0!important;background:white!important;color:#10201a!important;font:700 15px/1.2 inherit;font-size:15px;font-weight:700;padding:4px;text-align:center;box-shadow:none}
  #hgPrintDialog .hp-qty input::-webkit-inner-spin-button,#hgPrintDialog .hp-qty input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
  #hgPrintDialog .hp-arrows{display:flex;flex-direction:column;flex:1}
  #hgPrintDialog .hp-arrows button{padding:0;min-height:22px;line-height:1;border:0;border-radius:6px;background:white;color:#52655a;font-size:12px}
  #hgPrintDialog .hp-review-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px}
  #hgPrintDialog button.hp-reject{color:#b42318;border:1px solid #b42318;background:transparent} body.dark-mode #hgPrintDialog button.hp-reject{color:#fca5a5;border-color:#fca5a5}
  #hgPrintDialog .hp-mix{display:flex;align-items:center;gap:7px;font-size:13px;margin:10px 0} #hgPrintDialog .hp-mix input{width:18px;height:18px;min-height:0;accent-color:#237a38;padding:0}
  #hgPrintDialog .hp-reason{width:100%;min-height:44px;resize:vertical;border:1px solid var(--line);background:var(--surface,var(--card));color:var(--tx);border-radius:10px;padding:10px;font:inherit}
  #hgPrintDialog .hp-review-note{font-size:13px;color:var(--mu,var(--mut));margin:8px 0}
  @media(max-width:420px){#hgPrintDialog{padding:13px;width:calc(100% - 16px)}#hgPrintDialog .hp-card{padding:10px}#hgPrintDialog .hp-review-table th:last-child,#hgPrintDialog .hp-review-table td:last-child{width:86px}#hgPrintDialog .hp-review-table th:nth-child(2),#hgPrintDialog .hp-review-table td:nth-child(2){width:62px}}
  @media(prefers-reduced-motion:reduce){#hgPrintBell.attention svg{animation:none}}
  `;
  css.textContent += `
    .hg-center-icons{display:flex;align-items:center;gap:3px;flex:none}
    .hg-center-icons .hg-center-button{position:relative;display:grid;place-items:center;flex:none;width:40px;height:44px;padding:0;border:0;border-radius:12px;background:transparent;color:var(--tx);cursor:pointer}
    .hg-center-icons .hg-center-button svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
    .hg-center-icons [hidden]{display:none!important}
    .hg-center-icons .hg-center-button:hover{background:var(--soft,var(--fill))}
    #hgNoticeDialog,#hgTransferDialog{width:min(480px,calc(100% - 24px));max-height:85dvh;overflow:auto;border:1px solid var(--line);border-radius:20px;padding:20px;background:var(--surface,var(--card));color:var(--tx);box-shadow:0 20px 70px #0005;font-family:inherit}
    #hgNoticeDialog::backdrop,#hgTransferDialog::backdrop{background:#08140e99;backdrop-filter:blur(4px)}
    .hg-center-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}
    .hg-center-head h2{margin:0;font-size:20px;letter-spacing:-.025em}
    .hg-center-actions{display:flex;align-items:center;gap:6px;flex:none}
    .hg-center-actions button,#hgPrintDialog #hpRefresh,#hgPrintDialog #hpClose{display:grid;place-items:center;width:40px;height:44px;min-height:44px;border:0;padding:0;border-radius:12px;background:var(--soft,var(--fill));color:var(--tx);cursor:pointer}
    .hg-center-actions svg,#hpRefresh svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    #hpRefresh[aria-busy="true"] svg,#hgNoticeRefresh[aria-busy="true"] svg{animation:hgRefreshSpin .8s linear infinite}
    @keyframes hgRefreshSpin{to{transform:rotate(360deg)}}
    .hg-notice-row{display:flex;gap:10px;align-items:flex-start;background:var(--soft,var(--fill));padding:12px;border-radius:12px;margin:8px 0;font-size:14px;line-height:1.5;overflow-wrap:anywhere}
    .hg-notice-row svg{width:19px;height:19px;flex:none;fill:none;stroke:#b45309;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;margin-top:1px}
    .hg-center-muted{font-size:13px;line-height:1.5;color:var(--mu,var(--mut))}
    #hgPrintDialog #hpStatus:empty,#hgPrintDialog #hpIntro:empty{display:none}
    #hgPrintDialog .hp-head{flex-wrap:nowrap;align-items:center}
    #hgPrintDialog .hp-head h2{min-width:0;font-size:clamp(16px,4.7vw,21px)}
    #hgPrintDialog .hp-head .hp-actions{flex-wrap:nowrap;gap:5px;flex:none}
    @media(max-width:480px){#app .hg-center-icons{gap:0}#app .hg-center-icons .hg-center-button,#app .hg-center-icons #hgPrintBell{width:32px;height:44px}#app .hg-center-icons .hg-center-button svg,#app .hg-center-icons #hgPrintBell svg{width:20px;height:20px}#hgPrintDialog .hp-head #hpCreate{padding:7px 8px;font-size:12px}#hgPrintDialog #hpRefresh,#hgPrintDialog #hpClose{width:34px}}
    @media(max-width:360px){#app .hg-center-icons .hg-center-button,#app .hg-center-icons #hgPrintBell{width:27px}#app .hg-center-icons .hg-center-button svg,#app .hg-center-icons #hgPrintBell svg{width:18px;height:18px}}
    @media(prefers-reduced-motion:reduce){#hpRefresh[aria-busy="true"] svg,#hgNoticeRefresh[aria-busy="true"] svg{animation:none}}
  `;
  document.head.append(css);
  const bell = document.createElement('button');
  bell.type='button'; bell.id='hgPrintBell'; bell.className='icon-btn'; bell.hidden=true; bell.setAttribute('data-no-i18n',''); bell.setAttribute('aria-haspopup','dialog');
  bell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span id="hgPrintCount" hidden></span>';
  const anchor=panelBar ? document.getElementById('btnTheme') : document.getElementById('roleTag');
  const svg=(body)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
  const refreshIcon=svg('<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>');
  const ticketIcon=svg('<path d="M4 8h16a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4v-1a2 2 0 0 1 2-2Z"/><path d="m4 8 3-5 12 4M15 8v2m0 2v2m0 2v2"/>');
  const transferIcon=svg('<path d="M3 8h18m-5-5 5 5-5 5M21 16H3m5-5-5 5 5 5"/>');
  const alertIcon=svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5m0 4h.01"/>');
  const iconGroup=document.createElement('div');iconGroup.className='hg-center-icons';iconGroup.setAttribute('data-no-i18n','');
  function centerButton(id,markup){const b=document.createElement('button');b.type='button';b.id=id;b.className='hg-center-button';b.hidden=true;b.setAttribute('aria-haspopup','dialog');b.innerHTML=markup;return b;}
  const tickets=centerButton('hgTickets',ticketIcon), transfers=centerButton('hgTransfers',transferIcon);
  iconGroup.append(bell,tickets,transfers);bar.insertBefore(iconGroup,anchor?.parentNode===bar?anchor:null);
  const dlg=document.createElement('dialog'); dlg.id='hgPrintDialog'; dlg.setAttribute('data-no-i18n',''); dlg.setAttribute('aria-labelledby','hpTitle');
  dlg.innerHTML='<div class="hp-head"><h2 id="hpTitle"></h2><div class="hp-actions"><button type="button" class="hp-primary" id="hpCreate" hidden></button><button type="button" id="hpRefresh">'+refreshIcon+'</button><button type="button" id="hpClose">×</button></div></div><p class="hp-sub" id="hpIntro"></p><p id="hpStatus" class="hp-sub" role="status" aria-live="polite"></p><div id="hpList"></div><div class="hp-footer hp-actions"><button type="button" class="hp-primary" id="hpAck"></button></div>';
  document.body.append(dlg);
  const noticeDlg=document.createElement('dialog');noticeDlg.id='hgNoticeDialog';noticeDlg.setAttribute('data-no-i18n','');noticeDlg.setAttribute('aria-labelledby','hgNoticeTitle');
  noticeDlg.innerHTML='<div class="hg-center-head"><h2 id="hgNoticeTitle"></h2><div class="hg-center-actions"><button type="button" id="hgNoticeRefresh">'+refreshIcon+'</button><button type="button" id="hgNoticeClose">×</button></div></div><div id="hgNoticeList" role="status" aria-live="polite"></div>';
  const transferDlg=document.createElement('dialog');transferDlg.id='hgTransferDialog';transferDlg.setAttribute('data-no-i18n','');transferDlg.setAttribute('aria-labelledby','hgTransferTitle');transferDlg.innerHTML='<div class="hg-center-head"><h2 id="hgTransferTitle"></h2><div class="hg-center-actions"><button type="button" id="hgTransferClose">×</button></div></div><p class="hg-center-muted" id="hgTransferInfo"></p>';
  document.body.append(noticeDlg,transferDlg);
  const $=id=>document.getElementById(id);
  const editor=consultaApp&&typeof window.hgMountHabladores==='function'?window.hgMountHabladores(db):null;
  const es={title:'Solicitudes de impresión',intro:'Abrir la campana silencia el aviso. Confirma la recepción para registrar que recibiste las solicitudes; esto no confirma la impresión.',close:'Cerrar',refresh:'Actualizar',ack:'Confirmar recepción',pending:'Pendientes',received:'Recibidas / en impresión',empty:'No hay solicitudes.',products:'Productos',copies:'Habladores',detail:'Ver productos',hide:'Ocultar productos',loading:'Consultando…',error:'No se pudo actualizar. Reintenta.',ackError:'No se pudo confirmar. Revisa la conexión y vuelve a intentar.',ok:'Recepción confirmada.',new:'Pendiente',recibida:'Recibida',en_impresion:'En impresión',by:'Solicitado por',unknown:'Usuario',note:'Observaciones',audio:'El navegador requiere una interacción para reproducir la alarma.',stale:'Datos sin actualizar; se mantienen los últimos resultados.',permission:'No se pudo verificar el permiso de administrador.'};
  const zh={title:'打印申请',intro:'打开铃铛即停止提示音。确认接收仅记录已收到申请，不代表已打印。',close:'关闭',refresh:'刷新',ack:'确认接收',pending:'待接收',received:'已接收 / 打印中',empty:'暂无申请。',products:'商品数',copies:'价签数',detail:'查看商品',hide:'收起商品',loading:'查询中…',error:'更新失败，请重试。',ackError:'确认失败，请检查网络后重试。',ok:'已确认接收。',new:'待接收',recibida:'已接收',en_impresion:'打印中',by:'申请人',unknown:'用户',note:'备注',audio:'浏览器需要一次用户操作才能播放提示音。',stale:'数据尚未更新，保留上次结果。',permission:'无法验证管理员权限。'};
  Object.assign(es,{create:'+ Habladores',prepare:'Preparar',own:'Por ahora solo puedes ver tus solicitudes. La recepción general y la impresión se habilitarán en la siguiente etapa.'});Object.assign(zh,{create:'+ 价签',prepare:'准备',own:'目前仅可查看自己的申请。下一阶段开放通用接收和打印。'});
  Object.assign(es,{intro:'Revisa los productos y decide si autorizas la impresión o rechazas la solicitud. Marcar recibidas es opcional y no imprime.',ack:'Marcar recibidas',prepare:'Revisar',own:'Revisa los productos y decide si autorizas la impresión o rechazas la solicitud.',requested:'Solicitadas',article:'Artículo',price:'Precio Ref.',total:'Total',mix:'Intercalar',print:'Imprimir',reject:'Rechazar',reason:'Motivo del rechazo',rejectYes:'Confirmar rechazo',back:'Volver',authorized:'Impresión autorizada. Enviada a la cola de la POS-80.',rejected:'Solicitud rechazada. No se enviará a imprimir.',actionError:'No se pudo completar la operación. Actualiza y comprueba el estado antes de repetir.',invalid:'Cantidad inválida (1–999).',needReason:'Indica un motivo de rechazo.',waitPrint:'Orden autorizada. Esperando resultado del servicio.',completed:'Completada por el servicio de impresión',cancelled:'Rechazada / cancelada',recent:'Resultados recientes',retrySame:'Si la respuesta se perdió, vuelve a intentar con las mismas cantidades.',printHint:'Imprimir autoriza la orden; no abre un diálogo de impresión local.'});
  Object.assign(zh,{intro:'查看商品，授权打印或拒绝申请。标记接收为可选操作，不会打印。',ack:'标记已接收',prepare:'审核',own:'查看商品，授权打印或拒绝申请。',requested:'申请份数',article:'商品',price:'参考售价',total:'总计',mix:'交错打印',print:'打印',reject:'拒绝',reason:'拒绝原因',rejectYes:'确认拒绝',back:'返回',authorized:'已授权打印，已加入 POS-80 队列。',rejected:'申请已拒绝，不会打印。',actionError:'操作未完成，请刷新并核对状态后重试。',invalid:'份数必须为 1–999 的整数。',needReason:'请输入拒绝原因。',waitPrint:'已授权，等待打印服务处理。',completed:'打印服务已完成',cancelled:'已拒绝 / 取消',recent:'最近结果',retrySame:'若响应丢失，请使用相同份数重试。',printHint:'打印按钮即授权，不会打开本地打印窗口。'});
  Object.assign(es,{noticeTitle:'Notificaciones',transferTitle:'Transferencias',transferInfo:'El módulo de solicitudes de transferencia aún no está conectado.',nonePending:'No hay avisos pendientes.',printNoticeOne:'Atención, hay 1 solicitud de impresión en espera.',taskNoticeOne:'Atención, {name} tiene 1 tarea vencida.',printNotice:'Atención, hay {n} solicitudes de impresión en espera.',taskNotice:'Atención, {name} tiene {n} tareas vencidas.',noticeUnavailable:'No se pudieron comprobar las solicitudes de impresión. Actualiza para reintentar.',tasksUnavailable:'No se pudieron comprobar las tareas vencidas.',changes:'Hay cambios en las solicitudes. Pulsa la flecha para actualizar.',noticeLoading:'Consultando avisos…'});
  Object.assign(zh,{noticeTitle:'通知',transferTitle:'调拨申请',transferInfo:'调拨申请模块尚未连接。',nonePending:'暂无待处理通知。',printNoticeOne:'注意：有 1 项打印申请等待处理。',taskNoticeOne:'注意：{name} 有 1 项逾期任务。',printNotice:'注意：有 {n} 项打印申请等待处理。',taskNotice:'注意：{name} 有 {n} 项逾期任务。',noticeUnavailable:'无法检查打印申请，请刷新重试。',tasksUnavailable:'无法检查逾期任务。',changes:'申请有更新，请点击刷新。',noticeLoading:'正在查询通知…'});
  const tr=k=>(document.documentElement.lang.startsWith('zh')?zh:es)[k]||k;
  const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fmt=v=>v==null?'—':Number(v).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
  const date=v=>new Date(v).toLocaleString(document.documentElement.lang.startsWith('zh')?'zh-CN':'es-VE',{timeZone:'America/Caracas'});
  let uid=null, admin=false, printRole=null, generation=0, channel=null, poll=null, debounce=null, alarm=null, audio=null, nodes=new Set(), requests=[], names=new Map(), details=new Map(), expanded=new Set(), loading=false, queued=false, acknowledging=false, stale=false, message='', authSub=null;
  let drafts=new Map(), deciding=false, recent=[];
  let alertRows=[],alertKnown=false,alertError=false,alertLoading=false,alertQueued=false,revision=0,listChanged=false,lastAlertAt=0;
  let indexTasks=[],indexTaskNames=new Map(),taskAlertKnown=false,taskAlertError=false,taskAlertLoading=false;
  const awaiting=()=>alertRows.filter(r=>['pendiente','recibida'].includes(r.estado));
  function overdueGroups(){
    const source=consultaApp&&typeof tasks!=='undefined'?tasks:indexTasks;
    const groups=new Map(), now=Date.now();
    for(const x of source){if(!['pendiente','en_proceso'].includes(x.estado)||!(Date.parse(x.fecha_limite)<now))continue;
      const key=x.asignado_a;let name=consultaApp&&typeof taskName==='function'&&typeof user!=='undefined'&&user?taskName(x,'to'):indexTaskNames.get(x.id)||names.get(key)||tr('unknown')+' '+String(key||'').slice(0,8);
      if(!groups.has(key))groups.set(key,{name,n:0});groups.get(key).n++;
    }return [...groups.values()];
  }
  function renderNotices(){
    if(!noticeDlg.open)return;
    $('hgNoticeTitle').textContent=tr('noticeTitle');$('hgNoticeRefresh').setAttribute('aria-label',tr('refresh'));$('hgNoticeRefresh').title=tr('refresh');$('hgNoticeRefresh').disabled=alertLoading||taskAlertLoading;$('hgNoticeRefresh').setAttribute('aria-busy',String(alertLoading||taskAlertLoading));$('hgNoticeClose').setAttribute('aria-label',tr('close'));
    const entries=[],n=awaiting().length;
    if(n)entries.push(tr(n===1?'printNoticeOne':'printNotice').replace('{n}',n));
    for(const g of overdueGroups())entries.push(tr(g.n===1?'taskNoticeOne':'taskNotice').replace('{name}',g.name).replace('{n}',g.n));
    let html=entries.map(v=>'<div class="hg-notice-row">'+alertIcon+'<span>'+esc(v)+'</span></div>').join('');
    if(alertError)html+='<p class="hg-center-muted">'+esc(tr('noticeUnavailable'))+'</p>';
    if(taskAlertError)html+='<p class="hg-center-muted">'+esc(tr('tasksUnavailable'))+'</p>';
    if(!html)html='<p class="hg-center-muted">'+esc(alertLoading||taskAlertLoading||!alertKnown||(!consultaApp&&!taskAlertKnown)?tr('noticeLoading'):tr('nonePending'))+'</p>';
    if($('hgNoticeList').innerHTML!==html)$('hgNoticeList').innerHTML=html;
  }
  function renderTransfer(){if(!transferDlg.open)return;$('hgTransferTitle').textContent=tr('transferTitle');$('hgTransferInfo').textContent=tr('transferInfo');$('hgTransferClose').setAttribute('aria-label',tr('close'));}
  async function loadTaskAlerts(){
    if(!admin||taskAlertLoading)return;
    if(consultaApp){render();return;} // Reutiliza el estado de Consulta; no otra lectura.
    const g=generation;taskAlertLoading=true;render();
    try{const rows=await allRows(()=>db.from('tareas').select('id,asignado_a,estado,fecha_limite').in('estado',['pendiente','en_proceso']).lt('fecha_limite',new Date().toISOString()).order('id'));if(g!==generation)return;indexTasks=rows;taskAlertKnown=true;taskAlertError=false;indexTaskNames.clear();if(rows.length){const {data,error}=await db.rpc('tareas_nombres_visibles',{p_tareas_ids:rows.map(x=>x.id)});if(g!==generation)return;if(!error)for(const x of data||[])indexTaskNames.set(x.tarea_id,x.asignada_a_nombre);}}
    catch(e){if(g===generation){taskAlertError=true;console.warn('Avisos tareas:',e);}}
    finally{if(g===generation){taskAlertLoading=false;render();}}
  }
  async function refreshAlerts(){
    if(!admin)return;if(alertLoading){alertQueued=true;return;}const g=generation;alertLoading=true;render();
    try{const rows=await allRows(()=>db.from('impresion_solicitudes').select('id,estado').in('estado',['pendiente','recibida']).order('id'));if(g!==generation)return;alertRows=rows;alertKnown=true;alertError=false;lastAlertAt=Date.now();}
    catch(e){if(g===generation){alertError=true;console.warn('Avisos impresión:',e);}}
    finally{if(g===generation){alertLoading=false;render();if(alertQueued){alertQueued=false;schedule();}}}
  }
  const pending=()=>requests.filter(x=>x.estado==='pendiente');
  const hostVisible=()=>!consultaApp||!consultaApp.classList.contains('hide');
  let viewed=new Set();
  const viewedKey=()=>uid?'hg_print_viewed_v2:'+uid:null;
  function readViewed(){const k=viewedKey();if(!k)return;try{const a=JSON.parse(localStorage.getItem(k)||'[]');if(Array.isArray(a))for(const id of a)if(typeof id==='string')viewed.add(id);}catch(_){} }
  function markViewed(){if(!admin||!hostVisible()||(!dlg.open&&!noticeDlg.open)||document.hidden)return;readViewed();let changed=false;for(const r of alertRows.filter(x=>x.estado==='pendiente')){if(!viewed.has(r.id)){viewed.add(r.id);changed=true;}}if(changed){try{localStorage.setItem(viewedKey(),JSON.stringify([...viewed].slice(-10000)));}catch(_){}}}
  const hasUnseen=()=>admin&&hostVisible()&&alertRows.some(r=>r.estado==='pendiente'&&!viewed.has(r.id));
  window.addEventListener('storage',e=>{if(e.key===viewedKey()&&uid){readViewed();render();}});
  function stopAlarm(){clearInterval(alarm);alarm=null;for(const o of nodes){try{o.stop();}catch(_){}}nodes.clear();}
  function tone(){if(!hasUnseen()||audio?.state!=='running')return;try{const start=audio.currentTime;[720,1050,720].forEach((hz,i)=>{const o=audio.createOscillator(),g=audio.createGain(),at=start+i*.19;o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(.16,at+.025);g.gain.exponentialRampToValueAtTime(.0001,at+.15);o.connect(g);g.connect(audio.destination);nodes.add(o);o.onended=()=>{nodes.delete(o);o.disconnect();g.disconnect();};o.start(at);o.stop(at+.16);});}catch(e){console.warn('Alarma impresión:',e);}}
  function syncAlarm(){if(!hasUnseen()){stopAlarm();return;}if(alarm===null){tone();alarm=setInterval(tone,3000);}}
  function unlock(){try{const fresh=!audio;audio=audio||new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume().then(()=>{if(hasUnseen())tone();}).catch(()=>{});else if(fresh&&hasUnseen())tone();}catch(_){} }
  document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock,{passive:true});
  function render(){if(!hostVisible()){if(dlg.open)dlg.close();if(noticeDlg.open)noticeDlg.close();if(transferDlg.open)transferDlg.close();editor?.reset();}markViewed();const n=pending().length,alerts=awaiting().length+overdueGroups().reduce((sum,g)=>sum+g.n,0);bell.hidden=tickets.hidden=transfers.hidden=!admin||!hostVisible();bell.classList.toggle('attention',hasUnseen());$('hgPrintCount').hidden=!alerts;$('hgPrintCount').textContent=alerts>99?'99+':String(alerts);bell.title=tr('noticeTitle')+(alerts?' ('+alerts+')':'');bell.setAttribute('aria-label',bell.title);tickets.title=tr('title');tickets.setAttribute('aria-label',tickets.title);transfers.title=tr('transferTitle');transfers.setAttribute('aria-label',transfers.title);syncAlarm();renderNotices();renderTransfer();if(!dlg.open)return;
    $('hpTitle').textContent=tr('title');$('hpIntro').textContent=tr('intro');$('hpCreate').hidden=!editor;$('hpCreate').textContent=tr('create');$('hpAck').hidden=false;$('hpClose').setAttribute('aria-label',tr('close'));$('hpRefresh').title=tr('refresh');$('hpRefresh').setAttribute('aria-label',tr('refresh'));$('hpRefresh').setAttribute('aria-busy',String(loading));$('hpAck').textContent=tr('ack')+(n?' ('+n+')':'');$('hpAck').disabled=!n||loading||acknowledging||deciding||stale; $('hpRefresh').disabled=loading||acknowledging||deciding;
    $('hpStatus').textContent=loading?tr('loading'):[message?tr(message):'',stale?tr('stale'):listChanged?tr('changes'):''].filter(Boolean).join(' · ');$('hpStatus').classList.toggle('hp-error',stale||message==='ackError'||message==='error'||message==='actionError');
    const card=r=>{const id=esc(r.id),isNew=r.estado==='pendiente',d=details.get(r.id),shown=expanded.has(r.id),editable=['pendiente','recibida'].includes(r.estado);
      const terminal=['impresa','cancelada'].includes(r.estado);
      const state=terminal?(r.estado==='impresa'?'completed':'cancelled'):(isNew?'new':r.estado);
      return `<article class="hp-card ${isNew?'hp-new':''}" data-card="${id}"><div class="hp-line"><strong>#${esc(r.numero)}</strong><span class="hp-state">${esc(tr(state))}</span></div><p class="hp-sub">${esc(tr('by'))}: <b>${esc(names.get(r.solicitado_por)||tr('unknown')+' '+String(r.solicitado_por).slice(0,8))}</b> · ${esc(date(r.creado_en))}</p><div class="hp-metrics"><div><span class="hp-sub">${esc(tr('products'))}</span><b>${esc(r.total_productos)}</b></div><div><span class="hp-sub">${esc(tr('copies'))}</span><b>${esc(r.total_copias)}</b></div></div>${r.observaciones?`<p class="hp-sub">${esc(tr('note'))}: ${esc(r.observaciones)}</p>`:''}${r.motivo_cancelacion?`<p class="hp-sub">${esc(tr('reason'))}: ${esc(r.motivo_cancelacion)}</p>`:''}${terminal?'':`<button type="button" data-detail="${id}" aria-expanded="${shown}" ${deciding?'disabled':''}>${esc(tr(shown?'hide':editable?'prepare':'detail'))}</button>`}${r.estado==='en_impresion'?`<p class="hp-review-note">${esc(tr('waitPrint'))}</p>`:''}${shown&&!terminal?`<div class="hp-detail">${d===undefined?esc(tr('loading')):d===null?esc(tr('error')):review(r,d,editable)}</div>`:''}</article>`;};
    const group=(label,a)=>`<h3>${esc(tr(label))} (${a.length})</h3>${a.length?a.map(card).join(''):`<p class="hp-sub">${esc(tr('empty'))}</p>`}`;
    const html=group('pending',pending())+group('received',requests.filter(x=>x.estado!=='pendiente'))+(recent.length?group('recent',recent):'');
    // No reconstruir la lista mientras se escribe una cantidad o un motivo.
    const active=document.activeElement;
    if($('hpList').contains(active)&&active.matches('[data-qty],[data-reason]')&&!deciding)return;
    if($('hpList').innerHTML!==html)$('hpList').innerHTML=html;
  }
  function draft(r,d){let x=drafts.get(r.id);if(!x){x={qty:d.map(p=>Number(p.copias)),mix:false,reject:false,reason:'',key:null,fingerprint:null};drafts.set(r.id,x);}return x;}
  function review(r,d,editable){if(!d.length)return esc(tr('empty'));const x=draft(r,d);const disabled=(!editable||deciding||stale)?'disabled':'';
    return `<div class="hp-line"><strong>${esc(tr('total'))}: <span data-total>${x.qty.reduce((a,b)=>a+b,0)}</span></strong></div><table class="hp-review-table"><thead><tr><th>${esc(tr('article'))}</th><th>${esc(tr('price'))}</th><th>${esc(tr('requested'))}</th></tr></thead><tbody>${d.map((p,i)=>`<tr><td><strong>${esc(p.nombre_producto)}</strong><div class="hp-sub">${esc(p.codigo_barras||p.codigo_producto)}</div></td><td><b>${fmt(p.precio_usd)}</b></td><td>${editable?`<span class="hp-qty"><input type="number" inputmode="numeric" min="1" max="999" step="1" data-qty="${i}" aria-label="${esc(tr('requested')+' '+p.nombre_producto)}" value="${x.qty[i]}" ${disabled}><span class="hp-arrows"><button type="button" data-step="1" data-i="${i}" aria-label="+" ${disabled}>▲</button><button type="button" data-step="-1" data-i="${i}" aria-label="−" ${disabled}>▼</button></span></span>`:esc(p.copias)}</td></tr>`).join('')}</tbody></table>${editable?`<label class="hp-mix"><input type="checkbox" data-mix ${x.mix?'checked':''} ${disabled}>${esc(tr('mix'))}</label><p class="hp-review-note">${esc(tr('printHint'))}</p>${x.reject?`<label>${esc(tr('reason'))}<textarea class="hp-reason" data-reason maxlength="1000" rows="2" ${disabled}>${esc(x.reason)}</textarea></label><div class="hp-review-actions"><button type="button" data-back ${disabled}>${esc(tr('back'))}</button><button type="button" class="hp-reject" data-reject-yes ${disabled}>${esc(tr('rejectYes'))}</button></div>`:`<div class="hp-review-actions"><button type="button" class="hp-reject" data-reject ${disabled}>${esc(tr('reject'))}</button><button type="button" class="hp-primary" data-print ${disabled}>${esc(tr('print'))}</button></div>`}`:''}`;
  }
  function rowContext(e){const card=e.target.closest('[data-card]');if(!card)return {};const r=requests.find(z=>z.id===card.dataset.card);return {card,r,x:r&&drafts.get(r.id),d:r&&details.get(r.id)};}
  function updateTotal(card,x){const t=card.querySelector('[data-total]');if(t)t.textContent=x.qty.reduce((a,b)=>a+b,0);}
  $('hpList').addEventListener('input',e=>{const {card,x}=rowContext(e);if(!x||deciding)return;if(e.target.matches('[data-qty]')){const n=Number(e.target.value),i=Number(e.target.dataset.qty);if(Number.isInteger(n)&&n>=1&&n<=999){x.qty[i]=n;e.target.setCustomValidity('');updateTotal(card,x);}else e.target.setCustomValidity(tr('invalid'));}else if(e.target.matches('[data-reason]'))x.reason=e.target.value;});
  $('hpList').addEventListener('change',e=>{const {card,x}=rowContext(e);if(!x||deciding)return;if(e.target.matches('[data-mix]'))x.mix=e.target.checked;if(e.target.matches('[data-qty]')&&!e.target.checkValidity()){e.target.value=x.qty[Number(e.target.dataset.qty)];e.target.setCustomValidity('');updateTotal(card,x);}});
  async function decide(r,x,d,reject){if(!admin||deciding||stale||!['pendiente','recibida'].includes(r.estado))return;const g=generation;deciding=true;message='';render();try{let args,fn;if(reject){const reason=x.reason.trim();if(!reason)throw Error(tr('needReason'));fn='impresion_solicitud_cambiar_estado';args={p_solicitud_id:r.id,p_nuevo_estado:'cancelada',p_motivo:reason};}else{const ajustes=d.map((p,i)=>({codigo_producto:p.codigo_producto,copias:x.qty[i]}));const fingerprint=JSON.stringify([x.mix,ajustes]);if(x.fingerprint!==fingerprint){x.key=crypto.randomUUID();x.fingerprint=fingerprint;}fn='impresion_autorizar_solicitud';args={p_solicitud_id:r.id,p_clave_operacion:x.key,p_intercalar:x.mix,p_ajustes:ajustes};}
      const {error}=await db.rpc(fn,args);if(error)throw error;if(g!==generation)return;message=reject?'rejected':'authorized';expanded.delete(r.id);drafts.delete(r.id);if(reject)requests=requests.filter(z=>z.id!==r.id);else r.estado='en_impresion';
    }catch(e){if(g===generation){message='actionError';console.warn('Decisión impresión:',e);}}finally{if(g===generation){deciding=false;render();await refresh(true);}}}
  async function allRows(build){const out=[];for(let from=0;;from+=500){const {data,error}=await build().range(from,from+499);if(error)throw error;out.push(...(data||[]));if(!data||data.length<500)return out;}}
  function reset(){generation++;admin=false;printRole=null;uid=null;editor?.reset();clearInterval(poll);poll=null;clearTimeout(debounce);debounce=null;stopAlarm();if(channel){db.removeChannel(channel);channel=null;}requests=[];recent=[];alertRows=[];alertKnown=false;alertError=false;alertLoading=false;alertQueued=false;revision=0;listChanged=false;lastAlertAt=0;indexTasks=[];indexTaskNames.clear();taskAlertKnown=false;taskAlertError=false;taskAlertLoading=false;drafts.clear();deciding=false;viewed.clear();names.clear();namesAttempted.clear();details.clear();expanded.clear();loading=false;queued=false;acknowledging=false;stale=false;message='';if(dlg.open)dlg.close();if(noticeDlg.open)noticeDlg.close();if(transferDlg.open)transferDlg.close();render();}
  async function refresh(keepMessage=false){if(!admin)return;if(loading||acknowledging||deciding){queued=true;return;}const g=generation,rev=revision;loading=true;if(keepMessage!==true&&!['authorized','rejected','actionError'].includes(message))message='';render();try{
    const {data:p,error:pe}=await db.from('perfiles').select('rol').eq('id',uid).maybeSingle();if(g!==generation)return;if(pe)throw pe;if(p?.rol!==printRole){reset();return;}
    const rows=await allRows(()=>{let q=db.from('impresion_solicitudes').select('id,numero,solicitado_por,estado,total_productos,total_copias,observaciones,creado_en').in('estado',['pendiente','recibida','en_impresion']).order('creado_en').order('id');return q;});if(g!==generation)return;requests=rows;stale=false;listChanged=revision!==rev;if(!listChanged){alertRows=rows.filter(r=>['pendiente','recibida'].includes(r.estado)).map(r=>({id:r.id,estado:r.estado}));alertKnown=true;alertError=false;lastAlertAt=Date.now();}
    if(dlg.open){const {data:done,error:doneErr}=await db.from('impresion_solicitudes').select('id,numero,solicitado_por,estado,total_productos,total_copias,observaciones,creado_en,motivo_cancelacion').in('estado',['impresa','cancelada']).order('actualizado_en',{ascending:false}).limit(5);if(g!==generation)return;if(!doneErr)recent=done||[];if(printRole==='admin')loadNames(g);}
    for(const id of drafts.keys())if(!requests.some(r=>r.id===id&&['pendiente','recibida'].includes(r.estado)))drafts.delete(id);
  }catch(e){if(g===generation){stale=true;message='error';console.warn('Recepción impresión:',e);}}finally{if(g===generation){loading=false;render();if(queued){queued=false;if(dlg.open)refresh();else schedule();}}}}
  let namesLoading=-1, namesAttempted=new Set();
  async function loadNames(g){if(namesLoading===g)return;const missing=requests.filter(x=>!names.has(x.solicitado_por)&&!namesAttempted.has(x.solicitado_por));if(!missing.length)return;namesLoading=g;try{const {data,error}=await db.functions.invoke('admin-usuarios',{body:{action:'list'}});if(g!==generation||!admin)return;if(error||!data?.ok)throw error||new Error('list');for(const u of data.users||[])names.set(u.id,u.nombre);for(const r of missing)namesAttempted.add(r.solicitado_por);render();}catch(e){console.warn('Nombres solicitantes:',e);}finally{if(namesLoading===g)namesLoading=-1;}}
  function schedule(){if(!admin)return;clearTimeout(debounce);debounce=setTimeout(refreshAlerts,350);}
  async function applySession(session){const next=session?.user?.id||null;reset();if(!next)return;uid=next;readViewed();const g=generation;try{const {data,error}=await db.from('perfiles').select('rol,nombre_visible').eq('id',next).maybeSingle();if(g!==generation)return;if(error)throw error;if(!['admin','supervisor'].includes(data?.rol))return;printRole=data.rol;if(data.nombre_visible)names.set(next,data.nombre_visible);admin=true;render();channel=db.channel('hg-impresion-admin-'+next+'-'+g).on('postgres_changes',{event:'*',schema:'public',table:'impresion_solicitudes'},()=>{if(g===generation){revision++;listChanged=true;render();schedule();}}).subscribe(status=>{if(g===generation&&status==='SUBSCRIBED')schedule();});refreshAlerts();if(!consultaApp)loadTaskAlerts();}catch(e){if(g===generation){console.warn('Permiso impresión:',e);poll=setTimeout(()=>{if(g===generation)applySession(session);},15000);}}}
  function openCenter(d){if(!admin||!hostVisible())return false;if(consultaApp&&typeof stopCam==='function')stopCam();if(!d.open)d.showModal();render();unlock();return true;}
  bell.onclick=()=>{if(openCenter(noticeDlg)){if(!alertKnown||alertError)refreshAlerts();loadTaskAlerts();}};
  tickets.onclick=()=>{if(openCenter(dlg))refresh();};
  transfers.onclick=()=>openCenter(transferDlg);
  $('hgNoticeClose').onclick=()=>noticeDlg.close();$('hgTransferClose').onclick=()=>transferDlg.close();
  $('hgNoticeRefresh').onclick=()=>{refreshAlerts();if(consultaApp&&typeof loadTasks==='function')loadTasks();else loadTaskAlerts();};
  $('hpClose').onclick=()=>dlg.close();dlg.addEventListener('close',render);$('hpRefresh').onclick=()=>refresh();
  window.addEventListener('hg:tasks-updated',()=>{if(admin&&consultaApp)render();});
  async function openEditor(r){if(!editor||!admin||!hostVisible())return;const g=generation;try{await editor.open(uid,printRole,r);}catch(e){if(g===generation){message='error';render();console.warn('Habladores:',e);}}}
  $('hpCreate').onclick=()=>openEditor(null);
  $('hpList').onclick=async e=>{const action=e.target.closest('[data-step],[data-print],[data-reject],[data-reject-yes],[data-back]');if(action){const {card,r,x,d}=rowContext(e);if(!r||!x||!d||deciding||stale||!['pendiente','recibida'].includes(r.estado))return;if(action.matches('[data-step]')){const i=Number(action.dataset.i);x.qty[i]=Math.max(1,Math.min(999,x.qty[i]+Number(action.dataset.step)));const input=card.querySelector('[data-qty="'+i+'"]');input.value=x.qty[i];input.setCustomValidity('');updateTotal(card,x);return;}if(action.matches('[data-reject]')){x.reject=true;render();card.isConnected?card.querySelector('[data-reason]')?.focus():$('hpList').querySelector('[data-card="'+r.id+'"] [data-reason]')?.focus();return;}if(action.matches('[data-back]')){x.reject=false;render();return;}if(action.matches('[data-print]')&&[...card.querySelectorAll('[data-qty]')].some(i=>!i.reportValidity()))return;if(action.matches('[data-reject-yes]')&&!x.reason.trim()){const reason=card.querySelector('[data-reason]');reason.setCustomValidity(tr('needReason'));reason.reportValidity();reason.setCustomValidity('');return;}await decide(r,x,d,action.matches('[data-reject-yes]'));return;}const prep=e.target.closest('[data-prepare]');if(prep){const r=requests.find(x=>x.id===prep.dataset.prepare);if(r&&!stale&&r.estado!=='en_impresion')await openEditor(r);return;}const b=e.target.closest('[data-detail]');if(!b||!admin)return;const id=b.dataset.detail,g=generation;if(expanded.has(id)){expanded.delete(id);render();return;}expanded.add(id);render();if(details.has(id)&&details.get(id)!==null)return;details.delete(id);try{const a=await allRows(()=>db.from('impresion_solicitudes_detalle').select('nombre_producto,presentacion,codigo_producto,codigo_barras,precio_usd,precio_bs,copias,posicion').eq('solicitud_id',id).order('posicion'));if(g===generation){details.set(id,a);render();}}catch(e){if(g===generation){details.set(id,null);render();}}};
  $('hpAck').onclick=async()=>{if(!admin||acknowledging||deciding||loading||stale)return;const ids=pending().map(x=>x.id);if(!ids.length)return;const g=generation;acknowledging=true;message='';render();try{const {error}=await db.rpc('impresion_solicitudes_reconocer',{p_solicitudes_ids:ids});if(error)throw error;if(g!==generation)return;message='ok';}catch(e){if(g===generation){message='ackError';stale=true;console.warn('Reconocer impresión:',e);}}finally{if(g===generation){acknowledging=false;render();await refresh(true);}}};
  new MutationObserver(()=>{render();editor?.applyLang();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if(consultaApp)new MutationObserver(render).observe(consultaApp,{attributes:true,attributeFilter:['class']});
  window.addEventListener('online',schedule);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&admin){render();if(!alertKnown||alertError||Date.now()-lastAlertAt>60000)schedule();}});
  // No consultas dentro del callback de Auth: se difieren para evitar el bloqueo interno del SDK.
  let authVersion=0;
  const sub=db.auth.onAuthStateChange((event,session)=>{if(event==='TOKEN_REFRESHED'&&session?.user?.id===uid)return;if(event==='SIGNED_IN'&&session?.user?.id===uid&&admin)return;const v=++authVersion;reset();setTimeout(()=>{if(v===authVersion)applySession(session);},0);});authSub=sub.data?.subscription;
  const v=authVersion;db.auth.getSession().then(({data,error})=>{if(!error&&v===authVersion)applySession(data.session);}).catch(console.warn);
  window.addEventListener('pagehide',()=>{++authVersion;reset();});
  window.addEventListener('pageshow',event=>{if(event.persisted){const v=++authVersion;db.auth.getSession().then(({data,error})=>{if(!error&&v===authVersion)applySession(data.session);}).catch(console.warn);}});
})();