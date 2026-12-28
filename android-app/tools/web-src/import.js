/* I09 import workflow and local document extraction. */
const IM6_TYPE_NAMES={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题',essay:'综合大题'};
const im6DocLimit=50*1024*1024;
function im6XmlDocument(text){const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('文档结构无法读取，请重新导出文件');return doc}
function im6ZipFiles(bytes){let total=0;return fflate.unzipSync(bytes,{filter:file=>{total+=file.originalSize||0;if(total>30*1024*1024||file.originalSize>12*1024*1024)throw Error('解压内容过大，请拆分资料');return /(?:\.xml|\.rels|\.(?:png|jpe?g|webp|gif|svg))$/i.test(file.name)}})}
const im6DecodeXml=bytes=>new TextDecoder().decode(bytes);
function im6BytesUrl(bytes,type){let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return 'data:'+type+';base64,'+btoa(binary)}
function im6XmlText(s){return String(s==null?'':s).replace(/&(lt|gt|quot|apos|amp|#x?[0-9a-f]+);/gi,(m,e)=>{const k=e.toLowerCase();if(k==='lt')return '<';if(k==='gt')return '>';if(k==='quot')return '"';if(k==='apos')return "'";if(k==='amp')return '&';const n=k.charAt(1)==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return Number.isFinite(n)?String.fromCharCode(n):m})}
function im6ImageMime(name){const n=String(name||'').toLowerCase();if(/\.png$/.test(n))return 'image/png';if(/\.webp$/.test(n))return 'image/webp';if(/\.gif$/.test(n))return 'image/gif';if(/\.svg$/.test(n))return 'image/svg+xml';return 'image/jpeg'}
function im6ImageEntry(files,path,index){return {id:'img'+(index+1),name:path,url:im6BytesUrl(files[path],im6ImageMime(path))}}
function im6OfficeImages(files){const names=Object.keys(files).filter(name=>/\/media\/.*\.(png|jpe?g|webp|gif|svg)$/i.test(name)).sort();return names.map((name,i)=>im6ImageEntry(files,name,i))}
function im6RelsMap(files,path){const out={};if(!files[path])return out;const xml=im6DecodeXml(files[path]),re=/<Relationship\b[^>]*>/g;let m;while((m=re.exec(xml))){const tag=m[0],id=/\bId\s*=\s*"([^"]*)"/.exec(tag),target=/\bTarget\s*=\s*"([^"]*)"/.exec(tag),type=/\bType\s*=\s*"([^"]*)"/.exec(tag);if(id&&target)out[id[1]]={target:target[1],type:type?type[1]:''}}return out}
function im6ResolvePart(target,baseDir){let t=String(target||'').replace(/\\/g,'/');if(/^[a-z][a-z0-9+.-]*:/i.test(t))return '';if(t.charAt(0)==='/')return t.replace(/^\/+/,'');const out=[];String(baseDir||'').split('/').filter(Boolean).concat(t.split('/')).forEach(p=>{if(!p||p==='.')return;if(p==='..')out.pop();else out.push(p)});return out.join('/')}
async function im6ExtractDocx(bytes){
 const files=im6ZipFiles(bytes);if(!files['word/document.xml'])throw Error('不是有效的 Word .docx 文件');
 const rels=im6RelsMap(files,'word/_rels/document.xml.rels'),media={};Object.keys(files).forEach(name=>{if(/^word\/media\/.*\.(png|jpe?g|webp|gif|svg)$/i.test(name))media[name]=true});
 const ordered=[],pathId={};const idOf=rid=>{const rel=rels[rid];if(!rel)return '';const path=im6ResolvePart(rel.target,'word');if(!media[path])return '';if(!pathId[path]){ordered.push(path);pathId[path]='img'+ordered.length}return pathId[path]};
 const xml=im6DecodeXml(files['word/document.xml']),paras=[],pRe=/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;let pm;
 while((pm=pRe.exec(xml))){const inner=pm[1];let text='';const tRe=/<w:t[^>]*>([\s\S]*?)<\/w:t>/g;let tm;while((tm=tRe.exec(inner)))text+=im6XmlText(tm[1]);const ids=[],imgRe=/<(?:a:blip|v:imagedata)\b[^>]*?\br:(?:embed|id)\s*=\s*"([^"]+)"/g;let im;while((im=imgRe.exec(inner))){const id=idOf(im[1]);if(id&&ids.indexOf(id)<0)ids.push(id)}if(text.trim())paras.push(text);if(ids.length)paras.push('图片：'+ids.join('，'))}
 Object.keys(media).sort().forEach(path=>{if(!pathId[path]){ordered.push(path);pathId[path]='img'+ordered.length}});
 return {raw:paras.join('\n'),images:ordered.map((path,i)=>im6ImageEntry(files,path,i)),pages:0,kind:'word'};
}
function im6ColIndex(ref){let n=0;for(const ch of ref.replace(/\d+/g,''))n=n*26+ch.charCodeAt(0)-64;return n-1}
function im6ParseXlsxRows(files){
 const shared=[];if(files['xl/sharedStrings.xml']){const xml=im6DecodeXml(files['xl/sharedStrings.xml']),re=/<si>([\s\S]*?)<\/si>/g;let m;while((m=re.exec(xml))){const texts=[];const tRe=/<t[^>]*>([\s\S]*?)<\/t>/g;let tm;while((tm=tRe.exec(m[1])))texts.push(im6XmlText(tm[1]));shared.push(texts.join(''))}}
 const sheets=[];const names=Object.keys(files).filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.replace(/\D/g,''),10)-parseInt(b.replace(/\D/g,''),10));
 names.forEach(name=>{const xml=im6DecodeXml(files[name]),rows=[];const rowRe=/<row\b([^>]*)>([\s\S]*?)<\/row>/g;let rm,auto=0;while((rm=rowRe.exec(xml))){auto++;const rn=/\br="(\d+)"/.exec(rm[1]||'');const rowNum=rn?parseInt(rn[1],10):auto;const cells=[];const cellRe=/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;let cm;while((cm=cellRe.exec(rm[2]))){const attrs=cm[1]||'',body=cm[2]||'',refM=/r="([A-Z]+\d+)"/.exec(attrs),typeM=/t="([^"]+)"/.exec(attrs),type=typeM?typeM[1]:'';let value='';if(type==='s'){const vm=/<v>([\s\S]*?)<\/v>/.exec(body);value=vm?shared[parseInt(vm[1],10)]||'':''}else if(type==='inlineStr'){const texts=[];const tRe=/<t[^>]*>([\s\S]*?)<\/t>/g;let tm;while((tm=tRe.exec(body)))texts.push(im6XmlText(tm[1]));value=texts.join('')}else{const vm=/<v>([\s\S]*?)<\/v>/.exec(body);value=vm?im6XmlText(vm[1]):''}cells[im6ColIndex(refM?refM[1]:'A1')]=value}rows.push({rowNum,cells})}sheets.push({name,rows})});
 return {shared,sheets};
}
function im6XlsxSheetImageRows(files,sheetPath,media){
 const out={},baseDir=sheetPath.replace(/\/[^/]+$/,''),relPath=baseDir+'/_rels/'+sheetPath.slice(baseDir.length+1)+'.rels',rels=im6RelsMap(files,relPath);
 Object.keys(rels).forEach(rid=>{const rel=rels[rid];if(!/drawing/i.test(rel.type)&&!/drawing/i.test(rel.target))return;const dPath=im6ResolvePart(rel.target,baseDir);if(!files[dPath])return;const dDir=dPath.replace(/\/[^/]+$/,''),dRels=im6RelsMap(files,dDir+'/_rels/'+dPath.slice(dDir.length+1)+'.rels'),dxml=im6DecodeXml(files[dPath]);const anchorRe=/<(?:\w+:)?(?:oneCellAnchor|twoCellAnchor)\b[^>]*>([\s\S]*?)<\/(?:\w+:)?(?:oneCellAnchor|twoCellAnchor)>/g;let am;while((am=anchorRe.exec(dxml))){const block=am[1],rowM=/<(?:\w+:)?row>(\d+)<\/(?:\w+:)?row>/.exec(block);if(!rowM)continue;const rowNum=parseInt(rowM[1],10)+1;const bRe=/<(?:\w+:)?blip\b[^>]*?\br:embed\s*=\s*"([^"]+)"/g;let bm;while((bm=bRe.exec(block))){const drel=dRels[bm[1]];if(!drel)continue;const path=im6ResolvePart(drel.target,dDir);if(media[path])(out[rowNum]=out[rowNum]||[]).push(path)}}});
 return out;
}
async function im6ExtractXlsx(bytes){
 const files=im6ZipFiles(bytes),parsed=im6ParseXlsxRows(files),media={};Object.keys(files).forEach(name=>{if(/^xl\/media\/.*\.(png|jpe?g|webp|gif|svg)$/i.test(name))media[name]=true});
 const ordered=[],pathId={};const sheetImgRows=parsed.sheets.map(sh=>{const map=im6XlsxSheetImageRows(files,sh.name,media);Object.keys(map).map(Number).sort((a,b)=>a-b).forEach(row=>{map[row].forEach(path=>{if(!pathId[path]){ordered.push(path);pathId[path]='img'+ordered.length}})}) ;return map});
 Object.keys(media).sort().forEach(path=>{if(!pathId[path]){ordered.push(path);pathId[path]='img'+ordered.length}});
 const images=ordered.map((path,i)=>im6ImageEntry(files,path,i));
 const flat=[];parsed.sheets.forEach((sh,si)=>sh.rows.forEach(r=>flat.push({sheet:si,rowNum:r.rowNum,cells:r.cells})));if(!flat.length)throw Error('工作簿中没有可读文字');
 const rowImageIds=x=>{const ids=[];((sheetImgRows[x.sheet]||{})[x.rowNum]||[]).forEach(path=>{const id=pathId[path];if(id&&ids.indexOf(id)<0)ids.push(id)});return ids};
 const TYPE_LABELS={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题',essay:'综合大题'};
 const headerAt=flat.findIndex(x=>x.cells.indexOf('题干')>=0&&x.cells.indexOf('题型')>=0);let raw;
 if(headerAt>=0){const headers=flat[headerAt].cells,at=name=>headers.indexOf(name);const dataRows=flat.slice(headerAt+1).filter(x=>at('题干')>=0&&String(x.cells[at('题干')]||'').trim());
  raw=dataRows.map((x,i)=>{const row=x.cells,get=name=>at(name)>=0?row[at(name)]||'':'';const optionLines='ABCDEFGH'.split('').map(ch=>get(ch)?ch+'. '+get(ch):'').filter(Boolean),options=optionLines.join('\n'),rawType=String(get('题型')||'').trim(),typeName=rawType||IM6_TYPE_NAMES[im6InferType(optionLines,get('答案'),get('题干'))]||'单选题';
   const ids=rowImageIds(x),colImgs=String(get('图片')||''),tokenRe=/img\d+/gi;let tm;while((tm=tokenRe.exec(colImgs))){const id=tm[0].toLowerCase();if(images.some(im=>im.id===id)&&ids.indexOf(id)<0)ids.push(id)}
   return `${i+1}. [${typeName}] ${get('题干')}\n`+(options?options+'\n':'')+`答案：${get('答案')}\n解析：${get('解析')}\n章节：${get('章节')}`+(ids.length?'\n图片：'+ids.join('，'):'');
  }).join('\n\n');
 }else raw=flat.map(x=>{const line=x.cells.filter(v=>v!==undefined).join(' | '),ids=rowImageIds(x);return line+(ids.length?' 图片：'+ids.join('，'):'')}).join('\n');
 if(!String(raw||'').trim())throw Error('工作簿中没有可读文字');return {raw,images,pages:0,kind:'excel'};
}
const IM6_FIGURE_RE=/(如图|图示|图中|见图|下图|上图|图\s*\d|如下表|下表|示意图|流程图|附图)/;
function im6NormTxt(v){return String(v||'').replace(/\s+/g,'')}
/* 清洗文本里的控制字符与不可见字符：PDF/Word 常带出换页符 \u000c、零宽字符等，会让保存校验整份数据失败 */
function im6CleanText(v){return String(v==null?'':v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,' ').replace(/[\u200b-\u200d\u2060\ufeff]/g,'').replace(/\r\n?/g,'\n').replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g,' ').replace(/[ \t]+\n/g,'\n').replace(/ {2,}/g,' ').trim()}
function im6QuestionStart(t){return /^\s*(?:第\s*\d{1,3}\s*题|\d{1,3}\s*[.、．)）]|[（(]\d{1,3}[)）])/.test(String(t||''))}
function im6CanvasCrop(canvas,x0,y0,w,h){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));c.getContext('2d').drawImage(canvas,Math.round(x0),Math.round(y0),Math.round(w),Math.round(h),0,0,c.width,c.height);return c.toDataURL('image/jpeg',.88)}
function im6PageFigures(canvas,items,view){
 const W=canvas.width,H=canvas.height;let img;try{img=canvas.getContext('2d').getImageData(0,0,W,H)}catch(e){return []}
 const data=img.data,mask=new Uint8Array(W*H),textBoxes=[];
 const scale=view&&view.scale?view.scale:1;
 const rotated=view&&typeof view.convertToViewportPoint==='function'&&(((view.rotation||0)%360+360)%360)!==0;
 for(const item of items){
  if(!('str'in item)||!String(item.str||'').trim())continue;
  const str=String(item.str),tx=item.transform?.[4]||0,ty=item.transform?.[5]||0;
  const wpx=Math.max(6,(item.width||str.length*7)*scale);
  const fh=Math.max(9,Math.hypot(item.transform?.[2]||0,item.transform?.[3]||0)*scale);
  let px,py;
  if(rotated){const p=view.convertToViewportPoint(tx,ty);px=p[0];py=p[1];}
  else{px=tx*scale;py=(view?view.height:0)-ty*scale;}
  const x0=Math.max(0,Math.floor(px-4)),x1=Math.min(W,Math.ceil(px+wpx+4));
  const base=Math.round(py);
  const y0=Math.max(0,base-Math.ceil(fh*1.2)-3),y1=Math.min(H,base+Math.ceil(fh*0.4)+3);
  for(let y=y0;y<y1;y++){const row=y*W;for(let x=x0;x<x1;x++)mask[row+x]=1}
  textBoxes.push({x0:px,x1:px+wpx,y0:base-fh*1.1,y1:base+fh*0.35,chars:str.replace(/\s+/g,'').length});
 }
 const f=2,gw=Math.ceil(W/f),gh=Math.ceil(H/f),ink=new Uint8Array(gw*gh);
 for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
  let c=0;for(let dy=0;dy<f;dy++)for(let dx=0;dx<f;dx++){const x=gx*f+dx,y=gy*f+dy;if(x>=W||y>=H)continue;if(mask[y*W+x])continue;const p=(y*W+x)*4;const lum=data[p]*0.299+data[p+1]*0.587+data[p+2]*0.114;if(lum<190)c++}
  if(c>=2)ink[gy*gw+gx]=1;
 }
 const seen=new Uint8Array(gw*gh),comps=[];
 for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
  const idx=gy*gw+gx;if(!ink[idx]||seen[idx])continue;
  let stack=[idx],cnt=0,minx=gx,maxx=gx,miny=gy,maxy=gy;seen[idx]=1;
  while(stack.length){const cur=stack.pop();cnt++;const cx=cur%gw,cy=(cur-cx)/gw;if(cx<minx)minx=cx;if(cx>maxx)maxx=cx;if(cy<miny)miny=cy;if(cy>maxy)maxy=cy;
   if(cx>0){const ni=cur-1;if(ink[ni]&&!seen[ni]){seen[ni]=1;stack.push(ni)}}
   if(cx<gw-1){const ni=cur+1;if(ink[ni]&&!seen[ni]){seen[ni]=1;stack.push(ni)}}
   if(cy>0){const ni=cur-gw;if(ink[ni]&&!seen[ni]){seen[ni]=1;stack.push(ni)}}
   if(cy<gh-1){const ni=cur+gw;if(ink[ni]&&!seen[ni]){seen[ni]=1;stack.push(ni)}}
  }
  comps.push({x0:minx*f,x1:(maxx+1)*f,y0:miny*f,y1:(maxy+1)*f,cnt:cnt*f*f});
 }
 let boxes=comps.filter(c=>c.cnt>=24);
 let merged=true,guard=0;
 while(merged&&guard++<8){merged=false;outer:for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j],gap=12;if(a.x0-gap<b.x1&&b.x0-gap<a.x1&&a.y0-gap<b.y1&&b.y0-gap<a.y1){boxes[i]={x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1),cnt:a.cnt+b.cnt};boxes.splice(j,1);merged=true;break outer}}}
 const out=[];
 for(const b of boxes){
  const w=b.x1-b.x0,h=b.y1-b.y0;
  if(w<36||h<24||b.cnt<80)continue;
  // 排除整页/文本块/大表格：真实配图区域不会占满整页，也不会框进成段题干文字
  if((w*h)/(W*H)>0.38)continue;
  if(w>W*0.78&&h>H*0.28)continue;
  if(h>H*0.7&&w>W*0.35)continue;
  if(w>W*0.86&&h>H*0.5)continue;
  if(w>W*0.95||h>H*0.95)continue;
  if(b.x0<=3&&b.x1>=W-3&&b.y0<=3&&b.y1>=H-3)continue;
  if(b.y1<H*0.045||b.y0>H*0.955)continue;
  if(w>W*0.92&&h<H*0.02)continue;
  let insideChars=0,insideTexts=0;
  for(const t of textBoxes){const cx=(t.x0+t.x1)/2,cy=(t.y0+t.y1)/2;if(cx>=b.x0-4&&cx<=b.x1+4&&cy>=b.y0-4&&cy<=b.y1+4){insideChars+=t.chars||0;insideTexts++}}
  if(insideChars>140||insideTexts>40)continue;
  const ex=17;let fx0=b.x0-ex,fy0=b.y0-ex,fx1=b.x1+ex,fy1=b.y1+ex;
  for(const t of textBoxes){if(t.x0<fx1&&t.x1>fx0&&t.y0<fy1&&t.y1>fy0){fx0=Math.min(fx0,t.x0-5);fy0=Math.min(fy0,t.y0-4);fx1=Math.max(fx1,t.x1+5);fy1=Math.max(fy1,t.y1+4)}}
  const pad=8,x0=Math.max(0,Math.floor(fx0-pad)),y0=Math.max(0,Math.floor(fy0-pad)),x1=Math.min(W,Math.ceil(fx1+pad)),y1=Math.min(H,Math.ceil(fy1+pad));
  if((x1-x0)*(y1-y0)/(W*H)>0.45)continue;
  out.push({rect:[x0/W,y0/H,(x1-x0)/W,(y1-y0)/H],url:im6CanvasCrop(canvas,x0,y0,x1-x0,y1-y0)});
 }
 out.sort((a,b)=>(b.rect[2]*b.rect[3])-(a.rect[2]*a.rect[3]));
 const kept=[];
 for(const f of out){
  const area=f.rect[2]*f.rect[3];let nested=false;
  for(const k of kept){
   const ix=Math.max(0,Math.min(f.rect[0]+f.rect[2],k.rect[0]+k.rect[2])-Math.max(f.rect[0],k.rect[0]));
   const iy=Math.max(0,Math.min(f.rect[1]+f.rect[3],k.rect[1]+k.rect[3])-Math.max(f.rect[1],k.rect[1]));
   if(ix>0&&iy>0&&(ix*iy)/area>=0.55){nested=true;break}
  }
  if(!nested)kept.push(f);
 }
 kept.sort((a,b)=>a.rect[1]-b.rect[1]);
 return kept.slice(0,4);
}
function im6BandsFromLines(lines,pageH,scale,canvasH){
 const sorted=[...lines].sort((a,b)=>b.ypdf-a.ypdf);
 const ys=sorted.map(l=>Math.max(0,(pageH-l.ypdf)*scale));
 const starts=[];sorted.forEach((l,i)=>{if(im6QuestionStart(l.text))starts.push(i)});
 if(!starts.length)return [];
 const out=[];
 for(let k=0;k<starts.length;k++){
  const i0=starts[k],i1=k+1<starts.length?starts[k+1]:sorted.length;
  const top=ys[i0]-30*scale;
  const bottom=k+1<starts.length?ys[i1]-30*scale:Math.min(canvasH,ys[sorted.length-1]+28*scale);
  const text=im6NormTxt(sorted.slice(i0,i1).map(l=>l.text).join(' '));
  if(!text)continue;
  out.push({y0:Math.max(0,top/canvasH),y1:Math.min(1,Math.max(bottom,top+22*scale)/canvasH),text});
 }
 return out;
}
async function im6ExtractPdf(bytes){
 const lib=await window.pdfReady;const loading=lib.getDocument({data:bytes,useSystemFonts:true,isEvalSupported:false,disableFontFace:true,stopAtErrors:false});const doc=await loading.promise;
 if(doc.numPages>80){await loading.destroy();throw Error('本轮原型单次读取最多 80 页，请先拆分 PDF')}
 const text=[],previews=[],pageImages=[],scanPages=[],pageFigures={},pageBands={};let emptyPages=0,visionTotal=0;
 try{for(let n=1;n<=doc.numPages;n++){
 const page=await doc.getPage(n),data=await page.getTextContent();let raw='',lastY=null;const lines=[];let curLine=null;
 for(const item of data.items){if(!('str'in item))continue;const y=Math.round(item.transform?.[5]||0);if(lastY!==null&&Math.abs(lastY-y)>3)raw+='\n';raw+=item.str+(item.hasEOL?'\n':' ');lastY=y;
  if(!curLine||Math.abs(curLine.ypdf-y)>3){curLine={ypdf:y,text:''};lines.push(curLine)}curLine.text+=(item.str||'')+(item.hasEOL?' ':'');
 }raw=raw.trim();if(raw.length<10){emptyPages++;scanPages.push(n)}text.push({page:n,text:raw});
 const needVision=raw.length<10||IM6_FIGURE_RE.test(raw);
 if(needVision){visionTotal++;if(pageImages.length<48){const viewport=page.getViewport({scale:1}),scale=Math.min(1.5,1100/viewport.width),view=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=view.width;canvas.height=view.height;await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;const url=canvas.toDataURL('image/jpeg',.83);pageImages.push({page:n,url});if(previews.length<3)previews.push(url);
  if(raw.length<10){const sfigs=im6PageFigures(canvas,[],view);if(sfigs.length)pageFigures[n]=sfigs;}
  else{const figs=im6PageFigures(canvas,data.items,view);if(figs.length){
   let r2='',ly2=null;const rot=((typeof view.rotation==='number'?view.rotation:0)%360+360)%360!==0;for(const item of data.items){if(!('str'in item))continue;const tx=item.transform?.[4]||0,ty=item.transform?.[5]||0,wq=(item.width||String(item.str||'').length*7)*scale;let px,py;if(rot){const vp2=view.convertToViewportPoint(tx,ty);px=vp2[0];py=vp2[1];}else{px=tx*scale;py=(viewport.height-ty)*scale;}const cx=(px+wq/2)/canvas.width,cy=py/canvas.height;
    if(figs.some(f=>cx>=f.rect[0]-0.004&&cx<=f.rect[0]+f.rect[2]+0.004&&cy>=f.rect[1]-0.004&&cy<=f.rect[1]+f.rect[3]+0.004))continue;
    const y2=Math.round(ty);if(ly2!==null&&Math.abs(ly2-y2)>3)r2+='\n';r2+=item.str+(item.hasEOL?'\n':' ');ly2=y2;}
   r2=r2.trim();
   // 若图形框把整页文字都“吃”掉了，说明检测误把文本块当图形，丢弃这次检测结果
   if(r2.length>=10){pageFigures[n]=figs;raw=r2;text[text.length-1].text=raw;}
  }const bands=im6BandsFromLines(lines,viewport.height,scale,canvas.height);if(bands.length)pageBands[n]=bands}
 }}
 page.cleanup();
 }}finally{await loading.destroy()}
 return {raw:text.map(p=>p.text).join('\n\n'),pageTexts:text,previews,pageImages,pages:text.length,scanned:emptyPages>0,scanPages,visionTotal,pageFigures,pageBands,images:[],kind:'pdf'};
}
async function im6ReadRealFile(file){
 if(!file.size)throw Error('文件为空');if(file.size>im6DocLimit)throw Error('单次文件最多 50 MB，请拆分后再导入');const ext=file.name.split('.').pop().toLowerCase(),bytes=new Uint8Array(await file.arrayBuffer());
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
function im6NormChapter(value){
 let c=String(value==null?'':value).trim().replace(/\s+/g,' ').slice(0,60);
 if(!c)return '全部章节';
 if(/^(?:第?[一二三四五六七八九十0-9]+[、.．章节部分]?\s*)?(?:选择题|单选题|多选题|判断题|填空题|简答题|综合题|计算题|论述题|分析题|大题|客观题|主观题)$/.test(c))return '全部章节';
 if(/^all$/i.test(c))return '全部章节';
 return c;
}
/* 去掉选项前面的“A.”“A、”“(A)”等序号，避免选项显示重复序号或干扰答案匹配 */
function im6StripOptionPrefix(opt, idx) {
  const s = String(opt == null ? '' : opt).trim();
  const letter = String.fromCharCode(65 + idx);
  const re = new RegExp('^[（(【\\[]?\\s*[' + letter + letter.toLowerCase() + '](?:\\s*[）)】\\]．.、:：]|\\s)\\s*');
  const out = s.replace(re, '').trim();
  return out || s;
}

/* 原文常把答案直接写在题干括号里，如“（ A ）”“(D)”“【AB】”“（√）”“（答案：D）”。
   这里识别这类标注：从题干中移除（必要时替换为空括号“（ ）”），并把标注内容作为答案，
   防止题干泄露答案；只处理选择题与判断题，避免误伤填空/简答/公式里的合法括号。 */
function im6StripInlineStemAnswer(stem, type, options, answer) {
  const text = String(stem == null ? '' : stem);
  const optCount = Array.isArray(options) ? options.length : 0;
  const maxIdx = optCount >= 2 ? Math.min(optCount, 8) : 8;
  const normToken = (inner) => {
    let t = String(inner == null ? '' : inner).trim();
    t = t.replace(/^(?:(?:正确|参考)?答案|answer)\s*[:：]?\s*/i, '').trim();
    if (!t) return null;
    if (/^(?:√|✓|对|正确|是|true|t)$/i.test(t)) return { kind: 'judge', value: true };
    if (/^(?:×|✗|错|错误|否|false|f)$/i.test(t)) return { kind: 'judge', value: false };
    let letters = null;
    if (/^[A-Ha-h](?:\s*[、,，和与/]\s*[A-Ha-h])*$/.test(t)) letters = t.toUpperCase().replace(/[^A-H]/g, '').split('');
    else if (/^[A-Ha-h]{2,8}$/.test(t)) letters = t.toUpperCase().split('');
    if (!letters || !letters.length || letters.length > 8) return null;
    if (!letters.every((c) => c.charCodeAt(0) - 65 < maxIdx)) return null;
    return { kind: 'letters', letters };
  };
  const sigOf = (cand) => cand.kind === 'judge' ? 'J:' + (cand.value ? 'T' : 'F') : 'L:' + cand.letters.slice().sort().join('');
  const answerSig = (() => {
    if (answer == null) return null;
    if (typeof answer === 'boolean') return 'J:' + (answer ? 'T' : 'F');
    if (typeof answer === 'number' && Number.isInteger(answer) && answer >= 0 && answer < maxIdx) return 'L:' + String.fromCharCode(65 + answer);
    if (typeof answer === 'string') {
      const t = answer.trim();
      if (/^[A-Ha-h](?:\s*[、,，和与/]?\s*[A-Ha-h])*$/.test(t)) return 'L:' + t.toUpperCase().replace(/[^A-H]/g, '').split('').sort().join('');
      if (/^\d+$/.test(t)) { const k = parseInt(t, 10); if (k >= 0 && k < maxIdx) return 'L:' + String.fromCharCode(65 + k); }
    }
    if (Array.isArray(answer)) {
      const ls = answer.map((x) => (typeof x === 'number' && x >= 0 && x < maxIdx ? String.fromCharCode(65 + x) : String(x).trim().toUpperCase())).filter((x) => /^[A-H]$/.test(x));
      if (ls.length) return 'L:' + ls.sort().join('');
    }
    return null;
  })();
  const typeOk = (cand) => {
    if (type === 'judge') return cand.kind === 'judge';
    if (type === 'single') return cand.kind === 'letters' && cand.letters.length === 1;
    if (type === 'multiple') return cand.kind === 'letters';
    return false;
  };
  const hits = [];
  const bracketRe = /[（(【\[]\s*([^（）()【】\[\]]{1,16}?)\s*[）)】\]]/g;
  let m;
  while ((m = bracketRe.exec(text)) !== null) {
    const cand = normToken(m[1]);
    if (!cand || !typeOk(cand)) continue;
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    const rest = after.replace(/^[\s。．.？?！!；;，,：:]+/, '').replace(/^[_＿]+/, '').trim();
    const atEnd = !rest;
    const spaced = /^[（(【\[]\s+/.test(m[0]) || /\s+[）)】\]]$/.test(m[0]);
    const blankNear = /[_＿]{2,}\s*$/.test(before) || /^\s*[_＿]{1,}/.test(after);
    const matched = answerSig && sigOf(cand) === answerSig;
    if (matched || atEnd || spaced || blankNear) hits.push({ start: m.index, end: m.index + m[0].length, cand, atEnd, before });
  }
  if (!hits.length) {
    const suffixRe = /[【\[]?\s*(?:正确|参考)?答案\s*[】\]]?\s*[:：]?\s*([A-Ha-h]{1,8}|√|✓|×|✗|对|错|正确|错误|true|false)\s*[。．.]?\s*$/i;
    const sm = suffixRe.exec(text);
    if (sm) {
      const cand = normToken(sm[1]);
      if (cand && typeOk(cand)) hits.push({ start: sm.index, end: sm.index + sm[0].length, cand, atEnd: true, before: text.slice(0, sm.index) });
    }
  }
  if (!hits.length) return { stem: text, answer };
  const chosen = hits.find((h) => answerSig && sigOf(h.cand) === answerSig) || hits[0];
  const nextAnswer = chosen.cand.kind === 'judge' ? chosen.cand.value : (type === 'single' ? chosen.cand.letters[0] : chosen.cand.letters.join(''));
  let working = text;
  const ordered = hits.slice().sort((a, b) => b.start - a.start);
  for (const h of ordered) {
    const beforeClean = h.before.replace(/\s+$/, '');
    const trailingBlank = /[_＿]{1,}\s*$/.test(beforeClean);
    const trailingPunct = /[。．.？?！!；;，,：:]$/.test(beforeClean);
    const rep = (h.atEnd && (trailingBlank || trailingPunct)) ? '' : '（ ）';
    working = working.slice(0, h.start) + rep + working.slice(h.end);
  }
  working = working.replace(/[ \t]{2,}/g, ' ').replace(/\s+([，。；：？！])/g, '$1').trim();
  if (!working) working = text;
  return { stem: working, answer: nextAnswer };
}

function im6NormalizeQ(source,i,images=[]){
 const aliases={'单选':'single','单选题':'single','多选':'multiple','多选题':'multiple','判断':'judge','判断题':'judge','填空':'fill','填空题':'fill','简答':'short','简答题':'short','大题':'essay','综合题':'essay','综合大题':'essay'};let type=aliases[source.type]||source.type;
 let stem=im6CleanText(source.stem??source.text??'');
 if(!IM6_TYPE_NAMES[type])type=im6InferType(Array.isArray(source.options||source.answers)?(source.options||source.answers):[],source.answer??source.ok??null,stem);
 if(!IM6_TYPE_NAMES[type])throw Error('第 '+(i+1)+' 题题型无法识别');if(stem.length>20000)throw Error('第 '+(i+1)+' 题题干过长');if(!stem)throw Error('第 '+(i+1)+' 题缺少题干');const options=Array.isArray(source.options||source.answers)?Array.from(source.options||source.answers,(x,idx)=>{const s=im6StripOptionPrefix(im6CleanText(x),idx);return s.length>9000?s.slice(0,9000):s}):[];let answer=source.answer??source.ok??null;
 { const inline=im6StripInlineStemAnswer(stem,type,options,answer); stem=inline.stem; answer=inline.answer; if(!stem)throw Error('第 '+(i+1)+' 题缺少题干'); }
 if(type==='single'){if(typeof answer==='string'){const mm=answer.trim().match(/^(?:(?:参考)?答案\s*[:：]?\s*)?[（(【\[]?\s*(?:选项\s*)?([A-Ha-h])\s*[）)】\]]?[.。]?$/);if(mm)answer=mm[1].toUpperCase().charCodeAt(0)-65;else if(/^\d+$/.test(answer.trim()))answer=parseInt(answer.trim(),10);}}
 if(type==='multiple'){if(typeof answer==='string')answer=answer.toUpperCase().replace(/[^A-H]/g,'').split('').map(x=>x.charCodeAt(0)-65);if(Array.isArray(answer))answer=answer.map(x=>typeof x==='string'&&/^[A-H]$/i.test(x)?x.toUpperCase().charCodeAt(0)-65:x)}
 if(type==='judge'&&typeof answer==='string')answer=/^(正确|对|是|true|T|√|✓)$/i.test(answer)?true:/^(错误|错|否|false|F|×|✗)$/i.test(answer)?false:null;
 if(type==='fill'&&typeof answer==='string'&&answer.trim())answer=answer.split(/[;；|]/).map(x=>x.trim());
 const validChoice=options.length>=2&&options.length<=8&&Array.from({length:options.length},(_,n)=>options[n]).every(x=>typeof x==='string'&&x.trim());
 const ready=type==='single'?validChoice&&Number.isInteger(answer)&&answer>=0&&answer<options.length:type==='multiple'?validChoice&&Array.isArray(answer)&&answer.length>0&&new Set(answer).size===answer.length&&answer.every(x=>Number.isInteger(x)&&x>=0&&x<options.length):type==='judge'?typeof answer==='boolean':type==='fill'?Array.isArray(answer)&&answer.length>0&&answer.every(x=>String(x).trim()):typeof answer==='string'&&!!answer.trim();
 const imageIds=Array.isArray(source.imageIds)?source.imageIds:source.imageId?[source.imageId]:[];const mappedImageIds=[...new Set(imageIds.map(id=>images.find(x=>x.id===id)?.assetId||id))];const image=typeof source.image==='string'&&/^data:image\//.test(source.image)?source.image:images.find(x=>imageIds.includes(x.id))?.url||'';
 return {id:source.id||uid('q'),type,typeName:IM6_TYPE_NAMES[type],stem,options,answer,analysis:im6CleanText(source.analysis??source.why??''),chapter:im6NormChapter(im6CleanText(source.chapter)),bank:String(source.bank||'导入题库'),tags:Array.isArray(source.tags)?[...new Set(source.tags.map(String).map(x=>x.trim()).filter(Boolean))].slice(0,40):[],image,mappedImageIds,imageIds:mappedImageIds,ready,pendingReason:ready?'':'参考答案缺失或选项与答案不匹配',favorite:false,mistakes:0,mastery:'待复习',aiFigurePending:source.aiFigurePending===true};
}
function im6DenseOptions(list){return Array.from(list||[],(x)=>x==null?'':String(x))}
function im6ParseStandard(raw,images=[]){
 const input=raw.trim();if(input.startsWith('{')||input.startsWith('[')){const parsed=JSON.parse(input),qs=Array.isArray(parsed)?parsed:parsed.questions;if(!Array.isArray(qs))throw Error('JSON 需包含 questions 数组');return qs.map((q,i)=>im6NormalizeQ(q,i,images))}
 const records=[];let q=null,pending=[];
 for(const [i,lineRaw] of raw.split(/\r?\n/).entries()){
 const line=lineRaw.trim();if(!line)continue;let m;
 if((m=line.match(/^(?:#{1,4}\s*)?\d+[.、．)]\s*[\[【]([^\]】]*)[\]】]\s*(.+)$/))){if(q){q.options=im6DenseOptions(q.options);records.push(q)}q={type:m[1],stem:m[2],options:[],answer:null,imageIds:pending.slice()};pending=[];continue}
 if((m=line.match(/^图片[:：]\s*(.*)$/))){const ids=m[1].split(/[,，\s]+/).filter(Boolean);if(q)q.imageIds=(q.imageIds||[]).concat(ids);else pending=pending.concat(ids);continue}
 if(!q){if(/^(?:#|题库|课程|说明)/.test(line)||/^.*(?:复习资料|题库|试卷|试题|练习题)\s*$/.test(line))continue;throw Error('第 '+(i+1)+' 行无法识别。可转 AI 整理，无需重新选文件')}
 if((m=line.match(/^([A-H])[.、．)]\s*(.+)$/i))){q.options[m[1].toUpperCase().charCodeAt(0)-65]=m[2];continue}
 if((m=line.match(/^答案[:：]\s*(.*)$/))){q.answer=m[1];continue}
 if((m=line.match(/^解析[:：]\s*(.*)$/))){q.analysis=m[1];continue}
 if((m=line.match(/^章节[:：]\s*(.*)$/))){q.chapter=m[1];continue}
 if((m=line.match(/^!\[.*?\]\((data:image\/[^)]+)\)$/))){q.image=m[1];continue}
 q.stem+='\n'+line;
 }
 if(q){q.options=im6DenseOptions(q.options);records.push(q)}if(!records.length)throw Error('没有按模板识别到题目，可沿用本文件转到 AI 整理');if(records.length>500)throw Error('本轮一次最多解析 500 题，请拆分资料');return records.map((q,i)=>im6NormalizeQ(q,i,images));
}
function im6RegisterJsonAssets(s,rawText){
 s._jsonAssetMap=null;if(s.kind!=='json')return;
 let parsed;try{parsed=JSON.parse(rawText)}catch(e){return}
 const pack=parsed&&parsed.assets&&typeof parsed.assets==='object'?parsed.assets:null;if(!pack)return;
 const map={},added=[];
 Object.keys(pack).forEach(key=>{const a=pack[key];if(!a||typeof a.dataUrl!=='string'||!/^data:(?:image\/|application\/pdf)/.test(a.dataUrl))return;try{const ids=registerAssets([{name:a.name||'题库附件',dataUrl:a.dataUrl,role:a.role==='source'?'source':'image',page:a.page}]);if(ids[0]){map[key]=ids[0];added.push(ids[0])}}catch(e){}});
 s._jsonAssetMap=map;
 if(added.length){s.sourceAssetIds.push(...added);for(const id of added){const a=app.assets[id];if(a&&a.page!=null)s.pageAssets.push({id,page:a.page})}}
}
let importCtx={step:'source',fileName:'',method:'local',raw:'',kind:'',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,scanPages:[],visionTotal:0,pageFigures:{},pageBands:{},figureAssetCache:{},simulation:false,lastBankId:'',lastImported:0,error:''};
let im6Generation=0,im6Reading=false;
function cancelImportWork(){im6Generation++;im6Reading=false;if(typeof ai6Fill!=='undefined'&&ai6Fill){ai6Fill.busy=false;ai6Fill=null}if(typeof cancelAIWork==='function')cancelAIWork();}
function im6Navigate(){navigate('import',{}, {importPrepared:true});}
function startImport(source='local'){cancelImportWork();importCtx={step:'source',source,fileName:'',method:'local',raw:'',kind:'',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,scanPages:[],visionTotal:0,pageFigures:{},pageBands:{},figureAssetCache:{},simulation:false,lastBankId:'',lastImported:0,error:''};im6Navigate();}
function im6Draft(){return app.drafts.find(d=>d.id===importCtx.draftId)||null;}
function openImportDraft(id){const d=app.drafts.find(d=>d.id===id);if(!d)return showToast('这份草稿已不存在');cancelImportWork();importCtx={step:'summary',source:'draft',fileName:d.fileName,method:'local',raw:'',kind:'draft',draftId:d.id,sourceAssetIds:[...d.sourceAssetIds],imageAliases:{},pageAssets:[],pages:0,scanned:false,scanPages:[],visionTotal:0,pageFigures:{},pageBands:{},figureAssetCache:{},simulation:false,lastBankId:'',lastImported:0,error:''};im6Navigate();}
function updateImportSummary(){const d=im6Draft();if(d)for(const q of d.questions)q.ready=im6QuestionReady(q);if(typeof renderApp==='function')renderApp();}
function im6QuestionReady(q){
 if(q.figurePending===true)return false;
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
 if(step==='source')body=`<div class="im6-sourcehero">${hIcon('upload',36)}<h2>把复习资料变成题库</h2><p>PDF、Word、Excel、Markdown 或图片<br>允许六种题型混合，图片随题保留。</p></div><div class="stack">${im6Button('pick','选择本地资料','primary')}${im6Button('wechat',hIcon('chat',18)+' 从微信聊天选择')}${im6Button('example','用混合题型示例体验','outline')}${im6Button('templates','查看标准模板','secondary')}</div><div class="demo-note">这是浏览器原型，微信聊天入口仅展示操作步骤。文件读取在本机完成，选择文件不会触发 AI。</div>`;
 else if(step==='reading'||step==='working'){const prog=step==='working'&&s.method==='ai'&&typeof ai6Progress!=='undefined'?ai6Progress:null;body=file+`<div class="im6-busy">${prog?`<div class="ai-prog"><div class="ai-prog-top"><b>已解析 ${prog.parsed} 题</b><span class="ai-prog-badge${prog.issues?' warn':''}">问题 ${prog.issues} 项</span></div><div class="ai-prog-track"><i style="width:${prog.percent}%"></i></div><div class="ai-prog-foot"><span>${hEsc(prog.hint||('正在流式接收并逐题解析'+(prog.batches>1?'（第 '+prog.batch+'/'+prog.batches+' 批）':'')))}</span><span>${prog.percent}%</span></div></div>`:'<i></i>'}<h2>${step==='reading'?'正在读取文件':'正在整理题目'}</h2><p>${step==='reading'?'读取文字、页面和附件，不上传文件。':s.method==='ai'?'正在流式接收 AI 返回并逐题解析，结果仍需确认。':'检查题型、答案和图片引用。'}</p>${im6Button('cancel','取消本次操作','outline')}</div>`;}
 else if(step==='selected'){const keptImgs=s.sourceAssetIds.filter(id=>app.assets[id]?.role==='image').length;const rawText=String(s.raw||'').trim();const noText=!rawText;const imageOnly=s.kind==='image'||(s.kind==='pdf'&&noText);body=file+`<div class="im6-readfacts"><b>${s.scanned?'包含扫描页或图片':(imageOnly&&s.kind==='pdf'?'没有可提取的文字':'资料读取完成')}</b><p>${(s.raw?.length||0)} 个可提取字符${keptImgs?' · '+keptImgs+' 张图片或原页已保留':''}</p></div><div class="stack">${imageOnly?'':im6Button('parseLocal','按标准模板在本机解析','primary')}${im6Button('parseAI',imageOnly?'用 AI 识别图片并整理':'用 AI 解析或重构',imageOnly?'primary':'secondary')}${im6Button('source','查看原文和附件','outline')}${im6Button('templates','查看标准模板','secondary')}${im6Button('pick','重新选择资料','quiet')}</div>`;}
 else if(step==='failed')body=file+`<div class="state-error"><b>${s.method==='ai'?'AI 整理未完成':'本地解析未完成'}</b><p>${hEsc(s.error||'请检查文件格式或重新整理。')}</p></div><p class="muted im6-caption">原文件和已有题库保持不变，无需重新选一次资料。</p><div class="stack">${im6Button('parseAI','沿用本文件，让 AI 重构','primary')}${im6Button('source','对照资料原文')}${im6Button('templates','查看标准模板','secondary')}${im6Button('pick','选择其他资料','quiet')}</div>`;
 else if(step==='summary'){
  const ratio=summary.total?Math.round(summary.ready/summary.total*100):0,max=Math.max(1,...Object.values(summary.counts));
  const fillBusy=typeof ai6Fill!=='undefined'&&ai6Fill&&ai6Fill.busy&&ai6Fill.draftId===s.draftId;
  const fillProg=fillBusy&&ai6Fill.prog?ai6Fill.prog:null;
  const missCount=summary.qs.filter(q=>typeof ai6NeedsAnswer==='function'&&ai6NeedsAnswer(q)).length;
  const emptyCount=summary.qs.filter(q=>typeof ai6EmptyPassCandidate==='function'&&ai6EmptyPassCandidate(q)).length;
  body=file+`<div class="im6-dashboardhero"><div><small>本次整理</small><strong>${summary.total}<em>道题</em></strong><p>${summary.ready} 道结构与参考答案完整</p></div><div class="im6-donut" style="--ratio:${ratio*3.6}deg"><b>${ratio}<small>%</small></b><span>准备就绪</span></div></div><div class="im6-report"><div class="row between"><b>题型分布</b>${im6Button('audit:0','按需抽查','quiet')}</div>${Object.entries(IM6_TYPE_NAMES).map(([k,name])=>`<div class="im6-barrow"><span>${name}</span><div><i style="width:${summary.counts[k]*100/max}%"></i></div><b>${summary.counts[k]}</b></div>`).join('')}</div><div class="im6-facts"><div><b>${summary.images}</b><span>张图片已关联</span></div><div><b>${Object.values(summary.counts).filter(Boolean).length}</b><span>种题型</span></div><div><b>${summary.pending}</b><span>项待处理</span></div></div>${s.aiWarn?`<div class="demo-note">${hEsc(s.aiWarn)}</div>`:''}${summary.pending?`<div class="demo-note">缺答案、配图待处理或格式不完整的内容保留在草稿，正常题可先整批导入。AI 生成的答案仅供参考，请核实后再入库。</div>`:''}${fillProg?`<div class="ai-prog"><div class="ai-prog-top"><b>已生成/返回 ${fillProg.parsed} / ${fillProg.total} 题</b><span class="ai-prog-badge${fillProg.issues?' warn':''}">异常 ${fillProg.issues} 项</span></div><div class="ai-prog-track"><i style="width:${fillProg.percent}%"></i></div><div class="ai-prog-foot"><span>${hEsc(fillProg.hint||fillProg.label||'')}</span><span>${fillProg.percent}%</span></div></div>${im6Button('cancelFill','取消本次补答案','outline')}`:''}<div class="flow-actions">${im6Button('approve',`一键批准 ${summary.ready} 题并导入`,'primary')}${summary.pending&&missCount?im6Button('aiFill',`AI 补齐缺失答案（${missCount} 题）`,fillBusy?'secondary disabled':'secondary'):''}${summary.pending&&emptyCount?im6Button('passEmpty',`空答案通过（${emptyCount} 题）`,fillBusy?'secondary disabled':'secondary'):''}${summary.pending?im6Button('issues:0',`只处理 ${summary.pending} 项例外`,'quiet'):''}${im6Button('source','查看来源资料','quiet')}</div>`;
 }else if(step==='complete')body=`<div class="im6-complete"><span>✓</span><h2>${s.lastImported} 道题已入库</h2><p>现在可以开始练习，或继续整理剩余内容。</p></div>${file}<div class="card"><p>待处理草稿 ${summary.pending} 题，已在本机保存。</p></div><div class="stack im6-caption">${im6Button('practice','开始练习','primary')}${summary.total?im6Button('resumeDraft','继续处理草稿'):''}${im6Button('backup','保存完整数据包')}${im6Button('new','再导入一份资料','quiet')}</div>`;
 return `<div class="v5-page im6-page">${head}${body}</div>`;
}
function im6ShowSource(){
 const s=importCtx,images=s.sourceAssetIds.filter(id=>app.assets[id]?.role==='image');
 openSheet('原文与保留附件',`${s.sourceAssetIds.some(id=>app.assets[id]?.mime==='application/pdf')?im6Button('downloadSource','保存原始 PDF','secondary'):''}${images.slice(0,3).map(id=>`<img class="question-image" alt="${hEsc(app.assets[id].name)}" src="${assetUrl(id)}"><p class="muted">${hEsc(app.assets[id].name)}</p>`).join('')}${images.length>3?'<p class="muted">仅预览前 3 张，全部原页会保留在题库附件和完整数据包中。</p>':''}<pre class="im6-source">${hEsc(s.raw||'已保存草稿可在题目详情查看内容和配图，原文件的文字不再保留在页面内存。')}</pre>`);
}
function im6Audit(page=0,issues=false){
 const qs=im6Questions().filter(q=>!issues||!im6QuestionReady(q)),start=Math.max(0,page)*5,subset=qs.slice(start,start+5);const title=issues?'待处理内容':'抽查题目';
 openSheet(title,`<p class="muted">每次显示 5 题。全部批准是可选的批量操作，不要求逐题勾选。</p><div class="stack im6-caption">${subset.map(q=>`<div class="card"><div class="row between">${hTag(IM6_TYPE_NAMES[q.type])}<small>${im6QuestionReady(q)?'可入库':q.figurePending===true?'配图待处理':'待补答案或修正'}</small></div><p>${hRich(String(q.stem||'').length>180?String(q.stem||'').slice(0,180):String(q.stem||''))}</p>${im6Button('detail:'+q.id,'查看答案与图片','quiet')}${im6Button('edit:'+q.id,'编辑题目','outline')}</div>`).join('')||hEmpty('没有待处理内容','所有候选都已准备好，可以返回批量批准。')}</div><div class="row between im6-caption">${page?im6Button((issues?'issues:':'audit:')+(page-1),'上一组','outline'):'<span></span>'}${start+5<qs.length?im6Button((issues?'issues:':'audit:')+(page+1),'下一组','outline'):''}</div>`);
}
function im6FigureQuestion(stem){return IM6_FIGURE_RE.test(String(stem||''))}
function im6AutoFigure(s,r,pageHint){
 const stemN=im6NormTxt(r.stem);if(!stemN||!s.pageFigures)return null;
 const texts=s.pageTexts||[];
 const page=texts.find(p=>im6NormTxt(p.text).includes(stemN.slice(0,24)))||texts.find(p=>stemN.length>=8&&im6NormTxt(p.text).includes(stemN.slice(0,12)));
 const pageNum=page?page.page:(pageHint!=null&&pageHint!==''?Number(pageHint):0);
 if(!pageNum)return null;
 const figs=s.pageFigures[pageNum];if(!figs||!figs.length)return null;
 let chosen=null;
 if(!page){
  // 扫描页没有文字可匹配题段：取该页最大图形，且需相对其它候选明显更大才自动配图
  const pool=figs.slice().sort((a,b)=>(b.rect[2]*b.rect[3])-(a.rect[2]*a.rect[3]));
  const a0=pool[0].rect[2]*pool[0].rect[3],a1=pool[1]?pool[1].rect[2]*pool[1].rect[3]:0;
  if(pool.length===1||a0>a1*2.2)chosen=pool[0];
 }else{
  const bands=(s.pageBands||{})[page.page]||[];const key=stemN.slice(0,14);
  const band=bands.find(b=>b.text.includes(key)||key.includes(b.text.slice(0,14)))||(bands.length===1?bands[0]:null);
  let pool=figs;
  if(band){
   const inBand=figs.filter(f=>{const cy=f.rect[1]+f.rect[3]/2;return cy>=band.y0-0.02&&cy<=band.y1+0.02});
   if(inBand.length)pool=inBand;
   else if(bands.length>1)return null; // 一页多题时，图形不在本题题段内就不强行挂图
  }
  chosen=pool[0];
  if(band&&pool.length>1){const bc=(band.y0+band.y1)/2;chosen=pool.slice().sort((a,b)=>Math.abs(a.rect[1]+a.rect[3]/2-bc)-Math.abs(b.rect[1]+b.rect[3]/2-bc))[0]}
 }
 if(!chosen)return null;
 s.figureAssetCache=s.figureAssetCache||{};
 const ck=pageNum+':'+chosen.rect.join(',');
 if(!s.figureAssetCache[ck]){const ids=registerAssets([{name:'第 '+pageNum+' 页配图',dataUrl:chosen.url,role:'image'}]);s.figureAssetCache[ck]=ids[0]}
 return s.figureAssetCache[ck];
}
function im6MapQuestions(records){
 const s=importCtx;const pageAssetIds=new Set((s.pageAssets||[]).filter(p=>p.page!=null).map(p=>p.id));return records.map((r,i)=>{
 let imageIds=(r.imageIds||[]).map(id=>app.assets[id]?id:s.imageAliases[id]).filter(Boolean);
 if(r.image&&/^data:image\//.test(r.image))imageIds.push(...registerAssets([{name:'题目附图',dataUrl:r.image,role:'image'}]));
 if(!im6FigureQuestion(r.stem))imageIds=imageIds.filter(id=>!pageAssetIds.has(id));
 imageIds=[...new Set(imageIds)];
 let figurePending=false;
 if(im6FigureQuestion(r.stem)&&!imageIds.length){
  const fid=im6AutoFigure(s,r);
  if(fid)imageIds.push(fid);
  else if(s.kind==='pdf'||r.aiFigurePending===true)figurePending=true;
 }
 const q={id:uid('q'),bankId:'',type:r.type,stem:r.stem,options:Array.from(r.options||[],(x)=>{const s=im6CleanText(x==null?'':String(x));return s.length>9000?s.slice(0,9000):s}),answer:r.answer??null,analysis:r.analysis||'',chapter:r.chapter||'全部章节',tags:[...(r.tags||[])],imageIds,figurePending,ready:false,revision:1};if(r.emptyAccepted===true&&(q.type==='short'||q.type==='essay'))q.emptyAccepted=true;q.ready=im6QuestionReady(q);if(!q.ready&&['single','multiple','judge','fill'].includes(q.type)){if(q.type==='single'&&(!Number.isInteger(q.answer)||q.answer<0||q.answer>=q.options.length))q.answer=null;if(q.type==='multiple'&&(!Array.isArray(q.answer)||q.answer.some(x=>!Number.isInteger(x)||x<0||x>=q.options.length)))q.answer=null;}const out=v6Question(q,new Set(Object.keys(app.assets)),{draft:true});if(figurePending)out.figurePending=true;else delete out.figurePending;out.pendingReason=figurePending?'需要配图：自动裁剪未完成，请手动补充或确认无需配图':out.ready?'':'参考答案缺失或选项与答案不匹配';return out;
 });
}
function im6SetResults(records){
 if(!Array.isArray(records)||!records.length||records.length>500)throw Error('一次需要 1 至 500 道候选题');
 const s=importCtx,seen={},qs=[];let duplicateCount=0;
 for(const r of records){const q=im6MapQuestions([r])[0],fp=im6Fingerprint(q);if(fp&&seen[fp]){duplicateCount++;continue}if(fp)seen[fp]=true;qs.push(q);}
 if(!qs.length)throw Error('没有可用的候选题');
 const d={id:s.draftId||uid('draft'),fileName:s.fileName,sourceAssetIds:[...s.sourceAssetIds],questions:qs,duplicateCount,createdAt:Date.now()};const i=app.drafts.findIndex(x=>x.id===d.id);if(i<0)app.drafts.push(d);else app.drafts[i]=d;s.draftId=d.id;s.step='summary';s.error='';s.duplicateCount=duplicateCount;markChanged();renderApp();
 const noAns=qs.filter(q=>(q.type==='short'||q.type==='essay')&&!im6QuestionReady(q)&&q.figurePending!==true&&!String(q.answer??'').trim());
 if(noAns.length){
  openSheet('有 '+noAns.length+' 道简答或大题没有答案',`<div class="card soft"><b>怎么处理这些题？</b><p>参考答案空着会被当成待处理留在草稿。可以进入题目目录逐题手动编辑，或一键把它们的答案设为空，直接通过并参与入库。</p></div>${duplicateCount?`<p class="muted body-note">另外已自动去除 ${duplicateCount} 道重复题。</p>`:''}<div class="sheet-btn-row">${im6Button('fixNoAnswer','手动编辑','secondary')}${im6Button('passNoAnswer','一键通过','primary')}</div>`);
 }
 if(duplicateCount&&!noAns.length)showToast('已自动去除 '+duplicateCount+' 道重复题');
}
function im6FixNoAnswer(){const s=importCtx;if(!s.draftId){closeSheet();renderApp();return}closeSheet();questionListState={bankId:null,draftId:s.draftId,type:'all',issue:'all',search:'',page:0};navigate('questions',{draftId:s.draftId},{force:true});}
function im6PassEmptyDraft(d){if(!d)return 0;let count=0;for(const q of d.questions){if((typeof ai6EmptyPassCandidate==='function'?ai6EmptyPassCandidate(q):((q.type==='short'||q.type==='essay')&&!im6QuestionReady(q)&&q.figurePending!==true&&!String(q.answer??'').trim()))){q.answer='';q.emptyAccepted=true;q.ready=im6QuestionReady(q);q.pendingReason='';count++}}if(count){markChanged();if(typeof flushData==='function')flushData()}return count;}
function im6PassEmptyAnswers(){closeSheet();const d=im6Draft();if(!d){renderApp();return}const count=im6PassEmptyDraft(d);importCtx.step='summary';importCtx.error='';renderApp();showToast(count?'已把 '+count+' 道题按空答案通过':'没有需要通过的题');}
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
 cancelImportWork();const token=im6Generation,s={step:'reading',fileName:file.name,method:'local',raw:'',kind:'',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,scanPages:[],visionTotal:0,pageFigures:{},pageBands:{},figureAssetCache:{},simulation:false,lastBankId:'',lastImported:0,error:''};importCtx=s;renderApp();
 try{const result=await im6ReadRealFile(file);if(token!==im6Generation||importCtx!==s)return;const images=result.kind==='pdf'?(result.pageImages||[]).map(p=>({id:'img'+p.page,name:'PDF 第 '+p.page+' 页原图',url:p.url,page:p.page})):result.images||[];
  const ids=registerAssets(images.map(x=>({name:x.name||'文档图片',dataUrl:x.url,role:'image',page:x.page})));images.forEach((x,i)=>{x.assetId=ids[i];s.imageAliases[x.id]=ids[i]});s.sourceAssetIds.push(...ids);s.pageAssets=images.map((x,i)=>({id:ids[i],page:x.page}));
  if(result.sourceDocument)s.sourceAssetIds.push(...registerAssets([{name:file.name,mime:'application/pdf',dataUrl:result.sourceDocument,role:'source'}]));
  Object.assign(s,{raw:result.raw||'',kind:result.kind,pages:result.pages||0,scanned:!!result.scanned,scanPages:result.scanPages||[],visionTotal:result.visionTotal||0,pageTexts:result.pageTexts||[],pageFigures:result.pageFigures||{},pageBands:result.pageBands||{},figureAssetCache:{},step:'selected'});markChanged();renderApp();
 }catch(e){if(token!==im6Generation||importCtx!==s)return;s.step='failed';s.error=e.message||'文件无法读取';renderApp();}
}
function initImportInput(){const input=document.getElementById('importInput');if(!input||input.dataset.bound)return;input.dataset.bound='1';input.onchange=e=>{const f=e.target.files?.[0];if(f)im6ChooseFile(f)};}
function im6Example(){cancelImportWork();importCtx={step:'selected',source:'example',fileName:'六种题型与配图 · 示例.json',method:'local',raw:JSON.stringify({questions:questionSamples.slice(0,6)},null,2),kind:'json',draftId:'',sourceAssetIds:[],imageAliases:{},pageAssets:[],pages:0,scanned:false,simulation:true,lastBankId:'',lastImported:0,error:''};renderApp();}
function im6Template(){const text='1. [单选题] 2 + 2 等于多少？\nA. 3\nB. 4\n答案：B\n解析：按照加法计算。\n章节：第一章\n\n2. [多选题] 下列哪些是偶数？\nA. 2\nB. 3\nC. 4\n答案：AC\n\n3. [判断题] 普通队列先进先出。\n答案：正确\n\n4. [填空题] IPv4 长 ____ 位。\n答案：32\n\n5. [简答题] 简述进程与线程的区别。\n答案：进程分配资源，线程负责执行与调度。\n\n6. [综合大题] （1）说明速度变化。（2）说明位移估算方法。\n答案：（1）速度增加。（2）计算图像与时间轴围成的面积。';openSheet('标准模板与格式',`<p class="muted">六种题型可以混合。按「题号. [题型] 题干」、选项、答案、解析、章节填写。Word 普通段落也可沿用，文档内嵌的图片会按所在位置自动挂到对应题目；Excel 使用题型、题干、A–H、答案、解析、章节列，锚定在某行的浮动图片会自动挂到该行题目（也可在「图片」列写 img1 引用）。JSON 可在 assets 中附带图片 dataURL。</p><pre class="im6-source">${hEsc(text)}</pre>${im6Button('downloadTemplate','下载 Markdown 模板','primary')}`);return text;}
function im6Download(name,data,type='application/json'){const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(new Blob([data],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);}
function importAction(action){
 if(!action.startsWith('im:'))return false;const [,cmd,value]=action.split(':');
 if(cmd==='pick'){const input=document.getElementById('importInput');input.value='';input.click();return true;}
 if(cmd==='wechat'){openSheet('从微信聊天选择文件',`<div class="demo-note">浏览器原型不能读取微信聊天。正式小程序会调用系统文件选择器。</div>${im6Button('example','选择示例资料继续','primary')}${im6Button('pick','改从本地选择真实文件','secondary')}`);return true;}
 if(cmd==='example'){closeSheet();im6Example();return true;}
 if(cmd==='new'){startImport();return true;}
 if(cmd==='parseLocal'){const s=importCtx;s.method='local';try{const rawText=String(s.raw||'').trim();if(!rawText){if(s.kind==='image')throw Error('这张图片没有可提取的文字，请点「用 AI 识别图片并整理」');if(s.kind==='pdf')throw Error('这份 PDF 没有可提取的文字（可能是扫描件），无法按标准模板在本机解析，请点「用 AI 识别图片并整理」');throw Error('这份资料没有可提取的文字，请重新选择资料或改用 AI 整理');}s.scanned=false;s.step='working';renderApp();im6RegisterJsonAssets(s,rawText);const recs=im6ParseStandard(s.raw);if(s._jsonAssetMap)for(const r of recs){if(Array.isArray(r.imageIds))r.imageIds=r.imageIds.map(id=>s._jsonAssetMap[id]||id);if(Array.isArray(r.mappedImageIds))r.mappedImageIds=r.mappedImageIds.map(id=>s._jsonAssetMap[id]||id)}im6SetResults(recs);}catch(e){s.step='failed';s.error=e.message;renderApp()}return true;}
 if(cmd==='parseAI'){if(typeof beginAIImport==='function')beginAIImport();return true;}
 if(cmd==='fixNoAnswer'){im6FixNoAnswer();return true;}
 if(cmd==='passNoAnswer'){im6PassEmptyAnswers();return true;}
 if(cmd==='passEmpty'){im6PassEmptyAnswers();return true;}
 if(cmd==='aiFill'){const d=im6Draft();if(d&&typeof ai6FillDraft==='function')ai6FillDraft(d,'import');return true;}
 if(cmd==='cancelFill'){if(typeof ai6CancelFill==='function')ai6CancelFill();return true;}
 if(cmd==='cancel'){cancelImportWork();if(typeof ai6Progress!=='undefined')ai6Progress=null;importCtx.step='selected';renderApp();return true;}
 if(cmd==='source'){im6ShowSource();return true;}
 if(cmd==='downloadSource'){const id=importCtx.sourceAssetIds.find(id=>app.assets[id]?.mime==='application/pdf');if(id){const a=document.createElement('a');a.download=importCtx.fileName;a.href=assetUrl(id);a.click()}return true;}
 if(cmd==='audit'){im6Audit(Number(value)||0,false);return true;}
 if(cmd==='issues'){const d=im6Draft();if(!d){showToast('这份草稿已不存在');return true}closeSheet();questionListState={bankId:null,draftId:d.id,type:'all',issue:'all',search:'',page:0};navigate('questions',{draftId:d.id},{force:true});return true;}
 if(cmd==='detail'){const q=im6Questions().find(q=>q.id===value);if(q)openSheet('候选题详情',renderQuestionDetail(questionView(q)));return true;}
 if(cmd==='edit'){if(typeof openEditor==='function'){closeSheet();openEditor(value,{draftId:importCtx.draftId});}return true;}
 if(cmd==='approve'){im6Approve();return true;}
 if(cmd==='newbank'){im6Commit();return true;}
 if(cmd==='appendPreview'){im6AppendPreview();return true;}
 if(cmd==='append'){im6Commit(value);return true;}
 if(cmd==='practice'){if(typeof startStudy==='function')startStudy(importCtx.lastBankId,'daily');return true;}
 if(cmd==='backup'){navigate('backup');return true;}
 if(cmd==='resumeDraft'){const d=im6Draft();if(!d){showToast('这份草稿已不存在');return true}questionListState={bankId:null,draftId:d.id,type:'all',issue:'all',search:'',page:0};navigate('questions',{draftId:d.id},{force:true});return true;}
 if(cmd==='templates'){templateAction('guide');return true;}
 if(cmd==='downloadTemplate'){const text=im6Template();im6Download('不挂刷题-混合题型模板.md',text,'text/markdown;charset=utf-8');return true;}
 return true;
}
