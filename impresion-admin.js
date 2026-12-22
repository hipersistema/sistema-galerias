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
  #hgPrintCount[hidden]{display:none!important}
  #hgPrintCount{position:absolute;right:-3px;top:-3px;background:#dc2626;color:white;border-radius:999px;min-width:19px;height:19px;padding:0 4px;display:grid;place-items:center;font:700 11px Inter,system-ui,sans-serif;border:2px solid var(--surface,var(--card));box-sizing:content-box}
  .hg-transfer-count:not(:empty){display:inline-grid;place-items:center;flex:none;min-width:19px;height:19px;padding:0 4px;box-sizing:border-box;border-radius:999px;background:#15803d;color:#fff;font:700 11px/1 system-ui,sans-serif}
  #hgTransferCount:not(:empty){position:absolute;right:-3px;top:-3px;min-width:23px;height:23px;border:2px solid var(--surface,var(--card))}
  .hg-transfer-count:empty{display:none}
  .hg-center-icons #hgTickets.attention{color:#dc2626} #hgTickets.attention svg{animation:hgPrintShake 1.3s ease-in-out infinite;transform-origin:50% 10%}
  @keyframes hgPrintShake{0%,55%,100%{transform:none}10%,30%{transform:rotate(-16deg)}20%,40%{transform:rotate(16deg)}}
  #hgPrintDialog{width:min(980px,calc(100% - 32px));height:min(760px,88dvh);max-height:88dvh;overflow:hidden;border:1px solid var(--line);border-radius:20px;padding:0;background:var(--surface,var(--card));color:var(--tx);box-shadow:0 24px 80px #0006;font-family:inherit;flex-direction:column} #hgPrintDialog[open]{display:flex} #hgPrintDialog #hpList{flex:1;min-height:0}
  #hgPrintDialog::backdrop{background:#08140e99;backdrop-filter:blur(4px)}
  #hgPrintDialog h2{font-size:21px;margin:0;letter-spacing:-.025em} #hgPrintDialog h3{font-size:16px;margin:0}
  #hgPrintDialog .hp-head,#hgPrintDialog .hp-actions,#hgPrintDialog .hp-line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  #hgPrintDialog .hp-head{padding:18px 20px 10px} #hgPrintDialog .hp-intro{padding:0 20px 14px;margin:0!important} #hgPrintDialog .hp-sub{color:var(--mu,var(--mut));font-size:13px;line-height:1.5;margin:7px 0}
  #hgPrintDialog .hp-state{font-size:12px;font-weight:700;color:var(--g5,var(--ac))} body.dark-mode #hgPrintDialog .hp-state{color:#86efac}
  #hgPrintDialog .hp-new .hp-state{color:#b45309} body.dark-mode #hgPrintDialog .hp-new .hp-state{color:#fbbf24}
  #hgPrintDialog button{font:600 14px Inter,system-ui,sans-serif;cursor:pointer;border:0;border-radius:10px;padding:11px 14px;min-height:44px;background:var(--soft,var(--fill));color:var(--tx)} #hgPrintDialog button.hp-primary{background:#16763b;color:white} #hgPrintDialog button[hidden]{display:none!important} #hgPrintDialog button:disabled{opacity:.5;cursor:not-allowed}
  #hgPrintDialog button:focus-visible,#hgPrintDialog input:focus-visible,#hgPrintDialog textarea:focus-visible{outline:3px solid color-mix(in srgb,var(--g5,var(--ac)) 40%,transparent);outline-offset:2px}
  #hgPrintDialog .hp-statusbar{min-height:0;margin:0;padding:9px 20px;border-block:1px solid var(--line);background:var(--soft,var(--fill))} #hgPrintDialog .hp-statusbar:empty{display:none}
  #hgPrintDialog .hp-tabs{display:flex;align-items:center;gap:4px;padding:0 20px;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:thin} #hgPrintDialog .hp-tab{flex:none;border-radius:10px 10px 0 0;background:transparent;color:var(--mu,var(--mut));padding:10px 12px;border-bottom:3px solid transparent} #hgPrintDialog .hp-tab[aria-selected="true"]{color:var(--tx);border-bottom-color:var(--g5,var(--ac));background:var(--soft,var(--fill))} #hgPrintDialog .hp-tab-count{display:inline-grid;place-items:center;min-width:22px;height:22px;margin-left:4px;padding:0 6px;border-radius:999px;background:var(--soft,var(--fill));font-size:12px} #hgPrintDialog .hp-tab[aria-selected="true"] .hp-tab-count{background:var(--surface,var(--card))}
  #hgPrintDialog .hp-workspace{display:grid;grid-template-columns:310px minmax(0,1fr);height:100%;min-height:0} #hgPrintDialog .hp-queue{overflow:auto;border-right:1px solid var(--line);padding:12px} #hgPrintDialog .hp-detail-pane{overflow:auto;padding:20px;scroll-padding-bottom:90px} #hgPrintDialog .hp-queue-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 2px 10px} #hgPrintDialog .hp-queue-head button{min-height:36px;padding:7px 9px;font-size:12px}
  #hgPrintDialog .hp-request{display:block;width:100%;text-align:left;border:1px solid transparent;border-radius:13px;padding:12px;margin:0 0 8px;background:transparent} #hgPrintDialog .hp-request:hover{background:var(--soft,var(--fill))} #hgPrintDialog .hp-request[aria-current="true"]{border-color:color-mix(in srgb,var(--g5,var(--ac)) 45%,var(--line));background:var(--soft,var(--fill))} #hgPrintDialog .hp-request.hp-new{border-left:4px solid #d97706} #hgPrintDialog .hp-request-top{display:flex;align-items:center;justify-content:space-between;gap:8px} #hgPrintDialog .hp-request-meta{display:block;margin-top:5px;color:var(--mu,var(--mut));font-size:12px;line-height:1.4;overflow-wrap:anywhere} #hgPrintDialog .hp-request-summary{display:block;margin-top:8px;font-size:13px;font-weight:600}
  #hgPrintDialog .hp-empty{display:grid;place-items:center;align-content:center;min-height:220px;padding:24px;text-align:center;color:var(--mu,var(--mut))} #hgPrintDialog .hp-empty svg{width:40px;height:40px;margin-bottom:10px;opacity:.55;fill:none;stroke:currentColor;stroke-width:1.5}
  #hgPrintDialog .hp-detail-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--line)} #hgPrintDialog .hp-detail-head h3{font-size:19px} #hgPrintDialog .hp-detail{padding-top:14px} #hgPrintDialog .hp-mobile-back{display:none}
  #hgPrintDialog .hp-state{display:inline-flex;align-items:center;border-radius:999px;padding:4px 8px;background:color-mix(in srgb,var(--g5,var(--ac)) 12%,transparent);white-space:nowrap} #hgPrintDialog .hp-new .hp-state{background:#fef3c7} body.dark-mode #hgPrintDialog .hp-new .hp-state{background:#4a2c0a}
  #hgPrintDialog .hp-detail-summary{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0} #hgPrintDialog .hp-summary-pill{padding:7px 10px;border-radius:10px;background:var(--soft,var(--fill));font-size:13px} #hgPrintDialog .hp-summary-pill b{font-variant-numeric:tabular-nums}
  #hgPrintDialog .hp-product{border-bottom:1px solid var(--line);padding:8px 0;font-size:14px} #hgPrintDialog .hp-error{color:#b91c1c;font-weight:600} body.dark-mode #hgPrintDialog .hp-error{color:#fca5a5}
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
  #hgPrintDialog .hp-review-actions{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap;position:sticky;bottom:-20px;margin:16px -20px -20px;padding:12px 20px;background:var(--surface,var(--card));border-top:1px solid var(--line)}
  #hgPrintDialog button.hp-reject{color:#b42318;border:1px solid #b42318;background:transparent} body.dark-mode #hgPrintDialog button.hp-reject{color:#fca5a5;border-color:#fca5a5}
  #hgPrintDialog .hp-mix{display:flex;align-items:center;gap:7px;font-size:13px;margin:10px 0} #hgPrintDialog .hp-mix input{width:18px;height:18px;min-height:0;accent-color:#237a38;padding:0}
  #hgPrintDialog .hp-reason{width:100%;min-height:44px;resize:vertical;border:1px solid var(--line);background:var(--surface,var(--card));color:var(--tx);border-radius:10px;padding:10px;font:inherit}
  #hgPrintDialog .hp-review-note{font-size:13px;color:var(--mu,var(--mut));margin:8px 0}
  @media(max-width:700px){#hgPrintDialog{width:100%;height:100dvh;max-height:100dvh;border:0;border-radius:0}#hgPrintDialog .hp-head{padding:12px 14px 7px}#hgPrintDialog .hp-intro{padding:0 14px 10px}#hgPrintDialog .hp-tabs{padding:0 10px}#hgPrintDialog .hp-statusbar{padding:8px 14px}#hgPrintDialog .hp-workspace{display:block;height:100%}#hgPrintDialog .hp-queue,#hgPrintDialog .hp-detail-pane{height:100%;border:0;padding:12px 14px}#hgPrintDialog .hp-workspace.has-selection .hp-queue,#hgPrintDialog .hp-workspace:not(.has-selection) .hp-detail-pane{display:none}#hgPrintDialog .hp-mobile-back{display:inline-flex;align-items:center;min-height:38px;padding:7px 10px;margin-bottom:12px}#hgPrintDialog .hp-review-table,#hgPrintDialog .hp-review-table tbody,#hgPrintDialog .hp-review-table tr,#hgPrintDialog .hp-review-table td{display:block;width:100%!important;text-align:left!important}#hgPrintDialog .hp-review-table thead{display:none}#hgPrintDialog .hp-review-table tr{padding:10px 0;border-bottom:1px solid var(--line)}#hgPrintDialog .hp-review-table td{padding:3px 0;border:0}#hgPrintDialog .hp-review-table td:nth-child(2)::before{content:attr(data-label) ': ';color:var(--mu,var(--mut));font-weight:400}#hgPrintDialog .hp-review-table td:last-child{display:flex;align-items:center;justify-content:space-between;gap:12px}#hgPrintDialog .hp-review-table td:last-child::before{content:attr(data-label);color:var(--mu,var(--mut));font-weight:600}#hgPrintDialog .hp-review-actions{bottom:-12px;margin:16px -14px -12px;padding:10px 14px}#hgPrintDialog .hp-review-actions button{flex:1 1 150px}#hgPrintDialog .hp-detail-pane{scroll-padding-bottom:110px}}
  @media(prefers-reduced-motion:reduce){#hgTickets.attention svg{animation:none}}
  `;
  css.textContent += `
    .hg-center-icons{display:flex;align-items:center;gap:3px;flex:none}
    .hg-center-icons .hg-center-button{position:relative;display:grid;place-items:center;flex:none;width:40px;height:44px;padding:0;border:0;border-radius:12px;background:transparent;color:var(--tx);cursor:pointer}
    .hg-center-icons .hg-center-button svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
    .hg-center-icons [hidden]{display:none!important}
    .hg-center-icons .hg-center-button:hover{background:var(--soft,var(--fill))}
    #hgTransferDialog{width:min(480px,calc(100% - 24px));max-height:85dvh;overflow:auto;border:1px solid var(--line);border-radius:20px;padding:20px;background:var(--surface,var(--card));color:var(--tx);box-shadow:0 20px 70px #0005;font-family:inherit}
    #hgTransferDialog::backdrop{background:#08140e99;backdrop-filter:blur(4px)}
    .hg-center-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}
    .hg-center-head h2{margin:0;font-size:20px;letter-spacing:-.025em}
    .hg-center-actions{display:flex;align-items:center;gap:6px;flex:none}
    .hg-center-actions button,#hgPrintDialog #hpClose{display:grid;place-items:center;width:40px;height:44px;min-height:44px;border:0;padding:0;border-radius:12px;background:var(--soft,var(--fill));color:var(--tx);cursor:pointer}
    .hg-center-actions svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .hg-center-muted{font-size:13px;line-height:1.5;color:var(--mu,var(--mut))}
    #hgPrintDialog #hpStatus:empty,#hgPrintDialog #hpIntro:empty{display:none}
    #hgPrintDialog .hp-head{flex-wrap:nowrap;align-items:center}
    #hgPrintDialog .hp-head h2{min-width:0;font-size:clamp(16px,4.7vw,21px)}
    #hgPrintDialog .hp-head .hp-actions{flex-wrap:nowrap;gap:5px;flex:none}
    @media(max-width:480px){#app .hg-center-icons{gap:0}#app .hg-center-icons .hg-center-button{width:32px;height:44px}#app .hg-center-icons .hg-center-button svg{width:20px;height:20px}}
    @media(max-width:360px){#app .hg-center-icons .hg-center-button{width:27px}#app .hg-center-icons .hg-center-button svg{width:18px;height:18px}}
    #hgPrintDialog .hp-queue .hp-empty svg{display:none}
    @media(max-width:700px){
      #hgPrintDialog,#hgTransferDialog.amplio[open],#hgTransferDialog.amplio[open]:has(#trPanelTabla){
        margin:0;inset:0;box-sizing:border-box;width:100%;max-width:100%;height:100dvh;max-height:100dvh;
        border:0;border-radius:0;scrollbar-gutter:auto;
        padding-block:env(safe-area-inset-top) env(safe-area-inset-bottom);
        padding-inline:env(safe-area-inset-left) env(safe-area-inset-right)
      }
      body:has(:is(#hgPrintDialog,#hgTransferDialog.amplio):modal){overflow:hidden}
      #hgTransferDialog.amplio[open],#hgTransferDialog.amplio[open]:has(#trPanelTabla){padding-inline:max(16px,env(safe-area-inset-left)) max(16px,env(safe-area-inset-right));padding-bottom:max(12px,env(safe-area-inset-bottom))}
      #hgPrintDialog .hp-head{display:grid;grid-template-columns:minmax(0,1fr) 44px;gap:8px;padding:8px 16px 12px}
      #hgPrintDialog .hp-head h2{font-size:20px;line-height:1.25}
      #hgPrintDialog .hp-head .hp-actions{display:contents}
      #hgPrintDialog #hpClose,#hgTransferDialog #hgTransferClose{width:44px;height:44px;font-size:24px}
      #hgPrintDialog #hpClose{grid-area:1/2}
      #hgPrintDialog #hpCreate{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:9px;min-height:48px;font-size:15px}
      #hgPrintDialog #hpCreate::before{content:"";width:16px;height:16px;background:linear-gradient(currentColor 0 0) center/100% 2px no-repeat,linear-gradient(currentColor 0 0) center/2px 100% no-repeat}
      #hgPrintDialog #hpIntro,#hgPrintDialog .hp-queue-head h3,#hgPrintDialog .hp-queue-head:has([data-ack][hidden]){display:none}
      #hgPrintDialog #hpTabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;padding:0 8px;flex-shrink:0}
      #hgPrintDialog #hpTabs .hp-tab{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;padding:6px 2px;font-size:clamp(13px,3.6vw,15px);line-height:1.25;white-space:normal;background:transparent}
      #hgPrintDialog #hpTabs .hp-tab[aria-selected=true]{color:var(--g5,var(--ac))}
      #hgPrintDialog #hpTabs .hp-tab-count{margin:0;font-variant-numeric:tabular-nums;background:var(--soft,var(--fill))}
      #hgPrintDialog #hpTabs [aria-selected=true] .hp-tab-count{color:white;background:#146331}
      #hgPrintDialog #hpList{overflow:auto}
      #hgPrintDialog .hp-queue,#hgPrintDialog .hp-detail-pane{box-sizing:border-box;padding:14px 16px;overflow-wrap:anywhere;overscroll-behavior:contain}
      #hgPrintDialog .hp-queue .hp-empty{min-height:100%;padding:16px 0 10dvh;box-sizing:border-box}
      #hgPrintDialog .hp-queue .hp-empty svg{display:block;width:36px;height:36px}
      #hgPrintDialog .hp-empty p{margin:0;line-height:1.5}
      #hgPrintDialog .hp-request{border:0;border-bottom:1px solid var(--line);border-radius:0;padding:14px 0;margin:0}
      #hgPrintDialog .hp-request-meta{font-size:14px}
      #hgPrintDialog .hp-request-summary{font-size:14px;margin-top:5px}
      #hgPrintDialog .hp-queue-head button,#hgPrintDialog .hp-mobile-back{min-height:44px;font-size:14px}
      #hgPrintDialog .hp-review-actions{margin-inline:-16px;padding-inline:16px}
      #hgPrintDialog .hp-detail-head,#hgPrintDialog .hp-request-top{flex-wrap:wrap}
      #hgPrintDialog:has(.has-selection) #hpCreate,#hgPrintDialog #hpCreate[hidden]{display:none}
    }
    @media(max-width:700px) and (max-height:500px){
      #hgPrintDialog .hp-head{grid-template-columns:minmax(0,1fr) auto 44px;padding-block:4px}
      #hgPrintDialog #hpCreate{grid-area:1/2;font-size:14px;min-height:44px}
      #hgPrintDialog #hpClose{grid-column:3}
      #hgPrintDialog #hpTabs .hp-tab{flex-direction:row}
    }
  `;
  document.head.append(css);
  const anchor = panelBar ? document.getElementById('btnTheme') : document.getElementById('roleTag');
  const svg = (body) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
  const ticketIcon = svg('<path d="M4 8h16a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4v-1a2 2 0 0 1 2-2Z"/><path d="m4 8 3-5 12 4M15 8v2m0 2v2m0 2v2"/>');
  const transferIcon = svg('<path d="M3 8h18m-5-5 5 5-5 5M21 16H3m5-5-5 5 5 5"/>');
  const printerIcon = svg('<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1"/>');
  const iconGroup = document.createElement('div'); iconGroup.className = 'hg-center-icons'; iconGroup.setAttribute('data-no-i18n', '');
  function centerButton(id, markup) { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'hg-center-button'; b.hidden = true; b.setAttribute('aria-haspopup', 'dialog'); b.innerHTML = markup; return b; }
  const tickets = centerButton('hgTickets', ticketIcon), transfers = centerButton('hgTransfers', transferIcon);
  tickets.insertAdjacentHTML('beforeend', '<span id="hgPrintCount" hidden></span>');
  transfers.insertAdjacentHTML('beforeend', '<span class="hg-transfer-count" id="hgTransferCount" aria-hidden="true"></span>');
  iconGroup.append(tickets, transfers); bar.insertBefore(iconGroup, anchor?.parentNode === bar ? anchor : null);
  const dlg = document.createElement('dialog'); dlg.id = 'hgPrintDialog'; dlg.setAttribute('data-no-i18n', ''); dlg.setAttribute('aria-labelledby', 'hpTitle');
  dlg.innerHTML = '<div class="hp-head"><h2 id="hpTitle"></h2><div class="hp-actions"><button type="button" class="hp-primary" id="hpCreate" hidden></button><button type="button" id="hpClose">×</button></div></div><p class="hp-sub hp-intro" id="hpIntro"></p><div class="hp-tabs" id="hpTabs" role="tablist"></div><p id="hpStatus" class="hp-sub hp-statusbar" role="status" aria-live="polite" aria-atomic="true"></p><div id="hpList" role="tabpanel" tabindex="-1"></div>';
  document.body.append(dlg);
  const transferDlg = document.createElement('dialog'); transferDlg.id = 'hgTransferDialog'; transferDlg.setAttribute('data-no-i18n', ''); transferDlg.setAttribute('aria-labelledby', 'hgTransferTitle'); transferDlg.innerHTML = '<div class="hg-center-head"><h2 id="hgTransferTitle"></h2><div class="hg-center-actions"><button type="button" id="hgTransferClose">×</button></div></div><p class="hg-center-muted" id="hgTransferInfo"></p>';
  document.body.append(transferDlg);
  const $ = id => document.getElementById(id);
  const editor = consultaApp && typeof window.hgMountHabladores === 'function' ? window.hgMountHabladores(db) : null;
  const es = { title: 'Solicitudes de impresión', intro: 'Abrir el ticket silencia el aviso. Confirma la recepción para registrar que recibiste las solicitudes; esto no confirma la impresión.', close: 'Cerrar', refresh: 'Actualizar', ack: 'Confirmar recepción', pending: 'Pendientes', received: 'Recibidas / en impresión', empty: 'No hay solicitudes.', products: 'Productos', copies: 'Habladores', detail: 'Ver productos', hide: 'Ocultar productos', loading: 'Consultando…', error: 'No se pudo actualizar. Cierra y vuelve a abrir el centro de impresión para reintentar.', ackError: 'No se pudo confirmar. Revisa la conexión, vuelve a abrir el centro y comprueba el estado antes de repetir.', ok: 'Recepción confirmada.', new: 'Pendiente', recibida: 'Recibida', en_impresion: 'En impresión', by: 'Solicitado por', unknown: 'Usuario', note: 'Observaciones', audio: 'El navegador requiere una interacción para reproducir la alarma.', stale: 'Datos sin actualizar; se mantienen los últimos resultados.', permission: 'No se pudo verificar el permiso de administrador.' };
  const zh = { title: '打印申请', intro: '打开价签图标即停止提示音。确认接收仅记录已收到申请，不代表已打印。', close: '关闭', refresh: '刷新', ack: '确认接收', pending: '待接收', received: '已接收 / 打印中', empty: '暂无申请。', products: '商品数', copies: '价签数', detail: '查看商品', hide: '收起商品', loading: '查询中…', error: '更新失败，请关闭并重新打开打印中心后重试。', ackError: '确认失败，请检查网络，重新打开打印中心并核对状态后再试。', ok: '已确认接收。', new: '待接收', recibida: '已接收', en_impresion: '打印中', by: '申请人', unknown: '用户', note: '备注', audio: '浏览器需要一次用户操作才能播放提示音。', stale: '数据尚未更新，保留上次结果。', permission: '无法验证管理员权限。' };
  Object.assign(es, { create: '+ Habladores', prepare: 'Preparar', own: 'Por ahora solo puedes ver tus solicitudes. La recepción general y la impresión se habilitarán en la siguiente etapa.' }); Object.assign(zh, { create: '+ 价签', prepare: '准备', own: '目前仅可查看自己的申请。下一阶段开放通用接收和打印。' });
  Object.assign(es, { title: 'Centro de impresión', intro: 'Revisa las solicitudes y envíalas a la cola de impresión POS-80.', create: 'Nueva preparación', ack: 'Marcar todas recibidas', prepare: 'Revisar', own: 'Revisa los productos y decide si autorizas la impresión o rechazas la solicitud.', requested: 'Cantidad', article: 'Artículo', price: 'Precio Ref.', total: 'Total', mix: 'Intercalar habladores', print: 'Autorizar y enviar a POS-80', reject: 'Rechazar', reason: 'Motivo del rechazo', rejectYes: 'Confirmar rechazo', back: 'Volver', backList: 'Volver a solicitudes', authorized: 'Impresión autorizada. Enviada a la cola de la POS-80.', rejected: 'Solicitud rechazada. No se enviará a imprimir.', actionError: 'No se pudo completar la operación. Cierra y vuelve a abrir el centro y comprueba el estado antes de repetir.', invalid: 'Cantidad inválida (1–999).', needReason: 'Indica un motivo de rechazo.', waitPrint: 'Orden autorizada. Esperando resultado del servicio.', completed: 'Impresa', cancelled: 'Rechazada', recent: 'Historial', retrySame: 'Si la respuesta se perdió, vuelve a intentar con las mismas cantidades.', printHint: 'Esta acción envía la orden a la POS-80; no abre una impresión local.', attention: 'Por atender', printing: 'En impresión', history: 'Historial', selectRequest: 'Selecciona una solicitud para revisar sus productos.', noAttention: 'No hay solicitudes por atender.', noPrinting: 'No hay solicitudes en impresión.', noHistory: 'No hay resultados recientes.', request: 'Solicitud', productSummary: '{products} producto(s) · {copies} hablador(es)', new: 'Nueva', recibida: 'Recibida' });
  Object.assign(zh, { title: '打印中心', intro: '审核申请并发送到 POS-80 打印队列。', create: '新建准备', ack: '全部标记为已接收', prepare: '审核', own: '查看商品，授权打印或拒绝申请。', requested: '数量', article: '商品', price: '参考售价', total: '总计', mix: '交错打印价签', print: '授权并发送至 POS-80', reject: '拒绝', reason: '拒绝原因', rejectYes: '确认拒绝', back: '返回', backList: '返回申请列表', authorized: '已授权打印，已加入 POS-80 队列。', rejected: '申请已拒绝，不会打印。', actionError: '操作未完成，请重新打开打印中心并核对状态后再试。', invalid: '份数必须为 1–999 的整数。', needReason: '请输入拒绝原因。', waitPrint: '已授权，等待打印服务处理。', completed: '已打印', cancelled: '已拒绝', recent: '历史记录', retrySame: '若响应丢失，请使用相同份数重试。', printHint: '此操作将订单发送至 POS-80，不会打开本地打印窗口。', attention: '待处理', printing: '打印中', history: '历史记录', selectRequest: '请选择一项申请查看商品。', noAttention: '没有待处理的申请。', noPrinting: '没有正在打印的申请。', noHistory: '没有最近结果。', request: '申请', productSummary: '{products} 个商品 · {copies} 张价签', new: '新申请', recibida: '已接收' });
  Object.assign(es, { transferTitle: 'Transferencias', changes: 'Cambios pendientes de sincronizar…' });
  Object.assign(zh, { transferTitle: '调拨申请', changes: '有更新，等待同步…' });
  const tr = k => (document.documentElement.lang.startsWith('zh') ? zh : es)[k] || k;
  Object.assign(es,{printAll:'Imprimir todas',reprint:'Reimprimir',batchConfirm:'Enviar a la POS-80',copyConfirm:'Reimprimir con los precios y copias originales de la solicitud',queuedOk:'Enviado a la cola',batchFail:'Envíos confirmados antes de detener el lote',resolveDraft:'Termina o cancela el rechazo antes de imprimir todas.'});
  Object.assign(zh,{printAll:'全部打印',reprint:'重新打印',batchConfirm:'发送到 POS-80',copyConfirm:'按原价格与份数重新打印申请',queuedOk:'已加入打印队列',batchFail:'批量停止前已确认的申请数量',resolveDraft:'请先完成或取消拒绝操作。'});
  const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fmt = v => v == null ? '—' : Number(v).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const date = v => new Date(v).toLocaleString(document.documentElement.lang.startsWith('zh') ? 'zh-CN' : 'es-VE', { timeZone: 'America/Caracas' });
  let uid = null, admin = false, printRole = null, generation = 0, channel = null, poll = null, debounce = null, alarm = null, audio = null, nodes = new Set(), requests = [], details = new Map(), expanded = new Set(), loading = false, queued = false, acknowledging = false, stale = false, message = '', authSub = null;
  let drafts = new Map(), deciding = false, recent = [], activeView = 'attention', selectedId = null;
  const camposCola = 'id,numero,solicitado_por,nombre_solicitante:impresion_nombre_solicitante,estado,total_productos,total_copias,observaciones,creado_en';
  const cambios = new Set(), ecos = new Map();
  let cargaCompleta = true, historialHasta = 0, historialVersion = 0, leyendoHistorial = false;
  function invalidarHistorial() { historialHasta = 0; historialVersion++; }
  async function cargarHistorial() {
    if (!admin || !dlg.open || activeView !== 'history' || document.hidden || leyendoHistorial || Date.now() < historialHasta) return;
    const g = generation, version = historialVersion;
    leyendoHistorial = true;
    render();
    try {
      const { data, error } = await db.from('impresion_solicitudes').select(camposCola + ',motivo_cancelacion')
        .in('estado', ['impresa', 'cancelada']).order('actualizado_en', { ascending: false }).limit(5);
      if (g !== generation || version !== historialVersion) return;
      if (error) throw error;
      recent = data || [];
      historialHasta = Date.now() + 60000;
    } catch (e) {
      if (g === generation) { message = 'error'; console.warn('Historial de impresión:', e); }
    } finally {
      if (g === generation) {
        leyendoHistorial = false;
        render();
        if (version !== historialVersion) void cargarHistorial();
      }
    }
  }
  let alertRows = [], alertKnown = false, alertError = false, alertLoading = false, renderDeferred = false, revision = 0, listChanged = false, lastAlertAt = 0;
  const awaiting = () => alertRows.filter(r => ['pendiente', 'recibida'].includes(r.estado));
  let transferPoll, transferAlarm, transferRead = 0, transferBusy = false;
  let abiertas = 0, pendientes = [];
  const vistas = new Set(), vocesTransfer = new Set();
  const claveVistas = () => 'hg_transfer_vistas:' + uid;
  function leerVistas() {
    try {
      const ids = JSON.parse(localStorage.getItem(claveVistas()) || '[]');
      if (Array.isArray(ids)) for (const id of ids) vistas.add(id);
    } catch {}
  }
  const sinVer = () => printRole === 'admin' && hostVisible() && pendientes.some(id => !vistas.has(id));
  function sonarTransfer() {
    if (!sinVer() || document.hidden || audio?.state !== 'running' || nodes.size || vocesTransfer.size) return;
    try { window.hgAlarmas.tocar(audio, 'transferencia', vocesTransfer); }
    catch (e) { console.warn('Alarma de transferencias:', e); }
  }
  function repetirTransfer() {
    sonarTransfer();
    transferAlarm = setTimeout(repetirTransfer, nodes.size ? 1500 : 3000);
  }
  function sincronizarTransfer() {
    renderTransfer();
    if (sinVer() && !document.hidden) {
      if (!transferAlarm) repetirTransfer();
    } else {
      clearTimeout(transferAlarm); transferAlarm = null;
      for (const voz of vocesTransfer) { try { voz.stop(); } catch {} }
      vocesTransfer.clear();
    }
  }
  async function consultarTransfer() {
    if (printRole !== 'admin' || transferBusy || document.hidden) return;
    const lectura = ++transferRead;
    transferBusy = true;
    try {
      const {data,error} = await db.rpc('hg_avisos_transferencias');
      if (lectura !== transferRead) return;
      if (error || !Array.isArray(data?.pendientes)) {
        if (error?.message === 'acceso') reset();
        return;
      }
      abiertas = data.abiertas;
      pendientes = data.pendientes;
      sincronizarTransfer();
    } catch { return; }
    finally { if (lectura === transferRead) transferBusy = false; }
  }
  window.hgAvisosTransfer = {
    pintar: renderTransfer,
    vistas(filas) {
      if (printRole !== 'admin' || !transferDlg.open || document.hidden) return;
      ++transferRead; transferBusy = false;
      abiertas = filas.length;
      pendientes = filas.filter(p=>p.estado==='pendiente').map(p=>p.pedido ?? p.id);
      leerVistas();
      if (pendientes.some(id=>!vistas.has(id))) {
        for (const id of pendientes) vistas.add(id);
        try { localStorage.setItem(claveVistas(),JSON.stringify([...vistas].slice(-10000))); } catch {}
      }
      sincronizarTransfer();
    }
  };
  window.addEventListener('storage', e => {
    if (uid && e.key === claveVistas()) { leerVistas(); sincronizarTransfer(); }
  });
  window.addEventListener('online', consultarTransfer);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sincronizarTransfer();
    else void consultarTransfer();
  });
  function renderTransfer() {
    transfers.hidden = !hostVisible() || !(consultaApp ? window.hgTransfer?.visible : printRole === 'admin');
    const cuenta = abiertas > 99 ? '99+' : abiertas ? String(abiertas) : '';
    for (const badge of [$('hgTransferCount'),$('trSolicitudesCount')]) {
      if (badge && badge.textContent !== cuenta) badge.textContent = cuenta;
    }
    transfers.title = tr('transferTitle') + (abiertas ? ` (${abiertas})` : '');
    transfers.setAttribute('aria-label',transfers.title);
    $('hgTransferClose').setAttribute('aria-label', tr('close'));
  }
  // Una sola lectura de sincronización a la vez; no hay sondeo periódico.
  const syncBusy = () => loading || alertLoading || acknowledging || deciding;
  const editing = () => dlg.open && $('hpList').contains(document.activeElement) && !!document.activeElement?.matches('[data-qty],[data-reason]');
  function finishSync() { if (queued) schedule(); }
  async function refreshAlerts() {
    if (!admin) return;
    if (syncBusy()) { queued = true; return; }
    clearTimeout(debounce); debounce = null; queued = false;
    const g = generation, rev = revision; alertLoading = true; render();
    try {
      const rows = await allRows(() => db.from('impresion_solicitudes').select('id,estado').in('estado', ['pendiente', 'recibida']).order('id'));
      if (g !== generation) return;
      if (revision === rev) { alertRows = rows; alertKnown = true; alertError = false; lastAlertAt = Date.now(); }
      else queued = true;
    } catch (e) { if (g === generation) { alertError = true; console.warn('Avisos impresión:', e); } }
    finally { if (g === generation) { alertLoading = false; render(); finishSync(); } }
  }
  const pending = () => requests.filter(x => x.estado === 'pendiente');
  const hostVisible = () => !consultaApp || !consultaApp.classList.contains('hide');
  let viewed = new Set();
  const viewedKey = () => uid ? 'hg_print_viewed_v2:' + uid : null;
  function readViewed() { const k = viewedKey(); if (!k) return; try { const a = JSON.parse(localStorage.getItem(k) || '[]'); if (Array.isArray(a)) for (const id of a) if (typeof id === 'string') viewed.add(id); } catch (_) { } }
  function markViewed() { if (!admin || !hostVisible() || !dlg.open || document.hidden) return; readViewed(); let changed = false; for (const r of alertRows.filter(x => x.estado === 'pendiente')) { if (!viewed.has(r.id)) { viewed.add(r.id); changed = true; } } if (changed) { try { localStorage.setItem(viewedKey(), JSON.stringify([...viewed].slice(-10000))); } catch (_) { } } }
  const hasUnseen = () => admin && hostVisible() && alertRows.some(r => r.estado === 'pendiente' && !viewed.has(r.id));
  if (consultaApp) window.hgImpresionPuedeActualizar = () => !syncBusy() && !dlg.open && !transferDlg.open &&
    !drafts.size && !hasUnseen() && !sinVer() && !editor?.ocupado();
  window.addEventListener('storage', e => { if (e.key === viewedKey() && uid) { readViewed(); render(); } });
  function stopAlarm() { clearInterval(alarm); alarm = null; for (const o of nodes) { try { o.stop(); } catch (_) { } } nodes.clear(); }
  function tone() {
    if (!hasUnseen() || audio?.state !== 'running') return;
    if (vocesTransfer.size) {
      clearTimeout(transferAlarm);
      transferAlarm = setTimeout(repetirTransfer,1500);
      for (const voz of vocesTransfer) { try { voz.stop(); } catch {} }
      vocesTransfer.clear();
    }
    try { window.hgAlarmas.tocar(audio, 'impresion', nodes); }
    catch (e) { console.warn('Alarma impresión:', e); }
  }
  function syncAlarm() { if (!hasUnseen()) { stopAlarm(); return; } if (alarm === null) { tone(); alarm = setInterval(tone, 3000); } }
  window.hgSuenaImpresion = id => audio?.state === 'running' && nodes.size > 0 &&
    alertRows.some(r => r.id === id && r.estado === 'pendiente' && !viewed.has(id));
  document.addEventListener('visibilitychange', syncAlarm);
  function unlock() { try { const fresh = !audio; audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const play=()=>{ tone(); sonarTransfer(); }; if (audio.state === 'suspended') audio.resume().then(play).catch(() => { }); else if (fresh) play(); } catch (_) { } }
  document.addEventListener('pointerdown', unlock, { passive: true }); document.addEventListener('keydown', unlock, { passive: true });
  const requester = r => (typeof r.nombre_solicitante === 'string' && r.nombre_solicitante.trim()) || tr('unknown') + ' ' + String(r.solicitado_por ?? '').slice(0, 8);
  function render() {
    if (!hostVisible()) { if (dlg.open) dlg.close(); if (transferDlg.open) transferDlg.close(); editor?.reset(); } markViewed(); const n = pending().length, alerts = awaiting().length; tickets.hidden = transfers.hidden = !admin || !hostVisible(); tickets.classList.toggle('attention', hasUnseen()); $('hgPrintCount').hidden = !alerts; $('hgPrintCount').textContent = alerts > 99 ? '99+' : String(alerts); tickets.title = tr('title') + (alerts ? ' (' + alerts + ')' : ''); tickets.setAttribute('aria-label', tickets.title); transfers.title = tr('transferTitle'); transfers.setAttribute('aria-label', transfers.title); syncAlarm(); renderTransfer(); if (!dlg.open) return;
    $('hpTitle').textContent = tr('title'); $('hpIntro').textContent = tr('intro'); $('hpCreate').hidden = !editor; $('hpCreate').textContent = tr('create'); $('hpClose').setAttribute('aria-label', tr('close')); $('hpList').setAttribute('aria-busy', String(loading || acknowledging || deciding));
    // Los estados normales se muestran en las pestañas; reservar la franja para errores.
    const errorMessage = ['error', 'ackError', 'actionError'].includes(message) ? tr(message) : '';
    const statusText = [errorMessage, stale ? tr('stale') : ''].filter(Boolean).join(' · ');
    $('hpStatus').textContent = statusText; $('hpStatus').classList.toggle('hp-error', Boolean(statusText));
    if (editing() && !deciding) { renderDeferred = true; return; }
    renderDeferred = false;
    const buckets = { attention: requests.filter(x => ['pendiente', 'recibida'].includes(x.estado)), printing: requests.filter(x => x.estado === 'en_impresion'), history: recent };
    const tabs = [['attention', buckets.attention.length], ['printing', buckets.printing.length], ['history', historialHasta ? buckets.history.length : '…']];
    const focusedTab = $('hpTabs').contains(document.activeElement) ? document.activeElement.dataset.tab : null;
    const tabsHtml = tabs.map(([key, count]) => `<button type="button" class="hp-tab" id="hpTab-${key}" role="tab" data-tab="${key}" aria-selected="${activeView === key}" aria-controls="hpList" tabindex="${activeView === key ? '0' : '-1'}">${esc(tr(key))}<span class="hp-tab-count">${count}</span></button>`).join('');
    if ($('hpTabs').innerHTML !== tabsHtml) { $('hpTabs').innerHTML = tabsHtml; if (focusedTab) requestAnimationFrame(() => $('hpTabs').querySelector(`[data-tab="${focusedTab}"]`)?.focus()); }
    $('hpList').setAttribute('aria-labelledby', 'hpTab-' + activeView);
    const items = buckets[activeView] || [];
    if (selectedId && !items.some(x => x.id === selectedId)) { selectedId = null; expanded.clear(); }
    const selected = items.find(x => x.id === selectedId) || null;
    const stateKey = r => r.estado === 'pendiente' ? 'new' : r.estado === 'impresa' ? 'completed' : r.estado === 'cancelada' ? 'cancelled' : r.estado;
    const summary = r => document.documentElement.lang.startsWith('zh') ? tr('productSummary').replace('{products}', r.total_productos).replace('{copies}', r.total_copias) : `${r.total_productos} ${Number(r.total_productos) === 1 ? 'producto' : 'productos'} · ${r.total_copias} ${Number(r.total_copias) === 1 ? 'hablador' : 'habladores'}`;
    const queue = items.map(r => `<button type="button" class="hp-request ${r.estado === 'pendiente' ? 'hp-new' : ''}" data-detail="${esc(r.id)}" aria-current="${selectedId === r.id}"><span class="hp-request-top"><strong>#${esc(r.numero)}</strong><span class="hp-state">${esc(tr(stateKey(r)))}</span></span><span class="hp-request-meta">${esc(requester(r))}<br>${esc(date(r.creado_en))}</span><span class="hp-request-summary">${esc(summary(r))}</span></button>`).join('');
    const emptyKey = activeView === 'attention' ? 'noAttention' : activeView === 'printing' ? 'noPrinting' : leyendoHistorial ? 'loading' : 'noHistory';
    const ack = `<button type="button" data-ack ${n && activeView === 'attention' ? '' : 'hidden'} ${loading || acknowledging || deciding || stale ? 'disabled' : ''}>${esc(tr('ack'))} (${n})</button>`;
    const disabled = syncBusy() || stale || listChanged ? 'disabled' : '';
    const lote = activeView === 'attention' && items.length ? `<button type="button" class="hp-primary" style="width:100%;margin-bottom:10px" data-all ${disabled}>${esc(tr('printAll'))} (${items.length})</button>` : '';
    const copia = activeView === 'history' && selected?.estado === 'impresa' ? `<button type="button" class="hp-primary" data-reprint ${disabled}>${esc(tr('reprint'))} #${esc(selected.numero)}</button>` : '';
    const detail = selected ? requestDetail(selected) + copia : `<div class="hp-empty">${ticketIcon}<p>${esc(tr('selectRequest'))}</p></div>`;
    const html = `<div class="hp-workspace ${selected ? 'has-selection' : ''}"><section class="hp-queue"><div class="hp-queue-head"><h3>${esc(tr(activeView))} (${items.length})</h3>${ack}</div>${lote}${queue || `<div class="hp-empty">${printerIcon}<p>${esc(tr(emptyKey))}</p></div>`}</section><section class="hp-detail-pane">${detail}</section></div>`;
    if ($('hpList').innerHTML !== html) {
      const queueScroll = $('hpList').querySelector('.hp-queue')?.scrollTop || 0;
      const detailScroll = $('hpList').querySelector('.hp-detail-pane')?.scrollTop || 0;
      $('hpList').innerHTML = html;
      const q = $('hpList').querySelector('.hp-queue'), d = $('hpList').querySelector('.hp-detail-pane');
      if (q) q.scrollTop = queueScroll; if (d) d.scrollTop = detailScroll;
    }
  }
  function requestDetail(r) { const d = details.get(r.id), editable = ['pendiente', 'recibida'].includes(r.estado); return `<article data-card="${esc(r.id)}"><button type="button" class="hp-mobile-back" data-back-list>← ${esc(tr('backList'))}</button><div class="hp-detail-head"><div><h3>${esc(tr('request'))} #${esc(r.numero)}</h3><p class="hp-sub">${esc(tr('by'))}: <b>${esc(requester(r))}</b> · ${esc(date(r.creado_en))}</p></div><span class="hp-state">${esc(tr(r.estado === 'pendiente' ? 'new' : r.estado === 'impresa' ? 'completed' : r.estado === 'cancelada' ? 'cancelled' : r.estado))}</span></div><div class="hp-detail-summary"><span class="hp-summary-pill"><b>${esc(r.total_productos)}</b> ${esc(tr('products').toLowerCase())}</span><span class="hp-summary-pill"><b>${esc(r.total_copias)}</b> ${esc(tr('copies').toLowerCase())}</span></div>${r.observaciones ? `<p class="hp-sub"><b>${esc(tr('note'))}:</b> ${esc(r.observaciones)}</p>` : ''}${r.motivo_cancelacion ? `<p class="hp-sub"><b>${esc(tr('reason'))}:</b> ${esc(r.motivo_cancelacion)}</p>` : ''}${r.estado === 'en_impresion' ? `<p class="hp-review-note">${esc(tr('waitPrint'))}</p>` : ''}<div class="hp-detail">${d === undefined ? esc(tr('loading')) : d === null ? `<span class="hp-error">${esc(tr('error'))}</span>` : review(r, d, editable)}</div></article>`; }
  function draft(r, d) { let x = drafts.get(r.id); if (!x) { x = { qty: d.map(p => Number(p.copias)), mix: false, reject: false, reason: '', key: null, fingerprint: null }; drafts.set(r.id, x); } return x; }
  function review(r, d, editable) {
    if (!d.length) return esc(tr('empty')); const x = editable ? draft(r, d) : {qty:d.map(p=>Number(p.copias))}; const disabled = (!editable || deciding || stale) ? 'disabled' : '';
    return `<div class="hp-line"><strong>${esc(tr('total'))}: <span data-total>${x.qty.reduce((a, b) => a + b, 0)}</span></strong></div><table class="hp-review-table"><thead><tr><th>${esc(tr('article'))}</th><th>${esc(tr('price'))}</th><th>${esc(tr('requested'))}</th></tr></thead><tbody>${d.map((p, i) => `<tr><td><strong>${esc(p.nombre_producto)}</strong><div class="hp-sub">${esc(p.codigo_barras || p.codigo_producto)}</div></td><td data-label="${esc(tr('price'))}"><b>${fmt(p.precio_usd)}</b></td><td data-label="${esc(tr('requested'))}">${editable ? `<span class="hp-qty"><input type="number" inputmode="numeric" min="1" max="999" step="1" data-qty="${i}" aria-label="${esc(tr('requested') + ' ' + p.nombre_producto)}" value="${x.qty[i]}" ${disabled}><span class="hp-arrows"><button type="button" data-step="1" data-i="${i}" aria-label="+" ${disabled}>▲</button><button type="button" data-step="-1" data-i="${i}" aria-label="−" ${disabled}>▼</button></span></span>` : esc(p.copias)}</td></tr>`).join('')}</tbody></table>${editable ? `<label class="hp-mix"><input type="checkbox" data-mix ${x.mix ? 'checked' : ''} ${disabled}>${esc(tr('mix'))}</label><p class="hp-review-note">${esc(tr('printHint'))}</p>${x.reject ? `<label>${esc(tr('reason'))}<textarea class="hp-reason" data-reason maxlength="1000" rows="2" ${disabled}>${esc(x.reason)}</textarea></label><div class="hp-review-actions"><button type="button" data-back ${disabled}>${esc(tr('back'))}</button><button type="button" class="hp-reject" data-reject-yes ${disabled}>${esc(tr('rejectYes'))}</button></div>` : `<div class="hp-review-actions"><button type="button" class="hp-reject" data-reject ${disabled}>${esc(tr('reject'))}</button><button type="button" class="hp-primary" data-print ${disabled}>${esc(tr('print'))}</button></div>`}` : ''}`;
  }
  function rowContext(e) { const card = e.target.closest('[data-card]'); if (!card) return {}; const r = requests.find(z => z.id === card.dataset.card); return { card, r, x: r && drafts.get(r.id), d: r && details.get(r.id) }; }
  function updateTotal(card, x) { const t = card.querySelector('[data-total]'); if (t) t.textContent = x.qty.reduce((a, b) => a + b, 0); }
  $('hpList').addEventListener('input', e => { const { card, x } = rowContext(e); if (!x || deciding) return; if (e.target.matches('[data-qty]')) { const n = Number(e.target.value), i = Number(e.target.dataset.qty); if (Number.isInteger(n) && n >= 1 && n <= 999) { x.qty[i] = n; e.target.setCustomValidity(''); updateTotal(card, x); } else e.target.setCustomValidity(tr('invalid')); } else if (e.target.matches('[data-reason]')) x.reason = e.target.value; });
  $('hpList').addEventListener('change', e => { const { card, x } = rowContext(e); if (!x || deciding) return; if (e.target.matches('[data-mix]')) x.mix = e.target.checked; if (e.target.matches('[data-qty]') && !e.target.checkValidity()) { e.target.value = x.qty[Number(e.target.dataset.qty)]; e.target.setCustomValidity(''); updateTotal(card, x); } });
  const intentos = new Map();
  async function enviarGrupo(reimprimir) {
    if (!admin || syncBusy() || stale || listChanged) return;
    const g = generation;
    const lista = reimprimir ? recent.filter(r=>r.id===selectedId && r.estado==='impresa') : requests.filter(r=>['pendiente','recibida'].includes(r.estado));
    if (!lista.length) return;
    if (!reimprimir && lista.some(r=>drafts.get(r.id)?.reject)) return alert(tr('resolveDraft'));
    if ($('hpList').querySelector('[data-qty]:invalid')) return alert(tr('invalid'));
    const total = lista.reduce((sum,r)=>sum+(drafts.get(r.id)?.qty.reduce((a,b)=>a+b,0) ?? Number(r.total_copias)),0);
    const pregunta = reimprimir ? `${tr('copyConfirm')} #${lista[0].numero}?` : `${tr('batchConfirm')}: ${lista.length} · ${total} ${tr('copies')}?`;
    if (!confirm(pregunta)) return;
    let enviadas=0;
    deciding=true; message=''; render();
    try {
      for (const r of lista) {
        if (g!==generation || !admin) return;
        const x=drafts.get(r.id), d=details.get(r.id);
        const ajustes=!reimprimir && x ? d.map((p,i)=>({codigo_producto:p.codigo_producto,copias:x.qty[i]})) : null;
        const datos=reimprimir ? {} : {p_intercalar:!!x?.mix,p_ajustes:ajustes};
        const clave=JSON.stringify([uid,r.id,reimprimir,datos]);
        if (!intentos.has(clave)) intentos.set(clave,crypto.randomUUID());
        const {error}=await db.rpc(reimprimir?'impresion_reimprimir_solicitud':'impresion_autorizar_solicitud',{
          p_solicitud_id:r.id,p_clave_operacion:intentos.get(clave),...datos
        });
        if (g!==generation) return;
        if (error) throw error;
        intentos.delete(clave); enviadas++;
        if (!reimprimir) {
          r.estado='en_impresion'; drafts.delete(r.id); cambios.add(r.id);
          alertRows=alertRows.filter(z=>z.id!==r.id);
        }
      }
      alert(`${tr('queuedOk')}: ${enviadas}`);
    } catch(e) {
      if (g!==generation) return;
      cargaCompleta=true; message='actionError';
      alert(`${tr('batchFail')}: ${enviadas}/${lista.length}. ${tr('actionError')}\n${e.message}`);
    } finally {
      if (g===generation) { deciding=false; render(); if (!reimprimir || queued) await refresh(true); }
    }
  }
  $('hpList').addEventListener('click',e=>{
    const boton=e.target.closest('[data-all],[data-reprint]');
    if (boton && !boton.disabled) void enviarGrupo(boton.hasAttribute('data-reprint'));
  });
  async function decide(r, x, d, reject) {
    if (!admin || deciding || loading || stale || !['pendiente', 'recibida'].includes(r.estado)) return; const g = generation; deciding = true; message = ''; render(); try {
      let args, fn; if (reject) { const reason = x.reason.trim(); if (!reason) throw Error(tr('needReason')); fn = 'impresion_solicitud_cambiar_estado'; args = { p_solicitud_id: r.id, p_nuevo_estado: 'cancelada', p_motivo: reason }; } else { const ajustes = d.map((p, i) => ({ codigo_producto: p.codigo_producto, copias: x.qty[i] })); const fingerprint = JSON.stringify([x.mix, ajustes]); if (x.fingerprint !== fingerprint) { x.key = crypto.randomUUID(); x.fingerprint = fingerprint; } fn = 'impresion_autorizar_solicitud'; args = { p_solicitud_id: r.id, p_clave_operacion: x.key, p_intercalar: x.mix, p_ajustes: ajustes }; }
      const { error } = await db.rpc(fn, args); if (error) throw error; if (g !== generation) return;
      message = reject ? 'rejected' : 'authorized'; expanded.delete(r.id); drafts.delete(r.id);
      if (reject) { requests = requests.filter(z => z.id !== r.id); invalidarHistorial(); }
      else r.estado = 'en_impresion';
      alertRows = alertRows.filter(z => z.id !== r.id);
      // Si el evento llegó durante la RPC ya está agrupado. Si llega después,
      // ignorar sólo el eco exacto; una transición posterior sí debe procesarse.
      if (!cambios.has(r.id)) ecos.set(r.id, { estado: reject ? 'cancelada' : 'en_impresion', hasta: Date.now() + 10000 });
      cambios.add(r.id);
    } catch (e) { if (g === generation) { cargaCompleta = true; invalidarHistorial(); message = 'actionError'; console.warn('Decisión impresión:', e); } } finally { if (g === generation) { deciding = false; render(); await refresh(true); } }
  }
  async function allRows(build) { const out = []; for (let from = 0; ; from += 500) { const { data, error } = await build().range(from, from + 499); if (error) throw error; out.push(...(data || [])); if (!data || data.length < 500) return out; } }
  function reset() {
    generation++; admin = false; printRole = null; uid = null; editor?.reset();
    clearInterval(transferPoll); ++transferRead; transferBusy = false;
    abiertas = 0; pendientes = []; vistas.clear(); sincronizarTransfer();
    clearInterval(poll); poll = null; clearTimeout(debounce); debounce = null; stopAlarm();
    if (channel) { db.removeChannel(channel); channel = null; }
    cambios.clear(); ecos.clear(); intentos.clear(); cargaCompleta = true; invalidarHistorial(); leyendoHistorial = false;
    requests = []; recent = []; alertRows = []; alertKnown = false; alertError = false; alertLoading = false;
    renderDeferred = false; revision = 0; listChanged = false; lastAlertAt = 0; drafts.clear(); deciding = false;
    activeView = 'attention'; selectedId = null; viewed.clear(); details.clear(); expanded.clear();
    loading = false; queued = false; acknowledging = false; stale = false; message = '';
    if (dlg.open) dlg.close(); if (transferDlg.open) transferDlg.close(); render();
  }
  async function refresh(keepMessage = false) {
    if (!admin) return; if (syncBusy()) { queued = true; return; }
    clearTimeout(debounce); debounce = null; queued = false;
    const g = generation, rev = revision; loading = true; if (keepMessage !== true && !['authorized', 'rejected', 'actionError'].includes(message)) message = ''; render(); try {
      const { data: p, error: pe } = await db.from('perfiles').select('rol').eq('id', uid).maybeSingle(); if (g !== generation) return; if (pe) throw pe; if (p?.rol !== printRole) { reset(); return; }
      const parcial = !cargaCompleta && !stale && cambios.size > 0 && cambios.size <= 30;
      const ids = new Set(cambios);
      let rows = await allRows(() => {
        let q = db.from('impresion_solicitudes').select(camposCola).in('estado', ['pendiente', 'recibida', 'en_impresion']);
        if (parcial) q = q.in('id', [...ids]);
        return q.order('creado_en').order('id');
      });
      if (g !== generation) return;
      if (revision !== rev) { queued = true; return; }
      if (parcial) rows = requests.filter(r => !ids.has(r.id)).concat(rows)
        .sort((a,b) => Date.parse(a.creado_en) - Date.parse(b.creado_en) || String(a.id).localeCompare(String(b.id)));
      cambios.clear(); cargaCompleta = false;
      requests = rows; stale = false; listChanged = false;
      void cargarHistorial();
      if (message === 'error') message = '';
      alertRows = rows.filter(r => ['pendiente', 'recibida'].includes(r.estado)).map(r => ({ id: r.id, estado: r.estado })); alertKnown = true; alertError = false; lastAlertAt = Date.now();
      for (const id of drafts.keys()) if (!requests.some(r => r.id === id && ['pendiente', 'recibida'].includes(r.estado))) drafts.delete(id);
    } catch (e) { if (g === generation) { stale = true; message = 'error'; console.warn('Recepción impresión:', e); } } finally { if (g === generation) { loading = false; render(); finishSync(); } }
  }
  // Los eventos próximos se agrupan. El estado del modal se evalúa al ejecutar.
  function schedule() {
    if (!admin) return;
    queued = true; clearTimeout(debounce);
    debounce = setTimeout(() => {
      debounce = null;
      if (!admin || !queued || syncBusy()) return;
      if (dlg.open && !document.hidden && hostVisible()) {
        if (editing()) return; // focusout/close reanudan la sincronización.
        void refresh(true);
      } else void refreshAlerts();
    }, 500);
  }
  function reconciliar() {
    if (!admin) return;
    cargaCompleta = true; invalidarHistorial(); revision++; listChanged = true; schedule();
  }
  function cambioSolicitud(evento) {
    const { id, estado } = evento.new || {};
    if (!id || !estado || evento.eventType === 'DELETE') { reconciliar(); return; }
    for (const [k, eco] of ecos) if (eco.hasta <= Date.now()) ecos.delete(k);
    const eco = ecos.get(id);
    ecos.delete(id);
    if (eco?.estado === estado && evento.eventType === 'UPDATE') return;
    if (['cancelada','impresa'].includes(estado) || recent.some(r => r.id === id)) invalidarHistorial();
    listChanged = true; revision++;
    if (!dlg.open && alertKnown && !alertError && !syncBusy() && !queued) {
      // El evento ya contiene ambos campos de la alerta. No descargar la cola.
      alertRows = alertRows.filter(r => r.id !== id);
      if (['pendiente','recibida'].includes(estado)) alertRows.push({id,estado});
      render(); return;
    }
    cambios.add(id); render(); schedule();
  }
  async function applySession(session, verifiedProfile) {
    const next = session?.user?.id || null; reset(); if (!next) return;
    uid = next; readViewed(); const g = generation;
    try {
      const { data, error } = verifiedProfile !== undefined ? { data: verifiedProfile, error: null } : await db.from('perfiles').select('rol,nombre_visible').eq('id', next).maybeSingle();
      if (g !== generation) return; if (error) throw error;
      if (!['admin', 'supervisor'].includes(data?.rol) || (consultaApp && typeof esAlmacen==='function' && esAlmacen())) return;
      printRole = data.rol; admin = true; render();
      if (printRole === 'admin') {
        leerVistas();
        void consultarTransfer();
        transferPoll = setInterval(() => {
          if (!transferDlg.open || !transferDlg.querySelector('.trOrders')) void consultarTransfer();
        },12000);
      }
      channel = db.channel('hg-impresion-admin-' + next + '-' + g)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'impresion_solicitudes' }, evento => {
          if (g === generation) cambioSolicitud(evento);
        }).subscribe(status => { if (g === generation && status === 'SUBSCRIBED') reconciliar(); });
      schedule();
    } catch (e) { if (g === generation) { console.warn('Permiso impresión:', e); poll = setTimeout(() => { if (g === generation) applySession(session); }, 15000); } }
  }
  function openCenter(d) { if (!admin || !hostVisible()) return false; if (consultaApp && typeof stopCam === 'function') stopCam(); if (!d.open) d.showModal(); render(); unlock(); return true; }
  tickets.onclick = () => { cargaCompleta = true; activeView = 'attention'; selectedId = null; if (openCenter(dlg)) refresh(); };
  transfers.onclick = () => { if (consultaApp) window.hgTransfer?.abrir(); else location.href='consulta.html?aviso=transferencia'; };
  $('hgTransferClose').onclick = () => transferDlg.close();
  $('hpClose').onclick = () => dlg.close();
  dlg.addEventListener('close', () => { render(); if (admin && queued) schedule(); });
  $('hpList').addEventListener('focusout', () => {
    // No reconstruir el DOM antes de que termine el clic que ocasionó el blur.
    if (queued || listChanged) schedule();
    else if (renderDeferred) { const g = generation; setTimeout(() => { if (g === generation && !editing()) render(); }, 500); }
  });
  async function openEditor(r) { if (!editor || !admin || !hostVisible()) return; const g = generation; try { await editor.open(uid, printRole, r); } catch (e) { if (g === generation) { message = 'error'; render(); console.warn('Habladores:', e); } } }
  $('hpCreate').onclick = () => openEditor(null);
  function activateTab(key) { if (deciding || !['attention', 'printing', 'history'].includes(key)) return; activeView = key; selectedId = null; expanded.clear(); render(); if (key === 'history' && !loading) void cargarHistorial(); requestAnimationFrame(() => $('hpTabs').querySelector(`[data-tab="${key}"]`)?.focus()); }
  function focusSelection(id, detailOnMobile = true) { requestAnimationFrame(() => { const mobile = window.matchMedia('(max-width:700px)').matches; const target = mobile && detailOnMobile ? $('hpList').querySelector('[data-back-list]') : [...$('hpList').querySelectorAll('[data-detail]')].find(x => x.dataset.detail === id); target?.focus(); }); }
  $('hpTabs').onclick = e => { const tab = e.target.closest('[data-tab]'); if (tab) activateTab(tab.dataset.tab); };
  $('hpTabs').onkeydown = e => { const order = ['attention', 'printing', 'history'], current = order.indexOf(activeView); let next = null; if (e.key === 'ArrowRight') next = order[(current + 1) % order.length]; if (e.key === 'ArrowLeft') next = order[(current + order.length - 1) % order.length]; if (e.key === 'Home') next = order[0]; if (e.key === 'End') next = order[order.length - 1]; if (next) { e.preventDefault(); activateTab(next); } };
  $('hpList').onclick = async e => { if (e.target.closest('[data-back-list]')) { const id = selectedId; selectedId = null; expanded.clear(); render(); focusSelection(id, false); return; } if (e.target.closest('[data-ack]')) { await acknowledge(); return; } const action = e.target.closest('[data-step],[data-print],[data-reject],[data-reject-yes],[data-back]'); if (action) { const { card, r, x, d } = rowContext(e); if (!r || !x || !d || deciding || stale || !['pendiente', 'recibida'].includes(r.estado)) return; if (action.matches('[data-step]')) { const i = Number(action.dataset.i); x.qty[i] = Math.max(1, Math.min(999, x.qty[i] + Number(action.dataset.step))); const input = card.querySelector('[data-qty="' + i + '"]'); input.value = x.qty[i]; input.setCustomValidity(''); updateTotal(card, x); return; } if (action.matches('[data-reject]')) { x.reject = true; render(); $('hpList').querySelector('[data-reason]')?.focus(); return; } if (action.matches('[data-back]')) { x.reject = false; render(); return; } if (action.matches('[data-print]') && [...card.querySelectorAll('[data-qty]')].some(i => !i.reportValidity())) return; if (action.matches('[data-reject-yes]') && !x.reason.trim()) { const reason = card.querySelector('[data-reason]'); reason.setCustomValidity(tr('needReason')); reason.reportValidity(); reason.setCustomValidity(''); return; } await decide(r, x, d, action.matches('[data-reject-yes]')); return; } const prep = e.target.closest('[data-prepare]'); if (prep) { const r = requests.find(x => x.id === prep.dataset.prepare); if (r && !stale && r.estado !== 'en_impresion') await openEditor(r); return; } const b = e.target.closest('[data-detail]'); if (!b || !admin) return; const id = b.dataset.detail, g = generation; selectedId = id; expanded.clear(); expanded.add(id); render(); focusSelection(id); if (details.has(id) && details.get(id) !== null) return; details.delete(id); try { const a = await allRows(() => db.from('impresion_solicitudes_detalle').select('nombre_producto,presentacion,codigo_producto,codigo_barras,precio_usd,precio_bs,copias,posicion').eq('solicitud_id', id).order('posicion')); if (g === generation) { details.set(id, a); render(); if (selectedId === id && !editing()) focusSelection(id); } } catch (e) { if (g === generation) { details.set(id, null); render(); if (selectedId === id && !editing()) focusSelection(id); } } };
  async function acknowledge() { if (!admin || acknowledging || deciding || loading || stale) return; const ids = pending().map(x => x.id); if (!ids.length) return; const g = generation; acknowledging = true; message = ''; render(); try { const { error } = await db.rpc('impresion_solicitudes_reconocer', { p_solicitudes_ids: ids }); if (error) throw error; if (g !== generation) return; message = 'ok'; } catch (e) { if (g === generation) { message = 'ackError'; stale = true; console.warn('Reconocer impresión:', e); } } finally { if (g === generation) { acknowledging = false; render(); await refresh(true); } } }
  new MutationObserver(() => { render(); editor?.applyLang(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  if (consultaApp) new MutationObserver(render).observe(consultaApp, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('online', reconciliar); document.addEventListener('visibilitychange', () => { if (!document.hidden && admin) { render(); if (queued || (dlg.open && (listChanged || stale)) || !alertKnown || alertError || Date.now() - lastAlertAt > 60000) reconciliar(); } });
  // No consultas dentro del callback de Auth: se difieren para evitar el bloqueo interno del SDK.
  let authVersion = 0;
  if (consultaApp) {
    // Consulta ya leyó el perfil desde Supabase. No repetir esa lectura al iniciar.
    window.hgSyncImpresionConsulta = (u, profile) => {
      ++authVersion;
      if (!u || !profile || !['admin', 'supervisor'].includes(profile.rol)) { reset(); return; }
      if (admin && uid === u.id && printRole === profile.rol) { render(); return; }
      // Con perfil explícito, applySession muestra los iconos antes de cualquier await de red.
      void applySession({ user: u }, profile);
    };
    const sub = db.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (uid && session?.user?.id && session.user.id !== uid)) { ++authVersion; reset(); }
    });
    authSub = sub.data?.subscription;
    // Si el HTML terminó su inicio antes de cargar este JS, recuperar el perfil ya validado.
    if (typeof user !== 'undefined' && user && typeof hasProfile !== 'undefined' && hasProfile && hostVisible()) {
      window.hgSyncImpresionConsulta(user, { rol: role, nombre_visible: $('meName')?.textContent || '' });
    }
  } else {
    const sub = db.auth.onAuthStateChange((event, session) => { if (event === 'TOKEN_REFRESHED' && session?.user?.id === uid) return; if (event === 'SIGNED_IN' && session?.user?.id === uid && admin) return; const v = ++authVersion; reset(); setTimeout(() => { if (v === authVersion) applySession(session); }, 0); }); authSub = sub.data?.subscription;
    const v = authVersion; db.auth.getSession().then(({ data, error }) => { if (!error && v === authVersion) applySession(data.session); }).catch(console.warn);
  }
  window.addEventListener('pagehide', () => { ++authVersion; reset(); });
  window.addEventListener('pageshow', event => { if (event.persisted) { const v = ++authVersion; db.auth.getSession().then(({ data, error }) => { if (!error && v === authVersion) applySession(data.session); }).catch(console.warn); } });
})();
