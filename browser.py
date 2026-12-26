"""Chromium product checks. No personal files or third-party fixtures."""
from contextlib import contextmanager
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import shutil
import subprocess
from hashlib import sha256
import sys

from playwright.sync_api import sync_playwright, expect
from release import ROOT, WEB, stage

@contextmanager
def site(live):
    if live:
        yield 'https://loaff123.github.io/ratebands/'
        return
    with TemporaryDirectory() as temp:
        stage(Path(temp)/'ratebands')
        handler = partial(SimpleHTTPRequestHandler, directory=temp)
        with ThreadingHTTPServer(('127.0.0.1',0), handler) as server:
            thread=Thread(target=server.serve_forever,daemon=True)
            thread.start()
            try:
                yield f'http://127.0.0.1:{server.server_port}/ratebands/'
            finally:
                server.shutdown()
                thread.join()


def exercise(browser, url, dest, width, height):
    page = browser.new_page(viewport=dict(width=width,height=height))
    page.set_default_timeout(12000)
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('requestfailed', lambda r: errors.append(r.url))
    page.on('console',lambda x: errors.append(x.text) if x.type in ['warning','error'] else None)
    page.on('response',lambda r: errors.append(r.url) if r.status>=400 else None)
    page.context.on('request',lambda r: requests.append((r.method,r.url)))

    loc=page.locator
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
        assert page.evaluate("""()=>[...document.querySelectorAll('input:not([hidden]),button,select')]
            .every(e=>e.labels?.length||e.textContent.trim()||e.ariaLabel)""")
    def ready():
        expect(loc('#audit')).to_be_visible()
        expect(loc('#error')).to_be_hidden()
    page.goto(url)
    ready()
    page.reload()
    ready()
    expect(loc('#source option')).to_have_count(13)
    expect(loc('#roots details')).to_have_count(6)
    expect(loc('#bandRows tr.safe')).to_have_count(1)
    expect(loc('#values b')).to_have_text(['-0.031888','0.127551','0.366709'])
    expect(loc('#decision')).to_have_text('Sign depends on flows')
    assert page.evaluate("""()=>{
        const line=document.querySelector('.baseLine').points
        const [a,b]=document.querySelectorAll('.baseDot')
        const x=document.querySelector('.marker').x1.baseVal.value
        return line.length===161 && a.cx.baseVal.value<x && b.cx.baseVal.value>x &&
          line[80].y<a.cy.baseVal.value && line[0].y>a.cy.baseVal.value
    }""")
    fits()
    page.screenshot(path=dest/f'en-{width}.png',full_page=True)
    page.keyboard.press('Tab')
    expect(loc('#lang')).to_be_focused()
    page.keyboard.press('Enter')
    expect(loc('html')).to_have_attribute('lang','zh-CN')
    expect(loc('#decision')).to_have_text('正负取决于现金流')
    fits()
    page.screenshot(path=dest/f'zh-{width}.png',full_page=True)
    loc('#lang').click()
    for key,filename in [('flows','flows.csv'),('rootsFile','roots.csv'),('bandsFile','bands.csv'),('json','audit.json')]:
        with page.expect_download() as info:
            loc('#'+key).click()
        item=info.value
        assert filename==item.suggested_filename
        assert item.path().read_bytes()==(dest/'cli'/filename).read_bytes()
    loc('#slide').press('ArrowRight')
    assert float(loc('#rate').input_value())>12
    loc('#rate').fill('15')
    expect(loc('#decision')).to_have_text('Always positive')
    loc('#rate').fill('-100')
    expect(loc('#rateError')).to_be_visible()
    expect(loc('#audit')).to_be_hidden()
    loc('#rate').fill('10')
    expect(loc('#values b').nth(1)).to_have_text('0.000000')
    loc('#roots summary').nth(1).press('Enter')
    expect(loc('#roots details').nth(1).locator('p').first).to_be_visible()
    loc('#to').fill('11')
    expect(loc('#audit')).to_be_hidden()
    loc('#apply').press('Enter')
    ready()
    expect(loc('#plotNote')).to_contain_text('2 of 6')
    loc('#add').click()
    expect(loc('#v3_0')).to_be_focused()
    loc('#remove').click()
    loc('#v2_2').fill('-123456789012.1234567')
    loc('#apply').click()
    expect(loc('#error')).to_contain_text('decimal')
    loc('#v2_2').fill('-134')
    loc('#apply').click()
    expect(loc('#error')).to_contain_text('low')
    expect(loc('#results')).to_be_hidden()
    loc('#restore').click()
    ready()
    for case,fragment in [('touch','×2'),('cluster','10.0001%'),('decline','-20%'),('T10-20241105','2.17349998')]:
        loc('#source').select_option(case)
        ready()
        expect(loc('#roots')).to_contain_text(fragment)
        fits()
    expect(loc('#summary')).to_contain_text('4.34699998%')
    loc('#rate').fill('-99.999999')
    expect(loc('#decision')).to_have_text('Always positive')
    fits()
    count=len(requests)
    page.context.set_offline(True)
    loc('#upload').set_input_files(ROOT/'examples/broken.csv')
    expect(loc('#error')).to_contain_text('period')
    expect(loc('#audit')).to_be_hidden()
    loc('#upload').set_input_files(ROOT/'examples/closure.csv')
    ready()
    expect(loc('#source')).to_have_value('file')
    expect(loc('#roots details')).to_have_count(6)
    loc('#rate').fill('15')
    expect(loc('#decision')).to_have_text('Always positive')
    assert len(requests)==count
    page.context.set_offline(False)
    for name in WEB:
        if name=='.nojekyll':
            continue
        data=page.evaluate("""async name=>{
            const r=await fetch(name,{cache:'no-store'})
            if(!r.ok) throw Error(name)
            return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())))
        }""",name)
        assert bytes(data)==sha256((ROOT/name).read_bytes()).digest(),name
    assert not errors,errors
    assert all(m=='GET' and u.startswith(url) for m,u in requests),requests
    page.close()
    print('PASS',width,height,'assets, layout, keyboard, language, rate profile, file privacy, downloads')


if __name__=='__main__':
    output=Path(sys.argv[1]).resolve()
    output.mkdir(parents=True)
    subprocess.run(['node','cli.mjs','sample','closure',output/'cli'],cwd=ROOT,
                   check=True,stdout=subprocess.DEVNULL)
    with site('--live' in sys.argv) as base, sync_playwright() as p:
        with p.chromium.launch(executable_path=shutil.which('chromium')) as b:
            print(base,b.version)
            for view in [(1366,900),(390,844),(320,720),(768,1024)]:
                exercise(b,base,output,*view)
