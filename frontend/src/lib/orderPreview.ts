// Mirror the server's half-up rounding at each line and after order discount + tax.
type Line = {quantity:string;unitPrice:string;discountPct:string};
function scaled(value:string, places:number) {
  const [whole,fraction='']=value.trim().split('.');
  if (!/^\d{0,14}(\.\d*)?$/.test(value.trim())) return 0n;
  return BigInt(whole+fraction.padEnd(places,'0').slice(0,places));
}
const halfUp=(amount:bigint,denominator:bigint)=>(amount+denominator/2n)/denominator;
function cents(line:Line) {
  const product=scaled(line.quantity,4)*scaled(line.unitPrice,4);
  return halfUp(product*(10000n-scaled(line.discountPct,2)),10000000000n);
}
export const lineAmount=(line:Line)=>Number(cents(line))/100;
export function orderPreview(lines:Line[], discount:string,taxPct:string) {
  const sum=lines.reduce((s,l)=>s+cents(l),0n);
  const taxable=sum*(10000n-scaled(discount,2));
  const tax=taxable*scaled(taxPct,2);
  return {subtotal:Number(sum)/100,tax:Number(halfUp(tax,100000000n))/100,
    total:Number(halfUp(taxable*10000n+tax,100000000n))/100};
}
