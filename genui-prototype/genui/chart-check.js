/* Самопроверка графиков перед тем, как их увидит пользователь.
   Ищет: NaN / undefined / Infinity в координатах и подписях, подписи за краем области графика,
   наложение подписей друг на друга. Найденное показывает строкой под графиком и пишет в консоль;
   window.ChartCheck.report() отдаёт полный список для регрессии (check_charts.js). */
(()=>{
'use strict';
const BAD=/\b(NaN|undefined|Infinity)\b/;
const ATTRS=['d','x','y','x1','x2','y1','y2','cx','cy','r','width','height','points','transform','viewBox'];
const HOSTS='.pulse-chart,.cs-stage,.charts,.pc-cal,.dp-wbars,.dp-ratings,.wc-grid,.pp-spark';
const found=new Map();
function textIssues(node){
 const out=[];const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
 for(let t=walker.nextNode();t;t=walker.nextNode())if(BAD.test(t.nodeValue)){out.push('в подписи «'+t.nodeValue.trim().slice(0,60)+'»');if(out.length>2)break;}
 return out;
}
function svgIssues(root){
 const out=[];
 for(const n of root.querySelectorAll('*')){for(const a of ATTRS){const v=n.getAttribute&&n.getAttribute(a);if(v&&BAD.test(v)){out.push('координата '+n.tagName+'.'+a+'='+v.slice(0,30));break;}}if(out.length>2)break;}
 const vb=root.viewBox&&root.viewBox.baseVal;
 if(vb&&vb.width){
  const texts=[...root.querySelectorAll('text')].filter(t=>t.textContent.trim()&&getComputedStyle(t).visibility!=='hidden'&&getComputedStyle(t).display!=='none');
  const boxes=[];
  for(const t of texts){let b;try{b=t.getBBox();}catch(e){continue;}if(!b.width)continue;
   if(b.x<vb.x-2||b.y<vb.y-2||b.x+b.width>vb.x+vb.width+2||b.y+b.height>vb.y+vb.height+2)out.push('подпись «'+t.textContent.trim().slice(0,30)+'» выходит за край графика');
   boxes.push([t,b]);}
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const [ta,a]=boxes[i],[tb,b]=boxes[j];
   const w=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x),h=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
   if(w>2&&h>2&&w*h>0.3*Math.min(a.width*a.height,b.width*b.height))out.push('подписи «'+ta.textContent.trim().slice(0,20)+'» и «'+tb.textContent.trim().slice(0,20)+'» накладываются');}
 }
 return out;
}
function inspect(scope=document){
 const issues=[];
 for(const host of scope.querySelectorAll(HOSTS)){
  if(!host.isConnected||!host.offsetParent)continue;
  const list=[...textIssues(host)];
  for(const s of host.querySelectorAll('svg'))list.push(...svgIssues(s));
  const uniq=[...new Set(list)];
  if(uniq.length)issues.push({host,title:(host.closest('section,.pulse-card,.turn,div')?.querySelector('h2,h3,h4')?.textContent||'График').trim().slice(0,80),issues:uniq});
 }
 return issues;
}
function mark(){
 for(const it of inspect()){
  const key=it.title+'|'+it.issues.join('|');
  if(it.host.nextElementSibling?.classList.contains('chart-check'))continue;
  const p=document.createElement('p');p.className='chart-check';p.setAttribute('role','note');
  p.textContent='Проверка графика: '+it.issues.slice(0,3).join('; ')+'. Сверьте значения с таблицей.';
  it.host.after(p);if(!found.has(key)){found.set(key,it);console.warn('ChartCheck:',it.title,it.issues);}
 }
}
let timer=null;
const observer=new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(mark,400);});
const start=()=>observer.observe(document.body,{childList:true,subtree:true});
if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
window.ChartCheck={inspect,report:()=>inspect().map(x=>({title:x.title,issues:x.issues})),seen:()=>[...found.values()].map(x=>({title:x.title,issues:x.issues}))};
})();
