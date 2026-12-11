"""Optional development test. Requires Python Playwright and installed Chromium.
Temporary fixture-only host permission replaces interactive browser grant; distribution unchanged.
"""
import functools, http.server, json, os, shutil, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'fixtures')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
    ext=Path(temp)/'extension'; shutil.copytree(root,ext)
    manifest=json.loads((ext/'manifest.json').read_text());manifest['host_permissions']=['http://127.0.0.1/*'];(ext/'manifest.json').write_text(json.dumps(manifest))
    context=p.chromium.launch_persistent_context(str(Path(temp)/'profile'),executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=False,ignore_default_args=['--disable-extensions'],args=['--no-sandbox',f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
    try:
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker',timeout=8000)
        source=context.new_page();source.goto(origin+'/index.html');source.wait_for_load_state('load')
        tab=worker.evaluate('(url)=>chrome.tabs.query({}).then(ts=>ts.find(t=>t.url===url))',source.url)
        dashboard=context.new_page(); dashboard.on('dialog',lambda d:d.accept());dashboard.goto(worker.url.split('/background.js')[0]+'/reader.html?tab='+str(tab['id'])+'&session=test&origin='+origin)
        dashboard.locator('#source').wait_for(); dashboard.locator('#embed').check(); dashboard.locator('#capture').click();dashboard.wait_for_function("document.querySelector('#count').textContent==='1'")
        preview=dashboard.locator('#preview').inner_text();assert 'Chapter one' in preview and '```bash' in preview and '  echo World' in preview and '| ls | List files |' in preview and 'Unrelated menu' not in preview and 'Handout' in preview and 'Diagram' in preview, preview
        dashboard.locator('#capture').click();dashboard.wait_for_function("document.querySelector('#message').textContent.includes('уже сохранена')");assert dashboard.locator('#count').inner_text()=='1'
        dashboard.locator('#buttons').check();dashboard.locator('#delay').fill('1');dashboard.locator('#limit').fill('10');dashboard.locator('#start').click();dashboard.wait_for_function("document.querySelector('#message').textContent.includes('форма экзамена')",timeout=30000);assert dashboard.locator('#count').inner_text()=='4',dashboard.locator('#message').inner_text()
        dashboard.locator('#format').select_option('json');
        with dashboard.expect_download() as event: dashboard.locator('#download').click()
        data=json.loads(Path(event.value.path()).read_text());assert data['pageCount']==4 and data['pages'][0]['images'][0]['dataUrl'].startswith('data:image/');assert data['pages'][-1]['next']['blocked'];assert source.url.endswith('/quiz.html')
        dashboard.reload();dashboard.wait_for_function("document.querySelector('#count').textContent==='4'");assert dashboard.locator('#count').inner_text()=='4'
        print('PASS: real Chromium extension — capture, table/code/image/link, dedup, link navigation, SPA button, quiz stop, JSON export, restore.')
    finally: context.close();server.shutdown()
