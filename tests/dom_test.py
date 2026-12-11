"""Browser DOM extraction tests without external network or extension loading."""
import base64, os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
func=(root/'extract.js').read_text().replace('export function extractPage','function extractPage',1)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);page=b.new_page()
    def call(opts={},action='read',expected=None):
        return page.evaluate('([opts,action,expected])=>{'+func+';return extractPage(opts,action,expected)}',[opts,action,expected])
    def load(name):
        html=(root/'fixtures'/name).read_text().replace('src="picture.svg"','src="data:image/svg+xml;base64,'+base64.b64encode((root/'fixtures'/'picture.svg').read_bytes()).decode()+'"').replace('href="handout.pdf"','href="https://example.com/handout.pdf"')
        page.set_content(html,wait_until='load')
    load('index.html');r=call({'embedImages':True});m=r['markdown'];print(m)
    assert 'Chapter one' in m and '```bash' in m and '  echo World' in m and '| ls | List files |' in m and 'Unrelated menu' not in m and 'Handout' in m and 'Diagram' in m,m
    assert r['images'][0]['dataUrl'].startswith('data:image/')
    page.evaluate("()=>{const r=document.createRange();r.selectNodeContents(document.querySelector('p'));getSelection().removeAllRanges();getSelection().addRange(r)}");assert 'Linux command line basics' in call({'selection':True})['markdown'];assert 'Linux command line basics' in call({'selector':'p'})['markdown']
    load('two.html');assert call()['next']['blocked'];r=call({'allowButtons':True});assert r['next']['kind']=='button';assert call({'allowButtons':True},'next',r['next'])['ok'];assert 'Chapter three' in call()['markdown'];load('quiz.html');assert call({'allowButtons':True})['next']['blocked'];assert not call({'allowButtons':True},'next',r['next'])['ok']
    page.set_content('<main><h1>Read only</h1><p>Text</p><a rel="next" href="https://example.com">Next</a></main>');assert call()['next']['blocked'];
    page.set_content('<main><h1>Chapter 01</h1></main><section><h2>1.1 Linux is Everywhere</h2><p>Linux is everywhere; Linux jobs are everywhere.</p></section><aside><h2>1.2 Linux is a Kernel</h2><p>The kernel is the central controller.</p></aside><div id=shadow></div><iframe srcdoc="<h2>1.4 Linux Has Distributions</h2><p>Distribution text</p>"></iframe>');page.evaluate("document.querySelector('#shadow').attachShadow({mode:'open'}).innerHTML='<h2>1.3 Linux is Open Source</h2><p>Source text</p>'");r=call({'fullPage':True});assert all(x in r['markdown'] for x in ['1.1 Linux is Everywhere','1.2 Linux is a Kernel','1.3 Linux is Open Source','1.4 Linux Has Distributions','Distribution text']),r['markdown']
    page.set_content('<main><h1>Chapter 01</h1></main>');
    try:call({'fullPage':True});raise AssertionError('Heading-only capture accepted')
    except Exception as e:assert 'Получены только заголовки' in str(e),str(e)
    err=call({'fullPage':True,'returnErrors':True});assert 'Получены только заголовки' in err['readerError'],err
    probe=call({'returnErrors':True},'probe');assert probe['ok'] and probe['bodyChars']==10,probe
    print('PASS: structured error and permission-independent probe.')
    print('PASS: full-page sibling content, aside, open shadow DOM, srcdoc iframe, heading-only rejection.')
    print('PASS: DOM extraction, code, table, image embedding, selection, CSS selector, SPA click, quiz guard, cross-origin guard.');b.close()
