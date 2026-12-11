"""DOM regression fixtures, including a SPA whose click handler is required for navigation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
func=(root/'extract.js').read_text().replace('export function extractPage','function extractPage',1)
base='https://content.netdevgroup.com/contents/linux-essentials/fixture/'
headings=['Linux is Everywhere','Linux is a Kernel','Linux is Open Source','Linux Has Distributions','Linux Embraces the CLI']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page()
    opts={'fullPage':True,'returnErrors':True,'expectedOrigin':'https://content.netdevgroup.com','navigateFrame':True,'skipFrames':True,'allowButtons':True}
    def call(url,action='read',expected=None,settings=None):
        return page.evaluate('([opts,action,expected,url])=>{const parsed=new URL(url);let assigned=null;const location={hostname:parsed.hostname,pathname:parsed.pathname,href:url,origin:parsed.origin,assign:x=>assigned=x};const setTimeout=f=>f();'+func+';return {result:extractPage(opts,action,expected),assigned,clicked:window.clicked||null}}',[settings or opts,action,expected,url])
    links=' '.join(f'<a href="{base}1.{n}">1.{n}</a>' for n in range(1,6))
    page.set_content(f'<header><a href="{base}">NDG Linux Essentials - Chapter 1 - Introduction to Linux</a><a href="#">Share</a><a href="#">Help</a>{links}</header><main></main><div><a href="https://content.netdevgroup.com/contents/linux-essentials/other/2.1">Next</a></div>')
    page.evaluate('''headings=>{window.clicked=null;window.renderSection=n=>document.querySelector('main').innerHTML=`<h5>1.${n} ${headings[n-1]}</h5><p>Unique full course material for section 1.${n} with explanation.</p><pre>echo section ${n}</pre>`;document.querySelectorAll('header a').forEach(a=>a.addEventListener('click',e=>{if(!/^1\\.\\d$/.test(a.innerText))return;e.preventDefault();window.clicked=a.href;window.renderSection(Number(a.innerText.split('.')[1]));}));window.renderSection(1);}''',headings)
    url=base
    for i in range(1,6):
        r=call(url)['result'];assert 'readerError' not in r,r;assert r['title']==f'1.{i} {headings[i-1]}',r
        assert len(r['chapter']['sections'])==5 and r['chapter']['current']==f'1.{i}',r
        assert 'Unique full course material' in r['markdown'] and 'echo section' in r['markdown'] and 'Share' not in r['markdown'] and 'Help' not in r['markdown'],r
        if i<5:
            dest=base+f'1.{i+1}';assert r['next']['href']==dest and r['next']['chapterClick'],r
            assert not call(url,'next',{**r['next'],'sourceUrl':base+'stale'})['result']['ok']
            moved=call(url,'next',{**r['next'],'sourceUrl':url});assert moved['result']['kind']=='chapter-click' and moved['clicked']==dest and moved['assigned'] is None,moved
            url=dest
        else: assert r['next']['blocked'],r
    err=call(base+'1.1')['result'];assert 'readerError' in err and '1.5 Linux Embraces the CLI' in err['readerError'],err
    # A fake/unrelated destination must not be clicked, and the user can disable click automation.
    page.evaluate('window.renderSection(1)');r=call(base)['result'];assert not call(base,'next',{**r['next'],'href':base+'1.4'})['result']['ok']
    assert call(base,settings={**opts,'allowButtons':False})['result']['next']['blocked']
    page.evaluate('''base=>{const a=document.querySelector('div a');a.href=base+'1.2';a.onclick=e=>{e.preventDefault();window.clicked='native-next';window.renderSection(2);}}''',base);r=call(base)['result'];assert r['next']['hasAlternate'],r;alternate=call(base,'next',{**r['next'],'chapterMethod':'native-next','sourceUrl':base});assert alternate['clicked']=='native-next' and alternate['result']['ok'],alternate
    page.evaluate("document.querySelector('main').innerHTML='<h2>1.1 Linux is Everywhere</h2>'");assert 'readerError' in call(base)['result']
    print('PASS: five NDG-style sections using the actual TOC click handler; direct navigation not used; invalid and stale headings rejected; boundary and consent guards.')
    b.close()
