# -*- coding: utf-8 -*-
"""在构建后的真实页面（Android 正式界面，含 sync.js 覆盖层）上验证「背诵范围：可选题型 / 章节」。

覆盖：
- 题库详情「背诵这份题库」打开「选择背诵范围」：章节 / 题型两排多选磁贴、动态题数、全部 / 取消
- 章节与题型叠加计数、零结果禁用主按钮、点「全部」清空该维度
- 开始背诵：只背所选范围（题序 = 所选章节里所选题型的题），顶部标题为「背诵」
- 背诵中「设置」显示当前范围 →「重新选择」回到同一弹层（预填当前范围，主按钮为「继续背诵 · 第 x / n 题」）
- 改范围会提示替换进度，并提供「继续上次背诵」；开始新范围会替换旧进度
- 本轮结束 →「再背一轮」沿用同一模式与范围（不再跳回默认顺序练习）
- 首页：默认背诵时按钮为「开始背诵」，章节 / 题型筛选后可直接进入背诵；首页「继续背诵」回到背诵而不是被默认顺序练习覆盖
- 刷新重开后范围与进度仍在（范围由题序还原）
- 单一章节 + 单一题型的题库：不再显示两排磁贴，直接可背

运行：python android-app/tools/check_recite_range.py
"""
import json
import re
import pathlib
import sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
PAGE = ROOT / 'android-app' / 'app' / 'src' / 'main' / 'assets' / 'www' / 'index.html'

BRIDGE = r"""
window.__bridge = window.__bridge || { store: '', writes: 0 };
window.AndroidBridge = {
  readAppData: function(){ return window.__bridge.store; },
  writeAppData: function(s){ window.__bridge.store = s; window.__bridge.writes++; return true; },
  saveFileBase64: function(){ return true; }, shareFileBase64: function(){ return true; },
  setTheme: function(){}, getLastSavedPath: function(){ return ''; }
};
"""

SEED = r"""() => {
  const chs = ['第一章 骨学', '第二章 关节学', '第三章 肌学', '第四章 神经'];
  const plan = [
    ['single', 'single', 'multiple', 'judge', 'fill', 'fill', 'short', 'essay', 'essay'],
    ['single', 'single', 'single', 'multiple', 'multiple', 'judge', 'fill', 'short', 'essay'],
    ['single', 'multiple', 'judge', 'fill', 'short', 'essay', 'short', 'essay'],
    ['short', 'essay', 'short', 'essay']
  ];
  const qs = [];
  let n = 0;
  plan.forEach((types, ci) => types.forEach((t) => {
    const i = n++;
    let answer;
    if (t === 'single') answer = 0;
    else if (t === 'multiple') answer = [0, 2];
    else if (t === 'judge') answer = true;
    else if (t === 'fill') answer = ['骨膜'];
    else answer = '参考答案：' + chs[ci] + '要点包括甲、乙、丙。';
    qs.push({ id: 'q' + i, bankId: 'bk1', type: t, stem: '第' + (i + 1) + '题示例题干：' + (t === 'fill' ? '____ 与 ____。' : '请选出或简述正确的内容。'),
      options: ['A 选项一', 'B 选项二', 'C 选项三', 'D 选项四'], answer, analysis: '解析：这里是解析内容。',
      chapter: chs[ci], tags: [], imageIds: [], ready: true, revision: 1 });
  }));
  app.banks.push({ id: 'bk1', name: '人体解剖学', fileName: '人体解剖学.xlsx', sourceAssetIds: [], createdAt: Date.now(), updatedAt: Date.now(), questions: qs });
  app.currentBankId = 'bk1';
  app.sessions['bk1'] = { practice: null, exam: null };
  markChanged();
  navigate('bank', { bankId: 'bk1' });
  return qs.length;
}"""

norm = lambda s: re.sub(r'\s+', ' ', s or '').strip()

failures = []


def check(label, got, want):
    ok = got == want
    print(('  ok  ' if ok else ' FAIL ') + label + '：' + repr(got) + ('' if ok else '（期望 ' + repr(want) + '）'))
    if not ok:
        failures.append(label)


def ready(pg):
    pg.wait_for_function("() => typeof dataStatus === 'function' && dataStatus().initialized === true", timeout=15000)
    pg.wait_for_timeout(250)


def chips(pg, prefix):
    return pg.evaluate(
        "p => [...document.querySelectorAll('.rg-chip')].filter(c => c.getAttribute('data-act').indexOf(p) === 0)"
        ".map(c => ({ act: c.getAttribute('data-act'), on: c.classList.contains('on'), t: c.innerText.replace(/\\s+/g, ' ').trim() }))",
        prefix)


def chip_map(pg, prefix):
    return {c['act']: c for c in chips(pg, prefix)}


def state(pg):
    return pg.evaluate("""() => {
      const s = app.sessions['bk1'] && app.sessions['bk1'].practice;
      const sum = document.querySelector('.rg-sum');
      return {
        sheet: ui.sheet ? ui.sheet.title : '',
        screen: ui.screen,
        sum: sum ? sum.innerText.replace(/\\s+/g, ' ').trim() : '',
        sumZero: !!(sum && sum.classList.contains('zero')),
        primary: document.querySelector('.sheet .btn.primary') ? document.querySelector('.sheet .btn.primary').innerText.replace(/\\s+/g, ' ').trim() : '',
        primaryDisabled: !!document.querySelector('.sheet .btn.primary[disabled]'),
        resumeBtn: document.querySelector('.sheet .rg-resume') ? document.querySelector('.sheet .rg-resume').innerText.replace(/\\s+/g, ' ').trim() : '',
        note: document.querySelector('.sheet .rg-note') ? document.querySelector('.sheet .rg-note').innerText.replace(/\\s+/g, ' ').trim() : '',
        mode: s ? s.mode : '', order: s ? s.order.slice() : null, pos: s ? s.pos : -1,
        title: document.querySelector('.appbar b') ? document.querySelector('.appbar b').innerText.trim() : '',
        posTxt: document.querySelector('.study-pos') ? document.querySelector('.study-pos').innerText.replace(/\\s+/g, ' ').trim() : '',
        typeTxt: document.querySelector('.study-type') ? document.querySelector('.study-type').innerText.replace(/\\s+/g, ' ').trim() : ''
      };
    }""")


def tap(pg, act, wait=220):
    pg.locator('.sheet [data-act="' + act + '"]').first.click()
    pg.wait_for_timeout(wait)


with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', headless=True)
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    ctx.add_init_script(BRIDGE)
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(PAGE.resolve().as_uri(), wait_until='load')
    ready(pg)
    check('种子题库 30 题', pg.evaluate(SEED), 30)
    pg.wait_for_timeout(300)

    # ---------------- 1. 从题库详情打开范围选择 ----------------
    print('\n[1] 题库详情「背诵这份题库」→ 选择背诵范围')
    pg.locator('[data-act="bank:memory:bk1"]').click()
    pg.wait_for_timeout(300)
    st = state(pg)
    check('弹层标题', st['sheet'], '选择背诵范围')
    ch = chip_map(pg, 'pq:memCh:')
    ty = chip_map(pg, 'pq:memTy:')
    check('章节磁贴（全部 + 4 章，带题数）', [(c['act'], c['t']) for c in ch.values()],
          [('pq:memCh:all', '全部'), ('pq:memCh:0', '第一章 骨学 9'), ('pq:memCh:1', '第二章 关节学 9'),
           ('pq:memCh:2', '第三章 肌学 8'), ('pq:memCh:3', '第四章 神经 4')])
    check('题型磁贴（全部 + 6 种，带题数）', [(c['act'], c['t']) for c in ty.values()],
          [('pq:memTy:all', '全部'), ('pq:memTy:single', '单选题 6'), ('pq:memTy:multiple', '多选题 4'),
           ('pq:memTy:judge', '判断题 3'), ('pq:memTy:fill', '填空题 4'), ('pq:memTy:short', '简答题 6'), ('pq:memTy:essay', '综合大题 7')])
    check('默认两排都选中「全部」', [ch['pq:memCh:all']['on'], ty['pq:memTy:all']['on']], [True, True])
    check('默认汇总 30 题', st['sum'], '30 题 · 全部章节 · 全部题型')
    check('默认主按钮', st['primary'], '开始背诵 · 30 题')
    check('弹层说明行', norm(pg.locator('.rg-lede').inner_text()), '人体解剖学 共 30 道可背题')
    pg.screenshot(path='C:/Temp/rg_01_sheet.png')

    # 深色主题下的弹层观感
    pg.evaluate("() => { app.settings.dark = 1; renderApp(); }")
    pg.wait_for_timeout(300)
    pg.screenshot(path='C:/Temp/rg_02_dark.png')
    pg.evaluate("() => { app.settings.dark = 0; renderApp(); }")
    pg.wait_for_timeout(250)

    # ---------------- 2. 单选章节 / 题型：动态计数与零结果 ----------------
    print('\n[2] 选章节 / 题型：计数联动、零结果')
    tap(pg, 'pq:memCh:3')
    st = state(pg)
    ty = chip_map(pg, 'pq:memTy:')
    check('选第四章 → 4 题', (st['sum'], st['primary']), ('4 题 · 第四章 神经 · 全部题型', '开始背诵 · 4 题'))
    check('题型计数按当前章节联动', [ty['pq:memTy:single']['t'], ty['pq:memTy:multiple']['t'], ty['pq:memTy:judge']['t'],
                                       ty['pq:memTy:fill']['t'], ty['pq:memTy:short']['t'], ty['pq:memTy:essay']['t']],
          ['单选题 0', '多选题 0', '判断题 0', '填空题 0', '简答题 2', '综合大题 2'])
    check('章节「全部」取消高亮、第四章高亮', [chip_map(pg, 'pq:memCh:')['pq:memCh:all']['on'],
                                              chip_map(pg, 'pq:memCh:')['pq:memCh:3']['on']], [False, True])

    tap(pg, 'pq:memTy:single')
    st = state(pg)
    check('第四章 + 单选 → 0 题', (st['sum'], st['sumZero']), ('0 题 · 第四章 神经 · 单选题，没有符合条件的题目', True))
    check('零结果：主按钮禁用且无「继续上次」', (st['primary'], st['primaryDisabled'], st['resumeBtn']), ('没有可背诵的题目', True, ''))
    pg.screenshot(path='C:/Temp/rg_03_zero.png')

    tap(pg, 'pq:memTy:single')          # 取消单选 → 回到 4 题
    check('取消单选恢复 4 题', state(pg)['sum'], '4 题 · 第四章 神经 · 全部题型')
    tap(pg, 'pq:memTy:short')
    st = state(pg)
    check('第四章 + 简答 → 2 题', (st['sum'], st['primary']), ('2 题 · 第四章 神经 · 简答题', '开始背诵 · 2 题'))

    tap(pg, 'pq:memCh:3')               # 取消第四章 → 章节回到全部，题型仍是简答
    st = state(pg)
    ch = chip_map(pg, 'pq:memCh:')
    check('取消第四章 → 章节回全部', (st['sum'], ch['pq:memCh:all']['on'], ch['pq:memCh:3']['on']), ('6 题 · 全部章节 · 简答题', True, False))
    check('章节计数按当前题型联动', [ch['pq:memCh:0']['t'], ch['pq:memCh:1']['t'], ch['pq:memCh:2']['t'], ch['pq:memCh:3']['t']],
          ['第一章 骨学 1', '第二章 关节学 1', '第三章 肌学 2', '第四章 神经 2'])

    tap(pg, 'pq:memCh:0')
    check('再加第一章 → 1 题', state(pg)['sum'], '1 题 · 第一章 骨学 · 简答题')
    tap(pg, 'pq:memCh:0')               # 再点取消
    check('再点第一章取消 → 6 题', state(pg)['sum'], '6 题 · 全部章节 · 简答题')
    tap(pg, 'pq:memTy:all')
    st = state(pg)
    check('题型点「全部」→ 清空题型筛选', (st['sum'], st['primary']), ('30 题 · 全部章节 · 全部题型', '开始背诵 · 30 题'))
    check('两排「全部」重新高亮', [chip_map(pg, 'pq:memCh:')['pq:memCh:all']['on'], chip_map(pg, 'pq:memTy:')['pq:memTy:all']['on']], [True, True])

    # ---------------- 3. 多选章节 + 多选题型 → 开始背诵 ----------------
    print('\n[3] 多选：第一、二章 + 简答、综合 → 开始背诵')
    tap(pg, 'pq:memCh:0')
    tap(pg, 'pq:memCh:1')
    check('多选两章 → 18 题', state(pg)['sum'], '18 题 · 第一章 骨学、第二章 关节学 · 全部题型')
    tap(pg, 'pq:memTy:short')
    tap(pg, 'pq:memTy:essay')
    st = state(pg)
    check('两章 + 简答 + 综合 → 5 题', (st['sum'], st['primary']), ('5 题 · 第一章 骨学、第二章 关节学 · 简答题、综合大题', '开始背诵 · 5 题'))
    check('此时无「继续上次」与替换提示', (st['resumeBtn'], st['note']), ('', ''))
    pg.screenshot(path='C:/Temp/rg_04_picked.png')
    tap(pg, 'pq:memGo', 450)
    st = state(pg)
    check('开始后关闭弹层进入练习', (st['sheet'], st['screen']), ('', 'practice'))
    check('会话为背诵模式、题序只含所选范围', (st['mode'], st['order'], st['pos']),
          ('memory', ['q6', 'q7', 'q8', 'q16', 'q17'], 0))
    check('顶部标题显示「背诵」', st['title'], '背诵')
    check('首题进度与题型章节', (st['posTxt'], '简答题' in st['typeTxt'], '第一章 骨学' in st['typeTxt']), ('1 / 5', True, True))
    pg.screenshot(path='C:/Temp/rg_05_practice.png')

    # ---------------- 4. 背诵中：设置 → 当前范围 → 重新选择 → 继续 ----------------
    print('\n[4] 背诵中改范围：设置里的「当前背诵范围」')
    pg.locator('[data-act="pq:grade:known"]').first.click()
    pg.wait_for_timeout(200)
    pg.locator('[data-act="pq:next"]').first.click()
    pg.wait_for_timeout(300)
    st = state(pg)
    check('背到第 2 题（综合大题）', (st['posTxt'], '综合大题' in st['typeTxt'], '第一章 骨学' in st['typeTxt']), ('2 / 5', True, True))

    pg.locator('[data-act="pq:settings"]').first.click()
    pg.wait_for_timeout(300)
    cur = norm(pg.locator('.sheet .rg-cur').inner_text())
    check('设置弹层显示当前背诵范围', (norm(pg.locator('.sheet-head h3').inner_text()), '第一章 骨学、第二章 关节学 · 简答题、综合大题 · 5 题' in cur, '当前背诵范围' in cur),
          ('练习设置', True, True))
    check('设置里仍保留偏好开关', (pg.locator('.sheet [data-act="pq:setting:autoNext"]').count(), pg.locator('.sheet [data-act="pq:setting:shuffle"]').count()), (1, 1))
    pg.screenshot(path='C:/Temp/rg_06_settings.png')
    tap(pg, 'pq:memPick:bk1', 300)
    st = state(pg)
    ch = chip_map(pg, 'pq:memCh:')
    ty = chip_map(pg, 'pq:memTy:')
    check('重新打开范围弹层并预填当前范围', (st['sheet'], st['sum'], st['primary']),
          ('选择背诵范围', '5 题 · 第一章 骨学、第二章 关节学 · 简答题、综合大题', '继续背诵 · 第 2 / 5 题'))
    check('预填高亮的章节 / 题型', [ch['pq:memCh:0']['on'], ch['pq:memCh:1']['on'], ch['pq:memCh:2']['on'], ch['pq:memCh:all']['on'],
                                     ty['pq:memTy:short']['on'], ty['pq:memTy:essay']['on'], ty['pq:memTy:single']['on'], ty['pq:memTy:all']['on']],
          [True, True, False, False, True, True, False, False])
    pg.screenshot(path='C:/Temp/rg_07_resume.png')
    tap(pg, 'pq:memResume:bk1', 400)
    st = state(pg)
    check('继续背诵：回到原进度第 2 题', (st['sheet'], st['screen'], st['pos'], st['order'], st['posTxt']),
          ('', 'practice', 1, ['q6', 'q7', 'q8', 'q16', 'q17'], '2 / 5'))

    # ---------------- 5. 改范围：提示替换 + 继续上次 ----------------
    print('\n[5] 改范围提示替换，可「继续上次背诵」')
    pg.evaluate("() => navigate('bank', { bankId: 'bk1' })")
    pg.wait_for_timeout(300)
    pg.locator('[data-act="bank:memory:bk1"]').click()
    pg.wait_for_timeout(300)
    st = state(pg)
    check('再次打开默认预填上次范围并可直接继续', (st['sum'], st['primary']), ('5 题 · 第一章 骨学、第二章 关节学 · 简答题、综合大题', '继续背诵 · 第 2 / 5 题'))
    tap(pg, 'pq:memCh:0')               # 去掉第一章 → 只剩第二章 + 简答/综合 = 2 题
    st = state(pg)
    check('改成第二章 → 2 题，主按钮改为开始新背诵', (st['sum'], st['primary']), ('2 题 · 第二章 关节学 · 简答题、综合大题', '开始背诵 · 2 题'))
    check('出现「继续上次背诵」与替换提示', (st['resumeBtn'], '替换上次进度' in st['note'], '第 2 / 5 题' in st['note']),
          ('继续上次背诵（第 2 / 5 题）', True, True))
    pg.screenshot(path='C:/Temp/rg_08_replace.png')
    tap(pg, 'pq:memResume:bk1', 400)
    st = state(pg)
    check('继续上次：保留原来 5 题进度', (st['order'], st['pos'], st['posTxt']), (['q6', 'q7', 'q8', 'q16', 'q17'], 1, '2 / 5'))

    # ---------------- 6. 开始新范围替换旧进度 → 背完 → 再背一轮 ----------------
    print('\n[6] 开始新范围 → 背完 → 再背一轮沿用范围')
    pg.evaluate("() => navigate('bank', { bankId: 'bk1' })")
    pg.wait_for_timeout(300)
    pg.locator('[data-act="bank:memory:bk1"]').click()
    pg.wait_for_timeout(300)
    tap(pg, 'pq:memCh:0')
    tap(pg, 'pq:memGo', 450)
    st = state(pg)
    check('新范围生效：只留第二章简答 / 综合 2 题', (st['mode'], st['order'], st['pos'], st['posTxt'], '第二章 关节学' in st['typeTxt']),
          ('memory', ['q16', 'q17'], 0, '1 / 2', True))
    pg.locator('[data-act="pq:grade:known"]').first.click()
    pg.wait_for_timeout(200)
    pg.locator('[data-act="pq:next"]').first.click()
    pg.wait_for_timeout(300)
    st = state(pg)
    check('第 2 题是综合大题', (st['posTxt'], '综合大题' in st['typeTxt']), ('2 / 2', True))
    pg.locator('[data-act="pq:grade:known"]').first.click()
    pg.wait_for_timeout(200)
    check('最后一题主按钮为「完成本轮」', norm(pg.locator('[data-act="pq:finishPractice"]').first.inner_text()), '完成本轮')
    pg.locator('[data-act="pq:finishPractice"]').first.click()
    pg.wait_for_timeout(350)
    fin = state(pg)
    score = norm(pg.locator('.sheet .study-score').inner_text())
    check('完成弹层', (fin['sheet'], fin['primary'], '背诵自评不计入客观正确率' in score, '2 题' in score),
          ('本轮练习结束', '再背一轮', True, True))
    pg.screenshot(path='C:/Temp/rg_09_finish.png')
    tap(pg, 'pq:again', 450)
    st = state(pg)
    check('再背一轮：仍是背诵模式、同一 2 题、从头开始', (st['sheet'], st['screen'], st['mode'], st['order'], st['pos'], st['posTxt']),
          ('', 'practice', 'memory', ['q16', 'q17'], 0, '1 / 2'))
    check('再背一轮后自评清空', pg.evaluate("() => Object.keys(app.sessions['bk1'].practice.selfGrades).length"), 0)

    # ---------------- 7. 首页：默认背诵 + 筛选后直接背诵 ----------------
    print('\n[7] 首页：默认背诵与章节 / 题型筛选')
    pg.evaluate("() => { app.sessions['bk1'].practice = null; app.settings.mode = 'daily'; markChanged(); navigate('home', {}); }")
    pg.wait_for_timeout(350)
    check('默认顺序练习时首页主按钮', norm(pg.locator('[data-act="home:resume"]').inner_text()), '开始练习')
    pg.evaluate("() => { app.settings.mode = 'memory'; markChanged(); renderApp(); }")
    pg.wait_for_timeout(300)
    check('默认背诵时首页主按钮', norm(pg.locator('[data-act="home:resume"]').inner_text()), '开始背诵')
    pg.evaluate("async () => { await dispatch('home:filterChapter:第四章 神经'); await dispatch('home:filterType:short'); }")
    pg.wait_for_timeout(350)
    check('首页筛选：第四章 / 简答题 → 可练 2 题', norm(pg.locator('.hero-filter-count').inner_text()), '可练 2 题')
    check('筛选后主按钮仍为「开始背诵」', norm(pg.locator('[data-act="home:resume"]').inner_text()), '开始背诵')
    pg.screenshot(path='C:/Temp/rg_10_home.png')
    pg.locator('[data-act="home:resume"]').click()
    pg.wait_for_timeout(450)
    st = state(pg)
    check('首页筛选直接进入背诵：只含第四章简答 2 题', (st['screen'], st['mode'], st['order'], st['pos'], st['title']),
          ('practice', 'memory', ['q26', 'q28'], 0, '背诵'))
    pg.locator('[data-act="pq:settings"]').first.click()
    pg.wait_for_timeout(300)
    check('设置里显示首页筛选来的范围', '第四章 神经 · 简答题 · 2 题' in norm(pg.locator('.sheet .rg-cur').inner_text()),
          True)
    pg.locator('.sheet [data-act="sheet:close"]').first.click()
    pg.wait_for_timeout(250)
    pg.evaluate("() => navigate('bank', { bankId: 'bk1' })")
    pg.wait_for_timeout(300)
    pg.locator('[data-act="bank:memory:bk1"]').click()
    pg.wait_for_timeout(300)
    ch = chip_map(pg, 'pq:memCh:')
    ty = chip_map(pg, 'pq:memTy:')
    st = state(pg)
    check('题库详情再开范围：预填第四章 + 简答，可继续', (ch['pq:memCh:3']['on'], ch['pq:memCh:all']['on'], ty['pq:memTy:short']['on'], ty['pq:memTy:all']['on'], st['primary']),
          (True, False, True, False, '继续背诵 · 第 1 / 2 题'))
    tap(pg, 'sheet:close', 250)

    # ---------------- 8. 首页「继续背诵」不会被默认顺序练习覆盖 ----------------
    print('\n[8] 首页继续背诵（默认模式为顺序练习时）')
    pg.evaluate("async () => { app.settings.mode = 'daily'; markChanged(); await dispatch('home:filterChapter:'); await dispatch('home:filterType:'); navigate('home', {}); }")
    pg.wait_for_timeout(400)
    check('首页主按钮为「继续背诵 · 第 1 题」', norm(pg.locator('[data-act="home:resume"]').inner_text()), '继续背诵 · 第 1 题')
    pg.locator('[data-act="home:resume"]').click()
    pg.wait_for_timeout(450)
    st = state(pg)
    check('点击后回到背诵会话而不是覆盖成顺序练习', (st['screen'], st['mode'], st['order'], st['pos'], st['title']),
          ('practice', 'memory', ['q26', 'q28'], 0, '背诵'))

    # ---------------- 9. 重开页面：范围与进度保留（范围由题序还原） ----------------
    print('\n[9] 刷新重开：范围与进度仍在')
    pg.evaluate("() => { if (typeof flushData === 'function') flushData(); }")
    pg.wait_for_timeout(500)
    store = pg.evaluate("() => __bridge.store")
    check('数据已落到本机文件', len(store) > 2000, True)
    ctx2 = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    ctx2.add_init_script("window.__bridge = " + json.dumps({'store': store, 'writes': 0}) + ";")
    ctx2.add_init_script(BRIDGE)
    pg2 = ctx2.new_page()
    errs2 = []
    pg2.on('pageerror', lambda e: errs2.append(str(e)))
    pg2.goto(PAGE.resolve().as_uri(), wait_until='load')
    ready(pg2)
    pg2.wait_for_timeout(350)
    check('重开后当前题库与进度都在', pg2.evaluate("() => ({bank: app.currentBankId, mode: app.sessions.bk1.practice && app.sessions.bk1.practice.mode, n: app.sessions.bk1.practice && app.sessions.bk1.practice.order.length})"),
          {'bank': 'bk1', 'mode': 'memory', 'n': 2})
    pg2.evaluate("() => navigate('bank', { bankId: 'bk1' })")
    pg2.wait_for_timeout(300)
    pg2.locator('[data-act="bank:memory:bk1"]').click()
    pg2.wait_for_timeout(300)
    ch2 = chip_map(pg2, 'pq:memCh:')
    ty2 = chip_map(pg2, 'pq:memTy:')
    st2 = state(pg2)
    check('重开后范围由题序还原：第四章 + 简答', (ch2['pq:memCh:3']['on'], ty2['pq:memTy:short']['on'], st2['sum'], st2['primary']),
          (True, True, '2 题 · 第四章 神经 · 简答题', '继续背诵 · 第 1 / 2 题'))
    tap(pg2, 'pq:memResume:bk1', 400)
    st2 = state(pg2)
    check('重开后继续背诵', (st2['screen'], st2['mode'], st2['order'], st2['posTxt'], '简答题' in st2['typeTxt']),
          ('practice', 'memory', ['q26', 'q28'], '1 / 2', True))

    # ---------------- 10. 对照：默认顺序练习时筛选 → 开始练习（未受影响） ----------------
    print('\n[10] 对照：默认模式为顺序练习时，首页筛选仍走练习')
    pg2.evaluate("async () => { app.sessions['bk1'].practice = null; app.settings.mode = 'daily'; markChanged(); await dispatch('home:filterChapter:第一章 骨学'); await dispatch('home:filterType:single'); navigate('home', {}); }")
    pg2.wait_for_timeout(400)
    check('筛选第一章 / 单选 → 可练 2 题、按钮「开始练习」', (norm(pg2.locator('.hero-filter-count').inner_text()), norm(pg2.locator('[data-act="home:resume"]').inner_text())), ('可练 2 题', '开始练习'))
    pg2.locator('[data-act="home:resume"]').click()
    pg2.wait_for_timeout(400)
    st2 = state(pg2)
    check('进入顺序练习：第一章单选 2 题', (st2['screen'], st2['mode'], st2['order'], st2['title']), ('practice', 'daily', ['q0', 'q1'], '练习'))
    pg2.locator('[data-act="pq:settings"]').first.click()
    pg2.wait_for_timeout(300)
    check('顺序练习的设置里不出现背诵范围块', pg2.locator('.sheet .rg-cur').count(), 0)
    pg2.locator('.sheet [data-act="sheet:close"]').first.click()
    pg2.wait_for_timeout(200)
    # 进行中的顺序练习会被背诵提示替换
    pg2.evaluate("() => navigate('bank', { bankId: 'bk1' })")
    pg2.wait_for_timeout(300)
    pg2.locator('[data-act="bank:memory:bk1"]').click()
    pg2.wait_for_timeout(300)
    st2 = state(pg2)
    check('已有顺序练习进行中：打开范围时提示会替换', ('替换当前进行中的练习' in st2['note'], '第 1 / 2 题' in st2['note'], st2['primary']), (True, True, '开始背诵 · 30 题'))
    tap(pg2, 'sheet:close', 250)

    # ---------------- 11. 单一章节 + 单一题型：不出两排磁贴 ----------------
    print('\n[11] 单一章节 + 单一题型题库')
    pg2.evaluate("""() => {
      app.banks.push({ id: 'bk2', name: '内科小测', fileName: '内科小测.txt', sourceAssetIds: [], createdAt: Date.now(), updatedAt: Date.now(),
        questions: [0, 1, 2].map(i => ({ id: 'b2-' + i, bankId: 'bk2', type: 'short', stem: '简答题 ' + (i + 1), options: [], answer: '参考答案', analysis: '', chapter: '第一章 总论', tags: [], imageIds: [], ready: true, revision: 1 })) });
      app.sessions['bk2'] = { practice: null, exam: null };
      openStudyRange('bk2');
    }""")
    pg2.wait_for_timeout(300)
    st2 = state(pg2)
    check('不显示章节 / 题型磁贴，显示说明', (pg2.locator('.rg-block').count(), norm(pg2.locator('.rg-empty').inner_text())),
          (0, '这份题库只有一种题型、一个章节，不用再分范围，直接开始就行。'))
    check('仍显示题数与开始按钮', (st2['sum'], st2['primary']), ('3 题 · 全部章节 · 全部题型', '开始背诵 · 3 题'))
    tap(pg2, 'pq:memGo', 400)
    b2 = pg2.evaluate("() => { const s = app.sessions['bk2'].practice || {}; return {screen: ui.screen, mode: s.mode, order: s.order || []}; }")
    check('直接开始背诵 3 题', (b2['screen'], b2['mode'], b2['order']), ('practice', 'memory', ['b2-0', 'b2-1', 'b2-2']))

    print('\n页面错误：ctx1', errs, 'ctx2', errs2)
    check('无脚本错误', (errs, errs2), ([], []))
    b.close()

if failures:
    print('\n失败项：', failures)
    sys.exit(1)
print('\n背诵范围（题型 / 章节）全部通过')
