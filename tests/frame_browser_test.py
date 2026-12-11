"""Local integration test with a sandboxed iframe; no external network."""
import functools,http.server,json,os,shutil,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root/'fixtures')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with tempfile.TemporaryDirectory() as temp, sync_playwright() as p:
    ext=Path(temp)/'extension';shutil.copytree(root,ext)
    manifest=json.loads((ext/'manifest.json').read_text());manifest['host_permissions']=['http://127.0.0.1/*'];(ext/'manifest.json').write_text(json.dumps(manifest))
    context=p.chromium.launch_persistent_context(str(Path(temp)/'profile'),executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,ignore_default_args=['--disable-extensions'],args=['--no-sandbox',f'--disable-extensions-except={ext}',f'--load-extension={ext}'])
    try:
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker',timeout=8000)
        worker.evaluate("chrome.scripting.registerContentScripts([{id:'fixture',matches:['http://127.0.0.1/*'],js:['frame-reader.js'],allFrames:true,matchOriginAsFallback:true,runAt:'document_idle'}])")
        source=context.new_page();source.goto(origin+'/frame.html');source.wait_for_load_state('load')
        assert source.evaluate("document.querySelector('iframe').contentDocument===null")
        tab=worker.evaluate('(url)=>chrome.tabs.query({}).then(ts=>ts.find(t=>t.url===url))',source.url)
        dashboard=context.new_page();dashboard.goto(worker.url.split('/background.js')[0]+'/reader.html?tab='+str(tab['id'])+'&session=testframe&origin='+origin,timeout=8000)
        dashboard.locator('#capture').click(timeout=5000);dashboard.wait_for_function("document.querySelector('#count').textContent==='1'",timeout=17000)
        preview=dashboard.locator('#preview').inner_text();assert 'Linux is everywhere; Linux jobs are everywhere.' in preview and 'The kernel is the central controller.' in preview,preview
        print('PASS: real extension recovered sandboxed iframe.')
    finally:context.close();server.shutdown()
