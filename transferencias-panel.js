'use strict';
window.hgPanelTransfer = function({permisos,uid,texto:L,boton,principal,fecha,pantalla,vista,llamar,ejecutar,validar}) {
  const sistemas=permisos.sistemas;
  const b=(a,label,clase)=>boton('op-'+a,label,clase);
  const nombres={pendientes:['Pendientes','待录入'],tandas:['Tandas','批次'],reempaques:['Reempaques','退回'],movimientos:['Movimientos','流转记录'],devolver:['Registrar reempaque','登记退货']};
  const estados={preparacion:['En preparación','准备中'],proceso:['En proceso','处理中'],liquidada:['Liquidada','已结算'],anulada:['Anulada','已取消']};
  const eventos={crear_tanda:['Creada','新建'],asumir:['Reasignada','接手'],proceso:estados.proceso,liquidar:estados.liquidada,anular:estados.anulada};
  const rutas=[L('02 Depósito → 01 Piso de Venta','02 仓库 → 01 卖场'),L('01 Piso de Venta → 02 Depósito','01 卖场 → 02 仓库')];
  const ruta=i=>rutas[Number(!!i)];
  const estado=t=>L(...estados[t.estado]);
  const vacio=()=>`<small>${L('Sin registros para esta selección.','没有匹配记录。')}</small>`;
  const medida=p=>p.factor&&p.total%p.factor===0?p.factor:1;
  let dia=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date());
  let seccion,filas=[],config,inversa=false,lote,grupos=[],clave;
  const barra=()=>`<div class="row tabs">${Object.keys(nombres).filter(k=>k!=='devolver').map(k=>boton('panel:'+k,L(...nombres[k]),k===seccion?'activo':'')).join('')}</div>`;
  const encabezado=()=>`<div class="row">${permisos.solicitar?boton('crear',L('Nueva solicitud','新申请'),'primary'):''}
    ${boton('lista',permisos.preparar?L('Volver a solicitudes','返回订单'):L('Solicitudes','订单'))}
    ${b('actualizar',L('Actualizar','刷新'))}</div>${permisos.preparar?'':barra()}`;
  const buscador=()=>`<label>${L('Buscar por producto, código o persona','按商品、编码或姓名搜索')}<input type="search" id="trFiltro"></label>`;
  const selectorFecha=()=>`<label>${seccion==='tandas'?L('Activas y cierre del día','当前及当天结算'):seccion==='devolver'?L('Fecha del despacho','发货日期'):L('Fecha','日期')}<input type="date" value="${dia}" id="trFecha"></label>`;
  const persona=p=>`#${p.pedido} · ${esc(p.solicitante)} · ${esc(p.encargado)}`;
  function detalleMov(m){
    const ajuste=m.ajuste||{};
    const motivos={insuficiente:L('Existencia insuficiente','库存不足'),agotado:L('Sin existencia','无库存'),no_localizado:L('No localizado','未找到'),averiado:L('Mercancía averiada','商品损坏'),otro:L('Otro motivo','其他原因')};
    return `<small>${persona(m)} · ${fecha(m.creado)}</small>
      ${m.nota?`<small>${esc(m.nota)}</small>`:''}
      ${ajuste.motivo?`<small class="late">${L('Faltante','缺货')}: ${esc(motivos[ajuste.motivo])} ${esc(ajuste.nota)}</small>`:''}
      ${m.de_piso?`<small>${L('Del resguardo','暂存')}: ${m.de_piso} · ${m.resguardos.map(id=>'#'+id).join(', ')}</small>`:''}`;
  }
  function agrupar(movs){
    const mapa=new Map();
    for(const m of movs){
      let g=mapa.get(m.codigo);
      if(!g){g={codigo:m.codigo,nombre:m.nombre,factor:m.factor,total:0,movimientos:[]};mapa.set(m.codigo,g);}
      if(g.factor!==m.factor)g.factor=null;
      g.total+=m.neto;g.movimientos.push(m);
    }
    return [...mapa.values()].sort((a,b)=>a.codigo.localeCompare(b.codigo));
  }
  function tabla(items,seleccion=false){
    const campos=[L('Código','编码'),L('Descripción','商品'),L('Medida','规格'),L('Cantidad','数量'),L('Total','合计')];
    if(!items.length)return vacio();
    return `<div><div class="posline cab">${campos.map(s=>`<small>${s}</small>`).join('')}</div>`+items.map((g,i)=>{
      const f=medida(g);
      return `<div class="posline">${b('copiar:'+i,esc(g.codigo),'codigo')}
        <div>${seleccion&&sistemas?`<label class="row"><input type="checkbox" data-grupo="${i}" ${g.factor?'checked':'disabled'}>${esc(g.nombre)}</label>`:`<strong>${esc(g.nombre)}</strong>`}
        ${!g.factor?`<small class="error">${L('Verificar equivalencia','需核对规格')}</small>`:''}
        <details><summary>${g.movimientos.length} ${L('mov.','记录')}</summary>${g.movimientos.map(m=>`<small>#${m.pedido} · ${m.neto??m.unidades} ${L('uds.','件')}</small>${m.solicitante?detalleMov(m):''}`).join('')}</details></div>
        ${[f,g.total/f,g.total].map((n,j)=>`<strong class="${!j&&f!==g.factor?'late':''}"><small class="movil">${campos[j+2]}</small>${g.factor||j===2?n:'?'}</strong>`).join('')}</div>`;
    }).join('')+'</div>';
  }
  function pendientes(){
    grupos=agrupar(filas.filter(m=>!!m.origen===inversa));
    return `<label>${L('Dirección','方向')}<select id="trSentido">${rutas.map((s,i)=>`<option value="${i}" ${!!i===inversa?'selected':''}>${s} (${filas.filter(m=>!!m.origen===!!i).length})</option>`).join('')}</select></label>
      ${sistemas?`<details><summary>${L('Responsables predeterminados','默认负责人')}</summary><div class="ajuste">
        <label>${L('Depósito','仓库')}<input id="trAlmacen" maxlength="120" value="${esc(config.almacen)}"></label>
        <label>${L('Piso de Venta','卖场')}<input id="trResponsablePiso" maxlength="120" value="${esc(config.piso)}"></label>
        ${b('responsables',L('Guardar responsables','保存负责人'))}</div></details>`:''}
      ${grupos.length?buscador():''}<div id="trResultados">${tabla(grupos,true)}</div>
      ${grupos.length?`<div class="row">${b('exportar',L('Exportar CSV','导出 CSV'))}${sistemas?b('seleccionar',L('Marcar o desmarcar todos','全选或取消')):''}</div>`:''}
      ${sistemas&&grupos.length?principal('op-crear_tanda',L('Crear tanda','新建批次')):''}`;
  }
  function registro(m){
    const tipo=m.origen?L('Reempaque','退回'):L('Salida','出库');
    const destino=m.decision==='piso'?L(`Piso de Venta · ${m.saldo} en resguardo`,`卖场暂存 ${m.saldo}`):m.decision==='inversa'?ruta(true):m.decision==='ajuste'?L('Salida ajustada','已调整出库'):L('Pendiente de Sistemas','待系统处理');
    const devolver=seccion==='devolver';
    return `<div class="line"><div><strong>${esc(m.nombre)}</strong> · ${esc(m.codigo)}<small>${tipo} #${m.id} · ${m.unidades} ${L('unidades','件')}${m.factor>1&&m.unidades%m.factor===0?` · ${m.unidades/m.factor} ${L('emp.','包')} × ${m.factor}`:''}</small>
      ${detalleMov(m)}${m.origen?`<small>${esc(m.responsable)} · ${destino}</small>`:''}
      ${m.tanda?`<small>${L('Tanda','批次')} #${m.tanda}</small>`:''}</div>
      ${devolver?b('devolver:'+m.id,L(`Devolver hasta ${m.unidades-m.devuelto} uds.`,`可退 ${m.unidades-m.devuelto} 件`)):''}
      ${seccion==='reempaques'&&sistemas&&!m.decision?`<div class="row">${b('piso:'+m.id,L('Mantener en piso','保留在卖场'))}
        ${m.tanda_original==null&&m.disponible>=m.unidades?b('ajuste:'+m.id,L('Ajustar pendiente','调整待录入')):''}
        ${m.estado_original==='liquidada'||m.disponible===0?b('inversa:'+m.id,L('Piso a Depósito','退回仓库')):''}</div>`:''}
      ${m.saldo?`<small class="late">${L('Identificar con marcador: PISO DE VENTA','标记为 PISO DE VENTA')}</small>`:''}</div>`;
  }
  function movimientos(){
    if(seccion==='tandas')return filas.map(t=>`<div class="line">${b('tanda:'+t.id,`<span>#${t.id} · ${esc(t.responsable)}${t.posline?' · Posline '+esc(t.posline):''}<small>${ruta(t.inversa)} · ${fecha(t.creado)}</small></span><b class="qty">${estado(t)}</b>`,'item')}</div>`).join('')||vacio();
    const salidas=filas.filter(x=>!x.origen);
    const resumen=seccion==='movimientos'&&salidas.length?`<details><summary>${L('Totales despachados por producto','按商品统计发货量')}</summary>${agrupar(salidas.map(m=>({...m,neto:m.unidades}))).map(g=>`<div class="registro"><span>${esc(g.nombre)}<small>${esc(g.codigo)}</small></span><strong>${g.total} ${L('uds.','件')}</strong></div>`).join('')}</details>`:'';
    return resumen+(filas.map(registro).join('')||vacio());
  }
  async function abrir(s){
    const comprobar=validar();
    const data=await llamar('panel',{seccion:s,dia});comprobar();
    seccion=s;filas=data.filas;config=data.config;lote=null;
    render();
  }
  function render(){
    pantalla(L(...nombres[seccion]),encabezado()+(seccion==='pendientes'?pendientes():selectorFecha()+buscador()+`<div id="trResultados">${movimientos()}</div>`));
    if($('trFecha'))$('trFecha').onchange=e=>{if(e.target.value){dia=e.target.value;ejecutar(()=>abrir(seccion));}};
    if($('trSentido'))$('trSentido').onchange=e=>{inversa=e.target.value==='1';render();};
    if($('trFiltro'))$('trFiltro').oninput=e=>{
      const q=e.target.value.trim().toLowerCase();
      for(const row of $('trResultados').querySelectorAll('.line,.posline:not(.cab),.registro'))row.hidden=!row.textContent.toLowerCase().includes(q);
    };
  }
  function ficha(t){
    lote=t;grupos=t.detalle;
    const actual=grupos[t.paso],f=medida(actual),editable=sistemas&&!t.cerrado&&t.operador===uid;
    pantalla(`${L('Tanda','批次')} #${t.id}`,`<div class="row">${boton('panel:tandas',L('Volver','返回'))}${b('exportar',L('Exportar CSV','导出 CSV'))}</div>
      <div><strong>${ruta(t.inversa)}</strong><small>${estado(t)} · ${esc(t.responsable)} · ${fecha(t.creado)}</small>
        <small>${L('Envía','发货人')}: ${esc(t.envia)} · ${L('Recibe','收货人')}: ${esc(t.recibe)}</small>${t.posline?`<b>Posline #${esc(t.posline)}</b>`:''}</div>
      ${editable?`<div class="line"><small>${t.paso+1} / ${grupos.length}</small><strong>${esc(actual.nombre)}</strong>
        ${b('copiar:'+t.paso,esc(actual.codigo)+' · '+L('Copiar','复制'),'codigo')}
        <div class="row"><span>${L('Medida','规格')} <b class="numero ${f!==actual.factor?'late':''}">${f}</b></span><span>${L('Cantidad','数量')} <b class="numero">${actual.total/f}</b></span><span>Total: ${actual.total}</span></div>
        <div class="row">${t.paso?b('paso:'+(t.paso-1),L('Anterior','上一个')):''}${t.paso+1<grupos.length?b('paso:'+(t.paso+1),L('Siguiente','下一个')):''}</div></div>`:''}
      <details ${editable?'':'open'}><summary>${grupos.length} ${L('productos','商品')} · ${grupos.reduce((n,p)=>n+p.total,0)} ${L('unidades','件')}</summary>${tabla(grupos)}</details>
      ${editable?(t.posline?b('liquidar',L('Confirmar liquidación en Posline','确认已在 Posline 结算'),'primary'):
        `<label>${L('Número de transferencia Posline','Posline 调拨编号')}<input id="trPosline" inputmode="numeric" maxlength="18"></label>${b('proceso',L('Marcar en proceso','标记处理中'),'primary')}`)+b('anular',L('Anular tanda','取消批次'),'error'):
        sistemas&&!t.cerrado?b('asumir',L('Asumir tanda','接手批次')):''}
      <details><summary>${L('Historial','历史')}</summary>${t.eventos.map(e=>`<small>${fecha(e.momento)} · ${esc(e.nombre)} · ${L(...eventos[e.accion])} ${esc(e.motivo)}</small>`).join('')}</details>`);
  }
  function exportar(){
    const lineas=[['Código','Descripción','Unidad de medida','Cantidad de artículos','Total'],...grupos.map(g=>[g.codigo,g.nombre,g.factor?medida(g):'',g.factor?g.total/medida(g):'',g.total])];
    const csv=lineas.map(line=>line.map(c=>'"'+String(c).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    a.download=`Posline-${lote?'tanda-'+lote.id:'pendientes'}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  async function accion(a,arg){
    const comprobar=validar();
    const enviar=async(nombre,d)=>{const r=await llamar(nombre,d);comprobar();return r;};
    const id=Number(arg);
    if(a==='actualizar')return abrir(seccion);
    if(a==='exportar')return exportar();
    if(a==='copiar'){await navigator.clipboard.writeText(grupos[id].codigo);return L('Código copiado','编码已复制');}
    if(a==='responsables'){
      await enviar(a,{almacen:$('trAlmacen').value,piso:$('trResponsablePiso').value});return abrir(seccion);
    }
    if(a==='devolver'){
      const m=filas.find(x=>x.id===id);clave=crypto.randomUUID();
      pantalla(L('Registrar reempaque','登记退货'),`<strong>${esc(m.nombre)}</strong>${detalleMov(m)}
        <label>${L('Unidades recibidas','退回件数')}<input id="trDev" type="number" inputmode="numeric" min="1" max="${m.unidades-m.devuelto}" required></label>
        <div class="row">${boton('panel:devolver',L('Volver','返回'))}${b('recibir:'+id,L('Registrar','登记'),'primary')}</div>`);return;
    }
    if(a==='recibir'){
      if(!$('trDev').checkValidity())throw {local:$('trDev').validationMessage};
      await enviar('devolver',{id,unidades:$('trDev').valueAsNumber,devuelto:filas.find(x=>x.id===id).devuelto,clave});
      await abrir('devolver');return L('Reempaque registrado. Sistemas decidirá el destino.','已登记退回，等待系统处理。');
    }
    if(['piso','inversa','ajuste'].includes(a)){
      if(!confirm(L('¿Confirmar el destino de este reempaque?','确认处理方式？')))return;
      await enviar('resolver',{id,decision:a});return abrir(seccion);
    }
    if(a==='seleccionar'){
      const opciones=[...vista.querySelectorAll('[data-grupo]:enabled')];
      const marcar=opciones.some(x=>!x.checked);opciones.forEach(x=>x.checked=marcar);return;
    }
    if(a==='crear_tanda'){
      const seleccion={};
      const marcados=vista.querySelectorAll('[data-grupo]:checked');
      if(!marcados.length)throw {local:L('Selecciona al menos un producto.','请至少选择一项。')};
      for(const c of marcados)for(const m of grupos[c.dataset.grupo].movimientos)seleccion[m.id]=m.neto;
      if(!confirm(`${ruta(inversa)} · ${marcados.length} ${L('productos seleccionados. ¿Crear tanda?','项，创建批次？')}`))return;
      const t=await enviar(a,{inversa,seleccion});return ficha(await enviar('ver_tanda',{id:t.id}));
    }
    if(a==='tanda')return ficha(await enviar('ver_tanda',{id}));
    const datos={id:lote.id,revision:lote.revision};
    if(a==='asumir'&&!confirm(L('¿Asumir esta tanda?','接手批次？')))return;
    if(a==='proceso'){
      datos.posline=$('trPosline').value.trim();
      if(!/^[1-9]\d{0,17}$/.test(datos.posline))throw {local:L('Indica el número de transferencia de Posline.','请输入 Posline 编号。')};
    }
    if(a==='paso')datos.paso=id;
    if(a==='liquidar'){
      if(!confirm(L(`¿Guardaste la transferencia ${lote.posline} como Liquidada en Posline?`,`已在 Posline 结算 ${lote.posline}？`)))return;
      datos.posline=lote.posline;
    }
    if(a==='anular'){
      datos.motivo=prompt(L('Verifica que no se haya liquidado en Posline. Motivo de anulación:','请确认尚未结算。取消原因：'))?.trim();if(!datos.motivo)return;
    }
    await enviar(a,datos);return ficha(await enviar('ver_tanda',{id:lote.id}));
  }
  return {abrir,accion};
};
