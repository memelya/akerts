// Регрессия графиков: открывает запущенное приложение (демо: python3 start_demo.py --no-browser),
// проходит «Пульс», вкладку опроса с каскадом и графики диалога, водит курсором по графикам
// и собирает window.ChartCheck.report() + ошибки страницы. Код выхода 1 — найдены проблемы.
// Запуск: node check_charts.js [http://127.0.0.1:8040] [папка для скриншотов]
const {chromium}=require('playwright');
const base=(process.argv[2]||'http://127.0.0.1:8040').replace(/\/$/,'');
const shots=process.argv[3]||null;
(async()=>{
 const browser=await chromium.launch();const problems=[];const log=(...a)=>console.log(...a);
 const check=async(page,where)=>{
  await page.waitForTimeout(700);
  const rep=await page.evaluate(()=>window.ChartCheck?window.ChartCheck.report():[{title:'ChartCheck',issues:['скрипт проверки не загружен']}]);
  const charts=await page.evaluate(()=>document.querySelectorAll('.pulse-chart svg,.charts svg,.cs-stage').length);
  log(where+': графиков '+charts+', замечаний '+rep.length);for(const r of rep){problems.push(where+' · '+r.title+': '+r.issues.join('; '));}
 };
 const hover=async page=>{for(const svg of (await page.$$('.pulse-chart svg')).slice(0,12)){const b=await svg.boundingBox();if(!b)continue;for(const f of [0.1,0.5,0.95])await page.mouse.move(b.x+b.width*f,b.y+b.height/2);}};
 for(const [name,viewport] of [['ПК',{width:1440,height:1000}],['телефон',{width:390,height:844}]]){
  const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/genui/#pulse');await page.waitForSelector('.pp-card',{timeout:180000});
  await check(page,name+' · Пульс');
  // Самопроверка проверяющего: подложенный график с NaN должен быть пойман
  const caught=await page.evaluate(()=>{const h=document.createElement('div');h.className='pulse-chart';h.innerHTML='<svg viewBox="0 0 100 50"><path d="M0,NaN L10,5"></path><text x="5" y="20">NaN</text></svg>';document.querySelector('.pulse-page').append(h);const r=window.ChartCheck.inspect().some(x=>x.host===h);h.remove();return r;});
  if(!caught)problems.push(name+' · самопроверка: подложенный NaN не пойман');
  // Раскрыть первые карточки «Разобрать» и их графики за 4 недели
  const opens=page.locator('.pp-card button',{hasText:'Разобрать'});const n=Math.min(2,await opens.count());
  for(let i=0;i<n;i++){await opens.nth(0).click();await page.waitForSelector('.pp-more:not([hidden]) details.pc-how',{timeout:60000}).catch(()=>{});}
  for(const d of (await page.$$('details.pc-how')).slice(0,3)){await d.evaluate(n=>n.open=true);}
  await page.waitForSelector('.pulse-check-charts .pulse-chart',{timeout:30000}).catch(()=>problems.push(name+' · Пульс: графики карточки не открылись'));
  await hover(page);await check(page,name+' · Пульс, графики карточек');
  // Вкладка опроса: каскад по каждому периоду и строка-пояснение
  const tab=page.locator('[data-tab=survey]');
  if(await tab.count()){await tab.click();await page.waitForSelector('.dp-head',{timeout:90000});await page.waitForSelector('.cs-stage',{timeout:30000}).catch(()=>{});
   const opts=await page.$$eval('.cs-head select option',o=>o.map(x=>x.value));
   for(const v of opts.slice(0,5)){await page.selectOption('.cs-head select',v);await page.locator('.cs-row').nth(1).click();
    const note=await page.locator('.dp-sec .chart-note').first().textContent();if(!note||/NaN|undefined/.test(note))problems.push(name+' · каскад: пустое пояснение для периода '+v);}
   await hover(page);
   const note=await page.locator('.pulse-chart .chart-note').first().textContent().catch(()=>null);if(note&&/NaN|undefined/.test(note))problems.push(name+' · строка-пояснение: '+note);
   await check(page,name+' · Опрос');
   if(shots){await page.locator('.cs-stage').first().screenshot({path:shots+'/cascade-'+(viewport.width)+'.png'}).catch(()=>{});}
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(overflow>1)problems.push(name+' · Опрос: горизонтальная прокрутка '+overflow+' px');}
  if(errors.length)problems.push(name+' · ошибки страницы: '+errors.join(' | '));
  await page.close();
 }
 await browser.close();
 if(problems.length){console.log('\nНАЙДЕНО '+problems.length+':');problems.forEach(p=>console.log(' - '+p));process.exit(1);}
 console.log('\nOK: графики без NaN, выхода за край и наложений подписей');
})().catch(e=>{console.error(e);process.exit(2);});
