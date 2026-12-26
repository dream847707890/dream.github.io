/* ==========================================================
   GPT All · ＋ 增强：批量模板上传 / 真实文件解析 / 模板库 / 上传日志 / AI 分析
   依赖 app.js 的 attachments / renderAttach / send / toast / esc / LS
   ========================================================== */
'use strict';
const ATT = {
  get(k,d){ return LS.get('att_'+k,d); }, set(k,v){ LS.set('att_'+k,v); },
  log(){ return this.get('log',[]); },
  templates(){ return this.get('templates',[]); }
};
function attLog(act,name,size){
  try{
    if(window.MineState&&MineState.settings.uploadLog===false) return;
    const a=ATT.log(); a.push({t:Date.now(),act:act||'upload',name:String(name||'').slice(0,160),size:Number(size)||0});
    if(a.length>300) a.splice(0,a.length-300); ATT.set('log',a);
  }catch(_){ }
}
function attLogClear(){ ATT.set('log',[]); }

/* ---------- ZIP 通用解析（docx / xlsx / pptx 都是 zip） ---------- */
async function zipEntries(buf){
  const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength), out=[];
  let i=0;
  while(i<buf.length-4&&dv.getUint32(i,true)===0x04034b50){
    const method=dv.getUint16(i+8,true), csize=dv.getUint32(i+18,true),
          nlen=dv.getUint16(i+26,true), elen=dv.getUint16(i+28,true);
    const name=new TextDecoder().decode(buf.slice(i+30,i+30+nlen));
    const st=i+30+nlen+elen, data=buf.slice(st,st+csize);
    out.push({name,method,data});
    if(!csize) break;
    i=st+csize;
  }
  return out;
}
async function zipText(e){
  try{
    if(e.method===0) return new TextDecoder().decode(e.data);
    if(window.DecompressionStream){
      const ds=new DecompressionStream('deflate-raw');
      return await new Response(new Blob([e.data]).stream().pipeThrough(ds)).text();
    }
  }catch(_){ }
  return '';
}
function xmlTags(xml,tag){ return (xml.match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>','g'))||[])
  .map(x=>x.replace(/<[^>]+>/g,'')); }
function unent(t){ return String(t).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&')
  .replace(/&quot;/g,'"').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n)); }

/* ---------- PDF：解 FlateDecode 流，取文字层 ---------- */
async function pdfText(buf){
  const raw=new TextDecoder('latin1').decode(buf);
  const pages=(raw.match(/\/Type\s*\/Page[^s]/g)||[]).length;
  const blocks=[...raw.matchAll(/stream\r?\n/g)].map(m=>({start:m.index+m[0].length}));
  let texts=[];
  for(const b of blocks){
    const end=raw.indexOf('endstream',b.start); if(end<0||end<=b.start||end-b.start>3_000_000) continue;
    const dict=raw.slice(Math.max(0,b.start-400),b.start);
    if(!/\/FlateDecode/.test(dict)) continue;
    const lm=dict.match(/\/Length\s+(\d+)/);
    const bytes=buf.slice(b.start,b.start+(lm?Math.min(+lm[1],end-b.start):end-b.start));
    let s='';
    try{
      if(!window.DecompressionStream) continue;
      try{ const ds=new DecompressionStream('deflate');
        s=await new Response(new Blob([bytes]).stream().pipeThrough(ds)).text(); }
      catch(_){ const ds=new DecompressionStream('deflate-raw');
        s=await new Response(new Blob([bytes.subarray(2,bytes.length-4)]).stream().pipeThrough(ds)).text(); }
    }catch(_){ continue; }
    if(!/(Tj|TJ)/.test(s)) continue;
    /* (...) Tj：直接字符串；[...] TJ：数组里的字符串片段 */
    const re=/\((?:\\.|[^()\\])*\)|<[0-9a-fA-F\s]+>\s*Tj|\[((?:[^\[\]\\]|\\.)*)\]\s*TJ/g;
    let m, line='';
    while((m=re.exec(s))){
      let seg=m[0];
      if(m[1]!==undefined) seg=(m[1].match(/\((?:\\.|[^()\\])*\)/g)||[]).join('');
      const parts=seg.match(/\((?:\\.|[^()\\])*\)|<[0-9a-fA-F\s]+>/g)||[];
      parts.forEach(p=>{
        if(p[0]==='<'){
          const h=p.slice(1,-1).replace(/\s/g,'');
          try{ const bs=new Uint8Array(h.match(/../g).map(x=>parseInt(x,16)));
            line+=new TextDecoder('utf-16be').decode(bs); }catch(_){ }
        }else line+=p.slice(1,-1).replace(/\\([nrt()\\])/g,(x,c)=>({n:'\n',r:'',t:' '})[c]??c);
      });
      line+=' ';
    }
    if(line.trim()) texts.push(line.replace(/\s+/g,' ').trim());
  }
  const body=texts.join('\n').slice(0,24000);
  return {pages,body};
}
/* ---------- DOCX ---------- */
async function docxText(buf){
  const es=await zipEntries(buf), doc=es.find(e=>e.name==='word/document.xml');
  if(!doc) return '';
  const xml=await zipText(doc);
  return xml.split(/<\/w:p>/).map(p=>(xmlTags(p,'w:t').map(unent).join(''))).filter(Boolean).join('\n').slice(0,24000);
}
/* ---------- XLSX ---------- */
async function xlsxText(buf){
  const es=await zipEntries(buf);
  const ss=es.find(e=>e.name==='xl/sharedStrings.xml');
  const shared=ss?xmlTags(await zipText(ss),'t').map(unent):[];
  const sheets=es.filter(e=>/^xl\/worksheets\/sheet\d+\.xml$/.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name));
  const lines=[];
  for(const sh of sheets.slice(0,8)){
    const xml=await zipText(sh); lines.push('【工作表 '+sh.name.split('/').pop()+'】');
    const rows=xml.match(/<row[\s\S]*?<\/row>/g)||[];
    rows.slice(0,300).forEach(r=>{
      const cells=(r.match(/<c[^>]*>[\s\S]*?<\/c>/g)||[]).map(c=>{
        const v=(c.match(/<v>([\s\S]*?)<\/v>/)||[])[1];
        if(v===undefined) return (c.match(/<t[^>]*>([\s\S]*?)<\/t>/)||[])[1]||'';
        return /t="s"/.test(c)?(shared[+v]||v):unent(v);
      });
      if(cells.length) lines.push(cells.join('\t'));
    });
  }
  return lines.join('\n').slice(0,24000);
}
/* ---------- 视频抽多帧 ---------- */
function videoFrames(f){
  return new Promise(resolve=>{
    const u=URL.createObjectURL(f), v=document.createElement('video');
    v.preload='auto'; v.muted=true; v.src=u;
    const finish=(info,done)=>{
      try{ URL.revokeObjectURL(u); }catch(_){ }
      resolve({info,done});
    };
    let shots=0;
    v.onloadeddata=async()=>{
      const dur=isFinite(v.duration)?v.duration:0;
      const info='[视频信息] '+f.name+' · '+(dur||0).toFixed(1)+' 秒 · '+(v.videoWidth||0)+'×'+(v.videoHeight||0);
      const pts=dur?[0,dur*0.35,dur*0.7].filter(x=>x<dur):[0];
      const cv=document.createElement('canvas');
      cv.width=Math.min(600,v.videoWidth||600); cv.height=Math.min(360,v.videoHeight||360);
      const cx=cv.getContext('2d');
      for(let k=0;k<pts.length;k++){
        try{ v.currentTime=pts[k]; await new Promise(r=>{ v.onseeked=r; setTimeout(r,2500); });
          cx.drawImage(v,0,0,cv.width,cv.height);
          attachments.push({name:f.name+'（第 '+(k+1)+' 帧 · '+pts[k].toFixed(1)+'s）',data:cv.toDataURL('image/jpeg',0.78)});
          shots++;
        }catch(_){ }
      }
      attachments.push({name:f.name+'（视频信息）',text:info+'，已抽取 '+shots+' 帧画面，可直接问模型画面内容。'});
      renderAttach(); finish(info,true);
    };
    v.onerror=()=>{ attachments.push({name:f.name,text:'[视频] '+f.name+'（浏览器无法解码该格式，仅登记文件名）'}); renderAttach(); finish('',false); };
    setTimeout(()=>{ if(!shots&&v.readyState===0) v.onerror&&v.onerror(); },12000);
  });
}
function audioInfo(f){
  return new Promise(resolve=>{
    const u=URL.createObjectURL(f), a=new Audio(); a.preload='metadata'; a.src=u;
    const done=d=>{ attachments.push({name:f.name,text:'[音频] '+f.name+' · '+(isFinite(d)?d.toFixed(1):'?')+' 秒 · '+(f.type||'audio')+'。音频内容无法在本地转写，可把歌词/文字稿一起上传让 AI 分析。'});
      renderAttach(); try{ URL.revokeObjectURL(u); }catch(_){ } resolve(); };
    a.onloadedmetadata=()=>done(a.duration); a.onerror=()=>done(0);
    setTimeout(()=>done(0),6000);
  });
}
/* ---------- 覆盖文件上传入口 ---------- */
addFiles=function(files){
  [...files].forEach(f=>{
    const n=(f.name||'').toLowerCase(), ex=(n.match(/\.([a-z0-9]+)$/)||[])[1]||'';
    attLog('upload',f.name,f.size);
    if(f.type.startsWith('image/')||/^(png|jpe?g|gif|webp|bmp|svg|avif)$/.test(ex)){
      const r=new FileReader(); r.onload=()=>{ attachments.push({name:f.name,data:r.result}); renderAttach(); }; r.readAsDataURL(f);
    }
    else if(f.type.startsWith('video/')||/^(mp4|webm|mov|mkv|avi|m4v)$/.test(ex)) videoFrames(f);
    else if(f.type.startsWith('audio/')||/^(mp3|wav|m4a|aac|ogg|flac)$/.test(ex)) audioInfo(f);
    else if(ex==='pptx'||ex==='ppt') pptxText(f);
    else if(ex==='pdf') (async()=>{
      try{ const r=await pdfText(new Uint8Array(await f.arrayBuffer()));
        attachments.push({name:f.name+'（已提取 '+r.pages+' 页 / '+(r.body.length)+' 字）',
          text:(r.body?r.body+'\n\n':'')+'[PDF] '+f.name+' · 约 '+r.pages+' 页'+(r.body?'':'（未发现可复制文字层，可能是扫描件，建议截图上传让模型看图）')});
      }catch(e){ attachments.push({name:f.name,text:'[PDF 解析失败：'+e.message+']'}); }
      renderAttach();
    })();
    else if(ex==='docx'||ex==='xlsx') (async()=>{
      try{ const b=new Uint8Array(await f.arrayBuffer());
        const t=ex==='docx'?await docxText(b):await xlsxText(b);
        attachments.push({name:f.name+'（已提取 '+(t.length)+' 字）',text:t||'[未提取到文字]'});
      }catch(e){ attachments.push({name:f.name,text:'['+ex.toUpperCase()+' 解析失败：'+e.message+']'}); }
      renderAttach();
    })();
    else if(/^(txt|md|json|csv|log|py|js|html|css|xml|ts|java|c|cpp|sql|yaml|yml|ini|conf)$/.test(ex)||f.type.startsWith('text/')){
      const r=new FileReader(); r.onload=()=>{ attachments.push({name:f.name,text:r.result}); renderAttach(); }; r.readAsText(f);
    }
    else { attachments.push({name:f.name,text:'[文件] '+f.name+' · '+(f.type||'未知类型')+' · '+(f.size||0)+' 字节。该格式无法在浏览器里解析内容，已登记文件信息。'}); renderAttach(); }
  });
};
/* ＋ 菜单：扩展 accept 与工具按钮 */
$('attachMenu').querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{
  const k=b.dataset.kind, fi=$('fileInput');
  fi.accept=k==='image'?'image/*':k==='video'?'video/*,audio/*, .mp4,.webm,.mov,.mp3,.wav,.m4a'
    :k==='doc'?'.pdf,.pptx,.ppt,.docx,.doc,.xlsx,.xls,.txt,.md,.csv,.json,.log'
    :(k==='any'?'*/*':'*/*');
  $('attachMenu').classList.remove('show'); fi.click();
});
$('attachMenu').querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
  const a=b.dataset.act; $('attachMenu').classList.remove('show');
  if(a==='tpl') window.ATT_UI&&ATT_UI.openTpl();
  else if(a==='analyze') ATT_UI.analyze();
  else if(a==='teacher') window.Modes&&Modes.teacher();
  else if(a==='student') window.Modes&&Modes.student();
});

/* ---------- 模板库 ---------- */
const ATT_UI={
  openTpl(){ $('tplOverlay').classList.add('show'); ATT_UI.renderTpl(); },
  renderTpl(){
    const list=ATT.templates(), box=$('tplList'); if(!box) return;
    box.innerHTML=list.length?list.map((t,i)=>'<div class="tpl-item"><div class="ti"><b>'+esc(t.name)+'</b><small>'+
      (t.data?'图片/画面模板':'文本模板')+' · '+(t.text?t.text.length+' 字':'画面')+' · '+new Date(t.at).toLocaleString('zh-CN')+'</small></div>'+
      '<button data-tu="'+i+'">加入附件</button><button data-ta="'+i+'">AI 分析</button><button data-tg="'+i+'">按模板生成</button><button data-td="'+i+'">删除</button></div>').join(''):
      '<div class="mail-empty">模板库还是空的。用上面 ＋ 上传 PDF / Word / PPT / Excel / 图片 / 视频后，点「把当前附件全存为模板」即可。</div>';
    box.querySelectorAll('[data-tu]').forEach(b=>b.onclick=()=>{
      const t=list[+b.dataset.tu]; attachments.push(t.data?{name:t.name,data:t.data}:{name:t.name,text:t.text});
      renderAttach(); attLog('template-use',t.name,0); toast('已加入附件：'+t.name); $('tplOverlay').classList.remove('show');
    });
    box.querySelectorAll('[data-ta]').forEach(b=>b.onclick=()=>{
      const t=list[+b.dataset.ta]; $('tplOverlay').classList.remove('show');
      attachments.push(t.data?{name:t.name,data:t.data}:{name:t.name,text:t.text}); renderAttach();
      $('input').value='请详细分析这份模板/文件「'+t.name+'」：说明结构、要点、可复用之处与需要改进的地方，最后给出可直接套用的模板。';
      send();
    });
    box.querySelectorAll('[data-tg]').forEach(b=>b.onclick=()=>{
      const t=list[+b.dataset.tg]; $('tplOverlay').classList.remove('show');
      attachments.push(t.data?{name:t.name,data:t.data}:{name:t.name,text:t.text}); renderAttach();
      $('input').value='请严格参照我上传的模板「'+t.name+'」的版式与结构，生成一份同类型的新内容；先问我需要填什么，再直接给出成品。';
      $('input').focus(); toast('已把模板加入附件，补充你的要求后发送');
    });
    box.querySelectorAll('[data-td]').forEach(b=>b.onclick=()=>{
      list.splice(+b.dataset.td,1); ATT.set('templates',list); ATT_UI.renderTpl(); toast('模板已删除');
    });
  },
  saveAll(){
    const list=ATT.templates();
    if(!attachments.length){ $('tplState').textContent='当前没有附件，先用 ＋ 上传文件'; return; }
    attachments.forEach(a=>{
      const t={name:a.name,at:Date.now()};
      if(a.data) t.data=a.data; else t.text=String(a.text||'').slice(0,20000);
      const i=list.findIndex(x=>x.name===t.name); if(i>=0) list[i]=t; else list.push(t);
      attLog('template-save',a.name,(t.text||'').length);
    });
    while(list.length>40) list.shift();
    ATT.set('templates',list); ATT_UI.renderTpl();
    $('tplState').textContent='✓ 已存 '+Math.min(attachments.length,40)+' 个模板（同名会覆盖）';
  },
  analyze(){
    if(!attachments.length){ toast('先用 ＋ 添加文件、照片或视频'); return; }
    $('input').value='请分析我上传的这些文件/模板：逐个说明内容、结构与关键信息，再给出综合结论、可执行建议；若是表格或清单，整理成清晰的表格/条目输出。';
    send(); attLog('analyze','当前附件',attachments.length);
  }
};
window.ATT_UI=ATT_UI; window.ATT=ATT; window.attLog=attLog; window.attLogClear=attLogClear;
$('tplClose').onclick=()=>$('tplOverlay').classList.remove('show');
$('tplSaveAll').onclick=ATT_UI.saveAll;
$('tplAnalyze').onclick=()=>{ $('tplOverlay').classList.remove('show'); ATT_UI.analyze(); };
$('tplClear').onclick=()=>{ if(confirm('清空本机模板库？')){ ATT.set('templates',[]); ATT_UI.renderTpl(); $('tplState').textContent='模板库已清空'; } };

/* 设置：上传后自动填好 AI 分析提示（不自动发送） */
(function(){
  const orig=window.renderAttach; let done=false;
  window.renderAttach=function(){
    orig.apply(this,arguments);
    try{
      const set=window.MineState&&MineState.settings;
      if(!set||!set.attachHint||done||!attachments.length) return;
      const ta=$('input'); if(ta&&!ta.value.trim()){
        ta.value='请分析我刚上传的这些文件/模板：逐个说明内容、结构与关键信息，再给出综合结论与可执行建议。';
        done=true; toast('已填好分析提示，补充要求后发送即可');
      }
    }catch(_){ }
  };
})();
