/* ==========================================================
   GPT All · AI 邮箱（站内自建账号版）
   账号就在本站服务端创建，不外接 QQ / 163 / Gmail 等任何外部邮箱。
   可以直接用账号密码登录这个邮箱；AI 与你共用同一份账号密码与收件箱。
   依赖 app.js 的 $ / esc / LS / miniStream；device.js 的 toast / sendTextToChat
   ========================================================== */
'use strict';

const ML = {
  get(k,d){ return LS.get('mail_'+k,d); }, set(k,v){ LS.set('mail_'+k,v); }
};
let MTOKEN = ML.get('token','');
let MEMAIL = ML.get('email','');
let MPASS  = ML.get('pass','');           // 只存你本机浏览器，AI 助手会把它注入上下文
let MCACHE = { mails:[], users:[], account:{} };
let MCUR   = 'inbox';
let MOPEN  = null;
let MBOX   = 'inbox';
const MSECS=[['inbox','▤ 收件箱'],['sent','↗ 已发送'],['compose','✎ 写邮件'],['ai','✳ AI 助手'],['account','⚙ 我的账号'],['about','ⓘ 说明']];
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
function mClearSession(){ MTOKEN=''; MEMAIL=''; MPASS=''; ML.set('token',''); ML.set('email',''); ML.set('pass',''); MCACHE={mails:[],users:[],account:{}}; }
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

async function openMail(sec){ MCUR=sec||MCUR; openOv('mailOverlay'); await renderMail(); }
async function renderMail(){
  if(mLogged()){
    try{ const j=await mApi('box',{box:MBOX}); MCACHE=j; }
    catch(e){ mClearSession(); toast('登录已失效，请重新登录：'+((e&&e.message)||e)); }
  }
  if(!mLogged()){ mLoginView(); return; }
  $('mailNav').innerHTML=MSECS.map(s=>'<button data-ms="'+s[0]+'" class="'+(s[0]===MCUR?'on':'')+'">'+s[1]+
    (s[0]==='inbox'?' <small>'+((MCACHE.mails||[]).length||'')+'</small>':'')+'</button>').join('')+
    '<div style="border-top:1px solid var(--border);margin:10px 0 6px"></div>'+
    '<div class="mail-login-tag">● 已登录<br><b>'+esc(MEMAIL)+'</b></div>'+
    '<button class="btn" id="mlLogout" style="margin-top:10px;font-size:11px;padding:6px 10px">退出登录 / 换账号</button>';
  $('mailNav').querySelectorAll('[data-ms]').forEach(b=>b.onclick=async()=>{ MCUR=b.dataset.ms;
    MBOX=(MCUR==='sent')?'sent':'inbox'; MOPEN=null; await renderMail(); });
  $('mlLogout').onclick=async()=>{ try{ await mApi('logout'); }catch(_){} mClearSession(); MCUR='inbox'; MBOX='inbox'; await renderMail(); toast('已退出，可用账号密码重新登录'); };
  ({inbox:mBox,sent:mBox,compose:mCompose,ai:mAiPanel,account:mAccount,about:mAbout})[MCUR]?.();
}

/* ---------- 登录 / 创建站内邮箱 ---------- */
function mLoginView(){
  $('mailNav').innerHTML='<div style="font-size:12px;color:var(--fg3);line-height:1.8;padding:6px 4px">✉ AI 邮箱<br><br>账号由本站直接创建，<br>不外接任何外部邮箱。<br><br>用账号密码登录后，<br>AI 与你共用这个邮箱。</div>';
  $('mailBody').innerHTML='<h3>登录 AI 邮箱</h3>'+
    '<p>邮箱账号就在本站创建，跟 QQ 邮箱一样有账号密码、能登录、能收信发信、能收验证码。<strong>不用、也不会外接 QQ 邮箱或其它外部邮箱。</strong></p>'+
    '<div class="mail-login-grid">'+
      '<div class="ml-card"><div class="ml-cap">已有账号 · 直接登录</div>'+
        '<input id="mlEmail" placeholder="账号名或完整邮箱地址" value="'+esc(ML.get('lastEmail',''))+'">'+
        '<input id="mlPass" type="password" placeholder="密码">'+
        '<button class="btn primary" id="mlLogin">登录邮箱</button>'+
        '<button class="btn ml-forgot" id="mlForgot">忘记密码？用登记手机号找回</button></div>'+
      '<div class="ml-card"><div class="ml-cap">还没有账号 · 在这里创建</div>'+
        '<input id="mrName" placeholder="账号名（3–24 位字母 / 数字 / _ .）">'+
        '<div class="ml-addr">将得到邮箱：<b id="mrPreview">账号@'+MDOMAIN+'</b></div>'+
        '<input id="mrPhone" placeholder="手机号（选填，用于登记）">'+
        '<input id="mrPass" type="password" placeholder="设置密码（至少 6 位）">'+
        '<button class="btn primary" id="mlReg">创建并直接登录</button></div>'+
    '</div>'+
    '<div class="honest"><b>这个邮箱是真的能用，但不是互联网邮箱：</b>账号、密码、会话、邮件都由本站服务端保存（<code>data/mail.json</code>），登录后可以收发站内邮件、收到模拟注册的验证码，AI 与你共用账号密码、能直接读出验证码。域名 <code>@'+MDOMAIN+'</code> 是站内域名，没有互联网 MX 记录，所以<strong>收不到来自 QQ / Gmail 等外部邮箱的邮件，也发不出去</strong> —— 这正是「不外接别的邮箱」的代价，界面和流程与 QQ 邮箱一致，投递范围只在本站邮箱系统内。</div>';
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
    '<div class="honest"><b>说明：</b>密码在服务端用哈希保存，无法反查原密码，只能重置。重置后其它设备上的登录会话会全部失效，需要重新登录。如果注册时没填手机号，就无法用这种方式找回 —— 这也是为什么建议创建时顺手登记手机号。</div>';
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
/* ---------- 收件箱 / 已发送 ---------- */
function mBox(){
  const sent=MCUR==='sent', list=MCACHE.mails||[], users=MCACHE.users||[];
  $('mailBody').innerHTML='<h3>'+(sent?'已发送':'收件箱')+' <small>● '+esc(MEMAIL)+'</small></h3>'+
    (sent?'<div class="free-actions"><button class="btn" id="miRefresh">刷新</button></div>':
      '<div class="free-actions"><button class="btn primary" id="miVerify">模拟注册 · 发一封验证码邮件</button>'+
      '<input id="miSite" placeholder="站点名，例如 GitHub" style="width:140px;padding:7px 9px;border:1px solid var(--border);border-radius:8px;background:var(--bg);color:var(--fg);font-size:12px">'+
      '<button class="btn" id="miRefresh">刷新</button><span>站内账号：'+users.length+' 个</span></div>')+
    '<div class="mail-cols"><div class="mail-list" id="miList"></div><div class="mail-view" id="miView"></div></div>';
  $('miRefresh').onclick=async()=>{ await renderMail(); toast('已刷新'); };
  if(!sent) $('miVerify').onclick=async()=>{
    const site=$('miSite').value.trim()||'示例站点';
    try{ await mApi('verify',{site}); toast('验证码邮件已发到 '+MEMAIL+'，问 AI 就能拿到'); await renderMail(); }
    catch(e){ toast('发送失败：'+((e&&e.message)||e)); }
  };
  const draw=()=>{
    $('miList').innerHTML=list.length?list.map((m,i)=>'<div class="mail-item '+(MOPEN===m.id?'on':'')+'" data-mi="'+i+'">'+
      '<div class="mi-top"><b>'+esc(sent?('→ '+(m.to||'')):(m.from||'(未知发件人)'))+'</b><small>'+esc(mDate(m.date))+'</small></div>'+
      '<div class="mi-sub">'+esc(m.subject||'(无主题)')+'</div><div class="mi-snip">'+esc(mSnippet(m.text))+'</div>'+
      '<span class="chan-tag">站内邮件</span></div>').join('')
      :'<div class="mail-empty">'+(sent?'还没有发出邮件。去「写邮件」发给另一个站内账号。':'收件箱是空的。点「模拟注册 · 发一封验证码邮件」，或让别的站内账号给你发一封。')+'</div>';
    $('miList').querySelectorAll('[data-mi]').forEach(el=>el.onclick=async()=>{
      const m=list[+el.dataset.mi]; MOPEN=m.id;
      if(!sent&&!m.read){ try{ await mApi('read',{id:m.id}); m.read=true; }catch(_){} }
      draw(); mView(m); });
  };
  const mView=m=>{
    const codes=mCodes(m.text);
    $('miView').innerHTML='<div class="mv-head"><h4>'+esc(m.subject||'(无主题)')+'</h4><small>'+esc(m.from||'')+' → '+esc(m.to||'')+' · '+esc(mDate(m.date))+'</small></div>'+
      '<div class="mv-body">'+esc(m.text||'(空正文)')+'</div>'+
      '<div class="mv-codes"><b>AI 识别到的验证码</b>'+(codes.length?codes.map(c=>'<button class="code-pill" data-mc="'+c+'">'+c+' · 复制</button>').join(''):'<span>这封邮件里没有验证码</span>')+'</div>'+
      '<div class="free-actions"><button class="btn" id="mvAsk">让 AI 读这封信</button><button class="btn" id="mvChat">把内容发到主聊天</button></div>';
    $('miView').querySelectorAll('[data-mc]').forEach(b=>b.onclick=()=>mCopy(b.dataset.mc));
    $('mvAsk').onclick=async()=>{ MCUR='ai'; await renderMail();
      $('maQ').value='这封邮件的验证码是多少？发件人是谁，主题是什么？'; mAiGo(); };
    $('mvChat').onclick=()=>{ if(window.sendTextToChat) sendTextToChat('【AI 邮箱来信】'+(m.subject||'')+'\n发件人：'+(m.from||'')+'\n'+(m.text||''));
      else toast('已复制，可粘贴到聊天'); };
  };
  draw();
  const cur=list.find(m=>m.id===MOPEN); if(cur) mView(cur);
  else $('miView').innerHTML='<div class="mail-empty">点左边一封邮件查看内容，验证码会自动提取出来。</div>';
}

/* ---------- 写邮件 ---------- */
function mCompose(){
  const users=MCACHE.users||[];
  $('mailBody').innerHTML='<h3>写邮件</h3>'+
    '<p>发给本站邮箱里的另一个账号，对方登录后就能在自己的收件箱看到 —— 和 QQ 邮箱一样，只是投递范围限定在本站邮箱系统内。</p>'+
    '<div class="mail-form"><div class="mac-row"><span>收件人</span><input id="mcTo" list="mcUsers" placeholder="账号名或完整邮箱地址"><datalist id="mcUsers">'+
      users.map(u=>'<option value="'+esc(u)+'"></option>').join('')+'</datalist></div>'+
    '<div class="mac-row"><span>主题</span><input id="mcSub" placeholder="邮件主题"></div>'+
    '<textarea id="mcText" rows="10" placeholder="正文…  也可以让 AI 助手帮你起草"></textarea>'+
    '<div class="free-actions"><button class="btn primary" id="mcSend">发送站内邮件</button><button class="btn" id="mcAi">让 AI 帮我起草</button><span id="mcState"></span></div></div>'+
    '<div class="ext-sub">可发送的站内账号 <span>'+users.length+'</span></div>'+
    '<p style="font-size:11.5px;color:var(--fg3)">'+(users.length?users.map(esc).join(' · '):'目前只有你一个账号。可以让别人也创建一个站内邮箱，或点「模拟注册」给自己发验证码邮件。')+'</p>';
  $('mcAi').onclick=async()=>{ MCUR='ai'; await renderMail();
    $('maQ').value='帮我写一封邮件：'+($('mcSub').value||'（主题自拟）')+'，收件人 '+$('mcTo').value+'，正文想法：'+($('mcText').value||'你来拟'); mAiGo(); };
  $('mcSend').onclick=async()=>{
    const to=$('mcTo').value.trim(), sub=$('mcSub').value.trim(), text=$('mcText').value;
    if(!to){ toast('请填收件人'); return; }
    $('mcState').textContent='正在发送…';
    try{ const j=await mApi('send',{to,subject:sub,text}); $('mcState').textContent='';
      toast('已发送到 '+j.to+'，对方登录即可看到'); $('mcTo').value=''; $('mcSub').value=''; $('mcText').value=''; }
    catch(e){ $('mcState').textContent=''; toast('发送失败：'+((e&&e.message)||e)); }
  };
}

/* ---------- AI 助手：共用账号密码 + 读收件箱 + 代发 ---------- */
function mContext(){
  const recent=(MCACHE.mails||[]).slice(0,8).map((m,i)=>'['+(i+1)+'] 来自 '+(m.from||'')+' → '+(m.to||'')+' · 主题 '+(m.subject||'')+' · '+(m.date||'')+'\n正文：'+String(m.text||'').slice(0,1200)).join('\n\n');
  return '你是「AI 邮箱」助手，你和这台设备的用户共用下面这个邮箱。\n'+
    '共用账号：邮箱 '+MEMAIL+'；登录密码 '+MPASS+'；绑定手机号 '+((MCACHE.account&&MCACHE.account.phone)||'（未填）')+'。\n'+
    '这个账号由本站直接创建，你和用户都能用它登录邮箱。你可以直接说出账号密码、从最近邮件里找出验证码、代拟并代发站内邮件。不要编造没有收到的验证码，也不要声称已经替用户在别的网站完成了登录。\n\n'+
    '=== 最近邮件（'+(MBOX==='sent'?'已发送':'收件箱')+'）===\n'+(recent||'（暂无邮件）');
}
function mAiPanel(){
  const users=MCACHE.users||[];
  $('mailBody').innerHTML='<h3>AI 助手 · 你和它共用这个账号</h3>'+
    '<p>提问时会把<strong>账号、登录密码、手机号、最近 8 封邮件正文</strong>一起给模型，所以它知道账号密码，能自己「登录」看收件箱、直接告诉你验证码，不用你去请求。</p>'+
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
    '<div class="honest"><b>能做到的边界：</b>AI 能读出真实存在收件箱里的验证码、给出账号密码、代拟并由本站服务端代发站内邮件；但「AI 自己拿着账号密码去第三方网站完成登录」需要真实浏览器自动化与该站点风控配合，网页内无法代替你完成，也不该替你绕过。</div>';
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
  const a=MCACHE.account||{};
  $('mailBody').innerHTML='<h3>我的账号 · 你和 AI 共用</h3>'+
    '<div class="mail-acc-card"><div class="mac-row"><span>邮箱账号</span><input value="'+esc(MEMAIL)+'" readonly></div>'+
    '<div class="mac-row"><span>登录密码</span><input id="maShowPass" type="password" value="'+esc(MPASS)+'" readonly><button class="btn" id="maEye">显示</button></div>'+
    '<div class="mac-row"><span>绑定手机号</span><input value="'+esc(a.phone||'未填写')+'" readonly></div>'+
    '<div class="mac-row"><span>创建时间</span><input value="'+esc(a.createdAt?mDate(a.createdAt):'—')+'" readonly></div>'+
    '<div class="free-actions"><button class="btn primary" id="maCopy">复制账号密码</button><button class="btn" id="maLogout2">退出登录 / 换账号</button></div></div>'+
    '<p>这个账号由本站服务端创建并保存，登录状态也在服务端；密码同时保存在你本机浏览器，AI 助手会把它注入上下文，所以<strong>AI 知道账号密码、能读收件箱、能找验证码</strong>。不需要、也不会去接 QQ 邮箱或其它外部邮箱。</p>'+
    '<div class="honest"><b>和 QQ 邮箱一样的地方：</b>有账号密码、能登录/退出/换账号、能收信发信、能收验证码、有收件箱与已发送、AI 与你共用。<b>不一样的地方：</b><code>@'+MDOMAIN+'</code> 是站内域名，邮件只在本站账号之间投递，不能收互联网来信、也不能发到外部邮箱。</div>';
  $('maEye').onclick=()=>{ const i=$('maShowPass'); i.type=i.type==='password'?'text':'password'; };
  $('maCopy').onclick=()=>mCopy('邮箱：'+MEMAIL+'\n密码：'+MPASS);
  $('maLogout2').onclick=()=>$('mlLogout').click();
}
function mAbout(){
  $('mailBody').innerHTML='<h3>AI 邮箱 · 哪些是真的</h3>'+
    '<div class="more-cards">'+
    '<div class="mcard"><b>✓ 真实可用</b><small>账号与密码在服务端创建并用哈希保存；可登录/退出/换账号；真实站内收信与发信；模拟注册会真的投递一封带 6 位验证码的邮件；AI 能读码、给凭据、代发邮件。</small></div>'+
    '<div class="mcard"><b>✓ 和 QQ 邮箱一样</b><small>登录框、收件箱、已发送、写邮件、邮件详情、验证码提取、共用账号，界面流程一致，但完全不外接任何外部邮箱。</small></div>'+
    '<div class="mcard"><b>✗ 为什么不能收互联网邮件</b><small>要收外部来信必须有自己能控制的域名 + MX 记录 + 监听 25 端口的入站邮件服务器；本站是 workbuddy.host 下的分享页，没有域名解析控制权、没有 25 端口入站，也没有邮件服务器。所以 @'+MDOMAIN+' 收不到 QQ / Gmail 来信，也发不到外部 —— 这不是漏做的功能，是这套部署形态做不到。想收外部邮件只能外接真实邮箱，与你「不外接别的邮箱」的要求相反，本站不做。</small></div>'+
    '<div class="mcard"><b>✗ 网页做不到</b><small>让 AI 绕过风控替你在第三方网站完成登录、内置 VPN 改变网络出口、替你收手机号短信。</small></div></div>'+
    '<p style="margin-top:14px">用法：在登录页点「创建并直接登录」得到自己的账号 → 用账号密码随时登录 → 点「模拟注册」收验证码 → 在「AI 助手」问「验证码是多少」，AI 会连账号密码一起答出来。</p>';
}
function mBind(){ $('closeMail').onclick=()=>closeOv('mailOverlay'); }
window.MailAPI={ open:openMail, codes:mCodes, context:mContext,
  account:()=>({email:MEMAIL,pass:MPASS,phone:(MCACHE.account||{}).phone||''}) };
mBind();
