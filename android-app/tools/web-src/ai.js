/* Optional AI config: persisted on this device in localStorage (never included in question banks or backup packages); "session only" skips saving. */
const AI6_STORE_KEY='bg_ai_cfg_v1';
const AI6_DEFAULT_URL='https://api.example.com/v1';
const ai6Session={baseUrl:AI6_DEFAULT_URL,model:'',key:'',vision:false,tested:false,testedIdentity:'',testedAt:0};
let ai6Job=null,ai6Token=0,ai6Notice='',ai6Pending='',ai6Audit={bankId:'',mode:'both',ids:[],items:[],busy:false,error:''};
let ai6Progress=null,ai6Fill=null;
function ai6Tally(){let arrStarted=false,done=false,scanPos=0,depth=0,inStr=false,esc=false,objStart=-1,parsed=0,issues=0;const evaluate=objText=>{let obj;try{obj=JSON.parse(objText)}catch(e){issues++;return}parsed++;try{if(!im6QuestionReady(im6NormalizeQ(obj,parsed-1,[])))issues++}catch(e){issues++}};return{feed(full){if(done)return;if(!arrStarted){const qi=full.indexOf('"questions"');let start=-1;if(qi>=0){const lb=full.indexOf('[',qi+11);if(lb>=0)start=lb}else if(/^\s*\[/.test(full))start=full.indexOf('[');if(start<0)return;arrStarted=true;scanPos=start+1;depth=0;inStr=false;esc=false}for(;scanPos<full.length;scanPos++){const ch=full.charAt(scanPos);if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inStr=false;continue}if(ch==='"'){inStr=true;continue}if(depth===0){if(ch==='{'){depth=1;objStart=scanPos}else if(ch===']'){done=true;scanPos=full.length;break}}else if(ch==='{')depth++;else if(ch==='}'){depth--;if(depth===0&&objStart>=0){evaluate(full.slice(objStart,scanPos+1));objStart=-1}}}},counts(){return{parsed,issues}}}}
/* 修复模型 JSON 输出中常见的未转义反斜杠、裸控制字符与尾逗号，并逐题抢救完整对象 */
function ai6RepairJson(raw){
 let t=String(raw==null?'':raw).replace(/^\uFEFF/,'').trim().replace(/^```(?:json|JSON)?\s*/,'').replace(/\s*```$/,'').trim();
 const fo=t.indexOf('{'),fa=t.indexOf('[');let start=-1;if(fo>=0&&(fa<0||fo<fa))start=fo;else if(fa>=0)start=fa;if(start>0)t=t.slice(start);
 const lo=t.lastIndexOf('}'),la=t.lastIndexOf(']'),end=Math.max(lo,la);if(end>=0&&end<t.length-1)t=t.slice(0,end+1);
 let out='',inStr=false,esc=false;
 for(let i=0;i<t.length;i++){const ch=t.charAt(i);
  if(!inStr){if(ch==='"')inStr=true;out+=ch;continue}
  if(esc){if('"\\/bfnrt'.indexOf(ch)>=0){out+=ch;esc=false;continue}if(ch==='u'&&/^[0-9a-fA-F]{4}$/.test(t.slice(i+1,i+5))){out+='u';esc=false;continue}out+='\\'+ch;esc=false;continue}
  if(ch==='\\'){esc=true;out+=ch;continue}
  if(ch==='"'){inStr=false;out+=ch;continue}
  if(ch==='\n'){out+='\\n';continue}if(ch==='\r'){out+='\\r';continue}if(ch==='\t'){out+='\\t';continue}
  if(ch.charCodeAt(0)<0x20)continue;out+=ch;
 }
 let cleaned='',inStr2=false,esc2=false;
 for(let i=0;i<out.length;i++){const ch=out.charAt(i);
  if(inStr2){cleaned+=ch;if(esc2)esc2=false;else if(ch==='\\')esc2=true;else if(ch==='"')inStr2=false;continue}
  if(ch==='"'){inStr2=true;cleaned+=ch;continue}
  if(ch===','){let j=i+1;while(j<out.length&&/\s/.test(out.charAt(j)))j++;if(out.charAt(j)==='}'||out.charAt(j)===']')continue}
  cleaned+=ch;
 }
 return cleaned;
}
function ai6TryParseObj(text){try{return JSON.parse(text)}catch(e){}try{return JSON.parse(ai6RepairJson(text))}catch(e){return null}}
function ai6SalvageObjects(raw){
 const s=String(raw==null?'':raw),list=[];let cursor=0;
 const qi=s.indexOf('"questions"');const ii=s.indexOf('"items"');
 if(ii>=0){const lb=s.indexOf('[',ii+7);if(lb>=0)cursor=lb}else if(qi>=0){const lb=s.indexOf('[',qi+11);if(lb>=0)cursor=lb}else{const lb=s.indexOf('[');if(lb>=0)cursor=lb}
 let depth=0,inStr=false,esc=false,objStart=-1;
 for(let i=cursor;i<s.length;i++){const ch=s.charAt(i);
  if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inStr=false;continue}
  if(ch==='"'){inStr=true;continue}
  if(ch==='{'){if(depth===0)objStart=i;depth++;continue}
  if(ch==='}'){if(depth>0){depth--;if(depth===0&&objStart>=0){const obj=ai6TryParseObj(s.slice(objStart,i+1));if(obj&&typeof obj==='object'&&!Array.isArray(obj))list.push(obj);objStart=-1}}}
 }
 return list;
}

/* 这道题是否缺答案、可由 AI 尝试补齐 */
function ai6NeedsAnswer(q){
 if(!q||!IM6_TYPE_NAMES[q.type]||q.figurePending===true||!String(q.stem==null?'':q.stem).trim())return false;
 const o=Array.isArray(q.options)?q.options:[];const ok=o.length>=2&&o.length<=8&&o.every((x)=>typeof x==='string'&&x.trim());
 if(q.type==='single')return ok&&!(Number.isInteger(q.answer)&&q.answer>=0&&q.answer<o.length);
 if(q.type==='multiple')return ok&&!(Array.isArray(q.answer)&&q.answer.length>0&&new Set(q.answer).size===q.answer.length&&q.answer.every((x)=>Number.isInteger(x)&&x>=0&&x<o.length));
 if(q.type==='judge')return typeof q.answer!=='boolean';
 if(q.type==='fill')return !(Array.isArray(q.answer)&&q.answer.length>0&&q.answer.every((v)=>typeof v==='string'&&v.trim()||Array.isArray(v)&&v.length>0&&v.every((a)=>typeof a==='string'&&a.trim())));
 if(q.type==='short'||q.type==='essay')return q.emptyAccepted!==true&&!String(q.answer==null?'':q.answer).trim();
 return false;
}
function ai6EmptyPassCandidate(q){return !!q&&(q.type==='short'||q.type==='essay')&&q.emptyAccepted!==true&&q.figurePending!==true&&!String(q.answer==null?'':q.answer).trim()&&!!String(q.stem==null?'':q.stem).trim();}

/* 通用对象计数（核对/补答案流式进度） */
function ai6ItemTally(){
 let started=false,done=false,pos=0,depth=0,inStr=false,esc=false,objStart=-1,parsed=0,bad=0;
 return{feed(full){if(done)return;if(!started){const qi=full.indexOf('"items"');let st=-1;if(qi>=0){const lb=full.indexOf('[',qi+7);if(lb>=0)st=lb}else if(/^\s*\[/.test(full))st=full.indexOf('[');if(st<0)return;started=true;pos=st+1;depth=0;inStr=false;esc=false}
  for(;pos<full.length;pos++){const ch=full.charAt(pos);if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inStr=false;continue}if(ch==='"'){inStr=true;continue}if(depth===0){if(ch==='{'){depth=1;objStart=pos}else if(ch===']'){done=true;pos=full.length;break}}else if(ch==='{')depth++;else if(ch==='}'){depth--;if(depth===0&&objStart>=0){const obj=ai6TryParseObj(full.slice(objStart,pos+1));if(obj&&typeof obj==='object'&&!Array.isArray(obj))parsed++;else bad++;objStart=-1}}}},counts(){return{parsed,bad}}};
}

function ai6FillMessages(batch){
 const system={role:'system',content:'你是严谨的学科题目解答者，独立作答并给出简明依据。只返回严格JSON，不确定的不要编造。'};
 const user={role:'user',content:'请为下列缺少参考答案的题目独立作答，只返回严格JSON：{"items":[{"id":"原id","answer":合法答案,"analysis":"简明解析或依据","note":"不确定时的说明"}]}。每题都必须返回且 id 保持原样，不更改题干和选项。answer 格式：single 为正确选项的 0 起始索引整数；multiple 为 0 起始索引整数数组（升序去重）；judge 为 true/false；fill 为按空顺序的字符串数组；short/essay 为参考答案字符串。无法确定时 answer 设为 null 并在 note 说明，不要编造。公式用 LaTeX 定界符：行内 \\(...\\)，独占一行 \\[...\\]；不要用撇号代替上划线。\n题目\n'+JSON.stringify(batch)};
 return [system,user];
}

function ai6NormBase(input){
 let b=String(input==null?'':input).replace(/[\u200b-\u200d\ufeff]/g,'').trim().replace(/：/g,':').replace(/／/g,'/');
 if(!b)throw Error('请填写 API 地址');
 if(!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(b))b='https://'+b;
 const sm=/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([\s\S]*)$/.exec(b);
 if(!sm)throw Error('API 地址格式不正确，例如 https://api.example.com/v1');
 const scheme=sm[1].toLowerCase();
 if(scheme!=='http'&&scheme!=='https')throw Error('API 地址需以 http:// 或 https:// 开头');
 let rest=sm[2];
 const hi=rest.indexOf('#');if(hi>=0)rest=rest.slice(0,hi);
 let query='';
 const qi=rest.indexOf('?');if(qi>=0){query=rest.slice(qi);rest=rest.slice(0,qi);}
 let path='';
 const pi=rest.indexOf('/');if(pi>=0){path=rest.slice(pi);rest=rest.slice(0,pi);}
 const authority=rest;
 if(!authority||/\s/.test(authority)||authority.indexOf('@')>=0)throw Error('API 地址不要包含账号或密码');
 let hostOk=false,host='';
 if(authority.charAt(0)==='['){const m=/^(\[[0-9a-fA-F:]+\])(?::(\d{1,5}))?$/.exec(authority);if(m){hostOk=true;host=m[1]}}
 else{const idx=authority.lastIndexOf(':');const h=idx>=0?authority.slice(0,idx):authority;const port=idx>=0?authority.slice(idx+1):'';if(/^[a-zA-Z0-9._~-]+$/.test(h)&&(port===''||/^\d{1,5}$/.test(port))){hostOk=true;host=h}}
 if(!hostOk||!host)throw Error('API 地址缺少有效主机名');
 if(/\s/.test(path+query))throw Error('API 地址不能包含空格');
 path=path.replace(/\/+$/,'').replace(/\/chat\/completions$/i,'').replace(/\/+$/,'');
 return scheme+'://'+authority+path+query;
}
function ai6Endpoint(base){
 const s=String(base||'');const i=s.indexOf('?');
 const p=i<0?s:s.slice(0,i),q=i<0?'':s.slice(i);
 return p.replace(/\/+$/,'')+'/chat/completions'+q;
}
function ai6HostOf(base){const m=/^https?:\/\/([^\/?#\s]+)/i.exec(String(base||''));return m?m[1]:String(base||'');}
function ai6SavedRaw(){try{const r=localStorage.getItem(AI6_STORE_KEY);return r?JSON.parse(r):null}catch(e){return null}}
function ai6HasSaved(){try{return !!localStorage.getItem(AI6_STORE_KEY)}catch(e){return false}}
function ai6Persist(){try{localStorage.setItem(AI6_STORE_KEY,JSON.stringify({baseUrl:ai6Session.baseUrl,model:ai6Session.model,key:ai6Session.key,vision:!!ai6Session.vision,tested:!!ai6Session.tested,testedAt:ai6Session.testedAt||0}))}catch(e){}}
function ai6ClearSaved(){try{localStorage.removeItem(AI6_STORE_KEY)}catch(e){}}
function ai6Identity(){return [ai6Session.baseUrl,ai6Session.model,ai6Session.key,ai6Session.vision].join('\n');}
function ai6Restore(){
 const d=ai6SavedRaw();if(!d||typeof d!=='object')return;
 let base='';try{base=ai6NormBase(d.baseUrl)}catch(e){return}
 const model=String(d.model||'').trim(),key=String(d.key||'').trim();
 if(!model||!key)return;
 Object.assign(ai6Session,{baseUrl:base,model,key,vision:!!d.vision,tested:d.tested===true,testedIdentity:'',testedAt:+d.testedAt||0});
 if(ai6Session.tested)ai6Session.testedIdentity=ai6Identity();
 ai6Notice=ai6Session.tested?'已载入本机保存的配置，可直接使用。':'已载入本机保存的配置，使用前请测试连接。';
}
ai6Restore();
function aiReady(){return ai6Session.tested&&ai6Session.testedIdentity===ai6Identity();}
function aiStatus(){return aiReady()?'已测试 · '+ai6Session.model:ai6Session.key?'已配置，待测试':'未配置';}
function cancelAIWork(){if(ai6Job)ai6Job.controller.abort();ai6Job=null;ai6Token++;ai6Audit.busy=false;ai6Audit.progress=null;if(ai6Fill){ai6Fill.busy=false;ai6Fill=null;}}
function ai6Start(kind){cancelAIWork();const job={kind,token:++ai6Token,controller:new AbortController(),identity:ai6Identity(),ctx:importCtx};ai6Job=job;return job;}
function ai6Active(job){if(!job||job.identity!==ai6Identity()||job.controller.signal.aborted)return false;return ai6Job===job||!!(job.parent&&ai6Job===job.parent&&!job.parent.controller.signal.aborted);}
function ai6ChildJob(parent){const c={kind:parent.kind,token:parent.token,controller:new AbortController(),identity:parent.identity,ctx:parent.ctx,parent,timedOut:false};const abort=()=>{try{c.controller.abort()}catch(e){}};if(parent.controller.signal.aborted)abort();else if(parent.controller.signal.addEventListener)parent.controller.signal.addEventListener('abort',abort,{once:true});return c;}
function ai6Done(job){if(ai6Job===job)ai6Job=null;}
function renderAISettings(){const saved=ai6HasSaved();return `<div class="v5-page"><div class="page-head"><div class="eyebrow">可选联网功能</div><h1>AI 辅助</h1><p>导入、核对答案与补充缺失解析，按需使用。</p></div><div class="card soft"><b>${aiReady()?'连接已测试通过':'使用前先测试连接'}</b><p>${hEsc(ai6Notice||(saved?'已载入本机保存的配置。':'使用前先测试连接'))}</p></div><label class="label" for="ai6Url">API 地址</label><input class="field" id="ai6Url" type="url" value="${hEsc(ai6Session.baseUrl)}" autocomplete="off" placeholder="https://api.example.com/v1"/><label class="label" for="ai6Model">模型名称</label><input class="field" id="ai6Model" value="${hEsc(ai6Session.model)}" autocomplete="off"/><label class="label" for="ai6Key">API 密钥</label><input class="field" id="ai6Key" type="password" autocomplete="new-password" placeholder="${ai6Session.key?'留空沿用已保存密钥':'粘贴个人密钥'}"/><label class="label"><input id="ai6Vision" type="checkbox" ${ai6Session.vision?'checked':''}> 此模型支持图片输入</label><div class="stack im6-caption">${hButton('ai:test','保存并测试连接','primary')}${hButton('ai:save','仅本次使用','secondary')}${aiReady()&&ai6Pending?hButton('ai:continue','回到刚才的操作','outline'):''}${ai6Job?.kind==='test'?hButton('ai:cancel','取消测试','outline'):''}${saved?hButton('ai:forget','清除已保存的配置','quiet'):''}</div><p class="muted im6-caption">兼容 Chat Completions 的 HTTP/HTTPS 接口。保存后会留在本机（含密钥，不写入题库和完整数据包）；选「仅本次使用」则关闭后不保留。测试只发送短提示，不含题库。服务可能计费，图片能力取决于实际模型。</p></div>`;}
function ai6ReadConfig(){
 const u=document.getElementById('ai6Url');
 if(!u){if(!ai6Session.model||!ai6Session.key)throw Error('请先填写模型和密钥');return;}
 const base=ai6NormBase(u.value),model=document.getElementById('ai6Model').value.trim(),key=document.getElementById('ai6Key').value.trim()||ai6Session.key,vision=document.getElementById('ai6Vision').checked;
 if(!model||model.length>160)throw Error('请填写有效模型名称');
 if(!key||key.length>3000)throw Error('请填写有效 API 密钥');
 if([base,model,key,vision].join('\n')!==ai6Identity()){cancelAIWork();ai6Session.tested=false;ai6Session.testedIdentity='';}
 Object.assign(ai6Session,{baseUrl:base,model,key,vision});
}
function ai6HttpMsg(status,detail){
 const d=detail?'HTTP '+status+' · 服务商：'+String(detail).replace(/\s+/g,' ').slice(0,100):'HTTP '+status;
 if(status===401)return 'API 密钥无效或已失效（'+d+'）';
 if(status===402)return 'AI 账户余额不足或额度已用完（'+d+'）';
 if(status===403)return '当前密钥无权访问该接口或模型（'+d+'）';
 if(status===404)return 'API 地址或模型名称不正确（'+d+'）';
 if(status===400)return '请求参数或模型名称有误（'+d+'）';
 if(status===429)return '请求过于频繁或触发限额（'+d+'）';
 if(status>=500)return 'AI 服务暂时不可用（'+d+'）';
 return 'AI 请求失败（'+d+'）';
}
async function ai6Fetch(messages,job,maxTokens=10000,onDelta=null,testMode=false){
 const streaming=typeof onDelta==='function';
 const timeout=setTimeout(()=>{job.timedOut=true;job.controller.abort()},streaming?600000:90000);
 try{
  const payload={model:ai6Session.model,messages,max_tokens:maxTokens};if(streaming)payload.stream=true;if(/deepseek/i.test(ai6Session.baseUrl)||/^deepseek/i.test(ai6Session.model))payload.thinking={type:'disabled'};
  const r=await fetch(ai6Endpoint(ai6Session.baseUrl),{method:'POST',headers:{'Content-Type':'application/json',Accept:streaming?'text/event-stream':'application/json',Authorization:'Bearer '+ai6Session.key},body:JSON.stringify(payload),signal:job.controller.signal});
  if(!ai6Active(job))throw new DOMException('Canceled','AbortError');
  if(!r.ok){let detail='';try{const t=await r.text();try{const j=JSON.parse(t);detail=String((j&&j.error&&(j.error.message||j.error.code))||(j&&j.message)||'')}catch(e2){detail=t.slice(0,140)}}catch(e3){}
   throw Error(ai6HttpMsg(r.status,detail));}
  const ct=(r.headers&&r.headers.get&&r.headers.get('content-type'))||'';
  const finishText=(p)=>{if(testMode)return '连接成功';if(p.choices?.[0]?.finish_reason==='length')throw Error('模型输出达到长度限制，请拆分资料后重试');const text=p.choices?.[0]?.message?.content;if(typeof text!=='string'||!text.trim())throw Error('服务未返回可用内容');return text.trim()};
  if(streaming&&r.body&&typeof r.body.getReader==='function'&&!/application\/json/i.test(ct)){
   const reader=r.body.getReader(),dec=new TextDecoder();let buf='',all='',text='',finish='',saw=false,rLen=0;
   const handleLine=(rawLine)=>{let line=rawLine;if(line.charAt(line.length-1)==='\r')line=line.slice(0,-1);if(line.indexOf('data:')!==0)return;saw=true;const data=line.slice(5).trim();if(!data||data==='[DONE]')return;try{const p=JSON.parse(data),ch=p.choices&&p.choices[0];if(!ch)return;const d=ch.delta||{};const rp=typeof d.reasoning_content==='string'?d.reasoning_content:'';if(rp)rLen+=rp.length;const piece=typeof d.content==='string'?d.content:'';if(piece){text+=piece;onDelta(text,rLen)}else if(rp)onDelta(text,rLen);if(ch.finish_reason)finish=ch.finish_reason}catch(e){}};
   while(true){
    const rd=await reader.read();if(rd.done)break;
    if(!ai6Active(job)){try{reader.cancel()}catch(e){}throw new DOMException('Canceled','AbortError')}
    const part=dec.decode(rd.value,{stream:true});all+=part;buf+=part;
    let nl;while((nl=buf.indexOf('\n'))>=0){const line=buf.slice(0,nl);buf=buf.slice(nl+1);handleLine(line)}
   }
   const tail=dec.decode();all+=tail;buf+=tail;
   if(buf&&buf.indexOf('data:')===0)handleLine(buf);
   if(!ai6Active(job))throw new DOMException('Canceled','AbortError');
   if(!saw){let p;try{p=JSON.parse(all)}catch(e){throw Error('响应格式无法读取，请检查接口兼容性')}const out=finishText(p);if(!testMode)onDelta(out,0);return out}
   if(finish==='length')throw Error('模型输出达到长度限制，请拆分资料后重试');
   if(!text.trim())throw Error('服务未返回可用内容');
   return text.trim();
  }
  const raw=await r.text();
  if(!ai6Active(job))throw new DOMException('Canceled','AbortError');
  if(raw.length>4000000)throw Error('返回内容过多，请分批处理');
  let p;try{p=JSON.parse(raw)}catch{throw Error('响应格式无法读取，请检查接口兼容性')}
  const out=finishText(p);if(streaming&&!testMode)onDelta(out,0);return out;
 }catch(e){if(e.name==='AbortError'){if(job.timedOut)throw Error('请求超时，原数据没有变化。可以拆分资料后重试');throw e}if(e instanceof TypeError)throw Error('无法连接 AI 服务，请检查网络、地址和浏览器跨域限制');throw e}finally{clearTimeout(timeout)}
}
/* 把长资料按题号/章节边界切成小段（约 1800 字），并支持失败对半拆分重试 */
function ai6LooksQuestionStart(line){return /^\s*(?:\d{1,3}\s*[.、．)）]|[一二三四五六七八九十]+\s*[、.．]|#{1,4}\s|\d{1,3}\s*[\[【])/.test(String(line||''));}
function ai6SplitHalf(text){
 const t=String(text||'');if(t.length<240)return[t];const mid=Math.floor(t.length/2);const lines=t.split('\n');
 if(lines.length>=2){let pos=0,pick=-1,best=Infinity;for(let i=0;i<lines.length;i++){if(i>0&&ai6LooksQuestionStart(lines[i])){const d=Math.abs(pos-mid);if(d<best&&pos>t.length*0.15&&t.length-pos>40){pick=pos;best=d}}pos+=lines[i].length+1}
  if(pick>0){const a=t.slice(0,pick).replace(/\s+$/,''),b=t.slice(pick).replace(/^\s+/,'');if(a&&b)return[a,b]}}
 const marks=['\n','。','；',';','，',',',' '];for(const m of marks){const i=t.lastIndexOf(m,mid);if(i>t.length*0.2&&i<t.length*0.8){const a=t.slice(0,i+1).trim(),b=t.slice(i+1).trim();if(a.length>30&&b.length>30)return[a,b]}}
 return[t.slice(0,mid),t.slice(mid)];
}
function aiSplitSource(raw,maxChars){
 const text=String(raw||''),limit=maxChars||1800;if(text.length<=limit)return[text];
 const lines=text.split('\n'),chunks=[];let buf='';
 for(let i=0;i<lines.length;i++){const line=lines[i];if(!buf){buf=line;continue}const next=buf.length+1+line.length;if(next>limit&&(ai6LooksQuestionStart(line)||next>limit*1.35)){chunks.push(buf);buf=line}else buf+='\n'+line}
 if(buf)chunks.push(buf);
 const out=[],queue=chunks.slice();
 while(queue.length){const cur=queue.shift();if(cur.length<=limit*1.5){out.push(cur);continue}const parts=ai6SplitHalf(cur);if(parts.length===2&&parts[0].length<cur.length&&parts[1].length<cur.length){queue.unshift(parts[1]);queue.unshift(parts[0])}else out.push(cur)}
 return out.length?out:[text];
}
function ai6Json(raw){
 const text=String(raw==null?'':raw);
 try{return JSON.parse(text.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim())}catch(e){}
 try{return JSON.parse(ai6RepairJson(text))}catch(e){}
 const list=ai6SalvageObjects(text);
 if(list.length)return /"items"\s*:/.test(text)?{items:list}:{questions:list};
 throw Error('结果不是完整 JSON，原数据没有变化。请分批或重试');
}
async function ai6Test(){let job,started=false;try{ai6ReadConfig();started=true;job=ai6Start('test');ai6Notice='正在测试，只发送一句短提示。';renderApp();await ai6Fetch([{role:'user',content:'请只回复连接成功。'}],job,128,null,true);if(!ai6Active(job))return;ai6Done(job);Object.assign(ai6Session,{tested:true,testedIdentity:ai6Identity(),testedAt:Date.now()});ai6Persist();ai6Notice='连接测试通过。配置已保存在本机；更换配置后需要重新测试。';renderApp();showToast('连接测试通过，配置已保存')}catch(e){if(e.name==='AbortError'||job&&(ai6Job!==job||job.identity!==ai6Identity()))return;if(started){ai6Done(job);ai6Session.tested=false;ai6Session.testedIdentity=''}ai6Notice=e.message;renderApp();showToast(e.message)}}
function ai6ConfigGate(purpose){ai6Pending=purpose;openSheet('先配置并测试 AI',`<p class="muted">填写个人 API 并测试连接，确认后才发送本次选中的资料。</p>${hButton('ai:settings','配置 API','primary')}${hButton('sheet:close','暂时不用','secondary')}`);}
function ai6ImportAssets(){return importCtx.sourceAssetIds.filter(id=>app.assets[id]?.role==='image').map((id,i)=>({id:'img'+(i+1),assetId:id,url:assetUrl(id),page:app.assets[id].page}));}
function beginAIImport(){const s=importCtx;if(!s.fileName)return showToast('请先选择资料');if(!aiReady())return ai6ConfigGate('import');const assets=ai6ImportAssets();if(s.kind==='draft'&&!s.raw.trim()){const source=s.sourceAssetIds.find(id=>app.assets[id]?.mime==='application/pdf');return openSheet('继续处理已保存草稿',`<p class="muted">题目与配图已经保存。${source?'可重新读取保留的 PDF 再继续 AI 整理。':'可手动修正，或重新选择原文件做 AI 整理。'}</p>${source?hButton('ai:reloadSource','重新读取原 PDF','primary'):hButton('im:pick','选择原资料','primary')}${hButton('im:issues:0','手动处理草稿','secondary')}`)}if(s.raw.length>90000)return openSheet('请先拆分资料',`<p class="muted">文字上限为 90,000 字符，当前 ${s.raw.length}。未发送内容。</p>${hButton('im:pick','选择拆分后的资料','primary')}`);if(assets.length&&!ai6Session.vision)return openSheet('资料包含图片或 PDF 原页',`<p class="muted">请配置支持图片输入的模型。也可明确选择只整理文字，原图仍保留，图文关系需自行核对。</p>${hButton('ai:settings','修改模型配置','primary')}${s.raw.trim()?hButton('ai:importText','仅整理文字，图片不参与识别','secondary'):''}`);if((s.kind==='pdf'&&(s.visionTotal||0)>48)||(s.kind!=='pdf'&&assets.length>12))return openSheet('含图页面较多',`<p class="muted">仅含文字的页面不受影响；PDF 会按页分批发给模型识别（每批最多 10 张原页图），不会截断后发送。单份资料含图页超过 48 页时请先按章节拆分。</p>${hButton('im:pick','选择拆分后的资料','primary')}${s.raw.trim()?hButton('ai:importText','仅整理文字，图片暂不识别','secondary'):''}`);return ai6ConfirmImport(false);}
function ai6PdfBatches(s,assets){
 const pages=(s.pageTexts||[]).filter(p=>p&&p.page).map(p=>({page:p.page,text:String(p.text||'')}));
 if(!pages.length)return null;
 const byPage={};(assets||[]).forEach(a=>{if(a.page!=null&&!byPage[a.page])byPage[a.page]=a});
 if(!Object.keys(byPage).length)return null;
 const MAX_IMG=10,MAX_CHARS=4600,out=[];let cur={texts:[],imgs:[],chars:0};
 const flush=()=>{if(!cur.texts.length)return;out.push({text:cur.texts.join('\n\n'),assets:cur.imgs});cur={texts:[],imgs:[],chars:0}};
 pages.forEach(p=>{
  const img=byPage[p.page],add=img?1:0;
  if(cur.texts.length&&(cur.imgs.length+add>MAX_IMG||(cur.chars+p.text.length>MAX_CHARS&&cur.imgs.length>0)))flush();
  if(cur.texts.length&&cur.chars+p.text.length>MAX_CHARS&&!img&&!cur.imgs.length)flush();
  cur.texts.push(p.text);cur.chars+=p.text.length+2;
  if(img)cur.imgs.push(img);
  if(cur.imgs.length>=MAX_IMG||cur.chars>=MAX_CHARS)flush();
 });
 flush();
 out.forEach(b=>{if(b.assets.length)b.text='本次随附原页图片依次为：'+b.assets.map(a=>a.id+'（第 '+(a.page||'?')+' 页）').join('、')+'，按顺序随附，与下文对应页的题目配套；\n\n'+b.text});
 return out.length?out:null;
}
function ai6ConfirmImport(textOnly){const s=importCtx,assets=textOnly?[]:ai6ImportAssets();s.aiTextOnly=textOnly;ai6Pending='import';const plan=(!textOnly&&assets.length&&s.kind==='pdf')?ai6PdfBatches(s,assets):null;const batchTxt=plan&&plan.length>1?plan.length+' 批（每批最多 10 张原页图）':(assets.length?assets.length+' 张含图原页或图片':'');openSheet('确认发送这份资料',`<div class="card"><b>${hEsc(s.fileName)}</b><p>${hEsc(ai6HostOf(ai6Session.baseUrl))} · ${hEsc(ai6Session.model)}</p><p>${s.raw.length} 字符${batchTxt?'，'+batchTxt:''}，可能产生 API 费用。</p></div>${textOnly?'<div class="demo-note">仅文字参加本次识别。原页保留，图文关系需要核对。</div>':''}<p class="muted im6-caption">结果先显示摘要。可一键批准完整题目，缺失答案保留待处理。模型可能漏题或判断错误，请结合原文抽查。</p>${hButton('ai:importRun','确认发送并整理','primary')}${hButton('sheet:close','取消','secondary')}`);}
/* 校验并规范 AI 返回的 imageBox：兼容 0~1、0~100、0~1000 三种坐标；
   拒绝整页/大半页/成块文本区域，避免把整页当配图挂到题目上 */
function im6NormBox(box){
 if(!Array.isArray(box)||box.length!==4)return null;
 let a=box.map(Number);if(a.some(v=>!Number.isFinite(v)))return null;
 const mx=Math.max.apply(null,a);
 if(mx>1.5){const d=mx>100?1000:100;a=a.map(v=>v/d)}
 a=[Math.max(0,Math.min(1,a[0])),Math.max(0,Math.min(1,a[1])),Math.max(0,Math.min(1,a[2])),Math.max(0,Math.min(1,a[3]))];
 if(!(a[2]>a[0]&&a[3]>a[1]))return null;
 const w=a[2]-a[0],h=a[3]-a[1];
 if(w<0.025||h<0.025||w*h>0.42)return null;
 if(w>0.9&&h>0.5)return null;
 if(h>0.8&&w>0.5)return null;
 if(w>0.95||h>0.95)return null;
 return a;
}
function im6CropDataUrl(url,box){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{try{const nb=im6NormBox(box);if(!nb)throw Error('bad box');let x0=nb[0],y0=nb[1],x1=nb[2],y1=nb[3];const W=img.naturalWidth||img.width,H=img.naturalHeight||img.height;const px=(x1-x0)*0.03+0.004,py=(y1-y0)*0.03+0.004;x0=Math.max(0,x0-px);y0=Math.max(0,y0-py);x1=Math.min(1,x1+px);y1=Math.min(1,y1+py);const sx=Math.round(x0*W),sy=Math.round(y0*H),sw=Math.max(1,Math.round((x1-x0)*W)),sh=Math.max(1,Math.round((y1-y0)*H));const c=document.createElement('canvas');c.width=sw;c.height=sh;c.getContext('2d').drawImage(img,sx,sy,sw,sh,0,0,sw,sh);resolve(c.toDataURL('image/jpeg',.87))}catch(e){reject(e)}};img.onerror=()=>reject(Error('image load failed'));img.src=url})}
async function ai6PrepareRecords(list,assets){
 const byId={};(assets||[]).forEach(a=>{byId[a.id]=a});const out=[];
 for(const raw of list){const q={...raw},stem=String(q.stem??'');const refIds=Array.isArray(q.imageIds)?q.imageIds.filter(x=>typeof x==='string'):[];const pageRef=refIds.find(id=>byId[id]&&byId[id].page!=null);let cropped='',usedAssetId='';
  const box=pageRef?im6NormBox(q.imageBox):null;
  if(box){try{cropped=await im6CropDataUrl(byId[pageRef].url,box)}catch(e){}}
  delete q.imageBox;delete q.aiFigurePending;
  const kept=refIds.filter(id=>!(byId[id]&&byId[id].page!=null));
  if(cropped)q.image=cropped;
  else if(typeof im6AutoFigure==='function'&&typeof importCtx!=='undefined'&&importCtx&&IM6_FIGURE_RE.test(stem)){
   // AI 没给框、框无效或框了整页时，尝试用本地检测到的图形区域裁剪
   try{const fid=im6AutoFigure(importCtx,q,byId[pageRef]&&byId[pageRef].page);if(fid)usedAssetId=fid}catch(e){}
  }
  if(usedAssetId)kept.push(usedAssetId);
  if(kept.length)q.imageIds=kept;
  else if(cropped){delete q.imageIds;q.aiFigurePending=false}
  else{delete q.imageIds;q.aiFigurePending=IM6_FIGURE_RE.test(stem)}
  out.push(q);
 }
 return out;
}
async function ai6ImportRun(){
 if(!aiReady())return ai6ConfigGate('import');
 const s=importCtx,assets=s.aiTextOnly?[]:ai6ImportAssets();
 const pdfPlan=(assets.length&&s.kind==='pdf')?ai6PdfBatches(s,assets):null;
 if(!pdfPlan&&assets.length>12)return showToast('资料超过本轮上限，请先拆分');
 if(s.raw.length>90000)return showToast('资料超过本轮上限，请先拆分');
 const job=ai6Start('import'),generation=im6Generation;
 s.method='ai';s.step='working';s.aiWarn='';closeSheet();
 const batches=pdfPlan?pdfPlan:(assets.length?[{text:s.raw,assets}]:aiSplitSource(s.raw,1800).map(t=>({text:t,assets:[]})));
 const CONCURRENCY=3,MAX_REQUESTS=Math.max(30,Math.min(70,batches.length*2+8)),MAX_TOKENS=16000;
 const totalChars=batches.reduce((a,b)=>a+(b.text||'').length,0)||1;
 const prog={parsed:0,issues:0,percent:0,batch:1,batches:batches.length,done:0,running:0,hint:''};ai6Progress=prog;
 const active=[],results=new Array(batches.length),errorsList=[],finished=batches.map(()=>false);
 let nextIdx=0,doneCount=0,doneChars=0,doneParsed=0,doneIssues=0,skippedBad=0,lastPaint=0,slotsFree=CONCURRENCY,requestCount=0;
 const waiters=[];
 const acquire=()=>new Promise((res)=>{if(slotsFree>0){slotsFree--;res()}else waiters.push(res)});
 const release=()=>{if(waiters.length)waiters.shift()();else slotsFree++};
 const alive=()=>ai6Active(job)&&importCtx===s&&generation===im6Generation&&s.step==='working'&&ai6Progress===prog;
 const paint=(force)=>{if(!alive())return;let parsed=doneParsed,issues=doneIssues,partial=0,thinking=0;
  for(const a of active){const c=a.tally.counts();parsed+=c.parsed;issues+=c.issues;partial+=a.chars*Math.min(0.85,0.06+c.parsed*0.08);if(!c.parsed&&a.reasoning>0)thinking=1}
  prog.parsed=Math.max(prog.parsed||0,parsed);prog.issues=Math.max(prog.issues||0,issues);prog.done=doneCount;prog.running=active.length;
  prog.percent=Math.max(prog.percent||0,Math.min(96,Math.round(((doneChars+partial)/totalChars)*96)));
  prog.hint=(parsed===0&&thinking)?'模型正在思考，随后逐题输出…':'';
  const now=Date.now();if(force||now-lastPaint>140){lastPaint=now;renderApp()}
 };
 const ask=async(batch,splitDepth,retryCount)=>{
  const chunk=batch.text||'',batchAssets=batch.assets||[];
  if(!alive())return{records:[],canceled:true};
  if(requestCount>=MAX_REQUESTS){doneChars+=chunk.length;doneIssues+=1;paint(true);return{records:[],error:'请求次数达到上限，已停止继续拆分'}}
  requestCount++;await acquire();if(!alive()){release();return{records:[],canceled:true}}
  const sub=ai6ChildJob(job),tally=ai6Tally(),slot={tally,chars:chunk.length,reasoning:0};active.push(slot);
  let text='',err=null;
  try{
   const content=[{type:'text',text:'请把复习资料整理为严格JSON对象 {questions:[{type:single|multiple|judge|fill|short|essay,stem,options:[],answer,analysis,chapter,tags:[],imageIds:[]}]}。单选答案用0起始索引，多选用索引数组，判断用布尔，填空用每空字符串数组，简答和综合大题用参考答案字符串。严禁自行解题、推导或补全答案：只有原文明确写出的参考答案（答案行、括号内标注、判断题的√/×等）才能填入 answer；原文没有明确答案的一律设 null、analysis 留空，不要凭知识自行作答，不要编造解析。不要漏题、不要合并题目：按原文顺序逐题输出，独立题目分别成题，综合题保留小问。题干中若原文括号里写有答案（如“（ A ）”“（ D ）”“（√）”“（答案：D）”），必须把该答案标注从题干中移除——句中空位改成“（ ）”，句末标注直接删去——并把该字母或对错写入 answer，绝不能把答案字母留在题干里。options 只保留选项内容本身：去掉“A.”“A、”“(A)”等序号前缀，不改变选项文字与公式，不要丢选项。图片/原页仅在题目必须依赖它才能作答（如含图、图表、扫描页）时，才在imageIds中填对应编号img1、img2…；文字已完整、可直接作答的纯文字题，imageIds必须为空数组，禁止给纯文字题关联整页图片。若题目需要配图且图来自随附页图片（扫描页、整页图或照片），为该题增加imageBox字段：[x0,y0,x1,y1]，是相对所引用图片宽高的0到1归一化坐标，只框住该题所需的图/图题区域，框的宽高通常都不超过页面的 80%，不要把整页、整块题干或其他题目框进去，不要框整页；同时imageIds填对应图片编号img1、img2…。如果无法确定图形位置或文字已足够作答，就不要返回 imageBox。纯文字题不要返回imageBox。章节：chapter 只有原文出现明确章节标题（如“第一章 …”“Chapter 1”“1.1 …”）时才填该标题；原文没有章节标题，或只是“一、选择题 / 二、填空题”这类题型分区时，chapter 一律填“全部章节”，不要按题型、题号或内容自行编造章节名。tags 仅填原文明确出现的关键词，没有就填空数组。公式与符号：数学、物理、电路等公式一律用 LaTeX 表示并放进定界符，行内公式用 \\(...\\)，独占一行的公式用 \\[...\\]；例如 \\(Y=\\overline{A}+\\overline{A}B\\)、\\(S_1S_0\\)、\\(\\frac{a}{b}\\)。不要用撇号代替上划线，也不要用图片代替能用文本表达的公式；电路图、波形图、坐标图等图形仍用 imageBox 裁剪。JSON 字符串中的反斜杠按 JSON 规则转义为双反斜杠。仅返回JSON。\n来源文字\n'+chunk}].concat(batchAssets.map((a)=>({type:'image_url',image_url:{url:a.url}})));
   text=await ai6Fetch([{role:'system',content:'谨慎整理用户资料，只提取原文信息，不自行解题或补写答案，不编造内容。仅返回严格JSON。'},{role:'user',content}],sub,MAX_TOKENS,(full,rLen)=>{slot.reasoning=rLen||0;tally.feed(full);paint(false)});
  }catch(e){err=e}finally{release()}
  const ai=active.indexOf(slot);if(ai>=0)active.splice(ai,1);
  if(!alive()||(err&&err.name==='AbortError'))return{records:[],canceled:true};
  if(!err){
   try{
    const p=ai6Json(text),list=Array.isArray(p)?p:(p&&p.questions);
    if(!Array.isArray(list)||!list.length)throw Error('结果需包含候选题');
    if(batchAssets.length)for(const a of batchAssets)s.imageAliases[a.id]=a.assetId;
    const records=[];let bad=0;
    for(let i=0;i<list.length;i++){try{records.push(im6NormalizeQ(list[i],i))}catch(e){bad++}}
    if(!records.length)throw Error('本段题目格式无法识别');
    doneChars+=chunk.length;doneParsed+=records.length;doneIssues+=records.filter((r)=>!im6QuestionReady(r)).length+bad;skippedBad+=bad;paint(true);
    return{records};
   }catch(e){err=e}
  }
  const msg=(err&&err.message)||'AI 整理未完成';
  if(/HTTP (429|5\d\d)|超时|无法连接|网络/.test(msg)&&retryCount<2){await new Promise((r)=>setTimeout(r,700*(retryCount+1)));if(!alive())return{records:[],canceled:true};return ask(chunk,splitDepth,retryCount+1)}
  const splittable=/长度限制|完整 JSON|候选题|格式|响应格式|未返回可用内容/.test(msg);
  if(splittable&&chunk.length>360&&splitDepth<4){const parts=ai6SplitHalf(chunk);if(parts.length===2&&parts[0].length&&parts[1].length){const both=await Promise.all([ask({text:parts[0],assets:batchAssets},splitDepth+1,0),ask({text:parts[1],assets:batchAssets},splitDepth+1,0)]);if(both[0].canceled||both[1].canceled)return{records:[],canceled:true};return{records:(both[0].records||[]).concat(both[1].records||[]),error:[both[0].error,both[1].error].filter(Boolean).join('；')}}}
  doneChars+=chunk.length;doneIssues+=1;paint(true);return{records:[],error:msg};
 };
 try{
  const worker=async()=>{while(true){if(!alive())return;const bi=nextIdx++;if(bi>=batches.length)return;let res;try{res=await ask(batches[bi],0,0)}catch(e){res={records:[],error:(e&&e.message)||'AI 整理未完成'}}if(res.canceled||!alive())return;results[bi]=res.records||[];if(res.error)errorsList.push((batches.length>1?'第 '+(bi+1)+' 段：':'')+res.error);finished[bi]=true;doneCount++;paint(true)}};
  const workers=[];for(let w=0;w<Math.min(CONCURRENCY,batches.length);w++)workers.push(worker());await Promise.all(workers);
  if(!alive())return;
  const allRecords=[];for(let i=0;i<results.length;i++)if(results[i])allRecords.push.apply(allRecords,results[i]);
  if(!allRecords.length)throw Error(errorsList[0]||'AI 整理未完成');
  prog.parsed=Math.max(prog.parsed||0,allRecords.length);prog.issues=Math.max(prog.issues||0,doneIssues);prog.percent=100;prog.hint='';prog.done=batches.length;prog.running=0;
  s.aiWarn=errorsList.length?('有 '+errorsList.length+' 个小段未能整理（'+errorsList[0]+'），其余题目已保留，请对照原文抽查'):(skippedBad?('已跳过 '+skippedBad+' 道格式异常的候选题'):'');
  renderApp();ai6Progress=null;ai6Done(job);im6SetResults(allRecords);
  if(errorsList.length)showToast('有 '+errorsList.length+' 个小段未完成，已保留其余题目');
 }catch(e){
  if(ai6Progress===prog)ai6Progress=null;
  if(ai6Job!==job||job.identity!==ai6Identity()||importCtx!==s||generation!==im6Generation||s.step!=='working'||(e&&e.name==='AbortError'))return;
  ai6Done(job);s.step='failed';s.error=e.message;renderApp();
 }
}
/* 通用并行分段请求：全局并发 3，支持流式进度、失败对半重试、429/超时退避、请求总数上限 */
async function ai6PoolBatches(items,opts){
 const o=opts||{},batchSize=o.batchSize||4,CONC=o.concurrency||3,MAX_TOKENS=o.maxTokens||16000,parent=o.job,total=items.length;
 const batches=[];for(let i=0;i<total;i+=batchSize)batches.push(items.slice(i,i+batchSize));
 const results=new Array(batches.length),errors=[];
 const alive=()=>{if(!parent||!ai6Active(parent))return false;return o.alive?!!o.alive():true};
 const prog={total,parsed:0,issues:0,percent:0,batches:batches.length,doneBatches:0,label:o.label||'正在处理',hint:''};
 const active=[];const MAX_REQ=Math.max(8,Math.min(30,batches.length*3+4));let doneItems=0,returnedDone=0,failedLeaves=0,nextIdx=0,doneBatches=0,lastPaint=0,slots=CONC,reqCount=0;
 const waiters=[];const acquire=()=>new Promise((res)=>{if(slots>0){slots--;res()}else waiters.push(res)});const release=()=>{if(waiters.length)waiters.shift()();else slots++};
 const paint=(force)=>{if(!alive())return;let streamed=0,streamBad=0,partial=0;
  for(const a of active){const c=a.tally.counts();streamed+=c.parsed;streamBad+=c.bad;partial+=a.size*Math.min(0.85,0.06+c.parsed*0.15)}
  prog.parsed=Math.max(prog.parsed||0,Math.min(total,returnedDone+streamed));
  prog.issues=Math.max(prog.issues||0,failedLeaves+streamBad);
  prog.percent=Math.max(prog.percent||0,Math.min(96,Math.round(((doneItems+partial)/Math.max(1,total))*96)));
  prog.doneBatches=doneBatches;
  prog.hint=(prog.parsed===0&&active.some((a)=>a.reasoning>0))?'模型正在思考，随后逐题输出…':'';
  prog.label=prog.hint||(prog.batches>1?(o.label||'正在处理')+'（并行 '+prog.batches+' 段，已完成 '+doneBatches+'/'+prog.batches+' 段）':(o.label||'正在处理'));
  const now=Date.now();if((force||now-lastPaint>120)&&typeof o.onProgress==='function'){lastPaint=now;o.onProgress(prog)}
 };
 const ask=async(batch,depth,retryCount)=>{
  if(!alive())return{canceled:true};if(!batch.length)return{list:[]};
  if(reqCount>=MAX_REQ){doneItems+=batch.length;failedLeaves+=1;paint(true);return{error:'请求次数达到上限，已停止继续重试'}}
  reqCount++;await acquire();if(!alive()){release();return{canceled:true}}
  const sub=ai6ChildJob(parent),tally=ai6ItemTally(),slot={tally,size:batch.length,reasoning:0};active.push(slot);
  let text='',err=null;
  try{const messages=o.buildMessages(batch);text=await ai6Fetch(messages,sub,MAX_TOKENS,(full,rLen)=>{slot.reasoning=rLen||0;tally.feed(full);paint(false)})}catch(e){err=e}finally{release()}
  const ai=active.indexOf(slot);if(ai>=0)active.splice(ai,1);
  if(!alive()||(err&&err.name==='AbortError'))return{canceled:true};
  if(!err){try{const p=ai6Json(text),list=Array.isArray(p)?p:(p&&p.items);if(!Array.isArray(list)||!list.length)throw Error('模型未返回有效结果');doneItems+=batch.length;returnedDone+=list.length;doneBatches+=1;paint(true);return{list}}catch(e){err=e}}
  const msg=(err&&err.message)||'处理未完成';
  if(/HTTP (429|5\d\d)|超时|无法连接|网络/.test(msg)&&retryCount<2){await new Promise((r)=>setTimeout(r,700*(retryCount+1)));if(!alive())return{canceled:true};return ask(batch,depth,retryCount+1)}
  const splittable=/长度限制|完整 JSON|有效结果|items|格式|响应格式|未返回/.test(msg);
  if(splittable&&batch.length>1&&depth<2){const mid=Math.ceil(batch.length/2);const both=await Promise.all([ask(batch.slice(0,mid),depth+1,0),ask(batch.slice(mid),depth+1,0)]);if(both[0].canceled||both[1].canceled)return{canceled:true};return{list:(both[0].list||[]).concat(both[1].list||[]),error:[both[0].error,both[1].error].filter(Boolean).join('；')}}
  doneItems+=batch.length;failedLeaves+=1;paint(true);return{error:msg};
 };
 try{
  const worker=async()=>{while(true){if(!alive())return;const bi=nextIdx++;if(bi>=batches.length)return;let res;try{res=await ask(batches[bi],0,0)}catch(e){res={error:(e&&e.message)||'处理未完成'}}if(res.canceled||!alive())return;if(res.list)results[bi]=res.list;if(res.error)errors.push((batches.length>1?'第 '+(bi+1)+' 段：':'')+res.error);paint(true)}};
  const workers=[];for(let w=0;w<Math.min(CONC,batches.length);w++)workers.push(worker());await Promise.all(workers);
  if(!alive())return{canceled:true,results,errors,prog};
  prog.percent=Math.max(prog.percent||0,100);if(typeof o.onProgress==='function')o.onProgress(prog);
  return{canceled:false,results,errors,prog};
 }catch(e){return{canceled:!!(e&&e.name==='AbortError'),error:(e&&e.message)||'处理未完成',results,errors,prog}}
}

/* 给草稿缺答案的题目用 AI 生成参考答案（仅更新缺答案题；生成成功后由用户确认入库） */
async function ai6FillDraft(d,origin){
 if(!d)return;
 if(ai6Fill&&ai6Fill.busy)return showToast('正在生成答案，请稍候');
 if(!aiReady()){ai6Pending=origin==='draft'?'draftfill:'+d.id:'importfill';return ai6ConfigGate(ai6Pending)}
 const targets=d.questions.filter(ai6NeedsAnswer);
 if(!targets.length)return showToast('这份草稿没有缺答案的题目');
 const job=ai6Start('fill'),fs={busy:true,draftId:d.id,origin:origin||'import',prog:null};ai6Fill=fs;
 const paint=(prog)=>{if(ai6Fill!==fs||!fs.busy)return;fs.prog=Object.assign({},prog);ai6Fill=fs;renderApp()};
 paint({total:targets.length,parsed:0,issues:0,percent:0,label:'正在准备…',hint:''});renderApp();
 try{
  const payload=targets.map((q)=>({id:q.id,type:q.type,stem:q.stem,options:(q.options||[]).slice(),analysis:String(q.analysis||'').slice(0,1200)}));
  const out=await ai6PoolBatches(payload,{job,batchSize:4,concurrency:3,maxTokens:16000,alive:()=>ai6Fill===fs&&fs.busy&&ai6Active(job),buildMessages:(batch)=>ai6FillMessages(batch),label:'正在并行生成缺失答案',onProgress:paint});
  if(ai6Fill!==fs||!fs.busy||!ai6Active(job))return;
  if(out.canceled){fs.busy=false;ai6Fill=null;renderApp();return}
  const byId={};(out.results||[]).forEach((list)=>{if(!Array.isArray(list))return;list.forEach((r)=>{if(r&&typeof r.id==='string'&&!byId[r.id])byId[r.id]=r})});
  let filled=0,invalid=0;
  targets.forEach((q)=>{const r=byId[q.id];if(!r){invalid++;return}
   const candidate=Object.assign({},q,{answer:r.answer,analysis:String(q.analysis||'').trim()?q.analysis:String(r.analysis||'').trim()});
   if(!im6QuestionReady(candidate)){invalid++;return}
   q.answer=structuredClone(candidate.answer);q.analysis=candidate.analysis;q.revision=(q.revision||1)+1;q.pendingReason='';filled++;
  });
  d.questions.forEach((q)=>{q.ready=im6QuestionReady(q)});
  fs.busy=false;ai6Fill=null;ai6Done(job);
  if(filled){markChanged();if(typeof flushData==='function')flushData()}
  renderApp();
  if(filled)showToast('已补齐 '+filled+' 题答案'+(invalid?'，'+invalid+' 题未能生成':'')+'（AI 生成仅供参考）');
  else showToast('没有生成有效答案'+(out.errors&&out.errors.length?'：'+out.errors[0]:''));
 }catch(e){if(ai6Fill===fs){fs.busy=false;ai6Fill=null}if(ai6Job===job)ai6Done(job);if(e&&e.name!=='AbortError')showToast((e&&e.message)||'AI 补答案未完成');renderApp()}
}
function ai6CancelFill(){if(!ai6Fill||!ai6Fill.busy)return;const origin=ai6Fill.origin;ai6Fill.busy=false;ai6Fill=null;cancelAIWork();renderApp();showToast('已取消补答案，内容未改变')}

function startAIAudit(bankId){cancelAIWork();const bank=bankById(bankId);if(!bank)return showToast('这份题库已不存在');ai6Audit={bankId,mode:'both',ids:bank.questions.map(q=>q.id),items:[],busy:false,error:''};navigate('aiAudit',{bankId});}
function ai6AuditBank(){return bankById(ai6Audit.bankId||getScreenParams()?.bankId);}
function renderAIAudit(){
 const bank=ai6AuditBank();if(!bank)return `<div class="v5-page">${hEmpty('题库已不存在','请返回题库重新选择')}</div>`;
 if(!ai6Audit.bankId)ai6Audit.bankId=bank.id;
 const taskNames={both:'核对答案并补缺失解析',answers:'只核对答案',missing:'只补充缺失解析'};
 let body='';if(ai6Audit.busy)body=`<div class="im6-busy"><i></i><h2>正在核对所选题目</h2><p>只发送你选择的内容，原题暂不改变。</p>${hButton('ai:cancel','取消本次操作','outline')}</div>`;
 else if(ai6Audit.items.length)body=`<div class="card soft"><b>${ai6Audit.items.length} 条候选建议</b><p>未采纳内容不改变原题。一次采纳全部建议同样需要你确认。</p></div>${hButton('ai:adoptAll','一键采纳所有有效建议','primary')}<div class="stack im6-caption">${ai6Audit.items.map((it,i)=>{const q=findQuestion(it.id);return `<article class="ai6-card"><div class="row between">${hTag(IM6_TYPE_NAMES[q?.type]||'题目')}<small>${it.accepted?'已采纳':'待确认'}</small></div><h3>${hRich(q?.stem||'原题已删除')}</h3><div class="ai6-compare"><div><small>当前答案</small><p>${hRich(ai6Answer(it.original))}</p></div><div><small>建议答案</small><p>${hRich(ai6Answer(it.candidate))}</p></div></div><p class="muted">${hEsc(it.note)}</p>${it.candidate.analysis!==it.original.analysis?`<div class="card soft"><b>候选解析</b><p>${hRich(it.candidate.analysis)}</p></div>`:''}${!it.accepted?hButton('ai:adopt:'+i,'核实后采纳这题','secondary'):''}</article>`}).join('')}</div>${hButton('ai:auditReset','重新选择任务与范围','outline')}`;
 else body=`<div class="card soft"><b>${hEsc(bank.name)}</b><p>当前选择 ${ai6Audit.ids.length} 题，${aiReady()?'AI 已测试':'真实调用前需配置并测试 AI'}。</p></div><div class="stack im6-caption">${Object.entries(taskNames).map(([mode,label])=>hButton('ai:task:'+mode,label+(ai6Audit.mode===mode?' ✓':''),'outline')).join('')}${hButton('ai:range','选择题目范围','secondary')}${hButton('ai:auditConfirm','核对发送范围并继续','primary')}${hButton('ai:auditDemo','用模拟建议体验人工审批','outline')}</div>${ai6Audit.error?`<div class="state-error im6-caption">${hEsc(ai6Audit.error)}</div>`:''}<p class="muted im6-caption">补解析只补空缺，已有解析保持原样。答案建议先比较后采纳。模拟建议不会联网，但采纳后会更新本机原型。</p>`;
 return `<div class="v5-page"><div class="page-head"><div class="eyebrow">题库管理 · 可选 AI</div><h1>核对与补解析</h1><p>${hEsc(taskNames[ai6Audit.mode])}</p></div>${body}</div>`;
}
function ai6Answer(q){if(!q)return '题目已不存在';const a=q.answer;if(q.type==='single')return Number.isInteger(a)?String.fromCharCode(65+a)+' · '+(q.options[a]||''):'待核实';if(q.type==='multiple')return Array.isArray(a)?a.map(n=>String.fromCharCode(65+n)).join('、'):'待核实';if(q.type==='judge')return a===true?'正确':a===false?'错误':'待核实';return Array.isArray(a)?a.join('；'):a||'待核实';}
function ai6AuditRange(){const bank=ai6AuditBank();if(!bank)return;openSheet('选择本次核对题目',`<p class="muted">已选 ${ai6Audit.ids.length} 题。只发送当前勾选内容。</p>${bank.questions.map((q,i)=>hButton('ai:toggle:'+q.id,`<span>${i+1}. ${hRich(String(q.stem||'').length>75?String(q.stem||'').slice(0,75):String(q.stem||''))}</span><b>${ai6Audit.ids.includes(q.id)?'✓':''}</b>`,'ai6-option '+(ai6Audit.ids.includes(q.id)?'active':''))).join('')}${hButton('ai:rangeDone','确认范围','primary')}`);}
function ai6ConfirmAudit(){const bank=ai6AuditBank();if(!bank)return;if(!ai6Audit.ids.length)return showToast('请至少选择一道题');if(!aiReady())return ai6ConfigGate('audit:'+bank.id);const qs=bank.questions.filter(q=>ai6Audit.ids.includes(q.id));openSheet('确认发送所选题目',`<div class="card"><b>${hEsc(bank.name)}</b><p>${qs.length} 道题的题干、选项、参考答案、解析将发送给 ${hEsc(ai6HostOf(ai6Session.baseUrl))} 的 ${hEsc(ai6Session.model)}。</p></div><p class="muted im6-caption">可能产生 API 费用。原题不自动覆盖，生成建议后由你采纳。</p>${hButton('ai:auditRun','确认发送并核对','primary')}${hButton('sheet:close','取消','secondary')}`);}
async function ai6AuditRun(){
 const bank=ai6AuditBank();if(!bank)return;if(!aiReady())return ai6ConfigGate('audit:'+bank.id);
 if(ai6Audit.busy)return showToast('正在处理中，请稍候');
 const state=ai6Audit,ids=state.ids.filter((id)=>bank.questions.some((q)=>q.id===id)),mode=state.mode;
 let qs=bank.questions.filter((q)=>ids.includes(q.id));
 if(mode==='fillanswer')qs=qs.filter(ai6NeedsAnswer);
 if(!qs.length)return showToast(mode==='fillanswer'?'所选题目中没有缺答案的题':'请至少选择一道题');
 const job=ai6Start('audit'),snapshots=new Map(qs.map((q)=>[q.id,JSON.stringify(q)]));
 state.items=[];state.busy=true;state.error='';state.warning='';state.progress={parsed:0,total:qs.length,issues:0,percent:0,label:'正在准备…',hint:''};
 closeSheet();renderApp();
 const paint=(prog)=>{if(ai6Audit!==state||!state.busy)return;state.progress=Object.assign({},prog);renderApp()};
 try{
  const payload=mode==='fillanswer'
   ?qs.map((q)=>({id:q.id,type:q.type,stem:q.stem,options:(q.options||[]).slice(),analysis:String(q.analysis||'').slice(0,1200)}))
   :qs.map((q)=>({id:q.id,type:q.type,stem:q.stem,options:q.options,answer:q.answer,analysis:q.analysis}));
  const buildMessages=(batch)=>{
   if(mode==='fillanswer')return ai6FillMessages(batch);
   const task=mode==='answers'?'仅核对答案，解析保持原样。':mode==='missing'?'仅补缺失解析，答案保持原样。':'核对答案，只有缺失解析才补充解析。';
   return [{role:'system',content:'谨慎核对学科习题，不能确认时保留原答案，在note说明疑点。仅返回严格JSON。'},{role:'user',content:task+'请返回 {items:[{id,answer,analysis,note}]}，必须每题都返回，id保持原样，不更改题干和选项。答案类型保持与原题一致。答案与解析中的公式同样用 LaTeX 定界符表示：行内公式用 \\(...\\)，独占一行用 \\[...\\]，不要用撇号代替上划线。\n题目\n'+JSON.stringify(batch)}];
  };
  const out=await ai6PoolBatches(payload,{job,batchSize:4,concurrency:3,maxTokens:16000,alive:()=>ai6Audit===state&&state.busy&&ai6Active(job),buildMessages,label:mode==='fillanswer'?'正在并行生成缺失答案':'正在并行核对与补全',onProgress:paint});
  if(ai6Audit!==state||!state.busy||!ai6Active(job))return;
  if(out.canceled){state.busy=false;state.progress=null;renderApp();return}
  const byId={};let dupCount=0;
  (out.results||[]).forEach((list)=>{if(!Array.isArray(list))return;list.forEach((r)=>{if(r&&typeof r.id==='string'&&snapshots.has(r.id)&&!byId[r.id])byId[r.id]=r;else dupCount++})});
  const items=[];let missingCount=0,invalidCount=0;
  qs.forEach((orig)=>{const r=byId[orig.id];if(!r){missingCount++;return}
   const original=JSON.parse(snapshots.get(orig.id));
   const candidate=Object.assign({},original,mode==='fillanswer'
    ?{answer:r.answer,analysis:String(original.analysis||'').trim()?original.analysis:String(r.analysis||'').trim()}
    :{answer:mode==='missing'?original.answer:r.answer,analysis:(mode==='answers'||String(original.analysis||'').trim())?original.analysis:String(r.analysis||'')});
   candidate.ready=im6QuestionReady(candidate);
   if(!candidate.ready){invalidCount++;return}
   const note=String(r.note||(mode==='fillanswer'?'AI 生成的参考答案，仅供参考，请核实后再采纳。':'模型未提供依据，请对照资料核实。'));
   items.push({id:orig.id,revision:original.revision,snapshot:snapshots.get(orig.id),original,candidate,note,accepted:false});
  });
  state.items=items;state.busy=false;state.progress=null;state.lastMode=mode;
  const failedBatches=out.errors?out.errors.length:0,issues=missingCount+invalidCount+dupCount+failedBatches;
  state.warning=issues?('有 '+(missingCount+invalidCount+dupCount)+' 题未生成有效建议'+(failedBatches?'，'+failedBatches+' 个分段失败（'+out.errors[0]+'）':'')+'；其余建议可正常核实采纳。'):'';
  if(!items.length){state.error=(out.errors&&out.errors[0])||state.warning||'没有生成有效建议，原题没有变化';state.warning=''}
  ai6Done(job);renderApp();
  if(items.length)showToast('已生成 '+items.length+' 条建议');
 }catch(e){
  if(ai6Audit!==state)return;
  state.busy=false;state.progress=null;
  if(e&&e.name==='AbortError'){renderApp();return}
  ai6Done(job);state.error=(e&&e.message)||'核对未完成';renderApp();
 }
}
function ai6AuditDemo(){const bank=ai6AuditBank();if(!bank)return;const qs=bank.questions.filter(q=>ai6Audit.ids.includes(q.id));ai6Audit.items=qs.map(q=>({id:q.id,revision:q.revision,snapshot:JSON.stringify(q),original:structuredClone(q),candidate:{...structuredClone(q),analysis:q.analysis||'模拟补充解析，用于体验审批。请核实后再采纳。'},note:'模拟建议 · 没有调用模型或上传内容。采纳后会写入本机题库。',accepted:false}));renderApp();}
function ai6Adopt(index){const it=ai6Audit.items[index],q=it&&findQuestion(it.id);if(!it||it.accepted)return false;if(!q||q.revision!==it.revision||JSON.stringify(q)!==it.snapshot){showToast('原题已变化，建议已过期，请重新核对');return false;}try{v6Question(it.candidate,new Set(Object.keys(app.assets)),{bankId:it.candidate.bankId})}catch(e){showToast('建议内容不符合保存格式，请手动核对');return false;}if(!im6QuestionReady(it.candidate)){showToast('候选答案不完整，未更新原题');return false;}q.answer=structuredClone(it.candidate.answer);q.analysis=it.candidate.analysis;q.revision++;q.ready=true;if(typeof clearEditedPractice==='function')clearEditedPractice(q.bankId,q.id);it.accepted=true;const b=bankById(q.bankId);if(b)b.updatedAt=Date.now();markChanged();return true;}
function aiAction(action){
 if(!action.startsWith('ai:'))return false;const rest=action.split(':');const cmd=rest[1],value=rest.slice(2).join(':');
 if(cmd==='settings'){closeSheet();navigate('ai');return true;}
 if(cmd==='save'){try{ai6ReadConfig();ai6ClearSaved();ai6Session.tested=false;ai6Session.testedIdentity='';ai6Notice='已设为仅本次使用：关闭 App 后配置不会保留。';renderApp();showToast('仅本次使用，不会保存')}catch(e){showToast(e.message)}return true;}
 if(cmd==='forget'){ai6ClearSaved();Object.assign(ai6Session,{baseUrl:AI6_DEFAULT_URL,model:'',key:'',vision:false,tested:false,testedIdentity:'',testedAt:0});ai6Notice='已清除本机保存的配置。';renderApp();showToast('已清除保存的配置');return true;}
 if(cmd==='test')return ai6Test().then(()=>true);
 if(cmd==='continue'){if(ai6Pending==='import'){navigate('import',{}, {importPrepared:true});beginAIImport()}else if(ai6Pending==='importfill'){const d=im6Draft();if(d){if(ui.screen!=='import')navigate('import',{}, {importPrepared:true});ai6FillDraft(d,'import')}}else if(ai6Pending.startsWith('draftfill:')){const did=ai6Pending.slice(10),d=app.drafts.find((x)=>x.id===did);if(d){if(ui.screen!=='questions'||ui.params.draftId!==did)navigate('questions',{draftId:did},{force:true});ai6FillDraft(d,'draft')}}else if(ai6Pending.startsWith('audit:')){startAIAudit(ai6Pending.split(':')[1])}return true;}
 if(cmd==='cancel'){const hadFill=!!(ai6Fill&&ai6Fill.busy);if(ai6Audit.busy){ai6Audit.warning='已取消本次操作，原题没有变化。'}cancelAIWork();ai6Progress=null;if(importCtx.step==='working')importCtx.step='selected';closeSheet();renderApp();showToast(hadFill?'已取消补答案，内容未改变':'已取消，原数据保持不变');return true;}
 if(cmd==='importText'){ai6ConfirmImport(true);return true;}
 if(cmd==='importRun')return ai6ImportRun().then(()=>true);
 if(cmd==='reloadSource'){const id=importCtx.sourceAssetIds.find(id=>app.assets[id]?.mime==='application/pdf');if(id){const data=assetUrl(id),binary=atob(data.split(',')[1]),bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)),file=new File([bytes],importCtx.fileName,{type:'application/pdf'});closeSheet();return im6ChooseFile(file).then(()=>{beginAIImport();return true})}return true;}
 if(cmd==='task'){if(['both','answers','missing','fillanswer'].includes(value)){const st=ai6Audit;st.mode=value;st.items=[];st.error='';st.warning='';if(value==='fillanswer'){const bank=ai6AuditBank();if(bank){const need=bank.questions.filter(ai6NeedsAnswer).map((q)=>q.id);if(need.length&&!(st.ids||[]).some((id)=>need.includes(id)))st.ids=need}}renderApp()}return true;}
 if(cmd==='range'){ai6AuditRange();return true;}
 if(cmd==='toggle'){const i=ai6Audit.ids.indexOf(value);if(i>=0)ai6Audit.ids.splice(i,1);else ai6Audit.ids.push(value);ai6AuditRange();return true;}
 if(cmd==='rangeDone'){closeSheet();renderApp();return true;}
 if(cmd==='auditConfirm'){ai6ConfirmAudit();return true;}
 if(cmd==='auditRun')return ai6AuditRun().then(()=>true);
 if(cmd==='auditDemo'){ai6AuditDemo();return true;}
 if(cmd==='auditReset'){ai6Audit.items=[];renderApp();return true;}
 if(cmd==='adopt'){if(ai6Adopt(+value))showToast('已采纳这题');renderApp();return true;}
 if(cmd==='adoptAll'){const count=ai6Audit.items.reduce((sum,_,i)=>sum+(ai6Adopt(i)?1:0),0);renderApp();showToast('已采纳 '+count+' 条有效建议');return true;}
 return true;
}
