# -*- coding: utf-8 -*-
"""把 design/v6 完整交互原型打包为 Android WebView 使用的单文件移动端应用。
运行：python android-app/tools/build_web.py
输出：android-app/app/src/main/assets/www/index.html
"""
import base64
import json
import re
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
APP = TOOLS.parent
V6 = TOOLS / 'web-src'
OUT = APP / 'app' / 'src' / 'main' / 'assets' / 'www' / 'index.html'

# ---------------- KaTeX 离线公式渲染（JS/CSS/字体全部内联进单文件，离线可用） ----------------
KATEX_DIST = V6 / 'vendor' / 'katex' / 'dist'


def katex_inline_css():
    css_text = (KATEX_DIST / 'katex.min.css').read_text(encoding='utf8')
    pat = re.compile(r'@font-face\{font-display:block;font-family:([^;]+);font-style:([^;]+);font-weight:([^;]+);src:url\(fonts/([^)]+?)\.woff2\) format\("woff2"\)[^}]*\}')

    def repl(m):
        woff2 = KATEX_DIST / 'fonts' / (m.group(4) + '.woff2')
        b64 = base64.b64encode(woff2.read_bytes()).decode()
        return ("@font-face{font-display:block;font-family:%s;font-style:%s;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}"
                % (m.group(1), m.group(2), m.group(3), b64))
    css_out, n = pat.subn(repl, css_text)
    if n != 20:
        raise SystemExit('[build_web] KaTeX 字体替换数量异常: %d' % n)
    return css_out + r"""
.katex{font-size:1.05em}
.math-block{display:block;overflow-x:auto;overflow-y:hidden;margin:6px 0;padding:1px 0;-webkit-overflow-scrolling:touch}
.math-block .katex-display{margin:0}
.math-raw{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.88em;background:rgba(127,127,127,.14);padding:0 4px;border-radius:4px;white-space:pre-wrap;word-break:break-all}
"""



def sub(text, old, new, count=0):
    if old not in text:
        raise SystemExit('[build_web] 未找到片段: ' + old[:80])
    return text.replace(old, new) if count == 0 else text.replace(old, new, count)


def resub(text, pattern, new, flags=re.S):
    out, n = re.subn(pattern, new, text, count=1, flags=flags)
    if n != 1:
        raise SystemExit('[build_web] 正则未匹配: ' + pattern[:80])
    return out


# ---------------- data.js ----------------
data = (V6 / 'data.js').read_text(encoding='utf8')
# Android 端默认空题库：首次启动不预置示例题库（小程序不受影响）
data = sub(data, 'let app=freshV6();', 'let app=freshV6(true);')
data = sub(data, "fileName:name+' · 示例混合题库'", "fileName:name+' · 混合题库.'+({'大学物理':'pdf','数据结构':'docx','计算机网络':'xlsx','操作系统':'md'}[name]||'pdf')")
# Android 端把整份数据存到 App 内部文件（AndroidBridge.readAppData / writeAppData），不再受浏览器
# localStorage 约 5 MB 配额限制；旧版存在 localStorage 的数据首次启动自动迁移过来并清掉旧键。
NEW_INIT = r'''const DATA_BRIDGE=(typeof AndroidBridge!=='undefined'&&AndroidBridge&&typeof AndroidBridge.readAppData==='function'&&typeof AndroidBridge.writeAppData==='function')?AndroidBridge:null;
async function initializeData(){
 if(dataInitialized)return app;
 let loaded=null,rawFallback=null,migrated=false;
 dataBackend=DATA_BRIDGE?'native':'localstorage';
 if(DATA_BRIDGE){
  try{const raw=DATA_BRIDGE.readAppData();if(raw)loaded=JSON.parse(raw)}catch(error){dataLastError='本机记录暂时无法读取';}
 }
 if(!loaded){
  try{rawFallback=localStorage.getItem(DATA_FALLBACK);if(rawFallback){loaded=JSON.parse(rawFallback);migrated=!!DATA_BRIDGE}}catch(error){dataLastError='本机记录暂时无法读取';}
 }
 if(loaded){
  try{const fixed=typeof repairV6Data==='function'?repairV6Data(loaded):{data:loaded,changed:0};app=normalizeSeedFiles(sanitizeV6Data(fixed.data));if(fixed.changed){const parts=[];if(fixed.scrubbed)parts.push('清理 '+fixed.scrubbed+' 处不可见字符');if(fixed.trimmed)parts.push('截断 '+fixed.trimmed+' 处超长内容');setTimeout(()=>dataToast('已自动'+(parts.join('、')||'修复数据')),400)}}catch(error){dataLastError='已有记录校验未通过，保留原存储，当前显示空题库。请从完整数据包恢复。';dataToast(dataLastError);app=freshV6(true)}
 }
 dataInitialized=true;
 if(!loaded||migrated){try{await writeApp(app);if(migrated){try{localStorage.removeItem(DATA_FALLBACK)}catch(error){}}}catch(error){}}
 return app;
}
'''
data = resub(data, r'async function initializeData\(\)\{[\s\S]*?\nfunction persistSnapshot', lambda m: NEW_INIT + 'function persistSnapshot')

NEW_PERSIST = r'''function persistSnapshot(value){
 const operation=dataQueue.then(async()=>{
  if(dataBackend==='native'&&typeof AndroidBridge!=='undefined'&&AndroidBridge&&typeof AndroidBridge.writeAppData==='function'){
   if(!AndroidBridge.writeAppData(JSON.stringify(value)))throw new Error('写入本机文件失败，请检查手机剩余空间后重试');
  }
  else if(dataBackend==='indexeddb'&&dataDb){await putDbValue(value)}
  else{if(typeof localStorage==='undefined')throw new Error('当前环境没有可用的本机存储');localStorage.setItem(DATA_FALLBACK,JSON.stringify(value));dataBackend='localstorage'}
  return true;
 });
 dataQueue=operation.catch(()=>{});return operation;
}
'''
data = resub(data, r'function persistSnapshot\(value\)\{[\s\S]*?\n\}\nasync function writeApp', lambda m: NEW_PERSIST + 'async function writeApp')
data = sub(data, "dataBackend==='indexeddb'?'已自动保存到本机'", "(dataBackend==='indexeddb'||dataBackend==='native')?'已自动保存到本机'")

data = sub(data, "q.bank||'示例题库'", "q.bank||'未分类题库'")
data = sub(data, "'已保存到浏览器备用存储'", "'已保存到本机'")
data = sub(data, '浏览器未提供 IndexedDB', '未启用本地数据库')

# ---------------- app.js ----------------
appjs = (V6 / 'app.js').read_text(encoding='utf8')

NEW_LIBRARY = r'''function renderLibrary(){
 const needle=ui.librarySearch.toLowerCase(),banks=app.banks.filter(b=>(b.name+' '+b.fileName).toLowerCase().includes(needle));
 return `<div class="library-page"><header class="library-title"><h1>本地题库</h1>${hButton('lib:search',hIcon('search',21),'icon')}</header>${hButton('nav:import',`<i>${hIcon('upload',24)}</i><span><b>从本地选择文件</b><small>PDF、Word、Excel 与六种题型</small></span>${hIcon('next',17)}`,'import-ribbon')}<div class="library-path"><span>${hIcon('folder',18)} 我的资料 › 全部题库</span></div>${needle?`<div class="search-note">搜索 ${hEsc(ui.librarySearch)} ${hButton('lib:clear','清除','quiet')}</div>`:''}<div class="bank-list">${banks.length?banks.map(b=>{const stat=homeStats(b),ext=b.fileName.split('.').pop().toUpperCase();return `<div class="bank-row">${hButton('lib:open:'+b.id,`<span class="file-icon ext-${ext}">${ext.length<6?ext:'题库'}</span><span class="bank-copy"><b>${hEsc(b.name)}</b><small>${hEsc(b.fileName)}</small><small>已练 ${stat.done} / ${stat.total} 题${b.questions.some(q=>q.imageIds?.length)?' · 含图片':''}</small></span>`,'bank-open')}${hButton('lib:manage:'+b.id,hIcon('more',20),'icon')}</div>`}).join(''):hEmpty('还没有题库','选择一份资料或手动新建题库。')}</div><div class="library-footer"><span>${app.banks.length} 份题库 · ${allQuestions().length} 题</span>${hButton('lib:new','新建题库','quiet')}${hButton('lib:drafts',`草稿 ${app.drafts.length}`,'quiet')}</div></div>`;
}
'''
appjs = resub(appjs, r'function renderLibrary\(\)\{.*?\nconst prefRow=', lambda m: NEW_LIBRARY + 'const prefRow=')

NEW_TUTORIAL = r'''function renderTutorial(){const step=Math.max(0,Math.min(4,Number(ui.params.step)||0)),pages=[['把复习资料变成题库','从本机文件或图片选择资料。支持 PDF、Word、Excel、Markdown、TXT 和混合题型。','template:guide','查看六种题型模板'],['AI 可以按需使用','标准模板可以本地解析。PDF 扫描页或非标准资料可转 AI 整理，发送前确认服务和内容。','nav:ai','查看 AI 配置'],['先看摘要，一键确认','导入先展示题型和待处理数量。正常题一键批准，答案不完整的题留草稿，可稍后补齐。','nav:import','去导入资料'],['拿起就练，随时回来','保留题号、答题卡和底部切题。选择、多选、填空、简答与大题各用适合的输入，图片可放大。','tutorial:try','试答体验题'],['题目能改，数据能带走','在题库目录里编辑六种题型、选项、参考答案、解析及图片。收藏与错题按课程归档，数据包带走题目与学习记录。','nav:backup','查看备份与恢复']];const p=pages[step];return `<div class="v5-page tutorial-page"><div class="tutorial-track">${pages.map((_,i)=>`<i class="${i<=step?'active':''}"></i>`).join('')}</div><div class="eyebrow">${String(step+1).padStart(2,'0')} / 新手教程</div><h1>${p[0]}</h1><p class="tutorial-copy">${p[1]}</p><div class="card soft"><b>少操作，先开始</b><p>复杂功能分开进入。无需懂编程，也无需先配置 AI，就能使用标准题库。</p></div>${hButton(p[2],p[3],'secondary')}<div class="flow-actions">${step<4?hButton('tutorial:step:'+(step+1),'下一步','primary'):hButton('nav:home','完成教程','primary')}${step?hButton('tutorial:step:'+(step-1),'上一步','quiet'):hButton('nav:home','先跳过','quiet')}</div></div>`}
'''
appjs = resub(appjs, r'function renderTutorial\(\)\{.*?\nfunction contentForScreen', lambda m: NEW_TUTORIAL + 'function contentForScreen')

NEW_RENDERAPP = r'''function renderApp(){if(!ui.ready)return;const viewport=document.getElementById('phonePort'),oldScroll=document.querySelector('.screen-content')?.scrollTop||0,main=['home','library','settings'].includes(ui.screen),dark=v6Dark();
 viewport.innerHTML=`<div class="device ${dark?'dark':''}" id="phone" style="--accent:${v6Accent()};--app:${v6Accent()}"><header class="appbar">${main?`<div class="app-brand"><img src="${v6Assets.logo}" alt=""><b>${ui.screen==='home'?'不挂刷题':ui.screen==='library'?'本地资料':'日用设置'}</b></div>`:`<div>${hButton('app:back',hIcon('back',20),'icon')}<b>${hEsc(screenTitle())}</b></div>`}</header><div class="screen-content ${main?'main-screen':'full-screen'} screen-${ui.screen}">${contentForScreen()}</div>${main?`<nav class="tabbar">${[['home','home','首页'],['library','book','题库'],['settings','settings','设置']].map(([screen,icon,label])=>hButton('nav:'+screen,hIcon(icon,22)+`<span>${label}</span>`,ui.screen===screen?'active':'')).join('')}</nav>`:'<div class="sub-indicator"><i></i></div>'}</div>`;
 const e=document.querySelector('.screen-content');if(e)e.scrollTop=oldScroll;paintSheet();measurePhone();}
'''
appjs = resub(appjs, r'function renderApp\(\)\{.*?\nfunction measurePhone', lambda m: NEW_RENDERAPP + 'function measurePhone')

NEW_MEASURE = r'''function measurePhone(){try{if(window.AndroidBridge&&window.AndroidBridge.setTheme){const dark=v6Dark();window.AndroidBridge.setTheme(dark?'1':'0',dark?'#172332':'#ffffff');}}catch(e){}}
'''
appjs = resub(appjs, r'function measurePhone\(\)\{[^\n]*\}\n', lambda m: NEW_MEASURE)

# 从首页今日统计的“统计对象”中去掉原型口吻（保持原文案正式）
# 移除浏览器专属的下载/分享提示（外链页面里不再出现，这里只保留状态函数）

# 首页空状态本地导入 + 新手教程改为蒙版引导
appjs = sub(appjs, "${hButton('nav:import','导入题库 '+hIcon('arrow',17),'primary')}", "${hButton('nav:import',hIcon('upload',17)+' 从本地选择文件','primary')}${hButton('template:guide','查看标准模板','secondary')}")
appjs = sub(appjs, "if(k==='nav'){const params=cmd==='review'?{view:value||'mistakes'}:{};navigate(cmd,params);return true}", "if(k==='nav'){if(cmd==='tutorial'){window.startCoachTour();return true}const params=cmd==='review'?{view:value||'mistakes'}:{};navigate(cmd,params);return true}")

# ---------------- import.js ----------------
imp = (V6 / 'import.js').read_text(encoding='utf8')
imp = sub(imp, "s.simulation?'本机示例资料，无模型调用':s.source==='draft'?'已保存的待处理草稿':'本机文件'", "s.source==='draft'?'已保存的待处理草稿':'本机文件'")
imp = resub(imp, r"if\(step==='source'\)body=`[^`]*`;",
            lambda m: "if(step==='source')body=`<div class=\"im6-sourcehero\">${hIcon('upload',36)}<h2>把复习资料变成题库</h2><p>PDF、Word、Excel、Markdown 或图片<br>允许六种题型混合，图片随题保留。</p></div><div class=\"stack\">${im6Button('pick','选择本地资料','primary')}${im6Button('templates','查看标准模板','secondary')}</div>`;")
imp = sub(imp, '本轮原型单次读取最多 80 页，请先拆分 PDF', '单次读取最多 80 页，请先拆分 PDF')
imp = sub(imp, '单次文件最多 50 MB，请拆分后再导入', '单次文件最多 50 MB，请拆分后再导入')
imp = sub(imp, '本轮一次最多解析 500 题，请拆分资料', '单次最多解析 500 题，请拆分资料')
imp = resub(imp, r" if\(cmd==='wechat'\)\{[\s\S]*?return true;\}\n if\(cmd==='example'\)\{[^\n]*\}\n", '')
imp = resub(imp, r"function im6Download\(name,data,type='application/json'\)\{[^\n]*\}\n",
            lambda m: "function im6Download(name,data,type='application/json'){downloadBlob(new Blob([data],{type}),name);}\n")
# 模板说明文字去掉“原型/体验”口吻
imp = sub(imp, '这是浏览器原型', '这是本地应用') if '这是浏览器原型' in imp else imp

imp = sub(imp, "if(records.length>500)throw Error('单次最多解析 500 题，请拆分资料');", '')
imp = sub(imp, "if(!Array.isArray(records)||!records.length||records.length>500)throw Error('一次需要 1 至 500 道候选题');", "if(!Array.isArray(records)||!records.length)throw Error('没有可用的候选题');")
# ---------------- ai.js ----------------
ai = (V6 / 'ai.js').read_text(encoding='utf8')
ai = sub(ai, '无法连接 AI 服务，请检查网络、地址和浏览器跨域限制', '无法连接 AI 服务，请检查网络、地址和跨域限制')
ai = sub(ai, '仅含文字的页面不受影响；本轮每次最多发送 12 页含图页面或 12 张图片。请按章节拆分，不会截断后发送。', '仅含文字的页面不受影响；单次最多发送 12 页含图页面或 12 张图片。请按章节拆分，不会截断后发送。')
ai = sub(ai, '资料超过本轮上限，请先拆分', '资料超过单次上限，请先拆分')
ai = sub(ai, "${hButton('ai:auditDemo','用模拟建议体验人工审批','outline')}", '')
ai = sub(ai, '补解析只补空缺，已有解析保持原样。答案建议先比较后采纳。模拟建议不会联网，但采纳后会更新本机原型。', '补解析只补空缺，已有解析保持原样。答案建议先比较后采纳。')

# ---------------- backup.js ----------------
bk = (V6 / 'backup.js').read_text(encoding='utf8')
bk = sub(bk, "仅支持第六轮完整原型的数据版本", "数据版本不兼容")
bk = sub(bk, "这份文件不属于第六轮完整原型，或版本不兼容", "这份文件不是有效的完整数据包，或版本不兼容")
NEW_RENDERBACKUP = r'''function renderBackup(){return `<div class="v6-backup"><div class="card soft"><b>题库和记录只在当前设备</b><p>${hEsc(backupStats(app))}</p><p class="muted">完整数据包包含题目、图片、源文件、草稿、收藏、错题、笔记、练习进度、考试和设置，不含 API 密钥。</p></div><div class="stack spacer-top">${hButton('pack:download','生成完整数据包','primary')}${hButton('pack:restore','从数据包恢复','secondary')}${hButton('pack:share','保存或转发数据包','secondary')}</div><p class="muted">${hEsc(backupStatus())}。学习记录保存在本设备，换机或卸载前请先保存数据包。</p></div>`}
'''
bk = resub(bk, r'function renderBackup\(\)\{.*?\nfunction backupPanel', lambda m: NEW_RENDERBACKUP + 'function backupPanel')
bk = resub(bk, r'function backupDownloadBlob\(file\)\{[^\n]*\}\n', lambda m: 'async function backupDownloadBlob(file){await downloadBlob(file.blob,file.name)}\n')
bk = sub(bk, "数据包超过本轮 80 MB 上限，请先导出部分题库或移除不需要的附件", "数据包超过 80 MB 上限，请先导出部分题库或移除不需要的附件")
NEW_SHARE = r'''async function shareBackup(){
 const file=backupGenerated&&backupGenerated.payload.data.updatedAt===app.updatedAt?backupGenerated:await generateBackup(false);
 await backupDownloadBlob(file);
 backupPanel('保存或转发数据包',`<div class="card soft"><b>${hEsc(file.name)}</b><p>${hEsc(backupStats(file.payload.data))}</p></div><p class="muted">文件已保存到设备下载目录，可在文件管理或聊天中发送给文件传输助手，换机时再选回恢复。</p>${hButton('pack:download','再次保存数据包','primary')}${hButton('pack:home','返回备份与恢复','secondary')}`);
}
'''
bk = resub(bk, r'async function shareBackup\(\)\{.*?\nfunction showBackupShareDemo', lambda m: NEW_SHARE + 'function showBackupShareDemo')
NEW_BACKUPACTION = r'''async function backupAction(action){
 if(!String(action).startsWith('pack:'))return false;
 const cmd=action.split(':')[1];try{
  if(cmd==='home'||!cmd){backupPanel('备份与恢复',renderBackup());return true}
  if(cmd==='download'){await generateBackup(true);backupPanel('数据包已生成',`<div class="card soft"><b>${hEsc(backupGenerated.name)}</b><p>${hEsc(backupStats(backupGenerated.payload.data))}</p></div><p class="muted">文件已开始保存到设备下载目录，请在系统文件中查看。</p>${hButton('pack:restore','测试恢复这份数据包','secondary')}${hButton('pack:home','完成','quiet')}`);return true}
  if(cmd==='share'){await shareBackup();return true}
  if(cmd==='restore'||cmd==='restoreFile'){backupReadToken++;backupCandidate=null;initBackupInput();const input=document.getElementById('backupInput');if(!input)throw new Error('恢复文件入口尚未初始化');input.value='';input.click();return true}
  if(cmd==='cancelRestore'){backupReadToken++;backupCandidate=null;backupPanel('备份与恢复',renderBackup());return true}
  if(cmd==='confirmRestore'){
   if(backupBusy)return true;if(!backupCandidate)throw new Error('请先选择一份数据包');
   backupBusy=true;const candidate=sanitizeV6Package(backupCandidate);clearTimeout(dataTimer);dataTimer=null;await dataQueue;await writeApp(candidate.data);replaceAppData(candidate.data);backupCandidate=null;backupGenerated=null;
   if(typeof closeSheet==='function')closeSheet();if(typeof renderApp==='function')renderApp();dataToast('已恢复完整数据包');return true;
  }
  return false;
 }catch(error){dataToast(error.message||'操作未完成，现有数据保持不变');return true}finally{backupBusy=false}
}
'''
bk = resub(bk, r'(?:async )?function backupAction\(action\)\{[\s\S]*$', lambda m: NEW_BACKUPACTION)

# ---------------- exports.js ----------------
ex = (V6 / 'exports.js').read_text(encoding='utf8')
NEW_DOWNLOAD = r'''function blobToBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>{const s=String(reader.result||'');resolve(s.slice(s.indexOf(',')+1))};reader.onerror=()=>reject(new Error('文件生成失败'));reader.readAsDataURL(blob)})}
async function downloadBlob(blob,name){
 if(window.AndroidBridge&&window.AndroidBridge.saveFileBase64){
  try{const b64=await blobToBase64(blob);const ok=window.AndroidBridge.saveFileBase64(name,b64,blob.type||'application/octet-stream');showToast(ok?'已保存到下载目录：'+name:'文件保存失败，请检查存储空间');return}catch(error){showToast(error.message||'文件保存失败');return}
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
'''
ex = resub(ex, r'function downloadBlob\(blob,name\)\{[^\n]*\}\n', lambda m: NEW_DOWNLOAD)
ex = sub(ex, "showToast('文件已生成，请检查下载记录');return true}", "return true}")
# 模板导出也走下载
ex = sub(ex, "function templateAction(cmd,value){", "function templateAction(cmd,value){")

# 清理剩余原型专属入口与文案
appjs = resub(appjs, r"if\(cmd==='wechat'\)openSheet\('微信聊天文件',`[^`]*`\);", '')
appjs = sub(appjs, "openSheet('独立体验题'", "openSheet('体验题'")
appjs = sub(appjs, 'alt="体验题配图"', 'alt="题目配图"')
appjs = sub(appjs, '题目示例', '题目预览')
appjs = sub(appjs, "dataStatus().backend==='indexeddb'?'本机自动保存':'浏览器备用存储'", "'本机自动保存'")
imp = sub(imp, "fileName:'六种题型与配图 · 示例.json'", "fileName:'六种题型与配图.json'")
ai = resub(ai, r'function ai6AuditDemo\(\)\{[^\n]*\}\n', '')
ai = sub(ai, "if(cmd==='auditDemo'){ai6AuditDemo();return true;}", '')
bk = resub(bk, r'function showBackupShareDemo\(reason\)\{[\s\S]*?\nfunction showBackupPreview', lambda m: 'function showBackupPreview')

# ---------------- CSS / assets ----------------
css = '\n'.join((V6 / f).read_text(encoding='utf8') for f in ['shared.css', 'app.css', 'study.css', 'import.css'])
MOBILE_CSS = r'''
/* ===== 移动端全屏适配 ===== */
html,body{height:100%;margin:0;background:#fff;overflow:hidden;-webkit-text-size-adjust:100%;text-size-adjust:100%}
.phone-port{position:fixed;top:0;right:0;bottom:0;left:0;width:100%;height:100%;aspect-ratio:auto;background:var(--surface,#fff);border-radius:0;overflow:hidden;outline:0;box-shadow:none;z-index:1}
.phone-port>.device{position:absolute;top:0;left:0;right:0;bottom:0;width:100%;height:100%;transform:none!important;border-radius:0;outline:0;box-shadow:none;display:flex;flex-direction:column;--line:#e3eaf0;--muted:#758494}
.device .status{display:none!important}
.device .appbar{flex:none;height:45px;padding:0 20px;border:0;border-bottom:1px solid var(--line);background:var(--surface)}
.device .screen-content,.device .screen-content.main-screen,.device .screen-content.full-screen{flex:1 1 auto;height:auto!important;min-height:0;overflow-y:auto;overflow-x:hidden;background:var(--surface);color:var(--ink);-webkit-overflow-scrolling:touch}
.tabbar{flex:none}
.sub-indicator{flex:none}
/* 真机底部导航：去掉原型演示用 Home 指示条，按内容高度居中并保留系统安全区 */
.tabbar{height:calc(54px + env(safe-area-inset-bottom,0px));padding:4px 21px env(safe-area-inset-bottom,0px);align-items:center}
.tabbar:after{display:none}
.tabbar .btn{gap:2px}
.tabbar .btn .span{line-height:1.25}
.sub-indicator{height:env(safe-area-inset-bottom,0px)}
.sub-indicator .it{display:none}
.screen-content::-webkit-scrollbar{width:0;height:0}
.sheet{max-height:88vh}
.sheet-body{max-height:74vh;-webkit-overflow-scrolling:touch}
.study-page{display:flex;flex-direction:column;min-height:100%}
.study-question-body{flex:1}
.study-top{flex:none}
.import-ribbon i{display:grid!important}
.device .app-brand img{width:28px;height:28px;display:block}
.device textarea.field,.device input.field{-webkit-appearance:none;appearance:none}
.device select.field{-webkit-appearance:none;appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(135deg,var(--muted) 50%,transparent 50%);background-position:calc(100% - 16px) 50%,calc(100% - 11px) 50%;background-size:5px 5px,5px 5px;background-repeat:no-repeat;padding-right:28px}
'''
css = css + MOBILE_CSS + '\n' + (Path(__file__).resolve().parent / 'sync.css').read_text(encoding='utf8')
css = css + '\n' + katex_inline_css()

# 内嵌 PDF.js / fflate 与界面素材（全部来自 tools 目录，仓库自包含）
pdf_chunk = (TOOLS / 'pdf-inline.html').read_text(encoding='utf8')
fflate = (TOOLS / 'fflate.js').read_text(encoding='utf8')
assets = {
    'logo': 'data:image/svg+xml;base64,' + base64.b64encode((TOOLS / 'logo.svg').read_bytes()).decode(),
    'stamp': 'data:image/png;base64,' + base64.b64encode((TOOLS / 'stamp.png').read_bytes()).decode(),
}

js = '\n;\n'.join([data, bk, (V6 / 'practice.js').read_text(encoding='utf8'), (V6 / 'review.js').read_text(encoding='utf8'), imp, ai, ex, (V6 / 'editor.js').read_text(encoding='utf8'), appjs])
# 共享函数（shared.js 在最前）
js = '\n;\n'.join([(V6 / 'shared.js').read_text(encoding='utf8'), js])
sync_js = (Path(__file__).resolve().parent / 'sync.js').read_text(encoding='utf8')
qr_b64 = base64.b64encode((Path(__file__).resolve().parent / 'about-qr.png').read_bytes()).decode()
sync_js = sync_js.replace("'__ABOUT_QR__'", json.dumps('data:image/png;base64,' + qr_b64))
js += '\n;\n' + sync_js
js += r'''
;window.__appState=function(){try{return JSON.stringify({screen:ui.screen,sheet:!!ui.sheet,history:ui.history.length})}catch(e){return '{"screen":"home","sheet":false,"history":0}'}};
window.__appBack=function(){try{goBack()}catch(e){}};
window.__appSaveNow=function(){try{if(typeof flushData==='function')flushData()}catch(e){}};
document.addEventListener('visibilitychange',function(){if(document.hidden){try{if(typeof flushData==='function')flushData()}catch(e){}}});
startV6().catch(error=>{document.getElementById('phonePort').innerHTML='<div class="loading-app">本机记录未能读取，请重新打开或恢复完整数据包。</div>';console.error(error)});
'''

js = js.replace("window.__appBack=function(){try{goBack()}catch(e){}};", "window.__appBack=function(){if(window.__coachBack&&window.__coachBack())return;try{goBack()}catch(e){}};")

COMPAT_POLY = r"""<script>(function(){
function clone(v,seen){if(v===null||typeof v!=='object'){if(typeof v==='function')throw new TypeError('function could not be cloned');return v}if(seen.has(v))return seen.get(v);if(v instanceof Date)return new Date(v.getTime());if(v instanceof RegExp)return new RegExp(v.source,v.flags);if(typeof ArrayBuffer!=='undefined'&&v instanceof ArrayBuffer)return v.slice(0);if(typeof ArrayBuffer!=='undefined'&&ArrayBuffer.isView(v)){if(v instanceof DataView)return new DataView(v.buffer.slice(v.byteOffset,v.byteOffset+v.byteLength));return new v.constructor(v)}if(typeof Blob!=='undefined'&&v instanceof Blob)return v.slice(0,v.size,v.type);if(typeof ImageData!=='undefined'&&v instanceof ImageData)return new ImageData(new Uint8ClampedArray(v.data),v.width,v.height);var out;if(v instanceof Map){out=new Map();seen.set(v,out);v.forEach(function(val,key){out.set(clone(key,seen),clone(val,seen))});return out}if(v instanceof Set){out=new Set();seen.set(v,out);v.forEach(function(val){out.add(clone(val,seen))});return out}out=Array.isArray(v)?[]:{};seen.set(v,out);Object.keys(v).forEach(function(k){out[k]=clone(v[k],seen)});return out}
if(typeof structuredClone!=='function')window.structuredClone=function(value){return clone(value,new Map())};
if(!Object.hasOwn)Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(Object(o),k)};
if(!String.prototype.replaceAll)String.prototype.replaceAll=function(search,repl){if(search instanceof RegExp){if(!search.global)throw new TypeError('replaceAll must be called with a global RegExp');return this.replace(search,repl)}var s=String(search),i=this.indexOf(s);if(i<0)return String(this);var out='',from=0;while(i>=0){out+=this.slice(from,i)+(typeof repl==='function'?repl(s,i,this):String(repl));from=i+s.length;i=s.length?this.indexOf(s,from):this.length}return out+this.slice(from)};
if(!Array.prototype.at)Object.defineProperty(Array.prototype,'at',{value:function(n){n=Math.trunc(n)||0;if(n<0)n+=this.length;return n<0||n>=this.length?undefined:this[n]},writable:true,configurable:true});
if(!String.prototype.at)Object.defineProperty(String.prototype,'at',{value:function(n){n=Math.trunc(n)||0;var s=String(this);if(n<0)n+=s.length;return n<0||n>=s.length?undefined:s.charAt(n)},writable:true,configurable:true});
if(!Array.prototype.findLast)Object.defineProperty(Array.prototype,'findLast',{value:function(fn,thisArg){for(var i=this.length-1;i>=0;i--){if(fn.call(thisArg,this[i],i,this))return this[i]}return undefined},writable:true,configurable:true});
if(!Array.prototype.findLastIndex)Object.defineProperty(Array.prototype,'findLastIndex',{value:function(fn,thisArg){for(var i=this.length-1;i>=0;i--){if(fn.call(thisArg,this[i],i,this))return i}return -1},writable:true,configurable:true});
if(typeof Promise!=='undefined'){
if(!Promise.allSettled)Promise.allSettled=function(list){return Promise.all(Array.prototype.map.call(list,function(p){return Promise.resolve(p).then(function(v){return {status:'fulfilled',value:v}},function(r){return {status:'rejected',reason:r}})}))};
if(!Promise.any)Promise.any=function(list){var arr=Array.prototype.slice.call(list);return new Promise(function(res,rej){var n=arr.length,done=0;if(!n)return rej(new Error('All promises were rejected'));arr.forEach(function(p){Promise.resolve(p).then(res,function(){if(++done===n)rej(new Error('All promises were rejected'))})})})};
}
try{if(typeof crypto!=='undefined'&&!crypto.randomUUID){var ru=function(){var b=new Uint8Array(16);if(crypto.getRandomValues)crypto.getRandomValues(b);else for(var i=0;i<16;i++)b[i]=Math.floor(Math.random()*256);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;var h='';for(var i=0;i<16;i++){if(i===4||i===6||i===8||i===10)h+='-';h+=(b[i]+256).toString(16).slice(1)}return h};try{crypto.randomUUID=ru}catch(e){}if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:ru,configurable:true})}}catch(e){}
})();</script>"""

body = ('<div class="phone-port" id="phonePort"><div class="loading-app">正在准备本地题库…</div></div>'
        '<input hidden type="file" id="importInput" accept=".pdf,.docx,.xlsx,.md,.txt,.json,.png,.jpg,.jpeg,.webp">'
        '<input hidden type="file" id="backupInput" accept=".json">'
        '<input hidden type="file" id="editorImage" accept="image/png,image/jpeg,image/webp">')

html = ('<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">'
        '<meta name="format-detection" content="telephone=no">'
        '<title>不挂刷题</title>' + COMPAT_POLY + '<style>' + css + '</style></head><body>' + body +
        pdf_chunk + '<script>' + fflate + '</script>' + '<script>' + (KATEX_DIST / 'katex.min.js').read_text(encoding='utf8') + '</script>' +
        '<script>const v6Assets=' + json.dumps(assets) + ';\n' + js + '</script></body></html>')

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(html, encoding='utf8')
print('built', OUT, len(html), 'bytes')
