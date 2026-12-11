(function(){
if(globalThis.__uarFrameReaderV23)return;globalThis.__uarFrameReaderV23=true;
// Self-contained function: executed in the source page's isolated world.
function extractPage(options = {}, action = 'read', expected = null) {
  try {
  if(options.expectedOrigin && location.origin!==options.expectedOrigin) throw new Error('Исходная вкладка покинула выбранный сайт.');
  if(action==='probe') return {ok:true,url:location.href,title:document.title,readyState:document.readyState,bodyChars:document.body?.innerText?.length||0,frames:[...document.querySelectorAll('iframe')].map(e=>{let accessible=false;try{accessible=!!e.contentDocument?.body}catch{}return {src:e.getAttribute('src')||'',accessible};})};
  const tidy = s => String(s ?? '').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();
  const visible = el => { if (!el || el.nodeType !== 1) return false; const s = el.ownerDocument.defaultView.getComputedStyle(el); return !el.closest('[hidden],[inert],[aria-hidden="true"]') && s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length > 0; };
  const abs = (s, base=document.baseURI) => {try {const u=new URL(s,base);return /^https?:$/.test(u.protocol) ? u.href : null;}catch{return null;}};
  const ignored = 'script,style,noscript,template,svg,canvas,nav,footer,button,input,textarea,select,form,[role="navigation"],[role="banner"],[role="dialog"],[aria-modal="true"],.advertisement,.cookie-banner,.cookie-consent' + (options.fullPage ? '' : ',aside');
  const escapeMd = s => s.replace(/([\\`*_[\]<>|])/g,'\\$1');
  const inlineCode = s => {const run=Math.max(0,...(s.match(/`+/g)||[]).map(x=>x.length))+1;const f='`'.repeat(run);return f+(/^[` ]|[` ]$/.test(s)?' '+s+' ':s)+f;};
  const fence = s => '`'.repeat(Math.max(3,1+Math.max(0,...(s.match(/`+/g)||[]).map(x=>x.length))));
  const links = new Map(), images = new Map(), warnings=[];
  let embeddedSize=0;
  const imageInfo = el => {
    const raw=el.currentSrc||el.getAttribute('src')||el.getAttribute('data-src')||'';
    const url=abs(raw,el.ownerDocument.baseURI);
    const alt=tidy(el.getAttribute('alt')||el.getAttribute('title')||'Изображение');
    const key=url||raw;
    if(!key)return '';
    if(!images.has(key)) {
      const item={url,alt,width:el.naturalWidth||null,height:el.naturalHeight||null};
      if(options.embedImages && el.complete && el.naturalWidth && el.naturalHeight && embeddedSize<5_000_000) {
        try { const c=el.ownerDocument.createElement('canvas'); const scale=Math.min(1,1600/Math.max(el.naturalWidth,el.naturalHeight));c.width=Math.max(1,Math.round(el.naturalWidth*scale));c.height=Math.max(1,Math.round(el.naturalHeight*scale));c.getContext('2d').drawImage(el,0,0,c.width,c.height);const data=c.toDataURL('image/webp',0.85);if(data.length<2_000_000 && embeddedSize+data.length<=5_000_000){item.dataUrl=data;embeddedSize+=data.length;}else item.note='Image exceeds local embedding limit'; } catch {item.note='Browser origin restrictions prevent embedding';}
      }
      images.set(key,item);
    }
    return url?`![${escapeMd(alt)}](<${url.replace(/>/g,'%3E')}>)`:`[Изображение: ${escapeMd(alt)}]`;
  };
  const assessment = () => /(?:^|\b)(exam|quiz|assessment|test attempt|экзамен|тестирование)(?:\b|$)/i.test(location.pathname+' '+document.title+' '+(document.querySelector('h1')?.innerText||'')) || [...document.querySelectorAll('input[type="radio"],input[type="checkbox"],button,input[type="submit"]')].some(e=>visible(e)&& (e.matches('input[type="radio"],input[type="checkbox"]') || /^(submit|finish attempt|check answer|отправить|завершить попытку|проверить ответ)$/i.test(tidy(e.innerText||e.value||e.getAttribute('aria-label')))));
  const findNext = () => {
    if(assessment()) return {blocked:'Обнаружена возможная форма экзамена/опроса. Автопереход отключён; читайте страницы вручную.'};
    let candidates=[];
    for(const e of document.querySelectorAll('a[href],button,[role="button"],[role="link"]')) {
      if(!visible(e)||e.closest('form')||e.matches(':disabled,[aria-disabled="true"],[disabled]')||e.closest('[aria-disabled="true"]'))continue;
      const labels=[e.getAttribute('aria-label'),e.getAttribute('title'),e.innerText].map(tidy).filter(Boolean);
      const label=labels[0]||'';
      if(labels.some(t=>/\b(submit|finish|complete|answer|previous|back|prev)\b|отправить|завершить|ответ|назад|предыдущ/i.test(t)))continue;
      const relNext=(e.getAttribute('rel')||'').split(/\s+/).includes('next');
      const exact=labels.some(t=>/^(next(?:\s+(?:page|section|chapter|lesson|step|topic))?|continue|следующ(?:ая|ий|ее|ую)(?:\s+(?:страница|раздел|глава|урок|шаг|тема|страницу))?|далее|впер[её]д)(?:\s*[›»→>])?$/i.test(t));
      if(!relNext&&!exact)continue;
      const href=e.matches('a[href]')?abs(e.getAttribute('href')):null;
      if(e.matches('a[href]')&&(!href||new URL(href).origin!==location.origin||e.hasAttribute('download')||(e.target&&!['_self',''].includes(e.target))))continue;
      if(href===location.href)continue;
      if(!href&&!options.allowButtons)continue;
      const score=(relNext?100:0)+(href?20:0)+(exact?10:0);
      candidates.push({e,score,label:label||'rel=next',href,kind:href?'link':'button'});
    }
    candidates.sort((a,b)=>b.score-a.score);
    const c=candidates[0];if(!c)return {blocked:'Нет подходящей кнопки или ссылки Next.'};
    const ties=candidates.filter(x=>x.score===c.score);
    if(ties.length>1 && (!c.href || ties.some(x=>x.href!==c.href)))return {blocked:'Найдено несколько разных вариантов Next. Перейдите вручную.'};
    return {element:c.e,kind:c.kind,label:c.label,href:c.href};
  };
  if(action==='next') {
    const n=findNext();
    if(n.blocked)return {ok:false,reason:n.blocked};
    if(!expected||n.kind!==expected.kind||n.label!==expected.label||n.href!==expected.href)return {ok:false,reason:'Элемент Next изменился. Запустите сбор заново.'};
    if(n.kind==='button'){n.element.click();return {ok:true,kind:'button'};}
    // Links are navigated by tabs.update in the dashboard, not arbitrary page handlers.
    return {ok:true,kind:'link',href:n.href};
  }
  const next=options.frameRead?{blocked:'Навигация внутри iframe вручную.'}:findNext();delete next.element;
  let root=null;
  if(options.selector){try {root=document.querySelector(options.selector);}catch{throw new Error('Некорректный CSS-селектор');}if(!root||!visible(root))throw new Error('Видимый элемент по CSS-селектору не найден');}
  const selection=options.selection?window.getSelection():null;
  if(options.selection&&(!selection||selection.isCollapsed))throw new Error('Сначала выделите нужный текст на исходной странице');
  if(!root&&!options.selection&&options.fullPage)root=document.body;
  if(!root&&!options.selection){
    const candidates=[...document.querySelectorAll('main,article,[role="main"],#content,#main,.course-content,.lesson-content,.content,.chapter-content,.page-content')].filter(visible);
    const score=e=>{const t=tidy(e.innerText);const noise=[...e.querySelectorAll('nav,footer,aside,form')].reduce((s,n)=>s+tidy(n.innerText).length,0);return Math.min(t.length,500000)-noise*1.5+Math.min(e.querySelectorAll('p,pre,table,h1,h2,h3').length,100)*25+(e.matches('main,article,[role="main"]')?120:0);};
    candidates.sort((a,b)=>score(b)-score(a));root=candidates.find(e=>tidy(e.innerText).length>=30)||document.body;
  }
  const render=(node,depth=0,ignoreVisibility=false) => {
    if(!node||depth>100)return '';
    if(node.nodeType===3)return escapeMd(node.textContent.replace(/\s+/g,' '));
    if(node.nodeType===11)return [...node.childNodes].map(c=>render(c,depth+1,true)).join('');
    if(node.nodeType!==1)return '';
    const e=node, tag=e.tagName.toLowerCase();
    if(e.matches(ignored)||(!ignoreVisibility&&!visible(e)&&e.ownerDocument.defaultView.getComputedStyle(e).display!=='contents'))return '';
    if(!options.fullPage&&e.matches('header')&&e!==root&&e.closest('article,main,[role="main"]')===null)return '';
    const kids=()=>{const children=e.shadowRoot?[...e.shadowRoot.childNodes]:tag==='slot'&&e.assignedNodes({flatten:true}).length?e.assignedNodes({flatten:true}):[...e.childNodes];return children.map(c=>render(c,depth+1,ignoreVisibility)).join('');};
    if(/^h[1-6]$/.test(tag))return '\n\n'+'#'.repeat(Number(tag[1]))+' '+tidy(kids())+'\n\n';
    if(tag==='br')return '\n';if(tag==='hr')return '\n\n---\n\n';
    if(tag==='pre'){const s=e.innerText??e.textContent??'';const lang=(e.querySelector('code')?.className||'').match(/(?:language|lang)-([\w+-]+)/)?.[1]||'';const f=fence(s);return `\n\n${f}${lang}\n${s.replace(/\n$/,'')}\n${f}\n\n`;}
    if(tag==='code'||tag==='kbd'||tag==='samp')return inlineCode(e.textContent||'');
    if(tag==='img')return imageInfo(e);
    if(tag==='a'){const url=abs(e.getAttribute('href')||'',e.ownerDocument.baseURI),label=tidy(kids());if(!url)return label;if(label)links.set(url,{url,label:tidy(e.innerText)||label});return label?`[${label}](<${url.replace(/>/g,'%3E')}>)`:'';}
    if(tag==='table'){
      const rows=[...e.rows].map(r=>[...r.cells].map(c=>tidy([...c.childNodes].map(n=>render(n,depth+1,ignoreVisibility)).join('')).replace(/(?<!\\)\|/g,'\\|')));
      if(!rows.length)return '';const cols=Math.max(...rows.map(r=>r.length));const row=r=>'| '+Array.from({length:cols},(_,i)=>r[i]||'').join(' | ')+' |';
      return '\n\n'+row(rows[0])+'\n'+row(Array(cols).fill('---'))+'\n'+rows.slice(1).map(row).join('\n')+'\n\n';
    }
    if(tag==='ul'||tag==='ol'){let i=Number(e.getAttribute('start'))||1;const items=[...e.children].filter(c=>c.tagName==='LI');return '\n\n'+items.map(li=>{const content=render(li,depth+1,ignoreVisibility).trim();return (tag==='ol'?`${i++}. `:'- ')+content.replace(/\n/g,'\n  ');}).join('\n')+'\n\n';}
    if(tag==='strong'||tag==='b'){const s=kids().trim();return s?'**'+s+'**':'';}
    if(tag==='em'||tag==='i'){const s=kids().trim();return s?'*'+s+'*':'';}
    if(tag==='blockquote')return '\n\n'+kids().trim().split('\n').map(s=>'> '+s).join('\n')+'\n\n';
    if(tag==='iframe'){if(options.skipFrames)return '';try{const doc=e.contentDocument;if(doc?.body){return '\n\n'+render(doc.body,depth+1)+'\n\n';}}catch{}warnings.push('Недоступный iframe: '+(abs(e.src)||'без URL'));return '';}
    const s=kids();return /^(p|div|section|article|main|header|figure|figcaption|dl|dt|dd|address|details|summary|hgroup)$/.test(tag)?'\n\n'+s.trim()+'\n\n':s;
  };
  let markdown=options.selection?render(selection.getRangeAt(0).cloneContents(),0,true):render(root);
  // Collapse redundant blank lines outside fenced code, preserving all code indentation.
  let inFence=false, fenceLen=0, blank=false;const out=[];
  for(const line of markdown.split('\n')){const m=line.match(/^\s*(`{3,})(.*)$/);if(m&&(!inFence||m[1].length>=fenceLen&& !m[2].trim())){inFence=!inFence;fenceLen=inFence?m[1].length:0;out.push(line.trimEnd());blank=false;continue;}if(inFence){out.push(line);continue;}const l=line.trimEnd();if(!l.trim()){if(!blank)out.push('');blank=true;}else{out.push(l);blank=false;}}
  markdown=out.join('\n').trim();
  if(!markdown&&root){warnings.push('Основное содержимое не найдено; выберите видимый текст или CSS-селектор.');}
  if(!markdown)throw new Error('На странице нет доступного текста');
  if(!options.selection&&!options.selector&&!options.allowHeadingOnly&&!markdown.split('\n').some(l=>l.trim()&&!/^#{1,6}\s/.test(l.trim()))){throw new Error('Получены только заголовки, без учебного текста. Дождитесь загрузки, откройте подраздел или проверьте iframe. '+warnings.join('; '));}
  const pageTitle=tidy(root?.querySelector('h1,h2')?.innerText||document.querySelector('h1')?.innerText||document.title||location.pathname);
  return {title:pageTitle,url:location.href,capturedAt:new Date().toISOString(),markdown,text:options.selection?selection.toString():markdown.replace(/^#{1,6} /gm,'').replace(/!?(\[[^\]]*\])\(<[^>]*>\)/g,'$1').replace(/^`{3,}[^\n]*$/gm,'').replace(/\\([\\`*_[\]<>|])/g,'$1'),links:[...links.values()],images:[...images.values()],warnings:[...new Set(warnings)],next};
  } catch (error) {
    if (!options.returnErrors) throw error;
    return {readerError: String(error?.message || error), readerErrorName: String(error?.name || 'Error')};
  }
}

chrome.runtime.onMessage.addListener((msg,sender)=>{
 if(sender.id!==chrome.runtime.id||msg?.type!=='uar-frame-read'||typeof msg.requestId!=='string'||window===window.top)return;
 // Browser injects this script only on an explicitly granted host or related frame.
 const opts={...msg.options,expectedOrigin:'',returnErrors:true,frameRead:true};
 const probe=extractPage(opts,'probe');
 const page=extractPage(opts,'read');
 chrome.runtime.sendMessage({type:'uar-frame-report',requestId:msg.requestId,probe,page}).catch(()=>{});
});
})();
