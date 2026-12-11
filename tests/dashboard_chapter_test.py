"""Run the actual dashboard orchestration in Chromium with mocked Chrome extension APIs.
No real extension or NDG connection is used; the mock simulates stale loading and then success.
"""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=re.sub(r'<script[^>]*>.*?</script>', '', (root/'reader.html').read_text(), flags=re.S)
html=re.sub(r'<link[^>]*>', '', html)
sources='\n'.join(re.sub(r'^import .*?;\s*','', (root/name).read_text(), flags=re.M).replace('export ', '') for name in ['core.js','frames.js','extract.js','reader.js'])
# Only shorten the wait interval; the production control flow is otherwise unchanged.
sources=sources.replace('setTimeout(r,ms)', 'setTimeout(r,Math.min(ms,10))')
mock=r'''
const location={search:'?tab=5&session=fixture&origin=https%3A%2F%2Fportal.netdevgroup.com'};
const crypto={subtle:{digest:async(_alg,data)=>{const result=new Uint8Array(32);for(let i=0;i<data.length;i++)result[i%32]=(result[i%32]+data[i])%256;return result.buffer;}}};
const base='https://content.netdevgroup.com/contents/linux-essentials/fixture/';
const parent='https://portal.netdevgroup.com/course';
const sections=Array.from({length:5},(_,i)=>({label:`1.${i+1}`,url:base+`1.${i+1}`}));
let index=0,pending=0,clicks=[];const storage={};
window.confirm=()=>true;
const chrome={tabs:{get:async()=>({url:parent,status:'complete'})},storage:{local:{get:async()=>storage,set:async(o)=>Object.assign(storage,o)}},permissions:{contains:async()=>true},webNavigation:{getAllFrames:async()=>[{frameId:0,url:parent},{frameId:4,documentId:'doc',url:sections[index].url}]},scripting:{executeScript:async({target,args})=>{
const action=args[1];if(!target.documentIds&&!target.frameIds)return [{result:action==='probe'?{url:parent,title:'Chapter 01',frames:[{}]}:{readerError:'heading only'}}];
const s=sections[index];if(action==='probe')return [{result:{url:s.url,bodyChars:2000}}];
if(action==='next'){const next=args[2];if(!next.chapterClick||next.href!==sections[index+1]?.url)throw Error('invalid transition');clicks.push(next.href);pending=2;setTimeout(()=>{index++;},30);return [{result:{ok:true,kind:'chapter-click',href:next.href}}];}
if(pending>0){pending--;return [{result:{readerError:'stale heading'}}];}
const next=sections[index+1];return [{result:{url:s.url,title:s.label+' Lesson',markdown:'# '+s.label+' Lesson\n\nActual fixture content for '+s.label,text:'Actual fixture content for '+s.label,links:[],images:[],warnings:[],chapter:{base,sections,current:s.label},next:next?{kind:'link',label:next.label,href:next.url,chapterClick:true,chapterMethod:'toc'}:{blocked:'Last'}}}];
}}};
window.testResult=()=>({clicks,stored:Object.values(storage)[0]?.pages||[]});
'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page();page.set_content(html)
    page.evaluate('()=>{'+mock+sources+'}')
    page.locator('#buttons').check();page.locator('#start').click()
    page.wait_for_function("document.querySelector('#message').textContent.includes('5/5')",timeout=3000)
    data=page.evaluate('window.testResult()');assert len(data['clicks'])==4 and len(data['stored'])==5,data
    assert [x['chapter']['current'] for x in data['stored']]==[f'1.{i}' for i in range(1,6)]
    print('PASS: actual dashboard collection loop with mocked Chrome APIs: 5/5 saved, four transitions, transient stale reads rejected.')
    b.close()
