"""Run on unpacked catalog extension using disposable browser profiles."""
import sys,os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright,expect
import browser as d

def import_file(a,f):
    a.click('#transfer')
    with a.expect_file_chooser() as dialog:
        a.get_by_text('导入文件',exact=False).first.click()
    dialog.value.set_files(f)
    a.click('#confirm')
    expect(a.locator('#modal')).not_to_be_visible()

def run(p,brand):
    b,s,url=d.launch(p,'catalog'+brand,brand)
    a=d.library(b,url)
    a.set_viewport_size(dict(width=1440,height=920))
    a.click('#demo')
    expect(a.locator('.entry')).to_have_count(15)
    a.click('.tile[title="三维设计"]')
    a.fill('#query','法线')
    expect(a.locator('.entry')).to_have_count(2)
    a.click('#demo')
    a.click('#new')
    a.fill('#url','https://example.org/my')
    a.fill('#title','Blender 资料')
    a.fill('#dirs','三维设计/Blender,灵感')
    a.fill('#note','private')
    a.click('#actions .primary')
    expect(a.locator('.entry')).to_have_count(1)
    a.click('.tile[title="三维设计"]')
    a.click('#share')
    with a.expect_download() as ev:a.click('#export')
    ev.value.save_as(d.root/'shared.shiyi')
    import gzip
    assert 'private' not in gzip.decompress((d.root/'shared.shiyi').read_bytes()).decode()
    a.click('.entry')
    a.click('.danger')
    a.click('#transfer')
    with a.expect_download() as ev:a.get_by_text('备份个人收藏库',exact=False).first.click()
    ev.value.save_as(d.root/'backup.shiyi')
    a.click('button[title="回收站"]')
    a.click('.entry')
    a.click('#actions .primary')
    expect(a.locator('#modal')).not_to_be_visible()
    a.fill('#query','private')
    expect(a.locator('.entry')).to_have_count(1)
    import_file(a,d.root/'backup.shiyi')
    expect(a.locator('.entry')).to_have_count(1)
    f=d.root/'browser.html'
    f.write_text('<DL><DT><H3>教程</H3><DL><DT><A HREF="https://example.org/b">Blender &amp; CSS</A></DL></DL>',encoding='utf8')
    import_file(a,f)
    import_file(a,f)
    expect(a.locator('.entry')).to_have_count(2)
    a.click('button[title="原始收藏夹"]')
    a.click('.tile[title="浏览器书签 / 教程"]')
    a.reload()
    expect(a.locator('.entry')).to_have_count(1)
    if brand=='msedge':
        # Edge 143 lacks CDP Extensions.triggerAction.
        assert not d.errors and not d.requests,(d.errors,d.requests)
        print('OK Edge library, popup not tested',flush=True)
        b.close()
        return
    page=b.pages[0]
    page.route('https://example.org/**',lambda route:route.fulfill(content_type='text/html;charset=utf-8',body='<title>Test</title><article>原文快照</article>'))
    page.goto('https://example.org/page')
    page.bring_to_front()
    popup=d.open_popup(s,page,url)
    popup.js('document.querySelector("#save").click()')
    page.wait_for_timeout(350)
    assert popup.js('document.querySelector("#tip").textContent')=='已收藏'
    popup.close()
    a.bring_to_front()
    a.fill('#query','原文快照')
    expect(a.locator('.entry')).to_have_count(1)
    page.route('https://space.bilibili.com/**',lambda route:route.fulfill(content_type='text/html;charset=utf-8',body='<title>收藏</title><a href="https://www.bilibili.com/video/BV1234567890/">测试视频收藏</a>'))
    page.goto('https://space.bilibili.com/123/favlist')
    page.bring_to_front()
    popup=d.open_popup(s,page,url)
    popup.js('document.querySelector("#batch").click()')
    page.wait_for_timeout(400)
    popup.js('document.querySelector("#preview input").click();document.querySelector("#preview button").click()')
    page.wait_for_timeout(400)
    assert '新增 1 条' in popup.js('document.querySelector("#tip").textContent')
    popup.close()
    a.bring_to_front()
    a.fill('#query','测试视频收藏')
    expect(a.locator('.entry')).to_have_count(1)
    assert not d.errors and not d.requests,(d.errors,d.requests)
    print('OK',brand,flush=True)
    b.close()

if __name__=='__main__':
    d.ext=Path(sys.argv[1]).resolve()
    d.errors,d.requests=[],[]
    with TemporaryDirectory(dir=os.getenv('SHIYI_RUN'),ignore_cleanup_errors=True) as tmp,sync_playwright() as p:
        d.root=Path(tmp)
        preview=Path(__file__).resolve().parents[1]/'dist'/'拾遗体验版.html'
        if preview.exists():
            b=p.chromium.launch()
            a=b.new_page(viewport=dict(width=1440,height=920))
            a.on('pageerror',lambda e:print(str(e)[:250]))
            a.goto(preview.as_uri())
            a.wait_for_selector('.entry',timeout=4000)
            if os.getenv('SHIYI_RUN'):a.screenshot(path=Path(os.environ['SHIYI_RUN'])/'screen.png')
            a.fill('#query','法线')
            expect(a.locator('.entry')).to_have_count(2)
            b.close()
        for brand in (['chromium','chrome','msedge'] if '--brands' in sys.argv else ['chromium']):run(p,brand)
