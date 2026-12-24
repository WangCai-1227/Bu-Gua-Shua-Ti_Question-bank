const hEsc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const hPaths={back:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'m6 6 12 12M6 18 18 6',check:'m5 12 4 4L19 6',upload:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',file:'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h5',folder:'M3 5h6l3 3h9v12H3z',star:'m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',search:'M21 21l-5-5m2-6a7 7 0 1 1-14 0 7 7 0 0 1 14 0',edit:'m4 15 12-12 5 5-12 12-6 1zm10-10 5 5',error:'M5 3h14v18H5zM9 8l6 6m0-6-6 6',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',spark:'M10 3q0 8 8 9-8 0-8 9-1-9-9-9 8-1 9-9m10-4v8m-4-4h8',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',filter:'M3 4h18l-7 9v6l-4 2v-8z',image:'M3 3h18v18H3zm0 13 5-5 5 5 3-3 5 5M16 7h.1',chat:'M3 4h18v13H9l-6 4zM7 9h10m-10 4h6',book:'M3 5q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 6v15',list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',settings:'M4 7h16M4 17h16M9 4v6m6 4v6',more:'M4 12h.1M12 12h.1M20 12h.1',play:'m7 4 13 8-13 8z',layers:'m2 7 10-4 10 4-10 4zm0 5 10 4 10-4M2 17l10 4 10-4',calendar:'M4 5h16v16H4zM8 2v6m8-6v6M4 10h16',trash:'M3 6h18M8 3h8M6 6l1 15h10l1-15',zoom:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',heart:'M12 21 3 12C-2 4 7 0 12 6c5-6 14-2 9 6z',restore:'M4 10a8 8 0 1 1 1 8M4 3v7h7',help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',arrow:'M4 12h16m-6-6 6 6-6 6'};
hPaths.home='M3 10 12 3l9 7v11h-6v-8H9v8H3z';hPaths.type='M3 6V3h18v3M12 3v18m-4 0h8';hPaths.qr='M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z';hPaths.link='M10 14a4 4 0 0 0 5.66 0l2.83-2.83a4 4 0 0 0-5.66-5.66l-1.41 1.41M14 10a4 4 0 0 0-5.66 0l-2.83 2.83a4 4 0 0 0 5.66 5.66l1.41-1.41';
const hIcon=(key,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${hPaths[key]||hPaths.file}"></path></svg>`;
/* 公式渲染：支持 \(行内\)、\[独立\]、$行内$、$$独立$$；不含定界符或渲染库未加载时按纯文本显示 */
function hMathHTML(tex,display){
 try{const k=(typeof katex!=='undefined'?katex:window.katex);if(k&&k.renderToString)return '<span class="'+(display?'math-block':'math-inline')+'">'+k.renderToString(tex,{displayMode:!!display,throwOnError:true,strict:'ignore',trust:false,output:'html'})+'</span>'}catch(e){}
 return '<code class="math-raw">'+hEsc(tex)+'</code>';
}
function hRich(value){
 const s=String(value??'');
 if(!s)return '';
 if(s.indexOf('\\(')<0&&s.indexOf('\\[')<0&&s.indexOf('$')<0)return hEsc(s).replace(/\n/g,'<br>');
 let out='',buf='',i=0;
 const flush=()=>{if(buf){out+=hEsc(buf).replace(/\n/g,'<br>');buf=''}};
 while(i<s.length){
  const ch=s[i];
  if(ch==='\\'&&(s[i+1]==='('||s[i+1]==='[')){
   const disp=s[i+1]==='[',close=disp?']':')';let end=-1;
   for(let j=i+2;j<s.length-1;j++){if(s[j]==='\\'&&s[j+1]===close&&s[j-1]!=='\\'){end=j;break}}
   if(end>i+1){flush();out+=hMathHTML(s.slice(i+2,end),disp);i=end+2;continue}
   buf+=ch;i++;continue;
  }
  if(ch==='\\'&&s[i+1]==='$'){buf+='$';i+=2;continue}
  if(ch==='$'){
   if(s[i+1]==='$'){
    const end=s.indexOf('$$',i+2);
    if(end>i+2){flush();out+=hMathHTML(s.slice(i+2,end),true);i=end+2;continue}
   }else{
    let end=-1;
    for(let j=i+1;j<s.length;j++){if(s[j]==='\n')break;if(s[j]==='$'&&s[j-1]!=='\\'){end=j;break}}
    if(end>i+1&&!/^\s|\s$/.test(s.slice(i+1,end))&&!/^\d/.test(s[end+1]||'')){flush();out+=hMathHTML(s.slice(i+1,end),false);i=end+1;continue}
   }
  }
  buf+=ch;i++;
 }
 flush();
 return out;
}
const hButton=(action,text,cls='')=>`<button type="button" data-act="${hEsc(action)}" class="btn ${cls}">${text}</button>`;
const hTag=(text,cls='')=>`<span class="tag ${cls}">${hEsc(text)}</span>`;
const hPill=(text,cls='')=>`<span class="pill ${cls}">${hEsc(text)}</span>`;
const hEmpty=(title,detail)=>`<div class="empty">${hIcon('folder',36)}<h3>${hEsc(title)}</h3><p>${hEsc(detail)}</p></div>`;
const diagramSvg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="250" viewBox="0 0 640 250"><rect width="640" height="250" rx="20" fill="#f2f7fd"/><path d="M100 125h440M170 55v140m150-140v140m150-140v140" stroke="#c6d7e9" stroke-width="2" stroke-dasharray="6 6"/><path d="M100 173 200 142 300 120 400 88 540 58" fill="none" stroke="#2673ba" stroke-width="4"/><g fill="#2673ba"><circle cx="100" cy="173" r="6"/><circle cx="200" cy="142" r="6"/><circle cx="300" cy="120" r="6"/><circle cx="400" cy="88" r="6"/><circle cx="540" cy="58" r="6"/></g><g font-family="Arial,sans-serif" font-size="17" fill="#476582"><text x="85" y="222">0</text><text x="192" y="222">1</text><text x="292" y="222">2</text><text x="392" y="222">3</text><text x="530" y="222">4</text><text x="43" y="44">v</text><text x="575" y="222">t / s</text></g><path d="M75 195H575m-500 0V35" stroke="#617a92" stroke-width="2"/></svg>';
const questionImage='data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(diagramSvg)));
const questionSamples=[
 {id:'q01',type:'single',typeName:'单选题',stem:'观察下图中的速度随时间变化曲线，物体在这段时间内的运动状态最接近哪一种？',options:['匀速直线运动','加速运动','静止不动','往返运动'],answer:1,analysis:'图中速度随时间增大，因此物体处于加速运动状态。',chapter:'第一章 · 运动学',bank:'大学物理',tags:['运动学','图像题'],image:questionImage,favorite:true,mistakes:3,lastReviewed:'昨天',mastery:'待复习'},
 {id:'q02',type:'multiple',typeName:'多选题',stem:'下列哪些数据结构可以用于实现图的遍历？',options:['栈','队列','散列表','邻接表'],answer:[0,1,3],analysis:'深度优先遍历可用栈，广度优先遍历可用队列，邻接表用于存储图并访问邻接顶点。',chapter:'第四章 · 图',bank:'数据结构',tags:['图','遍历'],favorite:true,mistakes:2,lastReviewed:'2 天前',mastery:'不稳定'},
 {id:'q03',type:'judge',typeName:'判断题',stem:'普通队列遵循先进先出的原则。',options:['正确','错误'],answer:true,analysis:'最先进入普通队列的元素会最先被移出。',chapter:'第二章 · 栈和队列',bank:'数据结构',tags:['基础概念'],favorite:false,mistakes:1,lastReviewed:'今天',mastery:'已掌握'},
 {id:'q04',type:'fill',typeName:'填空题',stem:'IPv4 地址的长度为 ____ 位，通常分为 ____ 个 8 位组。',options:[],answer:['32','4'],analysis:'IPv4 使用 32 位地址，通常写为 4 个十进制数。',chapter:'第三章 · 网络层',bank:'计算机网络',tags:['地址','易混淆'],favorite:true,mistakes:4,lastReviewed:'3 天前',mastery:'待复习'},
 {id:'q05',type:'short',typeName:'简答题',stem:'简述进程和线程的主要区别。',options:[],answer:'进程是资源分配的基本单位，线程是调度与执行的基本单位。同一进程内的线程共享进程资源，各进程通常拥有独立地址空间。',analysis:'回答时可从资源、调度、地址空间和通信开销四方面组织。',chapter:'第二章 · 进程管理',bank:'操作系统',tags:['简答重点'],favorite:true,mistakes:2,lastReviewed:'昨天',mastery:'不稳定'},
 {id:'q06',type:'essay',typeName:'综合大题',stem:'结合图像分析物体的运动。\n（1）说明速度的变化趋势。\n（2）描述如何从 v-t 图像估算位移。\n（3）写出使用图像估算时需要注意的条件。',options:[],answer:'（1）速度随时间增大。\n（2）位移等于速度与时间图线和时间轴围成的有向面积，可分段用梯形近似。\n（3）注意坐标单位、运动方向、时间区间及图像误差。',analysis:'按小问逐项给分，图像题应先核对坐标和单位。主观题需对照参考答案自评。',chapter:'第一章 · 运动学',bank:'大学物理',tags:['综合','图像题'],image:questionImage,favorite:true,mistakes:1,lastReviewed:'4 天前',mastery:'待复习'},
 {id:'q07',type:'single',typeName:'单选题',stem:'二分查找在有序数组中的最坏时间复杂度是？',options:['O(1)','O(log n)','O(n)','O(n²)'],answer:1,analysis:'每次查找将范围减半，因此最坏需要对数级比较。',chapter:'第五章 · 查找',bank:'数据结构',tags:['复杂度'],favorite:true,mistakes:3,lastReviewed:'今天',mastery:'不稳定'},
 {id:'q08',type:'judge',typeName:'判断题',stem:'DNS 可以将域名解析为相应的 IP 地址。',options:['正确','错误'],answer:true,analysis:'域名解析是 DNS 的主要功能。',chapter:'第五章 · 应用层',bank:'计算机网络',tags:['协议'],favorite:true,mistakes:0,lastReviewed:'昨天',mastery:'已掌握'},
 {id:'q09',type:'short',typeName:'简答题',stem:'说明死锁发生的四个必要条件。',options:[],answer:'互斥、请求并保持、不可抢占、循环等待。',analysis:'四个条件必须同时满足，破坏其中一个即可预防死锁。',chapter:'第三章 · 死锁',bank:'操作系统',tags:['简答重点','考前必看'],favorite:true,mistakes:2,lastReviewed:'3 天前',mastery:'待复习'},
 {id:'q10',type:'fill',typeName:'填空题',stem:'栈遵循 ____ 原则，普通队列遵循 ____ 原则。',options:[],answer:['后进先出','先进先出'],analysis:'区分栈顶操作与队首、队尾的入队出队。',chapter:'第二章 · 栈和队列',bank:'数据结构',tags:['基础概念'],favorite:false,mistakes:2,lastReviewed:'昨天',mastery:'不稳定'},
 {id:'q11',type:'multiple',typeName:'多选题',stem:'下列哪些是计算机网络的常见分层模型？',options:['OSI 模型','TCP/IP 模型','树形模型','关系模型'],answer:[0,1],analysis:'OSI 和 TCP/IP 都用于描述网络通信分层。',chapter:'第一章 · 网络基础',bank:'计算机网络',tags:['分层'],favorite:true,mistakes:1,lastReviewed:'2 天前',mastery:'已掌握'},
 {id:'q12',type:'essay',typeName:'综合大题',stem:'某应用存在多个生产者和消费者。请设计同步方案，说明共享缓冲区的互斥访问、空位和产品数量的协调关系。',options:[],answer:'可采用互斥锁与计数信号量。mutex 保护缓冲区，empty 记录空位，full 记录产品数。生产者先等待 empty，再访问缓冲区，完成后通知 full。消费者流程相反。',analysis:'关键在于互斥和数量同步，阻塞时避免持有不必要的锁。',chapter:'第二章 · 进程管理',bank:'操作系统',tags:['综合','同步'],favorite:true,mistakes:4,lastReviewed:'5 天前',mastery:'待复习'}
];
const bankSamples=[{name:'大学物理',count:180},{name:'数据结构',count:240},{name:'计算机网络',count:200},{name:'操作系统',count:160}];
const typeLabels={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题',essay:'综合大题'};
function renderQuestionDetail(q){
 const ans=Array.isArray(q.answer)?q.answer.map(x=>typeof x==='number'?String.fromCharCode(65+x):x).join('、'):typeof q.answer==='number'?String.fromCharCode(65+q.answer):typeof q.answer==='boolean'?(q.answer?'正确':'错误'):q.answer;
 return `<div class="detail-content">${hTag(q.typeName)}<h3>${hRich(q.stem)}</h3>${q.image?hButton('image:'+q.id,`<img class="question-image" src="${q.image}" alt="题目附图，点击放大">`,'image-button')+(q.imageIsSourcePage?'<p class="muted">保留 PDF 第 '+q.sourcePage+' 页原图，题目范围可再核对。</p>':''):''}${q.options.length?'<div class="detail-options">'+q.options.map((x,i)=>`<p><b>${String.fromCharCode(65+i)}</b>${hRich(x)}</p>`).join('')+'</div>':''}<div class="card soft"><b>参考答案</b><p>${hRich(ans)}</p></div><div class="card"><b>解析</b><p>${hRich(q.analysis)}</p></div><p class="muted">${hEsc(q.bank+' · '+q.chapter)}</p></div>`;
}
