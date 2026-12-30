/* ==========================================================
   GPT All · 我的（工作台账号 / 设置 / 语言 / 头像 / 下载桌面版）
   依赖 app.js 的 $ / esc / LS / S / byId / MODELS / downloadBlob / renderAll / toast
   ========================================================== */
'use strict';
const MI = { get(k,d){ return LS.get('mine_'+k,d); }, set(k,v){ LS.set('mine_'+k,v); } };
let UTOKEN = MI.get('token','');
let UUSER  = MI.get('user',null);
let UCUR   = 'home';
let UAVATAR= '';
const UDEF={lang:'zh',theme:'light',font:14,sideW:260,model:'openai',effort:'high',
  compact:false,sideOpen:true,autoScroll:true,floatTip:true,
  accent:'#0f766e',sendKey:'enter',showStats:true,showModelTag:true,sound:false,
  uploadLog:true,cloudSync:true,attachHint:false,
  videoSec:10,videoShots:'auto',videoCut:'hard',videoAiScript:true,bubbleW:760};
let USET=Object.assign({},UDEF,MI.get('settings',{}));
const UPLATS=[
  ['windows','Windows','▣','桌面快捷方式 + 单文件网页版'],
  ['mac','Mac','◈','桌面快捷方式 + 单文件网页版'],
  ['iphone','iPhone','▯','添加到主屏幕后全屏使用'],
  ['ipad','iPad','▤','添加到主屏幕后全屏使用'],
  ['android','安卓','◎','单文件网页版 + 添加到主屏幕'],
  ['harmony','鸿蒙','◉','单文件网页版 + 添加到主屏幕'],
  ['linux','Linux','≡','单文件网页版'],
  ['chromeos','ChromeOS','▥','单文件网页版']
];
const ULANGS=[['zh','简体中文'],['en','English'],['ja','日本語']];
/* 轻量界面语言字典：覆盖主要可枚举文案 */
const LANG={
  en:{newChat:'New chat',search:'Search all chats…',mine:'Mine',browser:'AI Browser',mail:'AI Mail',more:'More',ext:'Extensions',settings:'Access settings',
    tasks:'Task column',input:'Message GPT All…',welcome:'All versions, one place',welcomeDesc:'All popular models in one place.',
    free:'Fully free · data stays on this device',effort:'Reasoning',compare:'Compare',download:'Download desktop'},
  ja:{newChat:'新しいチャット',search:'すべての会話を検索…',mine:'マイページ',browser:'AI ブラウザ',mail:'AI メール',more:'もっと',ext:'拡張',settings:'接続設定',
    tasks:'タスク',input:'GPT All にメッセージ…',welcome:'すべてのバージョンを一か所に',welcomeDesc:'人気モデルを一か所に。',
    free:'完全無料 · データは端末内のみ',effort:'推論',compare:'比較',download:'デスクトップ版'}
};
function uApi(path,extra){
  return fetch('/api/user/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(Object.assign({token:UTOKEN},extra||{}))}).then(async r=>{
      let j={}; try{ j=await r.json(); }catch(_){ throw new Error('服务端返回异常（HTTP '+r.status+'）'); }
      if(!r.ok||!j.ok) throw new Error((j.error&&j.error.message)||('HTTP '+r.status));
      return j;
    });
}
function uLogged(){ return !!UTOKEN; }
function uSet(u){ UUSER=u; MI.set('user',u); }
function uSession(token,u){ UTOKEN=token; MI.set('token',token); uSet(u);
  try{ window.onMineSessionChange&&window.onMineSessionChange(token,u); }catch(e){ console.warn('session hook',e); } }
function uClear(){ UTOKEN=''; UUSER=null; MI.set('token',''); MI.set('user',null);
  try{ window.onMineSessionChange&&window.onMineSessionChange('',null); }catch(e){ console.warn('session hook',e); } }
window.MineState={ get token(){ return UTOKEN; }, get user(){ return UUSER; },
  get settings(){ return USET; }, set settings(v){ USET=Object.assign({},UDEF,v||{}); applySettings(); } };

/* ---------- 设置应用 ---------- */
function applySettings(){
  MI.set('settings',USET);
  document.body.classList.toggle('dark',USET.theme==='dark');
  document.body.classList.toggle('compact',!!USET.compact);
  document.documentElement.style.setProperty('--uiFont',(USET.font||14)+'px');
  document.documentElement.style.setProperty('--sideW',(USET.sideW||260)+'px');
  const r=$('sideResizer'); if(r) r.style.left=(USET.sideW||260)-4+'px';
  try{ if(S.theme!==USET.theme){ S.theme=USET.theme; LS.set('theme',USET.theme); } }catch(_){}
  applyLang(USET.lang);
  /* 新增设置：主题色、气泡宽度、显示项、发送方式 */
  const ac=USET.accent||'#0f766e';
  document.documentElement.style.setProperty('--accent',ac);
  document.documentElement.style.setProperty('--accent-soft',ac+'22');
  document.documentElement.style.setProperty('--bubbleW',(USET.bubbleW||760)+'px');
  document.body.classList.toggle('no-stats',USET.showStats===false);
  document.body.classList.toggle('no-model-tag',USET.showModelTag===false);
  const ta=$('input');
  if(ta){ ta.onkeydown=e=>{
    if(e.key==='/'&&!e.target.value){ renderPrompts(); $('promptOverlay').classList.add('show'); return; }
    const enter=e.key==='Enter'&&!e.shiftKey&&!e.isComposing;
    if(!enter) return;
    if(USET.sendKey==='ctrl'?(e.ctrlKey||e.metaKey):!(e.ctrlKey||e.metaKey)){ e.preventDefault(); send(); }
  }; }
  try{ window.onMineSettings&&window.onMineSettings(USET); }catch(_){ }
}
/* 侧栏按钮文案：按 id 精确绑定，不依赖 DOM 顺序（新增入口不会再串位） */
const SIDE_IDS=['openMineBtn','openBrowserBtn','openYtBtn','openBiliBtn','openMailBtn','openVM','openVMReal','openDownload','openMore','openExt','openSettings'];
const SIDE_ZH={openMineBtn:'我的',openBrowserBtn:'Edge 真浏览器',openYtBtn:'YouTube',openBiliBtn:'哔哩哔哩',
  openMailBtn:'AI 邮箱',openVM:'GPT ALL OS',openVMReal:'真实 x86 虚拟机',openDownload:'网页版 / 桌面版下载',
  openMore:'更多',openExt:'扩展',openSettings:'接入设置'};
const SIDE_LANG={
  en:{openMineBtn:'Mine',openBrowserBtn:'Edge browser',openYtBtn:'YouTube',openBiliBtn:'Bilibili',
    openMailBtn:'AI Mail',openVM:'GPT ALL OS',openVMReal:'Real x86 VM',openDownload:'Web / desktop download',
    openMore:'More',openExt:'Extensions',openSettings:'Access settings'},
  ja:{openMineBtn:'マイページ',openBrowserBtn:'Edge ブラウザ',openYtBtn:'YouTube',openBiliBtn:'ビリビリ',
    openMailBtn:'AI メール',openVM:'GPT ALL OS',openVMReal:'x86 仮想マシン',openDownload:'Web / デスクトップ版',
    openMore:'もっと',openExt:'拡張',openSettings:'接続設定'}
};
function uSetSideLabel(id,txt){
  const b=$(id); if(!b) return;
  const sp=b.querySelector('span'), sm=b.querySelector('small');
  b.innerHTML=(sp?sp.outerHTML:'')+' '+txt+(sm?' '+sm.outerHTML:'');
}
function uSetSideLang(l){
  const map=l==='zh'?SIDE_ZH:(SIDE_LANG[l]||{});
  SIDE_IDS.forEach(id=>uSetSideLabel(id,map[id]||SIDE_ZH[id]));
}
function applyLang(l){
  if(l==='zh'){ /* 中文为默认，刷新恢复由下方 restore 完成 */ uRestoreZh(); return; }
  const d=LANG[l]; if(!d) return;
  const set=(id,txt,attr)=>{ const e=$(id); if(e){ if(attr) e.setAttribute(attr,txt); else e.textContent=txt; } };
  const nc=$('newChatBtn'); if(nc) nc.innerHTML='<span>＋</span> '+d.newChat;
  set('searchInput',d.search,'placeholder');
  set('input',d.input,'placeholder');
  set('welcomeDesc',d.welcomeDesc);
  const w=document.querySelector('#welcome h1'); if(w) w.textContent=d.welcome;
  uSetSideLang(l);
  const eb=$('effortBtn'); if(eb) eb.innerHTML='⚡ <span id="effortLabel">'+USET.effort+'</span>';
  const cb=$('compareBtn'); if(cb) cb.textContent='⇄ '+d.compare;
  const th=document.querySelector('.side-task-head'); if(th) th.textContent=d.tasks;
}
function uRestoreZh(){
  const set=(id,txt,attr)=>{ const e=$(id); if(e){ if(attr) e.setAttribute(attr,txt); else e.textContent=txt; } };
  const nc=$('newChatBtn'); if(nc) nc.innerHTML='<span>＋</span> 新建对话';
  set('searchInput','搜索所有对话…','placeholder');
  set('input','给 GPT All 发消息…  / 唤出提示词库','placeholder');
  set('welcomeDesc','全版本热门模型，一个地方。');
  const w=document.querySelector('#welcome h1'); if(w) w.textContent='所有版本，一个地方';
  uSetSideLang('zh');
  const th=document.querySelector('.side-task-head'); if(th) th.textContent='任务专栏';
}

/* ---------- 入口 ---------- */
async function openMine(sec){ UCUR=sec||UCUR; openOv('mineOverlay'); await uRender(); }
async function uRender(){
  if(uLogged()){
    try{ const j=await uApi('me'); uSet(j.user);
      if(j.user.settings&&Object.keys(j.user.settings).length){ USET=Object.assign({},UDEF,j.user.settings); applySettings(); } }
    catch(e){ uClear(); toast('登录已失效，请重新登录'); }
  }
  if(!uLogged()){ uAuthView(); return; }
  const nav=[['home','◉ 我的主页'],['settings','⚙ 设置'],['download','⇩ 下载桌面版'],['security','⚿ 账号安全']];
  $('mineNav').innerHTML=nav.map(n=>'<button data-us="'+n[0]+'" class="'+(n[0]===UCUR?'on':'')+'">'+n[1]+'</button>').join('')+
    '<div style="border-top:1px solid var(--border);margin:10px 0 6px"></div>'+
    '<div class="mail-login-tag">● '+esc(UUSER.nick||UUSER.name)+'<br><b>'+esc(UUSER.name)+'</b></div>';
  $('mineNav').querySelectorAll('[data-us]').forEach(b=>b.onclick=async()=>{ UCUR=b.dataset.us; await uRender(); });
  ({home:uHome,settings:uSettings,download:uDownloadView,security:uSecurity})[UCUR]?.();
}
function uHead(title){ return '<h3>'+title+'</h3>'; }

/* ---------- 登录 / 注册 / 忘记密码 ---------- */
let UAUTH='login';
function uAuthView(){
  const tabs=[['login','登录'],['register','创建账号'],['recover','忘记密码']];
  $('mineNav').innerHTML=tabs.map(t=>'<button data-ua="'+t[0]+'" class="'+(t[0]===UAUTH?'on':'')+'">'+t[1]+'</button>').join('')+
    '<div style="border-top:1px solid var(--border);margin:10px 0 6px"></div>'+
    '<div style="font-size:11px;color:var(--fg3);padding:6px;line-height:1.8">账号由本站服务端创建，<br>支持姓名/账号名 + 密码，<br>也可绑定手机号或邮箱登录。</div>';
  $('mineNav').querySelectorAll('[data-ua]').forEach(b=>b.onclick=()=>{ UAUTH=b.dataset.ua; uAuthView(); });
  if(UAUTH==='recover') return uRecoverView();
  const reg=UAUTH==='register';
  $('mineBody').innerHTML='<h3>'+(reg?'创建账号':'登录账号')+'</h3>'+
    '<p>'+(reg?'直接输入姓名（或账号名）和密码就能创建，也可以绑定手机号 / 邮箱，以后用它们登录，还能上传头像。':'可以用账号名、姓名拼音、绑定的手机号或邮箱登录。')+'</p>'+
    '<div class="ml-card" style="max-width:460px"><div class="ml-cap">'+(reg?'新账号':'登录')+'</div>'+
      '<input id="uaName" placeholder="'+(reg?'账号名 / 姓名（2–24 位字母数字 _ .）':'账号名 / 手机号 / 邮箱')+'" value="'+esc(reg?'':MI.get('lastName',''))+'">'+
      '<input id="uaPass" type="password" placeholder="密码（至少 6 位）">'+
      (reg?'<input id="uaPhone" placeholder="手机号（选填，用于找回密码）"><input id="uaEmail" placeholder="邮箱（选填，可用于登录）">'+
        '<div class="u-avatar-row"><div class="u-avatar" id="uaAvaBox">◉</div><label class="btn" for="uaAva">上传头像</label><input id="uaAva" type="file" accept="image/*" hidden><small>头像会压缩后存在你的账号里</small></div>':'')+
      '<button class="btn primary" id="uaGo">'+(reg?'创建并登录':'登录')+'</button><span id="uaState"></span></div>'+
    '<div class="honest"><b>账号说明：</b>密码在服务端用哈希保存，不会明文存储。这个「我的」账号负责工作台设置、语言、桌面版下载；AI 邮箱是另一套站内账号，两边独立。忘记密码时用注册时登记的手机号重设，本站不接短信网关，不会发短信验证码。</div>';
  if(reg){
    $('uaAva').onchange=e=>{ const f=e.target.files[0]; if(!f) return;
      const rd=new FileReader(); rd.onload=()=>{ const im=new Image(); im.onload=()=>{
        const c=document.createElement('canvas'); c.width=c.height=96;
        const x=c.getContext('2d'); x.fillStyle='#e3f2f0'; x.fillRect(0,0,96,96);
        x.drawImage(im,0,0,96,96); UAVATAR=c.toDataURL('image/jpeg',0.8);
        $('uaAvaBox').innerHTML='<img src="'+UAVATAR+'">'; }; im.src=rd.result; }; rd.readAsDataURL(f); };
  }
  $('uaGo').onclick=async()=>{
    const name=$('uaName').value.trim(), pass=$('uaPass').value;
    if(!name||!pass){ toast('请填账号和密码'); return; }
    $('uaState').textContent='处理中…';
    try{
      const extra=reg?{phone:$('uaPhone').value.trim(),email:$('uaEmail').value.trim(),avatar:UAVATAR,settings:USET}:{};
      const j=await uApi(reg?'register':'login',Object.assign({name:name,account:name,pass},extra));
      uSession(j.token,j.user); MI.set('lastName',name);
      if(j.user.settings) USET=Object.assign({},UDEF,j.user.settings);
      applySettings(); $('uaState').textContent=''; toast((reg?'账号已创建并登录：':'登录成功：')+j.user.name);
      UCUR='home'; await uRender();
    }catch(e){ $('uaState').textContent=''; toast((reg?'创建失败：':'登录失败：')+((e&&e.message)||e)); }
  };
  $('uaPass').onkeydown=e=>{ if(e.key==='Enter') $('uaGo').click(); };
}
function uRecoverView(){
  $('mineBody').innerHTML='<h3>忘记密码</h3><p>用注册时登记的手机号验证，然后设置新密码。</p>'+
    '<div class="ml-card" style="max-width:460px"><div class="ml-cap">重设密码</div>'+
      '<input id="urName" placeholder="账号名 / 手机号 / 邮箱"><input id="urPhone" placeholder="注册时登记的手机号">'+
      '<input id="urPass" type="password" placeholder="新密码（至少 6 位）"><input id="urPass2" type="password" placeholder="再输一次">'+
      '<button class="btn primary" id="urGo">重设密码</button><span id="urState"></span></div>'+
    '<div class="honest">重设后其它设备上的登录会话全部失效。如果注册时没填手机号，就无法用这种方式找回。</div>';
  $('urGo').onclick=async()=>{
    const account=$('urName').value.trim(), phone=$('urPhone').value.trim(), p1=$('urPass').value, p2=$('urPass2').value;
    if(!account||!phone||!p1){ toast('请填完整'); return; }
    if(p1!==p2){ toast('两次密码不一致'); return; }
    try{ await uApi('recover',{account,phone,newPass:p1}); uClear(); toast('密码已重设，请重新登录'); UAUTH='login'; uAuthView(); }
    catch(e){ toast('找回失败：'+((e&&e.message)||e)); }
  };
}

/* ---------- 我的主页 ---------- */
function uHome(){
  const u=UUSER||{};
  $('mineBody').innerHTML=uHead('我的主页')+
    '<div class="u-profile"><div class="u-avatar big" id="upAva">'+(u.avatar?'<img src="'+esc(u.avatar)+'">':'◉')+'</div>'+
    '<div><h2>'+esc(u.nick||u.name)+'</h2><p>账号 '+esc(u.name)+' · '+esc(u.createdAt?new Date(u.createdAt).toLocaleDateString('zh-CN'):'')+' 创建</p>'+
    '<p>手机号 '+esc(u.phone||'未绑定')+' · 邮箱 '+esc(u.email||'未绑定')+'</p></div></div>'+
    '<div class="more-cards"><div class="mcard"><b>⚙ 设置</b><small>语言、主题、字号、侧栏宽度、默认模型与档位</small><button class="btn" id="upSet">打开设置</button></div>'+
    '<div class="mcard"><b>⇩ 下载桌面版</b><small>Windows / Mac / 苹果 / 鸿蒙 / 安卓 / Linux，自动识别设备</small><button class="btn" id="upDl">去下载</button></div>'+
    '<div class="mcard"><b>✉ AI 邮箱</b><small>站内自建邮箱账号，可直接登录收发</small><button class="btn" id="upMail">打开邮箱</button></div>'+
    '<div class="mcard"><b>☁ 设备中心</b><small>切到本地电脑 / 手机，还有更多移动端功能</small><button class="btn" id="upDev">设备中心</button></div></div>';
  $('upSet').onclick=async()=>{ UCUR='settings'; await uRender(); };
  $('upDl').onclick=async()=>{ UCUR='download'; await uRender(); };
  $('upMail').onclick=()=>window.MailAPI&&window.MailAPI.open();
  $('upDev').onclick=()=>openDevice();
}

/* ---------- 设置 ---------- */
function uSettings(){
  const opt=(arr,cur)=>arr.map(x=>'<option value="'+(Array.isArray(x)?x[0]:x)+'"'+(String(Array.isArray(x)?x[0]:x)===String(cur)?' selected':'')+'>'+esc(Array.isArray(x)?x[1]:x)+'</option>').join('');
  const modelOpts=MODELS.filter(m=>m.kind==='chat').slice(0,40).map(m=>[m.id,m.name]);
  $('mineBody').innerHTML=uHead('设置 · 自由度与数据')+
    '<div class="ext-sub">外观与界面</div><div class="u-set-grid">'+
    '<div class="u-set"><label>界面语言</label><select id="usLang">'+opt(ULANGS,USET.lang)+'</select><small>侧栏、顶栏与输入框文案</small></div>'+
    '<div class="u-set"><label>主题</label><select id="usTheme">'+opt([['light','浅色'],['dark','深色']],USET.theme)+'</select></div>'+
    '<div class="u-set"><label>主题强调色</label><select id="usAccent">'+opt([['#0f766e','青绿（默认）'],['#2563eb','蓝'],['#7c3aed','紫'],['#db2777','粉'],['#ea580c','橙'],['#16a34a','绿']],USET.accent)+'</select></div>'+
    '<div class="u-set"><label>正文字号</label><select id="usFont">'+opt([12,13,14,16,18],USET.font)+'</select></div>'+
    '<div class="u-set"><label>对话气泡宽度</label><select id="usBubbleW">'+opt([600,760,900,1100],USET.bubbleW)+'</select></div>'+
    '<div class="u-set"><label>侧栏宽度</label><select id="usSideW">'+opt([220,260,320,380],USET.sideW)+'</select></div>'+
    '<div class="u-set"><label>紧凑模式</label><select id="usCompact">'+opt([['0','关闭'],['1','开启']],USET.compact?'1':'0')+'</select></div>'+
    '<div class="u-set"><label>侧栏默认展开</label><select id="usSideOpen">'+opt([['1','展开'],['0','收起']],USET.sideOpen?'1':'0')+'</select></div>'+
    '</div>'+
    '<div class="ext-sub">对话与模型</div><div class="u-set-grid">'+
    '<div class="u-set"><label>默认模型</label><select id="usModel">'+opt(modelOpts,USET.model)+'</select></div>'+
    '<div class="u-set"><label>默认推理档位</label><select id="usEffort">'+opt(['none','low','medium','high','xhigh','ultra'],USET.effort)+'</select></div>'+
    '<div class="u-set"><label>发送快捷键</label><select id="usSendKey">'+opt([['enter','Enter 发送 / Shift+Enter 换行'],['ctrl','Ctrl(⌘)+Enter 发送']],USET.sendKey)+'</select></div>'+
    '<div class="u-set"><label>显示 token / 耗时</label><select id="usShowStats">'+opt([['1','显示'],['0','隐藏']],USET.showStats?'1':'0')+'</select></div>'+
    '<div class="u-set"><label>显示模型 / 通道标签</label><select id="usShowModelTag">'+opt([['1','显示'],['0','隐藏']],USET.showModelTag?'1':'0')+'</select></div>'+
    '<div class="u-set"><label>回复完成提示音</label><select id="usSound">'+opt([['0','关闭'],['1','开启']],USET.sound?'1':'0')+'</select></div>'+
    '</div>'+
    '<div class="ext-sub">账号同步与上传</div><div class="u-set-grid">'+
    '<div class="u-set"><label>记录上传日志</label><select id="usUploadLog">'+opt([['1','记录'],['0','不记录']],USET.uploadLog?'1':'0')+'</select><small>只记文件名 / 大小 / 动作，不记内容</small></div>'+
    '<div class="u-set"><label>登录后同步对话</label><select id="usCloudSync">'+opt([['1','开启'],['0','关闭']],USET.cloudSync?'1':'0')+'</select><small>关闭后登录也只用本机会话</small></div>'+
    '<div class="u-set"><label>上传后提示 AI 分析</label><select id="usAttachHint">'+opt([['0','关闭'],['1','开启']],USET.attachHint?'1':'0')+'</select></div>'+
    '</div>'+
    '<div class="ext-sub">视频生成默认</div><div class="u-set-grid">'+
    '<div class="u-set"><label>默认时长</label><select id="usVideoSec">'+opt([5,10,20,30,45,60],USET.videoSec)+'</select></div>'+
    '<div class="u-set"><label>默认镜头数</label><select id="usVideoShots">'+opt([['auto','自动'],[4,4],[6,6],[8,8],[12,12]],USET.videoShots)+'</select></div>'+
    '<div class="u-set"><label>默认镜头切换</label><select id="usVideoCut">'+opt([['hard','硬切'],['fade','淡入淡出'],['dissolve','交叉溶解']],USET.videoCut)+'</select></div>'+
    '<div class="u-set"><label>AI 写分镜脚本</label><select id="usVideoAiScript">'+opt([['1','开启'],['0','关闭（更快）']],USET.videoAiScript?'1':'0')+'</select></div>'+
    '</div>'+
    '<div class="free-actions"><button class="btn primary" id="usSave">保存设置到账号</button>'+
      '<button class="btn" id="usExport">导出全部数据</button><button class="btn" id="usReset">恢复默认设置</button><span id="usState"></span></div>'+
    '<div class="ext-sub">上传日志 <span id="usLogCount"></span></div>'+
    '<div class="free-actions"><button class="btn" id="usLogView">查看本机日志</button><button class="btn" id="usLogExport">导出日志</button>'+
      '<button class="btn" id="usLogUpload">上传日志到服务端</button><button class="btn" id="usLogServer">查看服务端日志</button>'+
      '<button class="btn" id="usLogClear">清空本机日志</button></div>'+
    '<div id="usLogBox" class="log-box" style="display:none"></div>'+
    '<div class="honest"><b>设置存哪：</b>先存在本机浏览器，点「保存设置到账号」后同步到服务端账号，换设备登录会自动带过来。日志上报只发文件名、大小、动作与时间，不会上传文件内容；服务端日志可由所有访客查看（脱敏），不想留痕就把「记录上传日志」关掉。</div>';
  const ids=['usLang','usTheme','usAccent','usFont','usBubbleW','usSideW','usCompact','usSideOpen',
    'usModel','usEffort','usSendKey','usShowStats','usShowModelTag','usSound',
    'usUploadLog','usCloudSync','usAttachHint','usVideoSec','usVideoShots','usVideoCut','usVideoAiScript'];
  const upd=()=>{
    const v=id=>$(id).value;
    Object.assign(USET,{lang:v('usLang'),theme:v('usTheme'),accent:v('usAccent'),font:+v('usFont'),bubbleW:+v('usBubbleW'),
      sideW:+v('usSideW'),compact:v('usCompact')==='1',sideOpen:v('usSideOpen')==='1',
      model:v('usModel'),effort:v('usEffort'),sendKey:v('usSendKey'),showStats:v('usShowStats')==='1',
      showModelTag:v('usShowModelTag')==='1',sound:v('usSound')==='1',
      uploadLog:v('usUploadLog')==='1',cloudSync:v('usCloudSync')==='1',attachHint:v('usAttachHint')==='1',
      videoSec:+v('usVideoSec'),videoShots:v('usVideoShots'),videoCut:v('usVideoCut'),videoAiScript:v('usVideoAiScript')==='1'});
    applySettings();
    try{ S.model=USET.model; LS.set('model',USET.model); S.effort=USET.effort; LS.set('effort',USET.effort);
      const el=$('effortLabel'); if(el) el.textContent=USET.effort; if(typeof renderAll==='function') renderAll(); }catch(_){}
    $('sidebar').classList.toggle('collapsed',!USET.sideOpen||window.innerWidth<=820);
    const dot=$('mineDot'); if(dot) dot.textContent=(typeof uLogged==='function'&&uLogged())?'●':'';
  };
  ids.forEach(id=>$(id).onchange=upd);
  $('usSave').onclick=async()=>{ upd(); $('usState').textContent='正在保存…';
    try{ await uApi('update',{settings:USET}); $('usState').textContent=''; toast('设置已保存到账号'); }
    catch(e){ $('usState').textContent=''; toast('保存失败（未登录时只存本机）：'+((e&&e.message)||e)); } };
  $('usExport').onclick=()=>{
    const data={_:'GPT All 数据备份',at:Date.now(),settings:USET,chats:S.chats,favs:S.favs,custom:S.custom,
      templates:(window.ATT&&ATT.templates())||[],logs:(window.ATT&&ATT.log())||[]};
    downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'gpt-all-backup-'+new Date().toISOString().slice(0,10)+'.json');
    toast('全部数据已导出');
  };
  $('usReset').onclick=()=>{ USET=Object.assign({},UDEF); applySettings(); uSettings(); toast('已恢复默认'); };
  const logs=()=>(window.ATT&&ATT.log())||[];
  const renderLogCount=()=>{ const e=$('usLogCount'); if(e) e.textContent='（本机 '+logs().length+' 条）'; };
  renderLogCount();
  const showLog=(title,rows)=>{ const b=$('usLogBox'); b.style.display='block';
    b.textContent=title+'\n'+(rows.length?rows.map(x=>new Date(x.t).toLocaleString('zh-CN')+' · '+x.act+' · '+x.name+(x.size?' · '+x.size:'')+(x.by?' · '+x.by:'')).join('\n'):'（暂无记录）'); };
  $('usLogView').onclick=()=>showLog('本机上传日志（只存在这台浏览器）',logs());
  $('usLogExport').onclick=()=>{ downloadBlob(new Blob([JSON.stringify(logs(),null,2)],{type:'application/json'}),'upload-log.json'); toast('日志已导出'); };
  $('usLogUpload').onclick=async()=>{
    const l=logs(); if(!l.length){ toast('本机没有日志'); return; }
    $('usState').textContent='正在上报…';
    try{ const r=await fetch('/api/log/report',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({token:UTOKEN,entries:l})}); const j=await r.json();
      $('usState').textContent=''; toast(j.ok?('✓ 已上报 '+j.added+' 条（服务端共 '+j.count+' 条）'):'上报失败'); }
    catch(e){ $('usState').textContent=''; toast('上报失败：'+((e&&e.message)||e)); }
  };
  $('usLogServer').onclick=async()=>{
    try{ const r=await fetch('/api/log/list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:UTOKEN})});
      const j=await r.json(); showLog('服务端日志（脱敏，不含文件内容）',j.items||[]); }
    catch(e){ toast('读取失败：'+((e&&e.message)||e)); }
  };
  $('usLogClear').onclick=()=>{ if(window.attLogClear) window.attLogClear(); renderLogCount(); showLog('本机上传日志（已清空）',[]); toast('本机日志已清空'); };
}

/* ---------- 下载桌面版 ---------- */
function uDetect(){
  const ua=navigator.userAgent.toLowerCase();
  if(/harmony|hongmeng/.test(ua)) return 'harmony';
  if(/iphone|ipod/.test(ua)) return 'iphone';
  if(/ipad/.test(ua)) return 'ipad';
  if(/android/.test(ua)) return 'android';
  if(/macintosh|mac os x/.test(ua)) return 'mac';
  if(/cros/.test(ua)) return 'chromeos';
  if(/windows/.test(ua)) return 'windows';
  if(/linux/.test(ua)) return 'linux';
  return 'windows';
}
function uDownloadView(){
  const auto=uDetect();
  $('mineBody').innerHTML=uHead('下载 · 网页版 / 桌面版（名字不变：GPT All）')+
    '<div class="ext-sub">桌面应用 · 打包签名</div>'+
    '<p>真正的可安装桌面应用（Electron 打包，应用名仍叫 <strong>GPT All</strong>），界面随应用打包，API 走本站同源服务；桌面版还有网页做不到的本地能力：调用本机官方远程桌面客户端、检测本机虚拟机与镜像、播放本机视频文件。</p>'+
    '<div id="udApps"><div class="app-dl"><div><b>正在读取安装包清单…</b></div></div></div>'+
    '<div class="honest"><b>关于打包与签名：</b>安装包已做 SHA256 校验并附数字签名文件（自签名证书），可用来验证下载文件没被改动。<strong>受 Windows SmartScreen 信任的 Authenticode 签名需要购买 OV/EV 代码签名证书，macOS 公证需要 Apple Developer ID</strong>，这些证书本站没有，所以不会假装"已通过官方认证签名"；Windows 首次运行可能提示"未知发布者"，这是自签名应用的正常现象。校验值与签名文件都在下载清单里。</div>'+
    '<div class="ext-sub">网页版（不用安装）</div>'+
    '<div class="app-dl"><div><b>GPT All 网页版</b><small>'+esc(location.origin||'https://a067473a40711b7b9.app.workbuddy.host')+' · 打开就用，功能与桌面版一致</small></div>'+
      '<button class="btn" id="udWeb">打开网页版</button><button class="btn" id="udCopy">复制链接</button></div>'+
    '<div class="ext-sub">单文件桌面版（不用安装 · 全平台可用）</div>'+
    '<p>把整个网页版<strong>内联成单文件 HTML</strong>：双击打开就是同一个工作台（模型与邮箱仍走本站同源服务，需要联网）。手机上可「添加到主屏幕」当 App 用。</p>'+
    '<div class="free-actions"><button class="btn primary" id="udAuto">⇩ 自动按我的设备下载（'+esc((UPLATS.find(p=>p[0]===auto)||[])[1]||'Windows')+'）</button>'+
      '<button class="btn" id="udShortcut">下载桌面快捷方式</button></div>'+
    '<div class="u-plats">'+
      UPLATS.map(p=>'<div class="u-plat '+(p[0]===auto?'on':'')+'"><span class="up-ico">'+p[2]+'</span><div><b>'+esc(p[1])+'</b><small>'+esc(p[3])+'</small></div>'+
        '<button class="btn" data-udp="'+p[0]+'">下载</button></div>').join('')+'</div>';
  const dl=async(path,extra)=>{
    try{ const r=await fetch('/api/download/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(extra||{})});
      if(!r.ok) throw new Error('HTTP '+r.status);
      const cd=r.headers.get('content-disposition')||'';
      const name=(cd.match(/filename="([^"]+)"/)||[])[1]||'GPT-All-Desktop.html';
      downloadBlob(await r.blob(),name); toast('已下载：'+name);
    }catch(e){ toast('下载失败：'+((e&&e.message)||e)); }
  };
  $('udAuto').onclick=()=>dl('auto',{});
  $('udShortcut').onclick=()=>dl('shortcut',{platform:uDetect()});
  $('mineBody').querySelectorAll('[data-udp]').forEach(b=>b.onclick=()=>dl('desktop',{platform:b.dataset.udp}));
  const web=location.origin&&location.origin.indexOf('http')===0?location.origin:'https://a067473a40711b7b9.app.workbuddy.host';
  $('udWeb').onclick=()=>window.open(web,'_blank','noopener');
  $('udCopy').onclick=()=>{ (navigator.clipboard?navigator.clipboard.writeText(web):Promise.reject()).then(()=>toast('已复制链接')).catch(()=>toast('复制失败，请手动复制')); };
  fetch('/api/download/apps',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    .then(r=>r.json()).then(j=>{
      const items=j.items||[];
      $('udApps').innerHTML=items.length?items.map(x=>{
        const label=x.platform==='windows'?'Windows 安装包':x.platform==='linux'?'Linux AppImage':x.platform==='web'?'单文件网页版':'其它';
        return '<div class="app-dl"><div><b>'+esc(x.name)+'</b><small>'+label+' · '+(x.size/1048576).toFixed(1)+' MB'+
          (x.sha256?' · SHA256 '+esc(x.sha256.slice(0,16))+'…':'')+(x.signed?' · 已附数字签名':'')+'</small></div>'+
          '<button class="btn primary" data-uda="'+esc(x.name)+'">⇩ 下载</button></div>';
      }).join(''):'<div class="app-dl"><div><b>安装包正在生成</b><small>当前可使用下面的单文件桌面版与网页版</small></div></div>';
      $('udApps').querySelectorAll('[data-uda]').forEach(b=>b.onclick=async()=>{
        try{ const r=await fetch('/downloads/'+encodeURIComponent(b.dataset.uda));
          if(!r.ok) throw new Error('HTTP '+r.status);
          downloadBlob(await r.blob(),b.dataset.uda); toast('已下载：'+b.dataset.uda);
        }catch(e){ toast('下载失败：'+e.message); }
      });
    }).catch(()=>{ $('udApps').innerHTML='<div class="app-dl"><div><b>安装包清单读取失败</b><small>可刷新重试，或先用下面的单文件桌面版</small></div></div>'; });
}

/* ---------- 账号安全 ---------- */
function uSecurity(){
  const u=UUSER||{};
  $('mineBody').innerHTML=uHead('账号安全')+
    '<div class="ml-card" style="max-width:460px"><div class="ml-cap">修改资料</div>'+
      '<div class="u-avatar-row"><div class="u-avatar" id="usAva">'+(u.avatar?'<img src="'+esc(u.avatar)+'">':'◉')+'</div><label class="btn" for="usAvaFile">更换头像</label><input id="usAvaFile" type="file" accept="image/*" hidden></div>'+
      '<input id="usNick" placeholder="昵称" value="'+esc(u.nick||'')+'"><input id="usPhone" placeholder="手机号" value="'+esc(u.phone||'')+'">'+
      '<input id="usEmail" placeholder="邮箱" value="'+esc(u.email||'')+'">'+
      '<button class="btn primary" id="usSaveProfile">保存资料</button></div>'+
    '<div class="free-actions" style="margin-top:14px"><button class="btn" id="usLogout">退出登录</button>'+
      '<button class="btn" id="usClearLocal">清空本机对话数据</button></div>'+
    '<div class="honest">清空本机对话数据只删除这台浏览器里的聊天记录、收藏与扩展，不会删除服务端账号、AI 邮箱邮件或桌面版文件。</div>';
  let ava='';
  $('usAvaFile').onchange=e=>{ const f=e.target.files[0]; if(!f) return;
    const rd=new FileReader(); rd.onload=()=>{ const im=new Image(); im.onload=()=>{ const c=document.createElement('canvas');
      c.width=c.height=96; c.getContext('2d').drawImage(im,0,0,96,96); ava=c.toDataURL('image/jpeg',0.8);
      $('usAva').innerHTML='<img src="'+ava+'">'; }; im.src=rd.result; }; rd.readAsDataURL(f); };
  $('usSaveProfile').onclick=async()=>{
    try{ const j=await uApi('update',{nick:$('usNick').value.trim(),phone:$('usPhone').value.trim(),email:$('usEmail').value.trim(),avatar:ava||undefined});
      uSet(j.user); toast('资料已保存'); await uRender(); }
    catch(e){ toast('保存失败：'+((e&&e.message)||e)); }
  };
  $('usLogout').onclick=async()=>{ try{ await uApi('logout'); }catch(_){} uClear(); UCUR='home'; UAUTH='login'; await uRender(); toast('已退出登录'); };
  $('usClearLocal').onclick=()=>{
    if(!confirm('确定清空这台设备上的对话记录、收藏与扩展吗？服务端账号与邮箱邮件不会受影响。')) return;
    ['chats','active','favs','custom','myPrompts'].forEach(k=>LS.set(k,k==='chats'?[]:null));
    toast('已清空，页面即将刷新'); setTimeout(()=>location.reload(),800);
  };
}

/* ---------- 启动 ---------- */
applySettings();
$('openMineBtn').onclick=()=>openMine('home');
$('closeMine').onclick=()=>closeOv('mineOverlay');
/* 下载页不要求登录：侧栏入口直接打开 */
$('openDownload').onclick=()=>{
  openOv('mineOverlay'); UCUR='download';
  if($('mineNav')) $('mineNav').innerHTML='<button class="on">⇩ 下载</button><div style="border-top:1px solid var(--border);margin:10px 0 6px"></div>'+
    '<div class="mail-login-tag">网页版 / 桌面版<br><b>GPT All</b></div>';
  uDownloadView();
};
const dot=$('mineDot'); if(dot&&uLogged()) dot.textContent='●';
window.MineAPI={ open:openMine, user:()=>UUSER, settings:()=>USET, detect:uDetect };
/* 回复完成提示音（设置开启时） */
(function(){
  const orig=window.send;
  window.send=async function(){
    await orig.apply(this,arguments);
    try{ if(USET.sound&&window.AudioContext){ const a=new AudioContext(), o=a.createOscillator(), g=a.createGain();
      o.connect(g); g.connect(a.destination); o.frequency.value=760; g.gain.setValueAtTime(.05,a.currentTime);
      g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.13); o.start(); o.stop(a.currentTime+.14);
      setTimeout(()=>a.close(),400); } }catch(_){ }
  };
})();


/* 侧栏：拖动调宽 + 移动端滑动展开/收回 */
(function(){
  const rz=$('sideResizer'), sb=$('sidebar'); if(!rz||!sb) return;
  let on=false;
  rz.addEventListener('mousedown',e=>{ on=true; e.preventDefault(); document.body.style.cursor='col-resize'; });
  document.addEventListener('mousemove',e=>{ if(!on) return;
    const w=Math.max(200,Math.min(420,e.clientX));
    document.documentElement.style.setProperty('--sideW',w+'px'); rz.style.left=(w-4)+'px';
    USET.sideW=w; MI.set('settings',USET); });
  document.addEventListener('mouseup',()=>{ if(on){ on=false; document.body.style.cursor=''; } });
  let sx=0,sy=0;
  document.addEventListener('touchstart',e=>{ const t=e.touches[0]; sx=t.clientX; sy=t.clientY; },{passive:true});
  document.addEventListener('touchend',e=>{
    if(window.innerWidth>900||!e.changedTouches.length) return;
    const t=e.changedTouches[0], dx=t.clientX-sx, dy=t.clientY-sy;
    if(Math.abs(dx)<70||Math.abs(dy)>Math.abs(dx)) return;
    if(dx<0) sb.classList.add('collapsed'); else sb.classList.remove('collapsed');
  },{passive:true});
})();
