import {inspectFrames,readFrames,advanceFrame} from './frames.js';
import {extractPage} from './extract.js';
import {fingerprint,formatExport,sameOrigin,mergeFramePages,chapterTransition,chapterCoverage} from './core.js';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search), tabId=Number(params.get('tab')), session=params.get('session')||crypto.randomUUID();
let discoveredFrames=[];
let origin=params.get('origin')||'',pages=[],selected=0,running=false,busy=false,stopRequested=false;
const storageKey='reader.session.'+session;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const message=(s,error=false)=>{$('message').textContent=s;$('message').classList.toggle('error',error);};
const bounded=(id,min,max,fallback)=>Math.min(max,Math.max(min,Number($(id).value)||fallback));
const options=()=>({returnErrors:true,expectedOrigin:origin,fullPage:$('mode').value==='full',selector:$('mode').value==='selector'?$('selector').value.trim():'',selection:$('mode').value==='selection',embedImages:$('embed').checked,allowButtons:$('buttons').checked});
const settings=()=>({mode:$('mode').value,selector:$('selector').value,embed:$('embed').checked,buttons:$('buttons').checked,limit:$('limit').value,delay:$('delay').value,format:$('format').value,chunks:$('chunks').value});
function setBusy(value){busy=value;for(const id of ['capture','start','clear','grant','diagnose','prepareFrames','pasteAdd','mode','selector','embed','buttons','limit','delay'])$(id).disabled=value;$('stop').disabled=!running;renderFramePermissions();render();}
async function save(){try{await chrome.storage.local.set({[storageKey]:{origin,pages,settings:settings()}});$('saveStatus').textContent='Сохранено локально в браузере.';}catch(e){$('saveStatus').textContent='Локальное хранилище переполнено или недоступно. Скачайте экспорт; новые данные пока только в панели.';}}
async function read(action='read',expected=null,opts=options()){
  if($('mode').value==='selector'&&!opts.selector)throw new Error('Введите CSS-селектор.');
  const tab=await chrome.tabs.get(tabId);
  if(tab.url&&!sameOrigin(tab.url,origin))throw new Error('Исходная вкладка покинула выбранный сайт. Откройте новое окно Reader для другого сайта.');
  if(tab.status==='loading')throw new Error('Страница ещё загружается.');
  let results;
  try {results=await chrome.scripting.executeScript({target:{tabId},func:extractPage,args:[{...opts,returnErrors:true,skipFrames:action==='read'},action,expected]});}
  catch(e){throw new Error('Chrome: '+(e?.message||String(e)));}
  const entry=results?.[0];
  if(entry?.error)throw new Error('Ошибка исполнения: '+(entry.error.message||String(entry.error)));
  const r=entry?.result;
  if(!r)throw new Error('Скрипт не вернул результат. Это не доказывает отсутствие разрешения. Откройте диагностику.');
  if(action==='read'){
    const topProbe=await chrome.scripting.executeScript({target:{tabId},func:extractPage,args:[opts,'probe']});
    const probe=topProbe[0]?.result;
    let merged=r;
    if(probe?.frames?.length||r.readerError){
      const reports=await collectFrames(opts);
      merged=mergeFramePages(r,reports,probe,tab.url||probe?.url||origin);
      if(merged.readerError)throw new Error(merged.readerError+' — '+reports.map(f=>`${f.pattern||f.url}: ${f.error||f.page?.readerError||'OK'}`).join('; ')+(reports.some(f=>!f.granted&&f.pattern)?' . Нажмите «Найти iframe» и разрешите нужный источник.':''));
      if(reports.some(f=>f.error||f.page?.readerError)){merged={...merged,warnings:[...new Set([...merged.warnings,...reports.filter(f=>f.error||f.page?.readerError).map(f=>`Фрейм ${f.pattern||f.url}: ${f.error||f.page.readerError}`)])],next:{blocked:'Есть непрочитанные фреймы. Проверьте разрешения и полноту.'}};}
    }
    if(!sameOrigin(merged.url,origin))throw new Error('Сбор остановлен: изменился сайт.');merged.fingerprint=await fingerprint(merged);return merged;
  }
  if(r.readerError)throw new Error(r.readerErrorName+': '+r.readerError);return r;
}
async function discover(){
  requireOrigin();const tab=await chrome.tabs.get(tabId);if(!sameOrigin(tab.url,origin))throw new Error('Исходная вкладка покинула выбранный сайт.');
  discoveredFrames=await inspectFrames(chrome,tabId);renderFramePermissions();return discoveredFrames;
}
function renderFramePermissions(){const el=$('framePermissions');el.replaceChildren();const groups=new Map();for(const f of discoveredFrames){if(f.pattern&&!groups.has(f.pattern))groups.set(f.pattern,f.granted);}
  for(const [pattern,granted] of groups){const b=document.createElement('button');b.className='secondary';b.textContent=(granted?'Доступ выдан: ':'Разрешить: ')+pattern;b.disabled=granted||busy;b.onclick=async()=>{try{const ok=await chrome.permissions.request({origins:[pattern]});await discover();message(ok?'Доступ выдан. Нажмите «Собрать текущую страницу».':'Доступ не предоставлен.',!ok);}catch(e){message(e.message,true);}};el.append(b);}
}
async function collectFrames(opts){return readFrames(chrome,tabId,await discover(),extractPage,opts);}
$('prepareFrames').onclick=async()=>{if(busy)return;setBusy(true);try{const fs=await discover();message(fs.length?`Найдено фреймов: ${fs.length}. Разрешите нужные источники отдельными кнопками ниже.`:'Вложенные фреймы не найдены.');}catch(e){message(e.message,true);}finally{setBusy(false);}};
$('pasteAdd').onclick=async()=>{if(busy)return;try{requireOrigin();const tab=await chrome.tabs.get(tabId);if(!sameOrigin(tab.url,origin))throw new Error('Исходная вкладка покинула сайт.');const text=$('pasteText').value.trim();if(!text)throw new Error('Вставьте скопированный текст.');const p={title:tab.title||'Ручной импорт',url:tab.url,capturedAt:new Date().toISOString(),markdown:text,text,links:[],images:[],warnings:['Ручной импорт: полнота и формат зависят от скопированного текста.'],next:{blocked:'Ручной импорт.'}};p.fingerprint=await fingerprint(p);const added=add(p);await save();message(added?'Текст добавлен.':'Такой текст уже сохранён.');}catch(e){message(e.message,true);}};

async function readReady(opts=options()){let lastError;const deadline=Date.now()+25000;let previous=null;while(Date.now()<deadline&&!stopRequested){try{const p=await read('read',null,opts);if(previous?.fingerprint===p.fingerprint)return p;previous=p;}catch(e){lastError=e;previous=null;if(/покинула выбранный сайт|изменился сайт|CSS-селектор|Cannot access|No tab with id|Missing host permission|Extension context invalidated/.test(e.message))throw e;}await wait(650);}throw lastError||new Error('Сбор остановлен или содержимое не стабилизировалось.');}
function add(p){if(pages.some(x=>x.fingerprint===p.fingerprint))return false;pages.push(p);selected=pages.length-1;render();return true;}
function render(){
  $('count').textContent=pages.length;$('chars').textContent=pages.reduce((a,p)=>a+p.markdown.length,0).toLocaleString('ru-RU');$('imgCount').textContent=pages.reduce((a,p)=>a+p.images.length,0);
  $('download').disabled=$('copy').disabled=!pages.length;$('clear').disabled=busy||!pages.length;
  const el=$('pages');el.replaceChildren();
  if(!pages.length){const p=document.createElement('p');p.className='hint';p.textContent='Здесь появятся собранные страницы.';el.append(p);}
  pages.forEach((p,i)=>{const row=document.createElement('div');row.className='page'+(selected===i?' active':'');const name=document.createElement('button');name.className='name';name.textContent=`${i+1}. ${p.title}`;const info=document.createElement('small');info.textContent=`${p.markdown.length} симв. · ${p.images.length} изображ. · ${p.warnings.length} предупрежд.`;name.append(info);name.title=p.contentUrl||p.url;name.onclick=()=>{selected=i;render();};const remove=document.createElement('button');remove.className='remove';remove.textContent='×';remove.title='Удалить страницу';remove.disabled=busy;remove.onclick=async()=>{pages.splice(i,1);selected=Math.max(0,Math.min(selected,pages.length-1));render();await save();};row.append(name,remove);el.append(row);});
  const page=pages[selected];$('preview').textContent=page?`${page.title}\n${page.contentUrl||page.url}\n${page.warnings.length?'\n⚠ '+page.warnings.join('\n⚠ ')+'\n':''}\n${page.markdown}`:'Пока ничего не собрано.';
}
function requireOrigin(){if(!origin||!/^https?:\/\//.test(origin))throw new Error('Откройте обычную HTTP/HTTPS страницу и нажмите значок расширения.');}
function hostPattern(){const u=new URL(origin);return u.protocol+'//'+u.hostname+'/*';}
async function grant(){requireOrigin();const pattern=hostPattern();const ok=await chrome.permissions.request({origins:[pattern]});const confirmed=await chrome.permissions.contains({origins:[pattern]});message(ok&&confirmed?'Разрешение подтверждено. Нажмите «Диагностика» или «Собрать текущую страницу».':'Постоянное разрешение не подтверждено. Откройте сайт, нажмите значок Reader и попробуйте снова.',!confirmed);return confirmed;}
$('diagnose').onclick=async()=>{if(busy)return;setBusy(true);const lines=[];let failed=false;try{requireOrigin();lines.push('Версия: '+chrome.runtime.getManifest().version);lines.push('Разрешение сайта: '+(await chrome.permissions.contains({origins:[hostPattern()]})?'выдано':'не подтверждено (activeTab может всё равно работать)'));const p=await read('probe');lines.push('Выполнение скрипта: OK','Загрузка: '+p.readyState,'Символов видимого текста: '+p.bodyChars,'iframe: '+p.frames.length);for(const f of p.frames)lines.push((f.accessible?'Доступен: ':'Недоступен: ')+(f.src||'(без src)'));const reports=await collectFrames(options());lines.push('Обнаружено вложенных фреймов: '+reports.length);for(const f of reports)lines.push('Фрейм '+f.frameId+' '+(f.pattern||f.url)+': '+(f.granted?'доступ выдан':'нет разрешения')+'; '+(f.probe?.bodyChars||0)+' симв.; '+(f.error||f.page?.readerError||'OK'));try{const page=await read('read');lines.push('Извлечение: OK, '+page.markdown.length+' симв.');if(page.warnings.length)lines.push(...page.warnings);}catch(e){failed=true;lines.push('Извлечение: '+e.message);}}catch(e){failed=true;lines.push('Ошибка: '+e.message);}finally{setBusy(false);message(lines.join('\n'),failed);}};
$('grant').onclick=()=>grant().catch(e=>message(e.message,true));
$('focus').onclick=async()=>{try{const t=await chrome.tabs.get(tabId);await chrome.windows.update(t.windowId,{focused:true});await chrome.tabs.update(tabId,{active:true});}catch(e){message('Исходная вкладка закрыта.',true);}};
$('capture').onclick=async()=>{if(busy)return;setBusy(true);try{requireOrigin();stopRequested=false;const p=await readReady();const added=add(p);await save();message(added?`Сохранено: ${p.title}${p.warnings.length?' (есть предупреждения, см. предпросмотр)':''}`:'Такая страница уже сохранена.');}catch(e){message(`Не удалось собрать: ${e.message}\nЕсли доступ потерян, нажмите «Разрешить доступ к сайту».`,true);}finally{setBusy(false);}};
$('start').onclick=async()=>{if(busy)return;setBusy(true);stopRequested=false;let reason='';let count=0;let chapter=null;try{
  requireOrigin();const opts=options();if(opts.selection)throw new Error('Автосбор недоступен для выделенного текста.');
  if($('mode').value==='selector'&&!opts.selector)throw new Error('Введите CSS-селектор.');
  const limit=bounded('limit',1,200,30),delay=bounded('delay',1,15,2)*1000;
  let current=await readReady(opts);chapter=current.chapter;
  const initialBlock=chapterTransition(chapter,current.chapter?.current,current.next);
  if(limit>1&&!initialBlock&&!current.next.blocked&&!window.confirm(`Найден переход: ${current.next.label}\n${current.next.href||'Кнопка страницы (логика сайта)'}\nСобрать до ${limit} страниц на ${current.next.origin||origin}?${chapter?' Только в пределах найденного оглавления главы.':''}`)){reason='Отменено до старта.';return;}
  running=true;setBusy(true);const seen=new Set();
  while(!stopRequested&&count<limit){
    if(seen.has(current.fingerprint)){reason='Обнаружен цикл страниц.';break;}seen.add(current.fingerprint);if(add(current))await save();count++;message(`Собрано в этом запуске: ${count}/${limit}\n${current.title}`);
    if(count>=limit){reason='Достигнут лимит страниц.';break;}
    const chapterBlock=chapterTransition(chapter,current.chapter?.current,current.next);if(chapterBlock){reason=chapterBlock;break;}
    if(current.next.blocked){reason=current.next.blocked;break;}
    if(stopRequested)break;
    const sourceTab=await chrome.tabs.get(tabId);if(!sameOrigin(sourceTab.url,origin)||sourceTab.status==='loading')throw new Error('Исходная вкладка изменилась или загружается.');
    const response=current.next.frameId!=null?await advanceFrame(chrome,tabId,current.next,extractPage,opts):await read('next',current.next,opts);if(!response.ok){reason=response.reason;break;}
    if(response.kind==='link'){if(!sameOrigin(response.href,origin))throw new Error('Переход за пределы сайта заблокирован.');await chrome.tabs.update(tabId,{url:response.href});}
    const deadline=Date.now()+Math.max(chapter?45000:18000,delay*3),retryAt=Date.now()+Math.max(12000,delay*2);let candidate=null,last='',lastIssue='Нет нового содержимого',retried=false;let stable=0;message(`Ожидание подраздела: ${current.next.label}\nУже собрано: ${count}.`);await wait(delay);
    while(!stopRequested&&Date.now()<deadline){try{const p=await read('read',null,opts);if(p.fingerprint!==current.fingerprint){
      if(chapter){const at=chapter.sections.findIndex(s=>s.label===current.chapter?.current);const expected=chapter.sections[at+1];if(p.chapter?.base!==chapter.base||p.chapter.current!==expected?.label){lastIssue=`Ожидался ${expected?.label}; получен ${p.chapter?.current||'неопределённый подраздел'}.`;last='';stable=0;await wait(700);continue;}}
      if(current.next.frameId!=null&&(!p.contentUrl||!sameOrigin(p.contentUrl,current.next.origin)|| (current.next.kind==='link'&&!chapter&&p.contentUrl!==current.next.href))){last='';stable=0;await wait(700);continue;}if(last===p.fingerprint)stable++;else{last=p.fingerprint;stable=1;}if(stable>=2){candidate=p;break;}}else{last='';stable=0;if(!stopRequested&&!retried&&chapter&&current.next.hasAlternate&&Date.now()>=retryAt&&p.next?.sourceUrl===current.next.sourceUrl&&p.next?.documentId===current.next.documentId&&p.next?.frameId===current.next.frameId&&p.chapter?.current===current.chapter?.current){retried=true;const alternate={...current.next,chapterMethod:'native-next'};const retry=alternate.frameId!=null?await advanceFrame(chrome,tabId,alternate,extractPage,opts):await read('next',alternate,opts);lastIssue=retry.ok?'Повторный переход через Next: ожидаем загрузку.':retry.reason;message(lastIssue+'\nОжидается: '+current.next.label);}}}catch(e){if(/изменился сайт|покинула выбранный сайт/.test(e.message))throw e;lastIssue=e.message;}await wait(700);}
    if(stopRequested)break;if(!candidate){reason=`Переход к ${current.next.label} не подтверждён. ${lastIssue} Уже собранное сохранено. Откройте источник и проверьте подраздел.`;break;}current=candidate;
  }
  if(stopRequested)reason='Остановлено пользователем.';
}catch(e){reason='Ошибка: '+e.message;message(reason,true);}finally{running=false;setBusy(false);await save();if(reason)message(`${reason}\nСобрано в запуске: ${count}. Всего сохранено: ${pages.length}.${chapter?'\n'+chapterCoverage(chapter,pages):''}`,reason.startsWith('Ошибка'));}};
$('stop').onclick=()=>{stopRequested=true;$('stop').disabled=true;message('Останавливаю сбор. Уже сохранённые страницы останутся.');};
$('clear').onclick=async()=>{if(!busy&&confirm('Удалить все материалы этой сессии из локального хранилища?')){pages=[];selected=0;render();await save();message('Материалы удалены.');}};
const exportText=()=>formatExport(pages,$('format').value,bounded('chunks',400,12000,1600));
$('download').onclick=()=>{const format=$('format').value;const type=format==='json'?'application/json':format==='jsonl'?'application/x-ndjson':'text/plain';const blob=new Blob([exportText()],{type:type+';charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`reader-${new Date().toISOString().replace(/[:.]/g,'-')}.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(exportText());message('Экспорт скопирован.');}catch(e){message('Не удалось скопировать. Используйте скачивание.',true);}};
function updateSettings(){ $('selectorWrap').hidden=$('mode').value!=='selector';$('chunksWrap').hidden=$('format').value!=='jsonl';}
for(const id of ['mode','format'])$(id).onchange=()=>{updateSettings();};
async function init(){try{const data=(await chrome.storage.local.get(storageKey))[storageKey];if(data){origin=data.origin||origin;pages=data.pages||[];for(const [id,value] of Object.entries(data.settings||{})){if(!$(id))continue;if($(id).type==='checkbox')$(id).checked=Boolean(value);else $(id).value=value;}}
  $('source').textContent=origin||'Недоступная вкладка';if(!origin)message('Откройте сайт и снова нажмите значок Reader.',true);updateSettings();render();}catch(e){message(e.message,true);}}
init();
