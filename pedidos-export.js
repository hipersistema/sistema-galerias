'use strict';
async function exportarPedido(tipo, pedido) {
    const filas = [
        ['PEDIDO-GALERIA.TRAKI'],
        ['Proveedor',pedido.proveedor,'','Comprador',pedido.comprador],
        ['Fecha',new Date(pedido.fecha).toLocaleDateString('es-VE')],
        ['NO.','Nombre','Cantidad','Tamaño','Precio','Sub total','NOTA'],
        ...pedido.lineas.map((l,i)=>[i+1,l.nombre,l.cantidad,
            l.tipo+(l.factor>1?' × '+l.factor:''),'','',l.nota||'']),
        ['Observaciones',pedido.notas]
    ];
    const nombre='PEDIDO_'+pedido.proveedor.replace(/[^\p{L}\d]+/gu,'_').slice(0,70)+'_'+pedido.fecha.slice(0,10);
    if (tipo==='pdf') {
        const hoja=document.getElementById('impresion');
        const tabla=document.createElement('table');
        hoja.replaceChildren(tabla);
        const cabecera=tabla.createTHead(), cuerpo=tabla.createTBody();
        filas.forEach((fila,i)=>{
            const tr=(i<4?cabecera:cuerpo).insertRow();
            fila.forEach(valor=>{
                const celda=tr.insertCell();
                celda.textContent=valor;
                if (i===0||i===3) celda.style.fontWeight='bold';
            });
            tr.lastChild.colSpan=8-fila.length;
        });
        window.print();
    } else if (tipo==='csv') {
        const campo=x=>{
            const valor=String(x??'');
            return '"'+(/^\s*[=+@-]/.test(valor)?"'":'')+valor.replaceAll('"','""')+'"';
        };
        const texto=filas.map(f=>Array.from({length:7},(_,i)=>campo(f[i])).join(';')).join('\r\n');
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob(['\uFEFF',texto],{type:'text/csv;charset=utf-8'}));
        a.download=nombre+'.csv';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    } else {
        if (!window.ExcelJS) await new Promise((resolve,reject)=>{
            const script=document.createElement('script');
            script.src='https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
            script.onload=resolve;
            script.onerror=reject;
            document.head.append(script);
        });
        const libro=new ExcelJS.Workbook();
        const hoja=libro.addWorksheet('Pedido');
        hoja.columns=[8,44,13,20,16,16,32].map(width=>({width}));
        hoja.addRows(filas);
        for (const rango of ['A1:G1','B2:C2','E2:G2','B3:G3',`B${filas.length}:G${filas.length}`]) hoja.mergeCells(rango);
        hoja.eachRow((row,i)=>{
            row.height=i===1?28:36;
            row.eachCell(cell=>{
                cell.alignment={wrapText:true,vertical:'middle'};
                if (i===1||i===4) cell.font={bold:true,size:i===1?15:11};
                if (i>=4) cell.border=Object.fromEntries(['top','right','bottom','left'].map(k=>[k,{style:'thin'}]));
            });
        });
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()]));
        a.download=nombre+'.xlsx';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
}
