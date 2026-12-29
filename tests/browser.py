"""Run only with a disposable profile. Usage: python tests/browser.py extension --live --bench --brands"""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import os,sys
import json
class Popup:
 def __init__(self,s,page):
  self.s=s
  self.page=page
  self.events={}
  self.n=0
  self.id=next(t['targetId'] for t in s.send('Target.getTargets')['targetInfos'] if t['url'].endswith('/popup.html'))
  self.sid=s.send('Target.attachToTarget',dict(targetId=self.id,flatten=False))['sessionId']
  s.on('Target.receivedMessageFromTarget',self.receive)
 def receive(self,e):
  if e['sessionId']==self.sid:
   m=json.loads(e['message'])
   if 'id' in m:self.events[m['id']]=m
 def call(self,method,**params):
  self.n+=1
  self.s.send('Target.sendMessageToTarget',dict(sessionId=self.sid,message=json.dumps(dict(id=self.n,method=method,params=params))))
  for i in range(200):
   if self.n in self.events:return self.events[self.n]['result']
   self.page.wait_for_timeout(20)
  raise TimeoutError(method)
 def js(self,expr):
  r=self.call('Runtime.evaluate',expression=expr,returnByValue=True,awaitPromise=True,userGesture=True)
  assert not r.get('exceptionDetails'),r
  return r['result'].get('value')
 def enter(self):
  for kind in ['keyDown','keyUp']: self.call('Input.dispatchKeyEvent',type=kind,key='Enter',code='Enter',windowsVirtualKeyCode=13)
 def close(self):
  assert not self.js("performance.getEntriesByType('resource').some(r=>r.name.startsWith('http'))")
  self.s.send('Target.closeTarget',dict(targetId=self.id))
  self.page.wait_for_timeout(300)


def launch(p,profile,channel='chromium'):
    b=p.chromium.launch_persistent_context(root/profile,channel=channel,headless=True,ignore_default_args=['--disable-extensions'],
        args=['--enable-unsafe-extension-debugging','--mute-audio'])
    s=b.browser.new_browser_cdp_session()
    eid=s.send('Extensions.loadUnpacked',dict(path=str(ext)))['id']
    b.pages[0].wait_for_timeout(350)
    b.set_default_timeout(4500)
    print(channel,b.browser.version,profile,flush=True)
    b.on('page',lambda page: page.on('pageerror',lambda err: errors.append(str(err))))
    b.on('request',lambda r: requests.append(r.url) if r.url.startswith(('https:','http:')) and
        (r.frame.url.startswith('chrome-extension:') and not r.is_navigation_request()) else None)
    return b,s,'chrome-extension://'+eid+'/library.html'

def open_popup(s,page,url):
    tabs=s.send('Target.getTargets',{'filter':[{'type':'tab'}]})['targetInfos']
    target=next(t['targetId'] for t in tabs if t['type']=='tab' and t['url']==page.url)
    s.send('Extensions.triggerAction',dict(id=url.split('/')[2],targetId=target))
    page.wait_for_timeout(450)
    return Popup(s,page)

def library(b,url):
    page=b.new_page()
    page.goto(url)
    page.wait_for_selector('body[data-ready]')
    return page

def bench(p):
    b,s,url=launch(p,'speed')
    page=library(b,url)
    code=Path(__file__).with_name('performance.mjs').read_text(encoding='utf8').replace('export ','')
    page.evaluate('async()=>{'+code+';await seed()}')
    b.close()
    b,s,url=launch(p,'speed')
    page=library(b,url)
    print('cold ms',page.evaluate('performance.getEntriesByType("mark").find(e=>e.name==="ready")?.startTime ?? performance.now()'))
    assert '5000' in page.inner_text('#total')
    print('warm ms',page.evaluate('async()=>{'+code+';return measure()}'))
    b.close()

def live(p):
    b,s,url=launch(p,'live')
    page=b.pages[0]
    page.goto('https://example.com/',timeout=20000)
    text=page.locator('p').first.evaluate('p=>{getSelection().selectAllChildren(p);return getSelection().toString()}')
    assert text
    pop=open_popup(s,page,url)
    assert pop.js("document.querySelector('#text').value")==text
    pop.enter()
    page.wait_for_timeout(350)
    assert '已保存' in pop.js("document.body.innerText")
    pop.close()
    for i in range(2):
        if i: b,s,url=launch(p,'live')
        lib=library(b,url)
        b.set_offline(True)
        lib.fill('#query',text[:5])
        assert text in lib.inner_text('article')
        b.set_offline(False)
        with b.expect_page() as link:
            lib.press('#query','ArrowDown')
            lib.press('#query','Enter')
        assert link.value.url=='https://example.com/'
        b.close()
    print('live capture, restart, offline, open OK')

def smoke(p,channel):
    b,s,url=launch(p,'basic-'+channel,channel)
    page=library(b,url)
    page.click('#add')
    page.fill('#text','独立配置中的本地文字')
    page.click('#save')
    assert '独立配置' in page.inner_text('article')
    b.set_offline(True)
    page.reload()
    page.fill('#query','本地 文字')
    assert '独立配置' in page.inner_text('article')
    b.close()
    print(channel,'offline smoke OK')

def video(p):
    b,s,url=launch(p,'bili')
    page=b.pages[0]
    for suffix,seconds in [('BV1xx411c7mD/?t=26',26),('BV1Ji4y1g7Kf/?p=2&t=134',134)]:
        page.goto('https://www.bilibili.com/video/'+suffix,wait_until='domcontentloaded',timeout=25000)
        page.wait_for_function('t=>Array.from(document.querySelectorAll("video")).some(v=>Math.abs(v.currentTime-t)<10)',arg=seconds,timeout=18000)
        page.wait_for_timeout(900)
        pop=open_popup(s,page,url)
        print(page.title(),pop.js('document.querySelector(".videos").innerText'))
        pop.js('document.querySelector(".remember").click()')
        pop.enter()
        page.wait_for_timeout(350)
        assert '已保存' in pop.js('document.body.innerText')
        pop.close()
    lib=library(b,url)
    assert lib.locator('.stamp').count()==2
    with b.expect_page(timeout=15000) as link:
        lib.locator('.stamp').first.click()
    assert '?p=2&t=' in link.value.url
    link.value.wait_for_function('()=>Array.from(document.querySelectorAll("video")).some(v=>Math.abs(v.currentTime-134)<15)',timeout=20000)
    print('Bili jump',link.value.url,link.value.title())
    b.close()

def exercise(p):
    b,s,url=launch(p,'source')
    page=b.pages[0]
    page.goto('chrome://version/')
    pop=open_popup(s,page,url)
    assert '无法读取' in pop.js('document.body.innerText')
    pop.js("const n=document.querySelector('#note');n.value='长备注'.repeat(800);n.dispatchEvent(new Event('input',{bubbles:true}))")
    pop.close()
    page.wait_for_timeout(200)
    pop=open_popup(s,page,url)
    assert pop.js("document.querySelector('#note').value.length")==2400
    pop.js("document.querySelector('.draft button').click()")
    assert pop.js("document.querySelector('#note').value")=='' 
    pop.close()
    page.route('https://example.org/test',lambda route:route.fulfill(content_type='text/html',
        body='<title>Video</title><input value="not captured"><video></video><video></video>'))
    page.goto('https://example.org/test')
    page.evaluate("""()=>{
      document.querySelector('input').select()
      const canvas=document.createElement('canvas')
      const ctx=canvas.getContext('2d')
      document.querySelectorAll('video').forEach(v=>{
        v.muted=true;v.srcObject=canvas.captureStream(10);v.play()
      })
      ctx.fillRect(0,0,100,80)
    }""")
    page.wait_for_function('()=>Array.from(document.querySelectorAll("video")).every(v=>v.readyState>0)')
    pop=open_popup(s,page,url)
    assert pop.js("document.querySelector('#text').value")=='' 
    assert pop.js("document.querySelectorAll('.remember').length")==2
    pop.js("document.querySelector('.remember').click()")
    assert pop.js("document.querySelector('#seconds').value")=='00:00'
    pop.enter()
    page.wait_for_timeout(350)
    pop.js("document.querySelector('#find').click()")
    assert '00:00' in pop.js("document.querySelector('article').innerText")
    pop.js("document.querySelector('#collect').click();document.querySelector('#notice button').click()")
    page.wait_for_timeout(300)
    assert '已撤销' in pop.js("document.body.innerText")
    pop.close()
    a=library(b,url)
    a.wait_for_selector('.art')
    a.click('#demo')
    a.fill('#query','海报 透明')
    assert a.locator('article').count()==1 and a.locator('mark').count()>=2
    a.fill('#query','海报 出血')
    assert a.locator('article').count()==1
    a.click('#demo')
    a.wait_for_selector('.art')
    share='步骤 https://b23.tv/short，地址 https://example.org/?p=2。'
    a.click('#add')
    a.fill('#text',share)
    assert a.locator('.choice').count()==2
    a.locator('.choice').first.click()
    assert a.input_value('#url')=='https://b23.tv/short'
    a.fill('#title','教程')
    a.fill('#seconds','00:00')
    a.fill('#project','海报')
    a.press('#project','Enter')
    a.fill('#project','工作室')
    a.click('#save')
    a.wait_for_selector('article')
    assert a.locator('article .tag').count()==2
    assert share in a.inner_text('article')
    a.click('.edit')
    a.fill('#note','透明 PNG')
    a.click('#save')
    a.wait_for_selector('article .note')
    a.click('#add')
    a.fill('#text','第二处')
    a.fill('#url','https://b23.tv/short')
    a.fill('#seconds','02:28')
    a.click('#save')
    a.wait_for_selector('dialog',state='hidden')
    a.get_by_text('同源 2 条',exact=False).first.click()
    a.wait_for_selector('.nested')
    a.fill('#query','海报 透明')
    assert a.locator('article').count()==1
    a.select_option('#site','b23.tv')
    a.select_option('#type','时间点')
    assert a.locator('article').count()==1
    a.get_by_text('复制引用',exact=True).click()
    expect(a.locator('#notice')).to_contain_text('已复制到剪贴板')
    a.click('.danger')
    a.wait_for_selector('.empty')
    a.get_by_text('撤销',exact=True).click()
    a.wait_for_selector('article')
    a.press('#query','Escape')
    expect(a.locator('#query')).to_have_value('')
    a.click('#add')
    unsafe='<img src="https://example.org/x" onerror="alert(1)"><script>alert(2)</script>'
    a.fill('#text',unsafe)
    a.fill('#title','长标题'*300)
    a.click('#save')
    a.wait_for_selector('dialog',state='hidden')
    assert not a.locator('article img,article script').count()
    assert a.locator('article').count()==3
    a.set_viewport_size(dict(width=640,height=420))
    assert a.evaluate('document.documentElement.scrollWidth<=innerWidth')
    a.set_viewport_size(dict(width=1280,height=850))
    a.on('dialog',lambda dialog:dialog.accept())
    a.locator('.project:has(.remove)').first.hover()
    a.locator('.remove').first.click()
    expect(a.locator('.remove')).to_have_count(1)
    assert a.locator('article').count()==3
    a.get_by_text('撤销',exact=True).click()
    expect(a.locator('.remove')).to_have_count(2)
    a.click('#backup')
    for suffix,format in [('json','JSON'),('md','Markdown')]:
        a.get_by_text('预览 '+format,exact=False).first.click()
        with a.expect_download() as download:
            a.click('a[download]')
        download.value.save_as(root/('backup.'+suffix))
    file=root/'backup.json'
    payload=json.loads(file.read_text(encoding='utf8'))
    assert len(payload['clips'])==3 and '00:00' in (root/'backup.md').read_text(encoding='utf8')
    b.close()

    b,s,url=launch(p,'destination')
    a=library(b,url)
    b.set_offline(True)
    def preview(path):
        a.click('#backup')
        a.set_input_files('#import',path)
        a.wait_for_selector('#review p')
        return a.inner_text('#review')
    def apply():
        a.click('#review .primary')
        a.wait_for_selector('dialog',state='hidden')
    for i in range(2):
        msg=preview(file)
        print('migration',msg)
        if i:assert '新增 0' in msg
        apply()
        assert a.locator('article').count()==3
    assert not a.locator('article img,article script').count()
    snapshot="async()=>JSON.stringify(await (await import('./storage.mjs')).read())"
    before=a.evaluate(snapshot)
    for invalid in [b'{',b'{"version":9}',json.dumps({**payload,'sources':[]}).encode(),b'0'*(32*1024*1024+1)]:
        bad=root/'bad.json'
        bad.write_bytes(invalid)
        assert '未导入' in preview(bad)
        a.click('#close')
        assert before==a.evaluate(snapshot)
    a.evaluate("""async()=>{
      const {transaction}=await import('./storage.mjs')
      try{await transaction(db=>{db.projects.length=0;db.clips.length=0;throw Error('abort')})}catch{}
    }""")
    assert before==a.evaluate(snapshot)
    payload['clips'][0]['note']='远端备注'
    file.write_text(json.dumps(payload),encoding='utf8')
    assert '冲突 1' in preview(file)
    apply()
    assert before==a.evaluate(snapshot)
    preview(file)
    a.select_option('#review select','copy')
    apply()
    assert a.locator('article').count()==4
    preview(file)
    a.select_option('#review select','copy')
    apply()
    assert a.locator('article').count()==4
    preview(file)
    other=library(b,url)
    other.click('#add')
    other.fill('#text','并行编辑')
    other.click('#save')
    other.wait_for_selector('dialog',state='hidden')
    a.click('#review .primary')
    a.wait_for_selector('#review .error')
    assert '已变动' in a.inner_text('#review')
    a.click('#close')
    assert a.locator('article').count()==5
    print('draft, restricted, multiple videos, edit, undo, filters, XSS, JSON/MD, conflicts, rollback, race OK')
    b.close()

def suite(p):
    if '--skip-ui' not in sys.argv:exercise(p)
    if '--bili' in sys.argv:video(p)
    if '--bench' in sys.argv: bench(p)
    if '--brands' in sys.argv:
        for ch in ['chrome','msedge']:smoke(p,ch)
    if '--live' in sys.argv:live(p)
    assert not errors,errors
    assert not requests,requests
    print("OK, extension external requests:",len(requests))

if __name__=='__main__':
    ext=Path(sys.argv[1]).resolve()
    errors,requests=[],[]
    with TemporaryDirectory(dir=os.getenv("SHIYI_RUN"),ignore_cleanup_errors=True) as folder, sync_playwright() as p:
        root=Path(folder)
        suite(p)
