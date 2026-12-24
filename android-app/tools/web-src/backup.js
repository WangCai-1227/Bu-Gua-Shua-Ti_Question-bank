/* Complete v6 package. Only explicit app fields can leave or enter the prototype. */
const V6_PACKAGE_KIND='bugua-complete-v6',V6_PACKAGE_LIMIT=80*1024*1024;
let backupCandidate=null,backupGenerated=null,backupBusy=false,backupReadToken=0;
function backupError(message){throw new Error(message||'数据包内容不完整，现有数据没有变化')}
function v6Object(value,label){if(!dataPlain(value))backupError(label+'结构无效');return value}
function v6Text(value,max,label,empty=true){if(typeof value!=='string'||value.length>max||(!empty&&!value.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))backupError(label+'内容无效');return value}
/* 清洗文本里的控制字符与不可见字符（PDF/Word 带出的换页符、零宽字符等）。
   这类字符会让保存校验失败；保存前自动修一次，避免一道题的解析把整份数据都挡住。 */
const V6_CTRL_RE=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const V6_ZERO_RE=/[\u200b-\u200d\u2060\ufeff]/;
function v6ScrubText(value){
 if(typeof value!=='string'||(!V6_CTRL_RE.test(value)&&!V6_ZERO_RE.test(value)))return value;
 return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,' ').replace(/[\u200b-\u200d\u2060\ufeff]/g,'').replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n');
}
/* 各字段的文本上限（与 sanitizeV6Data 里的校验保持一致）。
   超出上限就截断：一条异常长的解析不该让整份数据永远存不进去。 */
const V6_TEXT_CAPS={stem:20000,analysis:20000,note:20000,text:20000,options:10000,answers:10000,chapter:500,tags:100,name:200,bankName:200,fileName:1000,savedName:1000,title:200,label:200};
const V6_TEXT_DEFAULT_CAP=20000;
function v6CapText(value,key){
 if(typeof value!=='string')return value;
 const cap=V6_TEXT_CAPS[key]||V6_TEXT_DEFAULT_CAP;
 return value.length>cap?value.slice(0,cap):value;
}
/* 只读预扫描：没有脏字符/超长内容就直接返回，省掉整库深拷贝（附件 base64 很占内存） */
function v6NeedsRepair(value){
 const skip={dataUrl:1,mime:1,kind:1,version:1};
 let stack=[{node:value,key:''}];
 while(stack.length){
  const frame=stack.pop(),node=frame.node,parentKey=frame.key;
  if(!node||typeof node!=='object')continue;
  if(Array.isArray(node)){for(let i=0;i<node.length;i++){const item=node[i];if(typeof item==='string'){if(V6_CTRL_RE.test(item)||V6_ZERO_RE.test(item)||v6CapText(item,parentKey)!==item)return true}else if(item&&typeof item==='object')stack.push({node:item,key:parentKey})}continue}
  for(const key of Object.keys(node)){
   const item=node[key];
   if(typeof item==='string'){if(skip[key])continue;if(V6_CTRL_RE.test(item)||V6_ZERO_RE.test(item)||v6CapText(item,key)!==item)return true}
   else if(item&&typeof item==='object')stack.push({node:item,key});
  }
 }
 return false;
}
/* 深拷贝并清洗所有文本字段（跳过附件内容与格式字段），返回 {data,changed,scrubbed,trimmed} */
function repairV6Data(value){
 if(!v6NeedsRepair(value))return {data:value,changed:0,scrubbed:0,trimmed:0};
 let data;try{data=JSON.parse(JSON.stringify(value))}catch(error){return {data:value,changed:0,scrubbed:0,trimmed:0}}
 const skip={dataUrl:1,mime:1,kind:1,version:1};
 let changed=0,scrubbed=0,trimmed=0,stack=[{node:data,key:''}];
 const fix=(text,key)=>{
  const clean=v6ScrubText(text),cap=v6CapText(clean,key);
  if(clean!==text)scrubbed++;
  if(cap!==clean)trimmed++;
  if(cap!==text)changed++;
  return cap;
 };
 while(stack.length){
  const {node,key:parentKey}=stack.pop();
  if(!node||typeof node!=='object')continue;
  if(Array.isArray(node)){for(let i=0;i<node.length;i++){const item=node[i];if(typeof item==='string')node[i]=fix(item,parentKey);else if(item&&typeof item==='object')stack.push({node:item,key:parentKey})}continue}
  for(const key of Object.keys(node)){
   const item=node[key];
   if(typeof item==='string'){if(skip[key])continue;node[key]=fix(item,key)}
   else if(item&&typeof item==='object')stack.push({node:item,key});
  }
 }
 return {data,changed,scrubbed,trimmed};
}
function v6Id(value,label,empty=false){v6Text(value,160,label,empty);if(value===''&&empty)return value;if(!/^[A-Za-z0-9_.:-]+$/.test(value)||['__proto__','prototype','constructor'].includes(value))backupError(label+'标识无效');return value}
function v6Number(value,min,max,label){if(!Number.isFinite(value)||value<min||value>max)backupError(label+'超出有效范围');return value}
function v6Integer(value,min,max,label){if(!Number.isSafeInteger(value))backupError(label+'必须为整数');return v6Number(value,min,max,label)}
function v6Time(value,label){return v6Number(value,0,8640000000000000,label)}
function v6Bool(value,label){if(typeof value!=='boolean')backupError(label+'无效');return value}
function v6Array(value,max,label){if(!Array.isArray(value)||value.length>max)backupError(label+'列表无效');return value}
function v6Unique(items,label){if(new Set(items).size!==items.length)backupError(label+'包含重复标识');return items}
function v6RefList(value,refs,label,max=1000){return v6Unique(v6Array(value,max,label).map(id=>{v6Id(id,label);if(!refs.has(id))backupError(label+'引用不存在内容');return id}),label)}
function v6TypedValue(value,label,depth=0){
 if(depth>2)backupError(label+'嵌套过深');
 if(value===null||value===undefined)return null;
 if(typeof value==='boolean')return value;
 if(typeof value==='number')return v6Integer(value,0,1000000,label);
 if(typeof value==='string')return v6Text(value,20000,label);
 if(Array.isArray(value))return v6Array(value,64,label).map(item=>v6TypedValue(item,label,depth+1));
 backupError(label+'格式无效');
}
function v6UserAnswer(value,q,label){
 if(value===null||value===undefined)return null;
 const answer=v6TypedValue(value,label);
 if(q.type==='single'){if(!Number.isInteger(answer)||answer<0||answer>=q.options.length)backupError(label+'与题目选项不匹配')}
 else if(q.type==='multiple'){if(!Array.isArray(answer)||new Set(answer).size!==answer.length||answer.some(i=>!Number.isInteger(i)||i<0||i>=q.options.length))backupError(label+'包含无效多选选项')}
 else if(q.type==='judge'){if(typeof answer!=='boolean')backupError(label+'不是判断结果')}
 else if(q.type==='fill'){if(!Array.isArray(answer)||answer.length>q.answer.length||answer.some(text=>typeof text!=='string'))backupError(label+'与填空数量不匹配')}
 else if(typeof answer!=='string')backupError(label+'不是文字作答');
 return answer;
}
function v6Question(value,assets,{bankId=null,draft=false,snapshot=false}={}){
 v6Object(value,'题目');const type=value.type;if(!DATA_TYPES.includes(type))backupError('题型不受支持');
 const id=v6Id(value.id,'题目'),actualBank=v6Id(value.bankId??bankId??'','所属题库',draft||snapshot);
 if(bankId!==null&&!snapshot&&actualBank!==bankId)backupError('题目归属题库不一致');
 const stem=v6Text(value.stem,20000,'题干',false),options=v6Array(value.options||[],16,'选项').map(text=>v6Text(text,10000,'选项',draft));
 const ready=v6Bool(value.ready??true,'题目可用状态'),answer=v6TypedValue(value.answer,'参考答案');
 const choice=type==='single'||type==='multiple';if(choice&&!draft&&(options.length<2||options.length>8))backupError('选择题需要 2 至 8 个选项');
 let valid=true;
 const validOptions=options.length>=2&&options.length<=8&&options.every(x=>x.trim());
 if(type==='single')valid=validOptions&&Number.isInteger(answer)&&answer>=0&&answer<options.length;
 else if(type==='multiple')valid=validOptions&&Array.isArray(answer)&&answer.length>0&&new Set(answer).size===answer.length&&answer.every(index=>Number.isInteger(index)&&index>=0&&index<options.length);
 else if(type==='judge')valid=typeof answer==='boolean';
 else if(type==='fill')valid=Array.isArray(answer)&&answer.length>0&&answer.length<=32&&answer.every(item=>typeof item==='string'?!!item.trim():Array.isArray(item)&&item.length>0&&item.every(text=>typeof text==='string'&&text.trim()));
 else valid=typeof answer==='string'&&!!answer.trim()||((type==='short'||type==='essay')&&value.emptyAccepted===true&&!String(answer??'').trim());
 if(ready&&!valid)backupError('可用题目的参考答案与题型不匹配');
 if(!draft&&!snapshot&&(!ready||!valid))backupError('缺参考答案的题目只能保存在待处理草稿中');
 if(snapshot&&!valid)backupError('历史试题缺少有效参考答案');
 const result={id,bankId:actualBank,type,stem,options,answer,analysis:v6Text(value.analysis??'',20000,'解析'),chapter:v6Text(value.chapter??'全部章节',500,'章节'),tags:v6Unique(v6Array(value.tags||[],40,'标签').map(tag=>v6Text(tag,100,'标签',false)),'标签'),imageIds:v6RefList(value.imageIds||[],assets,'图片',100),ready,revision:v6Integer(value.revision??1,1,1000000,'题目修订号')};
 if((type==='short'||type==='essay')&&value.emptyAccepted===true)result.emptyAccepted=true;
 if(value.figurePending===true)result.figurePending=true;
 return result;
}
function v6Asset(value,key){
 v6Object(value,'附件');const id=v6Id(value.id,'附件');if(id!==key)backupError('附件标识与字段不一致');
 const mime=v6Text(value.mime,100,'附件格式',false),role=value.role;if(!['image','source'].includes(role))backupError('附件用途无效');
 if(!['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain','text/markdown'].includes(mime))backupError('附件格式不受支持');
 const dataUrl=v6Text(value.dataUrl,V6_PACKAGE_LIMIT,'附件内容',false),prefix='data:'+mime+';base64,';
 if(!dataUrl.startsWith(prefix)||!/^[A-Za-z0-9+/=\r\n]+$/.test(dataUrl.slice(prefix.length)))backupError('附件内容编码无效');
 if(role==='image'&&!mime.startsWith('image/'))backupError('题目图片必须是图片附件');
 const result={id,name:v6Text(value.name,500,'附件名称',false),mime,dataUrl,role};
 if(value.page!==undefined)result.page=v6Integer(value.page,1,100000,'附件页码');
 return result;
}
function v6Session(value,bankId,questions,assets,depth=0){
 if(value===null||value===undefined)return null;
 v6Object(value,'练习进度');if(depth>1)backupError('练习进度嵌套过深');
 const mode=value.mode||'daily';if(!['daily','random','memory','exam','wrong','favorites','likes','review'].includes(mode))backupError('练习模式无效');
 if(depth&&mode==='exam')backupError('考试不能嵌套另一场考试');
 const order=v6Unique(v6Array(value.order,20000,'练习题序').map(id=>v6Id(id,'练习题目')),'练习题序');if(!order.length)backupError('练习题序为空');
 const rawPaper=value.snapshots??value.paper;let paper={};if(rawPaper!==undefined&&rawPaper!==null){v6Object(rawPaper,'试卷快照');for(const [id,q] of Object.entries(rawPaper)){v6Id(id,'快照题目');if(!order.includes(id))backupError('试卷快照含未知题目');paper[id]=v6Question(q,assets,{snapshot:true});if(paper[id].id!==id)backupError('试卷快照标识不一致')}}
 if(mode==='exam')for(const id of order){if(!paper[id]){const q=questions.get(id);if(!q)backupError('考试缺少独立题目快照');paper[id]=dataClone(q)}}
 const questionAt=id=>paper[id]||questions.get(id);
 for(const id of order)if(!questionAt(id))backupError('练习引用已不存在的题目');
 function map(raw,label,convert){const result={};v6Object(raw||{},label);for(const [id,item] of Object.entries(raw||{})){v6Id(id,label);if(!order.includes(id))backupError(label+'引用不在本次练习中');result[id]=convert(item,id)}return result}
 const result={mode,order,pos:v6Integer(value.pos??0,0,order.length-1,'练习位置'),answers:map(value.answers,'已保存作答',(item,id)=>v6UserAnswer(item,questionAt(id),'已保存作答')),submitted:map(value.submitted,'已提交标记',item=>v6Bool(item,'已提交标记')),revealed:map(value.revealed,'答案展开标记',item=>v6Bool(item,'答案展开标记')),selfGrades:map(value.selfGrades,'自评',item=>{if(!['known','vague','unknown'].includes(item))backupError('自评无效');return item}),optionOrder:map(value.optionOrder||value.options,'选项顺序',(item,id)=>{const q=questionAt(id),indices=v6Unique(v6Array(item,8,'选项顺序').map(index=>v6Integer(index,0,q.options.length-1,'选项序号')),'选项顺序');if(indices.length!==q.options.length)backupError('选项顺序不完整');return indices})};
 if(value.id!==undefined)result.id=v6Id(value.id,'练习');
 if(value.bankId!==undefined){if(value.bankId!==bankId)backupError('练习所属题库不一致');result.bankId=bankId}
 for(const field of ['startedAt','updatedAt'])if(value[field]!==undefined)result[field]=v6Time(value[field],'练习时间');
 if(value.until!==undefined&&value.until!==null)result.until=v6Time(value.until,'考试截止时间');
 if(value.deadline!==undefined)result.deadline=value.deadline===null?null:v6Time(value.deadline,'考试截止时间');
 if(mode==='exam'&&result.deadline===undefined&&result.until!==undefined)result.deadline=result.until;
 if(mode==='exam'&&!Number.isFinite(result.deadline))backupError('考试缺少截止时间');
 if(mode==='exam'||Object.keys(paper).length){result.paper=paper;result.snapshots=paper}else if(value.snapshots===null)result.snapshots=null;
 if(value.saved!==undefined)result.saved=v6Session(value.saved,bankId,questions,assets,depth+1);
 if(value.finished!==undefined)result.finished=v6Bool(value.finished,'结束标记');
 return result;
}
function sanitizeV6Data(value){
 v6Object(value,'学习数据');if(value.version!==6)backupError('仅支持第六轮完整原型的数据版本');
 const assets={},rawAssets=v6Object(value.assets||{},'附件');if(Object.keys(rawAssets).length>3000)backupError('附件过多');
 for(const [id,asset] of Object.entries(rawAssets)){v6Id(id,'附件');assets[id]=v6Asset(asset,id)}
 const assetIds=new Set(Object.keys(assets)),questions=new Map(),bankIds=new Set();
 const banks=v6Array(value.banks,1000,'题库').map(raw=>{v6Object(raw,'题库');const id=v6Id(raw.id,'题库');if(bankIds.has(id))backupError('题库标识重复');bankIds.add(id);const bank={id,name:v6Text(raw.name,200,'题库名称',false),fileName:v6Text(raw.fileName??'',1000,'来源文件'),sourceAssetIds:v6RefList(raw.sourceAssetIds||[],assetIds,'原资料',1000),createdAt:v6Time(raw.createdAt,'题库创建时间'),updatedAt:v6Time(raw.updatedAt,'题库更新时间'),questions:[]};bank.questions=v6Array(raw.questions,20000,'题目').map(rawQ=>{const q=v6Question(rawQ,assetIds,{bankId:id});if(questions.has(q.id))backupError('题目标识重复');questions.set(q.id,q);return q});return bank});
 const settingsRaw=v6Object(value.settings,'设置');
 const settings={theme:v6Integer(settingsRaw.theme,0,2,'主题'),dark:v6Integer(settingsRaw.dark,0,2,'夜间模式'),font:v6Integer(settingsRaw.font,0,3,'字号'),mode:settingsRaw.mode,autoNext:v6Bool(settingsRaw.autoNext,'自动下一题'),shuffle:v6Bool(settingsRaw.shuffle,'选项乱序'),reviewLimit:v6Integer(settingsRaw.reviewLimit,1,1000,'复习上限'),goal:v6Integer(settingsRaw.goal,1,100000,'每日目标')};
 if(!['daily','random','memory'].includes(settings.mode))backupError('默认练习模式无效');
 const records={},rawRecords=v6Object(value.records||{},'学习记录');
 for(const [id,raw] of Object.entries(rawRecords)){
  v6Id(id,'学习记录');if(!questions.has(id))backupError('学习记录引用不存在的题目');v6Object(raw,'学习记录');if(!['pending','learning','mastered'].includes(raw.mastery))backupError('掌握状态无效');
  records[id]={favorite:v6Bool(raw.favorite,'收藏标记'),uncertain:v6Bool(raw.uncertain,'不确定标记'),mastery:raw.mastery,mistakes:v6Integer(raw.mistakes,0,1000000,'错误次数'),attempts:v6Array(raw.attempts||[],10000,'答题记录').map(attempt=>{v6Object(attempt,'答题记录');if(attempt.correct!==null&&typeof attempt.correct!=='boolean')backupError('判分结果无效');const item={at:v6Time(attempt.at,'作答时间'),mode:v6Text(attempt.mode,30,'作答模式',false),answer:v6TypedValue(attempt.answer,'作答内容'),correct:attempt.correct};if(attempt.revision!==undefined)item.revision=v6Integer(attempt.revision,1,1000000,'作答题目版本');if(attempt.selfGrade!==undefined){if(!['known','vague','unknown'].includes(attempt.selfGrade))backupError('作答自评无效');item.selfGrade=attempt.selfGrade}return item}),note:v6Text(raw.note??'',20000,'个人笔记')};
 }
 const sessions={},rawSessions=v6Object(value.sessions||{},'未完成进度');
 for(const [bankId,raw] of Object.entries(rawSessions)){v6Id(bankId,'进度题库');if(!bankIds.has(bankId))backupError('进度引用不存在的题库');v6Object(raw,'题库进度');sessions[bankId]={practice:v6Session(raw.practice,bankId,questions,assetIds),exam:v6Session(raw.exam,bankId,questions,assetIds)}}
 for(const bankId of bankIds)if(!sessions[bankId])sessions[bankId]={practice:null,exam:null};
 const exams=v6Array(value.exams||[],1000,'考试历史').map(raw=>{
  v6Object(raw,'考试历史');const total=v6Integer(raw.total,0,20000,'考试题数'),items=v6Array(raw.items,20000,'考试答卷').map(rawItem=>{v6Object(rawItem,'考试答卷');const question=v6Question(rawItem.question,assetIds,{snapshot:true}),item={question,answer:v6UserAnswer(rawItem.answer,question,'考试答案')};if(rawItem.correct!==undefined){if(rawItem.correct!==null&&typeof rawItem.correct!=='boolean')backupError('考试题目判分无效');item.correct=rawItem.correct}if(rawItem.selfGrade!==undefined){if(rawItem.selfGrade!==null&&!['known','vague','unknown'].includes(rawItem.selfGrade))backupError('考试自评无效');item.selfGrade=rawItem.selfGrade}if(rawItem.optionOrder!==undefined||rawItem.options!==undefined){const order=v6Unique(v6Array(rawItem.optionOrder??rawItem.options,8,'历史选项顺序').map(index=>v6Integer(index,0,question.options.length-1,'历史选项')),'历史选项顺序');if(order.length!==question.options.length)backupError('历史选项顺序不完整');item.optionOrder=order;item.options=order}return item});
  if(items.length!==total)backupError('考试总题数与答卷不一致');const result={id:v6Id(raw.id,'考试'),bankId:v6Id(raw.bankId,'考试来源题库',true),bankName:v6Text(raw.bankName,200,'考试题库名',false),startedAt:v6Time(raw.startedAt,'考试开始时间'),finishedAt:v6Time(raw.finishedAt,'考试结束时间'),total,correct:v6Integer(raw.correct,0,total,'考试答对题数'),items};if(result.finishedAt<result.startedAt)backupError('考试时间顺序无效');if(items.every(item=>Object.prototype.hasOwnProperty.call(item,'correct'))&&items.filter(item=>item.correct===true).length!==result.correct)backupError('考试成绩与题目判分不一致');return result;
 });
 const draftQuestionIds=new Set();const drafts=v6Array(value.drafts||[],1000,'待处理草稿').map(raw=>{v6Object(raw,'草稿');return {id:v6Id(raw.id,'草稿'),fileName:v6Text(raw.fileName,1000,'草稿文件名',false),sourceAssetIds:v6RefList(raw.sourceAssetIds||[],assetIds,'草稿原资料',1000),questions:v6Array(raw.questions,20000,'草稿题目').map(rawQ=>{const q=v6Question(rawQ,assetIds,{draft:true});if(questions.has(q.id)||draftQuestionIds.has(q.id))backupError('草稿题目标识重复');draftQuestionIds.add(q.id);return q}),createdAt:v6Time(raw.createdAt,'草稿创建时间')}});
 const currentBankId=v6Id(value.currentBankId??'','当前题库',true);if(currentBankId&&!bankIds.has(currentBankId))backupError('当前题库不存在');if(banks.length&&!currentBankId)backupError('缺少当前题库');
 return {version:6,banks,assets,records,sessions,exams,drafts,settings,currentBankId,updatedAt:v6Time(value.updatedAt,'数据更新时间'),backupAt:v6Time(value.backupAt??0,'备份时间')};
}
/* 导出/恢复前先自动清洗不可见字符，历史遗留脏数据也能顺利通过校验 */
function sanitizeForExport(value){const fixed=repairV6Data(value);return sanitizeV6Data(fixed.data)}
function buildV6Package(){return {kind:V6_PACKAGE_KIND,version:6,createdAt:new Date().toISOString(),data:sanitizeForExport(app)}}
function sanitizeV6Package(raw){v6Object(raw,'数据包');if(raw.kind!==V6_PACKAGE_KIND||raw.version!==6)backupError('这份文件不属于第六轮完整原型，或版本不兼容');const createdAt=v6Text(raw.createdAt,60,'备份时间',false);if(!Number.isFinite(Date.parse(createdAt)))backupError('备份时间无效');return {kind:V6_PACKAGE_KIND,version:6,createdAt,data:sanitizeForExport(raw.data)}}
function backupStats(data){return `${data.banks.length} 份题库 · ${data.banks.reduce((sum,bank)=>sum+bank.questions.length,0)} 道题 · ${Object.keys(data.assets).length} 个附件 · ${data.drafts.reduce((sum,draft)=>sum+draft.questions.length,0)} 道待处理`}
function backupStatus(){return app.updatedAt>app.backupAt?'有更新待备份':app.backupAt?'已生成 '+new Date(app.backupAt).toLocaleDateString():'建议保存数据包'}
function renderBackup(){return `<div class="v6-backup"><div class="card soft"><b>题库和记录只在当前设备</b><p>${hEsc(backupStats(app))}</p><p class="muted">完整数据包包含题目、图片、源文件、草稿、收藏、错题、笔记、练习进度、考试和设置，不含 API 密钥。</p></div><div class="stack spacer-top">${hButton('pack:download','生成完整数据包','primary')}${hButton('pack:restore','从数据包恢复','secondary')}${hButton('pack:share','保存或转发数据包','secondary')}</div><p class="demo-note">当前浏览器原型的数据包仅供本轮原型恢复。换机、清理浏览器或微信前，先把数据包保存到应用外。</p><p class="muted">${hEsc(backupStatus())}。${dataStatus().backend==='indexeddb'?'数据使用浏览器本地数据库保存。':'当前使用浏览器备用存储，请留意保存提示。'}</p></div>`}
function backupPanel(title,html){if(typeof openSheet==='function')openSheet(title,html)}
function backupDownloadBlob(file){const a=document.createElement('a');a.download=file.name;a.href=URL.createObjectURL(file.blob);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
async function generateBackup(download=true){
 try{await flushData()}catch{/* Memory data can still be exported when device storage is full. */}const payload=buildV6Package(),blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});if(blob.size>V6_PACKAGE_LIMIT)backupError('数据包超过本轮 80 MB 上限，请先导出部分题库或移除不需要的附件');
 backupGenerated={payload,blob,name:'不挂刷题-完整数据包-'+nowDay()+'.json'};
 if(download)backupDownloadBlob(backupGenerated);
 const generation=dataGeneration;app.backupAt=Date.now();try{await writeApp(app);if(generation===dataGeneration)dataDirty=false}catch{dataDirty=true;dataToast('数据包已生成，但备份时间未保存到本机。请确认下载文件已保留。')}
 return backupGenerated;
}
async function shareBackup(){
 const file=backupGenerated&&backupGenerated.payload.data.updatedAt===app.updatedAt?backupGenerated:await generateBackup(false);
 let shareFile;try{shareFile=new File([file.blob],file.name,{type:'application/json'})}catch{}
 let available=false;try{available=!!shareFile&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[shareFile]})}catch{}
 if(available){try{await navigator.share({files:[shareFile],title:'不挂刷题完整数据包'});backupPanel('已交给系统分享',`<p class="muted">系统分享流程已结束，本原型无法确认微信会话是否收到附件。请前往所选位置核对。</p>${hButton('pack:home','返回备份与恢复','primary')}`)}catch(error){if(error.name==='AbortError')backupPanel('已取消分享',`<p class="muted">数据包已生成，未确认发出。可以下载保存，或稍后重新分享。</p>${hButton('pack:download','下载数据包','primary')}${hButton('pack:home','返回','secondary')}`);else showBackupShareDemo('设备未能打开文件分享菜单')}return}
 showBackupShareDemo('当前浏览器不支持文件分享');
}
function showBackupShareDemo(reason){backupPanel('转发到微信聊天',`<p class="muted">${hEsc(reason)}。可先下载完整数据包，再手动转发到文件传输助手。</p><div class="demo-note">以下是流程演示，没有读取会话，也不会发送文件。</div>${hButton('pack:demoTarget','文件传输助手 · 示例','secondary')}${hButton('pack:download','下载真实数据包','primary')}${hButton('pack:home','暂不转发','quiet')}`)}
function showBackupPreview(name){const candidate=backupCandidate;if(!candidate)return;backupPanel('确认恢复数据包',`<div class="card soft"><b>${hEsc(name)}</b><p>${hEsc(backupStats(candidate.data))}</p><p class="muted">备份时间 ${hEsc(new Date(candidate.createdAt).toLocaleString())}</p></div><p class="demo-note">确认后会覆盖当前题库、学习记录和设置。需要保留时，请先返回生成现有数据包。取消不会改变现有数据。</p>${hButton('pack:confirmRestore','确认覆盖并恢复','primary')}${hButton('pack:cancelRestore','取消并保留现有数据','secondary')}`)}
function initBackupInput(){const input=document.getElementById('backupInput');if(!input||input.dataset.v6Bound)return;input.dataset.v6Bound='1';input.accept='.json';input.onchange=async event=>{const file=event.target.files?.[0];if(!file)return;backupCandidate=null;const token=++backupReadToken;try{if(!file.size||file.size>V6_PACKAGE_LIMIT)backupError('请选择 80 MB 以内的完整数据包');const parsed=sanitizeV6Package(JSON.parse(await file.text()));if(token!==backupReadToken)return;backupCandidate=parsed;showBackupPreview(file.name)}catch(error){dataToast((error?.name==='SyntaxError'?'数据包无法读取':error.message||'数据包校验失败')+'，现有数据已保留')}};input.oncancel=()=>{backupReadToken++;backupCandidate=null;dataToast('已取消选择，现有数据没有变化')}}
async function backupAction(action){
 if(!String(action).startsWith('pack:'))return false;
 const cmd=action.split(':')[1];try{
  if(cmd==='home'||!cmd){backupPanel('备份与恢复',renderBackup());return true}
  if(cmd==='download'){await generateBackup(true);backupPanel('数据包已生成',`<div class="card soft"><b>${hEsc(backupGenerated.name)}</b><p>${hEsc(backupStats(backupGenerated.payload.data))}</p></div><p class="muted">已请求浏览器下载，请在下载记录中确认文件已保存。</p>${hButton('pack:share','保存或转发数据包','primary')}${hButton('pack:restore','测试恢复这份数据包','secondary')}${hButton('pack:home','完成','quiet')}`);return true}
  if(cmd==='share'){await shareBackup();return true}
  if(cmd==='demoTarget'){backupPanel('确认转发示例',`<div class="demo-note">演示 · 文件传输助手。确认仅展示下一步，不发送文件。</div>${hButton('pack:demoDone','确认模拟转发','primary')}${hButton('pack:share','取消','secondary')}`);return true}
  if(cmd==='demoDone'){backupPanel('转发步骤体验完成',`<p class="muted">网页没有发送文件。真实使用时请将已下载的数据包转发到自己的会话，并核对附件。</p>${hButton('pack:home','完成体验','primary')}`);return true}
  if(cmd==='restore'||cmd==='restoreFile'){backupReadToken++;backupCandidate=null;initBackupInput();const input=document.getElementById('backupInput');if(!input)throw new Error('恢复文件入口尚未初始化');input.value='';input.click();return true}
  if(cmd==='cancelRestore'){backupReadToken++;backupCandidate=null;backupPanel('备份与恢复',renderBackup());return true}
  if(cmd==='confirmRestore'){
   if(backupBusy)return true;if(!backupCandidate)throw new Error('请先选择一份数据包');
   backupBusy=true;const candidate=sanitizeV6Package(backupCandidate);clearTimeout(dataTimer);dataTimer=null;await dataQueue;await writeApp(candidate.data);replaceAppData(candidate.data);backupCandidate=null;backupGenerated=null;
   if(typeof closeSheet==='function')closeSheet();if(typeof renderApp==='function')renderApp();else if(typeof drawApp==='function')drawApp();else if(typeof renderAll==='function')renderAll();dataToast('已恢复完整数据包');return true;
  }
  return false;
 }catch(error){dataToast(error.message||'操作未完成，现有数据保持不变');return true}finally{backupBusy=false}
}
