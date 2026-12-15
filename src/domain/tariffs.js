import {intervalData,periodMode} from './intervals.js';
export function cost(g,e,p){const gas=Number.isFinite(g)&&p.gasTariff>=0?g*p.gasTariff:null,elec=Number.isFinite(e)&&p.elecTariff>=0?e*p.elecTariff:null;return {gas,elec,total:gas!=null&&elec!=null?gas+elec:null,...(p.estimated?{estimated:true}:{})}}
export function tariffRows(records,resource){return records.filter(x=>!x.deleted&&x.kind==='profile'&&x.data.type==='tariff'&&x.data.resource===resource&&Number.isFinite(x.data.price)&&x.data.price>=0&&/^\d{4}-\d{2}-\d{2}$/.test(x.data.from)).sort((a,b)=>a.data.from.localeCompare(b.data.from)||a.updated.localeCompare(b.updated))}
export function tariffAt(records,resource,date){const day=String(date).slice(0,10);return tariffRows(records,resource).findLast(x=>x.data.from<=day)?.data||null}
export function intervalCost(records,resource,a,b,quantity){const start=Date.parse(a),end=Date.parse(b);if(!Number.isFinite(quantity)||quantity<0||!(end>start))return {value:null,estimated:false};const rows=tariffRows(records,resource),cuts=[start,...new Set(rows.map(x=>Date.parse(x.data.from+'T00:00')).filter(t=>t>start&&t<end)),end].sort((a,b)=>a-b);let value=0,estimated=cuts.length>2;for(let i=1;i<cuts.length;i++){const t=cuts[i-1],z=new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,10),r=tariffAt(records,resource,z);if(!r)return {value:null,estimated:false};estimated||=!!r.estimated;value+=quantity*(cuts[i]-t)/(end-start)*r.price}return {value,estimated}}
export function historicalCost(records,a,b){const i=intervalData(a,b);if(!i)return {gas:null,elec:null,total:null,estimated:false};const g=intervalCost(records,'gas',a.date,b.date,i.gas),e=intervalCost(records,'elec',a.date,b.date,i.elec);return {gas:g.value,elec:e.value,total:g.value!=null&&e.value!=null?g.value+e.value:null,estimated:g.estimated||e.estimated}}
export function periodCosts(records,readings,ex){if(!ex)return {gas:null,elec:null,total:null,estimated:false};let gas=0,elec=0,gh=0,eh=0,missingG=false,missingE=false,estimated=false;for(let j=1;j<readings.length;j++){const a=readings[j-1].data,b=readings[j].data;if(Date.parse(a.date)<Date.parse(ex.event.data.date)||ex.end&&Date.parse(b.date)>Date.parse(ex.end)||periodMode(records,a,b).event?.id!==ex.event.id)continue;const i=intervalData(a,b),c=historicalCost(records,a,b);if(!i)continue;if(i.gas!=null){if(c.gas==null)missingG=true;else{gas+=c.gas;gh+=i.h}}if(i.elec!=null){if(c.elec==null)missingE=true;else{elec+=c.elec;eh+=i.h}}estimated||=c.estimated}const g=gh&&!missingG?gas*24/gh:null,e=eh&&!missingE?elec*24/eh:null;return {gas:g,elec:e,total:g!=null&&e!=null&&gh===eh?g+e:null,estimated}}

/** Totals over measured intervals, clipped to inclusive local calendar dates.
 * Never extrapolate before the first or after the last reading.
 * A missing interval value or tariff makes that resource total unknown. */
export function historyTotals(records,readings,{from='',to='',include=()=>true}={}){
 const lower=from?Date.parse(from+'T00:00'):-Infinity;
 const end=to?new Date(to+'T00:00'):null;
 if(end)end.setDate(end.getDate()+1);
 const upper=end?end.getTime():Infinity;
 const sums=Object.fromEntries(['gas','elec'].map(k=>[k,{quantity:0,cost:0,missingQuantity:false,missingCost:false,quantityEstimated:false,costEstimated:false}]));
 let intervals=0,clipped=false;
 const ms=[...readings].sort((a,b)=>Date.parse(a.data.date)-Date.parse(b.data.date));
 for(let j=1;j<ms.length;j++){
  const prev=ms[j-1].data,rec=ms[j],next=rec.data;
  if(!include(rec))continue;
  const start=Date.parse(prev.date),finish=Date.parse(next.date),lo=Math.max(start,lower),hi=Math.min(finish,upper),v=intervalData(prev,next);
  if(!v||!(hi>lo))continue;
  intervals++;
  const fraction=(hi-lo)/(finish-start),partial=lo>start||hi<finish;
  clipped||=partial;
  for(const k of ['gas','elec']){
   const s=sums[k],q=v[k];
   if(!Number.isFinite(q)){s.missingQuantity=true;s.missingCost=true;continue}
   const qty=q*fraction;
   s.quantity+=qty;s.quantityEstimated||=partial;
   const cost=intervalCost(records,k,new Date(lo).toISOString(),new Date(hi).toISOString(),qty);
   if(cost.value==null)s.missingCost=true;
   else{s.cost+=cost.value;s.costEstimated||=partial||cost.estimated}
  }
 }
 const total=k=>{const s=sums[k];return {quantity:intervals&&!s.missingQuantity?s.quantity:null,cost:intervals&&!s.missingCost?s.cost:null,quantityEstimated:s.quantityEstimated,costEstimated:s.costEstimated,missingQuantity:s.missingQuantity,missingCost:s.missingCost}};
 return {gas:total('gas'),elec:total('elec'),intervals,clipped};
}
