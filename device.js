/* ==========================================================
   GPT All · 侧边栏扩展模块
   设备中心 / 更多 / 扩展 / 网页虚拟机 / 我的世界
   依赖 app.js 的 $ / esc / S / LS / routeOf / byId / downloadBlob
   ========================================================== */

/* ---------- 通用 ---------- */
const D = {
  get(k,d){ return LS.get('dev_'+k,d); },
  set(k,v){ LS.set('dev_'+k,v); }
};
let toastTimer=null;
function toast(msg){
  const t=$('devToast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),2600);
}
function isMobile(){ return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); }
function openOv(id){ $(id).classList.add('show'); }
function closeOv(id){ $(id).classList.remove('show'); }

/* 扩展容器 */
const GPTAll = window.GPTAll = {
  task(o){ EXT_TASKS.push(o); applyExtUI(); return o; },
  side(o){ EXT_SIDE.push(o); applyExtUI(); return o; },
  button(label,fn){ EXT_BTNS.push({label,fn}); applyExtUI(); },
  onSend(fn){ EXT_SEND.push(fn); },
  toast, input(t){ $('input').value=t; $('input').focus(); },
  store(k,v){ D.set('ext_'+k,v); }, get(k,d){ return D.get('ext_'+k,d); },
  ask(prompt,cb){ miniAsk(prompt,cb||(()=>{})); },
  send(text){ $('input').value=text; send(); }
};
let EXT_TASKS=[], EXT_SIDE=[], EXT_BTNS=[], EXT_SEND=[];

/* 用当前模型做一次独立流式调用：复用 app.js 的多通道故障转移 */
async function miniAsk(q,onDelta,extra){
  const rt=routeOf(byId(S.model));
  if(rt.demo){ onDelta('（当前选中的是需付费版本且未配置 Key，处于体验模式。切到「免费即时聊」就能真实聊这台电脑里的内容。）'); return; }
  if(rt.blocked){ onDelta('（'+rt.blocked+'）'); return; }
  const msgs=[{role:'system',content:(extra||'你是这台设备的工作助理，用中文简洁回答，可引用我提供的文件内容。')},
              {role:'user',content:q}];
  await miniStream(q,msgs,onDelta,extra);
}

/* ---------- 设备中心 ---------- */
let DEV={ mode:D.get('mode','cloud'), dirName:D.get('dirName',''), handle:null, files:[] };
const DEV_CARDS=[
  {id:'cloud',ico:'☁',name:'云端工作台',d:'就在当前浏览器里，零配置、随开随用'},
  {id:'pc',ico:'▣',name:'本地电脑',d:'授权一个文件夹，真实读写并编辑你电脑里的文件'},
  {id:'phone',ico:'▯',name:'本地手机',d:'生成移动端入口，添加到主屏幕后在手机上继续使用'}
];
function renderDeviceStrip(){
  const names={cloud:'云端工作台',pc:'本地电脑'+(DEV.dirName?' · '+DEV.dirName:''),phone:'本地手机'};
  $('deviceStripText').textContent=names[DEV.mode]||'云端工作台';
  $('devDot').classList.toggle('on',DEV.mode!=='cloud');
}
function openDevice(){ openOv('deviceOverlay'); renderDevice(); }
function renderDevice(){
  $('devGrid').innerHTML=DEV_CARDS.map(c=>'<button class="dev-card'+(DEV.mode===c.id?' on':'')+'" data-dev="'+c.id+'">'+
    '<span class="dc-ico">'+c.ico+'</span><b>'+c.name+'</b><small>'+c.d+'</small></button>').join('');
  $('devGrid').querySelectorAll('[data-dev]').forEach(b=>b.onclick=()=>selectDevice(b.dataset.dev));
  renderDeviceDetail();
}
function selectDevice(id){
  DEV.mode=id; D.set('mode',id); renderDevice(); renderDeviceStrip();
  toast('已切换到'+DEV_CARDS.find(c=>c.id===id).name);
}
function renderDeviceDetail(){
  const box=$('devDetail');
  if(DEV.mode==='cloud'){
    box.innerHTML='<h4>云端工作台</h4>不需要安装任何东西。对话、扩展、虚拟机进度都存在本机浏览器（localStorage），关掉网页下次打开还在。'+
      '<div class="honest">浏览器安全沙箱决定了：网页不能直接读取你电脑的任意文件、不能安装 App、也不能启动系统进程。切到「本地电脑」后由<strong>你主动点选并授权</strong>一个文件夹，浏览器才会开放这个文件夹的读写权限——这是 Chrome / Edge 的标准能力（File System Access API）。</div>'+
      '<button class="btn" id="devExport">导出进度包</button><button class="btn" id="devImport">导入进度包</button>'+
      '<span style="font-size:11px;color:var(--fg3)">进度包可在电脑与手机之间搬运全部对话与设置</span>';
    $('devExport').onclick=exportProgress; $('devImport').onclick=importProgress;
  } else if(DEV.mode==='pc') renderPCDetail();
  else renderPhoneDetail();
}
async function connectLocal(){
  if(!window.showDirectoryPicker){ toast('当前浏览器不支持本地文件夹授权，请用电脑版 Chrome / Edge'); return; }
  try{
    const h=await window.showDirectoryPicker({mode:'readwrite'});
    DEV.handle=h; DEV.dirName=h.name; D.set('dirName',h.name);
    await scanLocal(); renderDevice(); renderDeviceStrip();
    toast('已连接本地文件夹：'+h.name);
  }catch(e){ if(e.name!=='AbortError') toast('授权失败：'+e.message); }
}
async function scanLocal(){
  const h=DEV.handle; if(!h) return;
  const out=[];
  const walk=async(dir,prefix,depth)=>{
    if(depth>3||out.length>=200) return;
    for await (const [name,ent] of dir.entries()){
      if(out.length>=200) break;
      if(name.startsWith('.')||['node_modules','.git','AppData','Windows','System32'].includes(name)) continue;
      const p=prefix?prefix+'/'+name:name;
      if(ent.kind==='directory') await walk(ent,p,depth+1);
      else out.push({path:p,handle:ent});
    }
  };
  try{ await walk(h,'',0); }catch(e){ toast('读取目录受限：'+e.message); }
  DEV.files=out;
}
async function readLocalFile(f){
  try{ const file=await f.handle.getFile(); return await file.text(); }
  catch(e){ return '[无法读取：'+e.message+']'; }
}
async function writeLocalFile(f,text){
  try{ const w=await f.handle.createWritable(); await w.write(text); await w.close(); return true; }
  catch(e){ toast('保存失败：'+e.message); return false; }
}
function fileCtx(){
  const docs=DESK.docs||{};
  const desk=Object.keys(docs).map(k=>'桌面文档《'+k+'》：'+String(docs[k]).slice(0,600)).join('\n');
  const local=DEV.files.length?('本地文件夹 '+DEV.dirName+' 的文件：'+DEV.files.slice(0,60).map(f=>f.path).join('、')):'';
  const wins=Object.keys(DESK.wins||{}).join('、');
  return '【这台设备的当前状态】\n'+(local?local+'\n':'')+(desk?desk+'\n':'')+(wins?'打开的窗口：'+wins+'\n':'');
}
function renderPCDetail(){
  const box=$('devDetail');
  if(!DEV.files.length){
    box.innerHTML='<h4>本地电脑 · 连接文件夹</h4>点下面的按钮，选择一个你想让工作台访问的文件夹（例如「文档」或项目目录）。授权后可以直接查看、编辑、保存里面的文件，也能把文件内容一键发给模型。'+
      '<div><button class="btn primary" id="devConnect">选择文件夹并连接</button></div>'+
      '<div class="honest">只在 Chrome / Edge 桌面版可用；授权完全由你在浏览器弹窗里确认，本站无法访问未授权的目录，也不会上传文件。手机版浏览器请使用「本地手机」。</div>';
    $('devConnect').onclick=connectLocal;
    return;
  }
  box.innerHTML='<h4>已连接：'+esc(DEV.dirName)+'（'+DEV.files.length+' 个文件）</h4>'+
    '<div class="file-tree">'+DEV.files.slice(0,120).map((f,i)=>'<div class="file-row"><span>▤</span><span class="fn">'+esc(f.path)+'</span>'+
      '<button data-open="'+i+'">打开</button><button data-ask="'+i+'">发给模型</button></div>').join('')+'</div>'+
    '<div id="fileEditor"></div><div><button class="btn" id="devRescan">重新扫描</button><button class="btn" id="devDisconnect">断开</button></div>';
  box.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openFileEditor(+b.dataset.open));
  box.querySelectorAll('[data-ask]').forEach(b=>b.onclick=()=>sendFileToChat(+b.dataset.ask));
  $('devRescan').onclick=async()=>{ await scanLocal(); renderDevice(); };
  $('devDisconnect').onclick=()=>{ DEV.handle=null; DEV.files=[]; DEV.dirName=''; D.set('dirName',''); selectDevice('cloud'); };
}
async function openFileEditor(i){
  const f=DEV.files[i], box=$('fileEditor'); if(!f||!box) return;
  const txt=await readLocalFile(f);
  box.innerHTML='<h4 style="margin:12px 0 6px">'+esc(f.path)+'</h4><textarea id="localEdit" rows="8" style="width:100%;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg);outline:none;font-family:monospace;font-size:12px">'+esc(txt)+'</textarea>'+
    '<div><button class="btn primary" id="localSave">保存回电脑</button><button class="btn" id="localAsk">让模型分析这个文件</button></div>';
  $('localSave').onclick=async()=>{ if(await writeLocalFile(f,$('localEdit').value)) toast('已写回 '+f.path); };
  $('localAsk').onclick=()=>{ sendTextToChat('请分析这个文件：'+f.path+'\n\n'+$('localEdit').value.slice(0,12000)); closeOv('deviceOverlay'); };
}
async function sendFileToChat(i){
  const f=DEV.files[i]; if(!f) return;
  const txt=await readLocalFile(f);
  sendTextToChat('请读取并分析本地文件 '+f.path+'：\n\n'+txt.slice(0,12000));
  closeOv('deviceOverlay');
}
function sendTextToChat(text){
  attachments.push({name:'设备文件内容',text:text});
  renderAttach(); $('input').value=$('input').value||('请分析我设备里的这些内容');
  $('input').focus(); toast('已把文件内容附加到输入框，点发送即可');
}
function renderPhoneDetail(){
  const box=$('devDetail'), url=location.href.split('?')[0]+(location.search||'');
  box.innerHTML='<h4>本地手机 · 把工作台装到手机上</h4>'+
    '网页本身就是 PWA 式单页应用，不需要应用商店：在手机浏览器打开下面这个地址，然后「添加到主屏幕」，就会有一个独立图标，打开跟 App 一样。'+
    '<div style="margin:10px 0"><code style="word-break:break-all">'+esc(url)+'</code></div>'+
    '<div><button class="btn primary" id="devCopy">复制本站地址</button><button class="btn" id="devShare">分享到手机</button><button class="btn" id="devPwa">添加到主屏幕</button></div>'+
    '<div style="margin-top:10px"><button class="btn" id="devExport2">导出进度包（搬到手机）</button><button class="btn" id="devImport2">在手机上导入进度包</button></div>'+
    '<div class="ext-sub">手机端增强功能 · 下载桌面版后可用</div>'+
    '<div class="more-cards">'+
      '<div class="mcard"><b>⇩ 自动识别机型下载</b><small>Windows / Mac / iPhone / iPad / 安卓 / 鸿蒙 / Linux / ChromeOS，按你的设备自动分配单文件桌面版</small><button class="btn" id="devDl">下载桌面版</button></div>'+
      '<div class="mcard"><b>▤ 触屏与浮窗</b><small>侧栏左右滑动收起/展开、浮窗问答、＋ 上传照片视频、任务专栏在手机上照常可用</small></div>'+
      '<div class="mcard"><b>◷ 离线与进度</b><small>单文件网页版可离线打开界面，联网后模型与邮箱照常工作；进度包把对话/扩展/虚拟机搬到手机</small></div>'+
      '<div class="mcard"><b>✉ AI 邮箱 / 我的账号</b><small>站内账号直接登录，收验证码；「我的」里可调语言、主题、默认模型</small></div>'+
    '</div>'+
    '<div class="ext-sub">平台版本</div>'+
    '<div class="mc-input"><select id="devPlat">'+
      ['windows','mac','iphone','ipad','android','harmony','linux','chromeos'].map((x,i)=>'<option value="'+x+'"'+((x===((window.MineAPI&&window.MineAPI.detect())||'windows'))?' selected':'')+'>'+['Windows','Mac','苹果 iPhone','苹果 iPad','安卓','鸿蒙','Linux','ChromeOS'][i]+'</option>').join('')+
    '</select><button class="btn primary" id="devPlatDl">下载所选平台桌面版</button></div>'+
    '<div class="honest">实话实说：<strong>网页无法在你手机上安装原生 App、也无法远程控制手机系统</strong>——这是所有浏览器和手机系统的安全边界，任何网站都做不到。可行的做法是「同一网址 + 添加到主屏幕 + 进度包同步」：手机与电脑打开同一个工作台，用进度包把对话、扩展和虚拟机进度搬过去，效果上就是接着用你自己的设备。进度包是一个本地 JSON 文件，不经过任何服务器。</div>';
  $('devCopy').onclick=async()=>{ try{ await navigator.clipboard.writeText(url); toast('地址已复制'); }catch(e){ toast('复制失败，请手动长按上方地址'); } };
  $('devShare').onclick=async()=>{ if(navigator.share){ try{ await navigator.share({title:'GPT All',url}); }catch(_){}} else toast('当前浏览器不支持系统分享，请用「复制本站地址」'); };
  $('devPwa').onclick=()=>{ if(window.matchMedia('(display-mode: standalone)').matches) toast('已经在主屏幕模式里了');
    else toast('在浏览器菜单里点「添加到主屏幕 / 安装应用」即可'); };
  $('devExport2').onclick=exportProgress; $('devImport2').onclick=importProgress;
  $('devDl').onclick=()=>window.MineAPI&&window.MineAPI.open('download');
  $('devPlatDl').onclick=async()=>{
    const pf=$('devPlat').value;
    try{ const r=await fetch('/api/download/desktop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform:pf})});
      const cd=r.headers.get('content-disposition')||'', n=(cd.match(/filename="([^"]+)"/)||[])[1]||'GPT-All-Desktop.html';
      downloadBlob(await r.blob(),n); toast('已下载 '+n); }
    catch(e){ toast('下载失败：'+((e&&e.message)||e)); }
  };
}
function exportProgress(){
  const pack={v:2,at:new Date().toISOString(),chats:S.chats,active:S.active,model:S.model,cfg:S.cfg,
    custom:S.custom,favs:S.favs,myPrompts:S.myPrompts,ext:D.get('exts',[]),desk:DESK,region:D.get('region','cn')};
  downloadBlob(new Blob([JSON.stringify(pack)],{type:'application/json'}),'gptall-progress-'+Date.now()+'.json');
  toast('进度包已下载，把它传到另一台设备再导入即可继续');
}
function importProgress(){
  const i=document.createElement('input'); i.type='file'; i.accept='.json';
  i.onchange=async()=>{ try{
    const p=JSON.parse(await i.files[0].text());
    ['chats','active','model','cfg','custom','favs','myPrompts'].forEach(k=>{ if(p[k]!==undefined) LS.set(k,p[k]); });
    if(p.ext) D.set('exts',p.ext); if(p.desk) D.set('desk',p.desk); if(p.region) D.set('region',p.region);
    toast('导入成功，正在刷新…'); setTimeout(()=>location.reload(),800);
  }catch(e){ toast('导入失败：'+e.message); } };
  i.click();
}

/* ---------- 更多 ---------- */
const MORE_SECS=[
  {id:'network',name:'🌐 网络与地区'},
  {id:'vm',name:'▣ 虚拟机中心（3 台）'},
  {id:'cloudpc',name:'☁ 官方云电脑'},
  {id:'video',name:'▶ 视频中心'},
  {id:'progress',name:'◷ 进度与浮窗'},
  {id:'browser',name:'▤ AI 浏览器'},
  {id:'mail',name:'✉ AI 邮箱'},
  {id:'mc',name:'⛏ 我的世界'},
  {id:'games',name:'▶ 小游戏'},
  {id:'todo',name:'◷ 待办日历'},
  {id:'notes',name:'✎ 笔记本'},
  {id:'tools',name:'⌘ 快捷工具箱'},
  {id:'about',name:'ⓘ 能力边界'}
];
let MORE_CUR='network';
function openMore(sec){ MORE_CUR=sec||MORE_CUR; openOv('moreOverlay'); renderMore(); }
function renderMore(){
  $('moreNav').innerHTML=MORE_SECS.map(s=>'<button data-s="'+s.id+'" class="'+(s.id===MORE_CUR?'on':'')+'">'+s.name+'</button>').join('')+
    '<div style="border-top:1px solid var(--border);margin:10px 0 6px"></div>'+
    EXT_BTNS.map((b,i)=>'<button data-eb="'+i+'">⌁ '+esc(b.label)+'</button>').join('');
  $('moreNav').querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{ MORE_CUR=b.dataset.s; renderMore(); });
  $('moreNav').querySelectorAll('[data-eb]').forEach(b=>b.onclick=()=>{ try{ EXT_BTNS[+b.dataset.eb].fn(); }catch(e){ toast('扩展出错：'+e.message); } });
  ({network:secNetwork,vm:secVM,cloudpc:secCloudPC,video:secVideo,progress:secProgress,browser:secBrowser,mail:secMail,mc:secMC,games:secGames,todo:secTodo,notes:secNotes,tools:secTools,about:secAbout})[MORE_CUR]?.();
}
function secNetwork(){
  const regions=[['cn','中国大陆'],['us','美国'],['jp','日本'],['sg','新加坡'],['de','德国'],['uk','英国'],['fr','法国'],['kr','韩国'],['au','澳大利亚'],['ca','加拿大'],['br','巴西'],['in','印度']];
  const cur=D.get('region','cn');
  $('moreBody').innerHTML='<h3>网络与地区</h3>'+
    '<p>按地区整理常用公开资源入口，切换只影响这里的推荐内容与界面语言偏好，不改变你的网络出口。</p>'+
    '<div class="honest"><b>关于 VPN：本站不提供、也不内置任何 VPN 或跨境代理功能。</b>网页无法修改你的网络路由，站内浏览器标签同样走你本机的网络出口；所谓"网站内是外网、手机外是内网"的开关在技术上做不到，由服务端代跑境外网站登录态与流量也不合规。访问境外站点请在你所在网络环境允许的合规渠道下进行。下面只是各地区的公开网站导航，点击会在新标签正常打开。</div>'+
    '<div class="region-grid">'+regions.map(r=>'<button data-r="'+r[0]+'" class="'+(cur===r[0]?'on':'')+'">'+r[1]+'</button>').join('')+'</div>'+
    '<div class="more-cards" id="regionCards"></div>';
  const sites={
    cn:[['GitHub','https://github.com'],['哔哩哔哩','https://www.bilibili.com'],['知乎','https://www.zhihu.com'],['中国气象局','https://www.cma.gov.cn']],
    us:[['OpenAI','https://openai.com'],['Wikipedia','https://en.wikipedia.org'],['NASA','https://www.nasa.gov'],['arXiv','https://arxiv.org']],
    jp:[['NHK','https://www.nhk.or.jp'],['IPA 情報処理推進機構','https://www.ipa.go.jp']],
    sg:[['Gov.sg','https://www.gov.sg'],['NUS','https://www.nus.edu.sg']],
    de:[['DFG','https://www.dfg.de'],['DW','https://www.dw.com']],
    uk:[['BBC','https://www.bbc.com'],['GOV.UK','https://www.gov.uk']],
    fr:[['CNRS','https://www.cnrs.fr'],['Le Monde','https://www.lemonde.fr']],
    kr:[['KAIST','https://www.kaist.ac.kr']],au:[['CSIRO','https://www.csiro.au']],
    ca:[['University of Toronto','https://www.utoronto.ca']],br:[['IBGE','https://www.ibge.gov.br']],in:[['ISRO','https://www.isro.gov.in']]
  };
  const draw=rg=>{ $('regionCards').innerHTML=(sites[rg]||[]).map(s=>'<div class="mcard"><b>'+esc(s[0])+'</b><small>'+esc(s[1])+'</small><a class="btn" href="'+s[1]+'" target="_blank" rel="noopener">打开</a></div>').join(''); };
  draw(cur);
  $('moreBody').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{ D.set('region',b.dataset.r); secNetwork(); $('moreNav').querySelectorAll('[data-s]').forEach(x=>x.classList.toggle('on',x.dataset.s==='network')); });
}
function secVM(){
  $('moreBody').innerHTML='<h3>虚拟机 · 三台独立 Windows 实例</h3>'+
    '<p>侧栏的「云电脑」已经换成<strong>虚拟机中心</strong>：Windows 7 / 10 / 11 三台，各自独立开机、独立系统外观、独立文档与窗口存档，可关机、重启、缩成浮窗、下载可离线打开的模板，也能各自接入一台真实远程桌面。</p>'+
    '<div><button class="btn primary" id="vmCenterBtn">▣ 打开虚拟机中心</button><button class="btn" id="vmFloat">打开浮窗</button></div>'+
    '<div class="ext-sub">当前三台</div>'+
    '<div class="more-cards">'+VM_OS.map(v=>{ const d=VMSTATE[v.id];
      return '<div class="mcard"><b>'+v.name+'</b><small>'+(d.on?'● 运行中':'○ 已关机')+' · 已开机 '+(d.boots||0)+' 次 · '+Object.keys(d.docs||{}).length+' 个文档</small><button class="btn" data-vmcard="'+v.id+'">管理这台</button></div>'; }).join('')+'</div>'+
    '<div class="honest"><b>关于「真实的 Windows」：</b>真正的 Windows 虚拟机需要 CPU 虚拟化、数 GB 系统镜像和微软授权，纯网页不能加载系统镜像，本站也不分发镜像。这里给的是<strong>三台可交互、有独立状态的 Web 虚拟机实例</strong>，加上<strong>把你自己的 noVNC / Guacamole / RDP Web 真实远程 Windows 接进来</strong>这条路——每台机器都能单独填一个地址，点「接入真实系统」就在站内 AI 浏览器标签里操作那台真机器。</div>';
  $('vmCenterBtn').onclick=()=>{ closeOv('moreOverlay'); openVMCenter(); };
  $('vmFloat').onclick=()=>{ closeOv('moreOverlay'); if(!DESK.open) openDesktop(CUR_OS); minimizeDesk(); };
  $('moreBody').querySelectorAll('[data-vmcard]').forEach(b=>b.onclick=()=>{ closeOv('moreOverlay'); openVMCenter(); });
}

/* ---------- 虚拟机中心 · 点开即入 + 真实系统自动配置 ---------- */
let VM_IMAGES=[];
let VM_AUTO={machines:{},ports:[6080],host:''};
function vmRealUrl(id){ return D.get('vmRemote_'+id,''); }
function vmSaveRemote(id,url){
  D.set('vmRemote_'+id,url||'');
  VM_AUTO.machines=VM_AUTO.machines||{};
  VM_AUTO.machines[id]=Object.assign({},VM_AUTO.machines[id]||{},{url:url||'',configured:!!url,source:url?'saved':'none'});
  fetch('/api/vm/remote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({os:id,url:url||''})}).catch(()=>{});
}
function vmAutoLoad(cb){
  fetch('/api/vm/auto',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    .then(r=>r.json()).then(j=>{
      VM_AUTO={machines:j.machines||{},ports:j.ports||[],host:j.host||''};
      Object.entries(VM_AUTO.machines).forEach(([id,m])=>{ if(m.configured&&(m.source==='env'||!vmRealUrl(id))) D.set('vmRemote_'+id,m.url); });
      renderVMQuick();
      if($('vmOverlay').classList.contains('show')) renderVMCenter();
      if(cb) cb();
    }).catch(()=>{ renderVMQuick(); if(cb) cb(); });
}
function vmEnterReal(id){
  const u=vmRealUrl(id); if(!u){ toast('这台还没配置真实系统'); return; }
  const url=u.startsWith('http')?u:('https://'+u);
  closeOv('vmOverlay'); closeOv('moreOverlay');
  if(window.BrowserAPI&&window.BrowserAPI.open) window.BrowserAPI.open(url,'真实 '+vmName(id));
  else window.open(url,'_blank','noopener');
}
function vmQuickEnter(id){
  if(vmRealUrl(id)){ vmEnterReal(id); return; }
  switchDesk(id); vmPower(true); closeOv('vmOverlay'); closeOv('moreOverlay'); openDesktop(id);
}
function renderVMQuick(){
  const box=$('vmQuick'); if(!box) return;
  box.innerHTML='<span class="vq-label">虚拟机 · 点开即入</span>'+VM_OS.map(v=>{
    const real=!!vmRealUrl(v.id), on=!!(VMSTATE[v.id]||{}).on;
    return '<button class="vq-btn'+(real?' real':'')+(on?' on':'')+'" data-vq="'+v.id+'" title="'+
      (real?'⚡ 直接进入真实 '+v.name:'▣ 直接进入 '+v.name+' 虚拟机实例（自动开机）')+'">'+
      '<span>'+v.name.replace('Windows ','Win')+'</span><i>'+(real?'⚡':'▣')+'</i></button>';
  }).join('');
  box.querySelectorAll('[data-vq]').forEach(b=>b.onclick=()=>vmQuickEnter(b.getAttribute('data-vq')));
}
function vmSetup(id){
  fetch('/api/vm/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({os:id})})
    .then(r=>r.text()).then(t=>{
      downloadBlob(new Blob([t],{type:'text/plain;charset=utf-8'}),'GPTAll-'+id.toUpperCase()+'-Setup.ps1');
      toast('已下载一键配置脚本：右键「使用 PowerShell 运行」一次，之后点开即入');
    }).catch(e=>toast('下载失败：'+e.message));
}
function vmDetectLocal(){
  const ports=VM_AUTO.ports||[6080,6081,8080];
  const paths=['/vnc.html','/guacamole/','/novnc/vnc.html'];
  const list=[]; ports.forEach(p=>paths.forEach(q=>list.push('http://localhost:'+p+q)));
  toast('正在自动检测本机真实系统网关…');
  let done=0,found='';
  const finish=()=>{ done++; if(done<list.length) return;
    if(found){ const id=CUR_OS; vmSaveRemote(id,found); renderVMQuick(); renderVMCenter();
      toast('已自动检测到真实系统网关，现在点开即入'); vmEnterReal(id); }
    else toast('本机未检测到网关：点「⚡ 一键自动配置」运行一次脚本即可'); };
  list.forEach(u=>{
    const ac=new AbortController(),t=setTimeout(()=>ac.abort(),1800);
    fetch(u,{mode:'no-cors',signal:ac.signal})
      .then(()=>{ if(!found&&/vnc\.html|guacamole|novnc/i.test(u)) found=u; })
      .catch(()=>{}).finally(()=>{ clearTimeout(t); finish(); });
  });
}
/* 一键脚本跑完会自动带 vmready / vmurl 打开本站：这里自动记住并直接进真实电脑 */
function vmBootFromUrl(){
  const q=new URLSearchParams(location.search);
  const os=q.get('vmready'),u=q.get('vmurl');
  if(!os||!u||!VM_OS.some(v=>v.id===os)||!/^https?:\/\//i.test(u)) return;
  vmSaveRemote(os,u); renderVMQuick();
  toast('已自动接入真实 '+vmName(os));
  setTimeout(()=>vmEnterReal(os),400);
  try{ history.replaceState(null,'',location.pathname+'?sharecode=J5ARSIYNDK'); }catch(_){ }
}
function openVMCenter(){
  openOv('vmOverlay'); renderVMCenter();
  fetch('/api/vm/state',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).then(j=>{ VM_SRV=j.instances||{}; renderVMCenter(); }).catch(()=>{});
  fetch('/api/vm/images',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).then(j=>{ VM_IMAGES=j.images||[]; renderVMCenter(); }).catch(()=>{});
  vmAutoLoad();
}
function vmImageOpen(id,mode){
  const x=VM_IMAGES.find(i=>i.id===id); if(!x) return;
  if(mode==='browser'){ closeOv('vmOverlay'); if(window.BrowserAPI&&window.BrowserAPI.open) window.BrowserAPI.open(x.url,x.name); else window.open(x.url,'_blank','noopener'); return; }
  fetch('/api/vm/image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})
    .then(r=>r.json()).then(j=>{
      if(!j.ok){ toast(j.error?.message||'打开失败'); return; }
      const w=window.open(j.url,'_blank','noopener');
      if(!w){ const a=document.createElement('a'); a.href=j.url; a.target='_blank'; a.rel='noopener';
        document.body.appendChild(a); a.click(); a.remove(); }
      toast('已打开 '+j.official+' 官方入口：'+j.name);
    }).catch(e=>toast('打开失败：'+e.message));
}
function vmImagesHtml(os){
  const list=VM_IMAGES.filter(i=>i.os===os);
  if(!list.length) return '<div class="vm-img-empty">正在读取微软官方镜像清单…</div>';
  return list.map(i=>'<div class="vm-img"><div class="vi-main"><b>'+esc(i.name)+'</b><small>'+esc(i.kind)+' · '+esc(i.official)+' · '+esc(i.note)+'</small></div>'+
    '<button data-vmidl="'+esc(i.id)+'">↓ 官方下载</button>'+(i.kind==='官方下载页'||i.kind==='官方说明'?'<button data-vmibr="'+esc(i.id)+'">▤ 站内打开</button>':'')+'</div>').join('');
}
function vmRemoteUrl(id){
  const el=document.querySelector('[data-vmurl="'+id+'"]');
  return el?el.value.trim():D.get('vmRemote_'+id,'');
}
function renderVMCenter(){
  const box=$('vmBody'); if(!box) return;
  const srcName={env:'服务端自动配置',saved:'已记住的地址',none:'未配置'};
  box.innerHTML=
  '<div class="vm-autobar"><div class="vab-t"><b>⚡ 自动配置 · 不用你折腾</b>'+
    '<small>服务端会自动记住每台真实系统的接入地址并自动填好；没配过的点「一键自动配置」运行一次脚本，之后侧栏点开就直接进真实电脑。</small></div>'+
    '<div class="vab-b"><button id="vmDetectBtn">⟳ 自动检测本机真实系统</button>'+
    '<button id="vmCloudPc">☁ 微软官方云电脑（正版 Windows）</button>'+
    '<button id="vmSetupCur" class="vab-main">⚡ 一键自动配置（'+vmName(CUR_OS)+'）</button></div></div>'+
  VM_OS.map(v=>{
    const d=VMSTATE[v.id], srv=VM_SRV[v.id]||{}, on=!!d.on, remote=vmRealUrl(v.id);
    const m=VM_AUTO.machines[v.id]||{}, src=m.source||(remote?'saved':'none');
    return '<div class="vm-card '+v.id+(on?' running':'')+(remote?' hasreal':'')+'">'+
      '<div class="vm-ico">⊞</div><div class="vm-main">'+
      '<div class="vm-title"><b>'+v.name+'</b><span class="vm-state '+(on?'live':'off')+'">'+(on?'● 运行中':'○ 已关机')+'</span>'+
        '<span class="vm-real-tag '+(remote?'ok':'no')+'">'+(remote?'⚡ 真实系统已自动配置':'○ 真实系统未配置')+'</span></div>'+
      '<small>'+esc(v.ver)+' · '+esc(v.d)+'</small>'+
      '<div class="vm-meta">实例 #'+esc(srv.id||('VM-'+v.id.toUpperCase()))+' · 本机开机 '+(d.boots||0)+' 次 · 服务端记录 '+(srv.boots||0)+' 次 · 文档 '+Object.keys(d.docs||{}).length+' 个 · 窗口 '+Object.keys(d.wins||{}).length+' 个'+(d.lastBoot?' · 上次启动 '+new Date(d.lastBoot).toLocaleString('zh-CN'):'')+'</div>'+
      '<div class="vm-btns">'+
        (remote?'<button class="btn primary" data-vmreal="'+v.id+'">⚡ 进入真实 Windows</button><button class="btn" data-vmgo="'+v.id+'">▣ 进入 Web 桌面实例</button>'
               :'<button class="btn primary" data-vmgo="'+v.id+'">▣ 直接进入（自动开机）</button>')+
        (on?'<button class="btn" data-vmoff="'+v.id+'">⏻ 关机</button>':'')+
        '<button class="btn" data-vmreboot="'+v.id+'">↻ 重启</button>'+
        '<button class="btn" data-vmtpl="'+v.id+'">↓ 离线模板</button>'+
        '<button class="btn" data-vmfloat="'+v.id+'">▢ 浮窗</button>'+
        '<button class="btn" data-vmsetup="'+v.id+'">⚡ 一键自动配置这台</button>'+
      '</div>'+
      '<div class="vm-real-status">接入地址：<b>'+(remote?esc(remote):'未配置')+'</b> · 来源：'+(srcName[src]||'未配置')+(m.configured?' · 服务端已就绪':'')+'</div>'+
      '<div class="vm-remote"><input data-vmurl="'+v.id+'" placeholder="真实远程桌面地址（noVNC / Guacamole / RDP Web）" value="'+esc(remote)+'" autocomplete="off">'+
        '<button data-vmopen="'+v.id+'">'+(remote?'⟳ 更新并进入':'接入真实系统')+'</button><button data-vmext="'+v.id+'">外部打开</button>'+
        (remote?'<button data-vmclear="'+v.id+'">✕ 清除地址</button>':'')+'</div>'+
      '<div class="vm-imgs"><div class="vm-img-title">◈ 官方正版镜像 · '+esc(v.name)+'（微软官方来源）</div>'+vmImagesHtml(v.id)+'</div>'+
      '</div></div>';
  }).join('')+
  '<div class="honest"><b>实话实说 ·「点开就进真实电脑」是怎么做到的：</b>真正的 Windows 需要 CPU 虚拟化、系统镜像和微软授权；托管本站的服务器没有 /dev/kvm、没有虚拟化软件、也没有镜像，浏览器更不可能加载系统镜像，所以网页本身变不出一台真 Windows。能自动化的部分已经全部自动化：<br>'+
    '① 侧栏三台实例<strong>点一下自动开机并进入</strong>（可交互、独立存档的 Web 虚拟机实例），不用再点开机 / 进入两步；<br>'+
    '② 你已有的真实远程 Windows（noVNC / Guacamole / RDP Web / 云电脑 Web），地址由<strong>服务端自动记住并填好</strong>，点「⚡ 进入真实 Windows」<strong>直接进真电脑</strong>；也可点「⟳ 自动检测本机真实系统」自动发现；<br>'+
    '③ 没有的话点「⚡ 一键自动配置」下载脚本，<strong>在自己电脑上以管理员运行一次</strong>：自动装 VirtualBox、自动下载微软官方评估 ISO、无人值守装好真实 Windows、自动起网页接入网关并带着地址自动打开本站。之后每次点开就是那台真实电脑，不用再折腾。<br>'+
    'Win10 微软没有可脚本直链下载的 ISO（脚本会打开官方下载页，你下载后把路径给它一次），Win7 已结束支持、需自备正版安装介质。上面每台列出的都是微软官方镜像入口，本站只提供入口、不分发也不修改镜像文件。</div>';
  const bind=(attr,fn)=>box.querySelectorAll('['+attr+']').forEach(b=>b.onclick=()=>fn(b.getAttribute(attr),b));
  bind('data-vmon',id=>{ switchDesk(id); vmPower(true); closeOv('vmOverlay'); openDesktop(id); });
  bind('data-vmgo',id=>{ closeOv('vmOverlay'); openDesktop(id); });
  bind('data-vmreal',id=>vmEnterReal(id));
  bind('data-vmsetup',id=>vmSetup(id));
  bind('data-vmclear',id=>{ const m=VM_AUTO.machines[id]||{};
    if(m.source==='env'){ toast('这台由服务端自动配置，不能在网页里清除'); return; }
    vmSaveRemote(id,''); renderVMQuick(); renderVMCenter(); toast('已清除 '+vmName(id)+' 的真实系统地址'); });
  bind('data-vmoff',id=>{ switchDesk(id); vmPower(false); closeOv('desktopOverlay'); $('floatDock').classList.remove('show'); renderVMCenter(); toast(vmName(id)+' 已关机，进度已保存'); });
  bind('data-vmreboot',id=>{ switchDesk(id); vmPower(false); vmPower(true); closeOv('vmOverlay'); openDesktop(id); toast(vmName(id)+' 已重启'); });
  bind('data-vmtpl',id=>downloadTemplate(id));
  bind('data-vmfloat',id=>{ switchDesk(id); if(!DESK.on) vmPower(true); closeOv('vmOverlay'); if(!DESK.open) openDesktop(id); minimizeDesk(); });
  bind('data-vmopen',id=>{ const u=vmRemoteUrl(id); if(!u){ toast('先填这台实例的远程桌面地址'); return; }
    vmSaveRemote(id,u); renderVMQuick(); vmEnterReal(id); });
  bind('data-vmext',id=>{ const u=vmRemoteUrl(id); if(u) window.open(u.startsWith('http')?u:('https://'+u),'_blank','noopener'); });
  bind('data-vmidl',id=>vmImageOpen(id,'download'));
  bind('data-vmibr',id=>vmImageOpen(id,'browser'));
  const d=$('vmDetectBtn'),s=$('vmSetupCur'),c=$('vmCloudPc');
  if(d) d.onclick=vmDetectLocal;
  if(s) s.onclick=()=>vmSetup(CUR_OS);
  if(c) c.onclick=()=>{ closeOv('vmOverlay'); openMore('cloudpc'); };
}
function secProgress(){
  $('moreBody').innerHTML='<h3>进度与浮窗</h3>'+
    '<p>虚拟机的文档内容、窗口状态、当前系统模板都存在本机浏览器里；对话、扩展、模型收藏同样持久保存。关掉页面、重启浏览器，再打开会接着上次的进度。</p>'+
    '<div class="more-cards"><div class="mcard"><b>桌面文档</b><small>'+Object.keys(DESK.docs||{}).length+' 个文档已保存 · 最后一次：'+(DESK.savedAt?new Date(DESK.savedAt).toLocaleString('zh-CN'):'暂无')+'</small></div>'+
    '<div class="mcard"><b>对话记录</b><small>'+S.chats.length+' 个会话 · '+S.chats.reduce((n,c)=>n+(c.msgs||[]).length,0)+' 条消息</small></div>'+
    '<div class="mcard"><b>已安装扩展</b><small>'+D.get('exts',[]).length+' 个</small></div>'+
    '<div class="mcard"><b>虚拟机状态</b><small>'+(DESK.open?'运行中 / 浮窗':'未启动')+' · 当前 '+vmName(DESK.os)+'</small></div></div>'+
    '<div><button class="btn primary" id="pgExport">导出进度包</button><button class="btn" id="pgImport">导入进度包</button><button class="btn" id="pgReset">清空虚拟机进度</button></div>'+
    '<div class="ext-sub">浮窗</div><p>点「缩小为浮窗」后，桌面会缩到右下角小窗，里面可以直接输入问题，用当前模型基于桌面文件内容回答，也能一键把内容发到主聊天。</p>'+
    '<button class="btn" id="pgFloat">打开浮窗</button>';
  $('pgExport').onclick=exportProgress; $('pgImport').onclick=importProgress;
  $('pgReset').onclick=()=>{ DESK.docs={}; DESK.wins={}; saveDesk(); toast('虚拟机进度已清空'); secProgress(); };
  $('pgFloat').onclick=()=>{ closeOv('moreOverlay'); if(!DESK.open) openDesktop(CUR_OS); minimizeDesk(); };
}
function secGames(){
  $('moreBody').innerHTML='<h3>小游戏</h3><p>虚拟机里可以直接玩，不用安装。纯粹本地运行，进度也算进桌面存档。</p>'+
    '<div class="more-cards"><div class="mcard"><b>2048</b><small>方向键 / WASD 合并方块，成绩自动保存</small><button class="btn" data-game="2048">在虚拟机里打开</button></div>'+
    '<div class="mcard"><b>体素建造（我的世界风格）</b><small>等距视角放置 / 破坏方块，6 种材质</small><button class="btn" data-game="vox">在虚拟机里打开</button></div>'+
    '<div class="mcard"><b>我的世界网页版</b><small>Java 版版本列表 + 官方启动器入口</small><button class="btn" data-game="mc">看版本与启动器</button></div></div>';
  $('moreBody').querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>{ closeOv('moreOverlay');
    if(b.dataset.game==='mc') openMore('mc'); else { openDesktop(CUR_OS); openWin(b.dataset.game==='2048'?'game2048':'vox'); } });
}
function secBrowser(){
  $('moreBody').innerHTML='<h3>AI 浏览器 · 独立模块</h3>'+
    '<p>点开后，当前网址<strong>不会跳转</strong>，而是在页面内展开一个带标签条的浏览器外壳：可以新建多个标签、在这些标签里开新页面、前进后退刷新、输入网址或搜索词、看 AI 结果页，全都还在这一个网址里。右侧有 AI 侧栏，顶部 ▣ 可把当前页存进虚拟机文档。</p>'+
    '<div><button class="btn primary" id="mbOpen">▤ 打开 AI 浏览器</button><button class="btn" id="mbStart">打开起始页新标签</button></div>'+
    '<div class="more-cards"><div class="mcard"><b>✓ 真实可用</b><small>多标签外壳与历史记录、站内起始页 / AI 搜索结果页、允许嵌入的站点直接显示、AI 侧栏问答、当前页存入虚拟机、标签持久化。</small></div>'+
    '<div class="mcard"><b>✗ 网页做不到</b><small>在网页标签里启动一个真正的 Edge 进程；绕过 X-Frame-Options / CSP 强制嵌入任何网站；拦截跨域 iframe 内部触发的文件下载。</small></div></div>'+
    '<div class="honest"><b>和真的 Edge 差在哪：</b>浏览器是本机程序，网页不能在自己内部再装一个浏览器进程；网站还能声明「禁止被嵌入」，这是浏览器安全规则，所有网页都得遵守。所以这里给的是<strong>浏览器外壳 + 可嵌入网页 + 站内 AI 结果页</strong>，最接近你要的"一个标签里跑 Edge"，但不是真的 Edge。遇到空白页可用「↗ 外部打开」或「✳ AI 代读」。</div>';
  $('mbOpen').onclick=()=>{ closeOv('moreOverlay'); window.BrowserAPI&&window.BrowserAPI.open(); };
  $('mbStart').onclick=()=>{ closeOv('moreOverlay'); window.BrowserAPI&&window.BrowserAPI.open('bs:start','新标签页'); };
}
function secMail(){
  const a=window.MailAPI?window.MailAPI.account():{};
  $('moreBody').innerHTML='<h3>AI 邮箱 · 独立模块</h3>'+
    '<p>邮箱账号<strong>就在本站创建</strong>，用账号密码直接登录，跟 QQ 邮箱一样的界面和流程，<strong>完全不外接 QQ 邮箱或其它外部邮箱</strong>。账号密码与收件箱会注入 AI 上下文，所以它知道账号密码、能读验证码、能帮你写和发。</p>'+
    '<div><button class="btn primary" id="mmOpen">✉ 打开 AI 邮箱 / 登录</button><button class="btn" id="mmAcc">我的账号</button><button class="btn" id="mmAi">直接问 AI 验证码</button></div>'+
    '<div class="more-cards"><div class="mcard"><b>当前登录账号</b><small>'+esc(a.email||'尚未登录 · 可在里面创建账号')+(a.phone?' · 手机号 '+esc(a.phone):'')+'</small></div>'+
    '<div class="mcard"><b>✓ 真实可用</b><small>服务端创建账号并保存会话与邮件，可登录 / 退出 / 换账号；真实站内收信发信；模拟注册会投递带 6 位验证码的邮件；AI 能读码、给凭据、代发。</small></div>'+
    '<div class="mcard"><b>✗ 投递范围</b><small>@gptall.mail 是站内域名，邮件只在本站账号之间投递，收不到外部来信也发不到外部 —— 这正是「不外接别的邮箱」的代价。</small></div></div>'+
    '<div class="honest"><b>和 QQ 邮箱一样，但不是互联网邮箱：</b>登录框、收件箱、已发送、写邮件、验证码提取、AI 共用全都有；没有互联网 MX 记录，所以不接外部邮件。AI 能读码、给凭据、代发站内邮件，但不能绕过风控替你在第三方网站完成登录。</div>';
  $('mmOpen').onclick=()=>{ closeOv('moreOverlay'); window.MailAPI&&window.MailAPI.open('inbox'); };
  $('mmAcc').onclick=()=>{ closeOv('moreOverlay'); window.MailAPI&&window.MailAPI.open('account'); };
  $('mmAi').onclick=()=>{ closeOv('moreOverlay'); window.MailAPI&&window.MailAPI.open('ai'); };
}
/* ---------- 微软官方云电脑：网页里打开正版 Windows 的合法路径 ---------- */
let CLOUD_ITEMS=[];
function secCloudPC(){
  const desk=window.GPTAllDesktop;
  $('moreBody').innerHTML='<h3>☁ 微软官方云电脑 · 网页里打开正版 Windows</h3>'+
    '<p>我按你说的去查了可行路径：<strong>浏览器里直接进正版 Windows 确实有官方方案</strong>——微软把授权 Windows 跑在自己的云端，用官方 Web 客户端把画面串流到浏览器。下面都是微软官方入口，登录后选「在浏览器中打开」就是真正的 Windows 11 / 10 桌面。</p>'+
    '<div class="ext-sub">微软官方入口</div><div id="cpList" class="more-cards"><div class="mcard"><b>正在读取官方清单…</b></div></div>'+
    (desk?'<div class="ext-sub">桌面版专属能力（网页做不了，装了桌面版才能用）</div>'+
      '<div class="free-actions"><button class="btn primary" id="cpDetect">⟳ 检测本机虚拟机 / 镜像 / 远程桌面端口</button>'+
      '<button class="btn" id="cpRdp">▣ 调用本机官方远程桌面客户端</button></div><div id="cpLocal" class="ext-sub"></div>':'')+
    '<div class="honest"><b>为什么本站不能「自动配置出」一台免费正版 Windows：</b>托管本站的服务器没有 /dev/kvm、没有虚拟化软件、也没有系统镜像与微软授权；浏览器沙箱也不能运行 Windows 内核。查到的浏览器内模拟器（v86 / WebVM / QEMU-WASM）只支持 32 位、内存约 256 MB，实际能跑的是 Win95/98/2000，Win7 只是实验性演示且要自备合法镜像，Win10/11 不现实。<br>'+
    '所以只有三条真实路径：① <strong>微软官方云电脑</strong>（Windows 365 / Azure Virtual Desktop / Dev Box，需订阅与组织账号，官方 Web 客户端登录页不允许被第三方站点嵌入）；② <strong>你自己的远程 Windows</strong>，填 noVNC / Guacamole / RDP Web 地址接进虚拟机中心；③ <strong>本机一键配置脚本</strong>装好真实虚拟机后自动接入。桌面版和手机端还能用微软 <strong>Windows App</strong> 官方客户端直连云电脑，这是网页里做不到的。</div>';
  fetch('/api/cloud/pc',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
    .then(r=>r.json()).then(j=>{ CLOUD_ITEMS=j.items||[]; cpRender(); }).catch(()=>{ $('cpList').innerHTML='<div class="mcard"><b>清单读取失败，可刷新重试</b></div>'; });
  function cpRender(){
    $('cpList').innerHTML=CLOUD_ITEMS.map(x=>'<div class="mcard"><b>'+esc(x.name)+'</b><small>'+esc(x.kind)+' · '+esc(x.official)+' · '+esc(x.note)+'</small>'+
      '<div style="display:flex;gap:6px;margin-top:6px"><button class="btn" data-cpb="'+esc(x.id)+'">▤ 站内标签打开</button>'+
      '<button class="btn" data-cpe="'+esc(x.id)+'">↗ 官方打开</button></div></div>').join('');
    $('cpList').querySelectorAll('[data-cpb]').forEach(b=>b.onclick=()=>{ const x=CLOUD_ITEMS.find(i=>i.id===b.dataset.cpb); if(!x) return;
      closeOv('moreOverlay'); if(window.BrowserAPI&&window.BrowserAPI.open) window.BrowserAPI.open(x.url,x.name); else window.open(x.url,'_blank','noopener'); });
    $('cpList').querySelectorAll('[data-cpe]').forEach(b=>b.onclick=()=>{ const x=CLOUD_ITEMS.find(i=>i.id===b.dataset.cpe); if(x) window.open(x.url,'_blank','noopener'); });
  }
  if($('cpDetect')) $('cpDetect').onclick=async()=>{
    $('cpLocal').textContent='正在检测本机…';
    try{ const d=await desk.detect(); $('cpLocal').innerHTML='虚拟化软件 <b>'+(d.vm.length||0)+'</b> 个 · 找到镜像/磁盘 <b>'+(d.images.length||0)+'</b> 个 · 已开放远程桌面端口 <b>'+(d.ports.join(', ')||'无')+'</b>'+
      (d.images.length?'<br><small>'+d.images.slice(0,4).map(esc).join('<br>')+'</small>':''); }
    catch(e){ $('cpLocal').textContent='检测失败：'+e.message; }
  };
  if($('cpRdp')) $('cpRdp').onclick=async()=>{
    const t=prompt('输入本机远程桌面目标（host:port），例如 localhost:3389 或你的云电脑地址','localhost:3389');
    if(!t) return; const r=await desk.rdp(t); toast(r.ok?('已调用本机远程桌面客户端：'+r.target):('启动失败：'+r.error));
  };
}

/* ---------- 视频中心：站内视频社区 + 官方嵌入入口（合规替代） ---------- */
function secVideo(){
  const desk=window.GPTAllDesktop;
  $('moreBody').innerHTML='<h3>▶ 视频中心 · 能发、能刷、能看别人发的</h3>'+
    '<p>站内视频社区：发布视频后所有人都能在列表里看到并播放，也可以粘贴官方嵌入地址在站内标签里看。名字和界面都是本站自己的，<strong>不冒充任何外部视频平台</strong>。</p>'+
    '<div class="ext-sub">发布视频</div>'+
    '<div class="ext-ai-row"><input id="vcTitle" placeholder="视频标题" maxlength="80"><input id="vcUrl" placeholder="合规视频直链（mp4 / webm 等）或视频页面地址"><button class="btn primary" id="vcPub">发布</button></div>'+
    (desk?'<div><button class="btn" id="vcLocal">▣ 播放本机视频文件（桌面版专属）</button></div>':'')+
    '<div class="ext-sub">大家发的视频</div><div id="vcList" class="vc-list"></div>'+
    '<div class="ext-sub">播放器</div><div id="vcPlayer" class="vc-player"><small>点上面任意一条即可在这里播放</small></div>'+
    '<div class="ext-sub">官方嵌入入口</div>'+
    '<div class="ext-ai-row"><input id="vcEmbed" placeholder="官方嵌入视频 ID（仅在你所在网络可合法访问时加载）"><button class="btn" id="vcEmbedGo">▤ 站内标签打开</button></div>'+
    '<div class="honest"><b>明确说明 · 不能做的部分：</b>本站<strong>不提供 VPN、跨境代理或任何绕过网络管控的功能</strong>，网页也无法改变你的网络出口或让服务器替你代理境外网站；因此不会承诺"在国内也能打开 YouTube"，也不会把别的平台伪装成"正版 YouTube 嵌在里面"。<br>'+
    '能做的是这个<strong>站内视频社区</strong>：你可以发视频、别人发的会进同一个列表、点开就播；以及上面那个<strong>官方嵌入入口</strong>——只有当你所在网络本来就能合法访问时才会加载，加载不出来就是访问不到，本站不做任何规避。手机端和桌面版还能用本机视频文件与官方客户端，这些是网页里没有的能力。</div>';
  const render=list=>{
    $('vcList').innerHTML=list.length?list.map(v=>'<div class="vc-item"><div><b>'+esc(v.title)+'</b><small>by '+esc(v.by||'guest')+' · '+new Date(v.at||Date.now()).toLocaleString('zh-CN')+'</small></div>'+
      '<button class="btn" data-vcp="'+esc(v.id)+'">▶ 播放</button><button class="btn" data-vco="'+esc(v.id)+'">↗ 原页</button></div>').join('')
      :'<div class="vm-img-empty">还没有人发视频，来发第一条吧</div>';
    $('vcList').querySelectorAll('[data-vcp]').forEach(b=>b.onclick=()=>{ const v=list.find(x=>x.id===b.dataset.vcp); if(v) vcPlay(v.url,v.title); });
    $('vcList').querySelectorAll('[data-vco]').forEach(b=>b.onclick=()=>{ const v=list.find(x=>x.id===b.dataset.vco); if(v) window.open(v.url,'_blank','noopener'); });
  };
  function vcPlay(url,title){
    $('vcPlayer').innerHTML='<div class="vc-title">'+esc(title||'视频')+'</div><video controls autoplay playsinline style="width:100%;max-height:340px;background:#000" src="'+esc(url)+'"></video>'+
      '<div style="margin-top:6px"><button class="btn" id="vcOpen">↗ 在原页面打开</button></div>';
    $('vcOpen').onclick=()=>window.open(url,'_blank','noopener');
  }
  const load=()=>fetch('/api/video/list',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).then(j=>render(j.items||[])).catch(()=>render([]));
  load();
  $('vcPub').onclick=async()=>{
    const title=$('vcTitle').value.trim(),url=$('vcUrl').value.trim();
    if(!title||!url){ toast('标题和视频地址都要填'); return; }
    const by=(window.MineState&&window.MineState.user&&window.MineState.user.name)||'guest';
    try{ const r=await fetch('/api/video/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,url,by})});
      const j=await r.json(); if(!j.ok){ toast(j.error?.message||'发布失败'); return; }
      $('vcTitle').value=''; $('vcUrl').value=''; toast('已发布，所有人都能看到'); load(); vcPlay(url,title);
    }catch(e){ toast('发布失败：'+e.message); }
  };
  if($('vcLocal')) $('vcLocal').onclick=async()=>{ const u=await desk.pickVideo(); if(u) vcPlay(u,'本机视频'); };
  $('vcEmbedGo').onclick=()=>{
    const id=$('vcEmbed').value.trim().replace(/[^A-Za-z0-9_-]/g,'').slice(0,24);
    if(!id){ toast('先填官方嵌入视频 ID'); return; }
    const u='https://www.youtube-nocookie.com/embed/'+id;
    closeOv('moreOverlay'); if(window.BrowserAPI&&window.BrowserAPI.open) window.BrowserAPI.open(u,'官方嵌入播放器'); else window.open(u,'_blank','noopener');
  };
}
/* ---------- 待办日历 ---------- */
function secTodo(){
  const todos=D.get('todos',[]), today=new Date().toISOString().slice(0,10);
  const undone=todos.filter(t=>!t.done), over=undone.filter(t=>t.date&&t.date<today);
  const f=D.get('todoFilter','all');
  const list=todos.filter(t=> f==='today'?(t.date===today||(t.date&&t.date<today)):
    f==='undone'?!t.done : f==='done'?t.done : true)
    .sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||String(a.time||'').localeCompare(String(b.time||'')));
  const save=a=>{ D.set('todos',a); secTodo(); };
  $('moreBody').innerHTML='<h3>待办日历</h3><p>完全在本机保存的日程与任务，可以按日期排、按状态筛，也能让 AI 把一件大事拆成可执行清单。</p>'+
    '<div class="more-cards"><div class="mcard"><b>今天</b><small>'+todos.filter(t=>t.date===today&&!t.done).length+' 项待办</small></div>'+
      '<div class="mcard"><b>逾期</b><small>'+over.length+' 项</small></div>'+
      '<div class="mcard"><b>未完成</b><small>'+undone.length+' 项</small></div>'+
      '<div class="mcard"><b>已完成</b><small>'+todos.filter(t=>t.done).length+' 项</small></div></div>'+
    '<div class="tool-form"><input id="tdText" placeholder="要做什么？例如：完成数学卷子第 3 页">'+
      '<input id="tdDate" type="date" value="'+today+'"><input id="tdTime" type="time">'+
      '<select id="tdTag"><option>日常</option><option>学习</option><option>工作</option><option>生活</option></select>'+
      '<button class="btn primary" id="tdAdd">添加</button></div>'+
    '<div class="free-actions"><button class="btn '+(f==='all'?'primary':'')+'" data-tf="all">全部</button>'+
      ['today','undone','done'].map(k=>'<button class="btn '+(f===k?'primary':'')+'" data-tf="'+k+'">'+({today:'今天',undone:'未完成',done:'已完成'}[k])+'</button>').join('')+
      '<button class="btn" id="tdAi">✳ AI 帮我拆任务</button><button class="btn" id="tdClearDone">清除已完成</button></div>'+
    '<div class="ext-sub">任务清单 <span>'+list.length+'</span></div>'+
    '<div id="tdList">'+(list.length?list.map(t=>'<div class="todo-row '+(t.done?'done':'')+'">'+
      '<input type="checkbox" data-tddone="'+t.id+'" '+(t.done?'checked':'')+'>'+
      '<div class="td-main"><b>'+esc(t.text)+'</b><small>'+esc(t.date||'无日期')+' '+esc(t.time||'')+' · '+esc(t.tag||'日常')+'</small></div>'+
      '<button class="btn" data-tddel="'+t.id+'">删除</button></div>').join(''):
      '<div class="mail-empty">还没有任务。上面填一条，或点「AI 帮我拆任务」。</div>')+'</div>'+
    '<div class="honest">数据只存在你本机浏览器（localStorage），不上传服务端；登录工作台账号后可用「设置 → 云同步」把会话带走，但待办本身不进云端。</div>';
  $('tdAdd').onclick=()=>{ const v=$('tdText').value.trim(); if(!v){ toast('先写点内容'); return; }
    todos.push({id:Date.now(),text:v,date:$('tdDate').value,time:$('tdTime').value,tag:$('tdTag').value,done:false}); save(todos); toast('已添加'); };
  $('tdText').onkeydown=e=>{ if(e.key==='Enter') $('tdAdd').click(); };
  $('moreBody').querySelectorAll('[data-tf]').forEach(b=>b.onclick=()=>{ D.set('todoFilter',b.dataset.tf); secTodo(); });
  $('moreBody').querySelectorAll('[data-tddone]').forEach(b=>b.onclick=()=>{
    const t=todos.find(x=>String(x.id)===b.dataset.tddone); if(t) t.done=b.checked; save(todos); });
  $('moreBody').querySelectorAll('[data-tddel]').forEach(b=>b.onclick=()=>save(todos.filter(x=>String(x.id)!==b.dataset.tddel)));
  $('tdClearDone').onclick=()=>save(todos.filter(t=>!t.done));
  $('tdAi').onclick=()=>{
    const q=$('tdText').value.trim()||'准备一场期末考试复习';
    toast('AI 正在拆解任务…');
    miniAsk('把下面这件事拆成 6-9 条具体、可执行的小任务，每行一条，不要编号、不要解释、不要 Markdown 标记：'+q,
      d=>{ const lines=String(d).split('\n').map(s=>s.replace(/^[\s\d.、\-*·]+/,'').trim()).filter(s=>s.length>2&&s.length<80);
        if(!lines.length) return;
        lines.slice(0,9).forEach(s=>todos.push({id:Date.now()+Math.random(),text:s,date:today,time:'',tag:'学习',done:false}));
        D.set('todos',todos); secTodo(); toast('AI 已拆出 '+Math.min(lines.length,9)+' 条任务'); },
      '你是任务规划助手，只输出每行一条的中文任务清单。');
  };
}
/* ---------- 笔记本 ---------- */
let NOTE_CUR=D.get('noteCur',null);
function secNotes(){
  const notes=D.get('notes',[]);
  let cur=notes.find(n=>String(n.id)===String(NOTE_CUR))||notes[0];
  const save=a=>{ D.set('notes',a); secNotes(); };
  $('moreBody').innerHTML='<h3>笔记本</h3><p>本机保存的多篇笔记，支持搜索、导出 Markdown，以及让 AI 润色、总结或续写。</p>'+
    '<div class="free-actions"><button class="btn primary" id="ntNew">＋ 新建笔记</button>'+
      '<input id="ntSearch" class="ml-mini" placeholder="搜索标题或正文" style="flex:1;min-width:160px">'+
      '<button class="btn" id="ntExport">↓ 导出 .md</button><button class="btn" id="ntDel">删除当前</button></div>'+
    '<div class="note-cols"><div class="note-list" id="ntList"></div>'+
      '<div class="note-edit"><input id="ntTitle" placeholder="笔记标题" value="'+esc(cur?cur.title:'')+'">'+
        '<textarea id="ntText" rows="12" placeholder="在这里写…">'+esc(cur?cur.text:'')+'</textarea>'+
        '<div class="free-actions"><button class="btn primary" id="ntSave">保存</button>'+
          '<button class="btn" data-nai="润色">✳ 润色</button><button class="btn" data-nai="总结">✳ 总结</button>'+
          '<button class="btn" data-nai="续写">✳ 续写</button><span id="ntState"></span></div>'+
        '<div class="note-ai" id="ntAiOut"></div>'+
        '<div class="free-actions"><button class="btn" id="ntApply">把 AI 结果应用为正文</button></div></div></div>'+
    '<div class="honest">笔记保存在本机浏览器（localStorage），不上传服务端；导出的 .md 可以直接放进任何笔记软件。</div>';
  const drawList=q=>{
    const v=String(q||'').toLowerCase();
    $('ntList').innerHTML=(notes.length?notes.filter(n=>!v||(n.title+' '+n.text).toLowerCase().includes(v)).map(n=>
      '<div class="note-item '+(cur&&String(n.id)===String(cur.id)?'on':'')+'" data-nt="'+esc(n.id)+'"><b>'+esc(n.title||'无标题')+'</b>'+
      '<small>'+esc(String(n.text||'').replace(/\s+/g,' ').slice(0,40))+'</small></div>').join(''):
      '<div class="mail-empty">还没有笔记，点「新建笔记」。</div>');
    $('ntList').querySelectorAll('[data-nt]').forEach(el=>el.onclick=()=>{ NOTE_CUR=el.dataset.nt; D.set('noteCur',NOTE_CUR); secNotes(); });
  };
  drawList();
  $('ntSearch').oninput=e=>drawList(e.target.value);
  $('ntNew').onclick=()=>{ const n={id:Date.now(),title:'新笔记',text:'',updatedAt:Date.now()};
    notes.unshift(n); NOTE_CUR=n.id; D.set('noteCur',NOTE_CUR); save(notes); };
  $('ntSave').onclick=()=>{ if(!cur){ toast('先新建一篇笔记'); return; }
    cur.title=$('ntTitle').value.trim()||'无标题'; cur.text=$('ntText').value; cur.updatedAt=Date.now();
    save(notes); toast('已保存'); };
  $('ntDel').onclick=()=>{ if(!cur){ toast('没有可删除的笔记'); return; }
    save(notes.filter(n=>String(n.id)!==String(cur.id))); };
  $('ntExport').onclick=()=>{ if(!cur) return;
    downloadBlob(new Blob(['# '+cur.title+'\n\n'+cur.text],{type:'text/markdown;charset=utf-8'}),
      (cur.title||'笔记').replace(/[\\/:*?"<>|]/g,'_')+'.md'); toast('已导出'); };
  $('moreBody').querySelectorAll('[data-nai]').forEach(b=>b.onclick=()=>{
    const act=b.dataset.nai, text=$('ntText').value.trim(); if(!text){ toast('先写点内容'); return; }
    $('ntState').textContent='AI '+act+'中…'; let out='';
    miniAsk('请对下面这段文字做「'+act+'」处理，直接输出结果，不要解释、不要 Markdown 代码块标记：\n\n'+text.slice(0,4000),
      d=>{ out+=d; $('ntAiOut').textContent=out; },'你是中文写作助手，只输出处理后的正文。');
    setTimeout(()=>{ $('ntState').textContent=''; },7000);
  });
  $('ntApply').onclick=()=>{ const v=$('ntAiOut').textContent.trim(); if(!v){ toast('还没有 AI 结果'); return; }
    $('ntText').value=v; toast('已应用为正文，记得点保存'); };
}
/* ---------- 快捷工具箱 ---------- */
function secTools(){
  $('moreBody').innerHTML='<h3>快捷工具箱</h3><p>纯本机运行的文本与数据小工具，不上传任何内容；也能让 AI 直接解释/翻译输入内容。</p>'+
    '<div class="tk-grid"><div><div class="ext-sub">输入</div><textarea id="tkIn" rows="10" placeholder="粘贴文本、JSON、时间戳或 Base64…"></textarea></div>'+
      '<div><div class="ext-sub">输出 <button class="btn" id="tkCopy" style="font-size:10px;padding:3px 8px">复制</button></div>'+
      '<textarea id="tkOut" rows="10" placeholder="结果会显示在这里"></textarea></div></div>'+
    '<div class="ext-sub">一键处理</div><div class="tool-btns">'+
      [['count','字数统计'],['json','JSON 美化'],['minify','JSON 压缩'],['b64e','Base64 编码'],['b64d','Base64 解码'],
       ['urle','URL 编码'],['urld','URL 解码'],['ts','时间戳 ⇄ 日期'],['reverse','反转字符'],['uniq','去重复行'],
       ['upper','转大写'],['lower','转小写'],['lines','行号标注'],['ai','✳ AI 解释 / 翻译']]
        .map(t=>'<button class="btn" data-tk="'+t[0]+'">'+t[1]+'</button>').join('')+'</div>'+
    '<div class="honest">时间戳工具用你本机时区；Base64 / URL 编解码支持中文；JSON 工具会先校验格式再格式化。AI 解释走本站免费通道。</div>';
  const out=v=>{ $('tkOut').value=String(v); };
  $('tkCopy').onclick=()=>{ try{ navigator.clipboard.writeText($('tkOut').value).catch(()=>{}); toast('已复制结果'); }catch(_){} };
  const tools={
    count:v=>{ const zh=(v.match(/[\u4e00-\u9fa5]/g)||[]).length, words=(v.match(/[A-Za-z0-9_]+/g)||[]).length;
      return '字符 '+v.length+' · 中文 '+zh+' 字 · 英文词 '+words+' · 行 '+v.split('\n').length+' · 字节 '+new Blob([v]).size; },
    json:v=>JSON.stringify(JSON.parse(v),null,2),
    minify:v=>JSON.stringify(JSON.parse(v)),
    b64e:v=>btoa(unescape(encodeURIComponent(v))),
    b64d:v=>decodeURIComponent(escape(atob(v.trim()))),
    urle:v=>encodeURIComponent(v),
    urld:v=>decodeURIComponent(v),
    ts:v=>{ const s=v.trim(); if(/^\d{10,13}$/.test(s)){ const n=s.length===10?+s*1000:+s;
        return new Date(n).toLocaleString('zh-CN')+'  （时间戳 '+s+'）'; }
      const d=new Date(s); return isNaN(d)?'无法识别日期':String(d.getTime())+'  （毫秒时间戳）'; },
    reverse:v=>[...v].reverse().join(''),
    uniq:v=>[...new Set(v.split('\n'))].join('\n'),
    upper:v=>v.toUpperCase(),
    lower:v=>v.toLowerCase(),
    lines:v=>v.split('\n').map((l,i)=>String(i+1).padStart(3,' ')+' | '+l).join('\n')
  };
  $('moreBody').querySelectorAll('[data-tk]').forEach(b=>b.onclick=()=>{
    const v=$('tkIn').value, k=b.dataset.tk;
    if(k==='ai'){ if(!v.trim()){ toast('先输入内容'); return; } let o=''; out('AI 正在处理…');
      miniAsk('请解释或翻译下面这段内容，用中文简洁回答：\n\n'+v.slice(0,4000),d=>{ o+=d; out(o); }); return; }
    try{ out(tools[k](v)); }catch(e){ out('处理失败：'+((e&&e.message)||e)); }
  });
}
function secAbout(){
  $('moreBody').innerHTML='<h3>能力边界 · 哪些是真的，哪些做不到</h3>'+
    '<div class="more-cards">'+
    '<div class="mcard"><b>✓ 真实可用</b><small>同源 AI 通道（浏览器只连本站，服务端转发）、本地文件夹授权读写、PPT/视频解析、生成网站/PPT/图片/视频、AI 浏览器多标签外壳与 AI 结果页、AI 邮箱站内自建账号登录、站内真实收发与 AI 读验证码、扩展、网页虚拟机与进度保存、我的世界版本实时更新。</small></div>'+
    '<div class="mcard"><b>✗ 网页做不到</b><small>在标签页里启动真正的 Edge 进程或绕过 X-Frame-Options、远程控制手机/电脑系统、安装原生 App、下载并运行 Windows/Android 系统镜像（真 Windows 只能接入你自己的远程桌面）、替你收手机号短信注册互联网邮箱、内置 VPN 或改变网络出口。</small></div>'+
    '<div class="mcard"><b>≈ 等价替代</b><small>本地文件夹授权＝直接编辑电脑里的文件；同一网址＋添加到主屏幕＋进度包＝在手机上接着用；网页桌面模板＝可离线打开的虚拟机体验。</small></div>'+
    '<div class="mcard"><b>⚠ 费用</b><small>网站与全部模板、扩展、游戏免费；闭源 GPT-6.x 的 API 调用由模型方计费，本站不收费用也不代收。</small></div></div>';
}

/* ---------- 启动绑定 ---------- */
$('deviceBtn').onclick=openVMCenter;
$('openVM').onclick=openVMCenter;
$('closeVM').onclick=()=>closeOv('vmOverlay');
/* 等全部脚本加载完（含 BrowserAPI）再初始化自动接入 */
setTimeout(()=>{ renderVMQuick(); vmAutoLoad(); vmBootFromUrl(); },1500);
$('deviceStripBtn').onclick=openDevice;
$('closeDevice').onclick=()=>closeOv('deviceOverlay');
$('openMore').onclick=()=>openMore('network');
$('openBrowserBtn').onclick=()=>window.BrowserAPI&&window.BrowserAPI.open();
$('openMailBtn').onclick=()=>window.MailAPI&&window.MailAPI.open();
$('closeMore').onclick=()=>closeOv('moreOverlay');
renderDeviceStrip();

/* ================= 虚拟机中心 · 三台独立实例 ================= */
const VM_OS=[
  {id:'win7',name:'Windows 7',ver:'6.1 · 2009',d:'Aero 玻璃主题、经典开始菜单与任务栏',boot:'显示 Aero 桌面与开始菜单…'},
  {id:'win10',name:'Windows 10',ver:'10.0 · 2015',d:'扁平化开始菜单、深色任务栏',boot:'正在启动 Windows 10…'},
  {id:'win11',name:'Windows 11',ver:'10.0.22000 · 2021',d:'居中任务栏、圆角窗口',boot:'正在启动 Windows 11…'}
];
function vmName(os){ const v=VM_OS.find(x=>x.id===os); return v?v.name:'Windows 11'; }
function osLabel(os){ return vmName(os)+' · 网页虚拟机实例'; }
function blankDesk(os){
  return {os,open:false,on:false,docs:{'欢迎.txt':'欢迎来到 '+vmName(os)+' 虚拟机实例。\n\n这是可以真实编辑的文档：随便改几个字，退出后再进来内容还在。\n\n试试终端里的 help / ls / cat 命令，或打开记事本、文件管理器、2048、体素建造。'},
    wins:{},savedAt:0,best:0,score:0,vox:null,boots:0,lastBoot:0};
}
let VMSTATE=D.get('vms',null);
if(!VMSTATE||typeof VMSTATE!=='object') VMSTATE={};
/* 兼容老版本：原来的单一桌面进度迁到 Win11 实例 */
const OLD_DESK=D.get('desk',null);
if(OLD_DESK&&!VMSTATE.win11) VMSTATE.win11=Object.assign(blankDesk('win11'),OLD_DESK,{os:'win11'});
VM_OS.forEach(v=>{ if(!VMSTATE[v.id]||typeof VMSTATE[v.id]!=='object') VMSTATE[v.id]=blankDesk(v.id); VMSTATE[v.id].os=v.id; });
let CUR_OS=D.get('os','win11');
if(!VM_OS.some(v=>v.id===CUR_OS)) CUR_OS='win11';
let DESK=VMSTATE[CUR_OS];
let VM_SRV={};
function saveDesk(){ DESK.savedAt=Date.now(); D.set('vms',VMSTATE); D.set('os',DESK.os); }
function switchDesk(os){
  const v=VMSTATE[os]; if(!v) return;
  saveDesk();
  DESK=v; CUR_OS=os; D.set('os',os);
  const box=$('deskWins'); if(box) box.innerHTML='';
  WIN_SEQ=0; saveDesk();
}
function vmPower(on){
  DESK.on=on;
  if(on){ DESK.boots=(DESK.boots||0)+1; DESK.lastBoot=Date.now(); }
  else { DESK.open=false; DESK.wins={}; const box=$('deskWins'); if(box) box.innerHTML=''; }
  saveDesk();
  fetch('/api/vm/boot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({os:DESK.os,on})})
    .then(r=>r.json()).then(j=>{ VM_SRV=j.instances||{}; if(typeof renderVMCenter==='function'&&$('vmOverlay').classList.contains('show')) renderVMCenter(); }).catch(()=>{});
}
window.DeskAPI={
  saveDoc(name,text){ DESK.docs=DESK.docs||{}; DESK.docs[name]=String(text||''); saveDesk();
    try{ if(typeof renderWinBody==='function'){ const el=$('w_files'); if(el) renderWinBody(el,'files'); } }catch(_){} },
  docs(){ return DESK.docs||{}; },
  openFiles(){ closeOv('moreOverlay'); closeOv('browserOverlay'); openDesktop(CUR_OS); openWin('files'); }
};
const WIN_APPS={
  files:{name:'文件管理器',icon:'▤'}, note:{name:'记事本',icon:'≡'}, term:{name:'终端',icon:'▸'},
  game2048:{name:'2048',icon:'▦'}, vox:{name:'体素建造',icon:'◇'}, mc:{name:'我的世界',icon:'◎'}, about:{name:'关于这台电脑',icon:'i'}
};
let WIN_SEQ=0;
function openDesktop(os){
  if(os&&VM_OS.some(v=>v.id===os)&&os!==DESK.os) switchDesk(os);
  if(!DESK.on) vmPower(true);
  DESK.open=true; D.set('os',DESK.os); saveDesk();
  closeOv('moreOverlay'); closeOv('vmOverlay'); openOv('desktopOverlay');
  $('desk').className='desk '+DESK.os;
  $('deskOsName').textContent=osLabel(DESK.os)+'（进度自动保存）';
  renderDeskIcons(); renderStartMenu(); renderTaskbar(); tickClock();
  Object.keys(DESK.wins||{}).forEach(id=>{ if(WIN_APPS[id]) openWin(id,true); });
}
function renderDeskIcons(){
  $('deskIcons').innerHTML=Object.entries(WIN_APPS).map(([id,a])=>'<div class="desk-icon" data-app="'+id+'"><div class="di">'+a.icon+'</div>'+a.name+'</div>').join('');
  $('deskIcons').querySelectorAll('[data-app]').forEach(el=>el.onclick=()=>openWin(el.dataset.app));
}
function renderStartMenu(){
  $('deskStartMenu').innerHTML='<div style="color:#94a3b8;font-size:11px;padding:4px 10px 8px">'+vmName(DESK.os)+' · 所有应用</div>'+
    Object.entries(WIN_APPS).map(([id,a])=>'<button data-app="'+id+'">'+a.icon+'　'+a.name+'</button>').join('')+
    '<div style="border-top:1px solid rgba(255,255,255,.12);margin-top:8px;padding-top:8px"><button id="smFloat">—　缩小为浮窗</button><button id="smExit">×　退出（自动保存）</button></div>';
  $('deskStartMenu').querySelectorAll('[data-app]').forEach(b=>b.onclick=()=>{ openWin(b.dataset.app); $('deskStartMenu').classList.remove('show'); });
  $('smFloat').onclick=()=>{ $('deskStartMenu').classList.remove('show'); minimizeDesk(); };
  $('smExit').onclick=()=>{ $('deskStartMenu').classList.remove('show'); closeDesk(); };
}
function renderTaskbar(){
  $('deskTbItems').innerHTML=Object.keys(DESK.wins||{}).filter(id=>WIN_APPS[id]).map(id=>
    '<button data-w="'+id+'">'+WIN_APPS[id].icon+' '+WIN_APPS[id].name+'</button>').join('');
  $('deskTbItems').querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{ const w=$('dw_'+b.dataset.w); if(w) w.classList.remove('min'); });
}
function tickClock(){ $('deskClock').textContent=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}); }
setInterval(tickClock,30000);
function openWin(id,silent){
  const a=WIN_APPS[id]; if(!a) return;
  if(!DESK.wins) DESK.wins={};
  DESK.wins[id]={x:60+((WIN_SEQ*28)%220),y:30+((WIN_SEQ*22)%150)}; WIN_SEQ++;
  let el=$('dw_'+id);
  if(el){ el.classList.remove('min'); renderWinBody(el,id); renderTaskbar(); return; }
  el=document.createElement('div'); el.className='dwin'; el.id='dw_'+id;
  el.style.left=DESK.wins[id].x+'px'; el.style.top=DESK.wins[id].y+'px';
  el.innerHTML='<div class="dw-head"><span>'+a.icon+' '+a.name+'</span><span><button data-a="min">—</button><button data-a="close">×</button></span></div><div class="dw-body"></div>';
  $('deskWins').appendChild(el);
  el.querySelector('[data-a="min"]').onclick=()=>el.classList.add('min');
  el.querySelector('[data-a="close"]').onclick=()=>{ el.remove(); delete DESK.wins[id]; saveDesk(); renderTaskbar(); };
  const hd=el.querySelector('.dw-head'); let sx=0,sy=0,ox=0,oy=0,drag=false;
  hd.onmousedown=e=>{ if(e.target.tagName==='BUTTON') return; drag=true; sx=e.clientX; sy=e.clientY;
    ox=parseInt(el.style.left)||0; oy=parseInt(el.style.top)||0; e.preventDefault(); };
  document.addEventListener('mousemove',e=>{ if(!drag) return;
    el.style.left=Math.max(0,ox+e.clientX-sx)+'px'; el.style.top=Math.max(0,oy+e.clientY-sy)+'px'; });
  document.addEventListener('mouseup',()=>{ if(drag&&DESK.wins[id]){ DESK.wins[id].x=parseInt(el.style.left); DESK.wins[id].y=parseInt(el.style.top); saveDesk(); } drag=false; });
  renderWinBody(el,id); renderTaskbar(); if(!silent) saveDesk();
}
function renderWinBody(el,id){
  const b=el.querySelector('.dw-body');
  if(id==='note'){
    const keys=Object.keys(DESK.docs||{}), cur=el.dataset.doc||keys[0]||'新建文档.txt';
    el.dataset.doc=cur; if(!DESK.docs) DESK.docs={}; if(DESK.docs[cur]===undefined) DESK.docs[cur]='';
    b.innerHTML='<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;font-size:11px">'+
      '<select id="noteSel" style="padding:4px;border:1px solid #cbd5e1;border-radius:6px">'+keys.map(k=>'<option '+(k===cur?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select>'+
      '<button id="noteNew" style="border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px">＋新建</button>'+
      '<span style="color:#64748b" id="noteState">自动保存</span></div>'+
      '<textarea id="noteArea" style="height:calc(100% - 40px)">'+esc(DESK.docs[cur])+'</textarea>';
    let tm=null;
    $('noteArea').oninput=e=>{ DESK.docs[cur]=e.target.value; $('noteState').textContent='保存中…';
      clearTimeout(tm); tm=setTimeout(()=>{ saveDesk(); $('noteState').textContent='已保存 '+new Date().toLocaleTimeString('zh-CN'); },400); };
    $('noteSel').onchange=e=>{ el.dataset.doc=e.target.value; renderWinBody(el,id); };
    $('noteNew').onclick=()=>{ const n='新建文档'+(keys.length+1)+'.txt'; DESK.docs[n]=''; saveDesk(); el.dataset.doc=n; renderWinBody(el,id); };
  }
  else if(id==='files'){
    const docs=Object.keys(DESK.docs||{}), local=DEV.files||[];
    b.innerHTML='<b>▤ 桌面文档</b><div class="file-tree" style="margin:8px 0">'+(docs.map(k=>'<div class="file-row"><span>≡</span><span class="fn">'+esc(k)+'</span><button data-d="'+esc(k)+'">打开</button></div>').join('')||'<div class="file-row">暂无文档</div>')+'</div>'+
      '<b>▣ 本地电脑文件</b><div style="font-size:11.5px;color:#64748b;margin:6px 0">'+(local.length?'已连接 '+esc(DEV.dirName)+'，共 '+local.length+' 个文件':'未连接。到左上角 ☁ 设备中心 → 本地电脑 授权文件夹后，这里会列出真实文件。')+'</div>'+
      '<div class="file-tree" style="margin:8px 0">'+local.slice(0,40).map(f=>'<div class="file-row"><span>▤</span><span class="fn">'+esc(f.path)+'</span></div>').join('')+'</div>'+
      '<button id="filesAsk" style="border:1px solid #0f766e;color:#0f766e;border-radius:6px;padding:5px 10px">把这台电脑的内容发给模型</button>';
    b.querySelectorAll('[data-d]').forEach(x=>x.onclick=()=>{ el.dataset.doc=x.dataset.d; openWin('note',true); const n=$('dw_note'); if(n){ n.dataset.doc=x.dataset.d; renderWinBody(n,'note'); } });
    $('filesAsk').onclick=()=>{ closeOv('desktopOverlay'); sendTextToChat(fileCtx()); };
  }
  else if(id==='term'){
    b.innerHTML='<div id="termOut" style="font-family:monospace;font-size:12px;white-space:pre-wrap;height:calc(100% - 34px);overflow:auto;color:#334155"></div>'+
      '<div style="display:flex;gap:6px;margin-top:6px"><span>$</span><input id="termIn" style="flex:1;border:0;outline:none;font-family:monospace;font-size:12px" placeholder="输入 help 查看命令"></div>';
    const out=$('termOut'); const put=s=>{ out.textContent+=s+'\n'; out.scrollTop=out.scrollHeight; };
    put('GPT All Virtual Machine ['+vmName(DESK.os)+' 实例]'); put('输入 help 查看可用命令。');
    $('termIn').onkeydown=e=>{ if(e.key!=='Enter') return; const v=e.target.value.trim(); e.target.value=''; put('$ '+v);
      const [c,...args]=v.split(/\s+/);
      if(c==='help') put('help  ls  cat <文件>  open <应用>  date  ver  whoami  files  clear');
      else if(c==='ls') put(Object.keys(DESK.docs||{}).join('  ')||'(空)');
      else if(c==='cat') put(DESK.docs?.[args.join(' ')]??'找不到文件');
      else if(c==='open'){ const k=args[0]; if(WIN_APPS[k]){ openWin(k); put('已打开 '+WIN_APPS[k].name); } else put('未知应用：'+(k||'')); }
      else if(c==='date') put(new Date().toLocaleString('zh-CN'));
      else if(c==='ver') put(vmName(DESK.os)+' · GPT All VM 实例 · 已开机 '+(DESK.boots||0)+' 次（Web 虚拟机，非系统镜像）');
      else if(c==='whoami') put('本地用户 · 数据仅存此浏览器');
      else if(c==='files') put((DEV.files||[]).map(f=>f.path).join('\n')||'未连接本地文件夹');
      else if(c==='clear') out.textContent='';
      else if(v) put('未知命令：'+c);
    };
  }
  else if(id==='game2048') render2048(b);
  else if(id==='vox') renderVox(b);
  else if(id==='mc'){
    b.innerHTML='<b>◎ 我的世界</b><p style="color:#64748b">官方 Java 版版本清单可实时拉取（最新 '+esc(D.get('mcLatest','26.4.1'))+'）。网页速玩用等距体素建造器，Java 版启动器请到「更多 → 我的世界」。</p>'+
      '<button id="mcV" style="border:1px solid #0f766e;color:#0f766e;border-radius:6px;padding:5px 10px;margin-right:6px">查看版本与启动器</button>'+
      '<button id="mcG" style="border:1px solid #cbd5e1;border-radius:6px;padding:5px 10px">打开体素建造</button>';
    $('mcV').onclick=()=>{ closeOv('desktopOverlay'); openMore('mc'); };
    $('mcG').onclick=()=>openWin('vox');
  }
  else if(id==='about'){
    b.innerHTML='<b>关于这台虚拟机</b><p style="color:#64748b;line-height:1.8">这是 '+vmName(DESK.os)+' 的独立 Web 虚拟机实例：窗口、任务栏、开始菜单、文件、记事本、终端、游戏都真实可交互，文档与窗口状态各自保存，关机重开还在，三台实例互不影响。</p>'+
      '<p style="color:#64748b">网页内不加载 Windows 系统镜像（那需要 CPU 虚拟化与微软授权）；要跑真正的系统，在「虚拟机中心」给这台实例填入你自己的 noVNC / RDP Web 远程桌面地址即可接入。</p>'+
      '<b>当前实例状态</b><p style="color:#64748b">系统：'+vmName(DESK.os)+' · 已开机 '+(DESK.boots||0)+' 次 · 文档 '+Object.keys(DESK.docs||{}).length+' 个 · 窗口 '+Object.keys(DESK.wins||{}).length+' 个 · 最后保存 '+(DESK.savedAt?new Date(DESK.savedAt).toLocaleString('zh-CN'):'—')+'</p>';
  }
}
function render2048(b){
  let g=D.get('g2048',null);
  if(!g||!g.length){ g=Array(16).fill(0); add(g); add(g); }
  const draw=()=>{
    b.innerHTML='<div style="text-align:center;font-size:12px;color:#64748b;margin-bottom:4px">2048 · 方向键 / WASD　当前 '+DESK.score+'　最佳 '+DESK.best+'</div>'+
      '<div class="g2048">'+g.map(v=>'<div data-v="'+v+'">'+(v||'')+'</div>').join('')+'</div>'+
      '<div style="text-align:center"><button id="gNew" style="border:1px solid #cbd5e1;border-radius:6px;padding:4px 10px">重新开始</button></div>';
    $('gNew').onclick=()=>{ g=Array(16).fill(0); add(g); add(g); DESK.score=0; saveDesk(); draw(); };
  };
  function add(a){ const z=a.map((v,i)=>v===0?i:-1).filter(i=>i>=0);
    if(z.length) a[z[Math.floor(Math.random()*z.length)]]=Math.random()<.9?2:4; }
  function slide(row){ let a=row.filter(x=>x),out=[];
    for(let i=0;i<a.length;i++){ if(a[i]===a[i+1]){ out.push(a[i]*2); DESK.score+=a[i]*2; i++; } else out.push(a[i]); }
    while(out.length<4) out.push(0); return out; }
  const move=k=>{ const before=g.join(',');
    for(let i=0;i<4;i++){
      let idx;
      if(k==='l') idx=[i*4,i*4+1,i*4+2,i*4+3];
      if(k==='r') idx=[i*4+3,i*4+2,i*4+1,i*4];
      if(k==='u') idx=[i,i+4,i+8,i+12];
      if(k==='d') idx=[i+12,i+8,i+4,i];
      const r=slide(idx.map(j=>g[j])); idx.forEach((j,n)=>g[j]=r[n]);
    }
    if(g.join(',')!==before){ add(g); DESK.best=Math.max(DESK.best||0,DESK.best||0); DESK.best=Math.max(DESK.best,DESK.score||0); D.set('g2048',g); saveDesk(); }
    draw();
  };
  draw();
  const handler=e=>{ const map={ArrowLeft:'l',ArrowRight:'r',ArrowUp:'u',ArrowDown:'d',a:'l',d:'r',w:'u',s:'d'};
    const k=map[e.key]; if(!k||!$('dw_game2048')) return; e.preventDefault(); move(k); };
  document.addEventListener('keydown',handler,{once:false});
}
function renderVox(b){
  const N=8, mats=[['草','#5fa84a','#3d7a33','#79c463'],['泥土','#8b5a2b','#6b4420','#a8703c'],['石','#9aa0a6','#6f767c','#b6bcc2'],['木','#b07b3e','#7c5528','#cf9a58'],['沙','#e6d08a','#bca85f','#f3e2aa'],['玻璃','#9fd8ea','#6fa8bd','#c5ecf7']];
  let world=DESK.vox&&DESK.vox.length?DESK.vox:Array.from({length:N},()=>Array.from({length:N},()=>({h:0,m:0})));
  let mat=0;
  b.innerHTML='<div class="vox-wrap"><div class="vox-bar">材质：'+mats.map((m,i)=>'<button data-m="'+i+'" class="'+(i===0?'on':'')+'">'+m[0]+'</button>').join('')+
    ' <button id="voxReset">清空</button></div><canvas id="voxCanvas" width="380" height="330"></canvas>'+
    '<div style="font-size:11px;color:#64748b">左键放方块 · 右键 / Shift+左键 拆方块 · 滚轮换材质</div></div>';
  const cv=$('voxCanvas'), cx=cv.getContext('2d');
  const proj=(x,y,h)=>({x:190+(x-y)*24, y:60+(x+y)*12-h*20});
  const cellH=(x,y)=>world[x][y].h;
  const face=(pts,fill)=>{ cx.beginPath(); cx.moveTo(pts[0].x,pts[0].y); pts.slice(1).forEach(p=>cx.lineTo(p.x,p.y)); cx.closePath(); cx.fillStyle=fill; cx.fill(); cx.strokeStyle='rgba(0,0,0,.16)'; cx.stroke(); };
  const cube=(x,y,lvl,m)=>{
    const c=mats[m]||mats[0], t=proj(x,y,lvl+1), r=proj(x+1,y,lvl+1), bo=proj(x+1,y+1,lvl+1), l=proj(x,y+1,lvl+1);
    const b0=proj(x,y,lvl), br=proj(x+1,y,lvl), bb=proj(x+1,y+1,lvl), bl=proj(x,y+1,lvl);
    face([l,bo,bb,bl],c[1]); face([r,bo,bb,br],c[2]); face([t,r,bo,l],c[0]);
  };
  const draw=()=>{ cx.fillStyle='#8ec5ee'; cx.fillRect(0,0,380,330);
    cx.fillStyle='#dbeafe'; cx.fillRect(0,0,380,52);
    for(let s=0;s<=2*N-2;s++) for(let x=0;x<N;x++){ const y=s-x; if(y<0||y>=N) continue;
      for(let l=0;l<world[x][y].h;l++) cube(x,y,l,world[x][y].m); }
    cx.fillStyle='#475569'; cx.font='11px sans-serif'; cx.fillText('GPT All 体素建造 · '+N+'×'+N+' · 方块 '+world.reduce((a,r)=>a+r.reduce((p,c)=>p+c.h,0),0),8,318);
  };
  const hit=(e)=>{ const r=cv.getBoundingClientRect(), px=(e.clientX-r.left)*380/r.width, py=(e.clientY-r.top)*330/r.height;
    let best=null;
    for(let x=0;x<N;x++) for(let y=0;y<N;y++){ const h=world[x][y].h, p=proj(x,y,h+1);
      const dx=Math.abs(px-(p.x)), dy=Math.abs(py-(p.y+10));
      if(dx<24&&dy<18&&(!best||(x+y)>(best.x+best.y))) best={x,y}; }
    return best; };
  cv.oncontextmenu=e=>e.preventDefault();
  cv.onmousedown=e=>{ const c=hit(e); if(!c) return;
    const cell=world[c.x][c.y], rm=e.button===2||e.shiftKey;
    if(rm){ if(cell.h>0) cell.h--; } else { if(cell.h<5) cell.h++; cell.m=mat; }
    DESK.vox=world; saveDesk(); draw(); };
  cv.onwheel=e=>{ e.preventDefault(); mat=(mat+(e.deltaY>0?1:mats.length-1))%mats.length;
    b.querySelectorAll('[data-m]').forEach(x=>x.classList.toggle('on',+x.dataset.m===mat)); };
  b.querySelectorAll('[data-m]').forEach(x=>x.onclick=()=>{ mat=+x.dataset.m; b.querySelectorAll('[data-m]').forEach(y=>y.classList.toggle('on',y===x)); });
  $('voxReset').onclick=()=>{ world=Array.from({length:N},()=>Array.from({length:N},()=>({h:0,m:0}))); DESK.vox=world; saveDesk(); draw(); };
  draw();
}
function minimizeDesk(){ closeOv('desktopOverlay'); $('floatDock').classList.add('show'); renderFloatDock(); }
function renderFloatDock(){
  $('fdTitle').textContent=vmName(DESK.os)+' · 浮窗';
  const docs=Object.keys(DESK.docs||{});
  $('fdPreview').textContent='桌面：'+docs.length+' 个文档（'+(docs.slice(0,3).join('、')||'暂无')+'）· 本地文件 '+(DEV.files||[]).length+' 个 · 窗口 '+Object.keys(DESK.wins||{}).length+' 个';
}
function closeDesk(){ closeOv('desktopOverlay'); $('floatDock').classList.remove('show'); DESK.open=false; saveDesk(); }
let fdAnswer='';
function fdAsk(){
  const q=$('fdAsk').value.trim(); if(!q) return;
  $('fdChat').textContent='▸ '+q+'\n\n正在请求当前模型…'; fdAnswer=''; $('fdAsk').value='';
  miniAsk(fileCtx()+'\n\n我的问题：'+q,d=>{
    if(/^（.*(限流|通道|超时|未返回)/.test(d)){ $('fdChat').textContent='▸ '+q+'\n\n'+d.slice(0,220); return; }
    if(!fdAnswer) $('fdChat').textContent='▸ '+q+'\n\n';
    fdAnswer+=d; $('fdChat').textContent='▸ '+q+'\n\n'+fdAnswer; $('fdChat').scrollTop=$('fdChat').scrollHeight; });
}
$('deskMini').onclick=minimizeDesk;
$('deskClose').onclick=closeDesk;
$('deskStart').onclick=e=>{ e.stopPropagation(); $('deskStartMenu').classList.toggle('show'); };
$('deskStage').onclick=()=>$('deskStartMenu').classList.remove('show');
$('fdRestore').onclick=()=>{ $('floatDock').classList.remove('show'); openOv('desktopOverlay'); };
$('fdClose').onclick=()=>closeDesk();
$('fdSend').onclick=fdAsk;
$('fdAsk').onkeydown=e=>{ if(e.key==='Enter') fdAsk(); };
$('fdSendMain').onclick=()=>{ const t=$('fdAsk').value||'请分析这台电脑里的内容';
  sendTextToChat((fdAnswer?fileCtx()+'\n\n【上一个问题的回答】\n'+fdAnswer.slice(0,1500)+'\n\n':'')+'请继续：'+t);
  toast('已发到主聊天输入框'); };
$('fdOpenDesk').onclick=()=>{ $('floatDock').classList.remove('show'); openDesktop(DESK.os); };
/* 浮窗可拖动 */
(()=>{ const d=$('floatDock'),h=$('fdHead'); let sx=0,sy=0,ox=0,oy=0,on=false;
  h.onmousedown=e=>{ on=true; sx=e.clientX; sy=e.clientY; ox=d.offsetLeft; oy=d.offsetTop; d.style.right='auto'; d.style.bottom='auto'; };
  document.addEventListener('mousemove',e=>{ if(!on) return; d.style.left=Math.max(0,ox+e.clientX-sx)+'px'; d.style.top=Math.max(0,oy+e.clientY-sy)+'px'; });
  document.addEventListener('mouseup',()=>on=false); })();

/* 模板：生成可离线打开的单文件网页桌面 */
const VM_TPL={
  win7:{title:'Windows 7',file:'Windows7',bg:'linear-gradient(135deg,#0b3d91,#1e88e5 55%,#08306b)'},
  win10:{title:'Windows 10',file:'Windows10',bg:'linear-gradient(135deg,#0b2b4a,#0078d4 60%,#103a63)'},
  win11:{title:'Windows 11',file:'Windows11',bg:'linear-gradient(135deg,#1e3a5f,#0f766e 60%,#312e81)'},
  android:{title:'Android 11',file:'Android11',bg:'linear-gradient(160deg,#0b3d2e,#1b5e20 60%,#004d40)'}
};
function downloadTemplate(os){
  const t=VM_TPL[os]||VM_TPL.win11, title=t.title;
  const html=`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · 虚拟机模板</title><style>
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,"Segoe UI","PingFang SC",sans-serif;height:100vh;display:flex;flex-direction:column;background:${t.bg};color:#e2e8f0}
.bar{height:36px;background:rgba(15,23,42,.85);display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:12px}
.stage{flex:1;position:relative;overflow:hidden;padding:18px}
.icons{display:flex;gap:16px;flex-wrap:wrap}.ico{width:80px;text-align:center;font-size:11px;cursor:pointer;text-shadow:0 1px 3px #000}.ico div{width:46px;height:46px;margin:0 auto 6px;border-radius:11px;background:rgba(255,255,255,.2);display:grid;place-items:center;font-size:23px}
.win{position:absolute;left:8%;top:14%;width:min(560px,88vw);height:64%;background:#fff;color:#1b1b19;border-radius:10px;box-shadow:0 20px 60px rgba(0,0,0,.5);display:none;flex-direction:column;overflow:hidden}
.win.show{display:flex}.wh{height:34px;background:#f1f5f9;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:12px;font-weight:600}.wh button{color:#64748b;padding:0 6px}
.wb{flex:1;padding:12px;font-size:13px;line-height:1.8}.wb textarea{width:100%;height:100%;border:0;outline:none;resize:none;font-size:13px;line-height:1.7}
.task{height:44px;background:rgba(15,23,42,.9);display:flex;align-items:center;gap:8px;padding:0 12px;font-size:12px}.task button{background:rgba(255,255,255,.12);color:#fff;border-radius:6px;padding:6px 12px}
small{color:#94a3b8}</style></head><body>
<div class="bar"><span>${title} · 网页模板（单文件 · 可离线）</span><span id="clock"></span></div>
<div class="stage"><div class="icons">
<div class="ico" onclick="W('note')"><div>📝</div>记事本</div><div class="ico" onclick="W('files')"><div>📁</div>文件</div><div class="ico" onclick="W('about')"><div>ⓘ</div>关于</div></div>
<div class="win" id="w_note"><div class="wh"><span>📝 记事本 · 自动保存</span><button onclick="C('note')">×</button></div><div class="wb"><textarea id="ta" placeholder="在这里写点什么，关掉再打开还在…"></textarea></div></div>
<div class="win" id="w_files"><div class="wh"><span>📁 文件</span><button onclick="C('files')">×</button></div><div class="wb" id="fl"></div></div>
<div class="win" id="w_about"><div class="wh"><span>ⓘ 关于</span><button onclick="C('about')">×</button></div><div class="wb"><b>${title} 网页模板</b><p>这是可离线运行的单文件网页桌面，不是操作系统镜像。文档保存在本机浏览器 localStorage 里，退出后继续编辑。</p><p>完整版（终端、2048、体素建造、模型浮窗）在 GPT All 站点的「更多 → 虚拟机」里。</p></div></div>
</div><div class="task"><button onclick="W('note')">📝 记事本</button><button onclick="W('files')">📁 文件</button><span id="state" style="margin-left:auto"></span></div>
<script>
const K='gptall_tpl_${os}',ta=document.getElementById('ta');let D=JSON.parse(localStorage.getItem(K)||'{"txt":""}');ta.value=D.txt||'';
ta.oninput=()=>{D.txt=ta.value;localStorage.setItem(K,JSON.stringify(D));document.getElementById('state').textContent='已保存 '+new Date().toLocaleTimeString()};
function W(n){document.querySelectorAll('.win').forEach(x=>x.classList.remove('show'));document.getElementById('w_'+n).classList.add('show');if(n==='files')document.getElementById('fl').innerHTML='<b>桌面文档</b><p>记事本.txt · '+(D.txt||'').length+' 字符 · 自动保存</p>';}
function C(n){document.getElementById('w_'+n).classList.remove('show')}
setInterval(()=>document.getElementById('clock').textContent=new Date().toLocaleTimeString(),20000);
document.getElementById('clock').textContent=new Date().toLocaleTimeString();
<\/script></body></html>`;
  downloadBlob(new Blob([html],{type:'text/html;charset=utf-8'}),'GPTAll-'+t.file+'-虚拟机模板.html');
  toast(title+' 虚拟机模板已下载，双击即可离线打开');
}

/* ================= 我的世界 ================= */
let MC={list:[],latest:'26.4.1',at:0,loading:false,filter:'release',q:''};
async function fetchMC(force){
  const cached=D.get('mcVer',null);
  if(!force&&cached&&cached.list&&cached.list.length){ MC=Object.assign(MC,cached); renderMCBody(); return; }
  MC.loading=true; renderMCBody();
  try{
    const r=await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
    const j=await r.json();
    MC.latest=j.latest?.release||'26.4.1';
    MC.list=(j.versions||[]).map(v=>({id:v.id,type:v.type,time:v.releaseTime,url:v.url}));
    MC.at=Date.now();
    D.set('mcVer',{list:MC.list,latest:MC.latest,at:MC.at}); D.set('mcLatest',MC.latest);
  }catch(e){ toast('版本清单拉取失败，使用缓存：'+e.message); }
  MC.loading=false; renderMCBody();
}
function secMC(){
  $('moreBody').innerHTML='<h3>⛏ 我的世界 · Java 版版本与启动器</h3>'+
    '<p>版本数据来自 Mojang 官方 <code>version_manifest_v2.json</code>，每次进这个页面会自动检查更新，新版本发布后这里会自己出现，不用改代码。</p>'+
    '<div id="mcStat" class="mc-stat"></div>'+
    '<div class="mc-input"><button class="btn" id="mcRefresh">↻ 立即检查新版本</button><input id="mcQ" placeholder="搜索版本号，如 1.21 / 26.4"><select id="mcFilter"><option value="release">仅正式版</option><option value="all">含快照与预发布</option></select></div>'+
    '<div class="mc-ver" id="mcVers"></div>'+
    '<div class="ext-sub">下载 · Java 版 / 基岩版 / 网易版 / 桌面版</div>'+
    '<div id="mcSelBox" class="mc-sel">点上面任意版本号，这里会显示它的官方下载入口。</div>'+
    '<div class="mc-downloads">'+
      '<div class="mcard"><b>Java 版全版本</b><small>点上方版本号 → 拉取 Mojang 官方 client.jar 直链（需要启动器才能运行）</small><button class="btn" id="mcJavaHelp">怎么运行</button></div>'+
      '<div class="mcard"><b>基岩版 Bedrock</b><small>Win10/11 · 安卓 · iOS · 主机，官方商店购买安装</small><a class="btn" href="https://www.minecraft.net/zh-hans/download" target="_blank" rel="noopener">官方下载页</a></div>'+
      '<div class="mcard"><b>网易版（国服）</b><small>我的世界中国版，官方客户端与移动端</small><a class="btn" href="https://mc.163.com/" target="_blank" rel="noopener">打开官网</a></div>'+
      '<div class="mcard"><b>GPT All 桌面版</b><small>Windows / Mac / 安卓 / 苹果 / 鸿蒙，自动识别设备，功能与网页版一致</small><button class="btn" id="mcDesktop">去下载</button></div>'+
    '</div>'+
    '<div class="ext-sub">启动器（按你的设备自动切换）</div>'+
    '<div id="mcLaunchers" class="more-cards"></div>'+
    '<div class="ext-sub">网页里直接玩</div>'+
    '<div class="more-cards"><div class="mcard"><b>体素建造器</b><small>站内等距视角放置/破坏方块，6 种材质，进度自动保存</small><button class="btn" id="mcVox">打开</button></div>'+
    '<div class="mcard"><b>Eaglercraft 官方网页版</b><small>浏览器运行 Java 版（第三方项目），点开在新标签使用</small><a class="btn" href="https://eaglercraft.com/" target="_blank" rel="noopener">打开官网</a></div></div>'+
    '<div class="honest"><b>实话实说：</b>Eaglercraft / PCL2 / FCL 都是独立的第三方项目，本站不能把它们打包进网页、也不能替你启动 Java 运行时。这里做的是<strong>真实拉取官方版本清单并自动更新</strong>、按设备给出官方启动器入口，以及站内可玩的体素建造器。Java 版本体需要在电脑上用启动器运行；手机上用 FCL。</div>';
  $('mcRefresh').onclick=()=>fetchMC(true);
  $('mcQ').oninput=e=>{ MC.q=e.target.value; renderMCVers(); };
  $('mcFilter').onchange=e=>{ MC.filter=e.target.value; renderMCVers(); };
  $('mcVox').onclick=()=>{ closeOv('moreOverlay'); openDesktop(CUR_OS); openWin('vox'); };
  $('mcDesktop').onclick=()=>{ closeOv('moreOverlay'); window.MineAPI&&window.MineAPI.open('download'); };
  $('mcJavaHelp').onclick=()=>toast('client.jar 是游戏本体，需要用 PCL2 / FCL 或官方启动器运行；上方启动器区有官方项目页');
  renderMCLaunchers(); fetchMC(false);
}
function renderMCLaunchers(){
  const mob=isMobile();
  const items=[
    {n:'PCL2 · 电脑端启动器',u:'https://github.com/Hex-Dragon/PCL2',d:'Windows 上最常用的 Java 版启动器，支持版本隔离、模组与整合包',rec:!mob},
    {n:'FCL (FoldCraftLauncher) · 手机端启动器',u:'https://github.com/FCL-Team/FoldCraftLauncher',d:'Android 上运行 Java 版，支持 1.21 及更新版本与模组加载器',rec:mob}
  ];
  $('mcLaunchers').innerHTML=items.map(x=>'<div class="mcard" style="'+(x.rec?'border-color:var(--accent);background:var(--accent-soft)':'')+'">'+
    '<b>'+x.n+(x.rec?'　✔ 推荐（已按当前设备自动切换）':'')+'</b><small>'+x.d+'</small>'+
    '<a class="btn" href="'+x.u+'" target="_blank" rel="noopener">打开官方项目页</a></div>').join('');
}
function renderMCBody(){
  const stat=$('mcStat'); if(!stat) return;
  const rel=MC.list.filter(v=>v.type==='release');
  stat.textContent=MC.loading?'正在从 Mojang 官方拉取版本清单…':
    ('官方最新正式版 '+MC.latest+' · 共 '+MC.list.length+' 个版本（正式版 '+rel.length+' 个）· 最近检查 '+(MC.at?new Date(MC.at).toLocaleString('zh-CN'):'—'));
  renderMCVers();
}
function renderMCVers(){
  const box=$('mcVers'); if(!box) return;
  let list=MC.filter==='release'?MC.list.filter(v=>v.type==='release'):MC.list;
  if(MC.q) list=list.filter(v=>v.id.toLowerCase().includes(MC.q.toLowerCase()));
  else { const i=list.findIndex(v=>v.id==='1.21'); if(i>=0) list=list.slice(0,Math.min(i+1,160)); else list=list.slice(0,160); }
  box.innerHTML=(list.length?list.map((v,i)=>'<button data-v="'+esc(v.id)+'" class="'+(i===0&&!MC.q?'latest':'')+'" title="'+(v.time||'')+'">'+esc(v.id)+'</button>').join(''):'<span style="font-size:12px;color:var(--fg3)">没有匹配的版本</span>')+
    (list.length>=160?'<span style="font-size:11px;color:var(--fg3)">…更多版本请用上方搜索</span>':'');
  box.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{
    const v=MC.list.find(x=>x.id===b.dataset.v); if(!v) return;
    MC.sel=v.id; try{ navigator.clipboard.writeText(v.id).catch(()=>{}); }catch(_){}
    const box2=$('mcSelBox'); if(!box2) return;
    box2.innerHTML='<b>'+esc(v.id)+'</b> · '+(v.type==='release'?'正式版':v.type)+' · 发布 '+(v.time?new Date(v.time).toLocaleDateString('zh-CN'):'—')+
      '　<button class="btn primary" id="mcJar">下载官方 client.jar</button><span id="mcJarState"></span>';
    $('mcJar').onclick=async()=>{
      if(!v.url){ toast('该版本没有官方元数据地址'); return; }
      $('mcJarState').textContent='正在访问 Mojang 官方元数据（境外可能稍慢）…';
      try{
        const r=await fetch('/api/mc/meta',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:v.url})});
        const j=await r.json(); const u=j.downloads?.client?.url;
        if(!u) throw new Error('官方元数据里没有 client.jar 直链');
        $('mcJarState').textContent=''; window.open(u,'_blank','noopener'); toast('已打开 Mojang 官方 client.jar 直链');
      }catch(e){ $('mcJarState').textContent=''; toast('读取失败：'+((e&&e.message)||e)); }
    };
  });
}

/* ================= 扩展系统 ================= */
let EXTS=D.get('exts',[]);
function applyExt(){
  EXT_TASKS=[]; EXT_SIDE=[]; EXT_BTNS=[]; EXT_SEND=[];
  EXTS.filter(e=>e.on!==false).forEach(e=>{
    try{ (new Function('GPTAll','window','document',e.code))(GPTAll,window,document); }
    catch(err){ console.warn('扩展执行失败',e.name,err); toast('扩展「'+e.name+'」执行失败：'+err.message); }
  });
  applyExtUI();
  const mc=$('moreCount'); if(mc) mc.textContent=EXTS.length?'('+EXTS.length+')':'';
}
function applyExtUI(){
  document.querySelectorAll('.ext-ui').forEach(x=>x.remove());
  const add=(sel,html,fn)=>{ const p=$(sel); if(!p) return; const d=document.createElement('div'); d.className='ext-ui';
    d.innerHTML=html; const el=d.firstElementChild; if(fn) el.onclick=fn; p.appendChild(el); };
  EXT_TASKS.forEach((t,i)=>{
    const go=()=>{ try{ if(typeof t.run==='function') t.run(); else GPTAll.send(t.p||t.name); $('attachMenu').classList.remove('show'); }
      catch(e){ toast('扩展任务出错：'+e.message); } };
    add('taskBar','<button class="task-btn ext-ui"><span>'+(t.icon||'★')+'</span><b>'+esc(t.name)+'</b><small>'+esc(t.d||'扩展任务')+'</small></button>',go);
    add('sideTasks','<button class="task-line ext-ui"><span>'+(t.icon||'★')+'</span>'+esc(t.name)+'</button>',go);
    add('amTasks','<button class="task-line ext-ui"><span>'+(t.icon||'★')+'</span>'+esc(t.name)+'</button>',go);
  });
  EXT_SIDE.forEach(s=>add('sideTasks','<button class="task-line ext-ui"><span>'+(s.icon||'⌁')+'</span>'+esc(s.name)+'</button>',
    ()=>{ try{ s.run(); }catch(e){ toast('扩展出错：'+e.message); } }));
  renderExtList();
}
/* 包装原有渲染与发送，让扩展持久生效 */
(()=>{
  const origT=window.renderTasks, origS=window.send;
  if(typeof origT==='function') window.renderTasks=function(){ origT(); applyExtUI(); };
  if(typeof origS==='function') window.send=async function(){
    let t=$('input').value;
    for(const fn of EXT_SEND){ try{ const r=fn(t); if(typeof r==='string') t=r; }catch(_){} }
    $('input').value=t; return origS.apply(this,arguments);
  };
})();
const EXT_EXAMPLES=[
`// 周报生成器：点一下自动填入周报模板
GPTAll.task({
  icon:'▦', name:'周报生成器', d:'一键填入本周周报模板',
  p:'请根据以下模板帮我写一份本周周报：\\n1. 本周完成\\n2. 进行中\\n3. 风险与阻塞\\n4. 下周计划',
  run(){ GPTAll.input('请根据以下模板帮我写一份本周周报：\\n1. 本周完成\\n2. 进行中\\n3. 风险与阻塞\\n4. 下周计划'); GPTAll.toast('周报模板已填入'); }
});`,
`// 侧栏入口：一键打开虚拟机
GPTAll.side({ icon:'▣', name:'打开虚拟机中心', run(){ document.getElementById('openVM')?.click(); } });
GPTAll.button('虚拟机快捷入口',()=>{ document.getElementById('openVM')?.click(); });`,
`// 发送前自动加上一句要求
GPTAll.onSend(text => text.includes('简洁') ? text : text + '\\n\\n（请回答简洁一些）');
GPTAll.task({ icon:'✦', name:'翻译助手', p:'把下面内容翻译成地道的英文：' });`
];
function extName(code){
  const m=code.match(/name\s*:\s*['"]([^'"]+)['"]/)||code.match(/^\s*\/\/\s*(.+)$/m);
  return m?m[1]:('扩展 '+new Date().toLocaleTimeString('zh-CN'));
}
function extApply(){
  const code=$('extCode').value.trim();
  if(!code){ toast('先写点扩展代码，或点「载入示例」'); return; }
  EXTS.push({id:Date.now().toString(36),name:extName(code),code,on:true});
  D.set('exts',EXTS); applyExt(); $('extState').textContent='已应用并保存'; toast('扩展已生效，去任务专栏 / 侧栏看看');
}
function renderExtList(){
  const box=$('extList'); if(!box) return;
  $('extCount').textContent='('+EXTS.length+')';
  box.innerHTML=EXTS.length?EXTS.map((e,i)=>'<div class="ext-item"><div class="ei"><b>'+esc(e.name)+'</b><small>'+e.code.length+' 字符 · '+(e.on?'已启用':'已停用')+'</small></div>'+
    '<button data-ea="'+i+'">'+(e.on?'停用':'启用')+'</button><button data-ee="'+i+'">编辑</button><button data-ed="'+i+'">删除</button></div>').join(''):
    '<div style="font-size:12px;color:var(--fg3)">还没有扩展。点「载入示例」或让 AI 帮你写一个。</div>';
  box.querySelectorAll('[data-ea]').forEach(b=>b.onclick=()=>{ EXTS[+b.dataset.ea].on=!EXTS[+b.dataset.ea].on; D.set('exts',EXTS); applyExt(); });
  box.querySelectorAll('[data-ee]').forEach(b=>b.onclick=()=>{ $('extCode').value=EXTS[+b.dataset.ee].code; $('extCode').focus(); });
  box.querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>{ EXTS.splice(+b.dataset.ed,1); D.set('exts',EXTS); applyExt(); });
}
let extExIdx=0;
$('openExt').onclick=()=>{ openOv('extOverlay'); renderExtList(); };
$('closeExt').onclick=()=>closeOv('extOverlay');
$('extApply').onclick=extApply;
$('extExample').onclick=()=>{ $('extCode').value=EXT_EXAMPLES[extExIdx++%EXT_EXAMPLES.length]; $('extState').textContent='示例已载入，点「应用扩展」'; };
$('extFile').onchange=async e=>{ if(e.target.files[0]){ $('extCode').value=await e.target.files[0].text(); toast('已导入，点「应用扩展」'); } };
$('extAiBtn').onclick=()=>{
  const q=$('extAsk').value.trim(); if(!q){ toast('先描述你想要的扩展'); return; }
  $('extState').textContent='AI 正在写扩展…'; $('extCode').value='';
  const prompt='你在为一个网页 AI 工作台写扩展代码。只输出一段可直接执行的 JavaScript 代码，不要解释、不要 Markdown 代码块标记。可用 API：\n'+
    'GPTAll.task({icon,name,d,p,sys,run}) 注册任务按钮；GPTAll.side({icon,name,run}) 注册侧栏入口；GPTAll.button(label,fn) 加更多菜单按钮；GPTAll.onSend(fn) 发送前钩子，fn(text) 可返回新文本；GPTAll.toast(msg)；GPTAll.input(text) 填输入框；GPTAll.ask(prompt,cb)；GPTAll.store(k,v)/GPTAll.get(k)。\n\n需求：'+q;
  miniAsk(prompt,d=>{
    if(/^（.*(限流|通道|超时|未返回)/.test(d)){ $('extState').textContent=d.slice(0,140); return; }
    if(!$('extCode').value) $('extState').textContent='AI 正在写…';
    $('extCode').value+=d;
  },'你是前端工程师，只输出 JavaScript 代码本身，绝对不要输出解释文字或 ``` 代码块标记。');
  setTimeout(()=>{ if($('extCode').value) $('extState').textContent='生成完毕，检查后点「应用扩展」'; },6000);
};

/* ---------- 收尾启动 ---------- */
applyExt();
if(DESK.open&&D.get('floatOpen',false)){ $('floatDock').classList.add('show'); renderFloatDock(); }
