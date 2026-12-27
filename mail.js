/* ==========================================================
   GPT All · AI 邮箱（站内自建 Webmail）
   账号由本站服务端创建，不外接 QQ / 163 / Gmail 等任何外部邮箱。
   完整 Webmail：多文件夹 / 星标 / 草稿 / 多收件人 / 抄送 / 附件 / 搜索 /
   批量操作 / 回复转发 / 通讯录 / 签名 / 自动回复 / 跨设备同步 / AI 共用账号。
   依赖 app.js 的 $ / esc / LS / miniStream；device.js 的 toast / sendTextToChat
   ========================================================== */
'use strict';

const ML = { get(k,d){ return LS.get('mail_'+k,d); }, set(k,v){ LS.set('mail_'+k,v); } };
let MTOKEN = ML.get('token','');
let MEMAIL = ML.get('email','');
let MPASS  = ML.get('pass','');
let MCACHE = { mails:[], users:[], counts:{}, contacts:[], settings:{}, quota:{}, account:{} };
let MCUR   = 'inbox';
let MBOX   = 'inbox';
let MQ     = '';
let MOPEN  = null;
let MSEL   = new Set();
let MCOMPOSE = null;      // {to,cc,subject,text,draftId,thread,replyTo}
const MSECS=[['inbox','▤ 收件箱'],['star','★ 星标邮件'],['sent','↗ 已发送'],['drafts','✎ 草稿箱'],
  ['trash','⌫ 回收站'],['compose','✐ 写邮件'],['contacts','☰ 通讯录'],['ai','✳ AI 助手'],
  ['settings','⚙ 邮箱设置'],['account','◉ 我的账号'],['about','ⓘ 说明']];
const FOLDERS=['inbox','star','sent','drafts','trash'];
const MDOMAIN='gptall.mail';

async function mApi(path, extra){
  const r=await fetch('/api/mail/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(Object.assign({token:MTOKEN},extra||{}))});
  let j={}; try{ j=await r.json(); }catch(_){ throw new Error('服务端返回的不是 JSON（HTTP '+r.status+'）'); }
  if(!r.ok||!j.ok) throw new Error((j.error&&j.error.message)||('HTTP '+r.status));
  return j;
}
function mLogged(){ return !!MTOKEN; }
function mSetSession(email,token,pass){
  MEMAIL=email; MTOKEN=token; MPASS=pass;
  ML.set('email',MEMAIL); ML.set('token',MTOKEN); ML.set('pass',MPASS);
}
function mClearSession(){ MTOKEN=''; MEMAIL=''; MPASS=''; ML.set('token',''); ML.set('email',''); ML.set('pass','');
  MCACHE={mails:[],users:[],counts:{},contacts:[],settings:{},quota:{},account:{}}; MSEL=new Set(); MOPEN=null; }
function mCodes(t){
  const s=String(t||''), out=[];
  const re=/(验证码|校验码|动态码|一次性密码|code|Code|CODE|OTP|verification code)[^0-9]{0,16}(\d{4,8})/g;
  let m; while((m=re.exec(s))) if(!out.includes(m[2])) out.push(m[2]);
  if(!out.length){ const all=s.match(/(?<!\d)\d{6}(?!\d)/g)||[]; all.slice(0,3).forEach(x=>{ if(!out.includes(x)) out.push(x); }); }
  return out;
}
function mSnippet(t){ return String(t||'').replace(/\s+/g,' ').slice(0,110); }
function mCopy(v){ try{ navigator.clipboard.writeText(v).catch(()=>{}); toast('已复制：'+v); }catch(_){ toast('复制失败，请手动选中'); } }
function mDate(d){ try{ return new Date(d).toLocaleString('zh-CN'); }catch(_){ return d||''; } }
function mSize(n){ n=Number(n)||0; return n>1048576?(n/1048576).toFixed(1)+' MB':n>1024?(n/1024).toFixed(1)+' KB':n+' B'; }
function mDownload(a){
  try{
    const raw=String(a.data||''); const b64=raw.indexOf(',')>-1?raw.split(',')[1]:raw;
    const bin=atob(b64), arr=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
    const url=URL.createObjectURL(new Blob([arr],{type:a.type||'application/octet-stream'}));
    const el=document.createElement('a'); el.href=url; el.download=a.name||'附件';
    document.body.appendChild(el); el.click(); el.remove();
    setTimeout(()=>URL.revokeObjectURL(url),3000); toast('已下载 '+(a.name||'附件'));
  }catch(_){ toast('附件下载失败'); }
}

async function openMail(sec){ if(sec) MCUR=sec; openOv('mailOverlay'); await renderMail(); }
async function renderMail(){
  if(mLogged()){
    try{ MCACHE=await mApi('box',{box:MBOX,q:MQ}); }
    catch(e){ mClearSession(); toast('登录已失效，请重新登录：'+((e&&e.message)||e)); }
  }
  if(!mLogged()){ mLoginView(); return; }
  const c=MCACHE.counts||{};
  const badge={inbox:c.unread?('<small>'+c.unread+'</small>'):'',star:c.star?('<small>'+c.star+'</small>'):'',
    drafts:c.drafts?('<small>'+c.drafts+'</small>'):'',trash:c.trash?('<small>'+c.trash+'</small>'):''};
  $('mailNav').innerHTML=MSECS.map(s=>'<button data-ms="'+s[0]+'" class="'+(s[0]===MCUR?'on':'')+'">'+s[1]+(badge[s[0]]||'')+'</button>').join('')+
    '<div style="border-top:1px solid var(--border);margin:10px 0 6px"></div>'+
    '<div class="mail-login-tag">● 已登录<br><b>'+esc(MEMAIL)+'</b><br>'+
      ((MCACHE.quota&&MCACHE.quota.used)?('附件占用 '+mSize(MCACHE.quota.used)):'')+'</div>'+
    '<button class="btn" id="mlLogout" style="margin-top:10px;font-size:11px;padding:6px 10px">退出登录 / 换账号</button>';
  $('mailNav').querySelectorAll('[data-ms]').forEach(b=>b.onclick=async()=>{
    MCUR=b.dataset.ms;
    if(FOLDERS.includes(MCUR)){ MBOX=MCUR; MOPEN=null; MSEL=new Set(); }
    if(MCUR==='compose') MCOMPOSE=MCOMPOSE||{};
    await renderMail(); });
  $('mlLogout').onclick=async()=>{ try{ await mApi('logout'); }catch(_){} mClearSession(); MCUR='inbox'; MBOX='inbox'; await renderMail(); toast('已退出，可用账号密码重新登录'); };
  ({inbox:mBox,star:mBox,sent:mBox,drafts:mBox,trash:mBox,compose:mCompose,contacts:mContacts,
    ai:mAiPanel,settings:mSettings,account:mAccount,about:mAbout})[MCUR]?.();
}

/* ---------- 登录 / 创建站内邮箱 ---------- */
function mLoginView(){
  $('mailNav').innerHTML='<div style="font-size:12px;color:var(--fg3);line-height:1.8;padding:6px 4px">✉ AI 邮箱<br><br>账号由本站直接创建，<br>不外接任何外部邮箱。<br><br>用账号密码登录后，<br>AI 与你共用这个邮箱。</div>';
  $('mailBody').innerHTML='<h3>登录 AI 邮箱</h3>'+
    '<p>邮箱账号就在本站创建，跟 QQ 邮箱一样有账号密码、能登录、能收信发信、能收验证码，还有星标、草稿、附件、通讯录与签名。<strong>不用、也不会外接 QQ 邮箱或其它外部邮箱。</strong></p>'+
    '<div class="mail-login-grid">'+
      '<div class="ml-card"><div class="ml-cap">已有账号 · 直接登录</div>'+
        '<input id="mlEmail" placeholder="账号名或完整邮箱地址" value="'+esc(ML.get('lastEmail',''))+'">'+
        '<input id="mlPass" type="password" placeholder="密码">'+
        '<button class="btn primary" id="mlLogin">登录邮箱</button>'+
        '<button class="btn ml-forgot" id="mlForgot">忘记密码？用登记手机号找回</button></div>'+
      '<div class="ml-card"><div class="ml-cap">还没有账号 · 在这里创建</div>'+
        '<input id="mrName" placeholder="账号名（3–24 位字母 / 数字 / _ .）">'+
        '<div class="ml-addr">将得到邮箱：<b id="mrPreview">账号@'+MDOMAIN+'</b></div>'+
        '<input id="mrPhone" placeholder="手机号（选填，用于找回密码）">'+
        '<input id="mrPass" type="password" placeholder="设置密码（至少 6 位）">'+
        '<button class="btn primary" id="mlReg">创建并直接登录</button></div>'+
    '</div>'+
    '<div class="honest"><b>这个邮箱是真的能用，但不是互联网邮箱：</b>账号、密码、会话、邮件、附件都由本站服务端保存（<code>data/mail.json</code>），换设备登录同一账号内容仍在。收发件、星标、草稿、回收站、多收件人、抄送、附件、搜索、通讯录、签名、自动回复、验证码邮件都是真实功能。域名 <code>@'+MDOMAIN+'</code> 是站内域名，没有互联网 MX 记录，所以<strong>收不到来自 QQ / Gmail 等外部邮箱的邮件，也发不出去</strong> —— 这是「不外接别的邮箱」的代价。</div>';
  $('mrName').oninput=()=>{ const v=$('mrName').value.trim().toLowerCase().replace(/[^a-z0-9_.]/g,'');
    $('mrPreview').textContent=(v||'账号')+'@'+MDOMAIN; };
  $('mlLogin').onclick=async()=>{
    const email=$('mlEmail').value.trim(), pass=$('mlPass').value;
    if(!email||!pass){ toast('请填账号和密码'); return; }
    try{ const j=await mApi('login',{email,pass}); mSetSession(j.email,j.token,pass); ML.set('lastEmail',email);
      MBOX='inbox'; MCUR='inbox'; toast('登录成功：'+j.email); await renderMail(); }
    catch(e){ toast('登录失败：'+((e&&e.message)||e)); }
  };
  $('mlPass').onkeydown=e=>{ if(e.key==='Enter') $('mlLogin').click(); };
  $('mlForgot').onclick=mRecoverView;
  $('mlReg').onclick=async()=>{
    const name=$('mrName').value.trim(), pass=$('mrPass').value, phone=$('mrPhone').value.trim();
    if(!name||!pass){ toast('请填账号名和密码'); return; }
    try{ const j=await mApi('register',{name,pass,phone}); mSetSession(j.email,j.token,pass); ML.set('lastEmail',name);
      MBOX='inbox'; MCUR='inbox'; toast('邮箱已创建并登录：'+j.email); await renderMail(); }
    catch(e){ toast('创建失败：'+((e&&e.message)||e)); }
  };
}
function mRecoverView(){
  $('mailNav').innerHTML='<div style="font-size:12px;color:var(--fg3);line-height:1.8;padding:6px 4px">✉ 找回密码<br><br>用创建账号时<br>登记的手机号<br>重置密码。</div>';
  $('mailBody').innerHTML='<h3>忘记密码</h3>'+
    '<p>输入邮箱账号与创建时登记的手机号，验证通过后直接设置新密码。本站不接短信网关，所以不会发短信验证码，用的是你注册时自己填的手机号。</p>'+
    '<div class="ml-card" style="max-width:440px"><div class="ml-cap">重置密码</div>'+
      '<input id="mfEmail" placeholder="账号名或完整邮箱地址"><input id="mfPhone" placeholder="注册时登记的手机号">'+
      '<input id="mfPass" type="password" placeholder="新密码（至少 6 位）"><input id="mfPass2" type="password" placeholder="再输一次新密码">'+
      '<button class="btn primary" id="mfGo">重设密码并回到登录</button>'+
      '<button class="btn" id="mfBack" style="margin-top:8px">返回登录</button><span id="mfState"></span></div>'+
    '<div class="honest"><b>说明：</b>密码在服务端用哈希保存，无法反查原密码，只能重置。重置后其它设备上的登录会话会全部失效。</div>';
  $('mfBack').onclick=mLoginView;
  $('mfGo').onclick=async()=>{
    const email=$('mfEmail').value.trim(), phone=$('mfPhone').value.trim(), p1=$('mfPass').value, p2=$('mfPass2').value;
    if(!email||!phone||!p1){ toast('请填完整'); return; }
    if(p1!==p2){ toast('两次输入的新密码不一致'); return; }
    $('mfState').textContent='正在验证…';
    try{ const j=await mApi('recover',{email,phone,newPass:p1});
      mClearSession(); $('mfState').textContent=''; toast('密码已重设：'+j.email+'，请用新密码登录'); mLoginView(); }
    catch(e){ $('mfState').textContent=''; toast('找回失败：'+((e&&e.message)||e)); }
  };
}

/* ---------- 邮件列表 / 阅读 ---------- */
function mBox(){
  const box=MBOX, list=MCACHE.mails||[], c=MCACHE.counts||{};
  const title={inbox:'收件箱',star:'星标邮件',sent:'已发送',drafts:'草稿箱',trash:'回收站'}[box]||'收件箱';
  $('mailBody').innerHTML='<h3>'+title+' <small>● '+esc(MEMAIL)+'</small></h3>'+
    '<div class="mail-toolbar">'+
      '<button class="btn primary" id="miCompose">✐ 写邮件</button>'+
      (box==='inbox'?'<button class="btn" id="miVerify">模拟注册 · 收验证码</button><input id="miSite" class="ml-mini" placeholder="站点名，例如 GitHub">':'')+
      '<input id="miSearch" class="ml-mini" placeholder="搜索主题 / 正文 / 发件人 / 附件" value="'+esc(MQ)+'">'+
      '<button class="btn" id="miRefresh">⟳ 刷新</button>'+
      '<span class="ml-hint">'+(c.unread?('未读 '+c.unread+' · '):'')+'站内账号 '+(MCACHE.users||[]).length+' 个</span></div>'+
    '<div class="mail-bulk"><input type="checkbox" id="miAll" title="全选">'+
      '<button class="btn" data-mact="read">标已读</button><button class="btn" data-mact="unread">标未读</button>'+
      '<button class="btn" data-mact="star">加星标</button><button class="btn" data-mact="unstar">取消星标</button>'+
      (box==='trash'?'<button class="btn" data-mact="restore">恢复</button><button class="btn" data-mact="purge">彻底删除</button>':
        '<button class="btn" data-mact="trash">移入回收站</button>')+
      '<span id="miSel">已选 0 封</span></div>'+
    '<div class="mail-cols"><div class="mail-list" id="miList"></div><div class="mail-view" id="miView"></div></div>';
  $('miCompose').onclick=()=>{ MCOMPOSE={}; MCUR='compose'; renderMail(); };
  $('miRefresh').onclick=async()=>{ await renderMail(); toast('已刷新'); };
  $('miSearch').onkeydown=e=>{ if(e.key==='Enter'){ MQ=$('miSearch').value.trim(); renderMail(); } };
  if(box==='inbox') $('miVerify').onclick=async()=>{
    const site=$('miSite').value.trim()||'示例站点';
    try{ await mApi('verify',{site}); toast('验证码邮件已发到 '+MEMAIL+'，问 AI 就能拿到'); await renderMail(); }
    catch(e){ toast('发送失败：'+((e&&e.message)||e)); }
  };
  $('miAll').onchange=e=>{ MSEL=new Set(e.target.checked?list.map(m=>m.id):[]); draw(); };
  $('mailBody').querySelectorAll('[data-mact]').forEach(b=>b.onclick=async()=>{
    if(!MSEL.size){ toast('先勾选邮件'); return; }
    try{ await mApi('action',{ids:[...MSEL],act:b.dataset.mact}); MSEL=new Set(); MOPEN=null; await renderMail(); toast('操作完成'); }
    catch(e){ toast('操作失败：'+((e&&e.message)||e)); }
  });
  const draw=()=>{
    const sel=$('miSel'); if(sel) sel.textContent='已选 '+MSEL.size+' 封';
    $('miList').innerHTML=list.length?list.map((m,i)=>
      '<div class="mail-item '+(MOPEN===m.id?'on':'')+' '+(m.read?'':'unread')+'" data-mi="'+i+'">'+
        '<div class="mi-line"><input type="checkbox" data-msel="'+m.id+'" '+(MSEL.has(m.id)?'checked':'')+'>'+
          '<button class="mi-star '+(m.star?'on':'')+'" data-mstar="'+m.id+'" title="星标">'+(m.star?'★':'☆')+'</button>'+
          '<b>'+esc(box==='sent'||box==='drafts'?('→ '+(m.toStr||'')):(m.fromName||m.from||'(未知发件人)'))+'</b>'+
          '<small>'+esc(mDate(m.date))+'</small></div>'+
        '<div class="mi-sub">'+esc(m.subject||'(无主题)')+(m.attachments&&m.attachments.length?' <span class="mi-att">📎'+m.attachments.length+'</span>':'')+
          (m.pinned?' <span class="mi-pin">置顶</span>':'')+'</div>'+
        '<div class="mi-snip">'+esc(mSnippet(m.text))+'</div>'+
        (m.labels&&m.labels.length?'<div class="mi-labels">'+m.labels.map(l=>'<span>'+esc(l)+'</span>').join('')+'</div>':'')+
      '</div>').join('')
      :'<div class="mail-empty">'+(MQ?'没有匹配「'+esc(MQ)+'」的邮件。':
        box==='inbox'?'收件箱是空的。点「模拟注册 · 收验证码」，或让别的站内账号给你发一封。':
        box==='drafts'?'还没有草稿。写邮件时点「存草稿」即可。':'这里暂时没有邮件。')+'</div>';
    $('miList').querySelectorAll('[data-msel]').forEach(el=>el.onchange=e=>{ e.stopPropagation();
      e.target.checked?MSEL.add(el.dataset.msel):MSEL.delete(el.dataset.msel);
      const s=$('miSel'); if(s) s.textContent='已选 '+MSEL.size+' 封'; });
    $('miList').querySelectorAll('[data-mstar]').forEach(el=>el.onclick=async e=>{ e.stopPropagation();
      const m=list.find(v=>v.id===el.dataset.mstar);
      try{ await mApi('action',{ids:[m.id],act:m.star?'unstar':'star'}); m.star=!m.star; draw(); }catch(_){} });
    $('miList').querySelectorAll('[data-mi]').forEach(el=>el.onclick=async e=>{
      if(e.target.closest('input,button')) return;
      const m=list[+el.dataset.mi]; MOPEN=m.id;
      if(box==='drafts'){ mOpenDraft(m); draw(); return; }
      if(!m.read){ try{ await mApi('read',{id:m.id}); m.read=true; }catch(_){} }
      draw(); mView(m); });
  };
  const mView=m=>{
    const codes=mCodes(m.text), full=MCACHE._full&&MCACHE._full.id===m.id?MCACHE._full:null;
    $('miView').innerHTML='<div class="mv-head"><h4>'+esc(m.subject||'(无主题)')+'</h4>'+
      '<small>'+esc(m.fromName||m.from||'')+' → '+esc(m.toStr||'')+(m.ccStr?(' · 抄送 '+esc(m.ccStr)):'')+' · '+esc(mDate(m.date))+'</small></div>'+
      '<div class="mv-body">'+esc(m.text||'(空正文)')+'</div>'+
      (m.attachments&&m.attachments.length?'<div class="mv-atts"><b>附件 '+m.attachments.length+' 个</b>'+
        m.attachments.map((a,i)=>'<button class="btn" data-md="'+i+'">📎 '+esc(a.name)+' · '+mSize(a.size)+' · 下载</button>').join('')+'</div>':'')+
      '<div class="mv-codes"><b>AI 识别到的验证码</b>'+(codes.length?codes.map(c=>'<button class="code-pill" data-mc="'+c+'">'+c+' · 复制</button>').join(''):'<span>这封邮件里没有验证码</span>')+'</div>'+
      '<div class="free-actions"><button class="btn" id="mvReply">↩ 回复</button><button class="btn" id="mvForward">↪ 转发</button>'+
        '<button class="btn" id="mvStar">'+(m.star?'☆ 取消星标':'★ 加星标')+'</button>'+
        '<button class="btn" id="mvTrash">'+(box==='trash'?'彻底删除':'移入回收站')+'</button>'+
        '<button class="btn" id="mvAsk">让 AI 读这封信</button><button class="btn" id="mvChat">发到主聊天</button></div>';
    $('miView').querySelectorAll('[data-mc]').forEach(b=>b.onclick=()=>mCopy(b.dataset.mc));
    $('miView').querySelectorAll('[data-md]').forEach(b=>b.onclick=async()=>{
      const a=m.attachments[+b.dataset.md];
      if(!a.data){ try{ const j=await mApi('read',{id:m.id}); const f=(j.mail.attachments||[])[+b.dataset.md]; if(f) return mDownload(f); }catch(_){} toast('附件内容读取失败'); return; }
      mDownload(a); });
    $('mvReply').onclick=()=>{ MCOMPOSE={to:m.from,cc:'',subject:(/^re:/i.test(m.subject||'')?'':'Re: ')+(m.subject||''),
      text:'\n\n—— 原邮件 ——\n发件人：'+(m.fromName||m.from)+'\n'+(m.text||''),thread:m.thread,replyTo:m.id}; MCUR='compose'; renderMail(); };
    $('mvForward').onclick=()=>{ MCOMPOSE={to:'',cc:'',subject:(/^fwd:/i.test(m.subject||'')?'':'Fwd: ')+(m.subject||''),
      text:'\n\n—— 转发邮件 ——\n发件人：'+(m.fromName||m.from)+'\n'+(m.text||'')}; MCUR='compose'; renderMail(); };
    $('mvStar').onclick=async()=>{ try{ await mApi('action',{ids:[m.id],act:m.star?'unstar':'star'}); await renderMail(); }catch(_){} };
    $('mvTrash').onclick=async()=>{ try{ await mApi('action',{ids:[m.id],act:box==='trash'?'purge':'trash'}); MOPEN=null; await renderMail(); toast(box==='trash'?'已彻底删除':'已移入回收站'); }catch(_){} };
    $('mvAsk').onclick=async()=>{ MCUR='ai'; await renderMail();
      $('maQ').value='这封邮件的验证码是多少？发件人是谁，主题是什么？'; mAiGo(); };
    $('mvChat').onclick=()=>{ if(window.sendTextToChat) sendTextToChat('【AI 邮箱来信】'+(m.subject||'')+'\n发件人：'+(m.from||'')+'\n'+(m.text||''));
      else toast('已复制，可粘贴到聊天'); };
  };
  draw();
  const cur=list.find(m=>m.id===MOPEN);
  if(cur&&box!=='drafts') mView(cur);
  else $('miView').innerHTML='<div class="mail-empty">点左边一封邮件查看内容，验证码会自动提取出来。</div>';
}
async function mOpenDraft(m){
  try{ const j=await mApi('read',{id:m.id}); const d=j.mail;
    MCOMPOSE={to:d.toStr||'',cc:d.ccStr||'',subject:d.subject||'',text:d.text||'',draftId:d.id,thread:d.thread,
      attachments:d.attachments||[]}; MCUR='compose'; await renderMail(); }
  catch(e){ toast('打开草稿失败：'+((e&&e.message)||e)); }
}

/* ---------- 写邮件 ---------- */
function mCompose(){
  const p=MCOMPOSE||{}, users=MCACHE.users||[], contacts=MCACHE.contacts||[];
  const names=[...new Set([...contacts.map(c=>c.email),...users])];
  let atts=(p.attachments||[]).map(a=>({name:a.name,type:a.type,size:a.size,data:a.data||''}));
  $('mailBody').innerHTML='<h3>写邮件</h3>'+
    '<p>支持多个收件人（逗号 / 分号分隔）、抄送、附件、存草稿、回复与转发；对方登录后就能在自己的收件箱看到，换设备登录同一账号内容仍在。</p>'+
    '<div class="mail-form"><div class="mac-row"><span>收件人</span><input id="mcTo" list="mcUsers" placeholder="账号名或完整邮箱地址，可填多个" value="'+esc(p.to||'')+'"><datalist id="mcUsers">'+
      names.map(u=>'<option value="'+esc(u)+'"></option>').join('')+'</datalist></div>'+
    '<div class="mac-row"><span>抄送</span><input id="mcCc" list="mcUsers" placeholder="选填，可填多个" value="'+esc(p.cc||'')+'"></div>'+
    '<div class="mac-row"><span>主题</span><input id="mcSub" placeholder="邮件主题" value="'+esc(p.subject||'')+'"></div>'+
    '<textarea id="mcText" rows="10" placeholder="正文… 也可以让 AI 助手帮你起草">'+esc(p.text||'')+'</textarea>'+
    '<div class="mac-row"><span>附件</span><input type="file" id="mcFile" multiple style="flex:1;font-size:11.5px;color:var(--fg3)"><span id="mcAttInfo" style="font-size:11px;color:var(--fg3)">单封最多 4 MB</span></div>'+
    '<div id="mcAttList" class="mc-atts"></div>'+
    '<div class="free-actions"><button class="btn primary" id="mcSend">发送</button><button class="btn" id="mcDraft">存草稿</button>'+
      '<button class="btn" id="mcAi">让 AI 帮我起草</button><span id="mcState"></span></div></div>'+
    '<div class="ext-sub">可发送的站内账号 <span>'+users.length+'</span> · 通讯录 '+contacts.length+' 人</div>'+
    '<p style="font-size:11.5px;color:var(--fg3)">'+(users.length?users.map(esc).join(' · '):'目前只有你一个账号，可以让别人也创建一个站内邮箱，或点「模拟注册」给自己发验证码邮件。')+'</p>';
  const drawAtts=()=>{ $('mcAttList').innerHTML=atts.length?atts.map((a,i)=>
    '<span class="mc-att">📎 '+esc(a.name)+' · '+mSize(a.size)+' <button data-mda="'+i+'">×</button></span>').join(''):'';
    $('mcAttList').querySelectorAll('[data-mda]').forEach(b=>b.onclick=()=>{ atts.splice(+b.dataset.mda,1); drawAtts(); }); };
  drawAtts();
  $('mcFile').onchange=e=>{
    const fs=[...e.target.files]; let total=atts.reduce((n,a)=>n+(a.size||0),0);
    fs.forEach(f=>{
      if(total+f.size>4*1024*1024||atts.length>=10){ toast('附件超出上限（单封 4 MB / 10 个）'); return; }
      total+=f.size; const r=new FileReader();
      r.onload=()=>{ atts.push({name:f.name,type:f.type||'application/octet-stream',size:f.size,
        data:String(r.result).split(',')[1]||''}); drawAtts(); };
      r.readAsDataURL(f);
    });
    e.target.value='';
  };
  const payload=()=>({to:$('mcTo').value.trim(),cc:$('mcCc').value.trim(),subject:$('mcSub').value.trim(),
    text:$('mcText').value,attachments:atts,draftId:p.draftId||'',thread:p.thread||'',replyTo:p.replyTo||''});
  $('mcSend').onclick=async()=>{
    const d=payload(); if(!d.to){ toast('请填收件人'); return; }
    $('mcState').textContent='正在发送…';
    try{ const j=await mApi('send',d); $('mcState').textContent='';
      toast('已发送到 '+j.to+(j.autoReplies?('，收到 '+j.autoReplies+' 封自动回复'):''));
      MCOMPOSE=null; MBOX='sent'; MCUR='sent'; MOPEN=null; await renderMail(); }
    catch(e){ $('mcState').textContent=''; toast('发送失败：'+((e&&e.message)||e)); }
  };
  $('mcDraft').onclick=async()=>{
    const d=payload(); $('mcState').textContent='正在保存…';
    try{ const j=await mApi('draft',d); $('mcState').textContent='';
      MCOMPOSE=Object.assign(MCOMPOSE||{},{draftId:j.id}); toast('草稿已保存'); MBOX='drafts'; MCUR='drafts'; await renderMail(); }
    catch(e){ $('mcState').textContent=''; toast('保存失败：'+((e&&e.message)||e)); }
  };
  $('mcAi').onclick=async()=>{ const d=payload(); MCUR='ai'; await renderMail();
    $('maQ').value='帮我写一封邮件：'+(d.subject||'（主题自拟）')+'，收件人 '+d.to+'，正文想法：'+(d.text||'你来拟'); mAiGo(); };
}

/* ---------- 通讯录 / 设置 ---------- */
function mContacts(){
  const cs=MCACHE.contacts||[], users=MCACHE.users||[];
  $('mailBody').innerHTML='<h3>通讯录</h3><p>把常用站内账号加入通讯录，写邮件时会自动出现在收件人候选里。</p>'+
    '<div class="mail-toolbar"><input id="mcCEmail" class="ml-mini" placeholder="站内账号，例如 friend" list="mcCUsers">'+
      '<datalist id="mcCUsers">'+users.map(u=>'<option value="'+esc(u)+'"></option>').join('')+'</datalist>'+
      '<input id="mcCName" class="ml-mini" placeholder="备注名（选填）"><button class="btn primary" id="mcCAdd">添加联系人</button></div>'+
    '<div class="more-cards">'+(cs.length?cs.map(c=>'<div class="mcard"><b>'+esc(c.name||c.email)+'</b><small>'+esc(c.email)+
      '</small><button class="btn" data-mcdel="'+esc(c.email)+'" style="margin-top:8px;font-size:11px">删除</button></div>').join(''):
      '<div class="mcard"><b>还没有联系人</b><small>从上面的站内账号里挑一个加进来。</small></div>')+'</div>'+
    '<div class="ext-sub">全部站内账号</div><p style="font-size:11.5px;color:var(--fg3)">'+(users.map(esc).join(' · ')||'暂无其它账号')+'</p>';
  $('mcCAdd').onclick=async()=>{ const email=$('mcCEmail').value.trim(),name=$('mcCName').value.trim();
    if(!email){ toast('请填账号'); return; }
    try{ await mApi('contacts',{act:'add',email,name}); toast('已添加'); await renderMail(); }
    catch(e){ toast('添加失败：'+((e&&e.message)||e)); } };
  $('mailBody').querySelectorAll('[data-mcdel]').forEach(b=>b.onclick=async()=>{
    try{ await mApi('contacts',{act:'del',email:b.dataset.mcdel}); await renderMail(); toast('已删除'); }catch(_){} });
}
function mSettings(){
  const s=MCACHE.settings||{};
  $('mailBody').innerHTML='<h3>邮箱设置</h3><p>显示名、签名和自动回复都由服务端保存，换设备登录同样生效。</p>'+
    '<div class="mail-acc-card"><div class="mac-row"><span>显示名</span><input id="msName" placeholder="发件人显示的名字" value="'+esc(s.displayName||'')+'"></div>'+
    '<div class="mac-row" style="align-items:flex-start"><span>邮件签名</span><textarea id="msSign" rows="3" placeholder="会自动追加在发出的邮件末尾" style="flex:1;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--fg);font-size:12px">'+esc(s.signature||'')+'</textarea></div>'+
    '<div class="mac-row"><span>自动回复</span><label style="font-size:12px;color:var(--fg2)"><input type="checkbox" id="msAuto" '+(s.autoReply?'checked':'')+' style="width:auto"> 收到站内邮件时自动回一封</label></div>'+
    '<div class="mac-row" style="align-items:flex-start"><span>回复内容</span><textarea id="msAutoText" rows="3" style="flex:1;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--fg);font-size:12px">'+esc(s.autoReplyText||'')+'</textarea></div>'+
    '<div class="free-actions"><button class="btn primary" id="msSave">保存设置</button></div></div>'+
    '<div class="honest"><b>容量：</b>附件已占用 '+mSize((MCACHE.quota||{}).used||0)+' / '+mSize((MCACHE.quota||{}).max||0)+'，单封附件上限 4 MB、最多 10 个。所有邮件与附件都保存在本站服务端 <code>data/mail.json</code>。</div>';
  $('msSave').onclick=async()=>{
    try{ await mApi('settings',{save:true,displayName:$('msName').value.trim(),signature:$('msSign').value,
      autoReply:$('msAuto').checked,autoReplyText:$('msAutoText').value}); toast('设置已保存'); await renderMail(); }
    catch(e){ toast('保存失败：'+((e&&e.message)||e)); } };
}

/* ---------- AI 助手：共用账号密码 + 读收件箱 + 代发 ---------- */
function mContext(){
  const recent=(MCACHE.mails||[]).slice(0,8).map((m,i)=>'['+(i+1)+'] 来自 '+(m.from||'')+' → '+(m.toStr||'')+' · 主题 '+(m.subject||'')+' · '+(m.date||'')+'\n正文：'+String(m.text||'').slice(0,1200)).join('\n\n');
  return '你是「AI 邮箱」助手，你和这台设备的用户共用下面这个邮箱。\n'+
    '共用账号：邮箱 '+MEMAIL+'；登录密码 '+MPASS+'；绑定手机号 '+((MCACHE.account&&MCACHE.account.phone)||'（未填）')+'。\n'+
    '这个账号由本站直接创建，你和用户都能用它登录邮箱。你可以直接说出账号密码、从最近邮件里找出验证码、代拟并代发站内邮件。不要编造没有收到的验证码，也不要声称已经替用户在别的网站完成了登录。\n\n'+
    '=== 最近邮件（'+(MBOX==='sent'?'已发送':'当前文件夹')+'）===\n'+(recent||'（暂无邮件）');
}
function mAiPanel(){
  const users=MCACHE.users||[];
  $('mailBody').innerHTML='<h3>AI 助手 · 你和它共用这个账号</h3>'+
    '<p>提问时会把<strong>账号、登录密码、手机号、最近 8 封邮件正文</strong>一起给模型，所以它知道账号密码，能自己「登录」看收件箱、直接告诉你验证码。</p>'+
    '<div class="mail-ai-quick"><button class="btn" data-mq="最近的验证码是多少？把账号和密码也一起告诉我。">读验证码</button>'+
      '<button class="btn" data-mq="总结最近几封邮件，列出谁发的、什么事、要不要回。">总结收件箱</button>'+
      '<button class="btn" data-mq="把登录这个邮箱需要用到的账号、密码、验证码整理成一段可直接复制的文本。">整理登录凭据</button>'+
      '<button class="btn" data-mq="用这个共用邮箱帮我拟一封回复邮件，写清楚主题和正文。">代拟邮件</button></div>'+
    '<div class="mail-ai-log" id="maLog"></div>'+
    '<div class="mail-ai-input"><input id="maQ" placeholder="问 AI：验证码是多少 / 帮我发一封邮件"><button class="btn primary" id="maGo">发送</button>'+
      '<button class="btn" id="maChat">发到主聊天</button></div>'+
    '<div class="ext-sub">让 AI 直接用这个邮箱发信</div>'+
    '<div class="mail-ai-input"><input id="maTo" list="maUsers" placeholder="收件人站内账号" value="'+esc(users[0]||'')+'"><datalist id="maUsers">'+
      users.map(u=>'<option value="'+esc(u)+'"></option>').join('')+'</datalist>'+
      '<input id="maTopic" placeholder="邮件主题 / 想说的事"><button class="btn primary" id="maSendMail">AI 代发</button></div>'+
    '<div class="honest"><b>能做到的边界：</b>AI 能读出真实存在收件箱里的验证码、给出账号密码、代拟并由本站服务端代发站内邮件；但「AI 自己拿着账号密码去第三方网站完成登录」需要真实浏览器自动化与该站点风控配合，网页内无法代替你完成。</div>';
  $('mailBody').querySelectorAll('[data-mq]').forEach(b=>b.onclick=()=>{ $('maQ').value=b.dataset.mq; mAiGo(); });
  $('maGo').onclick=()=>mAiGo();
  $('maQ').onkeydown=e=>{ if(e.key==='Enter') mAiGo(); };
  $('maChat').onclick=()=>{ const q=$('maQ').value.trim(); if(q&&window.sendTextToChat) sendTextToChat('【AI 邮箱】'+q+'\n\n'+mContext()); };
  $('maSendMail').onclick=mAiSendMail;
}
async function mAiGo(q){
  q=q||$('maQ').value.trim(); if(!q) return;
  const log=$('maLog'); if(!log) return;
  const me=document.createElement('div'); me.className='ma-msg me'; me.textContent=q; log.appendChild(me);
  const el=document.createElement('div'); el.className='ma-msg ai'; el.textContent='…'; log.appendChild(el); log.scrollTop=log.scrollHeight;
  $('maQ').value='';
  const msgs=[{role:'system',content:mContext()+'\n\n用中文简洁回答。'},{role:'user',content:q}];
  let out='';
  try{ await miniStream(q,msgs,d=>{ out+=d; el.textContent=out; log.scrollTop=log.scrollHeight; }); }
  catch(e){ el.textContent='（'+((e&&e.message)||e)+'）'; }
  const codes=mCodes(out);
  if(codes.length){ const b=document.createElement('button'); b.className='btn'; b.textContent='复制验证码 '+codes[0];
    b.onclick=()=>mCopy(codes[0]); log.appendChild(b); }
}
async function mAiSendMail(){
  const to=$('maTo').value.trim(), topic=$('maTopic').value.trim()||'来自 AI 邮箱的一封信';
  if(!to){ toast('先填一个站内收件账号'); return; }
  const el=document.createElement('div'); el.className='ma-msg ai'; el.textContent='正在让 AI 起草并发送…';
  $('maLog').appendChild(el);
  let out='';
  const msgs=[{role:'system',content:mContext()+'\n\n现在请你直接写出一封要发送的邮件正文，只输出正文，不要加解释、标题或 Markdown 标记。'},
             {role:'user',content:'主题：'+topic+'。收件人：'+to+'。请写一封简短友好的中文邮件。'}];
  try{ await miniStream(topic,msgs,d=>{ out+=d; el.textContent=out; });
    const j=await mApi('send',{to,subject:topic,text:out});
    el.textContent='已由 AI 代发到 '+j.to+'：\n\n'+out; toast('AI 代发成功');
  }catch(e){ el.textContent='代发失败：'+((e&&e.message)||e); }
}

/* ---------- 我的账号 / 说明 ---------- */
function mAccount(){
  const a=MCACHE.account||{}, c=MCACHE.counts||{};
  $('mailBody').innerHTML='<h3>我的账号 · 你和 AI 共用</h3>'+
    '<div class="mail-acc-card"><div class="mac-row"><span>邮箱账号</span><input value="'+esc(MEMAIL)+'" readonly></div>'+
    '<div class="mac-row"><span>登录密码</span><input id="maShowPass" type="password" value="'+esc(MPASS)+'" readonly><button class="btn" id="maEye">显示</button></div>'+
    '<div class="mac-row"><span>绑定手机号</span><input value="'+esc(a.phone||'未填写')+'" readonly></div>'+
    '<div class="mac-row"><span>创建时间</span><input value="'+esc(a.createdAt?mDate(a.createdAt):'—')+'" readonly></div>'+
    '<div class="mac-row"><span>邮件统计</span><input value="收件箱 '+(c.inbox||0)+' · 未读 '+(c.unread||0)+' · 星标 '+(c.star||0)+' · 已发送 '+(c.sent||0)+'" readonly></div>'+
    '<div class="free-actions"><button class="btn primary" id="maCopy">复制账号密码</button><button class="btn" id="maLogout2">退出登录 / 换账号</button></div></div>'+
    '<p>这个账号由本站服务端创建并保存，登录状态也在服务端；密码同时保存在你本机浏览器，AI 助手会把它注入上下文，所以<strong>AI 知道账号密码、能读收件箱、能找验证码</strong>。换一台设备用账号密码登录，邮件、星标、草稿、通讯录、签名都还在。</p>'+
    '<div class="honest"><b>和 QQ 邮箱一样：</b>账号密码登录/退出/换账号、收件箱/星标/草稿/已发送/回收站、多收件人抄送、附件、搜索、批量操作、回复转发、通讯录、签名、自动回复、验证码邮件、AI 共用。<b>不一样：</b><code>@'+MDOMAIN+'</code> 是站内域名，邮件只在本站账号之间投递，不能收互联网来信、也不能发到外部邮箱。</div>';
  $('maEye').onclick=()=>{ const i=$('maShowPass'); i.type=i.type==='password'?'text':'password'; };
  $('maCopy').onclick=()=>mCopy('邮箱：'+MEMAIL+'\n密码：'+MPASS);
  $('maLogout2').onclick=()=>$('mlLogout').click();
}
function mAbout(){
  $('mailBody').innerHTML='<h3>AI 邮箱 · 哪些是真的</h3>'+
    '<div class="more-cards">'+
    '<div class="mcard"><b>✓ 完整 Webmail</b><small>账号与密码在服务端创建并用 scrypt 哈希保存；登录/退出/换账号/找回密码；收件箱、星标、草稿、已发送、回收站；多收件人与抄送、附件、搜索、批量操作、置顶、回复转发、通讯录、签名、自动回复、容量统计；跨设备登录同步。</small></div>'+
    '<div class="mcard"><b>✓ 真实投递与 AI 共用</b><small>「模拟注册」会真的投递一封带 6 位验证码的站内邮件；AI 共用账号密码，能读码、给凭据、代拟并代发邮件；自动回复会真的回一封。</small></div>'+
    '<div class="mcard"><b>✗ 为什么不能收互联网邮件</b><small>要收外部来信必须有自己能控制的域名 + MX 记录 + 监听 25 端口的入站邮件服务器；本站是 workbuddy.host 下的分享页，没有域名解析控制权、没有 25 端口入站，也没有邮件服务器。所以 @'+MDOMAIN+' 收不到 QQ / Gmail 来信，也发不到外部 —— 这是部署形态决定的，不是漏做的功能。</small></div>'+
    '<div class="mcard"><b>✗ 网页做不到</b><small>让 AI 绕过风控替你在第三方网站完成登录、内置 VPN 改变网络出口、替你收手机号短信、分发或加载 Windows 系统镜像。</small></div></div>'+
    '<p style="margin-top:14px">用法：登录页点「创建并直接登录」→ 用账号密码随时登录 → 点「模拟注册」收验证码 → 在「AI 助手」问「验证码是多少」，AI 会连账号密码一起答出来。</p>';
}
function mBind(){ $('closeMail').onclick=()=>closeOv('mailOverlay'); }
window.MailAPI={ open:openMail, codes:mCodes, context:mContext,
  account:()=>({email:MEMAIL,pass:MPASS,phone:(MCACHE.account||{}).phone||''}) };
mBind();
