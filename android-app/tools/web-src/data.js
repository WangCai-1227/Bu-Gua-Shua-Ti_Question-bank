/* Unified v6 data. Credentials and interface state stay outside this document. */
const DATA_VERSION=6, DATA_DB='bugua-integrated-v6', DATA_STORE='documents', DATA_KEY='app', DATA_FALLBACK='bugua-integrated-v6-data';
const DATA_TYPES=['single','multiple','judge','fill','short','essay'];
const DATA_TYPE_NAMES={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题',essay:'综合大题'};
let dataDb=null,dataBackend='memory',dataInitialized=false,dataQueue=Promise.resolve(),dataTimer=null,dataDirty=false,dataLastError='',dataSequence=0,dataGeneration=0,dataRepairNoted=false;
const uid=prefix=>(String(prefix||'id').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,20)||'id')+'-'+Date.now().toString(36)+'-'+(++dataSequence).toString(36)+'-'+Math.random().toString(36).slice(2,9);
function nowDay(value=Date.now()){const d=new Date(value);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function dataPlain(value){return value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===null||Object.getPrototypeOf(Object.getPrototypeOf(value))===null)}
function dataClone(value){return typeof structuredClone==='function'?structuredClone(value):JSON.parse(JSON.stringify(value))}
function newRecord(){return {favorite:false,uncertain:false,mastery:'pending',mistakes:0,attempts:[],note:''}}
function freshV6(empty=false){
 const at=Date.now(),result={version:6,banks:[],assets:{},records:{},sessions:{},exams:[],drafts:[],settings:{theme:0,dark:0,font:1,mode:'daily',autoNext:false,shuffle:false,reviewLimit:10,goal:30},currentBankId:'',updatedAt:at,backupAt:0};
 if(empty)return result;
 const examples=typeof questionSamples==='undefined'?[]:questionSamples;
 const names=[...new Set(examples.map(q=>q.bank||'示例题库'))];
 const bankIds=new Map(names.map((name,index)=>[name,'sample-bank-'+(index+1)]));
 const sampleImage=typeof questionImage==='string'?questionImage:'';
 if(sampleImage)result.assets['sample-image-1']={id:'sample-image-1',name:'速度与时间图像.svg',mime:'image/svg+xml',dataUrl:sampleImage,role:'image'};
 for(const name of names){
  const id=bankIds.get(name),bank={id,name,fileName:name+' · 示例混合题库',sourceAssetIds:[],createdAt:at,updatedAt:at,questions:[]};
  for(const source of examples.filter(q=>(q.bank||'示例题库')===name)){
   const id='sample-'+source.id,q={id,bankId:bank.id,type:source.type,stem:source.stem||source.text||'',options:[...(source.options||[])],answer:dataClone(source.answer),analysis:source.analysis||'',chapter:source.chapter||'全部章节',tags:[...(source.tags||[])],imageIds:source.image&&sampleImage?['sample-image-1']:[],ready:true,revision:1};
   bank.questions.push(q);
   result.records[id]={...newRecord(),favorite:!!source.favorite,mistakes:Number(source.mistakes)||0,mastery:['已掌握','mastered'].includes(source.mastery)?'mastered':['不稳定','learning'].includes(source.mastery)?'learning':'pending'};
  }
  result.banks.push(bank);result.sessions[id]={practice:null,exam:null};
 }
 result.currentBankId=result.banks[0]?.id||'';return result;
}
let app=freshV6();
function bankById(id){return app.banks.find(bank=>bank.id===id)||null}
function allQuestions(){return app.banks.flatMap(bank=>bank.questions)}
function findQuestion(id){return allQuestions().find(q=>q.id===id)||null}
function recordFor(id){if(!app.records[id])app.records[id]=newRecord();return app.records[id]}
function assetUrl(id){return app.assets[id]?.dataUrl||''}
function questionView(q){
 if(!q)return null;
 const bank=bankById(q.bankId),record=app.records[q.id]||newRecord(),last=record.attempts?.[record.attempts.length-1];
 return {...q,bank:bank?.name||'历史试题',bankName:bank?.name||'历史试题',typeName:DATA_TYPE_NAMES[q.type]||q.type,image:assetUrl(q.imageIds?.[0]),images:(q.imageIds||[]).map(assetUrl).filter(Boolean),favorite:record.favorite,uncertain:record.uncertain,mistakes:record.mistakes,mastery:record.mastery,note:record.note,lastReviewed:last?.at?new Date(last.at).toLocaleDateString():'尚未复习'};
}
function registerAssets(inputs){
 if(!Array.isArray(inputs))throw new Error('图片或原资料列表无效');
 const ids=[];
 for(const input of inputs){
  if(!input)continue;
  const dataUrl=input.dataUrl||input.url||input.data||'';if(typeof dataUrl!=='string'||!/^data:(?:image\/(?:png|jpeg|webp|gif|svg\+xml)|application\/(?:pdf|vnd\.openxmlformats-officedocument\.(?:wordprocessingml\.document|spreadsheetml\.sheet))|text\/(?:plain|markdown));base64,[A-Za-z0-9+/=\r\n]+$/.test(dataUrl))throw new Error('附件必须是可保存的本机图片或支持的原资料');
  const role=input.role==='source'?'source':'image',same=Object.values(app.assets).find(asset=>asset.dataUrl===dataUrl&&asset.role===role);
  if(same){ids.push(same.id);continue}
  const id=uid('asset'),mime=dataUrl.slice(5,dataUrl.indexOf(';'));
  app.assets[id]={id,name:String(input.name||'本机附件').slice(0,300),mime,dataUrl,role,...(Number.isInteger(input.page)&&input.page>0?{page:input.page}:{})};ids.push(id);
 }
 return ids;
}
function dataToast(message){if(typeof showToast==='function')showToast(message);else if(typeof console!=='undefined')console.warn(message)}
function dataStatus(){return {backend:dataBackend,dirty:dataDirty,error:dataLastError,initialized:dataInitialized}}
function persistenceStatus(){if(dataLastError)return '未保存 · 请导出数据包';if(dataDirty)return '正在保存到本机';return dataBackend==='indexeddb'?'已自动保存到本机':dataBackend==='localstorage'?'已保存到浏览器备用存储':'当前仅在页面中';}
function openDataDb(){return new Promise((resolve,reject)=>{
 if(typeof indexedDB==='undefined')return reject(new Error('浏览器未提供 IndexedDB'));
 const request=indexedDB.open(DATA_DB,1);
 request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(DATA_STORE))request.result.createObjectStore(DATA_STORE)};
 request.onerror=()=>reject(request.error||new Error('无法打开本机存储'));
 request.onblocked=()=>reject(new Error('本机存储被另一页面占用，请关闭旧页面后重试'));
 request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>db.close();resolve(db)};
})}
function readDbValue(){return new Promise((resolve,reject)=>{try{const tx=dataDb.transaction(DATA_STORE,'readonly'),request=tx.objectStore(DATA_STORE).get(DATA_KEY);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);tx.onabort=()=>reject(tx.error||new Error('读取本机存储失败'))}catch(error){reject(error)}})}
function putDbValue(value){return new Promise((resolve,reject)=>{try{const tx=dataDb.transaction(DATA_STORE,'readwrite');tx.objectStore(DATA_STORE).put(value,DATA_KEY);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error||new Error('写入本机存储失败'));tx.onabort=()=>reject(tx.error||new Error('写入本机存储中断'))}catch(error){reject(error)}})}
async function initializeData(){
 if(dataInitialized)return app;
 let loaded=null,rawFallback=null;
 try{dataDb=await openDataDb();dataBackend='indexeddb';loaded=await readDbValue()}
 catch(error){dataDb=null;dataBackend='localstorage';dataToast('本机文件存储不可用，暂用浏览器备用存储。请及时保存完整数据包。')}
 if(!loaded){try{rawFallback=localStorage.getItem(DATA_FALLBACK);if(rawFallback)loaded=JSON.parse(rawFallback)}catch(error){dataLastError='浏览器备用记录无法读取';}}
 if(loaded){
  try{
   const fixed=typeof repairV6Data==='function'?repairV6Data(loaded):{data:loaded,changed:0};
   app=typeof sanitizeV6Data==='function'?sanitizeV6Data(fixed.data):dataClone(fixed.data);
   if(fixed.changed){
    dataRepairNoted=true;
    const parts=[];
    if(fixed.scrubbed)parts.push('清理 '+fixed.scrubbed+' 处不可见字符');
    if(fixed.trimmed)parts.push('截断 '+fixed.trimmed+' 处超长内容');
    setTimeout(()=>dataToast('已自动'+(parts.join('、')||'修复数据')),400);
    markChanged();
   }
  }
  catch(error){dataLastError='已有记录校验未通过，保留原存储，当前显示独立示例。请从完整数据包恢复。';dataToast(dataLastError);app=freshV6()}
 }
 dataInitialized=true;
 if(!loaded){try{await writeApp(app)}catch(error){dataToast('本次只能临时使用，尚未保存到本机。请先导出完整数据包。')}}
 return app;
}
function persistSnapshot(value){
 const operation=dataQueue.then(async()=>{
  if(dataBackend==='indexeddb'&&dataDb){await putDbValue(value)}
  else{if(typeof localStorage==='undefined')throw new Error('当前环境没有可用的本机存储');localStorage.setItem(DATA_FALLBACK,JSON.stringify(value));dataBackend='localstorage'}
  return true;
 });
 dataQueue=operation.catch(()=>{});return operation;
}
async function writeApp(next){
 /* 落盘前先清洗所有文本里的控制字符/零宽字符：一道题的解析带了换页符，不该让整份数据都存不进去。
    只清洗待写入的副本，不动内存里的 app，避免和正在进行的编辑打架。 */
 const fixed=typeof repairV6Data==='function'?repairV6Data(next):{data:next,changed:0};
 next=fixed.data;
 let clean;
 try{clean=typeof sanitizeV6Data==='function'?sanitizeV6Data(next):dataClone(next)}
 catch(error){dataLastError='当前数据尚未保存。'+(error.message||'内容校验未通过，请检查后重试。');dataToast(dataLastError);throw error}
 if(fixed.changed&&!dataRepairNoted){
  dataRepairNoted=true;
  const parts=[];
  if(fixed.scrubbed)parts.push('清理 '+fixed.scrubbed+' 处不可见字符');
  if(fixed.trimmed)parts.push('截断 '+fixed.trimmed+' 处超长内容');
  dataToast('已自动'+parts.join('、')+'，数据已保存');
 }
 try{await persistSnapshot(clean);dataLastError='';return true}
 catch(error){dataLastError=error?.name==='QuotaExceededError'?'本机空间不足，当前修改尚未保存。请导出数据包。':'无法保存到本机，当前修改仅在此页面。请导出数据包。';dataToast(dataLastError);throw error}
}
function markChanged(){
 app.updatedAt=Date.now();dataDirty=true;dataGeneration++;clearTimeout(dataTimer);
 dataTimer=setTimeout(()=>{flushData().catch(()=>{})},170);
}
async function flushData(){
 clearTimeout(dataTimer);dataTimer=null;
 if(!dataDirty){await dataQueue;return true}
 const generation=dataGeneration,snapshot=dataClone(app);
 await writeApp(snapshot);
 if(generation===dataGeneration)dataDirty=false;
 return true;
}
function replaceAppData(next){app=next;dataGeneration++;dataDirty=false;clearTimeout(dataTimer);dataTimer=null;return app}
if(typeof window!=='undefined'){
 window.addEventListener('pagehide',()=>{flushData().catch(()=>{})});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushData().catch(()=>{})});
}
