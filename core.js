export async function fingerprint(page){const data=new TextEncoder().encode(page.title+'\n'+page.markdown);const hash=await crypto.subtle.digest('SHA-256',data);return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');}
export const sameOrigin=(url,origin)=>{try{return /^https?:$/.test(new URL(url).protocol)&&new URL(url).origin===origin;}catch{return false;}};
export function formatExport(pages,format,chunkSize=1600){
  if(format==='json')return JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),pageCount:pages.length,pages},null,2);
  if(format==='txt')return pages.map((p,i)=>`${i+1}. ${p.title}\nSource: ${p.contentUrl||p.url}\n\n${p.text||p.markdown}`).join('\n\n==========\n\n');
  if(format==='jsonl')return pages.flatMap((p,i)=>chunkMarkdown(p.markdown,chunkSize).map((text,j)=>JSON.stringify({id:`${p.fingerprint||i+1}-${j+1}`,text,metadata:{title:p.title,url:p.contentUrl||p.url,page:i+1,chunk:j+1,captured_at:p.capturedAt}}))).join('\n')+'\n';
  return '# Universal AI Reader — export\n\n'+`Pages: ${pages.length}\n\n`+pages.map((p,i)=>`## ${i+1}. ${p.title.replace(/[\r\n]+/g,' ')}\n\nSource: <${(p.contentUrl||p.url).replace(/>/g,'%3E')}>\n\n${p.markdown}`).join('\n\n---\n\n')+'\n';
}
export function chunkMarkdown(markdown,max=1600){
  max=Math.max(400,Number(max)||1600);
  // Treat each fenced code block as an atomic unit; oversized code is intentionally preserved whole.
  const blocks=[];let buf=[],fence=0;
  const push=()=>{const s=buf.join('\n').trim();if(s)blocks.push(s);buf=[];};
  for(const line of markdown.split('\n')){const m=line.match(/^\s*(`{3,})(.*)$/);if(m&&!fence){push();fence=m[1].length;buf.push(line);continue;}if(fence){buf.push(line);if(m&&m[1].length>=fence&&!m[2].trim()){fence=0;push();}continue;}if(!line.trim()){push();}else buf.push(line);}push();
  const chunks=[];let current='';
  const flush=()=>{if(current)chunks.push(current);current='';};
  for(const block of blocks){if(block.length>max&&!/^\s*`{3,}/.test(block)){flush();let pos=0;while(pos<block.length){let end=Math.min(pos+max,block.length);if(end<block.length){const nl=block.lastIndexOf('\n',end),sp=block.lastIndexOf(' ',end);const b=Math.max(nl,sp);if(b>pos+max/2)end=b; if(/[\uD800-\uDBFF]/.test(block[end-1]))end--;}chunks.push(block.slice(pos,end).trim());pos=end;}}else if(current.length+block.length+2>max){flush();current=block;}else current+=(current?'\n\n':'')+block;}flush();return chunks.filter(Boolean);
}

// Frame reports are obtained only from the selected source tab. Preserve the parent URL.
export function mergeFramePages(top,reports,probe,url){
  const useful=reports.filter(r=>r.page&&!r.page.readerError&&r.page.markdown?.trim());
  if(!useful.length)return top;
  const successful=top&&!top.readerError;
  const base=successful?{...top}:{title:probe?.title||useful[0].page.title,url,capturedAt:new Date().toISOString(),markdown:'',text:'',links:[],images:[],warnings:[],next:{blocked:'Next внутри iframe: переходите вручную.'}};
  const accepted=[];let markdown=base.markdown||'',text=base.text||'';
  // The same-origin frame may already be rendered by its parent. Prefer complete copies.
  for(const r of [...useful].sort((a,b)=>b.page.markdown.length-a.page.markdown.length)){
    const p=r.page;if(markdown.includes(p.markdown))continue;
    accepted.push({...p,frame:r});markdown+=(markdown?'\n\n---\n\n':'')+p.markdown;text+=(text?'\n\n':'')+(p.text||p.markdown);
  }
  if(!accepted.length)return top;
  const uniq=(arr,key)=>[...new Map(arr.map(x=>[key(x),x])).values()];
  const primary=accepted.length===1?accepted[0]:null;
  const n=primary?.next;
  const next=primary&&n&&!n.blocked?{...n,frameId:primary.frame.frameId,documentId:primary.frame.documentId,sourceUrl:primary.url,origin:new URL(primary.url).origin}: {blocked:n?.blocked||'Нет однозначного Next внутри iframe.'};
  return {...base,title:primary?.chapter?primary.title:base.title,url,contentUrl:primary?.url,chapter:primary?.chapter||null,markdown,text,links:uniq([...base.links,...accepted.flatMap(p=>p.links||[])],x=>x.url),images:uniq([...base.images,...accepted.flatMap(p=>p.images||[])],x=>x.url||x.alt),warnings:[...new Set([...base.warnings,...accepted.flatMap(p=>p.warnings||[]),'Содержимое iframe добавлено отдельно. Порядок и полнота требуют проверки.'])],next};
}

// Numbered NDG table of contents: only follow the next known section, never another chapter.
export function chapterTransition(chapter,current,next){
  if(!chapter)return null;
  if(!chapter.sections.length)return 'Оглавление главы не обнаружено: автоматический переход не подтверждён.';
  const at=chapter.sections.findIndex(s=>s.label===current);
  if(at<0)return 'Текущий подраздел не найден в исходном оглавлении.';
  const target=chapter.sections[at+1];
  if(!target)return 'Достигнут последний известный подраздел главы.';
  if(next?.blocked||next?.kind!=='link'||next.href!==target.url)return `Ожидался подраздел ${target.label}, но Next не подтверждён. Сбор остановлен.`;
  return null;
}
export function chapterCoverage(chapter,pages){
  if(!chapter)return '';
  const seen=new Set(pages.filter(p=>p.chapter?.base===chapter.base).map(p=>p.chapter.current));
  const missing=chapter.sections.filter(s=>!seen.has(s.label)).map(s=>s.label);
  return `Подразделов по оглавлению: ${chapter.sections.length-missing.length}/${chapter.sections.length}.`+(missing.length?' Не получены: '+missing.join(', '):chapter.sections.length?' Все известные подразделы собраны.':' Оглавление не обнаружено.');
}
