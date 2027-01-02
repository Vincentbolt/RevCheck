import {expect,test} from 'vitest';
import {compareSchedule,headers} from '../src/lib/schedule';
test('garment mix differences survive matching totals',()=>{
 const a=[headers.matrix,['S','Blue','M','10'],['S','Blue','L','20']];
 const b=[headers.matrix,['S','Blue','M','15'],['S','Blue','L','15']];
 expect(compareSchedule('matrix',a,b).map(r=>r.difference)).toEqual(['-5','5']);
 expect(()=>compareSchedule('matrix',a,[...a,a[1]])).toThrow();
});
test('late release shows the earlier gap only',()=>{
 const row=(date:string,n:string)=>['Part','B','EA',date,n];
 const a=[headers.release,row('2027-01-01','50')];
 const b=[headers.release,row('2027-01-02','20'),row('2027-01-01','30')];
 expect(compareSchedule('release',a,b).map(r=>r.difference)).toEqual(['-20']);
 expect(()=>compareSchedule('release',a,[headers.release,row('2027-02-30','1')])).toThrow();
});
test('component revision and decimal precision are preserved',()=>{
 const a=[headers.bom,['Kit','Ring','A','kg','1.0001']];
 const b=[headers.bom,['Kit','Ring','B','kg','1.0000']];
 expect(compareSchedule('bom',a,b).map(r=>r.difference)).toEqual(['-1.0001','1']);
});
