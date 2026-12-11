export function frameOrigin(url){try{const u=new URL(url);return /^https?:$/.test(u.protocol)?u.origin:null;}catch{return null;}}
export function framePattern(url){const o=frameOrigin(url);if(!o)return null;const u=new URL(o);return `${u.protocol}//${u.hostname}/*`;}
export function activeFrames(frames){return (frames||[]).filter(f=>f.frameId>0&&(!f.documentLifecycle||f.documentLifecycle==='active'));}
export async function inspectFrames(api,tabId){const frames=activeFrames(await api.webNavigation.getAllFrames({tabId}));return Promise.all(frames.map(async f=>{const pattern=framePattern(f.url);return {...f,pattern,granted:!!pattern&&await api.permissions.contains({origins:[pattern]})};}));}
export async function readFrames(api,tabId,frames,extract,opts){return Promise.all(frames.map(async f=>{const report={frameId:f.frameId,documentId:f.documentId,url:f.url,pattern:f.pattern,granted:f.granted};if(!f.granted)return {...report,error:f.pattern?'Требуется разрешение на источник':'Неподдерживаемый тип адреса'};try{const target=f.documentId?{tabId,documentIds:[f.documentId]}:{tabId,frameIds:[f.frameId]};const args={...opts,expectedOrigin:frameOrigin(f.url),returnErrors:true,skipFrames:true};const run=async action=>{const [r]=await api.scripting.executeScript({target,func:extract,args:[args,action,null]});if(!r?.result||r.error)throw new Error(r?.error?.message||'Нет результата');return r.result;};const probe=await run('probe');if(probe.readerError)throw new Error(probe.readerError);if(probe.url!==f.url)throw new Error('Источник фрейма изменился');const page=await run('read');if(!page.readerError&&page.url!==f.url)throw new Error('Источник фрейма изменился');return {...report,probe,page};}catch(e){return {...report,error:e.message||String(e)};}}));}

// Re-discover and verify the exact authorized frame/document before each transition.
export async function advanceFrame(api,tabId,next,extract,opts){
  const frames=await inspectFrames(api,tabId);
  const f=frames.find(f=>f.frameId===next.frameId&&(!next.documentId||f.documentId===next.documentId));
  if(!f||!f.granted||f.url!==next.sourceUrl||frameOrigin(f.url)!==next.origin) return {ok:false,reason:'Фрейм или разрешение изменились. Запустите сбор заново.'};
  if(next.kind==='link'&&frameOrigin(next.href)!==next.origin)return {ok:false,reason:'Переход на другой источник заблокирован.'};
  const target=f.documentId?{tabId,documentIds:[f.documentId]}:{tabId,frameIds:[f.frameId]};
  const [r]=await api.scripting.executeScript({target,func:extract,args:[{...opts,expectedOrigin:next.origin,returnErrors:true,skipFrames:true,navigateFrame:true},'next',next]});
  if(r?.result?.readerError)return {ok:false,reason:r.result.readerError};
  return r?.result||{ok:false,reason:'Фрейм не подтвердил переход.'};
}
