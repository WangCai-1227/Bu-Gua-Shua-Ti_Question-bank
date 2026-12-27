# -*- coding: utf-8 -*-
"""在构建后的真实页面（Android 正式界面，含 sync.js 覆盖层）上验证 AI 核对的多选菜单。

覆盖：
- 进入核对页默认全选全部题目（不再截断 20 题）
- 点击分类 chip 整类选中，再点一次整类取消（冒号后的分组值不能被截断）
- 题型 + 章节叠加多选、取消只移除该组
- 清空 / 全选
- 逐题弹层逐题勾选与取消
- 超过 20 题时不会出现「最多 20 题」拦截，且按每批 4 题分批发送

运行：python android-app/tools/check_ai_audit.py
"""
from pathlib import Path
import json
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PAGE = ROOT / 'android-app' / 'app' / 'src' / 'main' / 'assets' / 'www' / 'index.html'

SEED = """
() => {
  const qs = [];
  for (let i = 0; i < 60; i++) {
    const t = i % 3 === 0 ? 'judge' : i % 3 === 1 ? 'single' : 'multiple';
    qs.push({
      id: 'q' + i, bankId: 'bk1', type: t,
      stem: '核对测试题 ' + i + (t === 'judge' ? '（判断）' : ''),
      options: t === 'judge' ? [] : ['甲', '乙', '丙', '丁'],
      answer: t === 'single' ? 0 : t === 'multiple' ? [0, 2] : true,
      analysis: i < 20 ? '已有解析' : '',
      chapter: i < 30 ? '第一章 绪论' : '第二章 细胞',
      tags: [], imageIds: [], ready: true, revision: 1
    });
  }
  app.banks.push({ id: 'bk1', name: '核对测试题库', fileName: 'audit.md', sourceAssetIds: [], createdAt: Date.now(), updatedAt: Date.now(), questions: qs });
  app.currentBankId = 'bk1';
  app.sessions['bk1'] = { practice: null, exam: null };
  markChanged();
  navigate('home', {});
  return true;
}
"""


def main():
    if not PAGE.exists():
        sys.exit('缺少构建产物：%s' % PAGE)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(PAGE.resolve().as_uri(), wait_until='load')
        page.wait_for_timeout(1200)
        page.evaluate(SEED)
        page.wait_for_timeout(300)
        page.evaluate("startAIAudit('bk1')")
        page.wait_for_timeout(400)

        def ids():
            return page.evaluate('ai6Audit.ids.length')

        def group_ids(key):
            """用页面内的分组函数取该分类应有的题号，作为期望值来源。"""
            return page.evaluate(
                "key => bankById('bk1').questions.filter(q => {"
                "  const p = key.split(':'); const kind = p[0], arg = p.slice(1).join(':');"
                "  if (kind === 'type') return q.type === arg;"
                "  if (kind === 'chapter') return (q.chapter || '全部章节') === arg;"
                "  if (kind === 'status') { if (arg === 'all') return true;"
                "    if (arg === 'noanalysis') return String(q.analysis || '').trim() === '';"
                "    if (arg === 'complete') return String(q.analysis || '').trim() !== '';"
                "  } return false; }"
                ").map(q => q.id)", key)

        def selected():
            return set(page.evaluate('ai6Audit.ids.slice()'))

        def clear():
            page.locator('.mx-mini-p').click()
            page.wait_for_timeout(180)

        def click_tile(key):
            page.locator('.mx-batch .mx-tile[data-act="ai:mx:%s"]' % key).click()
            page.wait_for_timeout(180)

        def click_chapter_btn(idx):
            page.locator('.mx-ochbtn').nth(idx).click()
            page.wait_for_timeout(180)

        def check(label, got, want):
            ok = got == want
            print(('  ok  ' if ok else ' FAIL ') + label + '：' + str(got) + '（期望 ' + str(want) + '）')
            if not ok:
                failures.append(label)

        def check_ids(label, expect_ids):
            got = selected()
            want = set(expect_ids)
            ok = got == want
            print(('  ok  ' if ok else ' FAIL ') + label + '：' + str(len(got)) + ' 题' + ('' if ok else '（期望 ' + str(len(want)) + ' 题）'))
            if not ok:
                failures.append(label)

        single = set(group_ids('type:single'))
        multi = set(group_ids('type:multiple'))
        judge = set(group_ids('type:judge'))
        ch1 = set(group_ids('chapter:第一章 绪论'))
        ch2 = set(group_ids('chapter:第二章 细胞'))
        noanalysis = set(group_ids('status:noanalysis'))
        complete = set(group_ids('status:complete'))
        allobj = single | multi | judge

        check('进入核对页默认全选全部题目', ids(), 60)
        check('默认收起两章（客观题矩阵隐藏）', (page.locator('.mx-sec').count(), page.locator('.mx-sec.folded').count(), page.locator('.mx-cell:visible').count()), (2, 2, 0))
        check('无大题时不显示大题区', page.locator('.mx-bigzone').count(), 0)
        check('批量磁贴一排 4 个 + 任务 4 个', (page.locator('.mx-batch .mx-tile').count(), page.locator('.mx-task').count()), (4, 4))

        clear()
        check('清空后为 0', ids(), 0)

        click_tile('obj')
        check_ids('点「客观题」磁贴整类选中', allobj)
        click_tile('obj')
        check('再点「客观题」整类取消', ids(), 0)

        # 展开第一章，逐格点选
        page.locator('.mx-ochmain').nth(0).click()
        page.wait_for_timeout(180)
        check('点章标题展开：第一章 30 格可见', (page.locator('.mx-sec.folded').count(), page.locator('.mx-cell:visible').count()), (1, 30))
        page.locator('.mx-cell').nth(0).click()
        page.wait_for_timeout(180)
        check('逐格点选 1 题', ids(), 1)
        prev = page.locator('.mx-preview .mx-ph').inner_text().replace('\n', ' ')
        check('预览条显示题号题型', '第 1 题 · 判断' in prev and '已选中' in prev, True)
        page.locator('.mx-cell').nth(0).click()
        page.wait_for_timeout(180)
        check('再点取消该题', ids(), 0)

        click_chapter_btn(0)
        check_ids('点第一章「整章」整类选中', ch1)
        click_chapter_btn(0)
        check('再点「取消整章」', ids(), 0)

        click_tile('noana')
        check_ids('点「缺解析」磁贴', noanalysis)
        click_tile('noana')
        check('再点「缺解析」整组取消', ids(), 0)

        click_tile('ok')
        check_ids('点「已完整」磁贴', complete)
        click_tile('ok')
        check('再点「已完整」取消', ids(), 0)

        click_chapter_btn(0)
        click_tile('noana')
        check_ids('第一章 + 缺解析叠加并集', ch1 | noanalysis)
        click_chapter_btn(0)
        check_ids('取消第一章只移除该章', noanalysis - ch1)
        check('第二章此时全部选中', '取消整章' in page.locator('.mx-ochbtn').nth(1).inner_text(), True)
        click_chapter_btn(1)
        check('再点第二章「取消整章」→ 0', ids(), 0)

        clear()
        page.locator('.mx-mini').first.click()
        page.wait_for_timeout(180)
        check('空选点「反选」→ 全选 60', ids(), 60)
        page.locator('.mx-mini').first.click()
        page.wait_for_timeout(180)
        check('全选再点「反选」→ 0', ids(), 0)

        # 逐题弹层
        clear()
        page.evaluate('ai6AuditRange()')
        page.wait_for_timeout(300)
        options = page.locator('#sheetRoot .ai6-option')
        check('逐题弹层列出全部 60 题', options.count(), 60)
        options.nth(0).click()
        page.wait_for_timeout(200)
        check('弹层里逐题勾选一题', ids(), 1)
        page.locator('#sheetRoot .ai6-option').nth(0).click()
        page.wait_for_timeout(200)
        check('弹层里再点取消该题', ids(), 0)
        page.locator('#sheetRoot .ai6-option').nth(3).click()
        page.wait_for_timeout(200)
        page.locator('#sheetRoot button', has_text='确认范围').first.click()
        page.wait_for_timeout(200)
        check('确认范围后保留所勾选的 1 题', ids(), 1)

        # 超过 20 题：核对不被拦截，且按每批 4 题分批（拦截网络，返回真实 SSE 结构）
        page.evaluate("ai6Audit.ids = bankById('bk1').questions.map(q => q.id)")
        page.evaluate("""
          () => {
            Object.assign(ai6Session, { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', key: 'sk-test', vision: false, tested: true, testedIdentity: '', testedAt: Date.now() });
            ai6Session.testedIdentity = ai6Identity();
          }
        """)
        stats = {'calls': 0, 'sizes': []}

        def handle(route):
            body = route.request.post_data or ''
            batch = []
            try:
                payload = json.loads(body)
                content = payload['messages'][-1]['content']
                batch = json.loads(content[content.rindex('题目\n') + 3:])
            except Exception:
                batch = []
            stats['calls'] += 1
            stats['sizes'].append(len(batch))
            items = [{
                'id': q['id'],
                'answer': 1 if q['type'] == 'single' else ([1] if q['type'] == 'multiple' else False),
                'analysis': '核对生成解析',
                'note': '测试'
            } for q in batch]
            chunk = 'data: ' + json.dumps({'choices': [{'delta': {'content': json.dumps({'items': items})}}]}, ensure_ascii=False) + '\n\ndata: [DONE]\n\n'
            route.fulfill(status=200, headers={
                'content-type': 'text/event-stream; charset=utf-8',
                'access-control-allow-origin': '*',
                'access-control-allow-headers': '*',
            }, body=chunk.encode('utf-8'))

        page.route('https://api.deepseek.com/**', handle)
        page.evaluate('ai6AuditRun()')
        page.wait_for_timeout(3000)
        items = page.evaluate('ai6Audit.items.length')
        err = page.evaluate('ai6Audit.error || ""')
        warn = page.evaluate('ai6Audit.warning || ""')
        page.unroute('https://api.deepseek.com/**')
        check('60 题全部生成候选建议（不被 20 题拦截）', items, 60)
        check('核对没有报错', err, '')
        check('按每批 4 题分批发送（60 题 = 15 批）', stats['calls'], 15)
        check('每批最多 4 题', max(stats['sizes']) if stats['sizes'] else 0, 4)
        check('没有「最多 20 题」类提示', any('20 题' in w for w in [warn, err]), False)

        # 采纳 60 条建议后原题被写入（选择题答案更新；只有原本缺解析的 40 题补写解析）
        page.evaluate("ai6Audit.items.forEach((_, i) => ai6Adopt(i))")
        page.wait_for_timeout(300)
        accepted = page.evaluate('ai6Audit.items.filter(it => it.accepted).length')
        filled = page.evaluate("bankById('bk1').questions.filter(q => String(q.analysis || '').includes('核对生成解析')).length")
        kept = page.evaluate("bankById('bk1').questions.filter(q => String(q.analysis || '') === '已有解析').length")
        check('60 条建议全部可采纳', accepted, 60)
        check('原本缺解析的 40 题写入候选解析', filled, 40)
        check('已有解析的 20 题保持原样', kept, 20)

        check('页面运行无脚本错误', len(errors), 0)
        if errors:
            print('  errors:', errors[:3])
        browser.close()

    if failures:
        print('\n失败项：' + '、'.join(failures))
        sys.exit(1)
    print('\nAI 核对多选、逐题选择与超过 20 题的批量核对全部通过')


if __name__ == '__main__':
    main()
