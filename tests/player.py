"""Exercise the actual activeTab and MediaRecorder path with a local fixture.
The player and loopback response are intercepted. No external media or model needed.
"""
import io
import math
import os
import struct
import sys
import wave
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import browser as driver

URL='https://www.bilibili.com/video/BV1xx411c7mD/'
def test(p):
    b,s,url=driver.launch(p,'player')
    page=b.pages[0]
    data=io.BytesIO()
    with wave.open(data,'wb') as w:
        w.setparams((1,2,16000,0,'NONE',''))
        w.writeframes(b''.join(struct.pack('<h',int(5000*math.sin(i*.18))) for i in range(16000*6)))
    def fixture(route):
        if route.request.url.endswith('.wav'):
            wav=data.getvalue()
            start=int(route.request.headers.get('range','bytes=0-').split('=')[1].split('-')[0])
            route.fulfill(status=206,headers={'accept-ranges':'bytes','content-range':f'bytes {start}-{len(wav)-1}/{len(wav)}'},
                          content_type='audio/wav',body=wav[start:])
        else:
            route.fulfill(content_type='text/html;charset=utf-8',body='<title>播放测试</title><video controls preload="auto" src="/tone.wav"></video>')
    page.route('**/*',fixture)
    page.goto(URL+'?vd_source=discard')
    page.wait_for_function('document.querySelector("video").readyState>1')
    pop=driver.open_popup(s,page,url)
    with b.expect_page() as new:
        try:pop.js('document.querySelector("#video").click()')
        except Exception:pass
    a=new.value
    expect(a.locator('#fromBili')).to_be_visible()
    assert a.input_value('#address')==URL
    sizes=[]
    def reply(route):
        if route.request.url.endswith('/pair'):
            route.fulfill(json={'ready':True})
        else:
            pcm=route.request.post_data_buffer
            assert pcm and any(pcm)
            sizes.append(len(pcm))
            route.fulfill(json={'srt':'1\n00:00:00,100 --> 00:00:00,700\n合成测试'})
    a.route('http://127.0.0.1:17643/**',reply)
    a.fill('#code','123456789abc')
    for action in ('interrupt','partial','full'):
        a.click('#fromBili')
        a.wait_for_timeout(350)
        if page.evaluate('document.querySelector("video").paused'):
            page.evaluate('document.querySelector("video").play()')
        a.wait_for_selector('#partial:visible,#progress.error',timeout=7000)
        assert a.is_visible('#partial'),a.inner_text('#progress')
        if action=='interrupt':
            a.click('#interrupt')
            expect(a.locator('#progress')).to_contain_text('取消')
            page.wait_for_function('document.querySelector("video").paused')
            assert not sizes
        else:
            if action=='partial':a.click('#partial')
            a.wait_for_selector('#timeline:visible,#progress.error',timeout=10000)
            assert a.is_visible('#timeline'),a.inner_text('#progress')
            expect(a.locator('.speech')).to_have_text('合成测试')
            if action=='partial':
                expect(a.locator('#progress')).to_contain_text('已播放部分')
                a.once('dialog',lambda dialog:dialog.accept())
                a.click('#close')
                a.reload()
                a.wait_for_selector('body[data-ready]')
                # Re-open through the toolbar so the page gets a fresh activeTab grant.
                page.bring_to_front()
                pop=driver.open_popup(s,page,url)
                with b.expect_page() as new:
                    try:pop.js('document.querySelector("#video").click()')
                    except Exception:pass
                a=new.value
                a.route('http://127.0.0.1:17643/**',reply)
                a.fill('#code','123456789abc')
    assert 16000<=sizes[0]<sizes[1] and abs(sizes[1]/32000-6)<.8,sizes
    assert not driver.errors,driver.errors
    print('cancel, partial and full capture passed, PCM bytes',sizes)
    b.close()

if __name__=='__main__':
    driver.ext=Path(sys.argv[1]).resolve()
    driver.errors,driver.requests=[],[]
    with TemporaryDirectory(dir=os.getenv('SHIYI_RUN'),ignore_cleanup_errors=True) as folder,sync_playwright() as p:
        driver.root=Path(folder)
        test(p)
