'use strict';
(()=>{
const $=id=>document.getElementById(id), svg=$('chart'), tip=$('tip');
const demo=new URLSearchParams(location.search).get('demo')==='1';
const initial={heading:'',top:10,sort:'desc',ties:'shared',base:'first',palette:'original',width:5,curve:50,radius:15,speed:1.5,numbers:true,values:true,clear:false};
const palettes={
 original:['#3464c9','#cf5c38','#9060bf','#15819a','#008870','#b34577','#837004','#6d50cd','#455776','#a74f21'],
 ocean:['#004c87','#15819a','#007461','#7061cc','#3870af','#00a499','#28466c'],
 warm:['#a03256','#cc5624','#89417a','#ac710a','#ce4154','#90391b','#7a5779']
};
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cut=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
const txt=(x,y,s,c='#56657b',w=600,a='middle',size=14)=>`<text x="${x}" y="${y}" dy=".35em" text-anchor="${a}" font-size="${size}" font-weight="${w}" fill="${c}">${esc(s)}</text>`;
const key='rankflow-v1', ext=window.tableau?.extensions;
let cfg={...initial},rows=[],list=[],omitted=0,first=0,last=0,pin=null,paired=false,play=null,frame=0;
let worksheet,ready=false,reading=false,pending=false,timer,cat='Agencia',value='Ventas',colors=new Map();
function form(o){
 for(const k of Object.keys(initial)){
   const el=$(k);
   if(typeof initial[k]==='boolean')el.checked=o[k]??initial[k];
   else {el.value=o[k]??initial[k];if(!el.value)el.value=initial[k]}
 }
}
function getForm(){
 return Object.fromEntries(Object.entries(initial).map(([k,v])=>{
   const el=$(k);
   return [k,typeof v==='boolean'?el.checked:typeof v==='number'?Math.max(+el.min,Math.min(+el.max,k==="speed"?Number(el.value):Math.round(+el.value))):el.value];
 }));
}
function config(){try{form(JSON.parse(ext.settings.get(key)||'{}'));cfg=getForm()}catch{cfg={...initial}}}
function open(){stop();form(cfg);$('panel').hidden=false;$('error').textContent='';tip.hidden=true}
$('gear').onclick=open;
$('close').onclick=()=>$('panel').hidden=true;
$('defaults').onclick=()=>form(initial);
$('save').onclick=async()=>{
 const next=getForm();
 try{
   if(ready){ext.settings.set(key,JSON.stringify(next));await ext.settings.saveAsync()}
   cfg=next;$('panel').hidden=true;if(rows.length)prepare(true);
 }catch{$('error').textContent='Tableau no pudo guardar el formato. Revisá los permisos de edición.'}
};
let paused=false;
function stop(pause=false){paused=pause;clearInterval(play);play=null;$('race').textContent=pause?'▶ Continuar':'▶ Reproducir';$('time').textContent=''}
function state(message){
 stop();list=[];tip.hidden=true;$('state').textContent=message;$('state').hidden=false;
 $('scroll').hidden=$('foot').hidden=$('range').hidden=true;
 $('subtitle').textContent='';$('title').textContent='RankFlow';svg.innerHTML='';
}
function prepare(keep=false){
 stop();
 const a=list[first]?.key,b=list[last]?.key;
 try{
  ({list,omitted}=RankFlow.build(rows,cfg.sort==='asc',cfg.ties));
  if(!list.length)return state('Sin datos válidos. Revisá los filtros y los valores nulos.');
  if(list.length<2)return state('Se necesitan al menos dos períodos con datos para comparar posiciones.');
  first=keep?list.findIndex(p=>p.key===a):0;last=keep?list.findIndex(p=>p.key===b):list.length-1;
  if(first<0||last<=first){first=0;last=list.length-1}
  const opts=list.map((p,i)=>`<option value="${i}">${esc(p.name)}</option>`).join('');
  $('start').innerHTML=$('end').innerHTML=opts;
  $('start').value=first;$('end').value=last;
  $('state').hidden=true;$('scroll').hidden=$('foot').hidden=false;
  pin=null;colors=new Map();
  for(const p of list)for(const m of p.sorted)if(!colors.has(m.id))colors.set(m.id,colors.size);
  render();
 }catch(e){state(e.message)}
}
function render(){
 if(!list.length)return;
 tip.hidden=true;
 const box=$('scroll'),end=last;
 const {lines,indices,extra}=RankFlow.layout(list,first,end,cfg.top,paired);
 const count=lines.length,lanes=extra?cfg.top+extra:Math.max(count,...indices.map(i=>Math.min(cfg.top,list[i].sorted.length)));
 const ref=cfg.base==='prev'?end-1:first;
 $('range').hidden=!paired&&!play;
 $('title').textContent=cfg.heading||'Ranking por '+value;
 $('subtitle').textContent=[demo?'Datos ficticios':'',cat,list[first].name+' – '+list[end].name,'Top '+count+' al cierre',omitted?omitted+' filas omitidas':''].filter(Boolean).join('  ·  ');
 $('full').classList.toggle('active',!paired);$('pair').classList.toggle('active',paired);
 document.body.style.background=cfg.clear?'transparent':'white';
 const rad=cfg.radius,step=Math.max(rad*2+14,Math.min(85,(box.clientHeight-60-(extra?32:0))/lanes));
 const L=150,R=cfg.values?356:224,W=Math.max(box.clientWidth-2,L+R+(indices.length-1)*94);
 const H=Math.ceil(54+step*lanes+(extra?32:0)),x=j=>L+j*(W-L-R)/(indices.length-1);
 const y=m=>51+step*(m.lane-.5)+(m.lane>cfg.top?32:0),right=W-R;
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.style.width=W+'px';svg.style.height=H+'px';
 let html=`<rect x="${right-30}" width="${R+29}" height="${H}" rx="14" fill="#eff3fa" opacity=".76"/>`+txt(4,21,cut(cat,15),'#53617a',700,'start',12)+txt(W-48,21,'Δ PUESTOS',undefined,700,'middle',11);
 if(cfg.values)html+=txt(W-161,21,cut(value,15),undefined,700,'middle',12);
 indices.forEach((t,j)=>{
   html+=txt(x(j),21,cut(list[t].name,12),t===end?'#152441':'#5b6980',700,'middle',13)+`<path d="M${x(j)} 43 V${H-6}" stroke="#d7deea" stroke-dasharray="3 6"/>`;
 });
 if(extra)html+=txt(5,67+step*cfg.top,'FUERA DEL TOP '+cfg.top,'#697892',700,'start',11)+`<path d="M135 ${67+step*cfg.top}H${W}" stroke="#ccd6e6" stroke-dasharray="5 4"/>`;
 lines.forEach(({name,id,points},i)=>{
   const palette=palettes[cfg.palette],color=palette[colors.get(id)%palette.length];
   const m=points[points.length-1],prior=list[ref].items.get(id),delta=prior?prior.rank-m.rank:null;
   let path='',dots='';
   points.forEach((p,j)=>{
    if(!p)return;
    const prev=points[j-1],X=x(j),Y=y(p),edge=j===0||j===points.length-1,r=rad+(edge?2:0),bend=(X-x(j-1))*cfg.curve/100;
    path+=prev?` C${x(j-1)+bend} ${y(prev)} ${X-bend} ${Y} ${X} ${Y}`:` M${X} ${Y}`;
    dots+=`<g data-t="${indices[j]}"><circle cx="${X}" cy="${Y}" r="${r}" fill="${edge?color:'white'}" stroke="${color}" stroke-width="2.5"/>`+
      (cfg.numbers?txt(X,Y,p.rank,edge?'white':color,700,'middle',Math.min(15,r*2.7/String(p.rank).length,r)):'')+'</g>';
   });
   html+=`<g data-i="${i}" tabindex="0" role="button" aria-label="${esc(name)}, puesto ${m.rank}"><title>${esc(name)}</title>`;
   for(const [stroke,width] of [['white',cfg.width+5],[color,cfg.width],['transparent',18]])html+=`<path d="${path}" stroke="${stroke}" stroke-width="${width}" fill="none"/>`;
   if(points[0])html+=txt(L-30,y(points[0]),cut(points[0].name,13),color,650,'end');
   html+=dots+txt(right+30,y(m),cut(name,14),color,700,'start');
   if(cfg.values)html+=txt(W-161,y(m),cut(m.text,15),'#203249',600,'middle',13);
   html+=`<rect x="${W-84}" y="${y(m)-14}" width="72" height="28" rx="8" fill="${delta>0?'#d8f4e9':delta<0?'#ffe5e1':'#e5ebf3'}"/>`+
    txt(W-48,y(m),delta===null?'s/d':delta>0?'↑ '+delta:delta<0?'↓ '+(-delta):'—',delta>0?'#00664c':delta<0?'#a9362a':'#56657b',750)+'</g>';
 });
 svg.innerHTML=html;
 // Limit long labels to their columns even with wide typefaces.
 for(const node of svg.querySelectorAll('text')){
   const X=+node.getAttribute('x'),align=node.getAttribute('text-anchor');
   const max=align==='end'?115:align==='start'?110:X===W-161?118:X===W-48?84:90;
   if(node.getComputedTextLength()>max){
     node.setAttribute('textLength',max);node.setAttribute('lengthAdjust','spacingAndGlyphs');
   }
 }
 const groups=svg.querySelectorAll('[data-i]');
 function highlight(id){
   groups.forEach((g,i)=>g.style.opacity=id===null||lines[i].id===id?1:.14);
   const line=lines.find(l=>l.id===id);
   $('info').textContent=line?line.name+' · '+(line.points[0]?.rank??'s/d')+' → '+line.points[line.points.length-1].rank+' · '+value+' '+line.points[line.points.length-1].text:
   'Variación en puestos frente a '+list[ref].name+' · Elegí una categoría para seguirla.';
 }
 if(!lines.some(l=>l.id===pin))pin=null;
 groups.forEach((g,i)=>{
   const {id,name}=lines[i];
   g.onpointerenter=()=>highlight(id);
   g.onpointerleave=()=>{tip.hidden=true;highlight(pin)};
   g.onclick=()=>{pin=pin===id?null:id;highlight(pin)};
   g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();g.onclick()}};
   g.onpointermove=e=>{
     const node=e.target.closest('[data-t]');tip.hidden=!node;if(!node)return;
     const t=+node.dataset.t,p=list[t].items.get(id),prev=list[t-1]?.items.get(id);
     const diff=prev?prev.rank-p.rank:null;
     const growth=prev&&prev.value>0?((p.value/prev.value-1)*100).toLocaleString('es-UY',{maximumFractionDigits:2})+' %':'s/d';
     let best=Infinity;for(const period of list)best=Math.min(best,period.items.get(id)?.rank??Infinity);
     tip.textContent=[name+' · '+list[t].name,'Puesto '+p.rank+' de '+list[t].items.size,value+'  '+p.text,
       t?'Frente a '+list[t-1].name+'  '+(diff===null?'s/d':(diff>0?'+':'')+diff+' puestos'):'',
       t?'Variación de la medida  '+growth:'','Mejor puesto en los datos  '+best].filter(Boolean).join('\n');
     tip.style.left=Math.max(0,Math.min(innerWidth-tip.offsetWidth-6,e.clientX+14))+'px';
     tip.style.top=Math.max(0,Math.min(innerHeight-tip.offsetHeight-4,e.clientY+15))+'px';
   };
 });
 highlight(pin);
}
$('reset').onclick=()=>{pin=null;render()};
document.onkeydown=e=>{if(e.key==='Escape'){$('panel').hidden=true;pin=null;stop();render()}};
function mode(pair){stop();paired=pair;first=0;last=list.length-1;$('start').value=first;$('end').value=last;render()}
$('full').onclick=()=>mode(false);$('pair').onclick=()=>mode(true);
$('start').onchange=$('end').onchange=()=>{
 stop();paired=true;first=+$('start').value;last=+$('end').value;
 if(first>=last){first=Math.min(first,list.length-2);last=first+1}
 $('start').value=first;$('end').value=last;render();
};
$('race').onclick=()=>{
 if(!list.length)return;
 if(play){stop(true);render();return}
 paired=true;first=0;if(!paused)last=1;paused=false;
 const tick=()=>{
   $('start').value=0;$('end').value=last;
   $('time').textContent=list[last].name;render();
   if(svg.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches)svg.animate([{opacity:.45},{opacity:1}],{duration:280});
   if(last===list.length-1)stop();
 };
 $('race').textContent='Ⅱ Pausar';play=setInterval(()=>{last++;tick()},cfg.speed*1000);tick();
};
window.addEventListener('resize',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(render)});
  function fieldIndex(columns,field){
    // Los identificadores de campo evitan problemas con traducciones de SUM().
    let i=columns.findIndex(c=>c.fieldId && field.id && c.fieldId===field.id);
    if(i<0)i=columns.findIndex(c=>c.fieldName===field.name);
    if(i<0)throw new Error('No se encontró uno de los campos en los datos resumidos.');
    return columns[i].index ?? i;
  }
  async function encodings(){
    const spec=await worksheet.getVisualSpecificationAsync(), i=spec.activeMarksSpecificationIndex;
    if(i<0 || !spec.marksSpecifications[i])return {};
    const map=Object.create(null);
    for(const e of spec.marksSpecifications[i].encodings)if(e.field && (e.id==='category'||e.id==='period' || e.id==='amount'))map[e.id]=e.field;
    return map;
  }
  function enqueue(){
    pending=true;
    clearTimeout(timer);
    timer=setTimeout(refresh,70);
  }
async function refresh(){
 if(reading)return;
 reading=true;pending=false;
 try{
   const map=await encodings();
   rows=[];
   if(!map.category||!map.period||!map.amount)return state('Arrastrá los tres campos a Marcas\nCategoría · Medida · Período\nEjemplo: Agencia, SUM(Ventas) y AÑO([Evento Fecha]).');
   cat=map.category.name||'Categoría';value=map.amount.name||'Medida';
   const reader=await worksheet.getSummaryDataReaderAsync(undefined,{ignoreSelection:true});
   try{
     for(let page=0;page<reader.pageCount&&!pending;page++){
       const table=await reader.getPageAsync(page);
       if(!table.data.length)continue;
       const ix=[map.category,map.period,map.amount].map(f=>fieldIndex(table.columns,f));
       if(new Set(ix).size!==3)throw Error('Usá tres campos distintos.');
       for(const row of table.data)rows.push(ix.map(i=>row[i]));
     }
   }finally{await reader.releaseAsync()}
   if(!pending)prepare();
 }catch(e){state('No se pudieron leer los datos. '+e.message)}
 finally{reading=false;if(pending)enqueue()}
}
async function init(){
 if(demo){
   const names=['Centro','Pocitos','Cordón','Prado','Buceo','Carrasco'];
   [[90,96,89,103,107,112],[84,82,78,80,83,85],[78,88,99,92,96,104],[72,68,71,77,79,91],[64,75,86,98,113,128],[58,61,65,68,71,76]].forEach((series,i)=>series.forEach((v,t)=>rows.push([names[i],2021+t,{nativeValue:v,formattedValue:'$ '+v+' M'}])));
   $('full').textContent='Evolución';cfg.heading='Ranking de agencias por ventas';prepare();return;
 }
 try{
   await ext.initializeAsync({configure:open});
   worksheet=ext.worksheetContent.worksheet;ready=true;config();
   worksheet.addEventListener(tableau.TableauEventType.SummaryDataChanged,enqueue);
   if(tableau.TableauEventType.SettingsChanged)ext.settings.addEventListener(tableau.TableauEventType.SettingsChanged,()=>{config();if(rows.length)prepare(true)});
   enqueue();
 }catch(e){state('Abrí RankFlow desde Tableau. Para la demostración, agregá ?demo=1 a la URL.')}
}
init();
})();
