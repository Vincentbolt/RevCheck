export type Mode = 'bom'|'release'|'matrix';
export const headers = {
  bom:['assembly','component','revision','unit','quantity'],
  release:['part','revision','unit','date','quantity'],
  matrix:['style','colour','size','quantity']
};
type Totals = Map<string,bigint>;
const scale=10000n;
const add=(m:Totals,k:string,v:bigint)=>m.set(k,(m.get(k)??0n)+v);
const format=(x:bigint)=>(x<0n?'-':'')+((x<0n?-x:x)/scale).toString()+('.'+((x<0n?-x:x)%scale).toString().padStart(4,'0')).replace(/\.?0+$/,'');

function totals(mode:Mode,[head,...rows]:string[][]) {
  if(JSON.stringify(head)!==JSON.stringify(headers[mode])) throw Error('Use exactly these headers in order: '+headers[mode].join(','));
  const result:Totals=new Map();
  for(const row of rows) {
    const keys=row.slice(0,-1), value=row[row.length-1];
    if(keys.some(v=>!v || v.length>100) || !/^\d{1,12}(?:\.\d{1,4})?$/.test(value)) throw Error('Fill every cell. Use non-negative quantities with at most four decimal places.');
    const [whole,fraction='']=value.split('.');
    const qty=BigInt(whole)*scale+BigInt(fraction.padEnd(4,'0'));
    if(mode==='matrix' && qty%scale!==0n) throw Error('Garment counts must be whole numbers.');
    if(mode==='release') {
      const day=keys[3];
      if(!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day)
        throw Error('Use a valid delivery date in YYYY-MM-DD format.');
    }
    const key=JSON.stringify(keys);
    if(mode==='bom' && keys[0]===keys[1]) throw Error('An assembly cannot contain itself.');
    if(mode!=='release' && result.has(key)) throw Error('Repeated row for '+keys.join(' / ')+'. Consolidate duplicates before comparing.');
    add(result,key,qty);
  }
  return result;
}

// Delivery commitments are cumulative at each deadline. Later shipments cannot conceal an earlier gap.
export function compareSchedule(mode:Mode,agreed:string[][],received:string[][]) {
  const a=totals(mode,agreed), b=totals(mode,received);
  const priorA:Totals=new Map(), priorB:Totals=new Map();
  return [...new Set([...a.keys(),...b.keys()])].sort().flatMap(key=>{
    const parts=JSON.parse(key) as string[];
    let x=a.get(key)??0n,y=b.get(key)??0n;
    if(mode==='release') {
      const group=JSON.stringify(parts.slice(0,-1));
      x=add(priorA,group,x).get(group)!; y=add(priorB,group,y).get(group)!;
    }
    return x===y ? [] : [{key,label:parts.join(' / '),expected:format(x),actual:format(y),difference:format(y-x)}];
  });
}
