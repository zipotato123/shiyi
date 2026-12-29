"""python tests/video.py extension [assistant-folder speech.webm]"""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import os,sys,subprocess,time
import browser as driver

VTT="""WEBVTT

00:00:00.000 --> 00:00:02.000
开场与工具介绍

00:00:03.100 --> 00:00:06.000
先关闭背景图层，导出透明图片。

00:00:07.100 --> 00:00:10.000
检查印刷出血设置。
"""

def snapshot(a,name):
    if os.getenv('SHIYI_RUN'):
        a.screenshot(path=Path(os.environ['SHIYI_RUN'])/(name+'.png'))

def captions(p,channel='chromium'):
    import wave,io
    audio=io.BytesIO()
    with wave.open(audio,'wb') as w:
        w.setparams((1,2,16000,0,'NONE',''))
        w.writeframes(b'\0'*16*32000)
    b,s,url=driver.launch(p,'tracks-'+channel,channel)
    page=b.pages[0]
    def serve(route):
        if route.request.url.endswith('.vtt'):
            route.fulfill(content_type='text/vtt',body=VTT)
        elif route.request.url.endswith('.wav'):
            data=audio.getvalue()
            start=int(route.request.headers.get('range','bytes=0-').split('=')[1].split('-')[0])
            route.fulfill(status=206,headers={'accept-ranges':'bytes','content-range':f'bytes {start}-{len(data)-1}/{len(data)}'},content_type='audio/wav',body=data[start:])
        else:
            route.fulfill(content_type='text/html;charset=utf-8',body='<title>设计课堂 · 透明导出</title><video controls preload="auto" src="/speech.wav"><track kind="subtitles" srclang="en" src="/en.vtt"><track kind="captions" srclang="zh" label="简体中文" src="/zh.vtt"></video>')
    page.route('https://example.org/**',serve)
    page.goto('https://example.org/course')
    page.wait_for_function('document.querySelector("video").readyState>0')
    assert page.evaluate('document.querySelector("video").textTracks[1].mode')=='disabled'
    pop=driver.open_popup(s,page,url)
    with b.expect_page() as new:
        try: pop.js('document.querySelector("#video").click()')
        except Exception: pass
    a=new.value
    a.on('console',lambda m: print(m.text) if m.type=='error' else None)
    a.wait_for_selector('#trackInfo')
    print(a.inner_text('#trackInfo'))
    expect(a.locator('select.track')).to_have_value('1')
    snapshot(a,'tracks')
    a.click('button.track')
    expect(a.locator('.cue')).to_have_count(3)
    assert page.evaluate('document.querySelector("video").textTracks[1].mode')=='disabled'
    a.once('dialog',lambda dialog:dialog.accept('00:00:07,200 00:00:10,500'))
    a.locator('.cue').last.get_by_text('调时').click()
    assert a.locator('.cue').last.get_attribute('data-ms')=='7200'
    a.fill('#group','期末海报')
    a.click('#saveScript')
    expect(a.locator('dialog')).not_to_be_visible()
    a.fill('#query','期末 出血')
    expect(a.locator('.previewLine')).to_have_count(1)
    expect(a.locator('.previewLine mark')).to_have_text('出血')
    snapshot(a,'found')
    a.click('.previewLine .stamp')
    a.wait_for_timeout(300)
    print('seek response',a.inner_text('#progress'),page.evaluate("()=>{const v=document.querySelector('video');return [v.currentTime,v.duration,v.seekable.length,v.seekable.length && v.seekable.end(0)]}"))
    page.wait_for_function('document.querySelector("video").currentTime>=7.09')
    print('native seek:', page.evaluate('document.querySelector("video").currentTime'))
    a.bring_to_front()
    a.fill('#within','')
    expect(a.locator('.cue')).to_have_count(3)
    a.locator('.cue').nth(1).get_by_text('校对').click()
    a.locator('.cue textarea').fill('校对后保留透明度')
    a.press('.cue textarea','Enter')
    a.locator('.cue').nth(1).get_by_text('摘录',exact=True).click()
    expect(a.locator('#progress')).to_contain_text('已单独收藏')
    for fmt in ['txt','srt']:
        with a.expect_download() as down:a.click('#'+fmt)
        content=Path(down.value.path()).read_text(encoding='utf8')
        assert '校对后保留透明度' in content
        assert ('00:00:03,100' if fmt=='srt' else '00:03') in content
    a.click('#saveScript')
    expect(a.locator('article')).to_have_count(2)
    a.select_option('#type','视频文字稿')
    expect(a.locator('article')).to_have_count(1)
    a.click('#video')
    a.set_input_files('#subtitles',dict(name='broken.srt',mimeType='text/plain',buffer=b'bad'))
    expect(a.locator('#progress')).to_contain_text('格式')
    a.set_input_files('#subtitles',dict(name='extra.vtt',mimeType='text/vtt',buffer=VTT.encode()))
    expect(a.locator('.cue')).to_have_count(3)
    a.click('#saveScript')
    expect(a.locator('article')).to_have_count(3)
    b.set_offline(True)
    a.reload()
    a.fill('#query','校对后')
    expect(a.locator('article')).to_have_count(2)
    a.click('.openScript')
    expect(a.locator('.cue')).to_have_count(1)
    a.set_viewport_size(dict(width=640,height=460))
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth')
    assert not driver.requests,driver.requests
    b.close()
    print('read captions, restore mode, jump, correction, excerpt, files, offline OK')

def ai(p,folder,file,channel='chromium'):
    proc=subprocess.Popen([str(folder/'runtime/python.exe'),'-I','-X','utf8',str(folder/'bridge.py')],
        cwd=folder,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf8')
    try:
        assert 'Shiyi' in proc.stdout.readline()
        code=proc.stdout.readline().strip().split()[-1]
        b,s,url=driver.launch(p,'ai-'+channel,channel)
        a=driver.library(b,url)
        a.on('console',lambda m: print(m.text) if m.type=='error' else None)
        a.click('#video')
        a.click('#useAI')
        a.set_input_files('#media',file)
        large=file.stat().st_size>512*1024*1024
        if large:
            a.locator('#media').evaluate("""el=>{
              el.files[0].arrayBuffer=()=>{throw Error('Unexpected whole-file read')}
            }""")
        a.fill('#code','000000000000')
        a.click('#run')
        print('connection check:')
        expect(a.locator('#progress')).to_contain_text('核对',timeout=6500)
        a.fill('#code',code)
        start=time.monotonic()
        a.click('#run')
        a.wait_for_selector('#timeline:visible,#progress.error',timeout=90000)
        print(a.inner_text('#progress'),round(time.monotonic()-start,2),'seconds')
        a.set_viewport_size(dict(width=1180,height=1060))
        a.locator('#modal').evaluate('m=>m.scrollTop=0')
        snapshot(a,'ai')
        assert a.locator('.cue').count()>1
        print(a.locator('.speech').all_inner_texts())
        expect(a.locator('#lines')).to_contain_text('视频')
        a.click('#saveScript')
        expect(a.locator('article')).to_have_count(1)
        a.fill('#query','视频')
        a.click('.openScript')
        a.fill('#within','')
        start=int(a.locator('.cue').last.get_attribute('data-ms'))/1000
        a.locator('.cue .stamp').last.click()
        a.wait_for_timeout(350)
        t=a.evaluate('document.querySelector("#player").currentTime')
        print('player seek',start,t)
        assert start>0 and abs(t-start)<1.2
        if large and '--two-parts' in sys.argv:
            assert start>=120
            assert int(a.locator('.cue').first.get_attribute('data-ms'))<120000
        a.click('#close')
        b.set_offline(True)
        a.reload()
        a.fill('#query','视频')
        expect(a.locator('article')).to_have_count(1)
        assert all(x.startswith('http://127.0.0.1:17643/') for x in driver.requests)
        b.close()
    finally:
        proc.terminate()
        proc.wait(timeout=8)

if __name__=='__main__':
    driver.ext=Path(sys.argv[1]).resolve()
    driver.errors,driver.requests=[],[]
    with TemporaryDirectory(dir=os.getenv('SHIYI_RUN'),ignore_cleanup_errors=True) as folder, sync_playwright() as p:
        driver.root=Path(folder)
        if '--ai-only' not in sys.argv:captions(p)
        if len(sys.argv)>=4:
            for ch in (['chromium','chrome','msedge'] if '--brands' in sys.argv else ['chromium']):
                ai(p,Path(sys.argv[2]).resolve(),Path(sys.argv[3]).resolve(),ch)
        assert not driver.errors,driver.errors
        print('OK')
