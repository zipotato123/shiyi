"""Run with the old and new extension ZIPs. Only writes to a temporary profile."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
import os
import sys
from playwright.sync_api import sync_playwright,expect
import browser as d


def load_zip(filename):
    with ZipFile(filename) as z:
        for name in z.namelist():
            assert Path(name).name==name
            (d.ext/name).write_bytes(z.read(name))


def export(a,version,name=''):
    a.click('#backup')
    a.get_by_text('预览 JSON 备份').click()
    with a.expect_download() as download:
        a.click('a[download]')
    file=d.root/f'{name}v{version}.json'
    download.value.save_as(file)
    a.click('#close')
    data=json.loads(file.read_text(encoding='utf8'))
    assert data['version']==version
    return data


def restore(a,version):
    a.click('#backup')
    a.set_input_files('#import',d.root/f'v{version}.json')
    a.click('#review .primary')
    expect(a.locator('dialog')).not_to_be_visible()


def test(p):
    d.errors,d.requests=[],[]
    d.ext=d.root/'extension'
    d.ext.mkdir()
    load_zip(sys.argv[1])
    b,s,url=d.launch(p,'upgrade')
    a=d.library(b,url)
    a.click('#add')
    a.fill('#text','课前笔记')
    a.fill('#project','视频课')
    a.click('#save')
    expect(a.locator('article')).to_have_count(1)
    old=export(a,1)
    b.close()
    load_zip(sys.argv[2])
    b,s,next_url=d.launch(p,'upgrade')
    assert url==next_url
    a=d.library(b,url)
    expect(a.locator('article')).to_contain_text('课前笔记')
    assert export(a,1)['clips']==old['clips']
    a.click('#video')
    a.set_input_files('#subtitles',dict(name='演示.srt',mimeType='text/plain',
        buffer='1\n00:00:00,000 --> 00:00:01,000\n保留透明度'.encode()))
    a.fill('#group','视频课')
    a.click('#saveScript')
    expect(a.locator('article')).to_have_count(2)
    mixed=export(a,2)
    b.close()
    b,s,url=d.launch(p,'restore')
    a=d.library(b,url)
    b.set_offline(True)
    for version in [1,2,2]:
        restore(a,version)
        expect(a.locator('article')).to_have_count(version)
    restored=export(a,2,'roundtrip-')
    # With "keep local", the imported v1 project retains its original last-use date.
    assert restored['projects']==old['projects']
    assert restored['clips']==mixed['clips'] and restored['sources']==mixed['sources']
    b.close()
    b,s,url=d.launch(p,'clean-v2')
    a=d.library(b,url)
    b.set_offline(True)
    restore(a,2)
    restore(a,2)
    restored=export(a,2,'roundtrip-')
    for key in ['clips','sources','projects']:
        assert mixed[key]==restored[key],key
    a.fill('#query','视频课 透明')
    expect(a.locator('article')).to_have_count(1)
    assert not d.errors and not d.requests
    print('v1 in-place upgrade, v1/v2 restore, repeat import, exact equality and offline search passed')
    b.close()


if __name__=='__main__':
    with TemporaryDirectory(dir=os.getenv('SHIYI_RUN'),ignore_cleanup_errors=True) as tmp, sync_playwright() as p:
        d.root=Path(tmp)
        test(p)
