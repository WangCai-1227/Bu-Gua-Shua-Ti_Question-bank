/* ===== Android 端与小程序同步补丁（微信文件导入除外） ===== */

function normalizeSeedFiles(data) {
  if (!data || !Array.isArray(data.banks)) return data;
  const map = { '大学物理': 'pdf', '数据结构': 'docx', '计算机网络': 'xlsx', '操作系统': 'md' };
  data.banks.forEach((b) => {
    if (b && /^sample-bank-\d+$/.test(b.id) && map[b.name] && typeof b.fileName === 'string' && !/\.[a-z0-9]+$/i.test(b.fileName)) {
      b.fileName = b.fileName + '.' + map[b.name];
    }
  });
  return data;
}

  /* ---------- 关于与反馈（A04 Bento：默认收起，点击展开/收起） ---------- */
  var aboutOpen = false;
  /* 关于信息集中在此处：项目地址、QQ 群号与微信二维码均为真实信息；二维码由 build_web.py 内联 */
  const ABOUT = {
    name: '不挂刷题', version: '1.1.7', tagline: '把资料变成自己的题库',
    intro: '一款面向课程复习的本地题库工具：把 PDF、Word、Excel 等资料整理成可练习、可背诵的题库，学习记录保存在本机。',
    author: '旺财', link: 'github.com/WangCai-1227/Bu-Gua-Shua-Ti_Question-bank', linkFull: 'https://github.com/WangCai-1227/Bu-Gua-Shua-Ti_Question-bank',
    qq: '1141135217', qr: '__ABOUT_QR__'
  };
  function aboutSheetHtml(variant) {
    const qr = `<img src="${ABOUT.qr}" alt="微信二维码">`;
    if (variant === 'about') return `<div class="about-head"><img class="about-logo" src="${v6Assets.logo}" alt=""><div class="about-head-copy"><div class="b">${ABOUT.name}</div><div class="small">版本 ${ABOUT.version} · 本地优先</div></div></div><p class="about-intro">${ABOUT.intro}</p><div class="about-kv"><span class="k">作者</span><span class="v">${ABOUT.author}</span></div><div class="about-kv"><span class="k">项目地址</span><span class="v link">${ABOUT.link}</span>${hButton('set:copyLink', '复制', 'mini-btn')}</div>`;
    if (variant === 'feedback') return `<div class="about-fb"><div class="about-qr">${qr}</div><div class="about-fb-copy"><b class="b">微信二维码</b><p>扫码添加好友，备注「刷题反馈」，会尽快回复。</p></div></div><div class="about-qq"><div class="about-qq-copy"><span class="small">QQ 群号</span><div class="qq-num">${ABOUT.qq}</div></div>${hButton('set:copyQQ', '复制群号', 'mini-btn')}</div>`;
    if (variant === 'link') return `<div class="about-linkbox">${ABOUT.linkFull}</div>${hButton('set:copyLink', '复制项目地址', 'primary about-copy-btn')}`;
    return `<div class="about-qq"><div class="about-qq-copy"><span class="small">QQ 群号</span><div class="qq-num">${ABOUT.qq}</div></div>${hButton('set:copyQQ', '复制群号', 'mini-btn')}</div>`;
  }
  function aboutBlock() {
    const mother = hButton('set:aboutToggle', `<img class="a04-logo" src="${v6Assets.logo}" alt=""><span class="bc"><b class="b">${ABOUT.name}</b><small class="small">v${ABOUT.version} · ${ABOUT.tagline}</small></span><span class="go">关于我们<i class="a04-chev-s">${hIcon('next', 14)}</i></span>`, 'a04-mother' + (aboutOpen ? ' open' : ''));
    if (!aboutOpen) return `<h4>关于与反馈</h4>${mother}`;
    const about = hButton('set:aboutSheet', `<span class="corner">›</span><span class="a04-ic">${hIcon('book', 18)}</span><span class="a04-tile-copy"><b class="b">关于我们</b><small class="small">简介 · 作者 · 版本</small></span>`, 'a04-tile');
    const fb = hButton('set:fbSheet', `<span class="corner">›</span><span class="a04-ic">${hIcon('qr', 18)}</span><span class="a04-tile-copy"><b class="b">建议与反馈</b><small class="small">微信二维码 · 扫码添加</small></span>`, 'a04-tile');
    const link = hButton('set:linkSheet', `<span class="corner">›</span><span class="a04-ic">${hIcon('link', 18)}</span><span class="a04-tile-copy"><b class="b">项目地址</b><small class="small">GitHub · 复制链接</small></span>`, 'a04-tile');
    const qq = hButton('set:qqSheet', `<span class="corner">›</span><span class="a04-ic">${hIcon('chat', 18)}</span><span class="a04-tile-copy"><b class="b">加入 QQ 群</b><small class="small">群号 ${ABOUT.qq}</small></span>`, 'a04-tile');
    return `<h4>关于与反馈</h4>${mother}<div class="a04-grid">${about}${fb}${link}${qq}</div>`;
  }
  /* 与模板复制相同的剪贴板写入，供设置页“关于与反馈”复用 */
  function aboutCopy(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () { fallback(); });
        return;
      }
    } catch (e) {}
    fallback();
    function fallback() {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      } catch (e) {}
    }
  }

(function () {

  /* ---------- 题库页：文件格式标签与配色 ---------- */
  renderLibrary = function () {
    const needle = ui.librarySearch.toLowerCase();
    const banks = app.banks.filter((b) => (b.name + ' ' + b.fileName).toLowerCase().includes(needle));
    const exts = ['PDF', 'DOC', 'DOCX', 'XLS', 'XLSX', 'CSV', 'MD', 'TXT', 'JSON', 'PNG', 'JPG', 'JPEG', 'WEBP'];
    const extOf = (fileName) => {
      const parts = String(fileName || '').split('.');
      const rawExt = parts.length > 1 ? parts.pop().toUpperCase() : '';
      const isExt = exts.indexOf(rawExt) >= 0;
      const ext = isExt ? (rawExt === 'JPEG' ? 'JPG' : rawExt) : '题库';
      return { ext, cls: isExt ? 'ext-' + ext : '' };
    };
    return `<div class="library-page"><header class="library-title"><h1>本地题库</h1>${hButton('lib:search', hIcon('search', 21), 'icon')}</header>${hButton('nav:import', `<i>${hIcon('upload', 24)}</i><span><b>从本地选择文件</b><small>PDF、Word、Excel 与六种题型</small></span>${hIcon('next', 17)}`, 'import-ribbon')}<div class="library-path"><span>${hIcon('folder', 18)} 我的资料 › 全部题库</span></div>${needle ? `<div class="search-note">搜索 ${hEsc(ui.librarySearch)} ${hButton('lib:clear', '清除', 'quiet')}</div>` : ''}<div class="bank-list">${banks.length ? banks.map((b) => {
      const stat = homeStats(b), ext = extOf(b.fileName);
      return `<div class="bank-row">${hButton('lib:open:' + b.id, `<span class="file-icon ${ext.cls}">${ext.ext}</span><span class="bank-copy"><b>${hEsc(b.name)}</b><small>${hEsc(b.fileName)}</small><small>已练 ${stat.done} / ${stat.total} 题${b.questions.some((q) => q.imageIds?.length) ? ' · 含图片' : ''}</small></span>`, 'bank-open')}${hButton('lib:manage:' + b.id, hIcon('more', 20), 'icon')}</div>`;
    }).join('') : hEmpty('还没有题库', '选择一份资料或手动新建题库。')}</div><div class="library-footer"><span>${app.banks.length} 份题库 · ${allQuestions().length} 题</span>${hButton('lib:new', '新建题库', 'quiet')}${hButton('lib:drafts', `草稿 ${app.drafts.length}`, 'quiet')}</div></div>`;
  };

  /* ---------- 设置页：扁平化解耦 + 字号预览 ---------- */
  const FONT_LABELS = ['较小', '标准', '较大', '特大'];
  const MODE_LABELS = { daily: '顺序练习', random: '随机练习', memory: '背诵模式' };
  const pref = (action, icon, title, value = '') => hButton(action, `<i>${hIcon(icon, 20)}</i><b>${title}</b><span>${value}</span>${hIcon('next', 15)}`, 'pref-row');
  renderSettings = function () {
    const s = app.settings;
    return `<div class="settings-page"><h1>设置</h1><h4>外观</h4>${pref('set:palette', 'settings', '主题颜色', paletteColors.map((c, i) => `<em style="background:${c}">${s.theme === i ? '✓' : ''}</em>`).join(''))}${pref('set:dark', 'clock', '夜间模式', ['浅色', '深色', '跟随系统'][s.dark])}${pref('set:font', 'book', '题目字号', FONT_LABELS[s.font] || '标准')}<h4>学习</h4>${pref('set:modePick', 'play', '默认练习方式', MODE_LABELS[s.mode] || '顺序练习')}${pref('set:autoNext', 'next', '答对自动下一题', s.autoNext ? '已开' : '已关')}${pref('set:shuffle', 'layers', '选项乱序', s.shuffle ? '已开' : '已关')}${pref('set:goal', 'clock', '每日目标', s.goal + ' 题')}${pref('set:review', 'check', '错题复习', '每次 ' + s.reviewLimit + ' 题')}<h4>数据与帮助</h4>${pref('nav:backup', 'restore', '备份与恢复', app.updatedAt > app.backupAt ? '有更新待备份' : '已备份')}${pref('nav:ai', 'spark', 'AI 辅助', typeof aiStatus === 'function' ? aiStatus() : '按需配置')}${pref('nav:tutorial', 'help', '使用帮助')}${aboutBlock()}<div class="privacy">${hIcon('lock', 13)} 学习记录留在本机，请定期备份</div></div>`;
  };
  settingsAction = function (cmd, value) {
    const s = app.settings;
    if (cmd === 'aboutToggle') { aboutOpen = !aboutOpen; renderApp(); return true; }
    if (cmd === 'aboutSheet') { openSheet('关于我们', aboutSheetHtml('about')); return true; }
    if (cmd === 'fbSheet') { openSheet('建议与反馈', aboutSheetHtml('feedback')); return true; }
    if (cmd === 'linkSheet') { openSheet('项目地址', aboutSheetHtml('link')); return true; }
    if (cmd === 'qqSheet') { openSheet('QQ 群', aboutSheetHtml('qq')); return true; }
    if (cmd === 'copyLink') { aboutCopy(ABOUT.linkFull); showToast('项目地址已复制'); return true; }
    if (cmd === 'copyQQ') { aboutCopy(ABOUT.qq); showToast('QQ 群号已复制'); return true; }
    if (cmd === 'palette') { openSheet('主题配色', ['海岸蓝', '原野绿', '鸢尾紫'].map((t, i) => hButton('set:theme:' + i, `<em style="background:${paletteColors[i]};width:15px;height:15px;border-radius:50%"></em>${t}${s.theme === i ? ' ✓' : ''}`, 'sheet-row')).join('')); return true; }
    if (cmd === 'dark') { openSheet('夜间模式', ['浅色', '深色', '跟随系统'].map((t, i) => hButton('set:darkValue:' + i, t, 'sheet-row')).join('')); return true; }
    if (cmd === 'font') {
      const sizes = [16, 18, 21, 24];
      openSheet('题目字号', FONT_LABELS.map((t, i) => hButton('set:fontValue:' + i, `<span class="font-name">${t}</span><span class="font-preview" style="font-size:${sizes[i]}px">题目预览</span><span class="sheet-check">${s.font === i ? '✓' : ''}</span>`, 'font-row')).join(''));
      return true;
    }
    if (cmd === 'review') { openSheet('每次错题复习量', [5, 10, 15, 20, 30].map((n) => hButton('set:reviewValue:' + n, n + ' 题', 'sheet-row')).join('')); return true; }
    if (cmd === 'modePick') { openSheet('默认练习方式', ['daily', 'random', 'memory'].map((m) => hButton('set:mode:' + m, MODE_LABELS[m] + (s.mode === m ? ' ✓' : ''), 'sheet-row')).join('')); return true; }
    if (cmd === 'goal') { openSheet('每日目标', [10, 20, 30, 50, 100].map((n) => hButton('set:goalValue:' + n, n + ' 题', 'sheet-row')).join('')); return true; }
    if (cmd === 'practice') { openSheet('练习偏好', pref('set:modePick', 'play', '默认练习方式', MODE_LABELS[s.mode]) + pref('set:autoNext', 'next', '答对自动下一题', s.autoNext ? '已开' : '已关') + pref('set:shuffle', 'layers', '选项乱序', s.shuffle ? '已开' : '已关') + pref('set:goal', 'clock', '每日目标', s.goal + ' 题')); return true; }
    const mapping = { theme: 'theme', darkValue: 'dark', fontValue: 'font', reviewValue: 'reviewLimit', goalValue: 'goal' };
    if (cmd in mapping) s[mapping[cmd]] = +value;
    else if (cmd === 'mode' && ['daily', 'random', 'memory'].indexOf(value) >= 0) s.mode = value;
    else if (cmd === 'autoNext' || cmd === 'shuffle') { s[cmd] = !s[cmd]; markChanged(); renderApp(); showToast(cmd === 'autoNext' ? (s.autoNext ? '答对自动下一题已开启' : '答对自动下一题已关闭') : (s.shuffle ? '选项乱序已开启' : '选项乱序已关闭')); return true; }
    else return false;
    markChanged(); closeSheet(); renderApp(); return true;
  };

  /* ---------- 刷题页：无顶部标题、底部设置/答题卡、紧凑自适应 ---------- */
  renderPractice = function () {
    const s = activeStudySession(), q = studyCurrent(s), bank = bankById(activeStudyBankId());
    if (!s || !q) return `<div class="v5-page study-empty">${hEmpty('这轮练习已经结束', '可回到题库开始新一轮，或查看错题与收藏。')}${hButton('pq:library', '返回题库', 'primary')}</div>`;
    if (s.mode === 'exam' && s.deadline <= Date.now()) { setTimeout(() => finishStudyExam(s.bankId, true), 0); return `<div class="v5-page">${hEmpty('考试时间已到', '正在根据已保存作答结算试卷。')}</div>`; }
    const r = studyRecord(q), revealed = studyRevealed(q, s), subjective = !studyObjective(q), last = s.pos === s.order.length - 1;
    const primary = s.mode === 'exam' ? hButton(last ? 'pq:handin' : 'pq:next', last ? '检查并交卷' : '保存并下一题', 'primary') : s.mode === 'memory' ? hButton(last ? 'pq:finishPractice' : 'pq:next', last ? '完成本轮' : '下一题', 'primary') : !revealed ? hButton('pq:submit', subjective ? '保存作答并对照' : '提交答案', 'primary') : hButton(last ? 'pq:finishPractice' : 'pq:next', last ? '完成本轮' : '下一题', 'primary');
    const baseFont = [17, 19, 22, 25][app.settings.font] || 19;
    const optCount = ['single', 'multiple', 'judge'].indexOf(q.type) >= 0 ? (q.options || []).length : 0;
    const weight = String(q.stem || '').length + optCount * 62 + (q.imageIds || []).length * 150 + (q.type === 'fill' ? (q.answer || []).length * 42 : 0);
    const fit = weight > 620 ? 'tight' : weight > 420 ? 'compact' : '';
    const fontSize = fit === 'tight' ? Math.max(14, baseFont - 3) : fit === 'compact' ? Math.max(15, baseFont - 1) : baseFont;
    const body = `<div class="study-progress-text"><span><b>${String(s.pos + 1).padStart(2, '0')}</b> / ${s.order.length} 题</span>${s.mode === 'exam' ? '<b id="study-timer">' + studyTimerText(s) + '</b>' : '<span>' + (s.mode === 'memory' ? '答案已展开，可直接自评' : '左右滑动切题') + '</span>'}</div><div class="study-progress"><i style="width:${100 * (s.pos + 1) / s.order.length}%"></i></div><div class="study-type">${hTag(studyTypeNames[q.type])}<span>${hEsc(q.chapter || '全部章节')}</span></div><h2 class="study-stem" style="font-size:${fontSize}px">${hRich(q.stem)}</h2>${studyImages(q, s)}${q.type === 'multiple' && s.mode !== 'memory' ? '<p class="study-instruction">本题可选多项，选好后提交。</p>' : ''}${studyAnswerArea(q, s)}${studyReference(q, s)}`;
    return `<div class="study-page"><div class="study-question-body ${fit}">${body}</div><footer class="study-bottom"><div class="study-tools">${hButton('pq:favorite', hIcon('star', 15) + (r.favorite ? ' 已收藏' : ' 收藏'), r.favorite ? 'active' : '')}${hButton('pq:uncertain', hIcon('help', 15) + (r.uncertain ? ' 不确定' : ' 不确定'), r.uncertain ? 'active' : '')}${hButton('pq:note', hIcon('edit', 15) + (r.note ? ' 已记笔记' : ' 笔记'))}${hButton('pq:settings', hIcon('settings', 15) + ' 设置')}${hButton('pq:card', hIcon('grid', 15) + ' 答题卡')}</div>${primary}<div class="study-prev-next">${hButton('pq:prev', '‹ 上一题', s.pos === 0 ? 'disabled' : '')}<span class="study-pos">${s.pos + 1} / ${s.order.length}</span>${hButton(last ? (s.mode === 'exam' ? 'pq:handin' : 'pq:finishPractice') : 'pq:next', last ? '结束 ›' : '下一题 ›', '')}</div></footer></div>`;
  };

  /* ---------- 备份：保存数据包 / 转发数据包 明确分离 ---------- */
  const androidSaveFile = async function (blob, name) {
    const bridge = window.AndroidBridge;
    if (bridge && typeof bridge.saveFileBase64 === 'function') {
      try { const b64 = await blobToBase64(blob); return !!bridge.saveFileBase64(name, b64, blob.type || 'application/json'); } catch (e) { return false; }
    }
    return false;
  };
  const androidShareFile = async function (blob, name) {
    const bridge = window.AndroidBridge;
    if (bridge && typeof bridge.shareFileBase64 === 'function') {
      try { const b64 = await blobToBase64(blob); return !!bridge.shareFileBase64(name, b64, blob.type || 'application/json'); } catch (e) { return false; }
    }
    return false;
  };
  renderBackup = function () {
    return `<div class="v6-backup"><div class="card soft"><b>题库和记录只在当前设备</b><p>${hEsc(backupStats(app))}</p><p class="muted">完整数据包包含题目、图片、源文件、草稿、收藏、错题、笔记、练习进度、考试和设置，不含 API 密钥。</p></div><div class="stack spacer-top">${hButton('pack:download', '保存数据包', 'primary')}${hButton('pack:share', '转发数据包', 'secondary')}${hButton('pack:restore', '从数据包恢复', 'secondary')}</div><p class="muted">${hEsc(backupStatus())}。学习记录保存在本设备，换机或卸载前请先保存数据包。</p></div>`;
  };
  backupAction = async function (action) {
    if (!String(action).startsWith('pack:')) return false;
    const cmd = action.split(':')[1];
    try {
      if (cmd === 'home' || !cmd) { backupPanel('备份与恢复', renderBackup()); return true; }
      if (cmd === 'download') {
        const file = await generateBackup(false);
        const ok = await androidSaveFile(file.blob, file.name);
        if (!ok) { showToast('数据包保存失败，请检查存储空间'); return true; }
        backupPanel('数据包已保存', `<div class="card soft"><b>${hEsc(file.name)}</b><p>${hEsc(backupStats(file.payload.data))}</p></div><p class="muted">文件已保存到手机下载目录（不挂刷题）。需要发送到微信聊天时，请点「转发数据包」。</p>${hButton('pack:share', '转发数据包', 'primary')}${hButton('pack:restore', '测试恢复这份数据包', 'secondary')}${hButton('pack:home', '完成', 'quiet')}`);
        return true;
      }
      if (cmd === 'share') {
        const file = await generateBackup(false);
        closeSheet(); renderApp();
        const ok = await androidShareFile(file.blob, file.name);
        if (ok) showToast('已打开系统转发：' + file.name);
        else showToast('转发未完成，请重试');
        return true;
      }
      if (cmd === 'restore' || cmd === 'restoreFile') { backupReadToken++; backupCandidate = null; initBackupInput(); const input = document.getElementById('backupInput'); if (!input) throw new Error('恢复文件入口尚未初始化'); input.value = ''; input.click(); return true; }
      if (cmd === 'cancelRestore') { backupReadToken++; backupCandidate = null; backupPanel('备份与恢复', renderBackup()); return true; }
      if (cmd === 'confirmRestore') {
        if (backupBusy) return true; if (!backupCandidate) throw new Error('请先选择一份数据包');
        backupBusy = true; const candidate = sanitizeV6Package(backupCandidate); clearTimeout(dataTimer); dataTimer = null; await dataQueue; await writeApp(candidate.data); replaceAppData(candidate.data); backupCandidate = null; backupGenerated = null;
        if (typeof closeSheet === 'function') closeSheet(); if (typeof renderApp === 'function') renderApp(); dataToast('已恢复完整数据包'); return true;
      }
      return false;
    } catch (error) { dataToast(error.message || '操作未完成，现有数据保持不变'); return true; } finally { backupBusy = false; }
  };

  /* ---------- AI：取消题目数量/资料上限 + 核对页改为表单分类多选 ---------- */
  const TASK_NAMES = { both: '核对答案并补缺失解析', answers: '只核对答案', missing: '只补充缺失解析', fillanswer: 'AI 补缺失答案' };
  const TASK_DESCS = { both: '核对参考答案，只给缺失解析的题补充解析', answers: '只核对参考答案，解析保持原样', missing: '只补充缺失解析，参考答案保持原样', fillanswer: '为缺答案的题独立作答并生成参考答案（采纳后才写入题库）' };
  const isReadyQ = (q) => { try { return typeof im6QuestionReady === 'function' ? im6QuestionReady(q) : q.ready !== false; } catch (e) { return q.ready !== false; } };
  const groupQuestions = (bank, key) => {
    const parts = String(key || '').split(':'), kind = parts[0], arg = parts.slice(1).join(':'), qs = bank.questions || [];
    if (kind === 'status') { if (arg === 'all') return qs; if (arg === 'pending') return qs.filter((q) => !isReadyQ(q)); if (arg === 'answer') return qs.filter((q) => typeof ai6NeedsAnswer === 'function' && ai6NeedsAnswer(q)); if (arg === 'noanalysis') return qs.filter((q) => isReadyQ(q) && !String(q.analysis || '').trim()); if (arg === 'complete') return qs.filter((q) => isReadyQ(q) && String(q.analysis || '').trim()); }
    if (kind === 'type') return qs.filter((q) => q.type === arg);
    if (kind === 'chapter') return qs.filter((q) => (q.chapter || '全部章节') === arg);
    return [];
  };
  const auditGroups = (bank) => {
    const ids = ai6Audit.ids || [];
    const make = (key, label) => { const qs = groupQuestions(bank, key), count = qs.length; let selected = 0; qs.forEach((q) => { if (ids.includes(q.id)) selected++; }); return { key, label, count, selected, on: count > 0 && selected === count, partial: selected > 0 && selected < count }; };
    const groups = [];
    const statusItems = [make('status:all', '全部题目'), make('status:answer', '缺答案'), make('status:pending', '缺答案 / 待处理'), make('status:noanalysis', '缺解析'), make('status:complete', '已完整')].filter((x) => x.count > 0);
    if (statusItems.length) groups.push({ key: 'status', title: '按状态', items: statusItems });
    const typeItems = Object.keys(IM6_TYPE_NAMES).map((k) => make('type:' + k, IM6_TYPE_NAMES[k])).filter((x) => x.count > 0);
    if (typeItems.length) groups.push({ key: 'type', title: '按题型', items: typeItems });
    const chapters = [];
    bank.questions.forEach((q) => { const c = q.chapter || '全部章节'; if (chapters.indexOf(c) < 0) chapters.push(c); });
    if (chapters.length > 1) {
      const ordered = chapters.filter((c) => c !== '全部章节').concat(chapters.indexOf('全部章节') >= 0 ? ['全部章节'] : []);
      groups.push({ key: 'chapter', title: '按章节', items: ordered.map((c) => make('chapter:' + c, c)) });
    }
    return groups;
  };
  /* ---------- 核对选题 G26：答题卡矩阵 + 大题卡 + 折叠（三章默认收起） ---------- */
  const MX_TYPES = {
    single: { n: '单选', cls: 'single' }, multiple: { n: '多选', cls: 'multi' }, judge: { n: '判断', cls: 'judge' },
    fill: { n: '填空', cls: 'fill' }, short: { n: '简答', cls: 'short' }, essay: { n: '综合', cls: 'essay' }
  };
  const MX_OBJ_TYPES = ['single', 'multiple', 'judge', 'fill'];
  const MX_CH_COLORS = ['#3b82d6', '#2f9e8f', '#c2557a', '#8a6fd0', '#c98a1c', '#3d7fb8'];
  const MX_IC = {
    single: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/></svg>',
    multi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3.5" y="3.5" width="8" height="8" rx="2"/><rect x="12.5" y="12.5" width="8" height="8" rx="2" fill="currentColor" stroke="none"/></svg>',
    judge: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.2h8.4v2.3H8.1V14H6.3V7.5H3z"/><path d="M13.6 5.2H20v2.2h-4.3v2h3.9v2.1h-3.9V14h-2.1z"/></svg>',
    fill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 8h16M4 16h16" stroke-dasharray="1.5 4.2"/><path d="M12 3v4m0 10v4" opacity=".35"/></svg>',
    short: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5.5h14M5 10.5h14M5 15.5h8"/><path d="M17.5 17.5 20 15l1.2 1.2-2.5 2.5-2 .5z" fill="currentColor" stroke="none"/></svg>',
    essay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M8 8.5h8M8 12h8M8 15.5h5"/></svg>',
    img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4.5 3.5 3.5 2.5-2.5 3.5 3.5"/></svg>',
    all: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.2 2.6 2.6L16.2 9"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 7.5v6m0 3.4v.5"/><circle cx="12" cy="12" r="9"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h7L18 8v12.5H6z"/><path d="M13 3.5V8h5M9 12h6m-6 3.5h4"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 8 4.5-8 4.5-8-4.5z"/><path d="m4 12 8 4.5 8-4.5M4 16.5 12 21l8-4.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>'
  };
  const mxStatus = (q) => {
    let need = false;
    try { need = typeof ai6NeedsAnswer === 'function' && ai6NeedsAnswer(q); } catch (e) { need = false; }
    if (need || !isReadyQ(q)) return { k: 'noAns', t: '缺答案' };
    return String(q.analysis == null ? '' : q.analysis).trim() ? { k: 'ok', t: '已完整' } : { k: 'noAna', t: '缺解析' };
  };
  const mxObjChapters = (bank) => {
    const out = [], map = {};
    (bank.questions || []).forEach((q) => {
      if (MX_OBJ_TYPES.indexOf(q.type) < 0) return;
      const name = q.chapter || '全部章节';
      if (!map[name]) { map[name] = { key: 'ch' + out.length, name, ci: out.length, qs: [] }; out.push(map[name]); }
      map[name].qs.push(q);
    });
    return out;
  };
  const mxList = (bank, key) => {
    const qs = bank.questions || [];
    if (key === 'obj') return qs.filter((q) => MX_OBJ_TYPES.indexOf(q.type) >= 0);
    if (key === 'noans') return qs.filter((q) => mxStatus(q).k === 'noAns');
    if (key === 'noana') return qs.filter((q) => mxStatus(q).k === 'noAna');
    if (key === 'ok') return qs.filter((q) => mxStatus(q).k === 'ok');
    if (key === 'short' || key === 'essay') return qs.filter((q) => q.type === key);
    if (String(key).indexOf('ch') === 0) { const sec = mxObjChapters(bank)[+String(key).slice(2)]; return sec ? sec.qs : []; }
    return [];
  };
  const mxStat = (ids, list) => { let n = 0; list.forEach((q) => { if (ids.indexOf(q.id) >= 0) n++; }); return { n, len: list.length, on: n > 0 && n === list.length, part: n > 0 && n < list.length }; };
  const mxFlat = (q, max) => { const s = String(q && q.stem != null ? q.stem : '').replace(/\s+/g, ' ').trim(); return hEsc(s.length > max ? s.slice(0, max) + '…' : s); };
  const mxAnsLen = (q) => {
    const a = q.answer;
    if (a == null) return 0;
    if (Array.isArray(a)) return a.reduce((n, x) => n + String(x == null ? '' : Array.isArray(x) ? x.join('') : x).trim().length, 0);
    if (typeof a === 'string') return a.trim().length;
    if (typeof a === 'number' || typeof a === 'boolean') return 1;
    return 0;
  };
  const mxParts = (q) => { const m = String(q.stem || '').match(/[（(]\s*[1-9１-９]\s*[）)]/g); return m ? Math.max(1, m.length) : 1; };
  const mxToggleKey = (bank, key) => {
    const ids = ai6Audit.ids || [], list = mxList(bank, key);
    if (!list.length) return;
    const all = list.every((q) => ids.indexOf(q.id) >= 0), set = new Set(ids);
    list.forEach((q) => { if (all) set.delete(q.id); else set.add(q.id); });
    ai6Audit.ids = bank.questions.map((q) => q.id).filter((id) => set.has(id));
  };
  const mxAction = (bank, value) => {
    if (value === 'inv') { const set = new Set(ai6Audit.ids || []); ai6Audit.ids = bank.questions.map((q) => q.id).filter((id) => !set.has(id)); renderApp(); return; }
    mxToggleKey(bank, value); renderApp();
  };
  const mxTile = (bank, ids, key, kcls, icon, label) => {
    const st = mxStat(ids, mxList(bank, key)), cl = st.on ? ' on' : st.part ? ' part' : '';
    return `<button type="button" data-act="ai:mx:${key}" class="mx-tile mx-k-${kcls}${cl}" aria-pressed="${st.on}"><span class="mx-tic">${MX_IC[icon] || ''}</span><span class="mx-ttx">${label}</span><b class="mx-tn">${st.n}/${st.len}</b><i class="mx-tbar" style="width:${st.len ? Math.round(st.n / st.len * 100) : 0}%"></i></button>`;
  };
  const mxPreview = (bank, last) => {
    if (!last) return `<div class="mx-preview ghost"><span class="mx-pico mx-pico-g">${MX_IC.all}</span><div class="mx-pv"><div class="mx-ph mx-ph-g">点任意方格或大题卡看题目</div><div class="mx-ps mx-ps-g">选中后这里显示：题型 · 题号 · 状态 · 题干</div></div></div>`;
    const tm = MX_TYPES[last.type] || { n: last.type || '题目', cls: 'fill' }, n = bank.questions.indexOf(last) + 1, st = mxStatus(last), on = (ai6Audit.ids || []).indexOf(last.id) >= 0;
    let meta = '';
    if (last.type === 'short' || last.type === 'essay') {
      const len = mxAnsLen(last);
      meta = `<span class="mx-tg mx-tg-t">${mxParts(last)} 小问</span>` + (len ? `<span class="mx-tg mx-tg-t">答案 ${len} 字</span>` : '<span class="mx-tg mx-tg-w">空答案</span>') + ((last.imageIds || []).length ? '<span class="mx-tg mx-tg-t">含图</span>' : '');
    } else if (last.type === 'fill') {
      const blanks = (String(last.stem || '').match(/_{2,}/g) || []).length;
      if (blanks) meta = `<span class="mx-tg mx-tg-t">${blanks} 空</span>`;
    }
    return `<div class="mx-preview"><span class="mx-pico ty-${tm.cls}">${MX_IC[tm.cls] || MX_IC.all}</span><div class="mx-pv"><div class="mx-ph"><b>第 ${n} 题 · ${tm.n}</b><span class="mx-tg mx-s-${st.k}">${st.t}</span>${on ? '<span class="mx-tg mx-s-on">已选中</span>' : ''}${meta}</div><div class="mx-ps">${mxFlat(last, 80)}</div></div></div>`;
  };
  const mxRing = (pct) => {
    const size = 42, sw = 4.5, r = (size - sw) / 2, c = 2 * Math.PI * r;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--line)" stroke-width="${sw}" fill="none"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--accent)" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - pct / 100)).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
  };
  const mxPage = (bank, opts) => {
    const ids = ai6Audit.ids || [], fold = ai6Audit.fold || [], total = bank.questions.length, mode = ai6Audit.mode;
    const selN = ids.length, pct = total ? Math.round(selN / total * 100) : 0;
    const tasks = [['both', '核对并补全'], ['answers', '只核对答案'], ['missing', '只补解析'], ['fillanswer', '补缺失答案']];
    const head = `<div class="mx-head"><div class="eyebrow">题库管理 · AI</div><h1>AI 核对与补全</h1><p>${hEsc(bank.name)} · ${total} 道题 · ${aiReady() ? 'AI 已测试' : '发送前需配置并测试 AI'}</p></div>`
      + `<div class="mx-tasks">${tasks.map((t) => `<button type="button" data-act="ai:task:${t[0]}" class="mx-task${mode === t[0] ? ' on' : ''}" aria-pressed="${mode === t[0]}">${t[1]}</button>`).join('')}</div>`
      + `<div class="mx-task-desc">${hEsc(TASK_DESCS[mode] || '')}</div>`;
    const hero = `<div class="mx-hero"><div class="mx-ring">${mxRing(pct)}<div class="mx-ringn"><b>${selN}</b><span>/${total}</span></div></div><div class="mx-htx"><div class="mx-h1">已选 ${selN} 题<small>${pct}%</small></div><div class="mx-h2">点题即选 · 点章节标题展开</div></div><div class="mx-hacts"><button type="button" class="mx-mini" data-act="ai:mx:inv">反选</button><button type="button" class="mx-mini mx-mini-p" data-act="ai:clear">清空</button></div></div>`;
    const batch = `<div class="mx-batch">${mxTile(bank, ids, 'obj', 'obj', 'all', '客观题')}${mxTile(bank, ids, 'noans', 'noans', 'alert', '缺答案')}${mxTile(bank, ids, 'noana', 'noana', 'doc', '缺解析')}${mxTile(bank, ids, 'ok', 'ok', 'layers', '已完整')}</div>`;
    const last = ai6Audit.last ? bank.questions.filter((q) => q.id === ai6Audit.last)[0] : null;
    const pv = mxPreview(bank, last);
    const objHtml = mxObjChapters(bank).map((sec) => {
      const folded = fold.indexOf(sec.key) >= 0, stat = mxStat(ids, sec.qs);
      const dist = { na: 0, nr: 0, ok: 0 };
      sec.qs.forEach((q) => { const k = mxStatus(q).k; if (k === 'noAns') dist.na++; else if (k === 'noAna') dist.nr++; else dist.ok++; });
      const bar = `<span class="mx-odist" title="缺答案 ${dist.na} · 缺解析 ${dist.nr} · 已完整 ${dist.ok}">${dist.na ? `<i style="flex:${dist.na};background:#c97d1c"></i>` : ''}${dist.nr ? `<i style="flex:${dist.nr};background:#bf525b"></i>` : ''}${dist.ok ? `<i style="flex:${dist.ok};background:#2b8a6e"></i>` : ''}</span>`;
      const cells = sec.qs.map((q) => {
        const n = bank.questions.indexOf(q) + 1, tm = MX_TYPES[q.type] || { n: q.type, cls: 'fill' }, on = ids.indexOf(q.id) >= 0, st = mxStatus(q);
        return `<button type="button" data-act="ai:toggle:${hEsc(q.id)}" class="mx-cell ty-${tm.cls}${on ? ' on' : ''}" aria-pressed="${on}" title="第 ${n} 题 · ${tm.n} · ${st.t}">${n}</button>`;
      }).join('');
      return `<div class="mx-sec${folded ? ' folded' : ''}"><div class="mx-och${folded ? ' folded' : ''}"><button type="button" class="mx-ochmain" data-act="ai:fold:${sec.key}" aria-expanded="${!folded}"><span class="mx-chev">${MX_IC.chev}</span><span class="mx-chnum" style="background:${MX_CH_COLORS[sec.ci % MX_CH_COLORS.length]}">${String(sec.ci + 1).padStart(2, '0')}</span><span class="mx-chname">${hEsc(sec.name)}</span>${bar}<span class="mx-ocnt">${stat.n}/${stat.len}</span></button><button type="button" class="mx-ochbtn${stat.on ? ' on' : stat.part ? ' part' : ''}" data-act="ai:mx:${sec.key}">${stat.on ? '取消整章' : stat.part ? '补选整章' : '整章'}</button></div><div class="mx-omat">${cells}</div></div>`;
    }).join('');
    const bigs = bank.questions.filter((q) => q.type === 'short' || q.type === 'essay');
    let bigHtml = '';
    if (bigs.length) {
      const bf = fold.indexOf('big') >= 0, types = ['short', 'essay'].filter((t) => bigs.some((q) => q.type === t));
      const btypes = types.map((t) => mxTile(bank, ids, t, t, t, t === 'short' ? '简答题' : '综合大题')).join('');
      const cards = bigs.map((q) => {
        const n = bank.questions.indexOf(q) + 1, tm = MX_TYPES[q.type] || { n: q.type, cls: 'essay' }, on = ids.indexOf(q.id) >= 0, st = mxStatus(q);
        const len = mxAnsLen(q), p = len ? Math.min(100, Math.round(len / 360 * 100)) : 0, img = (q.imageIds || []).length > 0;
        return `<button type="button" data-act="ai:toggle:${hEsc(q.id)}" class="mx-big ty-${tm.cls} s-${st.k}${on ? ' on' : ''}" aria-pressed="${on}"><span class="mx-bic">${MX_IC[tm.cls] || MX_IC.essay}</span><span class="mx-bm"><span class="mx-bh"><b>${n}</b><span class="mx-sdot"></span><span class="mx-stx">${st.t}</span><span class="mx-qtag">${tm.n}</span><span class="mx-qtag">${mxParts(q)} 问</span>${img ? `<span class="mx-bimg">${MX_IC.img}</span>` : ''}</span><span class="mx-bs">${mxFlat(q, 60)}</span><span class="mx-bbar"><i style="width:${p}%"></i></span></span><span class="mx-ck">${MX_IC.check}</span></button>`;
      }).join('');
      const bsel = mxStat(ids, bigs).n;
      bigHtml = `<div class="mx-bigzone${bf ? ' folded' : ''}"><button type="button" class="mx-subfold${bf ? ' folded' : ''}" data-act="ai:fold:big" aria-expanded="${!bf}"><span class="mx-chev">${MX_IC.chev}</span><span class="mx-sl">大题（简答 · 综合）</span><span class="mx-sr">${bf ? '已选 ' + bsel + '/' + bigs.length + ' · 点开' : '共 ' + bigs.length + ' 题 · 点卡即选'}</span></button><div class="mx-bigtypes${types.length === 1 ? ' one' : ''}">${btypes}</div><div class="mx-biglist">${cards}</div></div>`;
    }
    const ctaLabel = opts.isFill ? ('为缺答案题目生成答案（' + opts.effective + ' 题）') : (opts.effective ? ('核对 ' + opts.effective + ' 题 · ' + Math.ceil(opts.effective / 4) + ' 段') : '请先点选题目');
    const warn = (ai6Audit.warning ? `<div class="demo-note">${hEsc(ai6Audit.warning)}</div>` : '') + (ai6Audit.error ? `<div class="state-error">${hEsc(ai6Audit.error)}</div>` : '');
    return head + hero + batch + pv + `<div class="mx-objzone">${objHtml}</div>` + bigHtml + warn + `<div class="mx-foot"><button type="button" class="mx-cta${opts.effective ? '' : ' off'}" data-act="ai:auditConfirm">${MX_IC.bolt}${ctaLabel}</button></div>`;
  };

  startAIAudit = function (bankId) {
    cancelAIWork();
    const bank = bankById(bankId);
    if (!bank) return showToast('这份题库已不存在');
    ai6Audit = { bankId, mode: 'both', ids: bank.questions.map((q) => q.id), items: [], busy: false, error: '', warning: '', progress: null, last: '', fold: mxObjChapters(bank).map((s) => s.key) };
    navigate('aiAudit', { bankId });
  };
  renderAIAudit = function () {
    const bank = ai6AuditBank();
    if (!bank) return `<div class="v5-page">${hEmpty('题库已不存在', '请返回题库重新选择')}</div>`;
    if (!ai6Audit.bankId) ai6Audit.bankId = bank.id;
    let host = '';
    try { host = new URL(ai6Session.baseUrl).host; } catch (e) { host = ai6Session.baseUrl || ''; }
    const modelInfo = (ai6Session.model || '未配置模型') + (host ? ' · ' + host : '');
    const selectedQs = bank.questions.filter((q) => (ai6Audit.ids || []).includes(q.id));
    const effective = (ai6Audit.mode === 'fillanswer' ? selectedQs.filter((q) => typeof ai6NeedsAnswer === 'function' && ai6NeedsAnswer(q)) : selectedQs).length;
    const isFill = ai6Audit.mode === 'fillanswer';
    let body = '';
    if (ai6Audit.busy) {
      const pr = ai6Audit.progress;
      body = `<div class="im6-busy">${pr ? `<div class="ai-prog"><div class="ai-prog-top"><b>已返回 ${pr.parsed} / ${pr.total} 题</b><span class="ai-prog-badge${pr.issues ? ' warn' : ''}">异常 ${pr.issues} 项</span></div><div class="ai-prog-track"><i style="width:${pr.percent}%"></i></div><div class="ai-prog-foot"><span>${hEsc(pr.hint || pr.label || '正在处理…')}</span><span>${pr.percent}%</span></div></div>` : '<i></i>'}<h2>${isFill ? '正在为缺答案题目生成答案' : '正在核对所选题目'}</h2><p>${isFill ? '仅发送所选范围中缺答案的题目，生成建议后由你确认才写入。' : '只发送你选择的内容，原题暂不改变。'}</p>${hButton('ai:cancel', '取消本次操作', 'outline')}</div>`;
    } else if (ai6Audit.items.length) {
      body = `<div class="card soft"><b>${ai6Audit.items.length} 条候选建议</b><p>未采纳内容不改变原题。一次采纳全部建议同样需要你确认。</p></div>${ai6Audit.warning ? `<div class="demo-note">${hEsc(ai6Audit.warning)}</div>` : ''}${hButton('ai:adoptAll', '一键采纳所有有效建议', 'primary')}<div class="stack im6-caption">${ai6Audit.items.map((it, i) => { const q = findQuestion(it.id); return `<article class="ai6-card"><div class="row between">${hTag(IM6_TYPE_NAMES[q?.type] || '题目')}<small>${it.accepted ? '已采纳' : '待确认'}</small></div><h3>${hRich(q?.stem || '原题已删除')}</h3><div class="ai6-compare"><div><small>当前答案</small><p>${hRich(ai6Answer(it.original))}</p></div><div><small>建议答案</small><p>${hRich(ai6Answer(it.candidate))}</p></div></div><p class="muted">${hEsc(it.note)}</p>${it.candidate.analysis !== it.original.analysis ? `<div class="card soft"><b>候选解析</b><p>${hRich(it.candidate.analysis)}</p></div>` : ''}${!it.accepted ? hButton('ai:adopt:' + i, '核实后采纳这题', 'secondary') : ''}</article>`; }).join('')}</div>${hButton('ai:auditReset', '重新选择任务与范围', 'outline')}`;
    } else {
      body = mxPage(bank, { isFill, effective });
    }
    if (!ai6Audit.busy && !ai6Audit.items.length) return `<div class="v5-page ai-mx-page">${body}</div>`;
    return `<div class="v5-page"><div class="page-head"><div class="eyebrow">题库管理 · AI</div><h1>AI 核对与补全</h1><p>${hEsc(TASK_NAMES[ai6Audit.mode] || '')}</p></div>${body}</div>`;
  };
  const toggleAuditGroup = (key) => {
    const bank = ai6AuditBank(); if (!bank) return;
    const groupIds = groupQuestions(bank, key).map((q) => q.id);
    if (!groupIds.length) return;
    const cur = ai6Audit.ids || [];
    const allSelected = groupIds.every((id) => cur.includes(id));
    let next = allSelected ? cur.filter((id) => !groupIds.includes(id)) : cur.concat(groupIds.filter((id) => !cur.includes(id)));
    const set = new Set(next);
    ai6Audit.ids = bank.questions.map((q) => q.id).filter((id) => set.has(id));
    renderApp();
  };
  beginAIImport = function () {
    const s = importCtx;
    if (!s.fileName) return showToast('请先选择资料');
    if (!aiReady()) return ai6ConfigGate('import');
    const assets = ai6ImportAssets();
    if (s.kind === 'draft' && !s.raw.trim()) {
      const source = s.sourceAssetIds.find((id) => app.assets[id]?.mime === 'application/pdf');
      return openSheet('继续处理已保存草稿', `<p class="muted">题目与配图已经保存。${source ? '可重新读取保留的 PDF 再继续 AI 整理。' : '可手动修正，或重新选择原文件做 AI 整理。'}</p>${source ? hButton('ai:reloadSource', '重新读取原 PDF', 'primary') : hButton('im:pick', '选择原资料', 'primary')}${hButton('im:issues:0', '手动处理草稿', 'secondary')}`);
    }
    if (assets.length && !ai6Session.vision) return openSheet('资料包含图片或含图原页', `<p class="muted">请配置支持图片输入的模型。也可明确选择只整理文字，原图仍保留，图文关系需自行核对。</p>${hButton('ai:settings', '修改模型配置', 'primary')}${s.raw.trim() ? hButton('ai:importText', '仅整理文字，图片不参与识别', 'secondary') : ''}`);
    if ((s.kind === 'pdf' && (s.visionTotal || 0) > 48) || (s.kind !== 'pdf' && assets.length > 12)) return openSheet('含图页面较多', `<p class="muted">仅含文字的页面不受影响；PDF 会按页分批发给模型识别（每批最多 10 张原页图），不会截断后发送。单份资料含图页超过 48 页时请先按章节拆分。</p>${hButton('im:pick', '选择拆分后的资料', 'primary')}${s.raw.trim() ? hButton('ai:importText', '仅整理文字，图片暂不识别', 'secondary') : ''}`);
    return ai6ConfirmImport(false);
  };
  ai6ConfirmAudit = function () {
    const bank = ai6AuditBank();
    if (!bank) return;
    if (!ai6Audit.ids.length) return showToast('请至少选择一道题');
    if (!aiReady()) return ai6ConfigGate('audit:' + bank.id);
    ai6AuditRun();
  };
  aiAction = function (action) {
    if (!action.startsWith('ai:')) return false;
    const rest = action.split(':'); const cmd = rest[1]; const value = rest.slice(2).join(':');
    if (cmd === 'settings') { closeSheet(); navigate('ai'); return true; }
    if (cmd === 'save') { try { ai6ReadConfig(); ai6ClearSaved(); ai6Session.tested = false; ai6Session.testedIdentity = ''; ai6Notice = '已设为仅本次使用：关闭 App 后配置不会保留。'; renderApp(); showToast('仅本次使用，不会保存'); } catch (e) { showToast(e.message); } return true; }
    if (cmd === 'forget') { ai6ClearSaved(); Object.assign(ai6Session, { baseUrl: AI6_DEFAULT_URL, model: '', key: '', vision: false, tested: false, testedIdentity: '', testedAt: 0 }); ai6Notice = '已清除本机保存的配置。'; renderApp(); showToast('已清除保存的配置'); return true; }
    if (cmd === 'test') return ai6Test().then(() => true);
    if (cmd === 'continue') { if (ai6Pending === 'import') { navigate('import', {}, { importPrepared: true }); beginAIImport(); } else if (ai6Pending === 'importfill') { const d = im6Draft(); if (d) { if (ui.screen !== 'import') navigate('import', {}, { importPrepared: true }); ai6FillDraft(d, 'import'); } } else if (ai6Pending.startsWith('draftfill:')) { const did = ai6Pending.slice(10), d = app.drafts.find((x) => x.id === did); if (d) { if (ui.screen !== 'questions' || ui.params.draftId !== did) navigate('questions', { draftId: did }, { force: true }); ai6FillDraft(d, 'draft'); } } else if (ai6Pending.startsWith('audit:')) startAIAudit(ai6Pending.split(':')[1]); return true; }
    if (cmd === 'cancel') { const hadFill = !!(ai6Fill && ai6Fill.busy); if (ai6Audit.busy) ai6Audit.warning = '已取消本次操作，原题没有变化。'; cancelAIWork(); ai6Progress = null; if (importCtx.step === 'working') importCtx.step = 'selected'; closeSheet(); renderApp(); showToast(hadFill ? '已取消补答案，内容未改变' : '已取消，原数据保持不变'); return true; }
    if (cmd === 'importText') { ai6ConfirmImport(true); return true; }
    if (cmd === 'importRun') return ai6ImportRun().then(() => true);
    if (cmd === 'reloadSource') { const id = importCtx.sourceAssetIds.find((id) => app.assets[id]?.mime === 'application/pdf'); if (id) { const data = assetUrl(id), binary = atob(data.split(',')[1]), bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0)), file = new File([bytes], importCtx.fileName, { type: 'application/pdf' }); closeSheet(); return im6ChooseFile(file).then(() => { beginAIImport(); return true; }); } return true; }
    if (cmd === 'task') { if (['both', 'answers', 'missing', 'fillanswer'].includes(value)) { const st = ai6Audit; st.mode = value; st.items = []; st.error = ''; st.warning = ''; if (value === 'fillanswer') { const bank = ai6AuditBank(); if (bank) { const need = bank.questions.filter((q) => typeof ai6NeedsAnswer === 'function' && ai6NeedsAnswer(q)).map((q) => q.id); if (need.length && !(st.ids || []).some((id) => need.includes(id))) st.ids = need; } } renderApp(); } return true; }
    if (cmd === 'group') { toggleAuditGroup(value); return true; }
    if (cmd === 'fold') { const f = ai6Audit.fold || (ai6Audit.fold = []); const i = f.indexOf(value); if (i >= 0) f.splice(i, 1); else f.push(value); renderApp(); return true; }
    if (cmd === 'mx') { const bank = ai6AuditBank(); if (bank) mxAction(bank, value); return true; }
    if (cmd === 'selectAll') { const bank = ai6AuditBank(); if (bank) { ai6Audit.ids = bank.questions.map((q) => q.id); renderApp(); } return true; }
    if (cmd === 'clear') { ai6Audit.ids = []; renderApp(); return true; }
    if (cmd === 'toggle') { const i = ai6Audit.ids.indexOf(value); if (i >= 0) ai6Audit.ids.splice(i, 1); else ai6Audit.ids.push(value); ai6Audit.last = value; renderApp(); return true; }
    if (cmd === 'auditConfirm') { ai6ConfirmAudit(); return true; }
    if (cmd === 'auditRun') return ai6AuditRun().then(() => true);
    if (cmd === 'auditReset') { ai6Audit.items = []; renderApp(); return true; }
    if (cmd === 'adopt') { if (ai6Adopt(+value)) showToast('已采纳这题'); renderApp(); return true; }
    if (cmd === 'adoptAll') { const count = ai6Audit.items.reduce((sum, _, i) => sum + (ai6Adopt(i) ? 1 : 0), 0); renderApp(); showToast('已采纳 ' + count + ' 条有效建议'); return true; }
    return true;
  };
})();

/* ---------- ViewPager 式左右翻页：当前页与相邻页同时跟手可见 ---------- */
(function () {
  const EASE = 'cubic-bezier(.22,.61,.36,1)';
  const SCREENS = ['home', 'library', 'settings'];
  const w = () => window.innerWidth || 390;
  let busy = false, g = null, suppressAt = 0;
  document.addEventListener('click', function (e) {
    if (Date.now() - suppressAt < 320 && e.target && e.target.closest && e.target.closest('[data-act]')) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    }
  }, true);

  function resetEl(el) {
    if (!el) return;
    el.style.transition = ''; el.style.transform = '';
    el.style.position = ''; el.style.zIndex = ''; el.style.background = ''; el.style.willChange = '';
  }
  function removePeek(s) {
    if (s && s.peek && s.peek.parentNode) s.peek.parentNode.removeChild(s.peek);
    if (s) s.peek = null;
  }
  function placePeek(peek, refEl) {
    peek.style.position = 'absolute';
    peek.style.left = (refEl.offsetLeft || 0) + 'px';
    peek.style.top = (refEl.offsetTop || 0) + 'px';
    peek.style.setProperty('width', (refEl.offsetWidth || w()) + 'px', 'important');
    peek.style.setProperty('height', (refEl.offsetHeight || 0) + 'px', 'important');
    peek.style.margin = '0';
    peek.style.boxSizing = 'border-box';
    peek.style.zIndex = '1';
    peek.style.pointerEvents = 'none';
    peek.style.background = 'var(--surface)';
    peek.style.overflowY = 'auto';
    peek.style.overflowX = 'hidden';
    peek.style.transition = 'none';
    peek.style.willChange = 'transform';
  }
  /* 生成主页面相邻页（首页/题库/设置）的完整视图 DOM */
  function buildMainPeek(screen, refEl) {
    const oldScreen = ui.screen, oldParams = ui.params;
    let html = '';
    try { ui.screen = screen; ui.params = {}; html = contentForScreen(); }
    finally { ui.screen = oldScreen; ui.params = oldParams; }
    const peek = document.createElement('div');
    peek.className = 'screen-content main-screen screen-peek';
    peek.innerHTML = html;
    placePeek(peek, refEl);
    return peek;
  }
  /* 生成刷题页相邻题的题目区 DOM（不改变当前进度） */
  function buildPracticePeek(refEl, dir) {
    const s = activeStudySession();
    if (!s || !s.order || !s.order.length) return null;
    const np = s.pos + dir;
    if (np < 0 || np >= s.order.length) return null;
    const oldPos = s.pos;
    let html = '';
    try { s.pos = np; html = renderPractice(); } finally { s.pos = oldPos; }
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const nb = tmp.querySelector('.study-question-body');
    if (!nb) return null;
    const peek = document.createElement('div');
    peek.className = nb.className + ' pq-peek';
    peek.innerHTML = nb.innerHTML;
    placePeek(peek, refEl);
    return peek;
  }

  document.addEventListener('touchstart', function (e) {
    if (busy || !e.touches || e.touches.length !== 1 || typeof ui === 'undefined') return;
    const t = e.touches[0], target = e.target;
    if (!target || !target.closest) return;
    if (target.closest('.study-bottom, .sheet, input, textarea, .type-filter')) return;
    if (ui.screen === 'practice' && target.closest('.study-question-body')) {
      if (ui.sheet) return;
      const s = typeof activeStudySession === 'function' ? activeStudySession() : null;
      if (!s || !s.order || !s.order.length) return;
      g = { mode: 'practice', x: t.clientX, y: t.clientY, dx: 0, decided: false, active: false, el: target.closest('.study-question-body'), canNext: s.pos < s.order.length - 1, canPrev: s.pos > 0, peek: null, base: 0 };
      return;
    }
    if (['home', 'library', 'settings'].indexOf(ui.screen) >= 0 && target.closest('.screen-content.main-screen')) {
      if (ui.sheet || document.querySelector('.inline-batch-bar')) return;
      g = { mode: 'main', x: t.clientX, y: t.clientY, dx: 0, decided: false, active: false, el: target.closest('.screen-content.main-screen'), idx: ['home', 'library', 'settings'].indexOf(ui.screen), peek: null, base: 0 };
    }
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    const s = g; if (!s || !e.touches || !e.touches[0]) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.decided) {
      if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 8) {
        s.decided = true; s.active = true;
        s.dir = dx < 0 ? 1 : -1;
        if (s.mode === 'main') {
          const ti = s.idx + s.dir;
          s.can = ti >= 0 && ti < SCREENS.length;
          s.target = SCREENS[ti];
          if (s.can) {
            const watch = s.el.parentElement;
            s.peek = buildMainPeek(s.target, s.el);
            if (s.peek) { watch.appendChild(s.peek); s.base = s.dir > 0 ? w() : -w(); }
          }
        } else {
          s.can = s.dir > 0 ? s.canNext : s.canPrev;
          if (s.can) {
            s.peek = buildPracticePeek(s.el, s.dir);
            if (s.peek) { s.el.parentElement.insertBefore(s.peek, s.el); s.base = s.dir > 0 ? w() : -w(); }
          }
        }
        if (s.peek) {
          s.el.style.position = 'relative';
          s.el.style.zIndex = '2';
          s.el.style.background = 'var(--surface)';
          s.el.style.willChange = 'transform';
          s.peek.style.transform = 'translate3d(' + (s.base + dx) + 'px,0,0)';
        }
        suppressAt = Date.now();
      } else if (Math.abs(dy) > Math.abs(dx) * 1.15 && Math.abs(dy) > 8) { s.decided = true; s.active = false; return; }
      else return;
    }
    if (!s.active) return;
    s.dx = dx;
    const eff = s.can ? dx * 0.94 : dx * 0.25;
    s.eff = eff;
    s.el.style.transition = 'none';
    s.el.style.transform = 'translate3d(' + eff + 'px,0,0)';
    if (s.peek) s.peek.style.transform = 'translate3d(' + (s.base + eff) + 'px,0,0)';
  }, { passive: true });

  function finishTouch(e) {
    const s = g; g = null; if (!s || !s.active) return;
    const t = e && e.changedTouches && e.changedTouches[0];
    const dx = t ? t.clientX - s.x : s.dx;
    suppressAt = Date.now();
    if (s.can && s.peek && Math.abs(dx) >= 55) {
      if (s.mode === 'practice') slidePractice(s, s.dir);
      else slideMain(s, s.dir);
    } else {
      s.el.style.transition = 'transform .2s ' + EASE;
      s.el.style.transform = 'translate3d(0,0,0)';
      if (s.peek) {
        s.peek.style.transition = 'transform .2s ' + EASE;
        s.peek.style.transform = 'translate3d(' + s.base + 'px,0,0)';
      }
      setTimeout(function () {
        removePeek(s);
        resetEl(s.el);
      }, 230);
    }
  }
  document.addEventListener('touchend', finishTouch, { passive: true });
  document.addEventListener('touchcancel', finishTouch, { passive: true });

  function slidePractice(s, dir) {
    busy = true;
    const ww = w();
    s.el.style.transition = 'transform .22s ' + EASE;
    s.el.style.transform = 'translate3d(' + (dir > 0 ? -ww : ww) + 'px,0,0)';
    s.peek.style.transition = 'transform .22s ' + EASE;
    s.peek.style.transform = 'translate3d(0,0,0)';
    setTimeout(function () {
      const el = s.el;
      removePeek(s);
      try { if (typeof practiceAction === 'function') practiceAction(dir > 0 ? 'pq:next' : 'pq:prev'); } catch (e) {}
      if (el && el.parentNode) resetEl(el);
      busy = false;
      suppressAt = Date.now();
    }, 225);
  }
  function slideMain(s, dir) {
    busy = true;
    const ww = w();
    s.el.style.transition = 'transform .24s ' + EASE;
    s.el.style.transform = 'translate3d(' + (dir > 0 ? -ww : ww) + 'px,0,0)';
    s.peek.style.transition = 'transform .24s ' + EASE;
    s.peek.style.transform = 'translate3d(0,0,0)';
    setTimeout(function () {
      const el = s.el;
      removePeek(s);
      try { navigate(s.target, {}); } catch (e) {}
      if (el && el.parentNode) resetEl(el);
      busy = false;
      suppressAt = Date.now();
    }, 245);
  }
})();

/* ---------- 导入模板：单列表全展开 → 点击直接下载保存 → 完成页（微信转发 / 查看本地路径） ---------- */
(function () {
  let tplDone = null;

  function templateItems() {
    return [
      { key: 'md', ext: 'MD', cls: 'ext-MD', label: 'Markdown 模板', desc: '通用文本模板，适合手动填写或交给 AI 整理' },
      { key: 'docx', ext: 'DOCX', cls: 'ext-DOCX', label: 'Word 模板', desc: '适合在 Word 中填写，可内嵌图片' },
      { key: 'xlsx', ext: 'XLSX', cls: 'ext-XLSX', label: 'Excel 模板', desc: '适合表格批量填写题型、题干、答案和解析' },
      { key: 'json', ext: 'JSON', cls: 'ext-JSON', label: 'JSON 模板', desc: '适合程序处理或完整保留题目结构' }
    ];
  }
  function buildTemplateAsset(ext) {
    const qs = questionSamples.slice(0, 6).map((q, i) => ({ id: 'template-' + i, bankId: null, type: q.type, stem: q.stem, options: q.options, answer: q.answer, analysis: q.analysis, chapter: q.chapter, tags: q.tags || [], imageIds: [], ready: true, revision: 1 }));
    if (ext === 'md') return { name: '混合题型标准模板.md', mime: 'text/markdown;charset=utf-8', blob: new Blob([mixedMD(qs)], { type: 'text/markdown;charset=utf-8' }) };
    if (ext === 'docx') return { name: '混合题型标准模板.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', blob: docxExport(qs) };
    if (ext === 'xlsx') return { name: '混合题型标准模板.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', blob: xlsxExport(qs) };
    if (ext === 'json') return { name: '混合题型标准模板.json', mime: 'application/json', blob: new Blob([JSON.stringify({ format: 'bugua-bank-v6', questions: qs, assets: {} }, null, 2)], { type: 'application/json' }) };
    return null;
  }
  function renderTemplatePage() {
    const p = ui.params || {};
    if (p.done) {
      const ext = String(p.ext || '').toUpperCase() || 'FILE';
      return `<div class="v5-page template-page"><div class="tpl-done"><div class="tpl-done-icon">${hIcon('check', 32)}</div><h1>模板已下载</h1><p class="muted">文件已保存到本机，可以转发到微信或查看保存路径。</p><div class="tpl-file-card"><span class="file-icon ext-${hEsc(ext)}">${hEsc(ext)}</span><div class="tpl-file-copy"><b>${hEsc(p.fileName || '')}</b><small>已保存到本机</small></div></div><div class="stack tpl-actions">${hButton('template:share', hIcon('chat', 18) + ' 微信转发', 'primary')}${hButton('template:path', hIcon('folder', 17) + ' 查看本地路径', 'secondary')}${hButton('app:back', '返回', 'quiet')}</div></div></div>`;
    }
    const rows = templateItems().map((it) => hButton('template:download:' + it.key, `<span class="file-icon ${it.cls}">${it.ext}</span><span class="tpl-row-copy"><b>${it.label}</b><small>${it.desc}</small></span><span class="tpl-download">${hIcon('download', 17)}<span>下载</span></span>`, 'tpl-row')).join('');
    return `<div class="v5-page template-page"><div class="page-head"><div class="eyebrow">导入题库 · 标准模板</div><h1>选择模板格式</h1><p>六种题型（单选、多选、判断、填空、简答、综合大题）可混合在同一份模板中。点击任一格式会直接下载并保存到本机，完成后可微信转发或查看本地路径。</p></div><div class="tpl-list">${rows}</div><p class="muted tpl-tip">点击任一格式会直接下载并保存到本机，完成后可微信转发或查看本地路径。</p></div>`;
  }
  const __syncContentForScreen = contentForScreen;
  contentForScreen = function () {
    if (ui.screen === 'template') return renderTemplatePage();
    return __syncContentForScreen.apply(this, arguments);
  };
  const __syncScreenTitle = screenTitle;
  screenTitle = function () {
    if (ui.screen === 'template') return '导入模板';
    if (ui.screen === 'practice') { const ss = activeStudySession(); if (ss && ss.mode === 'memory') return '背诵'; }
    return __syncScreenTitle.apply(this, arguments);
  };
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).catch(function () {}); return true; }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); return true;
    } catch (e) { return false; }
  }

  templateAction = async function (cmd, value) {
    if (cmd === 'guide' || cmd === 'rows' || cmd === 'open') { navigate('template', {}); return true; }
    if (cmd === 'download') {
      const ext = String(value || '').toLowerCase();
      const file = buildTemplateAsset(ext);
      if (!file) { showToast('请选择有效的模板格式'); return true; }
      let ok = false, path = '';
      const bridge = window.AndroidBridge;
      if (bridge && typeof bridge.saveFileBase64 === 'function') {
        try {
          const b64 = await blobToBase64(file.blob);
          ok = !!bridge.saveFileBase64(file.name, b64, file.mime);
          path = (typeof bridge.getLastSavedPath === 'function' && bridge.getLastSavedPath()) || ('Download/不挂刷题/' + file.name);
        } catch (e) { ok = false; }
      } else {
        try { downloadBlob(file.blob, file.name); ok = true; path = '浏览器下载目录/' + file.name; } catch (e) { ok = false; }
      }
      if (!ok) { showToast('模板保存失败，请检查存储空间'); return true; }
      tplDone = { ext: ext, name: file.name, mime: file.mime, blob: file.blob, path: path };
      ui.params = { done: true, ext: ext.toUpperCase(), fileName: file.name, path: path };
      renderApp();
      const sc = document.querySelector('.screen-content'); if (sc) sc.scrollTop = 0;
      return true;
    }
    if (cmd === 'share') {
      if (!tplDone) { showToast('请先下载模板'); return true; }
      const bridge = window.AndroidBridge;
      if (bridge && typeof bridge.shareFileBase64 === 'function') {
        try {
          const b64 = await blobToBase64(tplDone.blob);
          const ok = bridge.shareFileBase64(tplDone.name, b64, tplDone.mime);
          showToast(ok ? '已打开系统转发，请选择微信发送' : '转发未完成，请重试');
        } catch (e) { showToast('转发未完成，请重试'); }
      } else {
        try { downloadBlob(tplDone.blob, tplDone.name); showToast('已重新下载文件：' + tplDone.name); } catch (e) { showToast('转发未完成，请重试'); }
      }
      return true;
    }
    if (cmd === 'path') {
      const p = (tplDone && tplDone.path) || (ui.params && ui.params.path) || '';
      if (!p) { showToast('尚未保存模板文件'); return true; }
      openSheet('本地路径', `<div class="card soft"><b>模板已保存到本地</b><p class="tpl-path">${hEsc(p)}</p><p class="muted">可在手机「文件管理 / 下载」中查看；需要发送给好友时请使用「微信转发」。</p></div>${hButton('template:copyPath', '复制路径', 'primary')}${hButton('sheet:close', '返回', 'secondary')}`);
      return true;
    }
    if (cmd === 'copyPath') {
      const p = (tplDone && tplDone.path) || (ui.params && ui.params.path) || '';
      if (!p) return true;
      showToast(copyText(p) ? '本地路径已复制' : '复制失败，请手动选择路径复制');
      return true;
    }
    return false;
  };
})();

/* ---------- 新手教程：蒙版 + 高亮 + 提示框引导 ---------- */
(function () {
  let coach = { active: false, index: 0, steps: [], origin: null };
  function coachSteps() {
    const hasBank = app.banks.some((b) => (b.questions || []).length > 0);
    const steps = [];
    if (hasBank) {
      steps.push({ screen: 'home', selector: '.hero [data-act="home:resume"]', title: '开始或继续练习', copy: '题库已经准备好，点这里就能开始或接着上次的进度练习。' });
      steps.push({ screen: 'home', selector: '.home-dashboard .daily', title: '学习进度一目了然', copy: '今日练习、正确率、错题本和收藏夹都在下方，随时查看。' });
    } else {
      steps.push({ screen: 'home', selector: '.home-empty .btn.primary', title: '导入第一份题库', copy: '选择老师的复习资料，整理成可以练习的题库。' });
    }
    steps.push({ screen: 'home', selector: '.tabbar .btn[data-act="nav:library"]', title: '底部切换入口', copy: '首页、题库、设置三个入口固定在底部，随时切换。' });
    steps.push({ screen: 'library', selector: '.import-ribbon', title: '从本地选择文件', copy: '选择手机里的 PDF、Word、Excel 或图片，整理成可练习的题库。' });
    steps.push({ screen: 'settings', selector: '.pref-row[data-act="set:font"]', title: '调整题目字号', copy: '选择适合自己的字号，刷题时题干和选项会更清楚。' });
    steps.push({ screen: 'settings', selector: '.pref-row[data-act="nav:backup"]', title: '保存与转发数据包', copy: '学习记录只在本机，换机或卸载前记得保存或转发完整数据包。' });
    steps.push({ screen: 'settings', selector: '.pref-row[data-act="nav:ai"]', title: 'AI 辅助按需使用', copy: '标准题库不用配置 AI 也能练习；需要整理非标准资料时再来配置。' });
    return steps;
  }
  function removeLayer() { document.querySelectorAll('.coach-layer').forEach((e) => e.remove()); }
  function finishCoach(completed) {
    if (!coach.active) return;
    const origin = coach.origin;
    coach.active = false;
    removeLayer();
    if (origin && (ui.screen !== origin.screen || JSON.stringify(ui.params || {}) !== JSON.stringify(origin.params || {}))) {
      ui.screen = origin.screen; ui.params = origin.params || {};
    }
    closeSheet(); renderApp();
    if (completed) showToast('教程已完成');
  }
  function drawCoach(el) {
    if (!coach.active) return;
    const step = coach.steps[coach.index];
    const host = document.querySelector('#phonePort .device') || document.getElementById('phonePort');
    if (!host) return;
    removeLayer();
    const winW = window.innerWidth, winH = window.innerHeight;
    const rect = el.getBoundingClientRect();
    const pad = 6;
    const left = Math.max(6, rect.left - pad), top = Math.max(6, rect.top - pad);
    const right = Math.min(winW - 6, rect.right + pad), bottom = Math.min(winH - 6, rect.bottom + pad);
    const width = Math.max(24, right - left), height = Math.max(24, bottom - top);
    const tipW = Math.min(316, winW - 32), tipH = 170;
    let tipLeft = Math.round(Math.min(Math.max(16, rect.left + rect.width / 2 - tipW / 2), winW - 16 - tipW));
    let tipTop;
    if (winH - bottom >= tipH + 24) tipTop = Math.round(bottom + 14);
    else if (top >= tipH + 24) tipTop = Math.round(top - 14 - tipH);
    else { tipTop = Math.round(Math.max(12, (winH - tipH) / 2)); tipLeft = Math.round((winW - tipW) / 2); }
    const last = coach.index === coach.steps.length - 1;
    const layer = document.createElement('div');
    layer.className = 'coach-layer';
    layer.innerHTML = `<div class="coach-block"></div><div class="coach-spot" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px"></div><div class="coach-tip" style="left:${tipLeft}px;top:${tipTop}px;width:${tipW}px"><div class="coach-step">${coach.index + 1} / ${coach.steps.length}</div><div class="coach-title">${hEsc(step.title)}</div><div class="coach-copy">${hEsc(step.copy)}</div><div class="coach-actions"><button class="coach-skip">跳过</button><button class="coach-next">${last ? '完成' : '下一步'}</button></div></div>`;
    host.appendChild(layer);
    const next = () => goStep(coach.index + 1);
    layer.querySelector('.coach-spot').addEventListener('click', next);
    layer.querySelector('.coach-next').addEventListener('click', next);
    layer.querySelector('.coach-skip').addEventListener('click', () => finishCoach(false));
  }
  function showCurrent() {
    if (!coach.active) return;
    const step = coach.steps[coach.index];
    const el = document.querySelector(step.selector);
    if (!el) { setTimeout(showCurrent, 80); return; }
    const sc = el.closest('.screen-content');
    if (sc) {
      const er = el.getBoundingClientRect(), sr = sc.getBoundingClientRect();
      if (er.bottom > sr.bottom - 12 || er.top < sr.top + 12) {
        sc.scrollTop += (er.top - sr.top) - Math.max(12, (sr.height - er.height) / 2);
      }
    }
    setTimeout(() => { if (!coach.active) return; const target = document.querySelector(step.selector); if (target) drawCoach(target); }, 40);
  }
  function goStep(index) {
    if (!coach.active) return;
    if (index >= coach.steps.length) { finishCoach(true); return; }
    coach.index = index;
    const step = coach.steps[index];
    const needRender = ui.screen !== step.screen;
    if (needRender) { ui.screen = step.screen; ui.params = {}; const sc = document.querySelector('.screen-content'); if (sc) sc.scrollTop = 0; closeSheet(); renderApp(); }
    else removeLayer();
    setTimeout(showCurrent, needRender ? 60 : 0);
  }
  window.startCoachTour = function () {
    coach = { active: true, index: 0, steps: coachSteps(), origin: { screen: ui.screen, params: JSON.parse(JSON.stringify(ui.params || {})) } };
    closeSheet();
    goStep(0);
  };
  window.__coachBack = function () { if (coach.active) { finishCoach(false); return true; } return false; };
})();

/* ---------- 题库与题目：内联批量管理、长按删除、题目编辑 + AI 解析导入 ---------- */
(function () {
  let libBatch = false; const libSel = new Set();
  let qBatch = false; const qSel = new Set();
  let pendingBankDel = null, pendingQDel = null, qRemoveId = null;
  let qSearch = '', searchBatch = false, searchSel = new Set(), searchPage = 0, searchRemovePending = null, searchDelPending = null;

  const bankLibFiltered = () => {
    const needle = String(ui.librarySearch || '').toLowerCase();
    return app.banks.filter((b) => (b.name + ' ' + b.fileName).toLowerCase().includes(needle));
  };
  const qScope = () => (typeof editorScope === 'function' ? editorScope(ui.params || {}) : { owner: null, items: [] });
  const issueReady = (q) => (typeof im6QuestionReady === 'function' ? im6QuestionReady(q) : q.ready !== false);
  const issueCtx = (items) => {
    const dup = {}, seen = {};
    (items || []).forEach((q) => {
      const key = (q.type || '') + '::' + String(q.stem || '').trim().replace(/\s+/g, ' ').toLowerCase();
      if (!key) return;
      if (seen[key]) { dup[seen[key]] = true; dup[q.id] = true; } else seen[key] = q.id;
    });
    return { dup };
  };
  const hasIssue = (q, issue, ctx) => {
    const opts = q.options || [];
    const optionOk = opts.length >= 2 && opts.length <= 8 && opts.every((o) => typeof o === 'string' && o.trim());
    if (issue === 'pending') return !issueReady(q);
    if (issue === 'dup') return !!(ctx && ctx.dup && ctx.dup[q.id]);
    if (issue === 'figure') return q.figurePending === true;
    if (issue === 'options') return (q.type === 'single' || q.type === 'multiple') && !optionOk;
    if (issue === 'missing' || issue === 'bad') {
      const a = q.answer;
      const blank = (v) => v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && (v.length === 0 || v.every(blank)));
      if ((q.type === 'short' || q.type === 'essay') && q.emptyAccepted === true) return false;
      if (blank(a)) return issue === 'missing';
      if (issue === 'missing') return false;
      if (q.type === 'single') { if (!optionOk) return false; return !(Number.isInteger(a) && a >= 0 && a < opts.length); }
      if (q.type === 'multiple') { if (!optionOk) return false; return !(Array.isArray(a) && a.length > 0 && new Set(a).size === a.length && a.every((x) => Number.isInteger(x) && x >= 0 && x < opts.length)); }
      if (q.type === 'judge') return typeof a !== 'boolean';
      if (q.type === 'fill') return !(Array.isArray(a) && a.length > 0 && a.every((v) => (typeof v === 'string' && v.trim()) || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim()))));
      if (q.type === 'short' || q.type === 'essay') return typeof a !== 'string';
      return false;
    }
    return true;
  };
  const qFiltered = () => {
    const scope = qScope();
    if (!scope.owner) return { scope, all: [], scopeItems: [], ctx: { dup: {} } };
    const s = questionListState || { type: 'all', search: '', issue: 'all' };
    const needle = String(s.search || '').toLowerCase();
    const matchText = (q) => [q.stem, q.chapter].concat(q.tags || []).join(' ').toLowerCase().includes(needle);
    const scopeItems = scope.items.filter((q) => (s.type === 'all' || q.type === s.type) && matchText(q));
    const ctx = issueCtx(scope.items);
    const issue = s.issue || 'all';
    const all = issue === 'all' ? scopeItems : scopeItems.filter((q) => hasIssue(q, issue, ctx));
    return { scope, all, scopeItems, ctx };
  };
  function resetLibBatch() { libBatch = false; libSel.clear(); }
  function resetQBatch() { qBatch = false; qSel.clear(); }

  /* 题库页搜索：跨题库搜具体题，显示所属题库和题号，可答题/编辑/删除/批量删除 */
  function searchMatches() {
    const kw = String(qSearch || '').trim().toLowerCase();
    if (!kw) return [];
    const tokens = kw.split(/\s+/).filter(Boolean);
    const out = [];
    app.banks.forEach((b) => {
      (b.questions || []).forEach((q, idx) => {
        const hay = [q.stem || '', (q.options || []).join(' '), q.analysis || '', q.chapter || '', (q.tags || []).join(' ')].join(' ').toLowerCase();
        if (tokens.every((t) => hay.indexOf(t) >= 0)) out.push({ q, bank: b, number: idx + 1 });
      });
    });
    return out;
  }
  function deleteQuestionsGlobal(ids) {
    const list = ids || [];
    if (!list.length) return 0;
    let count = 0;
    app.banks.forEach((b) => {
      const removed = (b.questions || []).filter((q) => list.indexOf(q.id) >= 0);
      if (!removed.length) return;
      b.questions = b.questions.filter((q) => list.indexOf(q.id) < 0);
      removed.forEach((q) => { cleanQuestionRefs(q.id, b.id); count++; });
      b.updatedAt = Date.now();
    });
    if (count) markChanged();
    return count;
  }
  function openQuestionSearchSheet() {
    openSheet('搜索题目', `<p class="muted">在所有题库中按题干、选项、解析、章节或标签搜题，结果显示所属题库和题号，可直接答题、编辑、删除或批量处理。</p><input class="field" id="qSearchInput" placeholder="题干、选项、章节或标签" maxlength="80" value="${hEsc(qSearch)}">${hButton('lib:searched', '搜索题目', 'primary')}`);
  }

  function removeBanks(ids) {
    const set = new Set(ids || []);
    if (!set.size) return 0;
    const removed = app.banks.filter((b) => set.has(b.id));
    if (!removed.length) return 0;
    const qids = [];
    removed.forEach((b) => (b.questions || []).forEach((q) => qids.push(q.id)));
    app.banks = app.banks.filter((b) => !set.has(b.id));
    qids.forEach((id) => { delete app.records[id]; });
    removed.forEach((b) => { delete app.sessions[b.id]; });
    if (set.has(app.currentBankId)) app.currentBankId = app.banks[0] ? app.banks[0].id : '';
    markChanged();
    return removed.length;
  }
  function deleteQuestions(ids) {
    const scope = qScope();
    const list = ids || [];
    if (!scope.owner || !list.length) return 0;
    const removed = scope.items.filter((q) => list.includes(q.id));
    if (!removed.length) return 0;
    const remain = scope.items.filter((q) => !list.includes(q.id));
    scope.owner.questions = remain;
    removed.forEach((q) => { cleanQuestionRefs(q.id, scope.bankId); });
    if (scope.bankId) scope.owner.updatedAt = Date.now();
    if (scope.draftId && !remain.length) app.drafts = app.drafts.filter((d) => d.id !== scope.draftId);
    markChanged();
    return removed.length;
  }

  /* 题库页：未搜索时显示题库列表；搜索时跨题库显示具体题目结果 */
  renderLibrary = function () {
    const searching = !!String(qSearch || '').trim();
    const exts = ['PDF', 'DOC', 'DOCX', 'XLS', 'XLSX', 'CSV', 'MD', 'TXT', 'JSON', 'PNG', 'JPG', 'JPEG', 'WEBP'];
    const extOf = (fileName) => {
      const parts = String(fileName || '').split('.');
      const rawExt = parts.length > 1 ? parts.pop().toUpperCase() : '';
      const isExt = exts.indexOf(rawExt) >= 0;
      return { ext: isExt ? (rawExt === 'JPEG' ? 'JPG' : rawExt) : '题库', cls: isExt ? 'ext-' + (rawExt === 'JPEG' ? 'JPG' : rawExt) : '' };
    };
    const title = `<header class="library-title"><h1>本地题库</h1><div class="library-title-actions">${hButton('lib:search', hIcon('search', 21), 'icon')}${searching ? hButton('qs:' + (searchBatch ? 'batchDone' : 'batch'), searchBatch ? '完成' : '批量编辑', 'lib-batch-btn') : hButton('lib:' + (libBatch ? 'batchDone' : 'batch'), libBatch ? '完成' : '批量管理', 'lib-batch-btn')}</div></header>`;
    if (searching) {
      const all = searchMatches();
      const pageSize = 20;
      const pages = Math.max(1, Math.ceil(all.length / pageSize));
      if (searchPage > pages - 1) searchPage = pages - 1;
      if (searchPage < 0) searchPage = 0;
      const start = searchPage * pageSize;
      const selectedCount = all.filter((x) => searchSel.has(x.q.id)).length;
      const allSelected = all.length > 0 && all.every((x) => searchSel.has(x.q.id));
      const rows = all.slice(start, start + pageSize).map(({ q, bank, number }) => {
        const sel = searchSel.has(q.id);
        const typeName = typeLabels[q.type] || '题目';
        const actions = searchBatch
          ? hButton('qs:edit:' + q.id, hIcon('edit', 16), 'search-act edit')
          : hButton('qs:answer:' + q.id, '答题', 'search-act answer') + hButton('qs:edit:' + q.id, hIcon('edit', 15), 'search-act') + hButton('qs:remove:' + q.id, hIcon('trash', 15), 'search-act danger');
        const main = hButton(searchBatch ? 'qs:toggle:' + q.id : 'qs:detail:' + q.id, `<span class="search-meta">${hTag(typeName)}<span class="small muted">${hEsc(bank.name)} · 第 ${number} 题</span></span><b class="search-result-stem">${hRich(q.stem || '（空题干）')}</b><small class="muted">${hEsc(q.chapter || '全部章节')}</small>`, 'search-result-main');
        return `<div class="search-result${searchBatch ? ' selecting' : ''}${sel ? ' selected' : ''}">${searchBatch ? `<span class="select-dot${sel ? ' on' : ''}" data-act="qs:toggle:${q.id}">${sel ? '✓' : ''}</span>` : ''}${main}${actions}</div>`;
      }).join('');
      const bar = searchBatch ? `<div class="inline-batch-bar"><span class="span">已选 ${selectedCount} 道题</span>${hButton('qs:selectAll', allSelected ? '取消全选' : '全选', 'quiet')}${hButton('qs:batchDelete', '删除所选', 'batch-del' + (selectedCount ? '' : ' disabled'))}</div><div class="batch-tip">勾选搜到的题目，右侧铅笔可逐题编辑；删除会同步清理收藏、错题和练习引用</div>` : '';
      const pager = all.length > pageSize ? `<div class="row between list-pager search-pager">${hButton('qs:page:' + Math.max(0, searchPage - 1), '上一页', 'outline' + (searchPage > 0 ? '' : ' disabled'))}<span class="small muted">${searchPage + 1} / ${pages}</span>${hButton('qs:page:' + Math.min(pages - 1, searchPage + 1), '下一页', 'outline' + (searchPage < pages - 1 ? '' : ' disabled'))}</div>` : '';
      const empty = all.length ? '' : hEmpty('没有找到相关题目', '换一个题干、选项、解析、章节或标签关键词试试。');
      return `<div class="library-page">${title}<div class="search-note search-head"><span class="span search-keyword">${hIcon('search', 15)}<span> 搜索题目 “${hEsc(qSearch)}” · ${all.length} 道</span></span><span class="search-head-actions">${hButton('lib:search', '修改', 'quiet')}${hButton('qs:clear', '清除', 'quiet')}</span></div>${bar}<div class="search-results">${empty}${rows}</div>${pager}</div>`;
    }
    const filtered = app.banks;
    const selectedCount = libBatch ? app.banks.filter((b) => libSel.has(b.id)).length : 0;
    const allSelected = filtered.length > 0 && filtered.every((b) => libSel.has(b.id));
    const top = `${hButton('nav:import', `<i>${hIcon('upload', 24)}</i><span><b>从本地选择文件</b><small>支持 AI 解析 · PDF、Word、Excel 与六种题型</small></span>${hIcon('next', 17)}`, 'import-ribbon')}<div class="library-path"><span>${hIcon('folder', 18)} 我的资料 › 全部题库</span></div>`;
    const inlineBar = libBatch ? `<div class="inline-batch-bar"><span class="span">已选 ${selectedCount} 份题库</span>${hButton('lib:selectAll', allSelected ? '取消全选' : '全选', 'quiet')}${hButton('lib:batchDelete', '移除所选', 'batch-del' + (selectedCount ? '' : ' disabled'))}</div><div class="batch-tip">在当前页勾选题库，长按可直接移除</div>` : '';
    const rows = filtered.length ? filtered.map((b) => {
      const stat = homeStats(b), ext = extOf(b.fileName), sel = libSel.has(b.id);
      return `<div class="bank-row${libBatch ? ' selecting' : ''}${sel ? ' selected' : ''}" data-id="${b.id}">${libBatch ? `<span class="select-dot${sel ? ' on' : ''}">${sel ? '✓' : ''}</span>` : ''}${hButton(libBatch ? 'lib:toggle:' + b.id : 'lib:open:' + b.id, `<span class="file-icon ${ext.cls}">${ext.ext}</span><span class="bank-copy"><b>${hEsc(b.name)}</b><small>${hEsc(b.fileName)}</small><small>已练 ${stat.done} / ${stat.total} 题${b.questions.some((q) => q.imageIds && q.imageIds.length) ? ' · 含图片' : ''}</small></span>`, 'bank-open')}${libBatch ? '' : hButton('lib:manage:' + b.id, hIcon('more', 20), 'icon')}</div>`;
    }).join('') : hEmpty('还没有题库', '选择一份资料或手动新建题库。');
    const footer = `<div class="library-footer"><span>${app.banks.length} 份题库 · ${allQuestions().length} 题</span>${hButton('lib:new', '新建题库', 'quiet')}${hButton('lib:drafts', '草稿 ' + app.drafts.length, 'quiet')}</div>`;
    return `<div class="library-page">${title}${top}${inlineBar}<div class="bank-list">${rows}</div>${footer}</div>`;
  };

  /* 题目目录：保持当前页面内容，仅页内加入批量选择栏 */
  renderQuestionList = function () {
    const scope = editorScope(ui.params);
    if (!scope.owner) return hEmpty('题库或草稿不存在', '从题库页重新选择');
    if (questionListState.bankId !== scope.bankId || questionListState.draftId !== scope.draftId) questionListState = { bankId: scope.bankId, draftId: scope.draftId, type: 'all', issue: 'all', search: '', page: 0 };
    if (!questionListState.issue) questionListState.issue = 'all';
    const s = questionListState, needle = String(s.search || '').toLowerCase();
    const matchText = (q) => [q.stem, q.chapter].concat(q.tags || []).join(' ').toLowerCase().includes(needle);
    const scopeItems = scope.items.filter((q) => (s.type === 'all' || q.type === s.type) && matchText(q));
    const ctx = issueCtx(scope.items);
    const issueDefs = [['missing', '待补答案'], ['bad', '答案异常'], ['options', '选项不完整'], ['dup', '疑似重复'], ['figure', '配图待处理']];
    const issueChips = issueDefs.map(([key, label]) => ({ key, label, count: scopeItems.filter((q) => hasIssue(q, key, ctx)).length })).filter((x) => x.count > 0);
    const hasIssueFilter = !!(s.issue && s.issue !== 'all' && issueChips.some((x) => x.key === s.issue));
    if (s.issue && s.issue !== 'all' && !hasIssueFilter) s.issue = 'all';
    const all = s.issue === 'all' ? scopeItems : scopeItems.filter((q) => hasIssue(q, s.issue, ctx));
    const pages = Math.max(1, Math.ceil(all.length / 10));
    const page = Math.min(s.page, pages - 1);
    s.page = page;
    const visible = all.slice(page * 10, page * 10 + 10);
    const selectedCount = qBatch ? scope.items.filter((q) => qSel.has(q.id)).length : 0;
    const allSelected = all.length > 0 && all.every((q) => qSel.has(q.id));
    const head = `<div class="page-head"><div class="row between ql-headrow"><div class="eyebrow">${scope.draftId ? '待处理导入草稿' : '题库编辑'}</div>${hButton('edit:' + (qBatch ? 'batchDone' : 'batch'), qBatch ? '完成' : '批量管理', 'ql-batch')}</div><h1>${hEsc(scope.owner.name || scope.owner.fileName)}</h1><div class="ql-desc-gap"></div></div>`;
    const top = `<div class="row between ql-top">${hButton('edit:search', hIcon('search', 17) + (s.search ? hEsc(s.search) : '搜索题干、章节或标签'), 'outline ql-search')}${hButton('edit:new', '新增题目', 'secondary ql-new')}</div>`;
    const filters = `<div class="type-filter">${hButton('edit:filter:all', '全部', s.type === 'all' ? 'active' : '')}${Object.entries(typeLabels).map(([key, label]) => hButton('edit:filter:' + key, label.replace('题', ''), s.type === key ? 'active' : '')).join('')}</div>`;
    const issueBar = issueChips.length ? `<div class="issue-bar"><div class="issue-title"><span>错误分类</span>${hasIssueFilter ? `<span class="issue-active">筛选中 · ${hEsc((issueChips.find((x) => x.key === s.issue) || {}).label || '')}</span>` : ''}</div><div class="issue-scroll"><div class="issue-chips">${hButton('edit:issue:all', `全部<span class="issue-count">${scopeItems.length}</span>`, 'issue-chip all' + (!hasIssueFilter ? ' active' : ''))}${issueChips.map((it) => hButton('edit:issue:' + it.key, `${hEsc(it.label)}<span class="issue-count">${it.count}</span>`, 'issue-chip' + (hasIssueFilter && s.issue === it.key ? ' active' : ''))).join('')}</div></div></div>` : '';
    const inlineBar = qBatch ? `<div class="inline-batch-bar"><span class="span">已选 ${selectedCount} 道题</span>${hButton('edit:selectAll', allSelected ? '取消全选' : '全选', 'quiet')}${hButton('edit:batchDelete', '删除所选', 'batch-del' + (selectedCount ? '' : ' disabled'))}</div><div class="batch-tip">在当前页勾选题目，右侧铅笔可直接编辑，长按可编辑或删除</div>` : '';
    const rows = visible.length ? visible.map((q, i) => {
      const sel = qSel.has(q.id), ready = issueReady(q);
      const canEmpty = !qBatch && !ready && (q.type === 'short' || q.type === 'essay') && !String(q.answer || '').trim();
      const right = qBatch ? `<span class="q-edit" data-act="edit:open:${q.id}">${hIcon('edit', 16)}</span>` : canEmpty ? `<span class="q-empty-btn" data-act="edit:emptyAnswer:${q.id}">设为空答案</span>` : hIcon('next', 16);
      return hButton(qBatch ? 'edit:toggle:' + q.id : 'edit:open:' + q.id, `${qBatch ? `<span class="select-dot${sel ? ' on' : ''}">${sel ? '✓' : ''}</span>` : ''}<span class="question-number">${page * 10 + i + 1}</span><span class="question-row-copy"><span>${hTag(typeLabels[q.type])}${q.imageIds && q.imageIds.length ? hTag('含图片') : ''}${q.emptyAccepted === true ? hTag('空答案') : ''}${q.figurePending === true ? hTag('待配图', 'warning') : !ready ? hTag('待补答案', 'warning') : ''}</span><b>${hRich(q.stem)}</b><small>${hEsc(q.chapter || '全部章节')}</small></span>${right}`, `question-open${qBatch ? ' selecting' : ''}${sel ? ' selected' : ''}`);
    }).join('') : hEmpty('没有匹配的题目', '调整筛选条件，或新增一道题。');
    const pager = all.length > 10 ? `<div class="row between list-pager">${hButton('edit:page:' + Math.max(0, page - 1), '上一页', 'outline')}<span>${page + 1} / ${pages}</span>${hButton('edit:page:' + Math.min(pages - 1, page + 1), '下一页', 'outline')}</div>` : '';
    let draftCard = '', draftFoot = '';
    if (scope.draftId && scope.items.length) {
      const did = scope.draftId;
      const fillBusy = !!(typeof ai6Fill !== 'undefined' && ai6Fill && ai6Fill.busy && ai6Fill.draftId === did);
      const fillProg = fillBusy && ai6Fill.prog ? ai6Fill.prog : null;
      const totalCount = scope.items.length;
      const readyCount = scope.items.filter((q) => issueReady(q)).length;
      const pendingCount = totalCount - readyCount;
      const readyPercent = totalCount ? Math.round(readyCount * 100 / totalCount) : 0;
      const missCount = scope.items.filter((q) => typeof ai6NeedsAnswer === 'function' && ai6NeedsAnswer(q)).length;
      const emptyCount = scope.items.filter((q) => typeof ai6EmptyPassCandidate === 'function' && ai6EmptyPassCandidate(q)).length;
      if (fillProg) {
        draftCard = `<div class="dtc"><div class="dtc-k">AI 正在补齐缺失答案</div><div class="dtc-prog-top"><span class="dtc-prog-n">${fillProg.parsed} / ${fillProg.total} 题</span><span class="dtc-badge">异常 ${fillProg.issues} 项</span></div><div class="dtc-bar"><i style="width:${fillProg.percent}%"></i></div><div class="dtc-prog-foot"><span>${hEsc(fillProg.label || '')}</span><span>${fillProg.percent}%</span></div>${hButton('edit:cancelFill', '取消本次补答案', 'dtc-cancel')}</div>`;
      } else {
        const acts = (missCount || emptyCount) ? `<div class="dtc-acts">${missCount ? hButton('edit:aiFill', `<span class="dtc-act-t">AI 补齐缺失答案</span><span class="dtc-act-s">${missCount} 题没有答案</span>`, 'dtc-act') : ''}${emptyCount ? hButton('edit:passEmpty', `<span class="dtc-act-t">简答 / 大题设空答案</span><span class="dtc-act-s">${emptyCount} 题按无需作答处理</span>`, 'dtc-act') : ''}</div>` : '';
        draftCard = `<div class="dtc"><div class="dtc-k">当前草稿 · 已可入库</div><div class="dtc-big"><b>${readyCount}</b><span> / ${totalCount} 题</span></div><div class="dtc-bar"><i style="width:${readyPercent}%"></i></div><div class="dtc-hint">${pendingCount ? `还有 ${pendingCount} 题未完成，处理完才能入库` : '全部题目已就绪，可以直接批准入库'}</div>${acts}</div>`;
      }
      if (readyCount && !fillProg) draftFoot = `<div class="draft-foot">${hButton('edit:approveDraft:' + did, '批准 ' + readyCount + ' 题入库', 'primary')}</div>`;
    }
    return `<div class="v5-page question-list-page">${head}${draftCard}${top}${filters}${issueBar}${inlineBar}<div class="question-rows">${rows}</div>${pager}${draftFoot}</div>`;
  };

  const __syncRenderApp = renderApp;
  renderApp = function () { return __syncRenderApp.apply(this, arguments); };
  const __syncNavigate = navigate;
  navigate = function (screen, params, options) {
    const pp = params || {};
    if (screen !== 'settings') aboutOpen = false;
    if (screen !== 'library') resetLibBatch();
    if (screen !== 'questions' || pp.bankId !== ui.params.bankId || pp.draftId !== ui.params.draftId) resetQBatch();
    return __syncNavigate.apply(this, arguments);
  };
  const __syncGoBack = goBack;
  goBack = function () {
    if (!ui.sheet) {
      if (ui.screen === 'library' && libBatch) { resetLibBatch(); renderApp(); return; }
      if (ui.screen === 'questions' && qBatch) { resetQBatch(); renderApp(); return; }
    }
    return __syncGoBack.apply(this, arguments);
  };

  /* 题库动作 */
  const __syncRootAction = rootAction;
  rootAction = async function (act) {
    const parts = String(act).split(':'), k = parts[0], cmd = parts[1];
    /* 首页/题库的“从本地选择文件”直接唤起系统文件选择，选完文件后才进入导入页 */
    if (k === 'nav' && cmd === 'import' && (ui.screen === 'home' || ui.screen === 'library')) {
      importAction('im:pick');
      return true;
    }
    if (k === 'lib') {
      if (cmd === 'search') { openQuestionSearchSheet(); return true; }
      if (cmd === 'searched') {
        const el = document.getElementById('qSearchInput');
        const kw = ((el && el.value) || '').trim();
        if (!kw) { showToast('请输入要搜索的题目关键词'); return true; }
        qSearch = kw; searchPage = 0; searchBatch = false; searchSel.clear(); resetLibBatch();
        closeSheet(); renderApp(); return true;
      }
      if (cmd === 'clear') { qSearch = ''; searchBatch = false; searchSel.clear(); searchPage = 0; renderApp(); return true; }
      if (cmd === 'batch') {
        if (!app.banks.length) { showToast('还没有题库'); return true; }
        libBatch = true; libSel.clear(); renderApp(); return true;
      }
      if (cmd === 'batchDone') { resetLibBatch(); renderApp(); return true; }
      if (cmd === 'toggle') {
        if (!libBatch) return true;
        if (libSel.has(parts.slice(2).join(':'))) libSel.delete(parts.slice(2).join(':')); else libSel.add(parts.slice(2).join(':'));
        renderApp(); return true;
      }
      if (cmd === 'selectAll') {
        if (!libBatch) return true;
        const list = bankLibFiltered(), allOn = list.length > 0 && list.every((b) => libSel.has(b.id));
        if (allOn) list.forEach((b) => libSel.delete(b.id)); else list.forEach((b) => libSel.add(b.id));
        renderApp(); return true;
      }
      if (cmd === 'batchDelete') {
        const ids = Array.from(libSel).filter((id) => bankById(id));
        if (!ids.length) { showToast('请先选择要移除的题库'); return true; }
        pendingBankDel = ids;
        const names = ids.map((id) => bankById(id).name);
        openSheet('移除所选题库', `<p>将移除 ${ids.length} 份题库：${hEsc(names.slice(0, 5).join('、'))}${names.length > 5 ? ' 等' : ''}。题目、收藏、错题与练习进度一并移除，历史考试快照保留。</p><p class="muted spacer-top">若需要保留，请先导出题库或保存完整数据包。</p>${hButton('lib:batchRemoved', '确认移除', 'primary')}${hButton('sheet:close', '取消', 'secondary')}`);
        return true;
      }
      if (cmd === 'batchRemoved') {
        const count = removeBanks(pendingBankDel || []);
        pendingBankDel = null; resetLibBatch(); closeSheet(); renderApp();
        if (count) showToast('已移除 ' + count + ' 份题库');
        return true;
      }
    }
    if (k === 'qs') {
      const val = parts.slice(2).join(':');
      if (cmd === 'clear') { qSearch = ''; searchBatch = false; searchSel.clear(); searchPage = 0; closeSheet(); renderApp(); return true; }
      if (cmd === 'batch') {
        if (!searchMatches().length) { showToast('没有可批量编辑的题目'); return true; }
        searchBatch = true; searchSel.clear(); renderApp(); return true;
      }
      if (cmd === 'batchDone') { searchBatch = false; searchSel.clear(); renderApp(); return true; }
      if (cmd === 'toggle') {
        if (!searchBatch) return true;
        if (searchSel.has(val)) searchSel.delete(val); else searchSel.add(val);
        renderApp(); return true;
      }
      if (cmd === 'selectAll') {
        if (!searchBatch) return true;
        const all = searchMatches().map((x) => x.q.id);
        const allOn = all.length > 0 && all.every((id) => searchSel.has(id));
        if (allOn) searchSel.clear(); else all.forEach((id) => searchSel.add(id));
        renderApp(); return true;
      }
      if (cmd === 'page') { searchPage = Math.max(0, Number(val) || 0); renderApp(); return true; }
      if (cmd === 'detail') { if (findQuestion(val)) openQuestion(val); return true; }
      if (cmd === 'edit') { closeSheet(); openEditor(val); return true; }
      if (cmd === 'answer') {
        const q = findQuestion(val);
        if (!q) { showToast('题目不存在'); return true; }
        const bank = app.banks.find((b) => (b.questions || []).some((x) => x.id === val));
        if (!bank) { showToast('题目不存在'); return true; }
        if (q.ready === false) { showToast('这道题答案尚未完整，请先编辑补齐'); return true; }
        closeSheet(); startStudy(bank.id, 'daily', [val]); return true;
      }
      if (cmd === 'remove') {
        const q = findQuestion(val);
        if (!q) { showToast('题目不存在'); return true; }
        searchRemovePending = val;
        openSheet('删除这道题', `<p>将删除这道题，并同步移除它的收藏、错题和未完成练习引用；已生成的考试快照保留。</p><p class="muted spacer-top">删除后不可恢复，需要保留请先导出题库或保存完整数据包。</p>${hButton('qs:removeConfirm', '确认删除', 'primary')}${hButton('sheet:close', '取消', 'secondary')}`);
        return true;
      }
      if (cmd === 'removeConfirm') {
        const id = searchRemovePending; searchRemovePending = null;
        const count = deleteQuestionsGlobal(id ? [id] : []);
        searchSel.delete(id);
        closeSheet(); renderApp();
        if (count) showToast('已删除这道题');
        return true;
      }
      if (cmd === 'batchDelete') {
        const ids = Array.from(searchSel).filter((id) => findQuestion(id));
        if (!ids.length) { showToast('请先选择要删除的题目'); return true; }
        searchDelPending = ids;
        openSheet('删除所选题目', `<p>将删除 ${ids.length} 道题，并同步移除它们的收藏、错题和未完成练习引用；已生成的考试快照保留。</p><p class="muted spacer-top">删除后不可恢复，需要保留请先导出题库或保存完整数据包。</p>${hButton('qs:batchDeleted', '确认删除', 'primary')}${hButton('sheet:close', '取消', 'secondary')}`);
        return true;
      }
      if (cmd === 'batchDeleted') {
        const ids = searchDelPending || []; searchDelPending = null;
        const count = deleteQuestionsGlobal(ids);
        searchSel.clear(); searchBatch = false;
        closeSheet(); renderApp();
        if (count) showToast('已删除 ' + count + ' 道题');
        return true;
      }
      return true;
    }
    return __syncRootAction.apply(this, arguments);
  };

  /* 题目动作 */
  const __syncEditorAction = editorAction;
  editorAction = function (action) {
    const parts = String(action).split(':'), cmd = parts[1], value = parts.slice(2).join(':');
    if (cmd === 'batch') {
      const sc = qScope();
      if (!sc.owner) return true;
      if (!sc.items.length) { showToast('当前没有题目'); return true; }
      qBatch = true; qSel.clear(); renderApp(); return true;
    }
    if (cmd === 'batchDone') { resetQBatch(); renderApp(); return true; }
    if (cmd === 'aiFill') { const did = ui.params && ui.params.draftId, d = app.drafts.find((x) => x.id === did); if (!d) { showToast('这份草稿已不存在'); return true; } if (typeof ai6FillDraft === 'function') ai6FillDraft(d, 'draft'); return true; }
    if (cmd === 'passEmpty') { const did = ui.params && ui.params.draftId, d = app.drafts.find((x) => x.id === did); if (!d) { showToast('这份草稿已不存在'); return true; } const count = typeof im6PassEmptyDraft === 'function' ? im6PassEmptyDraft(d) : 0; renderApp(); showToast(count ? '已把 ' + count + ' 道简答/大题设为空答案' : '没有需要设为空答案的题'); return true; }
    if (cmd === 'cancelFill') { if (typeof ai6CancelFill === 'function') ai6CancelFill(); return true; }
    if (cmd === 'toggle') {
      if (!qBatch) return true;
      if (qSel.has(value)) qSel.delete(value); else qSel.add(value);
      renderApp(); return true;
    }
    if (cmd === 'selectAll') {
      if (!qBatch) return true;
      const { all } = qFiltered(), allOn = all.length > 0 && all.every((q) => qSel.has(q.id));
      if (allOn) all.forEach((q) => qSel.delete(q.id)); else all.forEach((q) => qSel.add(q.id));
      renderApp(); return true;
    }
    if (cmd === 'batchDelete') {
      const sc = qScope();
      const ids = Array.from(qSel).filter((id) => sc.items.some((q) => q.id === id));
      if (!ids.length) { showToast('请先选择要删除的题目'); return true; }
      pendingQDel = ids;
      openSheet('删除所选题目', `<p>将删除 ${ids.length} 道题，并移除它们的收藏、错题和未完成练习引用；其他题目与已生成的考试快照不受影响。</p><p class="muted spacer-top">删除后不可恢复，需要保留请先导出题库或保存完整数据包。</p>${hButton('edit:batchDeleted', '确认删除', 'primary')}${hButton('sheet:close', '取消', 'secondary')}`);
      return true;
    }
    if (cmd === 'batchDeleted') {
      const sc = qScope();
      const ids = (pendingQDel || []).filter((id) => sc.items.some((q) => q.id === id));
      const count = deleteQuestions(ids);
      pendingQDel = null; ids.forEach((id) => qSel.delete(id)); resetQBatch(); closeSheet();
      const alive = sc.draftId ? app.drafts.some((d) => d.id === sc.draftId) : !!bankById(sc.bankId);
      if (!alive) navigate('library', {}, { force: true }); else renderApp();
      if (count) showToast('已删除 ' + count + ' 道题');
      return true;
    }
    if (cmd === 'removeQ') {
      const sc = qScope();
      const q = sc.items.find((x) => x.id === value);
      if (!q) { showToast('题目不存在'); return true; }
      qRemoveId = value;
      openSheet('删除这道题', `<p>删除后会移除本题的收藏、错题和未完成练习引用，其他题目的记录保持不变。已生成的考试保留原题快照。</p>${hButton('edit:removeQConfirm', '确认删除', 'primary')}${hButton('sheet:close', '取消', 'secondary')}`);
      return true;
    }
    if (cmd === 'removeQConfirm') {
      const id = qRemoveId; qRemoveId = null;
      if (!id) return true;
      const sc = qScope();
      const count = deleteQuestions([id]);
      qSel.delete(id); closeSheet();
      const alive = sc.draftId ? app.drafts.some((d) => d.id === sc.draftId) : !!bankById(sc.bankId);
      if (!alive) { resetQBatch(); navigate('library', {}, { force: true }); } else renderApp();
      if (count) showToast('已删除 1 道题');
      return true;
    }
    if (cmd === 'issue') {
      const st = questionListState;
      if (!st) return true;
      st.issue = (value !== 'all' && st.issue === value) ? 'all' : (value || 'all');
      st.page = 0; renderApp(); return true;
    }
    if (cmd === 'emptyAnswer') {
      const sc = qScope();
      const q = sc.items.find((x) => x.id === value);
      if (!q) { showToast('题目不存在'); return true; }
      if (q.type !== 'short' && q.type !== 'essay') return true;
      if (q.answer != null && typeof q.answer === 'string' && q.answer.trim()) { showToast('这道题已有参考答案'); return true; }
      if (q.answer != null && typeof q.answer !== 'string') return true;
      q.answer = ''; q.emptyAccepted = true; q.ready = issueReady(q); q.pendingReason = '';
      markChanged();
      if (typeof flushData === 'function') flushData();
      renderApp();
      showToast('已设为空答案，可直接入库或练习');
      return true;
    }
    if (cmd === 'open') { resetQBatch(); return __syncEditorAction.apply(this, arguments); }
    return __syncEditorAction.apply(this, arguments);
  };

  /* ---------- 导入来源文案（不单独放 AI 解析导入按钮，本地导入后在已选步骤选 AI） ---------- */
  /* 选完文件后直接进入导入页（读取中 -> 已选），不再先停在来源页 */
  const __syncIm6ChooseFile = im6ChooseFile;
  im6ChooseFile = async function (file) {
    const p = __syncIm6ChooseFile.apply(this, arguments);
    if (ui.screen !== 'import') navigate('import', {}, { importPrepared: true });
    return p;
  };

  const __syncRenderImport = renderImport;
  renderImport = function () {
    let html = __syncRenderImport.apply(this, arguments);
    try {
      if (importCtx && importCtx.step === 'source') {
        html = html.replace('PDF、Word、Excel、Markdown 或图片<br>允许六种题型混合，图片随题保留。', 'PDF、Word、Excel、Markdown 或图片<br>支持本地解析与 AI 整理<br>六种题型可混合，图片随题保留。');
      }
    } catch (e) {}
    return html;
  };

  /* 长按：题库卡片移除 / 题目操作 */
  function openQuestionMenu(id) {
    openSheet('题目操作', `${hButton('edit:open:' + id, '编辑这道题', 'primary')}${hButton('edit:removeQ:' + id, '删除这道题', 'secondary')}${hButton('sheet:close', '取消', 'quiet')}`);
  }
  let lp = { timer: null, x: 0, y: 0, el: null };
  let suppressClick = 0;
  function clearLp() { if (lp.timer) { clearTimeout(lp.timer); lp.timer = null; } lp.el = null; }
  document.addEventListener('touchstart', function (e) {
    if (!e.touches || e.touches.length !== 1) { clearLp(); return; }
    const t = e.touches[0];
    const el = e.target && e.target.closest ? e.target.closest('.bank-row .bank-open, .question-open') : null;
    if (!el) return;
    const a = String(el.dataset.act || '');
    if (!/^(lib|edit):(open|toggle):/.test(a)) return;
    clearLp();
    lp = {
      x: t.clientX, y: t.clientY, el,
      timer: setTimeout(function () {
        const target = lp.el;
        if (!target) return;
        const act = String(target.dataset.act || ''), id = act.split(':')[2];
        suppressClick = Date.now();
        lp.timer = null; lp.el = null;
        if (!id) return;
        if (act.indexOf('lib:') === 0) {
          if (libBatch) dispatch('lib:toggle:' + id);
          else dispatch('bank:remove:' + id);
        } else if (act.indexOf('edit:') === 0) {
          if (qBatch) dispatch('edit:toggle:' + id);
          else openQuestionMenu(id);
        }
      }, 520)
    };
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!lp.el || !e.touches || !e.touches[0]) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - lp.x) > 10 || Math.abs(t.clientY - lp.y) > 10) clearLp();
  }, { passive: true });
  document.addEventListener('touchend', clearLp, { passive: true });
  document.addEventListener('touchcancel', clearLp, { passive: true });
  document.addEventListener('contextmenu', function (e) {
    if (e.target && e.target.closest && e.target.closest('.bank-row, .question-open')) e.preventDefault();
  });
  document.addEventListener('click', function (e) {
    if (Date.now() - suppressClick < 700 && e.target && e.target.closest && e.target.closest('[data-act]')) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    }
  }, true);
})();
