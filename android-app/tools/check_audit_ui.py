# -*- coding: utf-8 -*-
"""在构建后的真实页面（Android 正式界面，含 sync.js 覆盖层）上验证 AI 核对选题 G26 界面。

覆盖：
- 三章默认收起（只看章头健康条/计数），大题卡直接可见（一题一卡）
- 批量磁贴：客观题 / 缺答案 / 缺解析 / 已完整（三态 on / part / 普通）
- 章标题展开/收起，整章补齐/取消整章，格角无状态点
- 大题类型卡（简答题 / 综合大题）整类圈；大题区可收起（摘要显示已选 n/N）
- 预览条：题号、题型、状态、已选中、小问数、答案字数、含图
- 任务切换（核对并补全 / 只核对答案 / 只补解析 / 补缺失答案）
- 反选、清空，底栏核对按钮文案（N 题 · M 段）

运行：python android-app/tools/check_audit_ui.py
"""
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PAGE = ROOT / 'android-app' / 'app' / 'src' / 'main' / 'assets' / 'www' / 'index.html'

SEED = """() => {
  const qs = [];
  const chs = ['第一章 骨学', '第二章 关节学', '第三章 肌学'];
  for (let i = 0; i < 27; i++) {
    const t = i < 9 ? ['single', 'multiple', 'judge'][i % 3]
      : i < 18 ? (i % 4 === 0 ? 'fill' : ['single', 'multiple', 'judge'][i % 3])
      : (i < 24 ? 'short' : 'essay');
    const hasAns = (t === 'short' || t === 'essay') ? i % 4 !== 0 : true;
    let answer;
    if (t === 'single') answer = hasAns ? 0 : undefined;
    else if (t === 'multiple') answer = hasAns ? [0, 2] : [];
    else if (t === 'judge') answer = hasAns ? true : undefined;
    else if (t === 'fill') answer = hasAns ? ['骨膜'] : [];
    else answer = hasAns ? '按要点作答：鳞部、鼓部、岩部和乳突部。' : '';
    qs.push({
      id: 'q' + i, bankId: 'bk1', type: t,
      stem: '第' + (i + 1) + '题示例题干' + (t === 'fill' ? '：____ 与 ____。' : '，请简述相关内容。'),
      options: ['A 选项', 'B 选项', 'C 选项', 'D 选项'],
      answer: answer === undefined ? null : answer,
      analysis: i % 3 === 0 ? '' : '解析：这里是解析内容。',
      chapter: chs[Math.floor(i / 9)], tags: [], imageIds: i === 19 ? ['img-x'] : [], ready: true, revision: 1
    });
  }
  app.banks.push({ id: 'bk1', name: '人体解剖学', fileName: '人体解剖学.xlsx', sourceAssetIds: [], createdAt: Date.now(), updatedAt: Date.now(), questions: qs });
  app.currentBankId = 'bk1';
  app.sessions['bk1'] = { practice: null, exam: null };
  markChanged();
  navigate('home', {});
  return true;
}"""


def main():
    if not PAGE.exists():
        sys.exit('缺少构建产物：%s' % PAGE)
    failures = []

    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(PAGE.resolve().as_uri(), wait_until='load')
        page.wait_for_timeout(1100)
        page.evaluate(SEED)
        page.wait_for_timeout(300)
        page.evaluate("startAIAudit('bk1')")
        page.wait_for_timeout(400)

        def ids():
            return set(page.evaluate('ai6Audit.ids.slice()'))

        def click_tile(key):
            page.locator('.mx-batch .mx-tile[data-act="ai:mx:%s"]' % key).click()
            page.wait_for_timeout(180)

        def check(label, got, want):
            ok = got == want
            print(('  ok  ' if ok else ' FAIL ') + label + '：' + str(got) + '（期望 ' + str(want) + '）')
            if not ok:
                failures.append(label)

        def check_ids(label, expect_ids):
            got = ids()
            ok = got == set(expect_ids)
            print(('  ok  ' if ok else ' FAIL ') + label + '：' + str(len(got)) + ' 题' + ('' if ok else '（期望 ' + str(len(expect_ids)) + ' 题）'))
            if not ok:
                failures.append(label)

        # ---- 默认态：全选 27，客观题两章默认收起（第三章全是主观题），大题 9 卡直接可见 ----
        check('默认全选 27 题', len(ids()), 27)
        check('客观题章节默认收起', (page.locator('.mx-sec').count(), page.locator('.mx-sec.folded').count()), (2, 2))
        check('格默认不可见', page.locator('.mx-cell:visible').count(), 0)
        check('大题卡 9 张可见', (page.locator('.mx-big').count(), page.locator('.mx-big:visible').count()), (9, 9))
        check('批量磁贴 4 + 大题类型卡 2 + 任务 4', (page.locator('.mx-batch .mx-tile').count(), page.locator('.mx-bigtypes .mx-tile').count(), page.locator('.mx-task').count()), (4, 2, 4))
        check('默认任务：核对并补全', page.locator('.mx-task.on').inner_text(), '核对并补全')
        check('初始底栏', '核对 27 题 · 7 段' in page.locator('.mx-cta').inner_text(), True)
        check('初始预览占位', page.locator('.mx-preview.ghost').count(), 1)

        # ---- 清空 / 客观题磁贴 / 展开章 / 格点选 ----
        page.locator('.mx-mini-p').click()
        page.wait_for_timeout(180)
        check('清空后 0 题', len(ids()), 0)
        check('空选底栏', '请先点选题目' in page.locator('.mx-cta').inner_text(), True)
        click_tile('obj')
        check('点「客观题」→ 18 题', len(ids()), 18)
        click_tile('obj')
        check('再点「客观题」取消', ids(), set())

        page.locator('.mx-ochmain').first.click()
        page.wait_for_timeout(180)
        check('点章标题展开第一章 9 格', (page.locator('.mx-sec.folded').count(), page.locator('.mx-cell:visible').count()), (1, 9))
        page.locator('.mx-cell').nth(0).click()
        page.wait_for_timeout(180)
        check('逐格点选第 1 题', ids(), {'q0'})
        prev = page.locator('.mx-preview .mx-ph').inner_text().replace('\n', ' ')
        check('预览：第 1 题 · 单选 · 缺解析 · 已选中', ('第 1 题 · 单选' in prev and '缺解析' in prev and '已选中' in prev), True)
        check('客观题磁贴部分态 1/18', ('part' in page.locator('.mx-batch .mx-tile').nth(0).get_attribute('class') and '1/18' in page.locator('.mx-batch .mx-tile').nth(0).inner_text()), True)

        # ---- 整章 ----
        page.locator('.mx-ochbtn').first.click()
        page.wait_for_timeout(180)
        check('整章补齐第一章 9 题', len(ids()), 9)
        check('章按钮变「取消整章」', '取消整章' in page.locator('.mx-ochbtn').first.inner_text(), True)
        page.locator('.mx-ochbtn').first.click()
        page.wait_for_timeout(180)
        check('再点取消整章 → 0', len(ids()), 0)

        # ---- 收起第一章再展开第二章 ----
        page.locator('.mx-ochmain').first.click()
        page.wait_for_timeout(160)
        page.locator('.mx-ochmain').nth(1).click()
        page.wait_for_timeout(160)
        check('第二章展开 9 格', page.locator('.mx-cell:visible').count(), 9)

        # ---- 状态磁贴 + 大题类型卡 ----
        click_tile('noans')
        check('「缺答案」→ q20、q24', ids(), {'q20', 'q24'})
        page.locator('.mx-bigtypes .mx-tile').nth(0).click()
        page.wait_for_timeout(180)
        check('+「简答题」→ 并集 q18..q24', len(ids()), 7)
        page.locator('.mx-bigtypes .mx-tile').nth(1).click()
        page.wait_for_timeout(180)
        check('+「综合大题」→ 并集 9 题', len(ids()), 9)
        page.locator('.mx-bigtypes .mx-tile').nth(0).click()
        page.wait_for_timeout(180)
        check('取消「简答题」→ 剩综合 3 题', ids(), {'q24', 'q25', 'q26'})
        check('「缺答案」磁贴变部分态 1/2', ('part' in page.locator('.mx-batch .mx-tile').nth(1).get_attribute('class') and '1/2' in page.locator('.mx-batch .mx-tile').nth(1).inner_text()), True)

        # ---- 大题卡点选与预览 ----
        page.locator('.mx-big').nth(3).click()   # 第 4 张 = q21（简答，缺解析，答案 19 字）
        page.wait_for_timeout(180)
        prevb = page.locator('.mx-preview .mx-ph').inner_text().replace('\n', ' ')
        check('大题预览：第 22 题 · 简答 · 缺解析 · 已选中 · 1 小问 · 答案 19 字', ('第 22 题 · 简答' in prevb and '缺解析' in prevb and '已选中' in prevb and '1 小问' in prevb and '答案 19 字' in prevb), True)
        page.locator('.mx-big').nth(1).click()   # 第 2 张 = q19（含图）
        page.wait_for_timeout(180)
        prevb2 = page.locator('.mx-preview .mx-ph').inner_text().replace('\n', ' ')
        check('含图标记进预览（第 20 题 · 简答 · 含图）', ('第 20 题 · 简答' in prevb2 and '含图' in prevb2), True)

        # ---- 任务切换 ----
        page.locator('.mx-task').nth(3).click()
        page.wait_for_timeout(250)
        check('切任务：补缺失答案', page.evaluate('ai6Audit.mode'), 'fillanswer')
        check('底栏变「为缺答案题目生成答案」', '为缺答案题目生成答案' in page.locator('.mx-cta').inner_text(), True)
        page.locator('.mx-task').nth(0).click()
        page.wait_for_timeout(200)
        check('切回核对并补全', page.evaluate('ai6Audit.mode'), 'both')

        # ---- 反选 ----
        before = len(ids())
        page.locator('.mx-mini').first.click()
        page.wait_for_timeout(180)
        check('反选 = 27 - n', len(ids()), 27 - before)
        page.locator('.mx-mini').first.click()
        page.wait_for_timeout(180)
        check('再反选还原', len(ids()), before)

        # ---- 大题区折叠 ----
        page.locator('.mx-subfold').click()
        page.wait_for_timeout(180)
        check('大题区折叠：9 卡 / 2 类型卡隐藏', (page.locator('.mx-big:visible').count(), page.locator('.mx-bigtypes:visible').count()), (0, 0))
        sr = page.locator('.mx-subfold .mx-sr').inner_text()
        check('折叠摘要含已选 n/9 · 点开', ('已选 ' in sr and '/9' in sr and '点开' in sr), True)
        page.locator('.mx-subfold').click()
        page.wait_for_timeout(180)
        check('大题区展开', page.locator('.mx-big:visible').count(), 9)

        check('页面运行无脚本错误', len(errors), 0)
        if errors:
            print('  errors:', errors[:3])
        browser.close()

    if failures:
        print('\n失败项：' + '、'.join(failures))
        sys.exit(1)
    print('\nG26 核对选题界面（默认收起 / 折叠 / 磁贴 / 大题卡 / 预览）全部通过')


if __name__ == '__main__':
    main()
