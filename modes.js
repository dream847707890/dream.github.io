/* ==========================================================
   GPT All · 老师模式 / 学生模式
   老师：按年级册次课次与面数生成 HTML 过关清单，可反复指定修改、编辑源码、下载打印
   学生：摄像头拍照上传作业，多模态模型批改，卷子自动提分 + 每日检查记录
   依赖 app.js 的 $ / esc / toast / send / callModel / routeOf / byId / miniAsk / extractHtml / downloadBlob / TASKS / renderTasks / attachments / renderAttach
   ========================================================== */
'use strict';
const MODES={
  teacherHtml:'', teacherMeta:null, shots:[], stream:null,
  get(k,d){ return LS.get('modes_'+k,d); }, set(k,v){ LS.set('modes_'+k,v); }
};
function modeOpen(title){ $('modeTitle').textContent=title; $('modeOverlay').classList.add('show'); }
function modeClose(){ $('modeOverlay').classList.remove('show');
  if(MODE_CAM){ try{ MODE_CAM.getTracks().forEach(t=>t.stop()); }catch(_){ } MODE_CAM=null; }
  const v=$('camVideo'); if(v) v.srcObject=null; }
let MODE_CAM=null;

/* ================= 老师模式 ================= */
const T_SUBJECTS=['语文','数学','英语','物理','化学','生物','历史','地理','道德与法治','科学','信息技术','通用'];
function teacherView(){
  const last=MODES.get('teacherForm',{});
  $('modeBody').innerHTML=
    '<h3>✎ 老师模式 · 过关清单生成</h3>'+
    '<p class="compare-tip">说清楚年级、册次、第几课与要几面，AI 会生成对应内容与版式的过关清单；生成后直接说「把第二部分改成…」就能改，也能自己编辑源码、下载或打印成 PDF。</p>'+
    '<div class="mode-form">'+
      '<div class="mf-row"><label>年级 / 册次</label><input id="tfGrade" placeholder="例如：七年级下册" value="'+esc(last.grade||'七年级下册')+'"></div>'+
      '<div class="mf-row"><label>科目</label><select id="tfSubject">'+T_SUBJECTS.map(x=>'<option'+(x===(last.subject||'语文')?' selected':'')+'>'+x+'</option>').join('')+'</select></div>'+
      '<div class="mf-row"><label>课次 / 课题</label><input id="tfLesson" placeholder="例如：第 22 课 / 《xxx》" value="'+esc(last.lesson||'第 22 课')+'"></div>'+
      '<div class="mf-row"><label>清单类型</label><select id="tfKind">'+['过关清单','知识点清单','课前导学案','随堂练习卷','单元复习提纲','默写/背诵清单'].map(x=>'<option'+(x===(last.kind||'过关清单')?' selected':'')+'>'+x+'</option>').join('')+'</select></div>'+
      '<div class="mf-row"><label>面数</label><select id="tfFaces">'+[1,2,4,6,8].map(x=>'<option value="'+x+'"'+((last.faces||4)===x?' selected':'')+'>'+x+' 面（'+x+' 页 A4）</option>').join('')+'</select></div>'+
      '<div class="mf-row"><label>具体要求</label><input id="tfExtra" placeholder="选填：重点字词、题型、难度、是否含答案" value="'+esc(last.extra||'')+'"></div>'+
      '<div class="free-actions"><button class="btn primary" id="tfGo">生成清单</button><button class="btn" id="tfReset">重新填</button><span id="tfState"></span></div>'+
    '</div>'+
    '<div id="tfResult" class="mode-result"></div>';
  $('tfGo').onclick=()=>teacherGen(null);
  $('tfReset').onclick=()=>{ MODES.teacherHtml=''; MODES.set('teacherForm',{}); teacherView(); };
  if(MODES.teacherHtml) teacherRender();
}
function teacherForm(){
  const f={grade:$('tfGrade').value.trim()||'七年级下册',subject:$('tfSubject').value,
    lesson:$('tfLesson').value.trim()||'第 22 课',kind:$('tfKind').value,
    faces:+$('tfFaces').value||4,extra:$('tfExtra').value.trim()};
  MODES.set('teacherForm',f); return f;
}
function teacherPrompt(f,modify,html){
  if(modify) return '这是当前清单的完整 HTML：\n```html\n'+html+'\n```\n\n请按下面这条修改要求改：'+modify+
    '\n\n要求：保持原有风格与面数（共 '+f.faces+' 面），只改该改的地方，输出修改后的**完整** HTML 文件，只输出一个 ```html 代码块，必须以 <!DOCTYPE html> 开头，包含 <style> 与分页结构。';
  return '你是资深'+f.subject+'教师，请为「'+f.grade+' · '+f.lesson+'」制作一份'+f.kind+'，共 '+f.faces+' 面（每面一页 A4）。\n'+
    '要求：\n1. 内容必须紧扣该年级该册次该课次的知识要点，结构为：课题与学习目标、必背/必会清单（可勾选方框）、分层过关题（基础/提升/拓展）、易错提醒、自评与教师评价栏；答案与评分标准可放在最后一面。\n'+
    '2. 输出一个可直接打印的单文件 HTML：以 <!DOCTYPE html> 开头，含 <style>，用 .page 定义 A4 分页（@page{size:A4;margin:14mm}、@media print），共恰好 '+f.faces+' 个 <section class="page">，每面页脚写「第 X 面 / 共 '+f.faces+' 面 · '+f.grade+' '+f.lesson+'」。\n'+
    '3. 排版清爽：标题、表格、勾选框 □、横线填空、页眉科目与课次；字号适合打印，不要外部资源、不要 JS 弹窗。\n'+
    (f.extra?'4. 额外要求：'+f.extra+'\n':'')+
    '只输出一个 ```html 代码块，不要解释文字。';
}
/* 更宽容地取出 AI 返回的完整 HTML（代码块未闭合也能识别） */
function modeHtml(out){
  const c=extractHtml(out); if(c) return c;
  let t=String(out||'').replace(/^```(?:html|HTML)?\s*/,'').replace(/```\s*$/,'').trim();
  const low=t.toLowerCase(), i=low.indexOf('<!doctype html'), j=low.indexOf('<html');
  const k=i>=0?i:j; if(k>0) t=t.slice(k);
  return /^\s*(<!doctype|<html)/i.test(t)&&t.length>120?t:null;
}
async function teacherGen(modify){
  const f=MODES.teacherMeta||teacherForm();
  const q=teacherPrompt(f,modify,MODES.teacherHtml);
  const st=$('tfState'); if(st) st.textContent=modify?'AI 正在按你的要求修改…':'AI 正在生成 '+f.faces+' 面清单…';
  let out=''; const box=$('tfResult');
  if(!box) return;
  box.innerHTML='<div class="mode-stream" id="tfStream">正在生成…</div>';
  try{
    await miniAsk(q,d=>{ out+=d; const e=$('tfStream'); if(e){ e.textContent='已生成 '+out.length+' 字符…'; e.scrollTop=e.scrollHeight; } },
      '你是教材编辑与'+f.subject+'学科教师，只输出完整 HTML 文件，不要解释。');
    let html=modeHtml(out);
    if(!html){
      /* 模型没给出完整 HTML（常见于免费通道输出截断）：保留现有清单，把原文展示出来供重试 */
      box.innerHTML='<div class="honest">AI 这次没有返回完整 HTML（免费共享通道可能限流或把输出截断了）。'+
        (MODES.teacherHtml?'已保留当前清单；':'')+'下面是它返回的内容，可直接点「生成清单」重试，或在设置里换条通道。</div>'+
        '<div class="mode-stream">'+esc(out.slice(0,8000))+'</div>';
      if(st) st.textContent='未得到完整 HTML，可重试';
      return;
    }
    MODES.teacherHtml=html; MODES.teacherMeta=f; MODES.set('teacherHtml',html); MODES.set('teacherMeta',f);
    teacherRender(); if(st) st.textContent='✓ 已生成 '+f.faces+' 面，可继续让它修改';
    attLog('teacher-generate',f.grade+f.lesson+'-'+f.kind,html.length);
  }catch(e){ box.innerHTML='<div class="honest">生成失败：'+esc((e&&e.message)||e)+'</div>'; if(st) st.textContent=''; }
}
function teacherRender(){
  const f=MODES.teacherMeta||{}, box=$('tfResult'); if(!box) return;
  box.innerHTML='<div class="ext-sub">清单预览 · '+esc(f.grade||'')+' '+esc(f.lesson||'')+' · '+esc(f.kind||'')+' · '+(f.faces||4)+' 面</div>'+
    '<div class="mode-toolbar"><button class="btn" id="trPrint">打印 / 存为 PDF</button><button class="btn" id="trDl">下载 HTML</button>'+
    '<button class="btn" id="trEdit">编辑源码</button><button class="btn" id="trChat">发到主聊天</button></div>'+
    '<iframe class="mode-frame" id="trFrame" sandbox="allow-scripts allow-modals" srcdoc="'+esc(MODES.teacherHtml)+'"></iframe>'+
    '<div class="mode-modify"><b>要改哪里，直接说</b><div class="mf-inline"><input id="trMod" placeholder="例如：把第二面的基础题换成 5 道选择题；加大行距；答案单独放到第四面">'+
    '<button class="btn primary" id="trModGo">让 AI 修改</button></div><span id="trModState"></span></div>'+
    '<div id="trEditor" class="mode-editor" style="display:none"><textarea id="trCode" spellcheck="false"></textarea>'+
    '<div class="free-actions"><button class="btn primary" id="trCodeSave">应用源码</button></div></div>';
  $('trPrint').onclick=()=>{
    const w=window.open('','_blank'); if(!w){ toast('浏览器拦截了打印窗口'); return; }
    w.document.write(MODES.teacherHtml); w.document.close();
    setTimeout(()=>{ try{ w.focus(); w.print(); }catch(_){ } },500);
  };
  $('trDl').onclick=()=>{ downloadBlob(new Blob([MODES.teacherHtml],{type:'text/html;charset=utf-8'}),
    (f.grade||'清单')+'-'+(f.lesson||'')+'-'+(f.kind||'过关清单')+'.html'); toast('清单已下载'); };
  $('trEdit').onclick=()=>{ const e=$('trEditor'); e.style.display=e.style.display==='none'?'block':'none'; $('trCode').value=MODES.teacherHtml; };
  $('trCodeSave').onclick=()=>{ MODES.teacherHtml=$('trCode').value; MODES.set('teacherHtml',MODES.teacherHtml); teacherRender(); toast('源码已应用'); };
  $('trChat').onclick=()=>{ modeClose(); $('input').value='我已生成一份'+(f.grade||'')+' '+(f.lesson||'')+'的'+(f.kind||'过关清单')+'，请帮我核对知识点是否准确、是否有遗漏，并给出修改建议。'; $('input').focus(); };
  $('trModGo').onclick=()=>{ const v=$('trMod').value.trim(); if(!v){ toast('先说清楚要改哪里'); return; }
    $('trModState').textContent='AI 正在修改…'; teacherGen(v).then(()=>{ $('trModState')&&($('trModState').textContent=''); }); };
}

/* ================= 学生模式 ================= */
function checkinAdd(){
  const d=new Date().toISOString().slice(0,10), all=MODES.get('checkin',{});
  all[d]=(all[d]||0)+1; MODES.set('checkin',all); return all;
}
function studentView(){
  const c=MODES.get('checkin',{}), today=new Date().toISOString().slice(0,10);
  $('modeBody').innerHTML='<h3>◎ 学生模式 · 每日作业检查</h3>'+
    '<p class="compare-tip">点「打开摄像头」会出现拍照画面，拍下作业/卷子后提交，AI 会逐题批改、指出错因；如果是卷子会给出得分与总分。也可以直接从相册/文件选图。</p>'+
    '<div class="mode-checkin">今日已检查 <b>'+(c[today]||0)+'</b> 次作业 · 累计 <b>'+Object.values(c).reduce((a,b)=>a+b,0)+'</b> 次</div>'+
    '<div class="cam-box"><video id="camVideo" playsinline muted autoplay></video><canvas id="camCanvas" hidden></canvas>'+
      '<div class="cam-actions"><button class="btn primary" id="camOpen">打开摄像头</button><button class="btn" id="camShot" disabled>拍照</button>'+
      '<button class="btn" id="camFile">从文件选图</button><input type="file" id="camInput" accept="image/*" multiple hidden>'+
      '<button class="btn" id="camClear">清空照片</button><span id="camState"></span></div></div>'+
    '<div id="camShots" class="cam-shots"></div>'+
    '<div class="mf-row"><label>补充说明</label><input id="stNote" placeholder="选填：这是数学卷子满分 100 / 只批改第 3 题 / 按七年级标准"></div>'+
    '<div class="free-actions"><button class="btn primary" id="stGrade">提交批改并打分</button><button class="btn" id="stToChat">把照片发到主聊天</button></div>'+
    '<div id="stResult" class="mode-result"></div>';
  $('camOpen').onclick=camStart;
  $('camShot').onclick=camShot;
  $('camFile').onclick=()=>$('camInput').click();
  $('camInput').onchange=e=>{ [...e.target.files].forEach(f=>{ const r=new FileReader(); r.onload=()=>{ MODES.shots.push(r.result); renderShots(); attLog('student-photo',f.name,f.size); }; r.readAsDataURL(f); }); e.target.value=''; };
  $('camClear').onclick=()=>{ MODES.shots=[]; renderShots(); };
  $('stGrade').onclick=gradeWork;
  $('stToChat').onclick=()=>{ if(!MODES.shots.length){ toast('先拍照或选图'); return; }
    MODES.shots.forEach((u,i)=>attachments.push({name:'作业照片 '+(i+1),data:u})); renderAttach(); modeClose();
    $('input').value='请批改我上传的作业照片：逐题判断对错、给出正确解法与错因；如果是卷子，请给出得分与总分。'; $('input').focus(); toast('照片已加入附件，发送即可批改'); };
  renderShots();
}
async function camStart(){
  try{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia) throw new Error('当前环境不支持摄像头（需 HTTPS 或本机打开，并允许权限）');
    MODE_CAM=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
    $('camVideo').srcObject=MODE_CAM; await $('camVideo').play();
    $('camShot').disabled=false; $('camState').textContent='✓ 摄像头已打开，对准作业点「拍照」';
  }catch(e){ $('camState').textContent='摄像头不可用：'+((e&&e.message)||e)+'（可用「从文件选图」）'; }
}
function camShot(){
  const v=$('camVideo'), cv=$('camCanvas');
  if(!v.videoWidth){ $('camState').textContent='画面还没准备好，稍等一下'; return; }
  cv.width=Math.min(1280,v.videoWidth); cv.height=Math.round(cv.width*v.videoHeight/v.videoWidth);
  cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);
  MODES.shots.push(cv.toDataURL('image/jpeg',0.86)); renderShots(); attLog('student-capture','摄像头拍照',cv.toDataURL('image/jpeg',0.3).length);
  $('camState').textContent='✓ 已拍 '+MODES.shots.length+' 张';
}
function renderShots(){
  const b=$('camShots'); if(!b) return;
  b.innerHTML=MODES.shots.length?MODES.shots.map((u,i)=>'<div class="shot"><img src="'+u+'"><button data-rs="'+i+'">×</button></div>').join(''):
    '<div class="mail-empty">还没有照片。打开摄像头拍照，或从文件选图（可多选，支持多页作业）。</div>';
  b.querySelectorAll('[data-rs]').forEach(x=>x.onclick=()=>{ MODES.shots.splice(+x.dataset.rs,1); renderShots(); });
}
function gradeScore(text){
  const pats=[/(?:总分|得分|成绩|最终得分|本次得分)[^\d]{0,8}(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+))?/,
              /(\d+(?:\.\d+)?)\s*\/\s*(\d+)\s*分/, /得分率[^\d]{0,6}(\d+(?:\.\d+)?)\s*%/];
  for(const p of pats){ const m=String(text).match(p); if(m) return {score:m[1],full:m[2]||''}; }
  return null;
}
const OCR_BASE=location.protocol==='file:'?'https://a067473a40711b7b9.app.workbuddy.host':'';
let OCR_WORKER=null;
async function ensureOcr(){
  if(window.Tesseract) return true;
  await new Promise((res,rej)=>{ const sc=document.createElement('script');
    sc.src=OCR_BASE+'/vendor/ocr/tesseract.min.js'; sc.onload=res;
    sc.onerror=()=>rej(new Error('识别引擎加载失败')); document.head.appendChild(sc); });
  return !!window.Tesseract;
}
async function ocrShot(dataUrl,onProg){
  if(!await ensureOcr()) throw new Error('识别引擎不可用');
  if(!OCR_WORKER){
    OCR_WORKER=await Tesseract.createWorker('chi_sim',1,{
      workerPath:OCR_BASE+'/vendor/ocr/worker.min.js',
      corePath:OCR_BASE+'/vendor/ocr/tesseract-core-simd-lstm.wasm.js',
      langPath:OCR_BASE+'/vendor/ocr/',gzip:true,
      logger:m=>{ if(m.status==='recognizing text'&&onProg) onProg(m.progress); }
    });
  }
  const {data}=await OCR_WORKER.recognize(dataUrl);
  return data&&data.text?data.text:'';
}
async function gradeWork(){
  if(!MODES.shots.length){ toast('先拍照或选图'); return; }
  const note=$('stNote').value.trim(), box=$('stResult');
  box.innerHTML='<div class="ext-sub">第 1 步 · 在本机识别照片文字（不上传照片）</div>'+
    '<div class="mode-stream" id="stStream">正在准备本地识别引擎…</div>';
  let ocr='';
  try{
    for(let i=0;i<MODES.shots.length;i++){
      const e=$('stStream');
      if(e) e.textContent='正在用本机 OCR 识别第 '+(i+1)+' / '+MODES.shots.length+' 张照片（首次需加载约 5MB 识别引擎与中文数据）…';
      const t=await ocrShot(MODES.shots[i],p=>{ const el=$('stStream'); if(el) el.textContent='正在识别照片 '+(i+1)+' · '+Math.round(p*100)+'%…'; });
      ocr+='\n--- 第 '+(i+1)+' 张照片（本机识别文字）---\n'+t;
    }
  }catch(e){
    box.innerHTML='<div class="ext-sub">本机识别</div><div class="honest">自动识别不可用：'+esc((e&&e.message)||e)+
      '。可以手动把作业/卷子的题目与作答粘贴到下面，AI 一样会逐题批改并打分；也可以点「把照片发到主聊天」把原图交给支持看图的模型。</div>'+
      '<div class="mode-editor"><textarea id="stManual" placeholder="把题目和你的作答粘贴在这里…"></textarea>'+
      '<div class="free-actions"><button class="btn primary" id="stManualGo">用这些文字批改</button></div></div>';
    $('stManualGo').onclick=()=>{ const t=$('stManual').value.trim(); if(!t){ toast('先粘贴文字'); return; } gradeText(t,box,note,false); };
    return;
  }
  if(!ocr.replace(/-/g,'').trim()){
    box.innerHTML='<div class="honest">照片里没有识别到文字（可能太糊或空白）。可换张更清晰的照片，或手动粘贴作业文字：</div>'+
      '<div class="mode-editor"><textarea id="stManual"></textarea><div class="free-actions"><button class="btn primary" id="stManualGo">用这些文字批改</button></div></div>';
    $('stManualGo').onclick=()=>{ const t=$('stManual').value.trim(); if(t) gradeText(t,box,note,false); };
    return;
  }
  gradeText(ocr,box,note,true);
}
/* 本机离线批改兜底：识别到算式题时本地判分，不受免费共享通道限流影响 */
function localGrade(text){
  const items=[];
  String(text||'').split(/[\n\r]+/).forEach(line=>{
    /* 先剥掉行首题号（"1. " / "1、" / "第1题"），避免把题号误当小数 */
    let clean=line.replace(/^\s*(?:第\s*\d+\s*题|\d+\s*[.、)．:：])\s*/,'');
    clean=clean.replace(/^\s*\d+\s*[.、)．]\s*/,'');
    const re=/(\d+(?:\.\d+)?)\s*([+\-×xX*÷\/])\s*(\d+(?:\.\d+)?)\s*[=＝]\s*(\d+(?:\.\d+)?)/g;
    const m=re.exec(clean); if(!m) return;
    const a=+m[1],b=+m[3],given=+m[4],op=m[2];
    let right=null;
    if(op==='+') right=a+b; else if(op==='-') right=a-b;
    else if(op==='×'||op==='x'||op==='X'||op==='*') right=a*b;
    else if(op==='÷'||op==='/') right=b?Math.round(a/b*100)/100:null;
    if(right===null) return;
    items.push({expr:m[0].trim(),right,given,ok:Math.abs(right-given)<1e-6});
  });
  if(!items.length) return null;
  const per=Math.round(100/items.length*10)/10, score=Math.round(items.filter(i=>i.ok).length*per*10)/10;
  let out='### 逐题批改（本机离线判分）\n\n';
  items.forEach((i,k)=>{ out+=(k+1)+'. `'+i.expr+'` — '+(i.ok?'✓ 正确':'✗ 错误，正确答案应为 '+i.right)+'（本题 '+per+' 分，得 '+(i.ok?per:0)+' 分）\n'; });
  out+='\n判对 '+items.filter(i=>i.ok).length+' / '+items.length+' 题。\n\n';
  out+='等级：'+(score>=90?'优秀':score>=75?'良好':score>=60?'及格':'待努力')+'\n';
  out+='\n总分：'+score+' / 100\n';
  out+='\n复习建议：① 把错题的运算步骤重新写一遍；② 同类题再练 3 道；③ 做题后自己反向验算一次。';
  return out;
}
async function gradeText(ocrText,box,note,fromOcr){
  const prompt='你是耐心的批改老师。请批改下面这份作业：\n'+
    '1. 逐题/逐项判断对错，给出正确答案、错因分析与改进建议；识别不清的地方明确说「此处无法辨认」，不要编造题目。\n'+
    '2. 如果这是卷子或有明确分值的作业，请按题给分，最后单独一行写「总分：X / Y」（X 得分，Y 满分），并给出等级（优秀/良好/及格/待努力）；不是卷子就写「总分：不适用」。\n'+
    '3. 最后给 3 条针对性复习建议。'+(note?'\n补充说明：'+note:'')+
    '\n\n作业内容'+(fromOcr?'（由本机 OCR 从照片识别，可能有个别错字，请结合上下文判断）':'')+'：\n'+ocrText.slice(0,12000);
  box.innerHTML='<div class="ext-sub">第 2 步 · AI 批改'+(fromOcr?'（基于本机识别文字）':'（基于你输入的文字）')+'</div>'+
    '<div class="mode-stream" id="stStream">AI 正在批改…</div>'+
    '<details class="matrix"><summary>查看 / 修正作业文字</summary><div class="mode-editor"><textarea id="stOcr" spellcheck="false">'+esc(ocrText)+'</textarea>'+
    '<div class="free-actions"><button class="btn" id="stRedo">用修正后的文字重新批改</button></div></div></details>';
  $('stRedo').onclick=()=>gradeText($('stOcr').value,box,note,false);
  const rt=routeOf(byId(S.model));
  if(rt.blocked||rt.demo){ box.innerHTML='<div class="honest">当前模型 '+esc(rt.blocked||'处于体验模式')+'，请选「免费即时聊」或带「免费」标签的模型再试。</div>'; return; }
  const msgs=[{role:'system',content:'你是严谨、鼓励式的中小学作业批改老师，用中文输出结构化批改结果。'},
              {role:'user',content:prompt}];
  let out='';
  try{
    await callModel(S.model,msgs,d=>{ out+=d; const e=$('stStream'); if(e){ e.textContent=out; e.scrollTop=e.scrollHeight; } },rt);
    const aiSc=gradeScore(out), localSc=(()=>{ const l=localGrade(ocrText); return l?gradeScore(l):null; })(), sc=aiSc||localSc;
    box.innerHTML='<div class="ext-sub">批改结果 · '+new Date().toLocaleString('zh-CN')+'</div>'+
      (sc?'<div class="score-card"><span>得分</span><b>'+esc(sc.score)+(sc.full?' / '+esc(sc.full):'')+'</b><small>'+
        (sc.full?Math.round(+sc.score/+sc.full*100)+'% 得分率 · ':'')+(aiSc?'AI 判分':'本机离线判分（模型未给分）')+'</small></div>':'')+
      '<div class="grade-body md">'+md(out)+'</div>'+
      '<div class="free-actions"><button class="btn" id="stSave">保存批改结果</button><button class="btn" id="stAgain">再拍一次</button></div>'+
      '<div class="honest"><b>说明：</b>照片在浏览器里用本地 OCR 转成文字，再把文字交给模型批改；照片本身不上传服务端。若模型不支持看图，这条本地识别路径照样能批改；识别错字可用上面的「查看 / 修正作业文字」改后重新批改。</div>';
    $('stSave').onclick=()=>{ downloadBlob(new Blob(['# 作业批改\n\n'+out],{type:'text/markdown;charset=utf-8'}),'作业批改-'+new Date().toISOString().slice(0,10)+'.md'); toast('已保存'); };
    $('stAgain').onclick=()=>{ MODES.shots=[]; renderShots(); box.innerHTML=''; };
    const c=checkinAdd(); studentCheckinUI(c); attLog('student-grade','作业批改',out.length);
  }catch(e){
    const fallback=localGrade(ocrText);
    const sc=fallback?gradeScore(fallback):null;
    box.innerHTML='<div class="honest">AI 通道暂时失败：'+esc((e&&e.message)||e)+
      '。'+(fallback?'已自动改用<strong>本机离线判分</strong>给出分数，等免费通道恢复后可再点一次获得 AI 详细讲解。':'可在「接入设置」换条通道，或点「把照片发到主聊天」再试。')+'</div>'+
      (fallback?('<div class="ext-sub">离线批改结果</div>'+
        (sc?'<div class="score-card"><span>得分</span><b>'+esc(sc.score)+(sc.full?' / '+esc(sc.full):'')+'</b><small>本机离线判分</small></div>':'')+
        '<div class="grade-body md">'+md(fallback)+'</div>'+
        '<div class="free-actions"><button class="btn" id="stAgain">再拍一次</button></div>'):'');
    if(fallback){
      $('stAgain').onclick=()=>{ MODES.shots=[]; renderShots(); box.innerHTML=''; };
      const c=checkinAdd(); studentCheckinUI(c); attLog('student-grade-local','本机离线判分',fallback.length);
    }
  }
}
function studentCheckinUI(c){
  const el=$('modeBody').querySelector('.mode-checkin'); if(!el) return;
  const today=new Date().toISOString().slice(0,10);
  el.innerHTML='今日已检查 <b>'+(c[today]||0)+'</b> 次作业 · 累计 <b>'+Object.values(c).reduce((a,b)=>a+b,0)+'</b> 次';
}

/* ================= 入口与任务栏 ================= */
const Modes={
  teacher(){ modeOpen('✎ 老师模式 · 过关清单'); MODES.teacherHtml=MODES.teacherHtml||MODES.get('teacherHtml',''); MODES.teacherMeta=MODES.teacherMeta||MODES.get('teacherMeta',null); teacherView(); },
  student(){ modeOpen('◎ 学生模式 · 每日作业检查'); studentView(); }
};
window.Modes=Modes;
$('modeClose').onclick=modeClose;
/* 任务栏与 ＋ 菜单里的两个模式入口 */
TASKS.push({id:'teacher',icon:'✎',name:'老师模式',d:'按课次生成过关清单，可改',kind:'teacher'});
TASKS.push({id:'student',icon:'◎',name:'学生模式',d:'拍照批改作业，卷子打分',kind:'student'});
const _origRunTask=window.runTask;
window.runTask=function(id){
  if(id==='teacher') return Modes.teacher();
  if(id==='student') return Modes.student();
  return _origRunTask.apply(this,arguments);
};
renderTasks();
