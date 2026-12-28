# -*- coding: utf-8 -*-
"""导入回归（在构建后的真实页面 index.html 上跑）：

1) 本地模板解析：选项缺字母（如 A、C 有值、B 空）不再让整份资料报「选项内容无效」，
   缺项保持字母位、记为空，该题进待处理草稿，其余正常题照常可入库。
2) PDF 按页分批识图：含图页 >12 不再被强制「仅整理文字」，而是按页分批（每批 ≤10 张原页图、
   文字 ≤ 约 4600 字）带图请求；用模拟 SSE 校验请求体、批次数、imageAliases 与草稿落地。

依赖：playwright(chrome)、openpyxl、pymupdf（后两个用来生成测试文件）。
运行：python android-app/tools/check_import_parse.py
"""
import json
import pathlib
import re
import tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[3]
HTML = (ROOT / 'android-app' / 'app' / 'src' / 'main' / 'assets' / 'www' / 'index.html').resolve().as_uri()
BRIDGE = r"""
window.__bridge = window.__bridge || { store: '', writes: 0 };
window.AndroidBridge = { readAppData:function(){return window.__bridge.store;}, writeAppData:function(s){window.__bridge.store=s;window.__bridge.writes++;return true;}, saveFileBase64:function(){return true;}, shareFileBase64:function(){return true;}, setTheme:function(){}, getLastSavedPath:function(){return '';} };
"""


def make_xlsx(path):
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.append(['题型', '题干', 'A', 'B', 'C', 'D', '答案', '解析', '章节'])
    ws.append(['单选题', '下列属于线性元件的是（ ）。', '电阻', '', '电感', '二极管', 'A', '', '第一章'])
    ws.append(['单选题', '正常单选题', '甲', '乙', '丙', '丁', 'C', '解析内容', '第一章'])
    ws.append(['多选题', '下列属于储能元件的有（ ）。', '电阻', '电容', '电感', '开关', 'BC', '', '第二章'])
    ws.append(['判断题', '电容在直流稳态相当于开路。', '', '', '', '', '正确', '', '第二章'])
    wb.save(path)


def make_pdf(path, pages=14):
    # 每页只画不同的图形（无文字）→ 走「扫描/含图页」识别路径，且每页渲染出的图片互不相同
    import pymupdf
    doc = pymupdf.open()
    for i in range(1, pages + 1):
        page = doc.new_page(width=595, height=842)
        page.draw_rect(pymupdf.Rect(40, 40, 40 + 18 * i, 120 + 14 * i), color=(0.2, 0.3, 0.6), fill=(0.8, 0.9, 1))
        page.draw_circle((120 + 9 * i, 320 + 6 * i), 24 + i, color=(0.6, 0.2, 0.2), fill=(1, 0.95, 0.9))
    doc.save(path)
    doc.close()


def new_page(pw, tmp):
    b = pw.chromium.launch(channel='chrome', headless=True)
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.add_init_script(BRIDGE)
    cfg = json.dumps({'baseUrl': 'https://api.deepseek.com', 'model': 'deepseek-flash', 'key': 'sk-mock-1', 'vision': True, 'tested': True, 'testedAt': 1})
    ctx.add_init_script("localStorage.setItem('bg_ai_cfg_v1', %s);" % json.dumps(cfg))
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(HTML, wait_until='load')
    pg.wait_for_timeout(900)
    return b, ctx, pg, errs


def test_local_parse(pw, tmp):
    xlsx = str(tmp / 'gap.xlsx')
    make_xlsx(xlsx)
    b, ctx, pg, errs = new_page(pw, tmp)
    pg.evaluate("navigate('import', {})")
    pg.wait_for_timeout(300)
    pg.set_input_files('#importInput', xlsx)
    pg.wait_for_function("() => importCtx && importCtx.step === 'selected'", timeout=20000)
    pg.locator('[data-act="im:parseLocal"]').click()
    pg.wait_for_timeout(500)
    out = pg.evaluate("""() => ({step: importCtx.step, err: importCtx.error||'', draft: (() => { const d = im6Draft(); return d ? d.questions.map(q => ({opts:q.options, ans:q.answer, ready:!!q.ready})) : null; })()})""")
    assert out['step'] == 'summary' and out['err'] == '', out
    qs = out['draft']
    assert len(qs) == 4, qs
    assert qs[0]['opts'] == ['电阻', '', '电感', '二极管'] and qs[0]['ready'] is False, qs[0]
    assert qs[1]['ready'] is True and qs[1]['ans'] == 2, qs[1]
    assert qs[2]['ready'] is True and qs[2]['ans'] == [1, 2], qs[2]
    assert qs[3]['ready'] is True and qs[3]['ans'] is True, qs[3]
    assert not errs, errs
    b.close()
    print('  ok  本地解析：选项缺字母不再整份失败（缺项进待处理，其余 3 题可入库）')


def test_pdf_batches(pw, tmp):
    pdf = str(tmp / 'figs.pdf')
    make_pdf(pdf, 14)
    reqs = []

    def handler(route):
        pd = json.loads(route.request.post_data)
        msg = pd['messages'][1]['content']
        imgs = [p for p in msg if p.get('type') == 'image_url'] if isinstance(msg, list) else []
        text = msg[0]['text'] if isinstance(msg, list) else msg
        src = text[text.find('来源文字'):]
        m = re.search(r'(img\d+)（第', src)
        first_img = m.group(1) if m else None
        reqs.append({'images': len(imgs), 'chars': len(src), 'stream': pd.get('stream')})
        q = {'type': 'single', 'stem': '模拟题%d：随图 %d 张' % (len(reqs), len(imgs)), 'options': ['甲', '乙', '丙', '丁'],
             'answer': 0, 'analysis': '', 'chapter': '全部章节', 'tags': [], 'imageIds': [first_img] if first_img else []}
        content = json.dumps({'questions': [q]}, ensure_ascii=False)
        mid = len(content) // 2

        def chunk(delta, fin=None):
            return 'data: ' + json.dumps({'choices': [{'index': 0, 'delta': delta, 'finish_reason': fin}]}, ensure_ascii=False) + '\n\n'

        body = chunk({'role': 'assistant', 'content': content[:mid]}) + chunk({'content': content[mid:]}) + chunk({}, 'stop') + 'data: [DONE]\n\n'
        route.fulfill(status=200, headers={'content-type': 'text/event-stream; charset=utf-8', 'access-control-allow-origin': '*'}, body=body)

    b, ctx, pg, errs = new_page(pw, tmp)
    pg.route('**/chat/completions', handler)
    pg.evaluate("navigate('import', {})")
    pg.wait_for_timeout(300)
    pg.set_input_files('#importInput', pdf)
    pg.wait_for_function("() => importCtx && importCtx.step === 'selected'", timeout=60000)
    st = pg.evaluate("() => ({pages: importCtx.pages, visionTotal: importCtx.visionTotal, assets: ai6ImportAssets().length})")
    assert st['pages'] == 14 and st['visionTotal'] == 14 and st['assets'] == 14, st
    pg.locator('[data-act="im:parseAI"]').click()
    pg.wait_for_timeout(600)
    acts = pg.evaluate("() => [...document.querySelectorAll('.sheet [data-act]')].map(b=>b.getAttribute('data-act'))")
    assert 'ai:importText' not in acts, ('含图页 ≤48 不应强制仅文字', acts)
    card = pg.locator('.sheet .card').inner_text()
    m = re.search(r'(\d+) 批', card)
    assert m and int(m.group(1)) == 2, card
    pg.locator('[data-act="ai:importRun"]').click()
    for _ in range(120):
        pg.wait_for_timeout(500)
        cur = pg.evaluate("() => ({step: importCtx.step, err: importCtx.error||''})")
        if cur['step'] in ('summary', 'failed', 'complete'):
            break
    assert cur['step'] == 'summary' and cur['err'] == '', cur
    assert [r['images'] for r in reqs] == [10, 4], reqs
    assert all(r['stream'] is True and r['chars'] <= 5000 for r in reqs), reqs
    out = pg.evaluate("() => { const d = im6Draft(); return {n: d.questions.length, withImg: d.questions.filter(q => (q.imageIds||[]).length).length, aliasOk: [1,10,11,14].every(i => !!importCtx.imageAliases['img'+i])}; }")
    assert out['n'] == 2 and out['withImg'] == 2 and out['aliasOk'] is True, out
    assert not errs, errs
    b.close()
    print('  ok  PDF 分批识图：14 页含图 → 2 批 [10,4]，带图请求、别名映射、草稿落地正常')


def main():
    with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
        tmp = pathlib.Path(d)
        test_local_parse(pw, tmp)
        test_pdf_batches(pw, tmp)
    print('导入本地解析 / PDF 分批识图 全部通过')


if __name__ == '__main__':
    main()
