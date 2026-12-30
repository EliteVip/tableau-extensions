/* Lógica independiente de Tableau, compartida por el gráfico y las pruebas. */
(function (root) {
  'use strict';
  const defaults = Object.freeze({
    start:8,end:19,showEmpty:true,scale:'radius',
    low:'#b7e9ee',high:'#16833e',colorMode:'gradient',opacity:100,
    borderColor:'#ffffff',borderWidth:0.65,sectorSize:100,
    title:'Distribución por hora',showTitle:true,titleColor:'#263b3b',
    titleSize:18,titleBold:true,titleAlign:'center',font:'system',
    transparent:true,backgroundColor:'#ffffff',
    showLabels:true,hourFormat:'auto',labelColor:'#495957',labelSize:14,
    showTicks:true,tickColor:'#60716f',tickWidth:4.2,showHub:true,hubColor:'#365b50',
    showValues:false,valueSize:10,showLegend:true,showRange:true,
    legendColor:'#527169',legendSize:11,showTooltip:true,showGear:true
  });
  const palettes=Object.freeze({
    green:Object.freeze(['#b7e9ee','#16833e']),
    blue:Object.freeze(['#d4e8ff','#2155a3']),
    orange:Object.freeze(['#ffe5c9','#d76516']),
    purple:Object.freeze(['#e9d8fd','#6935a3']),
    gray:Object.freeze(['#e7e9ec','#394550'])
  });
  const fonts=Object.freeze({
    system:'"Segoe UI", Arial, sans-serif',
    arial:'Arial, sans-serif',
    verdana:'Verdana, sans-serif',
    georgia:'Georgia, serif',
    mono:'"Courier New", monospace'
  });
  const hourLabel=h=>String(h).padStart(2,'0')+':00';
  const validHour=x=>Number.isInteger(x)&&x>=0&&x<=23;
  function config(x={}) {
    if(!x||typeof x!=='object'||Array.isArray(x))x={};
    const bool=k=>typeof x[k]==='boolean'?x[k]:defaults[k];
    const color=k=>typeof x[k]==='string'&&/^#[0-9a-f]{6}$/i.test(x[k])?x[k].toLowerCase():defaults[k];
    const num=(k,min,max)=>typeof x[k]==='number'&&Number.isFinite(x[k])?Math.max(min,Math.min(max,x[k])):defaults[k];
    const choice=(k,list)=>list.includes(x[k])?x[k]:defaults[k];
    return {
      start:validHour(x.start)?x.start:defaults.start,end:validHour(x.end)?x.end:defaults.end,
      showEmpty:bool('showEmpty'),scale:choice('scale',['radius','area']),
      low:color('low'),high:color('high'),colorMode:choice('colorMode',['gradient','solid']),opacity:num('opacity',20,100),
      borderColor:color('borderColor'),borderWidth:num('borderWidth',0,3),sectorSize:num('sectorSize',60,100),
      title:typeof x.title==='string'?x.title.slice(0,120):defaults.title,
      showTitle:bool('showTitle'),titleColor:color('titleColor'),titleSize:num('titleSize',10,28),
      titleBold:bool('titleBold'),titleAlign:choice('titleAlign',['left','center','right']),
      font:choice('font',Object.keys(fonts)),
      transparent:bool('transparent'),backgroundColor:color('backgroundColor'),
      showLabels:bool('showLabels'),hourFormat:choice('hourFormat',['auto','full','short']),
      labelColor:color('labelColor'),labelSize:num('labelSize',9,18),
      showTicks:bool('showTicks'),tickColor:color('tickColor'),tickWidth:num('tickWidth',1,6),
      showHub:bool('showHub'),hubColor:color('hubColor'),
      showValues:bool('showValues'),valueSize:num('valueSize',8,14),
      showLegend:bool('showLegend'),showRange:bool('showRange'),
      legendColor:color('legendColor'),legendSize:num('legendSize',9,15),
      showTooltip:bool('showTooltip'),showGear:bool('showGear')
    };
  }
  function contrastText(hex) {
    const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const p=c.map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));
    const l=.2126*p[0]+.7152*p[1]+.0722*p[2];
    return l>.179?'#172b29':'#ffffff';
  }
  function hourRange(start, end) {
    if (!validHour(start) || !validHour(end)) throw new Error('Rango horario inválido');
    const count = ((end - start + 24) % 24) + 1;
    return Array.from({ length: count }, (_, i) => (start + i) % 24);
  }
  function parseHour(value) {
    if (typeof value === 'number') return validHour(value) ? value : null;
    if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getUTCHours() : null;
    if (typeof value !== 'string') return null;
    const s = value.trim();
    if (/^\d{1,2}$/.test(s)) return validHour(+s) ? +s : null;
    // Horas como 08:00, 8:00 PM, 8 a. m. y fechas ISO con hora.
    const simple = s.replace(/\./g, '').replace(/\s+/g, ' ').trim();
    const ampm = simple.match(/^(\d{1,2})(?::[0-5]\d(?::[0-5]\d)?)?\s*([ap])\s*m$/i);
    if (ampm) {
      const h = Number(ampm[1]);
      return h >= 1 && h <= 12 ? (h % 12) + (ampm[2].toLowerCase() === 'p' ? 12 : 0) : null;
    }
    const time = s.match(/^(\d{1,2}):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:\s*(?:Z|[+-]\d{2}:?\d{2}))?$/i);
    const iso = s.match(/^\d{4}-\d{2}-\d{2}[T ](\d{2}):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/i);
    const match = time || iso;
    return match && validHour(+match[1]) ? +match[1] : null;
  }
  function raw(cell) {
    if (cell && typeof cell === 'object' && !(cell instanceof Date)) {
      // DataValue del SDK expone getters en su prototipo, no propiedades propias.
      if ('nativeValue' in cell) return cell.nativeValue;
      if ('value' in cell) return cell.value;
    }
    return cell;
  }
  function parseHourCell(cell) {
    return parseHour(raw(cell));
  }
  function parseMeasureCell(cell) {
    const v = raw(cell);
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  }
  function createAccumulator() {
    return { buckets: Array.from({length:24}, () => ({value:0, count:0, formatted:null})), invalidHours:0, invalidMeasures:0, rows:0 };
  }
  function add(acc, hourCell, measureCell) {
    acc.rows++;
    const h = parseHourCell(hourCell);
    if (h === null) { acc.invalidHours++; return; }
    const v = parseMeasureCell(measureCell);
    if (v === null) { acc.invalidMeasures++; return; }
    const b = acc.buckets[h];
    b.value += v;
    b.count++;
    b.formatted = b.count === 1 && typeof measureCell?.formattedValue === 'string' ? measureCell.formattedValue.slice(0,240) : null;
  }
  function buildSeries(acc, options) {
    const hours = hourRange(options.start, options.end);
    const entries = hours.map(h => ({ hour:h, ...acc.buckets[h] }));
    const visible = options.showEmpty ? entries : entries.filter(d => d.count > 0);
    const max = Math.max(0, ...visible.map(d => d.value));
    const total = visible.reduce((s,d) => s + d.value, 0);
    return {
      entries:visible, max, total, negative:visible.filter(d=>d.value<0).length,
      present:entries.filter(d=>d.count>0).length, expected:hours.length
    };
  }
  function ratio(value,max,scale) {
    if (!(max > 0) || !(value > 0)) return 0;
    const r = Math.min(1,value/max);
    return scale === 'area' ? Math.sqrt(r) : r;
  }
  function colorAt(low, high, t) {
    t = Math.min(1,Math.max(0,t));
    const c = [1,3,5].map(i => Math.round(parseInt(low.slice(i,i+2),16)*(1-t) + parseInt(high.slice(i,i+2),16)*t));
    return '#' + c.map(v=>v.toString(16).padStart(2,'0')).join('');
  }
  function point(cx,cy,r,deg) {
    const rad = deg*Math.PI/180;
    return [cx + r*Math.sin(rad), cy - r*Math.cos(rad)];
  }
  // La marca de cada hora identifica el inicio del intervalo, no su centro.
  function sectorAngles(index,count) {
    if (!Number.isInteger(count) || count < 1 || !Number.isInteger(index) || index < 0 || index >= count) {
      throw new Error('Índice de sector inválido');
    }
    const step = 360/count;
    return { start:index*step, middle:(index+0.5)*step, end:(index+1)*step };
  }
  function sector(cx,cy,r,start,end) {
    if (!(r > 0) || !(end > start) || end-start > 360.000001) return '';
    // Tres puntos a igual distancia del centro: inicio, media hora y final.
    // Dos arcos SVG circulares forman una unión suave en el punto medio.
    const a=point(cx,cy,r,start), mid=point(cx,cy,r,(start+end)/2), b=point(cx,cy,r,end);
    const large=(end-start)/2 >= 180 ? 1 : 0;
    return 'M '+cx+' '+cy+' L '+a.join(' ')+' A '+r+' '+r+' 0 '+large+' 1 '+mid.join(' ')+' A '+r+' '+r+' 0 '+large+' 1 '+b.join(' ')+' Z';
  }
  const api={defaults,palettes,fonts,config,contrastText,hourLabel,hourRange,parseHour,parseHourCell,parseMeasureCell,createAccumulator,add,buildSeries,ratio,colorAt,point,sectorAngles,sector};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ClockCore=api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
