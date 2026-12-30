(function () {
  'use strict';
  const C=window.ClockCore, $=id=>document.getElementById(id);
  const query=new URLSearchParams(location.search);
  const demo=query.get('demo')==='1',formatMode=!demo&&query.get('format')==='1';
  const key='hourly-clock-chart-config-v1';
  const NS='http://www.w3.org/2000/svg';
  const fmt=new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
  const pct=new Intl.NumberFormat(undefined,{style:'percent',maximumFractionDigits:1});
  const compact=new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1});
  let cfg=C.config(), worksheet=null, initialized=false, accumulator=null, fieldLabel='Medida';
  let unavailable='Conectando con Tableau…', timer=null, pending=false, reading=false;
  const chart=$('chart'), tooltip=$('tooltip'), wrap=$('chartWrap'), viz=document.querySelector('.viz');
  let dialogReady=false,dialogOpen=false;
  function s(tag,attrs={},text) {
    const el=document.createElementNS(NS,tag);
    Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,String(v)));
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function state(title,detail) {
    const box=$('state');
    box.replaceChildren();
    if(!title){box.hidden=true;return;}
    const content=document.createElement('div'), strong=document.createElement('strong');
    strong.textContent=title;content.append(strong);
    if(detail){const line=document.createElement('div');line.textContent=detail;content.append(line);}
    box.append(content);box.hidden=false;
  }
  function hiddenTooltip(){tooltip.hidden=true;}
  function showTooltip(d,series,event){
    if(!cfg.showTooltip)return;
    tooltip.replaceChildren();
    const headline=document.createElement('b');headline.textContent=C.hourLabel(d.hour);tooltip.append(headline);
    const line=document.createElement('span');
    line.textContent=d.count ? fieldLabel+': '+(d.formatted || fmt.format(d.value)) : 'Sin datos';
    tooltip.append(line);
    if(series.total>0 && d.count && d.value>=0 && series.negative===0){
      const p=document.createElement('small');p.textContent=pct.format(d.value/series.total)+' del valor total del rango';tooltip.append(p);
    }
    if(d.value<0){const p=document.createElement('small');p.textContent='Valor negativo: sector sin radio.';tooltip.append(p);}
    tooltip.hidden=false;
    const rect=wrap.getBoundingClientRect();
    const x=event && typeof event.clientX==='number' && event.type!=='focus' ? event.clientX-rect.left : rect.width/2;
    const y=event && typeof event.clientY==='number' && event.type!=='focus' ? event.clientY-rect.top : rect.height/2;
    const w=tooltip.offsetWidth,h=tooltip.offsetHeight;
    tooltip.style.left=Math.max(3,Math.min(rect.width-w-3,x+12))+'px';
    tooltip.style.top=Math.max(3,Math.min(rect.height-h-3,y+12))+'px';
  }
  function applyAppearance(){
    const vars={
      '--viz-background':cfg.transparent?'transparent':cfg.backgroundColor,'--viz-font':C.fonts[cfg.font],
      '--title-size':cfg.titleSize+'px','--title-color':cfg.titleColor,'--title-weight':cfg.titleBold?'650':'400',
      '--title-align':cfg.titleAlign,'--label-size':cfg.labelSize+'px','--label-color':cfg.labelColor,
      '--tick-color':cfg.tickColor,'--tick-width':String(cfg.tickWidth),
      '--sector-border':cfg.borderColor,'--sector-border-width':String(cfg.borderWidth),
      '--sector-opacity':String(cfg.opacity/100),'--value-size':cfg.valueSize+'px',
      '--legend-color':cfg.legendColor,'--legend-size':cfg.legendSize+'px'
    };
    for(const [k,v] of Object.entries(vars))viz.style.setProperty(k,v);
  }
  function render(){
    hiddenTooltip();chart.replaceChildren();applyAppearance();
    const hasTitle=cfg.showTitle&&Boolean(cfg.title);
    $('chartTitle').textContent=cfg.title;$('chartTitle').hidden=!hasTitle;
    const gear=demo||cfg.showGear;
    $('settingsButton').hidden=!gear;
    const top=viz.querySelector('.top');top.hidden=!gear&&!hasTitle;top.classList.toggle('no-gear',!gear);
    $('legend').hidden=!cfg.showLegend&&!cfg.showRange;
    $('scaleBlock').hidden=!cfg.showLegend;$('rangeLabel').hidden=!cfg.showRange;
    $('measureName').textContent=fieldLabel;
    $('colorRange').style.background=cfg.colorMode==='solid'?cfg.high:'linear-gradient(90deg,'+cfg.low+','+cfg.high+')';
    $('rangeLabel').textContent=C.hourLabel(cfg.start)+' – '+C.hourLabel(cfg.end)+' · '+C.hourRange(cfg.start,cfg.end).length+' h';
    $('maxLabel').textContent='—';$('warning').hidden=true;
    if(!accumulator){
      state(unavailable || 'Asigna los campos','Arrastra Hora y Medida a sus tarjetas de Marcas.');
      return;
    }
    const series=C.buildSeries(accumulator,cfg);
    $('maxLabel').textContent=fmt.format(series.max);
    $('rangeLabel').textContent=C.hourLabel(cfg.start)+' – '+C.hourLabel(cfg.end)+' · '+series.entries.length+' sectores'+(demo?' · Demo':'');
    const warnings=[];
    if(accumulator.invalidHours)warnings.push(accumulator.invalidHours+' fila(s) con hora inválida.');
    if(accumulator.invalidMeasures)warnings.push(accumulator.invalidMeasures+' fila(s) con valor nulo o no numérico.');
    if(series.negative)warnings.push(series.negative+' hora(s) con valor negativo; se muestran sin radio.');
    if(warnings.length){$('warning').textContent=warnings.join(' ');$('warning').hidden=false;}
    if(!series.entries.length || !series.present){
      state('Sin datos en el intervalo','Revisa los filtros, la dimensión Hora o el rango configurado.');
      return;
    }
    state(null);
    const n=series.entries.length,step=360/n,cx=200,cy=200;
    const R=150*cfg.sectorSize/100,tickStart=157,tickEnd=171,labelR=199;
    series.entries.forEach((d,i)=>{
      const {start,middle,end}=C.sectorAngles(i,n);
      const group=s('g',{'class':'hit','tabindex':cfg.showTooltip?'0':'-1','role':'img','aria-label':C.hourLabel(d.hour)+' · '+(d.count?fmt.format(d.value):'Sin datos')});
      const r=R*C.ratio(d.value,series.max,cfg.scale);
      const fill=cfg.colorMode==='solid'?cfg.high:C.colorAt(cfg.low,cfg.high,series.max>0?d.value/series.max:0);
      if(r>0)group.append(s('path',{d:C.sector(cx,cy,r,start,end),fill,class:'shape'}));
      const hit=s('path',{d:C.sector(cx,cy,R,start,end),fill:'transparent',class:'hit-guide'});
      group.append(hit);
      // Value labels are added only when a sector has enough room.
      if(cfg.showValues&&r>=48&&d.value>0){
        const label=compact.format(d.value),rr=r*.68;
        const space=Math.min(rr*step*Math.PI/180,r*.7);
        if(space>=label.length*cfg.valueSize*.61+5){
          const pt=C.point(cx,cy,rr,middle);
          const background=cfg.transparent?'#ffffff':cfg.backgroundColor;
          const blended=C.colorAt(background,fill,cfg.opacity/100);
          group.append(s('text',{x:pt[0],y:pt[1],fill:C.contrastText(blended),class:'value-label','pointer-events':'none'},label));
        }
      }
      if(cfg.showTooltip){
        group.addEventListener('pointerenter',e=>showTooltip(d,series,e));
        group.addEventListener('pointermove',e=>showTooltip(d,series,e));
        group.addEventListener('pointerleave',hiddenTooltip);
        group.addEventListener('focus',e=>showTooltip(d,series,e));
        group.addEventListener('blur',hiddenTooltip);
      }
      chart.append(group);
    });
    series.entries.forEach((d,i)=>{
      const a=i*step,p=C.point(cx,cy,tickStart,a),q=C.point(cx,cy,tickEnd,a),l=C.point(cx,cy,labelR,a);
      if(cfg.showTicks)chart.append(s('line',{x1:p[0],y1:p[1],x2:q[0],y2:q[1],class:'clock-tick','pointer-events':'none'}));
      if(cfg.showLabels){
        const short=cfg.hourFormat==='short'||(cfg.hourFormat==='auto'&&n>16);
        const label=short?String(d.hour).padStart(2,'0'):C.hourLabel(d.hour);
        chart.append(s('text',{x:l[0],y:l[1],class:'clock-label'+(n>16?' compact':''),'pointer-events':'none'},label));
      }
    });
    if(cfg.showHub)chart.append(s('circle',{cx,cy,r:5.3,fill:cfg.hubColor,'pointer-events':'none'}));
  }
  function readConfig(){
    try{
      if(demo)return;
      const str=window.tableau.extensions.settings.get(key);
      cfg=C.config(str?JSON.parse(str):{});
    }catch(e){cfg=C.config();}
  }
  // A single settings form is reused in the sheet and in Tableau's native dialog.
  const fields={
    start:'startHour',end:'endHour',showEmpty:'showEmpty',scale:'scaleMode',sectorSize:'sectorSize',
    colorMode:'colorMode',low:'lowColor',high:'highColor',opacity:'opacity',borderWidth:'borderWidth',borderColor:'borderColor',
    showTitle:'showTitle',title:'titleText',font:'font',titleSize:'titleSize',titleColor:'titleColor',titleAlign:'titleAlign',titleBold:'titleBold',
    transparent:'transparent',backgroundColor:'backgroundColor',showLabels:'showLabels',hourFormat:'hourFormat',labelSize:'labelSize',labelColor:'labelColor',
    showTicks:'showTicks',tickWidth:'tickWidth',tickColor:'tickColor',showHub:'showHub',hubColor:'hubColor',showValues:'showValues',valueSize:'valueSize',
    showLegend:'showLegend',showRange:'showRange',legendSize:'legendSize',legendColor:'legendColor',showTooltip:'showTooltip',showGear:'showGear'
  };
  function collectConfig(){
    const x={};
    for(const [k,id] of Object.entries(fields)){
      const el=$(id);
      x[k]=el.type==='checkbox'?el.checked:(k==='start'||k==='end'||el.type==='number'?(el.value===''?undefined:Number(el.value)):el.value);
    }
    return C.config(x);
  }
  function fillForm(input){
    const next=C.config(input);
    for(const [k,id] of Object.entries(fields)){
      const el=$(id);
      if(el.type==='checkbox')el.checked=next[k];else el.value=String(next[k]);
    }
    updatePreview();
  }
  function showConfig(input=cfg){
    fillForm(input);$('saveError').hidden=true;$('settingsPanel').hidden=false;
    $('settingsButton').setAttribute('aria-expanded','true');$('startHour').focus();
  }
  function closeConfig(){
    if(formatMode){
      if(dialogReady)window.tableau.extensions.ui.closeDialog(JSON.stringify({action:'cancel'}));
      return;
    }
    $('settingsPanel').hidden=true;$('settingsButton').setAttribute('aria-expanded','false');
  }
  function updatePreview(){
    const next=collectConfig();
    const n=C.hourRange(next.start,next.end).length;
    $('countPreview').textContent=n+' hora'+(n===1?'':'s')+' en el rango (ambos extremos incluidos).';
    const palette=Object.entries(C.palettes).find(([,v])=>v[0]===next.low&&v[1]===next.high);
    $('palette').value=palette?palette[0]:'custom';
    $('lowColor').disabled=next.colorMode==='solid';
    $('highColorLabel').textContent=next.colorMode==='solid'?'Color':'Mayor valor';
    $('backgroundColor').disabled=next.transparent;
    $('palettePreview').style.background=next.colorMode==='solid'?next.high:'linear-gradient(90deg,'+next.low+','+next.high+')';
    $('palettePreview').style.opacity=String(next.opacity/100);
  }
  async function persistConfig(next){
    if(!demo){
      if(!initialized)throw new Error('Tableau no está conectado.');
      window.tableau.extensions.settings.set(key,JSON.stringify(next));
      await window.tableau.extensions.settings.saveAsync();
    }
    cfg=next;render();
  }
  async function saveConfig(){
    const next=collectConfig();$('applySettings').disabled=true;$('saveError').hidden=true;
    try{
      if(formatMode){
        if(!dialogReady)throw new Error('Tableau no está conectado.');
        // Only configuration is returned to the parent. No rows or measures are sent.
        window.tableau.extensions.ui.closeDialog(JSON.stringify({action:'apply',settings:next}));
        return;
      }
      await persistConfig(next);closeConfig();
    }catch(e){$('saveError').textContent='No se pudo guardar la configuración. Inténtalo nuevamente.';$('saveError').hidden=false;}
    finally{$('applySettings').disabled=false;}
  }
  async function openFormatDialog(){
    if(demo||!initialized){showConfig();return;}
    if(dialogOpen)return;dialogOpen=true;
    let proposed=null;
    try{
      const url=new URL('index.html',location.href);url.searchParams.set('format','1');
      const result=await window.tableau.extensions.ui.displayDialogAsync(url.href,JSON.stringify(cfg),{
        width:560,height:690,dialogStyle:window.tableau.DialogStyle.Modal
      });
      const data=JSON.parse(result);
      if(data&&data.action==='apply'){
        proposed=C.config(data.settings);
        await persistConfig(proposed);
      }
    }catch(e){
      const codes=window.tableau.ErrorCodes||{};
      const code=e?.errorCode;
      if(!code||(code!==codes.DialogClosedByUser&&code!==codes.DialogAlreadyOpen)){
        showConfig(proposed||cfg);
        if(proposed){$('saveError').textContent='No se pudo guardar; vuelve a aplicar los cambios.';$('saveError').hidden=false;}
      }
    }finally{dialogOpen=false;}
  }
  async function initDialog(){
    document.body.classList.add('format-mode');$('applySettings').disabled=true;showConfig();
    try{
      const payload=await window.tableau.extensions.initializeDialogAsync();
      const next=C.config(JSON.parse(payload||'{}'));dialogReady=true;
      showConfig(next);$('applySettings').disabled=false;
    }catch(e){$('saveError').textContent='Abre este panel desde Formato de extensión en Tableau.';$('saveError').hidden=false;}
  }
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
    for(const e of spec.marksSpecifications[i].encodings)if(e.field && (e.id==='hour' || e.id==='amount'))map[e.id]=e.field;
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
      if(!map.hour || !map.amount){
        accumulator=null;unavailable='Asigna los campos Hora y Medida';fieldLabel='Medida';return;
      }
      const acc=C.createAccumulator();
      fieldLabel=typeof map.amount.name==='string' ? map.amount.name.slice(0,160) : 'Medida';
      const reader=await worksheet.getSummaryDataReaderAsync(undefined,{ignoreSelection:true});
      try{
        for(let p=0;p<reader.pageCount;p++){
          const table=await reader.getPageAsync(p);
          if(!table.data.length)continue;
          const hi=fieldIndex(table.columns,map.hour), vi=fieldIndex(table.columns,map.amount);
          if(hi===vi)throw new Error('Selecciona una dimensión de hora y una medida diferentes.');
          for(const row of table.data)C.add(acc,row[hi],row[vi]);
          if(pending)break;
        }
      }finally{await reader.releaseAsync();}
      if(!pending){accumulator=acc;unavailable='';}
    }catch(e){
      if(!pending){accumulator=null;unavailable='No se pudieron leer los datos. Revisa los campos y permisos.';}
    }finally{
      reading=false;
      if(pending)enqueue();
      else render();
    }
  }
  function loadDemo(){
    fieldLabel='Ventas (datos ficticios)';
    cfg=C.config({title:'Horarios de mayores ventas'});
    // Valores inventados; no proceden de ningún conjunto de datos real.
    const values=[24,18,38,51,73,64,45,29,36,57,82,91];
    accumulator=C.createAccumulator();
    values.forEach((v,i)=>C.add(accumulator,i+8,v));
    render();
  }
  async function init(){
    for(let h=0;h<24;h++){
      ['startHour','endHour'].forEach(id=>{const o=document.createElement('option');o.value=String(h);o.textContent=C.hourLabel(h);$(id).append(o);});
    }
    $('settingsButton').addEventListener('click',()=> $('settingsPanel').hidden?showConfig():closeConfig());
    $('closeSettings').addEventListener('click',closeConfig);
    $('settingsPanel').addEventListener('input',e=>{if(e.target.id!=='palette')updatePreview();});
    $('palette').addEventListener('change',()=>{
      const key=$('palette').value;
      const selected=Object.prototype.hasOwnProperty.call(C.palettes,key)?C.palettes[key]:null;
      if(selected){$('lowColor').value=selected[0];$('highColor').value=selected[1];}
      updatePreview();
    });
    $('applySettings').addEventListener('click',saveConfig);
    $('resetSettings').addEventListener('click',()=>fillForm(C.config()));
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeConfig();});
    if(formatMode){await initDialog();return;}
    if(demo){loadDemo();return;}
    render();
    try{
      if(!window.tableau?.extensions)throw new Error('No se encontró la biblioteca Extensions API.');
      await window.tableau.extensions.initializeAsync({configure:openFormatDialog});
      worksheet=window.tableau.extensions.worksheetContent.worksheet;
      initialized=true;
      readConfig();
      worksheet.addEventListener(window.tableau.TableauEventType.SummaryDataChanged,enqueue);
      const settingsEvent=window.tableau.TableauEventType.SettingsChanged;
      if(settingsEvent)window.tableau.extensions.settings.addEventListener(settingsEvent,()=>{readConfig();render();});
      enqueue();
    }catch(e){
      unavailable='No se pudo iniciar la extensión de Tableau. Revisa la configuración y los permisos.';render();
    }
  }
  init();
}());
