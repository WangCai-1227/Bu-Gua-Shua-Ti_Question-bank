// Integrated P01 practice with stable question identifiers and independent exam snapshots.
let studyLocation={bankId:null,slot:'practice'};
let studyAutoTimer=null;
const studyTypeNames={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题',essay:'综合大题'};
function studyParams(){try{return typeof getScreenParams==='function'?getScreenParams()||{}:typeof ui!=='undefined'?ui.params||{}:{}}catch{return {}}}
function activeStudyBankId(){return studyParams().bankId||studyLocation.bankId||app.currentBankId||app.banks[0]?.id||null}
function studySlot(){return studyParams().slot||studyLocation.slot||'practice'}
function activeStudySession(){const bankId=activeStudyBankId();return bankId?app.sessions?.[bankId]?.[studySlot()]||null:null}
function studySave(){if(typeof markChanged==='function')markChanged()}
function studyRefresh(){if(typeof renderApp==='function')renderApp()}
function studyNavigate(bankId,slot='practice'){studyLocation={bankId,slot};app.currentBankId=bankId;studySave();navigate('practice',{bankId,slot})}
function studyClone(value){return value===undefined?null:JSON.parse(JSON.stringify(value))}
function studyQuestion(session,id){return session?.mode==='exam'?session.snapshots?.[id]||session.paper?.[id]||null:findQuestion(id)||null}
function studyRecord(q){return findQuestion(q.id)?recordFor(q.id):{favorite:false,uncertain:false,mastery:'pending',mistakes:0,attempts:[],note:''}}
function studyReady(q){return !!q&&q.ready!==false&&studyTypeNames[q.type]}
function studyQuestionIds(bankId){const b=bankById(bankId);return (b?.questions||[]).filter(studyReady).map(q=>q.id)}
function studyShuffle(values){const result=[...values];for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}return result}
function studyCreate(bankId,mode,ids){return {id:uid('session'),bankId,mode,order:[...ids],pos:0,answers:{},submitted:{},optionOrder:{},selfGrades:{},revealed:{},startedAt:Date.now(),deadline:null,snapshots:null}}
function startStudy(bankId,mode='daily',ids=null){
 clearTimeout(studyAutoTimer);const b=bankById(bankId);if(!b)return showToast('请先选择一份题库');
 if(mode==='exam'){const existing=app.sessions?.[bankId]?.exam;if(existing){studyNavigate(bankId,'exam');if(existing.deadline<=Date.now())finishStudyExam(bankId,true)}else navigate('examSetup',{bankId});return}
 if(!['daily','random','memory'].includes(mode))mode='daily';if(!app.sessions[bankId])app.sessions[bankId]={practice:null,exam:null};
 const previous=app.sessions[bankId].practice;
 if(!ids&&previous?.mode===mode){previous.order=previous.order.filter(id=>studyReady(findQuestion(id)));for(const key of ['answers','submitted','optionOrder','selfGrades','revealed'])for(const id of Object.keys(previous[key]||{}))if(!previous.order.includes(id))delete previous[key][id];previous.pos=Math.min(previous.pos,Math.max(0,previous.order.length-1));if(previous.order.length){studyNavigate(bankId,'practice');return}}
 let order=(ids||studyQuestionIds(bankId)).filter((id,index,list)=>list.indexOf(id)===index&&studyReady(findQuestion(id)));
 if(!order.length)return showToast('当前没有答案完整的可练题目，可先编辑或补齐答案');if(mode==='random')order=studyShuffle(order);
 app.sessions[bankId].practice=studyCreate(bankId,mode,order);studyNavigate(bankId,'practice')
}
/* ===== 背诵范围：可选题型 / 章节 ===== */
let studyRangeDraft=null,studyLastFinished=null;
function studyRangeLabel(q){return String(q&&q.chapter||'').trim()||'全部章节'}
function studyRangeChapters(bank){const out=[];(bank&&bank.questions||[]).forEach(q=>{const c=studyRangeLabel(q);if(c!=='全部章节'&&out.indexOf(c)<0)out.push(c)});return out}
function studyRangeTypes(bank){return Object.keys(studyTypeNames).filter(t=>(bank&&bank.questions||[]).some(q=>q.type===t))}
function studyRangePool(bank){return (bank&&bank.questions||[]).filter(studyReady)}
function studyRangeMatch(q,ch,ty){return (!ch.length||ch.indexOf(studyRangeLabel(q))>=0)&&(!ty.length||ty.indexOf(q.type)>=0)}
function studyRangeIds(bank,range){const ch=range&&range.chapters||[],ty=range&&range.types||[];return studyRangePool(bank).filter(q=>studyRangeMatch(q,ch,ty)).map(q=>q.id)}
function studyRangeFromIds(bank,ids){
 const pool=studyRangePool(bank),set=new Set(ids||[]),allCh=studyRangeChapters(bank),allTy=studyRangeTypes(bank),chs=[],tys=[];
 pool.forEach(q=>{if(!set.has(q.id))return;const c=studyRangeLabel(q);if(c!=='全部章节'&&chs.indexOf(c)<0)chs.push(c);if(tys.indexOf(q.type)<0)tys.push(q.type)});
 return {chapters:chs.length&&chs.length<allCh.length?allCh.filter(c=>chs.indexOf(c)>=0):[],types:tys.length&&tys.length<allTy.length?allTy.filter(t=>tys.indexOf(t)>=0):[]};
}
function studyRangeText(bank,range){const ch=range&&range.chapters||[],ty=range&&range.types||[];return (ch.length?ch.join('、'):'全部章节')+' · '+(ty.length?ty.map(t=>studyTypeNames[t]||t).join('、'):'全部题型')}
function studyRangeSame(a,b){return !!a&&!!b&&a.length===b.length&&a.every((id,i)=>id===b[i])}
function studyMemorySession(bankId){const s=app.sessions&&app.sessions[bankId]&&app.sessions[bankId].practice;return s&&s.mode==='memory'?s:null}
function studyRangeOf(bank,s){return s?studyRangeFromIds(bank,s.order):{chapters:[],types:[]}}
function paintStudyRange(){
 const d=studyRangeDraft,bank=d&&bankById(d.bankId);if(!bank){closeSheet();return}
 const chs=studyRangeChapters(bank),tys=studyRangeTypes(bank),pool=studyRangePool(bank);
 d.chapters=chs.filter(c=>d.chapters.indexOf(c)>=0);d.types=tys.filter(t=>d.types.indexOf(t)>=0);
 const ch=d.chapters,ty=d.types,ids=studyRangeIds(bank,d),n=ids.length;
 const mem=studyMemorySession(bank.id),same=!!mem&&studyRangeSame(mem.order,ids);
 const cur=app.sessions&&app.sessions[bank.id]&&app.sessions[bank.id].practice,other=cur&&cur.mode!=='memory'?cur:null;
 const chip=(act,on,text,num)=>'<button type="button" class="rg-chip'+(on?' on':'')+'" data-act="'+hEsc(act)+'" aria-pressed="'+(on?'true':'false')+'">'+hEsc(text)+(num==null?'':'<small>'+num+'</small>')+'</button>';
 const chRow=chs.length>1?'<section class="rg-block"><div class="rg-h"><b>章节</b><span>可多选，不选就是全部</span></div><div class="rg-chips">'+chip('pq:memCh:all',!ch.length,'全部')+chs.map((c,i)=>{const cnt=pool.filter(q=>studyRangeLabel(q)===c&&studyRangeMatch(q,[],ty)).length;return chip('pq:memCh:'+i,ch.indexOf(c)>=0,c,cnt)}).join('')+'</div></section>':'';
 const tyRow=tys.length>1?'<section class="rg-block"><div class="rg-h"><b>题型</b><span>可多选，不选就是全部</span></div><div class="rg-chips">'+chip('pq:memTy:all',!ty.length,'全部')+tys.map(t=>{const cnt=pool.filter(q=>q.type===t&&studyRangeMatch(q,ch,[])).length;return chip('pq:memTy:'+t,ty.indexOf(t)>=0,studyTypeNames[t]||t,cnt)}).join('')+'</div></section>':'';
 const rangeTxt=studyRangeText(bank,d);
 const sum=n?'<div class="rg-sum"><b>'+n+'</b><span>题 · '+hEsc(rangeTxt)+'</span></div>':'<div class="rg-sum zero"><b>0</b><span>题 · '+hEsc(rangeTxt)+'，没有符合条件的题目</span></div>';
 const primary=n?(same?hButton('pq:memResume:'+bank.id,'继续背诵 · 第 '+(mem.pos+1)+' / '+mem.order.length+' 题','primary'):hButton('pq:memGo','开始背诵 · '+n+' 题','primary')):'<button type="button" class="btn primary" disabled>没有可背诵的题目</button>';
 const resume=mem&&!same?hButton('pq:memResume:'+bank.id,'继续上次背诵（第 '+(mem.pos+1)+' / '+mem.order.length+' 题）','secondary rg-resume'):'';
 const note=mem&&!same?'<p class="rg-note">开始后会用新范围替换上次进度（上次背到第 '+(mem.pos+1)+' / '+mem.order.length+' 题）。</p>':other?'<p class="rg-note">开始后会替换当前进行中的练习（第 '+(other.pos+1)+' / '+other.order.length+' 题）。</p>':'';
 const empty=chs.length<2&&tys.length<2?'<p class="muted rg-empty">这份题库只有一种题型、一个章节，不用再分范围，直接开始就行。</p>':'';
 const keep=document.querySelector('.sheet .sheet-body'),top=keep?keep.scrollTop:0;
 openSheet('选择背诵范围','<div class="rg-sheet"><p class="rg-lede"><b>'+hEsc(bank.name)+'</b><span>共 '+pool.length+' 道可背题</span></p>'+empty+chRow+tyRow+sum+note+primary+resume+'<div class="rg-cancel">'+hButton('sheet:close','取消','quiet')+'</div></div>');
 const body=document.querySelector('.sheet .sheet-body');if(body&&top)body.scrollTop=top;
}
function openStudyRange(bankId){
 const bank=bankById(bankId)||bankById(app.currentBankId)||bankById(activeStudyBankId());if(!bank)return showToast('请先选择一份题库');
 const mem=studyMemorySession(bank.id),base=mem?studyRangeOf(bank,mem):{chapters:[],types:[]};
 studyRangeDraft={bankId:bank.id,chapters:(base.chapters||[]).slice(),types:(base.types||[]).slice()};
 paintStudyRange();
}
function startExam(bankId,count,minutes){
 const b=bankById(bankId);if(!b)return showToast('题库不存在');if(!app.sessions[bankId])app.sessions[bankId]={practice:null,exam:null};
 const previous=app.sessions[bankId].exam;if(previous){studyNavigate(bankId,'exam');if(previous.deadline<=Date.now())finishStudyExam(bankId,true);return}
 const ready=studyQuestionIds(bankId);if(!Number.isInteger(count)||count<1||count>ready.length)return showToast('题量须在 1 至 '+ready.length+' 之间');if(!Number.isInteger(minutes)||minutes<1||minutes>180)return showToast('考试时长须为 1 至 180 分钟');
 const order=studyShuffle(ready).slice(0,count),session=studyCreate(bankId,'exam',order);session.deadline=Date.now()+minutes*60000;session.snapshots=Object.fromEntries(order.map(id=>[id,studyClone(findQuestion(id))]));session.paper=session.snapshots;app.sessions[bankId].exam=session;studyNavigate(bankId,'exam')
}
function studyCurrent(session=activeStudySession()){if(!session?.order?.length)return null;session.pos=Math.max(0,Math.min(session.pos||0,session.order.length-1));return studyQuestion(session,session.order[session.pos])}
function studyNorm(value){return String(value??'').trim().toLowerCase().replace(/\s+/g,'')}
function studyObjective(q){return ['single','multiple','judge','fill'].includes(q.type)}
function studyCorrect(q,value){
 if(!studyObjective(q))return null;
 if(q.type==='single')return Number.isInteger(value)&&value===q.answer;
 if(q.type==='judge')return typeof value==='boolean'&&value===q.answer;
 if(q.type==='multiple')return Array.isArray(value)&&JSON.stringify([...value].sort((a,b)=>a-b))===JSON.stringify([...(q.answer||[])].sort((a,b)=>a-b));
 const expected=Array.isArray(q.answer)?q.answer:[q.answer],actual=Array.isArray(value)?value:[value];return expected.length===actual.length&&expected.every((answer,i)=>Array.isArray(answer)?answer.some(a=>studyNorm(a)===studyNorm(actual[i])):studyNorm(answer)===studyNorm(actual[i]))
}
function studyHasAnswer(q,s){const value=s.answers[q.id];if(['single','judge'].includes(q.type))return value!==undefined;if(q.type==='multiple')return Array.isArray(value)&&value.length>0;if(q.type==='fill'){const count=Array.isArray(q.answer)?q.answer.length:1;return Array.isArray(value)&&value.length===count&&value.every(a=>String(a??'').trim())}return typeof value==='string'&&!!value.trim()}
function studyRevealed(q,s){return s.mode==='memory'||s.mode!=='exam'&&(s.submitted[q.id]||s.revealed[q.id])}
function studyOptionOrder(q,s){if(!s.optionOrder[q.id]){const order=q.options.map((_,i)=>i);s.optionOrder[q.id]=app.settings.shuffle&&!q.options.some(x=>/以上|上述|[ABCD]项/.test(x))?studyShuffle(order):order;studySave()}return s.optionOrder[q.id]}
function studyAnswerText(q,value=q.answer){
 if(value===undefined||value===null)return '未作答';
 if(q.type==='single')return Number.isInteger(value)&&q.options[value]!==undefined?String.fromCharCode(65+value)+' · '+q.options[value]:'未作答';
 if(q.type==='multiple')return Array.isArray(value)?value.map(i=>String.fromCharCode(65+i)+' · '+(q.options[i]||'')).join('\n'):'未作答';
 if(q.type==='judge')return value===true?'正确':value===false?'错误':'未作答';
 if(q.type==='fill')return (Array.isArray(value)?value:[value]).map((v,i)=>'第 '+(i+1)+' 空　'+(Array.isArray(v)?v.join(' / '):v||'未填写')).join('\n');if((q.type==='short'||q.type==='essay')&&!String(value??'').trim())return '（本题未提供参考答案）';return String(value)
}
function studyImages(q,session){return (q.imageIds||[]).map((id,i)=>{const url=assetUrl(id);return url?hButton('pq:image:'+id,`<img src="${hEsc(url)}" alt="题目配图 ${i+1}，点击放大"><small>${hIcon('zoom',12)} 点击查看原图</small>`,'study-image'):''}).join('')}
function studyRecordAnswer(q,s,value){
 if(s.submitted[q.id])return;
 s.submitted[q.id]=true;s.revealed[q.id]=true;
 const r=recordFor(q.id),correct=studyCorrect(q,value);r.attempts.push({at:Date.now(),mode:s.mode,answer:studyClone(value),correct});
 if(correct===false){r.mistakes++;r.mastery='pending'}else if(correct===true&&r.mastery!=='mastered')r.mastery='learning';
 studySave()
}
function studyAnswerArea(q,s){
 const value=s.answers[q.id],locked=s.mode==='memory'||s.mode!=='exam'&&!!s.submitted[q.id],revealed=studyRevealed(q,s);
 if(['single','multiple','judge'].includes(q.type)){
 const order=q.type==='judge'?[0,1]:studyOptionOrder(q,s);return `<div class="study-options">${order.map((index,display)=>{const val=q.type==='judge'?index===0:index,label=q.type==='judge'?(index===0?'正确':'错误'):q.options[index],chosen=q.type==='multiple'?Array.isArray(value)&&value.includes(index):value===val,correct=q.type==='multiple'?(q.answer||[]).includes(index):q.answer===val;return hButton('pq:option:'+index,`<span class="study-key ${q.type==='multiple'?'square':''}">${q.type==='judge'?hIcon(index===0?'check':'close',15):String.fromCharCode(65+display)}</span><span>${hRich(label)}</span>${revealed&&correct?hIcon('check',17):chosen?hIcon('check',16):''}`,'study-option '+(chosen?'selected ':'')+(revealed?(correct?'correct':chosen?'incorrect':''):'')+(locked?' locked':''))}).join('')}</div>`
 }
 if(s.mode==='memory')return '';
 if(q.type==='fill'){const answers=Array.isArray(value)?value:[],count=Array.isArray(q.answer)?q.answer.length:1;return `<div class="study-fill">${Array.from({length:count},(_,i)=>`<label><span>第 ${i+1} 空</span><input class="field" data-input="study:fill:${i}" maxlength="1000" placeholder="填写答案" value="${hEsc(answers[i]||'')}" ${locked?'readonly':''}></label>`).join('')}<p class="muted">忽略空格和大小写核对参考答案。</p></div>`}
 return `<div class="study-written"><label class="label">我的作答</label><textarea class="field" data-input="study:text" rows="6" maxlength="20000" placeholder="按要点组织答案，可分段填写" ${locked?'readonly':''}>${hEsc(value||'')}</textarea><p class="muted">主观题对照参考答案自评，不计入客观正确率。</p></div>`
}
function studyReference(q,s){if(!studyRevealed(q,s))return '';const objective=studyObjective(q),correct=studyCorrect(q,s.answers[q.id]),grade=s.selfGrades[q.id];return `<section class="study-reference"><div class="row between"><b>${s.mode==='memory'?'参考答案':objective?(correct?'回答正确':'答案已提交'):'对照参考答案'}</b>${hTag(s.mode==='memory'?'背诵自评':objective?'客观判分':'主观自评')}</div><p>${hRich(studyAnswerText(q))}</p>${q.analysis?`<div class="study-analysis"><b>解析</b><p>${hRich(q.analysis)}</p></div>`:'<p class="muted">暂无解析，可以在题库编辑中补充。</p>'}${!objective||s.mode==='memory'?`<div class="study-selfgrades">${[['known','会了'],['vague','模糊'],['unknown','不会']].map(([key,label])=>hButton('pq:grade:'+key,label,grade===key?'active':'')).join('')}</div>`:''}</section>`}
function studyTimerText(s){const left=Math.max(0,Math.ceil((s.deadline-Date.now())/1000));return String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0')}
function renderPractice(){
 const s=activeStudySession(),q=studyCurrent(s),bank=bankById(activeStudyBankId());
 if(!s||!q)return `<div class="v5-page study-empty">${hEmpty('这轮练习已经结束','可回到题库开始新一轮，或查看错题与收藏。')}${hButton('pq:library','返回题库','primary')}</div>`;
 if(s.mode==='exam'&&s.deadline<=Date.now()){setTimeout(()=>finishStudyExam(s.bankId,true),0);return `<div class="v5-page">${hEmpty('考试时间已到','正在根据已保存作答结算试卷。')}</div>`}
 const r=studyRecord(q),revealed=studyRevealed(q,s),subjective=!studyObjective(q),last=s.pos===s.order.length-1;
 const primary=s.mode==='exam'?hButton(last?'pq:handin':'pq:next',last?'检查并交卷':'保存并下一题','primary'):s.mode==='memory'?hButton(last?'pq:finishPractice':'pq:next',last?'完成本轮':'下一题','primary'):!revealed?hButton('pq:submit',subjective?'保存作答并对照':'提交答案','primary'):hButton(last?'pq:finishPractice':'pq:next',last?'完成本轮':'下一题','primary');
 return `<div class="study-page"><header class="study-top"><div><span>${hEsc(bank?.name||'本轮复习')}</span><b>${({daily:'顺序练习',random:'随机练习',memory:'背诵模式',exam:'模拟考试'})[s.mode]}</b></div><div class="row">${hButton('pq:settings',hIcon('settings',18),'icon')}${hButton('pq:card',hIcon('grid',17)+' 答题卡','outline study-card-trigger')}</div></header><div class="study-question-body"><div class="study-progress-text"><span><b>${String(s.pos+1).padStart(2,'0')}</b> / ${s.order.length} 题</span>${s.mode==='exam'?'<b id="study-timer">'+studyTimerText(s)+'</b>':'<span>'+(s.mode==='memory'?'答案已展开，可直接自评':'作答自动保留')+'</span>'}</div><div class="study-progress"><i style="width:${100*(s.pos+1)/s.order.length}%"></i></div><div class="study-type">${hTag(studyTypeNames[q.type])}<span>${hEsc(q.chapter||'全部章节')}</span></div><h2 class="study-stem" style="font-size:${[17,19,22,25][app.settings.font]||19}px">${hRich(q.stem)}</h2>${studyImages(q,s)}${q.type==='multiple'&&s.mode!=='memory'?'<p class="study-instruction">本题可选多项，选好后提交。</p>':''}${studyAnswerArea(q,s)}${studyReference(q,s)}</div><footer class="study-bottom"><div class="study-tools">${hButton('pq:favorite',hIcon('star',16)+(r.favorite?' 已收藏':' 收藏'),r.favorite?'active':'')}${hButton('pq:uncertain',hIcon('help',16)+(r.uncertain?' 不确定':' 标记不确定'),r.uncertain?'active':'')}${hButton('pq:note',hIcon('edit',16)+(r.note?' 笔记':' 记笔记'))}</div>${primary}<div class="study-prev-next">${hButton('pq:prev','‹ 上一题',s.pos===0?'disabled':'')}<span>${hButton('pq:card',hIcon('grid',13)+' '+(s.pos+1)+' / '+s.order.length,'quiet')}</span>${hButton(last?(s.mode==='exam'?'pq:handin':'pq:finishPractice'):'pq:next',last?'结束 ›':'下一题 ›','')}</div></footer></div>`
}
function renderExamSetup(bankId){
 const b=bankById(bankId||app.currentBankId);if(!b)return `<div class="v5-page">${hEmpty('还没有题库','先导入或新增题目后再组卷。')}</div>`;
 const ids=studyQuestionIds(b.id),existing=app.sessions?.[b.id]?.exam,history=app.exams.filter(x=>x.bankId===b.id).slice(0,5);
 return `<div class="v5-page study-exam-setup"><div class="page-head"><div class="eyebrow">模拟考试</div><h1>组一张期末试卷</h1><p>${hEsc(b.name)} · ${ids.length} 道可用题</p></div>${existing?`<div class="card soft"><b>有一场未完成考试</b><p>离开仍按截止时间计时，答卷与题目快照已保存。</p>${hButton('pq:resumeExam:'+b.id,'返回考试','primary')}</div>`:`<div class="card"><label class="label">试题数量<input id="exam-count" class="field" type="number" min="1" max="${ids.length}" value="${Math.min(ids.length,10)}"></label><label class="label">考试时间，分钟<input id="exam-minutes" class="field" type="number" min="1" max="180" value="30"></label><p class="muted">交卷前不显示答案。简答及综合大题交卷后对照参考答案自评。</p>${ids.length?hButton('pq:beginExam:'+b.id,'开始考试','primary'):hEmpty('当前没有可用题目','先在题库管理中补齐答案。')}</div>`}<h3 class="study-section-title">历史考试</h3>${history.length?history.map(x=>hButton('pq:history:'+x.id,`<span><b>${hEsc(new Date(x.finishedAt).toLocaleString())}</b><small>客观题答对 ${x.correct} · 共 ${x.total} 题</small></span>${hIcon('next',15)}`,'study-history-row')).join(''):hEmpty('还没有考试记录','完成一场模拟考试后会保留当时的试卷和作答。')}</div>`
}
function studyCard(){const s=activeStudySession();if(!s)return;openSheet('答题卡',`<p class="muted">${s.mode==='exam'?'蓝色为已作答，交卷前可修改。':'点选题号跳转，已提交题目可回看答案。'}</p><div class="study-answercard">${s.order.map((id,i)=>{const q=studyQuestion(s,id),answered=q&&studyHasAnswer(q,s);return hButton('pq:jump:'+i,String(i+1),(i===s.pos?'current ':'')+(answered?'answered':''))}).join('')}</div>${hButton('sheet:close','返回作答','secondary')}`)}
function studyExamConfirm(){const s=activeStudySession();if(!s||s.mode!=='exam')return;const unanswered=s.order.filter(id=>!studyHasAnswer(studyQuestion(s,id),s)).length;openSheet('确认交卷',`<div class="card soft"><b>${unanswered?'还有 '+unanswered+' 道题未作答':'全部题目已作答'}</b><p>交卷后保存当时的试卷和答案。主观题可继续对照参考答案自评。</p></div>${hButton('pq:finishExam','确认交卷','primary')}${hButton('sheet:close','继续作答','secondary')}`)}
function studyRecordExamItem(q,value,mode='exam'){const live=findQuestion(q.id);if(!live||live.revision!==q.revision||JSON.stringify([live.stem,live.options,live.answer])!==JSON.stringify([q.stem,q.options,q.answer]))return;const r=recordFor(q.id),correct=studyCorrect(q,value);r.attempts.push({at:Date.now(),mode,answer:studyClone(value),correct});if(correct===false){r.mistakes++;r.mastery='pending'}else if(correct===true&&r.mastery!=='mastered')r.mastery='learning'}
function finishStudyExam(bankId,timedOut=false){
 const s=app.sessions?.[bankId]?.exam;if(!s)return;
 const b=bankById(bankId),items=s.order.map(id=>{const q=studyQuestion(s,id),value=s.answers[id];return {question:studyClone(q),answer:value===undefined?null:studyClone(value),correct:studyCorrect(q,value),optionOrder:s.optionOrder[id]||q.options.map((_,i)=>i),...(s.selfGrades[id]?{selfGrade:s.selfGrades[id]}:{})}});
 const result={id:uid('exam'),bankId,bankName:b?.name||'历史题库',startedAt:s.startedAt,finishedAt:Date.now(),total:items.length,correct:items.filter(x=>x.correct===true).length,items};
 items.forEach(x=>studyRecordExamItem(x.question,x.answer));app.exams.unshift(result);app.sessions[bankId].exam=null;studySave();closeSheet();
 if(typeof navigate==='function')navigate('history',{id:result.id});else showExamHistory(result.id);
 if(timedOut)showToast('考试时间已到，已按保存的答案自动交卷')
}
function renderExamResult(id){
 const e=app.exams.find(x=>x.id===(id||studyParams().id));if(!e)return `<div class="v5-page">${hEmpty('记录不存在','返回题库查看其他考试。')}</div>`;
 const objective=e.items.filter(x=>studyObjective(x.question)),subjective=e.items.filter(x=>!studyObjective(x.question));
 return `<div class="v5-page study-result"><div class="page-head"><div class="eyebrow">考试记录</div><h1>${hEsc(e.bankName)}</h1><p>${hEsc(new Date(e.finishedAt).toLocaleString())} · 当时试卷快照</p></div><div class="study-score"><b>${objective.length?Math.round(e.correct*100/objective.length)+'%':'—'}</b><span>客观题正确率 · ${e.correct} / ${objective.length}</span><small>另有 ${subjective.length} 道主观题需对照自评</small></div><div class="stack">${e.items.map((item,i)=>{const q=item.question;return `<article class="card"><div class="row between">${hTag(studyTypeNames[q.type])}<span class="muted">第 ${i+1} 题</span></div><h3>${hRich(q.stem)}</h3>${studyImages(q)}<div class="study-exam-answer"><b>你的答案</b><p>${hRich(studyAnswerText(q,item.answer))}</p><b>参考答案</b><p>${hRich(studyAnswerText(q))}</p><p>${hRich(q.analysis||'暂无解析')}</p></div>${!studyObjective(q)?`<div class="study-selfgrades">${[['known','会了'],['vague','模糊'],['unknown','不会']].map(([key,label])=>hButton('pq:examGrade:'+e.id+':'+i+':'+key,label,item.selfGrade===key?'active':'')).join('')}</div>`:`<p class="study-verdict ${item.correct?'good':'bad'}">${item.correct?'回答正确':'需要复习'}</p>`}</article>`}).join('')}</div>${hButton('pq:library','返回题库','secondary')}</div>`
}
function renderExamHistory(id){return renderExamResult(id)}
function showExamHistory(id){navigate('history',{id})}
function finishStudyPractice(){
 const s=activeStudySession();if(!s||s.mode==='exam')return;
 const done=s.order.filter(id=>s.submitted[id]||s.selfGrades[id]),objective=s.order.map(id=>studyQuestion(s,id)).filter(q=>q&&studyObjective(q)&&s.submitted[q.id]),correct=objective.filter(q=>studyCorrect(q,s.answers[q.id])).length;
 const bankId=s.bankId;studyLastFinished={bankId,mode:s.mode,order:s.order.slice()};app.sessions[bankId].practice=null;studySave();studyRefresh();openSheet('本轮练习结束',`<div class="study-score"><b>${done.length}</b><span>本轮已完成 / ${s.order.length} 题</span><small>${s.mode==='memory'?'背诵自评不计入客观正确率':'客观题答对 '+correct+' / '+objective.length}</small></div><p class="muted">未作答的题目没有计入本轮正确率，错题与收藏仍保留。</p>${hButton('pq:again',s.mode==='memory'?'再背一轮':'再练一轮','primary')}${hButton('rv:open:mistakes','查看错题本','secondary')}${hButton('pq:library','返回题库','quiet')}`)
}
function studyGrade(q,s,grade){const first=s.selfGrades[q.id]===undefined;s.selfGrades[q.id]=grade;const r=studyRecord(q);if(first&&s.mode==='memory'&&findQuestion(q.id))r.attempts.push({at:Date.now(),mode:'memory',answer:null,correct:null});if(grade==='known'){r.mastery='mastered';r.uncertain=false}else{r.mastery=grade==='vague'?'learning':'pending';r.uncertain=true}studySave()}
function practiceInput(name,value){
 if(!String(name).startsWith('study:'))return false;const s=activeStudySession(),q=studyCurrent(s);if(!s||!q||s.mode!=='exam'&&s.submitted[q.id])return true;
 const [,key,num]=name.split(':');if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(String(value))){showToast('作答包含不支持的控制字符，请整理后填写');return true}if(key==='fill'){const i=Number(num);if(!Number.isInteger(i)||i<0||i>30)return true;const count=Array.isArray(q.answer)?q.answer.length:1;const values=Array.from({length:count},(_,index)=>String(s.answers[q.id]?.[index]??''));values[i]=String(value).slice(0,1000);s.answers[q.id]=values}else if(key==='text')s.answers[q.id]=String(value).slice(0,20000);else return false;studySave();return true
}
function practiceAction(action){
 if(!String(action).startsWith('pq:'))return false;const [,cmd,...parts]=action.split(':'),value=parts[0],s=activeStudySession(),q=studyCurrent(s);
 clearTimeout(studyAutoTimer);
 if(cmd==='library'){closeSheet();navigate('library');return true}
 if(cmd==='restart'){closeSheet();startStudy(value||app.currentBankId,app.settings.mode||'daily',studyQuestionIds(value||app.currentBankId));return true}
 if(cmd==='memPick'){openStudyRange(value||activeStudyBankId());return true}
 if(cmd==='memCh'||cmd==='memTy'){
  const d=studyRangeDraft,bk=d&&bankById(d.bankId);if(!bk)return true;
  if(cmd==='memCh'){const list=studyRangeChapters(bk);if(value==='all')d.chapters=[];else{const c=list[Number(value)];if(c==null)return true;d.chapters=d.chapters.indexOf(c)>=0?d.chapters.filter(x=>x!==c):list.filter(x=>x===c||d.chapters.indexOf(x)>=0)}}
  else{const list=studyRangeTypes(bk);if(value==='all')d.types=[];else if(list.indexOf(value)>=0)d.types=d.types.indexOf(value)>=0?d.types.filter(x=>x!==value):list.filter(x=>x===value||d.types.indexOf(x)>=0)}
  paintStudyRange();return true;
 }
 if(cmd==='memGo'){
  const d=studyRangeDraft,bk=d&&bankById(d.bankId);if(!bk)return true;
  const ids=studyRangeIds(bk,d);if(!ids.length){showToast('没有符合条件的题目，换个章节或题型');return true}
  const mem=studyMemorySession(bk.id);closeSheet();
  if(mem&&studyRangeSame(mem.order,ids)){studyNavigate(bk.id,'practice');return true}
  startStudy(bk.id,'memory',ids);return true;
 }
 if(cmd==='memResume'){const bk=bankById(value),mem=bk&&studyMemorySession(bk.id);if(!mem)return true;closeSheet();studyNavigate(bk.id,'practice');return true}
 if(cmd==='again'){
  closeSheet();const f=studyLastFinished;if(!f||!bankById(f.bankId)){showToast('原题库已移除，请重新开始');return true}
  startStudy(f.bankId,f.mode||app.settings.mode||'daily',f.order);return true;
 }
 if(cmd==='history'){showExamHistory(value);return true}
 if(cmd==='beginExam'){startExam(value,Number(document.querySelector('#exam-count')?.value),Number(document.querySelector('#exam-minutes')?.value));return true}
 if(cmd==='resumeExam'){const existing=app.sessions?.[value]?.exam;if(existing){studyNavigate(value,'exam');if(existing.deadline<=Date.now())finishStudyExam(value,true)}return true}
 if(cmd==='examGrade'){const e=app.exams.find(x=>x.id===value),item=e?.items[Number(parts[1])],grade=parts[2];if(item&&['known','vague','unknown'].includes(grade)){item.selfGrade=grade;if(findQuestion(item.question.id)){const r=recordFor(item.question.id);r.mastery=grade==='known'?'mastered':grade==='vague'?'learning':'pending';r.uncertain=grade!=='known'}studySave();studyRefresh()}return true}
 if(cmd==='finishExam'){if(s?.mode==='exam')finishStudyExam(s.bankId);return true}
 if(!s||!q)return true;
 if(s.mode==='exam'&&s.deadline<=Date.now()){finishStudyExam(s.bankId,true);return true}
 if(cmd==='image'){const url=assetUrl(value);if(url)openSheet('题目原图',`<img class="study-full-image" src="${hEsc(url)}" alt="题目配图">${hButton('sheet:close','返回题目','secondary')}`);return true}
 if(cmd==='card'){studyCard();return true}
 if(cmd==='handin'){studyExamConfirm();return true}
 if(cmd==='finishPractice'){finishStudyPractice();return true}
 if(['note','saveNote','favorite','uncertain'].includes(cmd)&&!findQuestion(q.id)){showToast('原题已移除，这场考试仍保留原试卷');return true}
 if(cmd==='note'){const note=recordFor(q.id).note||'';openSheet('个人笔记',`<p class="muted">${hRich(q.stem)}</p><textarea id="study-note" class="field" maxlength="20000" rows="7">${hEsc(note)}</textarea><p class="muted">最多 20,000 字，笔记与原题独立保存。</p>${hButton('pq:saveNote','保存笔记','primary')}${hButton('sheet:close','取消','secondary')}`);return true}
 if(cmd==='saveNote'){const note=document.querySelector('#study-note')?.value||'';if(note.length>20000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(note)){showToast('笔记过长或含不支持字符，请整理后再保存');return true}recordFor(q.id).note=note;studySave();closeSheet();studyRefresh();return true}
 if(cmd==='favorite'){const r=recordFor(q.id);r.favorite=!r.favorite;studySave();studyRefresh();showToast(r.favorite?'已加入收藏夹':'已取消收藏，原题仍保留');return true}
 if(cmd==='uncertain'){const r=recordFor(q.id);r.uncertain=!r.uncertain;studySave();studyRefresh();return true}
 if(cmd==='settings'){const sb=bankById(s.bankId);const rangeRow=s.mode==='memory'&&sb?`<div class="rg-cur"><div class="rg-cur-t"><b>当前背诵范围</b><span>${hEsc(studyRangeText(sb,studyRangeOf(sb,s)))} · ${s.order.length} 题</span></div>${hButton('pq:memPick:'+sb.id,'重新选择','outline')}</div>`:'';openSheet('练习设置',`<p class="muted">本场考试或本轮题序不会因偏好改变而重排。新一轮会采用新设置。</p>${rangeRow}<div class="study-settings-row">${hButton('pq:setting:autoNext','答对自动下一题 '+(app.settings.autoNext?'开':'关'),'outline')}${hButton('pq:setting:shuffle','打乱选项 '+(app.settings.shuffle?'开':'关'),'outline')}</div>${hButton('sheet:close','完成','primary')}`);return true}
 if(cmd==='setting'){if(['autoNext','shuffle'].includes(value))app.settings[value]=!app.settings[value];studySave();closeSheet();practiceAction('pq:settings');return true}
 if(cmd==='option'){
  if(s.mode==='memory'||s.mode!=='exam'&&s.submitted[q.id])return true;const index=Number(value);if(!Number.isInteger(index))return true;
  if(q.type==='judge')s.answers[q.id]=index===0;else if(q.type==='multiple'){const chosen=s.answers[q.id]||[];s.answers[q.id]=chosen.includes(index)?chosen.filter(i=>i!==index):[...chosen,index]}else if(q.type==='single'&&index>=0&&index<q.options.length)s.answers[q.id]=index;else return true;
  if(s.mode!=='exam'&&['single','judge'].includes(q.type))studyRecordAnswer(q,s,s.answers[q.id]);studySave();studyRefresh();
  if(s.mode!=='exam'&&app.settings.autoNext&&studyCorrect(q,s.answers[q.id])===true){const id=q.id,sessionId=s.id;studyAutoTimer=setTimeout(()=>{const live=activeStudySession();if(live?.id===sessionId&&studyCurrent(live)?.id===id)practiceAction('pq:next')},900)}return true
 }
 if(cmd==='submit'){if(s.mode==='exam'){studyExamConfirm();return true}if(!studyHasAnswer(q,s)){showToast('请先填写或选择答案');return true}studyRecordAnswer(q,s,s.answers[q.id]);studyRefresh();return true}
 if(cmd==='reveal'){if(s.mode!=='exam'){s.revealed[q.id]=true;studySave();studyRefresh()}return true}
 if(cmd==='grade'){if(['known','vague','unknown'].includes(value)&&studyRevealed(q,s)){studyGrade(q,s,value);studyRefresh()}return true}
 if(cmd==='prev'){if(s.pos>0)s.pos--;studySave();studyRefresh();return true}
 if(cmd==='next'){if(s.pos<s.order.length-1){s.pos++;studySave();studyRefresh()}else if(s.mode==='exam')studyExamConfirm();else finishStudyPractice();return true}
 if(cmd==='jump'){const index=Number(value);if(Number.isInteger(index)&&index>=0&&index<s.order.length){s.pos=index;studySave();closeSheet();studyRefresh()}return true}
 return true
}
setInterval(()=>{if(typeof ui!=='undefined'&&ui.screen!=='practice')return;const s=activeStudySession();if(s?.mode!=='exam')return;const timer=document.getElementById('study-timer');if(timer)timer.textContent=studyTimerText(s);if(s.deadline<=Date.now())finishStudyExam(s.bankId,true)},1000);
