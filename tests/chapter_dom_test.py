"""Synthetic five-page NDG-style course in a cross-origin iframe. All requests intercepted locally."""
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
func=(root/'extract.js').read_text().replace('export function extractPage','function extractPage',1).replace("location.hostname==='content.netdevgroup.com'","location.hostname==='127.0.0.1'")
base='http://127.0.0.1:8766/contents/linux-essentials/fixture/'
portal='http://127.0.0.1:8765/course'
headings=['Linux is Everywhere','Linux is a Kernel','Linux is Open Source','Linux Has Distributions','Linux Embraces the CLI']
def route(r):
    url=r.request.url
    if url==portal:
        return r.fulfill(content_type='text/html',body=f'<h1>Chapter 01</h1><iframe src="{base}1.1" width="800" height="500"></iframe>')
    if url.startswith(base):
        i=int(url[-1]);links=' '.join(f'<a href="{base}1.{n}">1.{n}</a>' for n in range(1,6))
        dest=base+f'1.{i+1}' if i<5 else 'http://127.0.0.1:8766/contents/linux-essentials/other/2.1'
        body=f'<header><a href="{base}">NDG Linux Essentials - Chapter 1 - Introduction to Linux</a><a href="#">Share</a><a href="#">Help</a>{links}</header><main><h2>1.{i} {headings[i-1]}</h2><p>Unique full course material for section 1.{i} with explanation.</p><pre>echo section {i}</pre></main><div><a href="{dest}">Next</a></div>'
        return r.fulfill(content_type='text/html',body=body)
    return r.abort()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page();page.route('**/*',route);page.goto(portal)
    opts={'fullPage':True,'returnErrors':True,'expectedOrigin':'http://127.0.0.1:8766','navigateFrame':True,'skipFrames':True,'allowButtons':True}
    def call(frame,action='read',expected=None):
        return frame.evaluate('([opts,action,expected])=>{'+func+';return extractPage(opts,action,expected)}',[opts,action,expected])
    frame=page.frames[1];assert page.evaluate("document.querySelector('iframe').contentDocument===null")
    for i in range(1,6):
        frame.wait_for_url(base+f'1.{i}');frame.wait_for_load_state('load');r=call(frame);assert 'readerError' not in r,r;assert r['title']==f'1.{i} {headings[i-1]}',r
        assert len(r['chapter']['sections'])==5 and r['chapter']['current']==f'1.{i}',r
        assert 'Unique full course material' in r['markdown'] and 'echo section' in r['markdown'] and 'Share' not in r['markdown'] and 'Help' not in r['markdown'],r
        if i<5:
            assert r['next']['href']==base+f'1.{i+1}',r
            assert call(frame,'next',{**r['next'],'sourceUrl':frame.url})['kind']=='chapter-click'
            assert page.url==portal
    # Last section links to a different chapter; chapterTransition (unit tested) blocks it.
    assert r['next']['blocked']
    assert not call(frame,'next',{**r['next'],'sourceUrl':base+'1.1'})['ok']
    print('PASS: five consecutive synthetic course sections; same parent URL, cleaned text, numbered TOC and stale-document guard.')
    b.close()
