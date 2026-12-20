/* I09 import workflow and local document extraction. */
const IM6_TYPE_NAMES={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题',essay:'综合大题'};
const im6DocLimit=10*1024*1024;
function im6XmlDocument(text){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('文档结构无法读取，请重新导出文件');return doc}
function im6ZipFiles(bytes){let total=0;return fflate.unzipSync(bytes,{filter:file=>{total+=file.originalSize||0;if(total>30*1024*1024||file.originalSize>12*1024*1024)throw Error('解压内容过大，请拆分资料');return /(?:\.xml|\.rels|\.(?:png|jpg|jpeg|webp))$/i.test(file.name)}})}
const im6DecodeXml=bytes=>new TextDecoder().decode(bytes);
function im6BytesUrl(bytes,type){let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return 'data:'+type+';base64,'+btoa(binary)}
function im6OfficeImages(files){return Object.entries(files).filter(([name])=>/\/media\/.*\.(png|jpe?g|webp)$/i.test(name)).map(([name,bytes],i)=>({id:'img'+(i+1),name,url:im6BytesUrl(bytes,/\.png$/i.test(name)?'image/png':/\.webp$/i.test(name)?'image/webp':'image/jpeg')}))}
async function im6ExtractDocx(bytes){
 const files=im6ZipFiles(bytes);if(!files['word/document.xml'])throw Error('不是有效的 Word .docx 文件');const doc=im6XmlDocument(im6DecodeXml(files['word/document.xml']));
 const raw=[...doc.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(n=>n.textContent).join('')).filter(Boolean).join('\n');
 return {raw,images:im6OfficeImages(files),pages:0,kind:'word'};
}
function im6ColIndex(ref){let n=0;for(const ch of ref.replace(/\d+/g,''))n=n*26+ch.charCodeAt(0)-64;return n-1}
async function im6ExtractXlsx(bytes){
 const files=im6ZipFiles(bytes),shared=files['xl/sharedStrings.xml']?im6XmlDocument(im6DecodeXml(files['xl/sharedStrings.xml'])):null;
 const strings=shared?[...shared.getElementsByTagNameNS('*','si')].map(n=>n.textContent):[];let rows=[];
 for(const name of Object.keys(files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()){
 const doc=im6XmlDocument(im6DecodeXml(files[name]));for(const row of doc.getElementsByTagNameNS('*','row')){const cells=[];for(const cell of row.getElementsByTagNameNS('*','c')){const type=cell.getAttribute('t'),v=cell.getElementsByTagNameNS('*','v')[0]?.textContent||'';cells[im6ColIndex(cell.getAttribute('r')||'A1')]=type==='s'?strings[+v]||'':type==='inlineStr'?cell.textContent:v}rows.push(cells)}
 }
 if(!rows.length)throw Error('工作簿中没有可读文字');const headers=rows[0];let raw;
 if(headers.includes('题干')&&headers.includes('题型')){
 raw=rows.slice(1).filter(row=>row[headers.indexOf('题干')]).map((row,i)=>{const get=name=>row[headers.indexOf(name)]||'';const stem=get('题干');const optionLines='ABCDEFGH'.split('').map(ch=>get(ch)?ch+'. '+get(ch):'').filter(Boolean);const rawType=String(get('题型')||'').trim();const typeName=rawType||IM6_TYPE_NAMES[im6InferType(optionLines,get('答案'),stem)];return `${i+1}. [${typeName}] ${stem}\n`+(optionLines.length?optionLines.join('\n')+'\n':'')+`答案：${get('答案')}\n解析：${get('解析')}\n章节：${get('章节')}`}).join('\n\n');
 }else raw=rows.map(row=>row.join(' | ')).join('\n');return {raw,images:im6OfficeImages(files),pages:0,kind:'excel'};
}
async function im6ExtractPdf(bytes){
 const lib=await window.pdfReady;const loading=lib.getDocument({data:bytes,useSystemFonts:true,isEvalSupported:false,disableFontFace:true,stopAtErrors:false});const doc=await loading.promise;
 if(doc.numPages>80){await loading.destroy();throw Error('本轮原型单次读取最多 80 页，请先拆分 PDF')}
 const text=[],previews=[],pageImages=[];let emptyPages=0;
 try{for(let n=1;n<=doc.numPages;n++){
 const page=await doc.getPage(n),data=await page.getTextContent();let raw='',lastY=null;
 for(const item of data.items){if(!('str'in item))continue;const y=Math.round(item.transform?.[5]||0);if(lastY!==null&&Math.abs(lastY-y)>3)raw+='\n';raw+=item.str+(item.hasEOL?'\n':' ');lastY=y}raw=raw.trim();if(raw.length<10)emptyPages++;text.push({page:n,text:raw});
 if(n<=12){const viewport=page.getViewport({scale:1}),scale=Math.min(1.5,1100/viewport.width),view=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height;await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;const url=canvas.toDataURL('image/jpeg',.83);pageImages.push({page:n,url});if(n<=3)previews.push(url)}
 page.cleanup();
 }}finally{await loading.destroy()}
 return {raw:text.map(p=>p.text).join('\n\n'),pageTexts:text,previews,pageImages,pages:text.length,scanned:emptyPages>0,scanPages:emptyPages,images:[],kind:'pdf'};
}
async function im6ReadRealFile(file){
 if(!file.size)throw Error('文件为空');if(file.size>im6DocLimit)throw Error('本轮单次文件最多 10 MB，请拆分后再导入');const ext=file.name.split('.').pop().toLowerCase(),bytes=new Uint8Array(await file.arrayBuffer());
 if(ext==='pdf'){const sourceDocument=im6BytesUrl(bytes,'application/pdf');return {...await im6ExtractPdf(bytes),sourceDocument};}
 if(ext==='docx')return im6ExtractDocx(bytes);
 if(ext==='xlsx')return im6ExtractXlsx(bytes);
 if(['png','jpg','jpeg','webp'].includes(ext))return {raw:'',images:[{id:'img1',name:file.name,url:im6BytesUrl(bytes,file.type||'image/png')}],previews:[im6BytesUrl(bytes,file.type||'image/png')],pageImages:[{page:1,url:im6BytesUrl(bytes,file.type||'image/png')}],pages:1,scanned:true,kind:'image'};
 if(['md','txt','json'].includes(ext)){const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);return {raw,images:[],pages:0,kind:ext}}
 throw Error('支持 PDF、Word、Excel、Markdown、TXT、JSON 和常见图片文件');
}
function im6InferType(options,answer,stem=''){
 const list=(options||[]).map(x=>String(x??'')).filter(x=>x.trim());
 if(list.length>=2){const letters=String(answer??'').toUpperCase().replace(/[^A-H]/g,'');return letters.length>=2?'multiple':'single';}
 const ans=String(answer??'').trim();
 if(/^(正确|错误|对|错|是|否|true|false|t|f|√|×)$/i.test(ans))return 'judge';
 if(/[;；|]/.test(ans))return 'fill';
 if(/_{2,}|＿{2,}|（\s*）|\(\s*\)/.test(String(stem||'')))return 'fill';
 return 'short';
}
function im6NormalizeQ(source,i,images=[]){
 const aliases={'单选':'single','单选题':'single','多选':'multiple','多选题':'multiple','判断':'judge','判断题':'judge','填空':'fill','填空题':'fill','简答':'short','简答题':'short','大题':'essay','综合题':'essay','综合大题':'essay'};let type=aliases[source.type]||source.type;
 const stem=String(source.stem??source.text??'').trim();
 if(!IM6_TYPE_NAMES[type])type=im6InferType(Array.isArray(source.options||source.answers)?(source.options||source.answers):[],source.answer??source.ok??null,stem);
 if(!IM6_TYPE_NAMES[type])throw Error('第 '+(i+1)+' 题题型无法识别');if(stem.length>20000)throw Error('第 '+(i+1)+' 题题干过长');if(!stem)throw Error('第 '+(i+1)+' 题缺少题干');const options=Array.isArray(source.options||source.answers)?(source.options||source.answers).map(String):[];let answer=source.answer??source.ok??null;
 if(type==='single'){if(typeof answer==='string'&&/^[A-H]$/i.test(answer.trim()))answer=answer.trim().toUpperCase().charCodeAt(0)-65}
 if(type==='multiple'){if(typeof answer==='string')answer=answer.toUpperCase().replace(/[^A-H]/g,'').split('').map(x=>x.charCodeAt(0)-65);if(Array.isArray(answer))answer=answer.map(x=>typeof x==='string'&&/^[A-H]$/i.test(x)?x.toUpperCase().charCodeAt(0)-65:x)}
 if(type==='judge'&&typeof answer==='string')answer=/^(正确|对|是|true|T|√)$/i.test(answer)?true:/^(错误|错|否|false|F|×)$/i.test(answer)?false:null;
 if(type==='fill'&&typeof answer==='string'&&answer.trim())answer=answer.split(/[;；|]/).map(x=>x.trim());
 const validChoice=options.length>=2&&options.length<=8&&Array.from({length:options.length},(_,n)=>options[n]).every(x=>typeof x==='string'&&x.trim());
 const ready=type==='single'?validChoice&&Number.isInteger(answer)&&answer>=0&&answer<options.length:type==='multiple'?validChoice&&Array.isArray(answer)&&answer.length>0&&new Set(answer).size===answer.length&&answer.every(x=>Number.isInteger(x)&&x>=0&&x<options.length):type==='judge'?typeof answer==='boolean':type==='fill'?Array.isArray(answer)&&answer.length>0&&answer.every(x=>String(x).trim()):typeof answer==='string'&&!!answer.trim();
 const imageIds=Array.isArray(source.imageIds)?source.imageIds:source.imageId?[source.imageId]:[];const mappedImageIds=imageIds.map(id=>images.find(x=>x.id===id)?.assetId||id);const image=typeof source.image==='string'&&/^data:image\//.test(source.image)?source.image:images.find(x=>imageIds.includes(x.id))?.url||'';
 return {id:source.id||uid('q'),type,typeName:IM6_TYPE_NAMES[type],stem,options,answer,analysis:String(source.analysis??source.why??''),chapter:String(source.chapter||'全部章节'),bank:String(source.bank||'导入题库'),tags:Array.isArray(source.tags)?[...new Set(source.tags.map(String).map(x=>x.trim()).filter(Boolean))].slice(0,40):[],image,mappedImageIds,imageIds:mappedImageIds,ready,pendingReason:ready?'':'参考答案缺失或选项与答案不匹配',favorite:false,mistakes:0,mastery:'待复习'};
}
function im6ParseStandard(raw,images=[]){
 const input=raw.trim();if(input.startsWith('{')||input.startsWith('[')){const parsed=JSON.parse(input),qs=Array.isArray(parsed)?parsed:parsed.questions;if(!Array.isArray(qs))throw Error('JSON 需包含 questions 数组');return qs.map((q,i)=>im6NormalizeQ(q,i,images))}
 const records=[];let q=null;
 for(const [i,lineRaw] of raw.split(/\r?\n/).entries()){
 const line=lineRaw.trim();if(!line)continue;let m;
 if((m=line.match(/^(?:#{1,4}\s*)?\d+[.、．)]\s*[\[【]([^\]】]*)[\]】]\s*(.+)$/))){if(q)records.push(q);q={type:m[1],stem:m[2],options:[],answer:null};continue}
 if(!q){if(/^(?:#|题库|课程|说明)/.test(line)||/^.*(?:复习资料|题库|试卷|试题|练习题)\s*$/.test(line))continue;throw Error('第 '+(i+1)+' 行无法识别。可转 AI 整理，无需重新选文件')}
 if((m=line.match(/^([A-H])[.、．)]\s*(.+)$/i))){q.options[m[1].toUpperCase().charCodeAt(0)-65]=m[2];continue}
 if((m=line.match(/^答案[:：]\s*(.*)$/))){q.answer=m[1];continue}
 if((m=line.match(/^解析[:：]\s*(.*)$/))){q.analysis=m[1];continue}
 if((m=line.match(/^章节[:：]\s*(.*)$/))){q.chapter=m[1];continue}
 if((m=line.match(/^图片[:：]\s*(.*)$/))){q.imageIds=m[1].split(/[,，\s]+/);continue}
 if((m=line.match(/^!\[.*?\]\((data:image\/[^)]+)\)$/))){q.image=m[1];continue}
 q.stem+='\n'+line;
 }
 if(q)records.push(q);if(!records.length)throw Error('没有按模板识别到题目，可沿用本文件转到 AI 整理');if(records.length>500)throw Error('本轮一次最多解析 500 题，请拆分资料');return records.map((q,i)=>im6NormalizeQ(q,i,images));
}
let importCtx={step:'source',fileName:'',method:'local',raw:'',kind:'',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,simulation:false,lastBankId:'',lastImported:0,error:''};
let im6Generation=0,im6Reading=false;
function cancelImportWork(){im6Generation++;im6Reading=false;if(typeof cancelAIWork==='function')cancelAIWork();}
function im6Navigate(){navigate('import',{}, {importPrepared:true});}
function startImport(source='local'){cancelImportWork();importCtx={step:'source',source,fileName:'',method:'local',raw:'',kind:'',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,simulation:false,lastBankId:'',lastImported:0,error:''};im6Navigate();}
function im6Draft(){return app.drafts.find(d=>d.id===importCtx.draftId)||null;}
function openImportDraft(id){const d=app.drafts.find(d=>d.id===id);if(!d)return showToast('这份草稿已不存在');cancelImportWork();importCtx={step:'summary',source:'draft',fileName:d.fileName,method:'local',raw:'',kind:'draft',draftId:d.id,sourceAssetIds:[...d.sourceAssetIds],imageAliases:{},pageAssets:[],pages:0,scanned:false,simulation:false,lastBankId:'',lastImported:0,error:''};im6Navigate();}
function updateImportSummary(){const d=im6Draft();if(d)for(const q of d.questions)q.ready=im6QuestionReady(q);if(typeof renderApp==='function')renderApp();}
function im6QuestionReady(q){
 const options=q.options||[],valid=options.length>=2&&options.length<=8&&Array.from({length:options.length},(_,i)=>options[i]).every(o=>typeof o==='string'&&o.trim());
 if(!q.stem?.trim()||!IM6_TYPE_NAMES[q.type])return false;
 if(q.type==='single')return valid&&Number.isInteger(q.answer)&&q.answer>=0&&q.answer<options.length;
 if(q.type==='multiple')return valid&&Array.isArray(q.answer)&&q.answer.length>0&&new Set(q.answer).size===q.answer.length&&q.answer.every(x=>Number.isInteger(x)&&x>=0&&x<options.length);
 if(q.type==='judge')return typeof q.answer==='boolean';
 if(q.type==='fill')return Array.isArray(q.answer)&&q.answer.length>0&&q.answer.every(v=>typeof v==='string'&&v.trim()||Array.isArray(v)&&v.length>0&&v.every(a=>typeof a==='string'&&a.trim()));
 if(q.emptyAccepted===true)return typeof q.answer!=='object'||q.answer===null;
 return typeof q.answer==='string'&&!!q.answer.trim();
}
function im6Questions(){return im6Draft()?.questions||[];}
function im6Summary(){const qs=im6Questions(),counts={single:0,multiple:0,judge:0,fill:0,short:0,essay:0};for(const q of qs)counts[q.type]++;return {qs,counts,total:qs.length,ready:qs.filter(q=>im6QuestionReady(q)).length,pending:qs.filter(q=>!im6QuestionReady(q)).length,images:new Set(qs.flatMap(q=>q.imageIds||[])).size};}
function im6Button(action,text,cls='secondary'){return hButton('im:'+action,text,cls);}
function renderImport(){
 const s=importCtx,summary=im6Summary(),step=s.step;
 const labels={source:'选择资料',reading:'本机读取',selected:'资料已选',working:'正在整理',summary:'等待确认',failed:'需要调整',complete:'导入完成'};
 const head=`<div class="im6-head"><div class="row between"><h1>导入题库</h1><span class="pill active">${labels[step]||'选择资料'}</span></div><div class="im6-head-gap"></div></div>`;
 const file=s.fileName?`<div class="im6-file">${hIcon('file',24)}<div><b>${hEsc(s.fileName)}</b><small>${s.simulation?'本机示例资料，无模型调用':s.source==='draft'?'已保存的待处理草稿':'本机文件'}${s.pages?' · '+s.pages+' 页':''}</small></div></div>`:'';
 let body='';
 if(step==='source')body=`<div class="im6-sourcehero">${hIcon('upload',36)}<h2>把复习资料变成题库</h2><p>PDF、Word、Excel、Markdown 或图片<br>允许六种题型混合，图片随题保留。</p></div><div class="stack">${im6Button('pick','选择本地资料','primary')}${im6Button('wechat',hIcon('chat',18)+' 从微信聊天选择')}${im6Button('example','用混合题型示例体验','outline')}${im6Button('templates','查看标准模板','quiet')}</div><div class="demo-note">这是浏览器原型，微信聊天入口仅展示操作步骤。文件读取在本机完成，选择文件不会触发 AI。</div>`;
 else if(step==='reading'||step==='working')body=file+`<div class="im6-busy"><i></i><h2>${step==='reading'?'正在读取文件':'正在整理题目'}</h2><p>${step==='reading'?'读取文字、页面和附件，不上传文件。':s.method==='ai'?'已按你确认的范围发送到个人 AI 服务，结果仍需确认。':'检查题型、答案和图片引用。'}</p>${im6Button('cancel','取消本次操作','outline')}</div>`;
 else if(step==='selected')body=file+`<div class="im6-readfacts"><b>${s.scanned?'包含扫描页或图片':'资料读取完成'}</b><p>${s.raw?.length||0} 个可提取字符 · ${s.sourceAssetIds.filter(id=>app.assets[id]?.role==='image').length} 张图片或原页已保留</p></div><div class="stack">${im6Button('parseLocal','按标准模板在本机解析','primary')}${im6Button('parseAI','用 AI 解析或重构')}${im6Button('source','查看原文和附件','outline')}${im6Button('pick','重新选择资料','quiet')}</div><p class="muted im6-caption">非标准排版、扫描页或图文题可使用 AI。发送前会检查配置并让你确认资料范围。</p>`;
 else if(step==='failed')body=file+`<div class="state-error"><b>${s.method==='ai'?'AI 整理未完成':'本地解析未完成'}</b><p>${hEsc(s.error||'请检查文件格式或重新整理。')}</p></div><p class="muted im6-caption">原文件和已有题库保持不变，无需重新选一次资料。</p><div class="stack">${im6Button('parseAI','沿用本文件，让 AI 重构','primary')}${im6Button('source','对照资料原文')}${im6Button('pick','选择其他资料','quiet')}</div>`;
 else if(step==='summary'){
  const ratio=summary.total?Math.round(summary.ready/summary.total*100):0,max=Math.max(1,...Object.values(summary.counts));
  body=file+`<div class="im6-dashboardhero"><div><small>本次整理</small><strong>${summary.total}<em>道题</em></strong><p>${summary.ready} 道结构与参考答案完整</p></div><div class="im6-donut" style="--ratio:${ratio*3.6}deg"><b>${ratio}<small>%</small></b><span>准备就绪</span></div></div><div class="im6-report"><div class="row between"><b>题型分布</b>${im6Button('audit:0','按需抽查','quiet')}</div>${Object.entries(IM6_TYPE_NAMES).map(([k,name])=>`<div class="im6-barrow"><span>${name}</span><div><i style="width:${summary.counts[k]*100/max}%"></i></div><b>${summary.counts[k]}</b></div>`).join('')}</div><div class="im6-facts"><div><b>${summary.images}</b><span>张图片已关联</span></div><div><b>${Object.values(summary.counts).filter(Boolean).length}</b><span>种题型</span></div><div><b>${summary.pending}</b><span>项待处理</span></div></div>${summary.pending?`<div class="demo-note">缺答案或格式不完整的内容保留在草稿，正常题可先整批导入。主观题使用参考答案自评。</div>`:''}<div class="flow-actions">${im6Button('approve',`一键批准 ${summary.ready} 题并导入`,'primary')}${summary.pending?im6Button('issues:0',`只处理 ${summary.pending} 项例外`,'quiet'):''}${im6Button('source','查看来源资料','quiet')}</div>`;
 }else if(step==='complete')body=`<div class="im6-complete"><span>✓</span><h2>${s.lastImported} 道题已入库</h2><p>现在可以开始练习，或继续整理剩余内容。</p></div>${file}<div class="card"><p>待处理草稿 ${summary.pending} 题，已在本机保存。</p></div><div class="stack im6-caption">${im6Button('practice','开始练习','primary')}${summary.total?im6Button('resumeDraft','继续处理草稿'):''}${im6Button('backup','保存完整数据包')}${im6Button('new','再导入一份资料','quiet')}</div>`;
 return `<div class="v5-page im6-page">${head}${body}</div>`;
}
function im6ShowSource(){
 const s=importCtx,images=s.sourceAssetIds.filter(id=>app.assets[id]?.role==='image');
 openSheet('原文与保留附件',`${s.sourceAssetIds.some(id=>app.assets[id]?.mime==='application/pdf')?im6Button('downloadSource','保存原始 PDF','secondary'):''}${images.slice(0,3).map(id=>`<img class="question-image" alt="${hEsc(app.assets[id].name)}" src="${assetUrl(id)}"><p class="muted">${hEsc(app.assets[id].name)}</p>`).join('')}${images.length>3?'<p class="muted">仅预览前 3 张，全部原页会保留在题库附件和完整数据包中。</p>':''}<pre class="im6-source">${hEsc(s.raw||'已保存草稿可在题目详情查看内容和配图，原文件的文字不再保留在页面内存。')}</pre>`);
}
function im6Audit(page=0,issues=false){
 const qs=im6Questions().filter(q=>!issues||!im6QuestionReady(q)),start=Math.max(0,page)*5,subset=qs.slice(start,start+5);const title=issues?'待处理内容':'抽查题目';
 openSheet(title,`<p class="muted">每次显示 5 题。全部批准是可选的批量操作，不要求逐题勾选。</p><div class="stack im6-caption">${subset.map(q=>`<div class="card"><div class="row between">${hTag(IM6_TYPE_NAMES[q.type])}<small>${im6QuestionReady(q)?'可入库':'待补答案或修正'}</small></div><p>${hEsc(q.stem).slice(0,180)}</p>${im6Button('detail:'+q.id,'查看答案与图片','quiet')}${im6Button('edit:'+q.id,'编辑题目','outline')}</div>`).join('')||hEmpty('没有待处理内容','所有候选都已准备好，可以返回批量批准。')}</div><div class="row between im6-caption">${page?im6Button((issues?'issues:':'audit:')+(page-1),'上一组','outline'):'<span></span>'}${start+5<qs.length?im6Button((issues?'issues:':'audit:')+(page+1),'下一组','outline'):''}</div>`);
}
function im6MapQuestions(records){
 const s=importCtx;return records.map((r,i)=>{
 let imageIds=(r.imageIds||[]).map(id=>app.assets[id]?id:s.imageAliases[id]).filter(Boolean);
 if(r.image&&/^data:image\//.test(r.image))imageIds.push(...registerAssets([{name:'题目附图',dataUrl:r.image,role:'image'}]));
 if(s.kind==='pdf'&&!imageIds.length){const text=r.stem.replace(/\s+/g,'').slice(0,24),page=s.pageTexts?.find(p=>text&&p.text.replace(/\s+/g,'').includes(text)),asset=s.pageAssets.find(p=>p.page===page?.page);if(asset)imageIds.push(asset.id)}
 const q={id:uid('q'),bankId:'',type:r.type,stem:r.stem,options:[...(r.options||[])],answer:r.answer??null,analysis:r.analysis||'',chapter:r.chapter||'全部章节',tags:[...(r.tags||[])],imageIds:[...new Set(imageIds)],ready:false,revision:1};if(r.emptyAccepted===true&&(q.type==='short'||q.type==='essay'))q.emptyAccepted=true;q.ready=im6QuestionReady(q);if(!q.ready&&['single','multiple','judge','fill'].includes(q.type)){if(q.type==='single'&&(!Number.isInteger(q.answer)||q.answer<0||q.answer>=q.options.length))q.answer=null;if(q.type==='multiple'&&(!Array.isArray(q.answer)||q.answer.some(x=>!Number.isInteger(x)||x<0||x>=q.options.length)))q.answer=null;}return v6Question(q,new Set(Object.keys(app.assets)),{draft:true});
 });
}
function im6SetResults(records){
 if(!Array.isArray(records)||!records.length||records.length>500)throw Error('一次需要 1 至 500 道候选题');
 const s=importCtx,seen={},qs=[];let duplicateCount=0;
 for(const r of records){const q=im6MapQuestions([r])[0],fp=im6Fingerprint(q);if(fp&&seen[fp]){duplicateCount++;continue}if(fp)seen[fp]=true;qs.push(q);}
 if(!qs.length)throw Error('没有可用的候选题');
 const d={id:s.draftId||uid('draft'),fileName:s.fileName,sourceAssetIds:[...s.sourceAssetIds],questions:qs,duplicateCount,createdAt:Date.now()};const i=app.drafts.findIndex(x=>x.id===d.id);if(i<0)app.drafts.push(d);else app.drafts[i]=d;s.draftId=d.id;s.step='summary';s.error='';s.duplicateCount=duplicateCount;markChanged();renderApp();
 const noAns=qs.filter(q=>(q.type==='short'||q.type==='essay')&&!im6QuestionReady(q)&&!String(q.answer??'').trim());
 if(noAns.length){
  openSheet('有 '+noAns.length+' 道简答或大题没有答案',`<div class="card soft"><b>怎么处理这些题？</b><p>参考答案空着会被当成待处理留在草稿。可以进入题目目录逐题手动编辑，或一键把它们的答案设为空，直接通过并参与入库。</p></div>${duplicateCount?`<p class="muted body-note">另外已自动去除 ${duplicateCount} 道重复题。</p>`:''}<div class="sheet-btn-row">${im6Button('fixNoAnswer','手动编辑','secondary')}${im6Button('passNoAnswer','一键通过','primary')}</div>`);
 }
 if(duplicateCount&&!noAns.length)showToast('已自动去除 '+duplicateCount+' 道重复题');
}
function im6FixNoAnswer(){const s=importCtx;if(!s.draftId){closeSheet();renderApp();return}closeSheet();questionListState={bankId:null,draftId:s.draftId,type:'all',issue:'pending',search:'',page:0};navigate('questions',{draftId:s.draftId},{force:true});}
function im6PassEmptyAnswers(){closeSheet();const d=im6Draft();if(!d){renderApp();return}let count=0;for(const q of d.questions){if((q.type==='short'||q.type==='essay')&&!im6QuestionReady(q)&&!String(q.answer??'').trim()){q.answer='';q.emptyAccepted=true;q.ready=im6QuestionReady(q);q.pendingReason='';count++}}importCtx.step='summary';importCtx.error='';markChanged();renderApp();showToast(count?'已把 '+count+' 道题按空答案通过':'没有需要通过的题');}
function im6Fingerprint(q){const stem=String(q.stem??'').trim().replace(/\s+/g,' ').toLowerCase();return stem?((q.type||'')+'::'+stem):'';}
function im6Approve(){
 const sum=im6Summary();if(!sum.ready)return showToast('暂无完整题目，请先补充参考答案或修正选项');
 openSheet('确认这批题目的去向',`<p class="muted">整批批准 ${sum.ready} 题。${sum.pending} 道待处理内容继续保留草稿。AI 可能误判，你可返回抽查。</p>${im6Button('newbank','导入为新题库','primary')}${app.banks.length?`<label class="label">追加到已有题库</label><select class="field" id="im6-appendBank">${app.banks.map(b=>`<option value="${b.id}">${hEsc(b.name)}</option>`).join('')}</select>${im6Button('appendPreview','查看追加差异','secondary')}`:''}`);
}
function im6AppendPreview(){const bank=bankById(document.getElementById('im6-appendBank')?.value);if(!bank)return;const seen=new Set(bank.questions.map(im6Fingerprint).filter(Boolean)),ready=im6Questions().filter(im6QuestionReady),fresh=ready.filter(q=>{const fp=im6Fingerprint(q);return !fp||!seen.has(fp)});openSheet('追加前确认',`<div class="card"><b>${hEsc(bank.name)}</b><p>${fresh.length} 道新增，${ready.length-fresh.length} 道重复将跳过。已有题目和学习记录保持不变。</p></div>${im6Button('append:'+bank.id,`确认追加 ${fresh.length} 题`,'primary')}${im6Button('approve','返回选择','secondary')}`);}
function im6Commit(bankId=''){
 const s=importCtx,d=im6Draft();if(!d)return showToast('未找到本次草稿');const ready=d.questions.filter(im6QuestionReady);if(!ready.length)return showToast('请先完善题目');let bank=bankById(bankId),added=0,skipped=0;
 if(!bank){let name=s.fileName.replace(/\.[^.]+$/,'')||'我的题库',base=name,i=2;while(app.banks.some(b=>b.name===name))name=base+' ('+i+++')';bank={id:uid('bank'),name,fileName:s.fileName,sourceAssetIds:[],createdAt:Date.now(),updatedAt:Date.now(),questions:[]};app.banks.push(bank);app.sessions[bank.id]={practice:null,exam:null};}
 const seen=new Set(bank.questions.map(im6Fingerprint).filter(Boolean));for(const q of ready){const fp=im6Fingerprint(q);if(fp&&seen.has(fp)){skipped++;continue}if(fp)seen.add(fp);q.bankId=bank.id;bank.questions.push(q);added++;}
 bank.sourceAssetIds=[...new Set([...bank.sourceAssetIds,...d.sourceAssetIds])];bank.updatedAt=Date.now();app.currentBankId=bank.id;d.questions=d.questions.filter(q=>!im6QuestionReady(q));if(!d.questions.length)app.drafts=app.drafts.filter(x=>x!==d);
 s.lastBankId=bank.id;s.lastImported=added;s.step='complete';markChanged();closeSheet();renderApp();if(skipped)showToast('已跳过 '+skipped+' 道重复题，原有记录未改变');
}
async function im6ChooseFile(file){
 cancelImportWork();const token=im6Generation,s={step:'reading',fileName:file.name,method:'local',raw:'',kind:'',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,simulation:false,lastBankId:'',lastImported:0,error:''};importCtx=s;renderApp();
 try{const result=await im6ReadRealFile(file);if(token!==im6Generation||importCtx!==s)return;const images=result.kind==='pdf'?(result.pageImages||[]).map(p=>({id:'img'+p.page,name:'PDF 第 '+p.page+' 页原图',url:p.url,page:p.page})):result.images||[];
  const ids=registerAssets(images.map(x=>({name:x.name||'文档图片',dataUrl:x.url,role:'image',page:x.page})));images.forEach((x,i)=>{x.assetId=ids[i];s.imageAliases[x.id]=ids[i]});s.sourceAssetIds.push(...ids);s.pageAssets=images.map((x,i)=>({id:ids[i],page:x.page}));
  if(result.sourceDocument)s.sourceAssetIds.push(...registerAssets([{name:file.name,mime:'application/pdf',dataUrl:result.sourceDocument,role:'source'}]));
  Object.assign(s,{raw:result.raw||'',kind:result.kind,pages:result.pages||0,scanned:!!result.scanned,pageTexts:result.pageTexts||[],step:'selected'});markChanged();renderApp();
 }catch(e){if(token!==im6Generation||importCtx!==s)return;s.step='failed';s.error=e.message||'文件无法读取';renderApp();}
}
function initImportInput(){const input=document.getElementById('importInput');if(!input||input.dataset.bound)return;input.dataset.bound='1';input.onchange=e=>{const f=e.target.files?.[0];if(f)im6ChooseFile(f)};}
function im6Example(){cancelImportWork();importCtx={step:'selected',source:'example',fileName:'六种题型与配图 · 示例.json',method:'local',raw:JSON.stringify({questions:questionSamples.slice(0,6)},null,2),kind:'json',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,simulation:true,lastBankId:'',lastImported:0,error:''};renderApp();}
function im6Template(){const text='1. [单选题] 2 + 2 等于多少？\nA. 3\nB. 4\n答案：B\n解析：按照加法计算。\n章节：第一章\n\n2. [多选题] 下列哪些是偶数？\nA. 2\nB. 3\nC. 4\n答案：AC\n\n3. [判断题] 普通队列先进先出。\n答案：正确\n\n4. [填空题] IPv4 长 ____ 位。\n答案：32\n\n5. [简答题] 简述进程与线程的区别。\n答案：进程分配资源，线程负责执行与调度。\n\n6. [综合大题] （1）说明速度变化。（2）说明位移估算方法。\n答案：（1）速度增加。（2）计算图像与时间轴围成的面积。';openSheet('标准模板与格式',`<p class="muted">六种题型可以混合。按「题号. [题型] 题干」、选项、答案、解析、章节填写。Word 普通段落也可沿用，Excel 使用题型、题干、A–H、答案、解析、章节列。图片可通过「图片：img1」引用文档内附件。</p><pre class="im6-source">${hEsc(text)}</pre>${im6Button('downloadTemplate','下载 Markdown 模板','primary')}`);return text;}
function im6Download(name,data,type='application/json'){const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([data],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}
function importAction(action){
 if(!action.startsWith('im:'))return false;const [,cmd,value]=action.split(':');
 if(cmd==='pick'){const input=document.getElementById('importInput');input.value='';input.click();return true;}
 if(cmd==='wechat'){openSheet('从微信聊天选择文件',`<div class="demo-note">浏览器原型不能读取微信聊天。正式小程序会调用系统文件选择器。</div>${im6Button('example','选择示例资料继续','primary')}${im6Button('pick','改从本地选择真实文件','secondary')}`);return true;}
 if(cmd==='example'){closeSheet();im6Example();return true;}
 if(cmd==='new'){startImport();return true;}
 if(cmd==='parseLocal'){const s=importCtx;s.method='local';try{if(s.scanned)throw Error('这份资料包含扫描图片，请转 AI 图像整理，或使用标准文字模板');s.step='working';renderApp();im6SetResults(im6ParseStandard(s.raw));}catch(e){s.step='failed';s.error=e.message;renderApp()}return true;}
 if(cmd==='parseAI'){if(typeof beginAIImport==='function')beginAIImport();return true;}
 if(cmd==='fixNoAnswer'){im6FixNoAnswer();return true;}
 if(cmd==='passNoAnswer'){im6PassEmptyAnswers();return true;}
 if(cmd==='cancel'){cancelImportWork();importCtx.step='selected';renderApp();return true;}
 if(cmd==='source'){im6ShowSource();return true;}
 if(cmd==='downloadSource'){const id=importCtx.sourceAssetIds.find(id=>app.assets[id]?.mime==='application/pdf');if(id){const a=document.createElement('a');a.download=importCtx.fileName;a.href=assetUrl(id);a.click()}return true;}
 if(cmd==='audit'||cmd==='issues'){im6Audit(Number(value)||0,cmd==='issues');return true;}
 if(cmd==='detail'){const q=im6Questions().find(q=>q.id===value);if(q)openSheet('候选题详情',renderQuestionDetail(questionView(q)));return true;}
 if(cmd==='edit'){if(typeof openEditor==='function'){closeSheet();openEditor(value,{draftId:importCtx.draftId});}return true;}
 if(cmd==='approve'){im6Approve();return true;}
 if(cmd==='newbank'){im6Commit();return true;}
 if(cmd==='appendPreview'){im6AppendPreview();return true;}
 if(cmd==='append'){im6Commit(value);return true;}
 if(cmd==='practice'){if(typeof startStudy==='function')startStudy(importCtx.lastBankId,'daily');return true;}
 if(cmd==='backup'){navigate('backup');return true;}
 if(cmd==='resumeDraft'){importCtx.step='summary';renderApp();return true;}
 if(cmd==='templates'){templateAction('guide');return true;}
 if(cmd==='downloadTemplate'){const text=im6Template();im6Download('不挂刷题-混合题型模板.md',text,'text/markdown;charset=utf-8');return true;}
 return true;
}
