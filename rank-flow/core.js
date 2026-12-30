'use strict';
const RankFlow = (() => {
 const order = new Intl.Collator('es',{numeric:true,sensitivity:'base'});
 const raw=c=>c && typeof c==='object' && 'nativeValue' in c ? c.nativeValue : c && typeof c==='object' && 'value' in c ? c.value : c;
 const label=(c,v)=>String(c?.formattedValue || v);
 const empty=v=>v==null || v==='%null%' || v==='' || (v instanceof Date && !Number.isFinite(+v));
 function build(rows,asc=false,ties='shared'){
   const periods=new Map();
   let omitted=0;
   for(const [cat,time,measure] of rows){
     const id=raw(cat),t=raw(time),v=raw(measure);
     if(empty(id)||empty(t)||empty(v)||!Number.isFinite(Number(v))){omitted++;continue}
     const key=String(t instanceof Date ? t.toISOString():t);
     if(!periods.has(key))periods.set(key,{key,name:label(time,key),items:new Map()});
     const p=periods.get(key),k=String(id);
     if(p.items.has(k))throw Error('Hay varias marcas para la misma categoría y período. Quitá dimensiones adicionales y activá Agregar medidas en Análisis.');
     p.items.set(k,{id:k,name:label(cat,k),value:Number(v),text:label(measure,v)});
   }
   const list=[...periods.values()].sort((a,b)=>order.compare(a.key,b.key));
   for(const p of list){
     p.sorted=[...p.items.values()].sort((a,b)=>(asc?1:-1)*(a.value-b.value)||order.compare(a.name,b.name)||a.id.localeCompare(b.id));
     p.sorted.forEach((m,i)=>{
       const prev=p.sorted[i-1];
       m.rank=ties==='shared'&&prev?.value===m.value?prev.rank:i+1;
       m.slot=i+1;
     });
   }
   return {list,omitted};
 }
 function layout(list,start,end,limit,paired){
   const chosen=list[end].sorted.slice(0,limit);
   const indices=paired && start!==end?[start,end]:Array.from({length:end-start+1},(_,i)=>start+i);
   const lines=chosen.map(m=>({id:m.id,name:m.name,points:indices.map(i=>list[i].items.get(m.id))}));
   // Reserve separate lanes below Top N for historical positions outside the cut.
   let extra=0;
   indices.forEach((_,j)=>{
     let n=0;
     lines.map(l=>l.points[j]).filter(Boolean).sort((a,b)=>a.slot-b.slot).forEach(m=>{
       m.lane=m.slot<=limit?m.slot:limit+(++n);
     });
     extra=Math.max(extra,n);
   });
   return {lines,indices,extra};
 }
 return {build,layout};
})();
if(typeof module!=='undefined')module.exports=RankFlow;
