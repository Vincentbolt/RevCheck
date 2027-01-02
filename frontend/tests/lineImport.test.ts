import {expect,test} from 'vitest';
import {convertRows,readRows} from '../src/components/LineImport';
import {orderPreview} from '../src/lib/orderPreview';

const map={description:'Item',unit:'UOM',quantity:'Qty',unitPrice:'Rate'};
const header='Item,UOM,Qty,Rate,Currency\r\n';
test('CSV preserves quoted commas and decimal strings',()=>{
  const rows=readRows(header+'"Tray, ""small""",PCS,10,12.35,INR');
  expect(convertRows(rows,map,'INR')[0]).toMatchObject({description:'Tray, "small"',unitPrice:'12.35'});
});
test('reject ambiguous columns, invalid pricing and mismatched currencies',()=>{
  expect(()=>readRows('item,item\na,b')).toThrow();
  for(const text of ['Tray,PCS,10,1,USD','Tray,PCS,-1,10,INR','Tray,PCS,10,,INR','"Tray,PCS,10,1,INR'])
    expect(()=>convertRows(readRows(header+text),map,'INR')).toThrow();
});
test('tax is applied after both discounts and half-cent lines round up',()=>{
  expect(orderPreview([{quantity:'10',unitPrice:'100',discountPct:'10'}],'10','18')).toEqual({subtotal:900,tax:145.8,total:955.8});
  expect(orderPreview([{quantity:'1',unitPrice:'1.005',discountPct:'0'}],'0','0').total).toBe(1.01);
});
