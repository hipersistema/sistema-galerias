'use strict';
self.onmessage = async ({data:{headers,rows}}) => {
  try {
    importScripts('https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Inventario',{views:[{state:'frozen',ySplit:1}]});
    sheet.columns = [9,48,19,30,24,20,20,18,18,18,32,48,27].map((width,i)=>({width,header:headers[i]}));
    sheet.getColumn(13).numFmt = 'dd/mm/yyyy';
    sheet.getRow(1).font = {bold:true,color:{argb:'FFFFFFFF'}};
    sheet.getRow(1).fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF006641'}};
    sheet.autoFilter = 'A1:M1';
    rows.forEach((row,index)=>sheet.addRow([index+1,...row]));
    const buffer = await book.xlsx.writeBuffer();
    self.postMessage(buffer,[buffer.buffer || buffer]);
  } catch { self.postMessage(null); }
};
