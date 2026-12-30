"""Run with the unpacked extension. Uses only an isolated offline profile."""
import sys, os, json
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright,expect
import browser as d
from upgrade import export,restore

link='https://www.bilibili.com/video/BV1234567890/'
def open_guide(a):
    a.fill('#guideUrl','分享视频 '+link+'?spm_id_from=share')
    a.press('#guideUrl','Enter')
    try:a.wait_for_selector('#guideBody')
    except Exception:
        print(a.inner_text('body')[:800],d.errors)
        raise

def test(p):
    b,s,url=d.launch(p,'guide')
    a=d.library(b,url)
    b.set_offline(True)
    a.click('#video')
    a.fill('#film','课程')
    a.fill('#address',link)
    vtt='WEBVTT\n\n00:01.000 --> 00:03.000\n第一步，打开文档。\n\n00:04.000 --> 00:06.000\n然后导出 300 dpi 图片。'
    a.set_input_files('#subtitles',dict(name='test.vtt',mimeType='text/vtt',buffer=vtt.encode()))
    a.click('#saveScript')
    expect(a.locator('dialog')).not_to_be_visible()
    open_guide(a)
    expect(a.locator('.guideSection')).to_have_count(2)
    with a.expect_download() as md:a.click('#md')
    assert 't=4' in md.value.path().read_text(encoding='utf8')
    a.select_option('#guideMode','chapters')
    assert '章节要点' in a.inner_text('#guideBody')
    a.click('#showText')
    expect(a.locator('#lines')).to_be_visible()
    a.click('#close')
    data=export(a,2)
    data['version']=3
    tr=data['clips'][0]['transcript']
    tr['method']='screen'
    for cue,model,price in zip(tr['cues'],['Pad A','Pad B'],[2400,1200]):
        cue['text']=f'型号：{model}\n到手价：{price}'
    (d.root/'v3.json').write_text(json.dumps(data),encoding='utf8')
    b.close()
    b,s,url=d.launch(p,'table')
    a=d.library(b,url)
    b.set_offline(True)
    restore(a,3)
    open_guide(a)
    a.select_option('.compareTools select','low')
    assert 'Pad B' in a.locator('tbody tr').first.inner_text()
    a.fill('.compareTools input','Pad A')
    expect(a.locator('tbody tr')).to_have_count(1)
    a.click('tbody td:nth-child(3)')
    a.fill('tbody input','2399')
    a.press('tbody input','Enter')
    with a.expect_download() as ev:a.click('#csv')
    out=ev.value.path().read_text(encoding='utf-8-sig')
    assert '2399' in out and 'Pad B' in out and 't=1' in out
    a.click('#saveScript')
    assert '2399' in export(a,3,'edited')['clips'][0]['transcript']['cues'][0]['text']
    a.fill('#query','2399')
    expect(a.locator('article')).to_have_count(1)
    assert not d.errors and not d.requests,(d.errors,d.requests)
    b.close()
    print('Offline steps, chapters, Markdown, restore, sort, filter, edit, CSV, save and search passed')

if __name__=='__main__':
    d.ext=Path(sys.argv[1]).resolve()
    d.errors,d.requests=[],[]
    with TemporaryDirectory(dir=os.getenv('SHIYI_RUN'),ignore_cleanup_errors=True) as tmp,sync_playwright() as p:
        d.root=Path(tmp)
        test(p)
