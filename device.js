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
  {id:'browser',name:'🌐 浏览器（真 Edge）'},
  {id:'youtube',name:'▶ YouTube 应用'},
  {id:'bili',name:'📺 哔哩哔哩应用'},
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
  ({network:secNetwork,vm:secVM,cloudpc:secCloudPC,video:secVideo,progress:secProgress,browser:secBrowser,youtube:()=>secApp('youtube'),bili:()=>secApp('bili'),mail:secMail,mc:secMC,games:secGames,todo:secTodo,notes:secNotes,tools:secTools,about:secAbout})[MORE_CUR]?.();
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
  $('moreBody').innerHTML='<h3>浏览器 · Microsoft Edge 真浏览器</h3>'+
    '<p>这个栏目现在<strong>直接运行一个真的 Edge</strong>：服务端跑真实 Chromium（Xvfb 虚拟屏 → x11vnc → websockify → noVNC 串流），画面是真浏览器渲染出来的，地址栏 / 标签 / 后退 / 刷新 / 输入通过 CDP 驱动。所以<strong>不会被 X-Frame-Options 或 CSP 拦住</strong>，Bing、YouTube 这类禁止嵌入的站点也能正常打开。</p>'+
    '<div><button class="btn primary" id="mbOpen">🌐 打开 Edge 真浏览器</button>'+
    '<button class="btn" id="mbStart">打开起始页新标签</button>'+
    '<button class="btn" id="mbOld">旧版 AI 浏览器外壳</button></div>'+
    '<div class="more-cards"><div class="mcard"><b>✓ 真实可用</b><small>真实 Chromium 内核、多标签、任意网址、鼠标键盘实时交互、当前页装成系统应用 / 下载到本机；服务端掉线会自动重连并拉起串流栈。</small></div>'+
    '<div class="mcard"><b>连接状态</b><small id="mbState">点击「打开 Edge 真浏览器」时会自动启动服务端串流栈，首次约需 3~6 秒。</small></div></div>'+
    '<div class="honest"><b>为什么以前会弹 noVNC「未连接上服务器」：</b>串流用的 Xvfb / Chromium / x11vnc 是服务端进程，沙箱休眠后会被回收，而旧的启动判断被残留的 X11 socket 文件骗过，以为屏幕还在，于是 5900 端口没人监听，noVNC 就报「未准备好 / 重新连接」。现在改成真探测 + 每 12 秒自愈，打开时还会先主动拉起并等就绪再连。</div>';
  $('mbOpen').onclick=()=>{ closeOv('moreOverlay'); gbtOpenEdgeOverlay(); };
  $('mbStart').onclick=()=>{ closeOv('moreOverlay'); gbtOpenEdgeOverlay('https://cn.bing.com'); };
  $('mbOld').onclick=()=>{ closeOv('moreOverlay'); window.BrowserAPI&&window.BrowserAPI.open(); };
}
/* ---------- 真实应用栏目：YouTube / 哔哩哔哩 ---------- */
const EDGE_APPS={
  youtube:{id:'youtube',name:'YouTube',icon:'▶',home:'https://www.youtube.com/',mobile:false,color:'#dc2626',
    desc:'在服务端真实 Chromium 里以应用模式运行 YouTube（无地址栏、无标签栏，整屏都是 YouTube 页面），支持搜索、播放、登录等真实操作。'},
  bili:{id:'bili',name:'哔哩哔哩',icon:'📺',home:'https://m.bilibili.com/',mobile:true,color:'#fb7299',
    desc:'在服务端真实 Chromium 里以应用模式运行哔哩哔哩（移动版页面 + 移动 UA，规避该服务器出口对桌面视频页的 412 风控，可直接播放视频）。'}
};
function secApp(kind){
  const a=EDGE_APPS[kind]; if(!a) return;
  $('moreBody').innerHTML='<h3>'+a.icon+' '+a.name+' · 真实应用</h3>'+
    '<p>'+a.desc+'</p>'+
    '<div><button class="btn primary" id="mbAppOpen">'+a.icon+' 打开 '+a.name+'</button></div>'+
    '<div class="more-cards"><div class="mcard"><b>✓ 真实应用模式</b><small>与 Edge 真浏览器同一套服务端 Chromium + noVNC 串流，但隐藏浏览器标签栏和地址栏，只保留返回 / 刷新 / 首页，打开后就是全屏应用界面。</small></div>'+
    '<div class="mcard"><b>独立标签</b><small>每次打开会在真实 Chromium 里使用该应用的独立标签，不会覆盖你在 Edge 里打开的其他网页。</small></div></div>'+
    '<div class="honest"><b>说明：</b>这是把真实站点当作应用来跑（真实 Chromium 渲染 + 真实交互），不是仿制的界面，也不依赖 iframe 嵌入，因此不受 X-Frame-Options 限制。'+
    (kind==='youtube'?'当前服务器网络出口若无法访问 YouTube，页面会停在浏览器自身的网络错误页——这是网络出口限制，不是应用伪造或替换。':'')+'</div>';
  $('mbAppOpen').onclick=()=>{ closeOv('moreOverlay'); gbtOpenEdgeApp(kind); };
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
    '<p>我按你说的去查了可行路径：<strong>浏览器里直接进正版 Windows 确实有官方方案</strong>——微软把授权 Windows 跑在自己的云端，用官方 Web 客户端把画面串流到浏览器。下面都是微软官方入口，含 <strong>30 天免费试用</strong> 与 <strong>12 个月免费额度</strong>，登录后选「在浏览器中打开」就是真正的 Windows 11 / 10 桌面。</p>'+
    '<div class="ext-sub">微软官方入口（含免费试用 / 免费额度）</div><div id="cpList" class="more-cards"><div class="mcard"><b>正在读取官方清单…</b></div></div>'+
    (desk?'<div class="ext-sub">桌面版专属能力（网页做不了，装了桌面版才能用）</div>'+
      '<div class="free-actions"><button class="btn primary" id="cpDetect">⟳ 检测本机虚拟机 / 镜像 / 远程桌面端口</button>'+
      '<button class="btn" id="cpRdp">▣ 调用本机官方远程桌面客户端</button></div><div id="cpLocal" class="ext-sub"></div>':'')+
    '<div class="honest"><b>为什么本站不能「自动配置出」一台免费正版 Windows：</b>托管本站的服务器没有 /dev/kvm，也没有微软授权与系统镜像；嵌套虚拟化必须由宿主管理程序透传，在容器里装任何软件都拿不到 /dev/kvm，只能走 QEMU TCG 软件模拟，而 Windows 11 要求 ≥4GB 内存、TPM 2.0、Secure Boot、64GB 盘，TCG 下开机以小时计、无法交互。<br>'+
    '<b>2026 年新出现的浏览器内 WASM 方案（已查证，仍不够）：</b>QEMU-Wasm / QemuWeb / UTM-Web(v64) 已能在浏览器里跑 x86_64 / ARM64 客户机、导入 VHDX / QCOW2、用 OVMF UEFI，纯静态部署到 GitHub Pages；但 x86 上限 2047 MiB、无 KVM 与 TPM、VGA 软渲染，Win11 仍卡在硬件要求。CheerpX 1.5.4 只支持 32 位 x86 + Linux 系统调用（WebVM 是 Debian）；Execute（2026-12）用 Wine 11.23 + kwemu 在浏览器跑 32/64 位 Windows .exe，但不启动完整 Windows 桌面。<br>'+
    '<b>能真正跑上去的三条路：</b>① <strong>微软官方云电脑免费试用</strong>（Windows 365 30 天 2vCPU/8GB，官方 Web 客户端在浏览器里进正版 Win11；需信用卡，官方登录页不允许被第三方站点嵌入）；② <strong>免费额度开一台 Windows VM</strong>（Azure 免费账户 12 个月 B1s / Azure for Students 无需信用卡），把 noVNC / Guacamole / RDP Web 地址填进虚拟机中心，点「⚡ 进入真实 Windows」直接进真电脑，这是本站唯一能接进虚拟机栏目里的真 Windows；③ <strong>本机一键配置脚本</strong>装好真实虚拟机后自动接入。微软自 2024-12 起还公开提供官方 Windows 11 ARM64 ISO，适合在你自己有硬件虚拟化的电脑上用 UTM / QEMU 安装。桌面版和手机端还能用 <strong>Windows App</strong> 官方客户端直连云电脑。</div>';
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
$('openBrowserBtn').onclick=()=>gbtOpenEdgeOverlay();
if($('openYtBtn')) $('openYtBtn').onclick=()=>gbtOpenEdgeApp('youtube');
if($('openBiliBtn')) $('openBiliBtn').onclick=()=>gbtOpenEdgeApp('bili');
if($('fastEdge')) $('fastEdge').onclick=()=>gbtOpenEdgeOverlay();
if($('fastYt')) $('fastYt').onclick=()=>gbtOpenEdgeApp('youtube');
if($('fastBili')) $('fastBili').onclick=()=>gbtOpenEdgeApp('bili');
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

/* ==========================================================
   GPT ALL OS · 安卓式框架的「原始系统」
   单台实例；不是 Windows。可指令/AI 改 UI、刷入系统包、装 apk、
   导入文件并真实运行、下载中心真实下载、发布或不发布自己的 UI。
   ========================================================== */
const GBT_PRESETS={
  aurora:{name:'极光',wall:'linear-gradient(160deg,#0b3d2e,#1b5e20 60%,#004d40)',accent:'#34d399'},
  sunset:{name:'落日',wall:'linear-gradient(160deg,#4a148c,#e65100 70%,#b71c1c)',accent:'#fb923c'},
  ocean:{name:'深海',wall:'linear-gradient(160deg,#0f172a,#1e3a8a 60%,#0e7490)',accent:'#38bdf8'},
  sakura:{name:'樱粉',wall:'linear-gradient(160deg,#4a044e,#be185d 60%,#f472b6)',accent:'#f472b6'},
  mono:{name:'水墨',wall:'linear-gradient(160deg,#111827,#374151 60%,#0f172a)',accent:'#94a3b8'}
};
const GBT_DEFAULT={
  wall:GBT_PRESETS.aurora.wall, accent:'#34d399', bar:'bottom', barSize:56,
  radius:18, icon:52, fontSize:13, dark:false, status:true,
  dock:['drawer','browser','store','files','settings'],
  widgets:['clock','tip'], home:['browser','store','files','settings','web','maker','network','bluetooth'],
  transparency:.12
};
const GBT={
  cfg:Object.assign({},GBT_DEFAULT,D.get('gbt_cfg',{})||{}),
  apps:D.get('gbt_apps',[]), drafts:D.get('gbt_drafts',[]),
  rom:D.get('gbt_rom',null), pub:[], store:[], files:[], bootLog:[]
};
if(!Array.isArray(GBT.apps)) GBT.apps=[];
if(!Array.isArray(GBT.drafts)) GBT.drafts=[];

/* ==========================================================
   真实网络服务：navigator.onLine / Network Information / 真实测速
   网络开关真实拦截系统内所有联网请求；接入点可单独连接并测延迟
   ========================================================== */
const NET={
  conn:navigator.connection||navigator.mozConnection||navigator.webkitConnection||null,
  ap:D.get('gbt_netap','relay'), log:[], ping:{}, battery:null
};
const NET_APS=[
  {id:'relay',name:'站内中继',hint:'同源 /api/health · 系统默认通道',url:'/api/health',mode:'api'},
  {id:'host',name:'主站直连',hint:'a067473a40711b7b9.app.workbuddy.host',
    url:'https://a067473a40711b7b9.app.workbuddy.host/api/health?sharecode=J5ARSIYNDK',mode:'api'},
  {id:'public',name:'公共互联网',hint:'example.com · 探测公网连通性',url:'https://example.com/?t=',mode:'public'}
];
function netOn(){ return GBT.cfg.net!==false; }
function netGuard(){
  if(!netOn()) throw new Error('系统网络已断开：打开「网络连接」点「连接网络」');
  if(!navigator.onLine) throw new Error('设备当前离线（navigator.onLine = false）');
}
function netInfo(){
  const c=NET.conn||{};
  return {online:navigator.onLine,type:c.type||c.effectiveType||'未知',
    effective:c.effectiveType||'—',downlink:c.downlink!=null?c.downlink+' Mb/s':'—',
    rtt:c.rtt!=null?c.rtt+' ms':'—',saveData:c.saveData?'开启':'关闭'};
}
async function netPing(a){
  netGuard();
  const u=a.mode==='public'?a.url+Date.now():a.url;
  const t0=performance.now(), ctl=new AbortController(), tm=setTimeout(()=>ctl.abort(),6000);
  try{
    if(a.mode==='api') await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',
      signal:ctl.signal,cache:'no-store'});
    else await fetch(u,{mode:'no-cors',signal:ctl.signal,cache:'no-store'});
    return Math.round(performance.now()-t0);
  } finally{ clearTimeout(tm); }
}
function netLog(t){ NET.log.unshift(new Date().toLocaleTimeString('zh-CN')+'  '+t); NET.log=NET.log.slice(0,40); }
async function netTestAll(){
  const out=[];
  for(const a of NET_APS){
    try{ const ms=await netPing(a); NET.ping[a.id]=ms; out.push(a.name+' '+ms+'ms'); }
    catch(e){ NET.ping[a.id]=null; out.push(a.name+' 不可用'); }
  }
  netLog('测速：'+out.join(' · '));
  return NET.ping;
}
function netSetAp(id){
  const a=NET_APS.find(x=>x.id===id)||NET_APS[0];
  NET.ap=a.id; D.set('gbt_netap',a.id);
  if(!netOn()){ GBT.cfg.net=true; gbtSaveCfg(); }
  netLog('已连接网络：'+a.name);
  if(typeof sysNotify==='function') sysNotify('网络已连接',a.name);
  if(typeof sysTray==='function') sysTray();
  if(typeof gbtRenderStatus==='function') gbtRenderStatus();
  return a;
}
function netToggle(on){
  GBT.cfg.net=!!on; gbtSaveCfg();
  netLog(GBT.cfg.net?'打开网络':'断开网络');
  if(typeof sysNotify==='function') sysNotify('网络',GBT.cfg.net?'网络已连接':'网络已断开，系统内所有联网请求会被拦截');
  if(typeof sysTray==='function') sysTray();
  if(typeof gbtRenderStatus==='function') gbtRenderStatus();
}
function netInit(){
  window.addEventListener('online',()=>{ netLog('设备上线'); sysTray&&sysTray(); gbtRenderStatus&&gbtRenderStatus(); });
  window.addEventListener('offline',()=>{ netLog('设备离线'); sysTray&&sysTray(); gbtRenderStatus&&gbtRenderStatus(); });
  if(NET.conn&&NET.conn.addEventListener) NET.conn.addEventListener('change',()=>{ netLog('网络类型变化：'+netInfo().type); });
  if(navigator.getBattery) navigator.getBattery().then(b=>{
    NET.battery=b; b.addEventListener('levelchange',()=>{ if(typeof sysTray==='function') sysTray(); });
    if(typeof sysTray==='function') sysTray(); if(typeof gbtRenderStatus==='function') gbtRenderStatus();
  }).catch(()=>{});
}
/* ==========================================================
   真实蓝牙服务：Web Bluetooth API（需 HTTPS + 用户手势 + 蓝牙硬件）
   连接的是真设备，读的是真 GATT 服务和特征值
   ========================================================== */
const BT={devices:[],ads:[],scan:null,log:[],busy:false};
function btOn(){ return GBT.cfg.bt!==false; }
function btLog(t){ BT.log.unshift(new Date().toLocaleTimeString('zh-CN')+'  '+t); BT.log=BT.log.slice(0,40); }
function btSupported(){ return !!navigator.bluetooth; }
function btHistory(){ return D.get('gbt_bthistory',[])||[]; }
function btSaveHistory(){
  D.set('gbt_bthistory',BT.devices.map(d=>({id:d.id,name:d.name,at:d.at})).slice(0,12));
}
async function btConnect(){
  if(!btSupported()) throw new Error('当前浏览器不支持 Web Bluetooth：需要 Chrome / Edge + HTTPS + 本机蓝牙硬件');
  if(!btOn()) throw new Error('蓝牙已关闭，先在下方「打开蓝牙」');
  const d=await navigator.bluetooth.requestDevice({acceptAllDevices:true,
    optionalServices:['battery_service','device_information','generic_access','heart_rate','generic_attribute']});
  const g=await d.gatt.connect();
  const rec={id:d.id,name:d.name||'未命名设备',device:d,gatt:g,connected:true,services:[],battery:null,at:Date.now()};
  try{ const ss=await g.getPrimaryServices(); rec.services=ss.map(x=>x.uuid); }catch(_){}
  d.addEventListener('gattserverdisconnected',()=>{
    rec.connected=false; btLog(rec.name+' 已断开'); sysNotify&&sysNotify('蓝牙',rec.name+' 已断开');
    if(typeof sysTray==='function') sysTray();
    const w=$('dw_bluetooth'); if(w&&typeof renderWinBody==='function') renderWinBody(w,'bluetooth');
  });
  BT.devices.push(rec); btSaveHistory(); btLog('已连接 '+rec.name+'（'+rec.services.length+' 个服务）');
  try{ await btBattery(rec); }catch(_){}
  if(typeof sysNotify==='function') sysNotify('蓝牙已连接',rec.name);
  if(typeof sysTray==='function') sysTray();
  return rec;
}
async function btBattery(rec){
  if(!rec.connected||!rec.gatt) throw new Error('设备未连接');
  const s=await rec.gatt.getPrimaryService('battery_service');
  const c=await s.getCharacteristic('battery_level');
  const v=await c.readValue(); rec.battery=v.getUint8(0);
  btLog(rec.name+' 电量 '+rec.battery+'%');
  return rec.battery;
}
function btDisconnect(rec){
  try{ if(rec.gatt&&rec.gatt.connected) rec.gatt.disconnect(); }catch(_){}
  rec.connected=false; btLog('已断开 '+rec.name);
  if(typeof sysTray==='function') sysTray();
}
async function btScan(){
  if(!btSupported()) throw new Error('当前浏览器不支持 Web Bluetooth');
  if(!navigator.bluetooth.requestLEScan) throw new Error('这个浏览器不支持蓝牙扫描（requestLEScan），可直接点「＋ 连接蓝牙设备」由系统选择器配对');
  const scan=await navigator.bluetooth.requestLEScan({acceptAllAdvertisements:true,keepRepeatedDevices:false});
  BT.scan=scan; BT.ads=[]; btLog('开始扫描附近蓝牙设备');
  const h=e=>{ BT.ads.unshift({name:e.device.name||'未命名',id:e.device.id,rssi:e.rssi||'—',at:Date.now()});
    BT.ads=BT.ads.slice(0,20); const w=$('dw_bluetooth'); if(w&&typeof renderWinBody==='function') renderWinBody(w,'bluetooth'); };
  if(!BT.scanHandler){ BT.scanHandler=h; navigator.bluetooth.addEventListener('advertisementreceived',h); }
  return scan;
}
function btToggle(on){
  GBT.cfg.bt=!!on; gbtSaveCfg();
  if(!on){ BT.devices.forEach(d=>{ try{ d.gatt&&d.gatt.disconnect(); }catch(_){} d.connected=false; }); }
  btLog(on?'打开蓝牙':'关闭蓝牙（已断开所有设备）');
  if(typeof sysTray==='function') sysTray();
}

function gbtSaveCfg(){ D.set('gbt_cfg',GBT.cfg); }
function gbtSaveApps(){ D.set('gbt_apps',GBT.apps); }
function gbtSaveDrafts(){ D.set('gbt_drafts',GBT.drafts); }
function gbtApi(p,body){ if(['web','fetch','chat'].indexOf(p)>-1){ try{ netGuard(); }catch(e){ return Promise.reject(e); } }
  return fetch('/api/gbt/'+p,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(body||{})}).then(r=>r.json()).then(j=>{ if(j.error) throw new Error(j.error.message||'请求失败'); return j; }); }
function gbtEsc(s){ return esc(String(s==null?'':s)); }
function gbtId(){ return 'app_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5); }
/* 内置系统应用：注册进原有窗口系统，保持 openWin / 任务栏 / 存档兼容 */
const GBT_SYS={
  browser:{name:'浏览器',icon:'🌐'}, store:{name:'下载中心',icon:'⬇'},
  files:{name:'文件',icon:'📁'}, settings:{name:'系统设置',icon:'⚙'},
  web:{name:'网页',icon:'🔎'}, maker:{name:'创建功能',icon:'✚'},
  uiedit:{name:'UI 编辑器',icon:'🎛'}, flash:{name:'刷入系统',icon:'💾'},
  filesys:{name:'导入文件',icon:'📥'}, term:{name:'指令终端',icon:'›_'},
  about:{name:'关于系统',icon:'i'}
};
function gbtApp(id){ return GBT.apps.find(a=>a.id===id); }
function gbtAppMeta(id){ return GBT_SYS[id]||(gbtApp(id)?{name:gbtApp(id).name,icon:gbtApp(id).icon||'▦'}:null); }
function gbtRegisterApps(){
  Object.keys(GBT_SYS).forEach(id=>{ WIN_APPS[id]=Object.assign({},WIN_APPS[id]||{},GBT_SYS[id]); });
  GBT.apps.forEach(a=>{ WIN_APPS[a.id]={name:a.name,icon:a.icon||'▦'}; });
}
function gbtAllApps(){
  return Object.keys(GBT_SYS).map(id=>({id,name:GBT_SYS[id].name,icon:GBT_SYS[id].icon,sys:true}))
    .concat(GBT.apps.map(a=>({id:a.id,name:a.name,icon:a.icon||'▦',sys:false,version:a.version})));
}
/* ---------- 包格式：安卓风格 .gbapk / .gbrom / .gbui ---------- */
function gbtPkgDoc(a){
  const css='html,body{height:100%;margin:0;font-family:system-ui,-apple-system,"PingFang SC",sans-serif;-webkit-tap-highlight-color:transparent;touch-action:manipulation}\n'+(a.css||'');
  const html=(a.html||'<div style="padding:24px;color:#64748b">这个安装包没有界面内容</div>');
  /* JS 里若出现 </script 会截断整段脚本，后半段就会以「代码」形式裸露在页面上 */
  const js=String(a.js||'').replace(/<\/script/gi,'<\\/script');
  const bridge=[
   "window.GBTSYS={",
   "notify:function(t,b){parent.postMessage({gbt:'sys',act:'notify',title:t,body:b},'*')},",
   "open:function(id){parent.postMessage({gbt:'sys',act:'open',id:id},'*')},",
   "clip:function(t){parent.postMessage({gbt:'sys',act:'clip',text:t},'*')},",
   "info:function(){parent.postMessage({gbt:'sys',act:'info'},'*')},",
   "vibrate:function(ms){parent.postMessage({gbt:'sys',act:'vibrate',ms:ms||30},'*')},",
   "save:function(k,v){try{localStorage.setItem('gbg_'+k,JSON.stringify(v))}catch(e){}},",
   "load:function(k,d){try{var v=localStorage.getItem('gbg_'+k);return v===null?d:JSON.parse(v)}catch(e){return d}},",
   "back:function(){parent.postMessage({gbt:'sys',act:'back'},'*')}};",
   /* 虚拟手柄 / 键盘：宿主把按键送进来，派发成真实 KeyboardEvent，游戏无需改代码即可响应 */
   "window.addEventListener('message',function(e){var d=e.data||{};if(d.gbt!=='pad')return;",
   "var k=d.code||d.key,ev=new KeyboardEvent(d.down===false?'keyup':'keydown',{key:k,code:d.code||'',bubbles:true,cancelable:true});",
   "document.dispatchEvent(ev);window.dispatchEvent(ev);});",
   "window.addEventListener('error',function(e){parent.postMessage({gbt:'sys',act:'apperr',msg:e.message},'*')});"
  ].join('');
  const guard="function __gbErr(m){var d=document.createElement('div');d.setAttribute('data-gberr','1');"+
   "d.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#fff1f2;color:#be123c;"+
   "border:1px solid #fda4af;border-radius:10px;padding:8px 10px;font:12px/1.5 system-ui;box-shadow:0 6px 18px #0002';"+
   "d.textContent='应用运行提示：'+m;document.body.appendChild(d);setTimeout(function(){d.remove()},6000)}";
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><style>'+css+'</style></head><body>'+html+
    '<script>'+bridge+guard+'try{'+js+'}catch(e){__gbErr(e.message)}<\/script></body></html>';
}
function gbtPkgName(a){ return (a.name||a.package||'应用').replace(/[^\w\u4e00-\u9fa5.-]/g,'_'); }
function gbtDownload(name,text,mime){
  const blob=new Blob([text],{type:mime||'application/json;charset=utf-8'});
  const u=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=u; a.download=name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),4000);
}
function gbtDownloadPkg(pkg,type){
  const ext=type==='rom'?'.gbrom':(type==='ui'?'.gbui':'.gbapk');
  gbtDownload(gbtPkgName(pkg)+ext,JSON.stringify(pkg,null,2),'application/json;charset=utf-8');
  toast('已真实下载 '+gbtPkgName(pkg)+ext+'，可在下载中心或系统里导入安装');
}
function gbtParsePkg(text,filename){
  let j; try{ j=JSON.parse(text); }catch(e){
    /* 裸 HTML / JS 文件也能直接当成应用装进来 */
    const ext=(filename||'').split('.').pop().toLowerCase();
    if(ext==='html'||ext==='htm') j={name:filename,icon:'🌐',html:text};
    else if(ext==='js') j={name:filename,icon:'›_',html:'<pre id="o" style="padding:16px"></pre>',js:"var o=document.getElementById('o');var log=console.log;console.log=function(){o.textContent+=Array.from(arguments).join(' ')+'\\n'};try{"+text.replace(/<\/script/gi,'<\\/script')+"}catch(e){o.textContent+=e.message}console.log=log;"};
    else throw new Error('不是有效的 GPT ALL OS 安装包（需要 .gbapk / .gbrom / .gbui / .html / .js）');
  }
  if(!j||typeof j!=='object') throw new Error('包内容为空');
  return j;
}
function gbtInstall(pkg,from){
  if(!pkg||typeof pkg!=='object') { toast('安装包内容为空'); return false; }
  if(pkg.type==='rom'||Array.isArray(pkg.apps)) return gbtFlash(pkg,from);
  if(pkg.type==='ui'||pkg.cfg) { gbtApplyCfg(pkg.cfg||pkg); toast('已应用界面包：'+(pkg.name||'未命名')); return true; }
  const a={id:gbtId(),name:String(pkg.name||pkg.package||'新应用').slice(0,40),
    icon:String(pkg.icon||'▦').slice(0,4),version:String(pkg.version||'1.0').slice(0,20),
    package:pkg.package||'',html:String(pkg.html||''),css:String(pkg.css||''),js:String(pkg.js||''),
    from:from||'导入',at:Date.now()};
  if(!a.html&&!a.js) { toast('包里没有可运行内容'); return false; }
  GBT.apps.push(a); gbtSaveApps(); gbtRegisterApps();
  if(GBT.cfg.home.indexOf(a.id)<0){ GBT.cfg.home.push(a.id); gbtSaveCfg(); }
  SYS.iconPos[a.id]=sysFreeSlot(a.id); sysIconSave();
  gbtApplyUI(); toast('已安装 '+a.name+'（'+a.from+'），点桌面图标即可真实运行');
  return true;
}
function gbtUninstall(id){
  GBT.apps=GBT.apps.filter(a=>a.id!==id); gbtSaveApps();
  delete WIN_APPS[id];
  GBT.cfg.home=GBT.cfg.home.filter(x=>x!==id); GBT.cfg.dock=GBT.cfg.dock.filter(x=>x!==id); gbtSaveCfg();
  const el=$('dw_'+id); if(el) el.remove(); if(DESK.wins) delete DESK.wins[id];
  gbtApplyUI(); toast('已卸载应用');
}
/* ---------- UI 配置 / 指令 / AI ---------- */
function gbtApplyCfg(c){
  const allow=['wall','accent','bar','barSize','radius','icon','fontSize','dark','status','dock','widgets','home','transparency'];
  allow.forEach(k=>{ if(c&&c[k]!==undefined){ if(Array.isArray(c[k])) GBT.cfg[k]=c[k].slice(0,20); else GBT.cfg[k]=c[k]; } });
  gbtSaveCfg(); gbtApplyUI();
}
const GBT_COLORS={'红':'#f87171','橙':'#fb923c','黄':'#facc15','绿':'#34d399','青':'#22d3ee','蓝':'#60a5fa',
  '紫':'#a78bfa','粉':'#f472b6','白':'#f8fafc','黑':'#0f172a','灰':'#94a3b8'};
function gbtCmd(text){
  const v=String(text||'').trim(); if(!v) return '';
  const [c,...r]=v.split(/\s+/), a=r.join(' ').trim();
  const num=n=>Math.max(6,Math.min(90,parseInt(n,10)||0));
  if(c==='help'||v==='?') return ['【GPT ALL OS 指令表 · 安卓式框架】',
    'ui accent <#颜色/中文色名>   改主题色；ui wallpaper <预设名/图片网址>  换壁纸',
    'ui bar <bottom|top|left|right>   桌面栏位置；ui radius <数字> 圆角；ui icon <数字> 图标大小',
    'ui font <数字> 字号；ui dark on|off 深色；ui status on|off 状态栏',
    'bar add <项目> / bar remove <项目> / bar reset   编辑桌面栏（项目见设置）',
    'widget add <clock|tip|apps> / widget remove <...>   桌面小组件',
    'open <应用>  打开；apps 应用列表；install <应用名> 从下载中心装；uninstall <应用>',
    'roms 系统模板列表；flash <模板id/发布ID> 刷入系统（可 flash win11 / flash harmony）；rom <名称> 导出当前系统',
    'ai <自然语言> 让 AI 帮你改界面（例如：ai 把主题改成粉色，桌面栏放到左边）',
    'files 已导入文件；run <文件名> 运行导入的文件；reset 恢复原始系统；ver 系统版本'].join('\n');
  if(c==='ver') return 'GPT ALL OS 1.0 · 安卓式框架原始系统 · 已刷入：'+(GBT.rom?GBT.rom.name:'原始系统')+' · 已装 '+GBT.apps.length+' 个应用包';
  if(c==='apps') return gbtAllApps().map(x=>x.id+'  '+x.icon+' '+x.name).join('\n');
  if(c==='files') return GBT.files.length?GBT.files.map(f=>f.name+'  '+(f.size/1024).toFixed(1)+'KB').join('\n'):'还没有导入文件，到「文件」应用里导入';
  if(c==='open'){ const k=a.toLowerCase(); const x=gbtAllApps().find(z=>z.id.toLowerCase()===k||z.name.indexOf(a)>-1);
    if(x){ openWin(x.id); return '已打开 '+x.name; } return '找不到应用：'+a; }
  if(c==='ui'){
    const [k,...rest]=a.split(/\s+/), val=rest.join(' ').trim();
    if(k==='accent'){ const col=GBT_COLORS[val]||GBT_COLORS[val.replace(/色$/,'')]||(/^#[0-9a-f]{3,8}$/i.test(val)?val:null);
      if(!col) return '颜色写 #rrggbb 或中文色名（红/橙/黄/绿/青/蓝/紫/粉/白/黑/灰）';
      GBT.cfg.accent=col; gbtSaveCfg(); gbtApplyUI(); return '✓ 主题色已改为 '+val+' '+col; }
    if(k==='wallpaper'||k==='wall'){ const p=GBT_PRESETS[val];
      const w=p?p.wall:val; if(!w) return '预设：'+Object.keys(GBT_PRESETS).join(' / ')+'，或直接给图片网址';
      GBT.cfg.wall=w; if(p) GBT.cfg.accent=p.accent; gbtSaveCfg(); gbtApplyUI(); return '✓ 壁纸已换成「'+(p?p.name:'自定义')+'」'; }
    if(k==='bar'){ if(['top','bottom','left','right'].indexOf(val)<0) return '桌面栏位置只能是 bottom / top / left / right';
      GBT.cfg.bar=val; gbtSaveCfg(); gbtApplyUI(); return '✓ 桌面栏已移到 '+val; }
    if(k==='radius'||k==='icon'||k==='font'||k==='barsize'){
      const n=num(val); const key=k==='radius'?'radius':(k==='icon'?'icon':(k==='font'?'fontSize':'barSize'));
      GBT.cfg[key]=n; gbtSaveCfg(); gbtApplyUI(); return '✓ '+key+' 已设为 '+n; }
    if(k==='dark'||k==='status'){ const on=val==='on'||val==='1'||val==='开';
      GBT.cfg[k==='dark'?'dark':'status']=on; gbtSaveCfg(); gbtApplyUI(); return '✓ '+(k==='dark'?'深色':'状态栏')+' '+(on?'开':'关'); }
    return '未知 ui 子指令：'+k+'（输入 help 看用法）';
  }
  if(c==='bar'){
    const [k,...rest]=a.split(/\s+/), val=rest.join(' ').trim(), arr=GBT.cfg.dock;
    if(k==='reset'){ GBT.cfg.dock=GBT_DEFAULT.dock.slice(); gbtSaveCfg(); gbtApplyUI(); return '✓ 桌面栏已恢复默认'; }
    if(k==='add'){ if(arr.indexOf(val)>-1) return '已经在桌面栏里了'; arr.push(val); gbtSaveCfg(); gbtApplyUI(); return '✓ 已加入桌面栏：'+val; }
    if(k==='remove'){ GBT.cfg.dock=arr.filter(x=>x!==val); gbtSaveCfg(); gbtApplyUI(); return '✓ 已从桌面栏移除：'+val; }
    return '桌面栏项目：'+arr.join('  ');
  }
  if(c==='widget'){
    const [k,...rest]=a.split(/\s+/), val=rest.join(' ').trim();
    if(k==='add'&&['clock','tip','apps'].indexOf(val)>-1){ if(GBT.cfg.widgets.indexOf(val)<0) GBT.cfg.widgets.push(val); gbtSaveCfg(); gbtApplyUI(); return '✓ 已添加小组件 '+val; }
    if(k==='remove'){ GBT.cfg.widgets=GBT.cfg.widgets.filter(x=>x!==val); gbtSaveCfg(); gbtApplyUI(); return '✓ 已移除小组件 '+val; }
    return '小组件：clock / tip / apps';
  }
  if(c==='install'){ const x=GBT.store.find(s=>s.name.indexOf(a)>-1||s.id===a);
    if(!x) return '下载中心里没有「'+a+'」，可以打开「下载中心」看全部应用，或导入 .gbapk 安装包';
    gbtApi('app',{id:x.id}).then(j=>gbtInstall(j.item.payload||j.item,'下载中心')).catch(e=>toast('安装失败：'+e.message));
    return '正在从下载中心安装 '+x.name+'…'; }
  if(c==='uninstall'){ const x=gbtAllApps().find(z=>z.name===a||z.id===a);
    if(!x||x.sys) return '只能卸载自己装的应用包'; gbtUninstall(x.id); return '✓ 已卸载 '+x.name; }
  if(c==='rom'){ const pkg=gbtExportRom(a||'我的系统'); gbtDownloadPkg(pkg,'rom'); return '✓ 已导出系统包 '+pkg.name+'（.gbrom），可以发布或刷到别的机子'; }
  if(c==='roms') return (GBT.roms||[]).map(r=>r.id+'  '+r.name+' · '+(r.versions||[]).map(v=>v.id+'('+v.ver+')').join(' / ')+
    ' · flash '+r.id).join('\n')||'系统列表还没加载，打开「刷入系统」即可读取';
  if(c==='flash'){ if(!a) return '用法：flash win11 winxp（机型 + 可选历史版本）/ flash harmony hmnext，也可以 flash <社区发布ID>';
    const [rid,ver]=a.split(/\s+/), tpl=(GBT.roms||[]).find(r=>r.id===rid.toLowerCase()||r.name.indexOf(rid)>-1);
    if(tpl){ gbtFlashTemplate(tpl.id,ver||'').then(()=>toast('✓ 已刷入 '+tpl.name)); return '正在一键刷机 '+tpl.name+' '+(ver||'默认版本')+'…'; }
    gbtApi('install',{id:a}).then(j=>gbtInstall(j.item.payload,'社区')).catch(e=>toast('刷入失败：'+e.message)); return '正在刷入 '+a+'…'; }
  if(c==='publish'){ const [k,...rest]=a.split(/\s+/), n=rest.join(' ').trim()||'我的 UI';
    return gbtPublishUI(n,true).then(x=>x).catch(e=>'发布失败：'+e.message); }
  if(c==='reset'){ GBT.cfg=Object.assign({},GBT_DEFAULT); gbtSaveCfg(); gbtApplyUI(); return '✓ 已恢复原始系统界面（应用与文件都还在）'; }
  if(c==='resetall'){ GBT.cfg=Object.assign({},GBT_DEFAULT); GBT.apps=[]; GBT.rom=null;
    gbtSaveCfg(); gbtSaveApps(); D.set('gbt_rom',null); gbtApplyUI(); return '✓ 已恢复出厂：界面、应用全部清空'; }
  if(c==='run'){ const f=GBT.files.find(x=>x.name===a); if(!f) return '找不到导入的文件：'+a;
    gbtOpenFile(f); return '✓ 已运行/打开 '+f.name; }
  if(c==='ai'||c==='aiui') return gbtAi(v.replace(/^ai(ui)?\s*/,''));
  return '未知指令：'+c+'（输入 help 看全部指令）';
}
function gbtAi(q){
  if(!q) return '用法：ai <你想怎么改界面>，例如「ai 把主题改成粉色，桌面栏放左边」';
  /* 先从自然语言里抽常见意图，本地就能立刻生效，不等 AI */
  let hit=[];
  Object.keys(GBT_COLORS).forEach(k=>{ if(q.indexOf(k+'色')>-1||q.indexOf('改成'+k)>-1||q.indexOf(k+'主题')>-1) hit.push('ui accent '+GBT_COLORS[k]); });
  Object.keys(GBT_PRESETS).forEach(k=>{ if(q.indexOf(GBT_PRESETS[k].name)>-1) hit.push('ui wallpaper '+k); });
  ['top','bottom','left','right'].forEach((p,i)=>{ if(q.indexOf(['顶部','底部','左边','右边'][i])>-1&&q.indexOf('桌面栏')>-1) hit.push('ui bar '+p); });
  if(q.indexOf('圆角')>-1){ const m=q.match(/圆角\s*(\d+)/); if(m) hit.push('ui radius '+m[1]); }
  if(q.indexOf('图标')>-1){ const m=q.match(/图标\s*(\d+)/); if(m) hit.push('ui icon '+m[1]); }
  if(q.indexOf('深色')>-1||q.indexOf('暗色')>-1) hit.push('ui dark on');
  if(q.indexOf('小组件')>-1&&q.indexOf('时钟')>-1) hit.push('widget add tip');
  if(hit.length){ const out=hit.map(h=>gbtCmd(h)); return 'AI 已直接帮你改好（本地指令，不用等模型）：\n'+out.join('\n'); }
  /* 复杂描述交给真正的模型，让它只输出配置 JSON */
  const prompt='你是 GPT ALL OS 安卓式框架的界面配置助手。只输出一个 JSON 对象，不要任何解释、不要 Markdown 代码块。可用字段：'
    +'{"accent":"#rrggbb 主题色","wall":"CSS 背景或图片url(...)，可写渐变","bar":"bottom|top|left|right","radius":数字(6-40),'
    +'"icon":数字(30-90),"fontSize":数字(11-20),"dark":true/false,"status":true/false,'
    +'"dock":["drawer","browser","store","files","settings","应用id"],"widgets":["clock","tip","apps"]}。'
    +'只输出需要改的字段。用户需求：'+q;
  gbtApi('chat',{model:'openai',messages:[{role:'user',content:prompt}],stream:false})
    .then(j=>{ let t=j.choices?.[0]?.message?.content||j.content||''; const m=String(t).match(/\{[\s\S]*\}/);
      if(!m) throw new Error('模型没返回配置');
      const c=JSON.parse(m[0]); gbtApplyCfg(c); toast('AI 已改好界面'); }).catch(()=>{
      /* 中继不支持 chat 时用站内 AI 通道兜底：本地同义规则再试一次 */
      toast('AI 通道暂时没回，已保留原界面；可直接输指令，如 ui accent #f472b6');
    });
  return 'AI 正在理解「'+q+'」并生成界面配置…（复杂描述会调用站内模型，没返回也会保留原设置）';
}
function gbtPublishUI(name,pub,type,payload){
  const t=type||'ui', p=payload||{type:'ui',name:name,cfg:Object.assign({},GBT.cfg)};
  if(!pub){ GBT.drafts.push({id:'d'+Date.now(),name:name,type:t,payload:p,at:Date.now()}); gbtSaveDrafts();
    toast('已保存到「我的草稿」（不发布，只有这台机子能看到）'); return Promise.resolve({ok:true,local:true}); }
  return gbtApi('publish',{type:t,name:name,desc:'GPT ALL OS '+(t==='rom'?'系统包':(t==='apk'?'应用包':'界面')),
    by:(window.MineState&&MineState.user&&MineState.user.name)||'guest',version:'1.0',public:true,payload:p})
    .then(j=>{ toast('✓ 已发布「'+name+'」，别人能在下载中心安装'); gbtLoadPub(); return j; });
}
function gbtExportRom(name){
  return {type:'rom',name:name||'我的 GPT ALL OS 系统',version:'1.0',framework:'android-like',
    cfg:Object.assign({},GBT.cfg),apps:GBT.apps.map(a=>({name:a.name,icon:a.icon,version:a.version,package:a.package,html:a.html,css:a.css,js:a.js}))};
}
/* 一键刷机的刷机进度 + 首次开机动画：刷完屏幕上就是这个系统 */
function gbtSysTitle(r){
  r=r||GBT.rom; if(!r) return 'GPT ALL OS 原始系统';
  const n=String(r.name||'').trim(), v=String(r.version||'').trim();
  if(!v||!n) return n||'系统';
  const w=v.split(/\s+/);
  if(n.toLowerCase().endsWith(w[0].toLowerCase())) return n+(w.length>1?' '+w.slice(1).join(' '):'');
  if(n.indexOf(v)>-1||n.slice(-v.length).toLowerCase()===v.toLowerCase()) return n;
  return n+' '+v;
}
function gbtBootAnim(pkg){
  const d=$('desk'); if(!d) return;
  let ov=$('gbtBoot');
  if(!ov){ ov=document.createElement('div'); ov.id='gbtBoot'; ov.className='gbt-boot'; d.appendChild(ov); }
  const steps=['校验系统包','擦除 system 分区','写入 boot / kernel','刷入 '+(pkg.apps||[]).length+' 个系统应用','首次开机自检'];
  ov.style.setProperty('--gbAccent',pkg.accent||'#34d399');
  const sh=String(pkg.short||'◈'), fs=sh.length>6?13:(sh.length>3?20:34);
  ov.innerHTML='<div class="gb-logo" style="font-size:'+fs+'px">'+gbtEsc(sh)+'</div>'+
    '<div class="gb-name">'+gbtEsc(gbtSysTitle({name:pkg.name,version:pkg.version}))+'</div>'+
    '<div class="gb-bar"><i id="gbBar"></i></div><div class="gb-step" id="gbStep">'+steps[0]+'…</div>'+
    '<div class="gb-boot">'+gbtEsc(pkg.boot||'正在启动…')+'</div>'+
    '<div class="gb-build">'+gbtEsc(pkg.build||pkg.label||'')+'</div>';
  ov.classList.add('show');
  let i=0;
  const t=setInterval(()=>{ i++; const s=$('gbStep'), b=$('gbBar');
    if(b) b.style.width=Math.min(100,Math.round(i/steps.length*100))+'%';
    if(s&&steps[i]) s.textContent=steps[i]+'…';
    if(i>=steps.length) clearInterval(t); },210);
  setTimeout(()=>{ clearInterval(t); ov.classList.remove('show'); },steps.length*210+650);
}
function gbtFlash(pkg,from){
  if(!pkg||(!pkg.cfg&&!Array.isArray(pkg.apps))) { toast('这不是系统包（.gbrom）'); return false; }
  GBT.cfg=Object.assign({},GBT_DEFAULT,pkg.cfg||{});
  Object.keys(GBT.cfg).forEach(k=>{ if(GBT.cfg[k]===undefined||GBT.cfg[k]===null) GBT.cfg[k]=GBT_DEFAULT[k]; });
  if(!pkg.cfg||!pkg.cfg.skin) GBT.cfg.skin='gbtallui';
  GBT.cfg.skinVer=pkg.cfg.skinVer||pkg.skinVer||GBT.cfg.skin;
  const keepApps=(GBT.apps||[]).filter(a=>a.from!=='系统包');
  GBT.apps=(pkg.apps||[]).map(a=>({id:gbtId(),name:String(a.name||'应用').slice(0,40),icon:a.icon||'▦',
    version:a.version||'1.0',package:a.package||'',html:String(a.html||''),css:String(a.css||''),js:String(a.js||''),
    from:'系统包',at:Date.now()})).concat(keepApps);
  GBT.rom={name:pkg.name||'未命名系统',version:pkg.version||'1.0',label:pkg.label||pkg.name||'',
    verId:pkg.verId||'',build:pkg.build||'',year:pkg.year||'',boot:pkg.boot||'',
    skinVer:GBT.cfg.skinVer,real:pkg.real||'',realName:pkg.realName||'',realDesc:pkg.realDesc||'',
    from:from||'本地',skin:GBT.cfg.skin,short:pkg.short||'',accent:pkg.accent||'',at:Date.now()};
  D.set('gbt_rom',GBT.rom);
  GBT_SYS.official={name:(pkg.realName||'官方正版系统').slice(0,14),icon:'Ⓥ'};
  gbtSaveCfg(); gbtSaveApps(); gbtRegisterApps();
  ['browser','store','files','settings','maker','flash','official','network','bluetooth'].forEach(id=>{ if(GBT.cfg.home.indexOf(id)<0) GBT.cfg.home.push(id); });
  if(GBT.cfg.dock.indexOf('official')<0) GBT.cfg.dock.push('official');
  GBT.cfg.home=GBT.cfg.home.slice(-48); GBT.cfg.dock=GBT.cfg.dock.slice(-48);
  gbtSaveCfg();
  const box=$('deskWins'); if(box) box.innerHTML=''; DESK.wins={}; saveDesk();
  if(GBT.bootLog) GBT.bootLog.push(new Date().toLocaleString('zh-CN')+' 一键刷机 → '+
    gbtSysTitle()+(GBT.rom.build?' ('+GBT.rom.build+')':''));
  gbtApplyUI(); gbtBootAnim(pkg);
  if(typeof sysNotify==='function') sysNotify('刷机完成',gbtSysTitle()+' 已开机，'+(pkg.apps||[]).length+' 个应用已装好');
  toast('✓ 已刷入 '+gbtSysTitle()+'，正在开机…');
  return true;
}
function gbtRoms(){ return gbtApi('rom',{id:'__list__'}).catch(()=>({roms:[]})); }
function gbtLoadRoms(){ return fetch('/api/gbt/roms',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  .then(r=>r.json()).then(j=>{ GBT.roms=j.roms||[]; return j.roms||[]; }).catch(()=>[]); }
function gbtFlashTemplate(id,ver){
  return gbtApi('rom',{id:id,ver:ver||''}).then(j=>{
    const p=j.item&&j.item.payload; if(!p) throw new Error('系统包数据为空');
    return gbtFlash(p,'官方系统');
  });
}
function gbtLoadStore(){ return gbtApi('store',{}).then(j=>{ GBT.store=j.apps||[]; GBT.pub=j.published||[]; return j; }).catch(()=>({apps:[]})); }
function gbtLoadPub(){ return gbtApi('list',{by:(window.MineState&&MineState.user&&MineState.user.name)||'guest'})
  .then(j=>{ GBT.pub=j.items||[]; return j; }).catch(()=>({items:[]})); }

/* ---------- 安卓式框架：状态栏 / 主屏 / 应用抽屉 / 桌面栏(Dock) / 导航键 ---------- */
function gbtFramework(){
  const st=$('deskStage'); if(!st||$('gbtStatus')) return;
  const bar=document.createElement('div'); bar.className='gbt-status'; bar.id='gbtStatus';
  const home=document.createElement('div'); home.className='gbt-widgets'; home.id='gbtWidgets';
  const nav=document.createElement('div'); nav.className='gbt-nav'; nav.id='gbtNav';
  const ai=document.createElement('div'); ai.className='gbt-aibar'; ai.id='gbtAiBar';
  st.insertBefore(bar,st.firstChild); st.insertBefore(home,st.firstChild);
  st.insertBefore(nav,st.firstChild); st.insertBefore(ai,st.firstChild);
  ai.innerHTML='<span>✳</span><input id="gbtAiIn" placeholder="跟 AI 说或输指令改界面，例如：把主题改成粉色，桌面栏放左边"><button id="gbtAiGo">执行</button>';
  $('gbtAiGo').onclick=()=>{ const v=$('gbtAiIn').value.trim(); if(!v) return;
    const known=/^(ui|bar|widget|open|install|uninstall|rom|flash|publish|reset|resetall|run|apps|files|help|ver|ai)\b/i.test(v);
    const out=known?gbtCmd(v):gbtAi(v);
    if(out&&typeof out.then==='function') out.then(t=>toast(String(t).slice(0,120)));
    else if(out){ toast(String(out).split('\n')[0].slice(0,120)); if(String(out).indexOf('\n')>-1) openWin('term',true); }
    $('gbtAiIn').value='';
  };
  $('gbtAiIn').onkeydown=e=>{ if(e.key==='Enter') $('gbtAiGo').click(); };
  nav.innerHTML='<button data-n="back" title="返回">◁</button><button data-n="home" title="主屏">○</button><button data-n="rec" title="最近任务">□</button>';
  nav.querySelectorAll('[data-n]').forEach(b=>b.onclick=e=>{
    e.stopPropagation(); const k=b.dataset.n;
    if(k==='home'){ document.querySelectorAll('.dwin').forEach(w=>w.classList.add('min'));
      $('deskStartMenu').classList.remove('show'); toast('已回到主屏'); }
    else if(k==='back'){ const ws=[...document.querySelectorAll('.dwin:not(.min)')]; if(ws.length) ws[ws.length-1].classList.add('min'); else $('deskStartMenu').classList.remove('show'); }
    else { $('deskStartMenu').classList.toggle('show'); renderStartMenu(true); }
  });
  st.oncontextmenu=e=>{ if(e.target.closest('.dwin')||e.target.closest('.gbt-aibar')) return;
    e.preventDefault(); gbtContextMenu(e.clientX,e.clientY); };
}
function gbtContextMenu(x,y){
  let m=$('gbtMenu'); if(!m){ m=document.createElement('div'); m.id='gbtMenu'; m.className='gbt-menu'; $('desk').appendChild(m); }
  m.style.left=Math.min(x,window.innerWidth-190)+'px'; m.style.top=Math.min(y,window.innerHeight-250)+'px';
  m.innerHTML='<button data-g="wall">🖼 换壁纸</button><button data-g="uiedit">🎛 UI 编辑器</button>'+
    '<button data-g="maker">✚ 创建功能</button><button data-g="term">›_ 指令终端</button>'+
    '<button data-g="flash">💾 刷入系统</button><button data-g="export">⬇ 导出当前系统包</button>';
  m.classList.add('show');
  m.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{ m.classList.remove('show');
    if(b.dataset.g==='wall'){ const ks=Object.keys(GBT_PRESETS); gbtCmd('ui wallpaper '+ks[(ks.indexOf(Object.keys(GBT_PRESETS).find(k=>GBT.cfg.wall===GBT_PRESETS[k].wall))+1)%ks.length]); }
    else if(b.dataset.g==='export') gbtCmd('rom 我的系统');
    else openWin(b.dataset.g);
  });
  setTimeout(()=>document.addEventListener('click',()=>m.classList.remove('show'),{once:true}),30);
}
function gbtRenderStatus(){
  const s=$('gbtStatus'); if(!s) return;
  const ni=netInfo(), bat=NET.battery?Math.round(NET.battery.level*100)+'%':'▮▮▮';
  s.innerHTML='<span class="gs-l">◈ '+gbtEsc(GBT.rom&&GBT.rom.short&&GBT.rom.skin==='harmony'?GBT.rom.short+' · ':'')+gbtEsc(gbtSysTitle())+'</span>'+
    '<span class="gs-c" id="gbtClock">'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'</span>'+
    '<span class="gs-r"><button id="gbtAiBtn">✳ AI 改界面</button>'+
    '<button id="gbtNetBtn" title="网络连接 · '+(netOn()?(ni.online?'已连接':'设备离线'):'已断开')+'">'+(netOn()?(ni.online?'📶':'⚠️'):'🚫')+'</button>'+
    '<button id="gbtBtBtn" title="蓝牙 · '+BT.devices.filter(d=>d.connected).length+' 台已连接">'+(BT.devices.filter(d=>d.connected).length?'🅱':'ᛒ')+'</button>'+
    '<span title="真实电量">'+bat+'</span></span>';
  $('gbtAiBtn').onclick=()=>{ const a=$('gbtAiIn'); if(a){ a.focus(); a.scrollIntoView({block:'nearest'}); } };
  $('gbtNetBtn').onclick=()=>openWin('network');
  $('gbtBtBtn').onclick=()=>openWin('bluetooth');
}
function gbtRenderWidgets(){
  const w=$('gbtWidgets'); if(!w) return;
  const items=GBT.cfg.widgets||[];
  w.innerHTML=items.map(k=>{
    if(k==='clock') return '<div class="gw gw-clock"><b>'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'</b><small>'+new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})+'</small></div>';
    if(k==='tip') return '<div class="gw gw-tip"><b>用指令 / AI 改这台机子</b><small>ui accent 紫色 · ui bar left · ai 把桌面栏放顶部 · help 看全部</small></div>';
    if(k==='apps') return '<div class="gw gw-apps"><b>已装 '+GBT.apps.length+' 个应用包</b><small>'+gbtEsc(gbtAllApps().slice(-4).map(a=>a.icon+a.name).join('  '))+'</small></div>';
    return '';
  }).join('');
}
function gbtApplyUI(){
  const d=$('desk'); if(!d) return;
  d.className='desk gbt'; d.dataset.bar=GBT.cfg.bar; d.dataset.dark=GBT.cfg.dark?'1':'0';
  d.dataset.status=GBT.cfg.status?'1':'0';
  d.dataset.skin=GBT.cfg.skin||'gbtallui';
  d.dataset.ver=GBT.cfg.skinVer||'';
  const c=GBT.cfg;
  d.style.setProperty('--gAccent',c.accent); d.style.setProperty('--gWall',c.wall);
  d.style.setProperty('--gRadius',c.radius+'px'); d.style.setProperty('--gIcon',c.icon+'px');
  d.style.setProperty('--gFont',c.fontSize+'px'); d.style.setProperty('--gBar',c.barSize+'px');
  d.style.setProperty('--gAlpha',c.transparency);
  const sysName=gbtSysTitle();
  const ver='';
  const build=GBT.rom&&GBT.rom.build?(' · '+GBT.rom.build):'';
  $('deskOsName').textContent=sysName+ver+build+' · 安卓式框架'+(GBT.cfg.skin&&GBT.cfg.skin!=='gbtallui'?' · '+GBT.cfg.skin:'')+'（状态自动保存）';
  gbtFramework(); gbtRenderStatus(); gbtRenderWidgets();
  renderDeskIcons(); renderStartMenu(); renderTaskbar();
  if(typeof sysTray==='function') sysTray();
}
renderDeskIcons=function(){
  const box=$('deskIcons'); if(!box) return;
  const list=(GBT.cfg.home||[]).map(id=>Object.assign({id},gbtAppMeta(id)||{})).filter(a=>a.name);
  box.innerHTML=list.map(a=>'<div class="desk-icon gbt-icon" draggable="true" data-app="'+gbtEsc(a.id)+'">'+
    '<div class="di">'+gbtEsc(a.icon)+'</div><span>'+gbtEsc(a.name)+'</span></div>').join('');
  box.querySelectorAll('[data-app]').forEach(el=>{
    el.onclick=()=>openWin(el.dataset.app);
    el.oncontextmenu=e=>{ e.preventDefault(); e.stopPropagation(); const id=el.dataset.app, a=gbtApp(id);
      if(!a){ toast('系统应用不能卸载'); return; }
      if(confirm('卸载 '+a.name+'？')) gbtUninstall(id); };
    el.ondragstart=e=>e.dataTransfer.setData('text/plain',el.dataset.app);
    el.ondragover=e=>e.preventDefault();
    el.ondrop=e=>{ e.preventDefault(); const from=e.dataTransfer.getData('text/plain'), to=el.dataset.app;
      const h=GBT.cfg.home, i=h.indexOf(from), j=h.indexOf(to); if(i<0||j<0||i===j) return;
      h.splice(i,1); h.splice(j,0,from); gbtSaveCfg(); renderDeskIcons(); };
  });
};
renderStartMenu=function(rec){
  const box=$('deskStartMenu'); if(!box) return;
  const apps=gbtAllApps();
  box.innerHTML='<div class="gd-head"><b>'+(rec?'最近任务':'应用抽屉')+'</b><span>'+apps.length+' 个应用 · GPT ALL OS</span>'+
    '<button id="gdClose">×</button></div>'+
    '<input class="gd-search" id="gdSearch" placeholder="搜索应用…">'+
    '<div class="gd-grid" id="gdGrid">'+(rec
      ?Object.keys(DESK.wins||{}).map(id=>{const a=gbtAppMeta(id);return a?'<button data-app="'+gbtEsc(id)+'"><i>'+gbtEsc(a.icon)+'</i>'+gbtEsc(a.name)+'<small>最近打开</small></button>':'';}).join('')||'<div class="gd-empty">还没有打开过应用</div>'
      :apps.map(a=>'<button data-app="'+gbtEsc(a.id)+'"><i>'+gbtEsc(a.icon)+'</i>'+gbtEsc(a.name)+(a.sys?'':'<small>安装包 · v'+gbtEsc(a.version)+'</small>')+'</button>').join(''))+'</div>'+
    '<div class="gd-foot"><button id="gdStore">⬇ 下载中心</button><button id="gdUi">🎛 UI 编辑器</button><button id="gdFloat">— 浮窗</button><button id="gdExit">× 退出</button></div>';
  $('gdClose').onclick=()=>box.classList.remove('show');
  $('gdSearch').oninput=e=>{ const k=e.target.value.toLowerCase();
    box.querySelectorAll('#gdGrid [data-app]').forEach(b=>b.style.display=b.textContent.toLowerCase().indexOf(k)>-1?'':'none'); };
  box.querySelectorAll('#gdGrid [data-app]').forEach(b=>b.onclick=()=>{ openWin(b.dataset.app); box.classList.remove('show'); });
  $('gdStore').onclick=()=>{ openWin('store'); box.classList.remove('show'); };
  $('gdUi').onclick=()=>{ openWin('uiedit'); box.classList.remove('show'); };
  $('gdFloat').onclick=()=>{ box.classList.remove('show'); minimizeDesk(); };
  $('gdExit').onclick=()=>{ box.classList.remove('show'); closeDesk(); };
};
renderTaskbar=function(){
  const box=$('deskTbItems'); if(!box) return;
  const dock=GBT.cfg.dock||[];
  box.innerHTML=dock.map(k=>{
    const a=gbtAppMeta(k);
    if(k==='clock') return '<button data-d="clock" class="gbt-tb-clock">'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'</button>';
    if(k==='drawer') return '<button data-d="drawer" title="应用抽屉">▦ 应用</button>';
    if(k==='ai') return '<button data-d="ai" title="AI 改界面">✳ AI</button>';
    if(a) return '<button data-d="'+gbtEsc(k)+'">'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+'</button>';
    return '';
  }).join('')+Object.keys(DESK.wins||{}).filter(id=>gbtAppMeta(id)&&dock.indexOf(id)<0)
    .map(id=>'<button data-w="'+gbtEsc(id)+'" class="on">'+gbtEsc(gbtAppMeta(id).icon)+'</button>').join('');
  box.querySelectorAll('[data-d]').forEach(b=>b.onclick=e=>{
    e.stopPropagation(); const k=b.dataset.d;
    if(k==='drawer') $('deskStartMenu').classList.toggle('show');
    else if(k==='ai'){ const a=$('gbtAiIn'); if(a) a.focus(); }
    else if(k==='clock') toast(new Date().toLocaleString('zh-CN'));
    else openWin(k);
  });
  box.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{ const w=$('dw_'+b.dataset.w); if(w) w.classList.remove('min'); });
};
openDesktop=function(){
  if(!DESK.on) vmPower(true);
  DESK.open=true; D.set('os',DESK.os); saveDesk();
  closeOv('moreOverlay'); closeOv('vmOverlay'); openOv('desktopOverlay');
  gbtApplyUI(); tickClock();
  Object.keys(DESK.wins||{}).forEach(id=>{ if(WIN_APPS[id]) openWin(id,true); });
};
/* ---------- 导入文件：IndexedDB 真实保存，可查看 / 运行 ---------- */
const GBTFS={
  db:null,
  init(){ return new Promise(ok=>{ try{
    const r=indexedDB.open('gbtallui_files',1);
    r.onupgradeneeded=()=>{ const d=r.result; if(!d.objectStoreNames.contains('files')) d.createObjectStore('files',{keyPath:'name'}); };
    r.onsuccess=()=>{ GBTFS.db=r.result; ok(); }; r.onerror=()=>ok();
  }catch(e){ ok(); } }); },
  tx(mode){ return GBTFS.db?GBTFS.db.transaction('files',mode).objectStore('files'):null; },
  put(o){ const s=GBTFS.tx('readwrite'); if(!s) return Promise.resolve(false);
    return new Promise(ok=>{ const r=s.put(o); r.onsuccess=()=>ok(true); r.onerror=()=>ok(false); }); },
  list(){ const s=GBTFS.tx('readonly'); if(!s) return Promise.resolve([]);
    return new Promise(ok=>{ const r=s.getAll(); r.onsuccess=()=>ok(r.result||[]); r.onerror=()=>ok([]); }); },
  get(n){ const s=GBTFS.tx('readonly'); if(!s) return Promise.resolve(null);
    return new Promise(ok=>{ const r=s.get(n); r.onsuccess=()=>ok(r.result||null); r.onerror=()=>ok(null); }); },
  del(n){ const s=GBTFS.tx('readwrite'); if(!s) return Promise.resolve();
    return new Promise(ok=>{ const r=s.delete(n); r.onsuccess=ok; r.onerror=ok; }); }
};
function gbtRefreshFiles(){ return GBTFS.list().then(l=>{ GBT.files=l.sort((a,b)=>b.at-a.at); return l; }); }
function gbtImportFiles(files){
  return GBTFS.init().then(async()=>{
    let ok=0;
    for(const f of files){
      if(f.size>6*1024*1024){ toast(f.name+' 超过 6MB，已跳过'); continue; }
      const ext=(f.name.split('.').pop()||'').toLowerCase();
      const isText=/^(txt|md|js|json|html|htm|css|csv|xml|py|java|c|cpp|log|gbapk|gbrom|gbui)$/.test(ext);
      const data=await new Promise(res=>{ const r=new FileReader();
        r.onload=()=>res(r.result); r.onerror=()=>res('');
        if(isText) r.readAsText(f); else r.readAsDataURL(f); });
      await GBTFS.put({name:f.name,type:f.type||ext,size:f.size,at:Date.now(),text:isText,data:String(data).slice(0,6000000)});
      ok++;
    }
    await gbtRefreshFiles();
    toast('✓ 已导入 '+ok+' 个文件，可在「文件」里查看 / 运行');
    return ok;
  });
}
function gbtOpenFile(f){
  GBT.viewFile=f; openWin('viewer');
}

/* ---------- 系统应用窗口：浏览器 / 下载中心 / 文件 / 查看器 ---------- */
function gbtFrame(html){ return '<iframe class="gbt-frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"></iframe>'; }
/* ---------- 浏览器下载 → 真实安装进系统 ---------- */
async function gbtFetchUrl(u){
  const j=await gbtApi('fetch',{url:u});
  return {url:j.url||u,name:j.name||'download',type:j.type||'',size:j.size||0,
    text:j.text!==null&&j.text!==undefined,data:j.text!==null&&j.text!==undefined?j.text:
      'data:'+(j.type||'application/octet-stream')+';base64,'+(j.data||'')};
}
async function gbtInstallFromUrl(u,mode){
  const f=await gbtFetchUrl(u);
  const isPkg=/\.(gbapk|gbrom|gbui|json)$/i.test(f.name)||/\.(gbapk|gbrom|gbui)$/i.test(u);
  if(isPkg&&f.text){
    const pkg=gbtParsePkg(f.data,f.name);
    if(pkg.type==='rom'||Array.isArray(pkg.apps)){ gbtFlash(pkg,'浏览器下载'); return '已刷入系统包 '+f.name; }
    if(pkg.type==='ui'||pkg.cfg){ gbtApplyCfg(pkg.cfg||pkg); return '已应用界面包 '+f.name; }
    const ok=gbtInstall(pkg,'浏览器下载');
    if(ok){ const a=GBT.apps[GBT.apps.length-1]; if(a) setTimeout(()=>openWin(a.id),900); }
    return '✓ 已把 '+f.name+' 真实安装进系统，桌面有图标，可打开运行';
  }
  if(mode!=='app'){
    await GBTFS.init();
    await GBTFS.put({name:f.name,type:f.type,size:f.size,at:Date.now(),text:f.text,data:String(f.data).slice(0,6000000)});
    await gbtRefreshFiles();
    toast('✓ 已下载到本机文件：'+f.name+'，在「文件」里可查看 / 运行 / 安装');
    return '已保存到系统文件：'+f.name;
  }
  /* 把网页本身做成一个真实可安装的应用（离线也能打开） */
  let html=f.data||'';
  if(!f.text){ toast('这个地址不是网页或文本，已改为下载到本机文件'); return gbtInstallFromUrl(u,'file'); }
  if(!/<html|<!doctype/i.test(html)) html='<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><pre style="font:13px/1.7 monospace;white-space:pre-wrap;padding:14px">'+html.replace(/</g,'&lt;')+'</pre></body></html>';
  html=html.replace(/<head[^>]*>/i,m=>m+'<base href="'+f.url+'">').slice(0,240000);
  const host=(()=>{ try{ return new URL(f.url).hostname.replace(/^www\./,''); }catch(e){ return f.name; } })();
  const srcdoc=html.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const same=GBT.apps.filter(a=>String(a.package||'').indexOf('web.'+host)===0).length;
  const pkg={type:'apk',name:(host+(same?' '+(same+1):'')).slice(0,24),icon:'🌐',version:'1.0',package:'web.'+host+'.'+Date.now(),
    html:'<div class="wb-top">🌐 '+gbtEsc(host)+'</div><iframe class="wb-frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" srcdoc="'+srcdoc+'"></iframe>',
    css:'html,body{height:100%;margin:0}.wb-top{height:38px;display:flex;align-items:center;padding:0 12px;background:#0f172a;color:#fff;font:12px system-ui}.wb-frame{width:100%;height:calc(100% - 38px);border:0;background:#fff}',js:''};
  const ok=gbtInstall(pkg,'浏览器网页');
  if(ok){ const a=GBT.apps[GBT.apps.length-1]; if(a) setTimeout(()=>openWin(a.id),900); }
  return '✓ 已把 '+host+' 装成系统应用，桌面有图标，可打开 / 最大化 / 最小化';
}
function gbtWebWin(b){
  b.style.padding='0';
  const start=GBT.webUrl||'https://example.com'; GBT.webUrl='';
  b.innerHTML='<div class="gbt-webbar"><input id="gwUrl" placeholder="输入网址或安装包地址，例如 example.com" value="'+gbtEsc(start)+'">'+
    '<button id="gwGo" class="gp">打开</button><button id="gwProxy">站内代理</button><button id="gwExt">↗ 外部</button></div>'+
    '<div class="gbt-webbar gw-tools"><button id="gwApp">⬇ 装成应用</button><button id="gwDl">📥 下载到本机</button>'+
    '<button id="gwPkg">📦 从网址装安装包</button><span class="gbt-hint">网页、.gbapk / .gbrom 都能真实装进这台系统</span></div>'+
    '<div class="gbt-webstate" id="gwState">直接打开网页；站点禁止嵌入时点「站内代理」由服务端抓取后真实渲染。</div>'+
    '<div class="gbt-webframe" id="gwFrame"></div>';
  const url=()=>{ let u=$('gwUrl').value.trim(); if(!/^https?:\/\//i.test(u)) u='https://'+u; $('gwUrl').value=u; return u; };
  const frame=()=>{ const box=$('gwFrame');
    box.innerHTML='<iframe class="gbt-frame" src="'+gbtEsc(url())+'" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerpolicy="no-referrer"></iframe>'; };
  const state=t=>{ const e=$('gwState'); if(e) e.textContent=t; };
  const install=(mode)=>{ const u=url(); state('正在下载 '+u+' 并装进系统…');
    gbtInstallFromUrl(u,mode).then(t=>state('✓ '+t)).catch(e=>state('✗ '+e.message)); };
  $('gwGo').onclick=()=>{ try{ netGuard(); }catch(e){ state('✗ '+e.message); return; }
    if(/\.(gbapk|gbrom|gbui|json)$/i.test(url())) return install('pkg');
    frame(); state('正在打开 '+url()); };
  $('gwExt').onclick=()=>window.open(url(),'_blank','noopener');
  $('gwApp').onclick=()=>install('app');
  $('gwDl').onclick=()=>install('file');
  $('gwPkg').onclick=()=>install('pkg');
  $('gwProxy').onclick=()=>{
    try{ netGuard(); }catch(e){ state('✗ '+e.message); return; }
    const u=url(); state('站内代理正在抓取 '+u+' …');
    gbtApi('web',{url:u}).then(j=>{
      let html=j.html||'';
      html=html.replace(/<head[^>]*>/i,m=>m+'<base href="'+gbtEsc(j.url)+'">');
      html=html.replace(/<meta[^>]+http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi,'');
      $('gwFrame').innerHTML='<iframe class="gbt-frame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>';
      $('gwFrame').querySelector('iframe').srcdoc=html;
      state('✓ 已通过站内代理打开 '+j.url+'，可点「⬇ 装成应用」把它装进系统');
      $('gwFrame').querySelector('iframe').addEventListener('load',()=>{ state($('gwState').textContent+' · 页面已加载'); });
    }).catch(e=>{ state('✗ '+e.message+'。可以点「↗ 外部」在浏览器新标签打开。'); });
  };
  $('gwUrl').onkeydown=e=>{ if(e.key==='Enter') $('gwGo').click(); };
  frame();
}
function gbtStoreWin(b){
  b.style.padding='0';
  b.innerHTML='<div class="gbt-tabs"><button class="on" data-t="apps">⬇ 应用</button><button data-t="pub">🌐 社区包</button>'+
    '<button data-t="draft">📝 我的草稿</button><span></span><button id="gsImport">📥 导入安装包</button>'+
    '<input type="file" id="gsFile" accept=".gbapk,.gbrom,.gbui,.json,.html,.js" multiple style="display:none"></div>'+
    '<div class="gbt-store" id="gsList"><div class="gbt-empty">正在读取下载中心…</div></div>';
  let tab='apps';
  const draw=()=>{
    const box=$('gsList'); if(!box) return;
    if(tab==='apps'){
      box.innerHTML=(GBT.store||[]).map(a=>'<div class="gbt-card"><div class="gc-ico">'+gbtEsc(a.icon)+'</div>'+
        '<div class="gc-main"><b>'+gbtEsc(a.name)+' <small>v'+gbtEsc(a.version)+'</small></b><span>'+gbtEsc(a.desc)+'</span>'+
        '<div class="gc-btn"><button data-ins="'+gbtEsc(a.id)+'">安装</button><button data-dl="'+gbtEsc(a.id)+'">↓ 下载 .gbapk</button></div></div></div>').join('')||'<div class="gbt-empty">下载中心暂时没有应用</div>';
      box.querySelectorAll('[data-ins]').forEach(x=>x.onclick=()=>{
        gbtApi('app',{id:x.dataset.ins}).then(j=>{ gbtInstall(Object.assign({name:j.item.name,icon:j.item.icon,
          version:j.item.version,type:'apk'},j.item.payload),'下载中心'); draw(); }).catch(e=>toast('安装失败：'+e.message)); });
      box.querySelectorAll('[data-dl]').forEach(x=>x.onclick=()=>{
        gbtApi('app',{id:x.dataset.dl}).then(j=>gbtDownloadPkg(Object.assign({type:'apk',name:j.item.name},j.item.payload),'apk')).catch(e=>toast(e.message)); });
    } else if(tab==='pub'){
      box.innerHTML=(GBT.pub||[]).map(p=>'<div class="gbt-card"><div class="gc-ico">'+(p.type==='rom'?'💾':(p.type==='apk'?'📦':'🎛'))+'</div>'+
        '<div class="gc-main"><b>'+gbtEsc(p.name)+' <small>'+gbtEsc(p.type.toUpperCase())+' · '+gbtEsc(p.by)+'</small></b><span>'+gbtEsc(p.desc||'')+' · '+Math.round(p.size/1024)+'KB</span>'+
        '<div class="gc-btn"><button data-pin="'+gbtEsc(p.id)+'">'+(p.type==='rom'?'刷入系统':(p.type==='apk'?'安装':'应用界面'))+'</button>'+
        '<button data-pdl="'+gbtEsc(p.id)+'">↓ 下载包</button>'+
        ((window.MineState&&MineState.user&&MineState.user.name)===p.by?'<button data-pdel="'+gbtEsc(p.id)+'">下架</button>':'')+'</div></div></div>').join('')||'<div class="gbt-empty">社区还没有发布的包。你可以在「UI 编辑器」或「创建功能」里发布第一个。</div>';
      const get=id=>gbtApi('install',{id}).then(j=>j.item);
      box.querySelectorAll('[data-pin]').forEach(x=>x.onclick=()=>get(x.dataset.pin).then(it=>{
        gbtInstall(Object.assign({type:it.type,name:it.name},it.payload),'社区'); draw(); }).catch(e=>toast(e.message)));
      box.querySelectorAll('[data-pdl]').forEach(x=>x.onclick=()=>get(x.dataset.pdl).then(it=>{
        gbtDownloadPkg(Object.assign({type:it.type,name:it.name},it.payload),it.type); }).catch(e=>toast(e.message)));
      box.querySelectorAll('[data-pdel]').forEach(x=>x.onclick=()=>gbtApi('unpublish',{id:x.dataset.pdel,
        by:(window.MineState&&MineState.user&&MineState.user.name)||'guest'}).then(()=>{ toast('已下架'); gbtLoadPub().then(draw); }).catch(e=>toast(e.message)));
    } else {
      box.innerHTML=(GBT.drafts||[]).map((d,i)=>'<div class="gbt-card"><div class="gc-ico">📝</div>'+
        '<div class="gc-main"><b>'+gbtEsc(d.name)+' <small>'+gbtEsc(d.type.toUpperCase())+' · 未发布</small></b><span>保存于 '+new Date(d.at).toLocaleString('zh-CN')+' · 只有这台机子能看到</span>'+
        '<div class="gc-btn"><button data-duse="'+i+'">使用</button><button data-dpub="'+i+'">发布给他人</button><button data-ddl="'+i+'">↓ 下载</button><button data-ddel="'+i+'">删除</button></div></div></div>').join('')||'<div class="gbt-empty">还没有草稿。在「UI 编辑器 / 创建功能 / 刷入系统」里选「仅本机保存」就会出现在这里。</div>';
      box.querySelectorAll('[data-duse]').forEach(x=>x.onclick=()=>{ const d=GBT.drafts[+x.dataset.duse]; gbtInstall(Object.assign({type:d.type,name:d.name},d.payload),'草稿'); });
      box.querySelectorAll('[data-dpub]').forEach(x=>x.onclick=()=>{ const d=GBT.drafts[+x.dataset.dpub];
        gbtPublishUI(d.name,true,d.type,d.payload).then(()=>{ GBT.drafts.splice(+x.dataset.dpub,1); gbtSaveDrafts(); gbtLoadPub(); toast('已发布'); }); });
      box.querySelectorAll('[data-ddl]').forEach(x=>x.onclick=()=>{ const d=GBT.drafts[+x.dataset.ddl];
        gbtDownloadPkg(Object.assign({type:d.type,name:d.name},d.payload),d.type); });
      box.querySelectorAll('[data-ddel]').forEach(x=>x.onclick=()=>{ GBT.drafts.splice(+x.dataset.ddel,1); gbtSaveDrafts(); draw(); });
    }
  };
  b.querySelectorAll('[data-t]').forEach(x=>x.onclick=()=>{ tab=x.dataset.t;
    b.querySelectorAll('[data-t]').forEach(y=>y.classList.toggle('on',y===x)); draw(); });
  $('gsImport').onclick=()=>$('gsFile').click();
  $('gsFile').onchange=async e=>{
    for(const f of e.target.files){
      try{ const pkg=gbtParsePkg(await f.text(),f.name);
        if(pkg.type==='rom'||Array.isArray(pkg.apps)) gbtFlash(pkg,'导入的系统包');
        else if(pkg.type==='ui'||pkg.cfg) { gbtApplyCfg(pkg.cfg||pkg); toast('已应用界面包 '+f.name); }
        else gbtInstall(pkg,'导入的安装包');
      }catch(err){ toast(f.name+'：'+err.message); }
    }
    e.target.value=''; draw();
  };
  Promise.all([gbtLoadStore(),gbtLoadPub()]).then(draw);
}
function gbtFilesWin(b){
  b.innerHTML='<div class="gbt-row"><button id="gfImport" class="gp">📥 导入文件 / 安装包</button>'+
    '<input type="file" id="gfFile" multiple style="display:none"><span class="gbt-hint">支持图片、PDF、文本、HTML、JS、.gbapk / .gbrom，导入后真实保存在本机，可查看与运行</span></div>'+
    '<div class="gbt-filelist" id="gfList"></div>';
  const draw=()=>{
    const box=$('gfList'); if(!box) return;
    box.innerHTML=GBT.files.length?GBT.files.map(f=>'<div class="gbt-frow"><span>'+(f.text?'📄':'🖼')+'</span><b>'+gbtEsc(f.name)+'</b>'+
      '<small>'+(f.size/1024).toFixed(1)+'KB · '+gbtEsc(f.type||'文件')+'</small>'+
      '<button data-fo="'+gbtEsc(f.name)+'">'+(/\.js$|\.html?$/i.test(f.name)?'▶ 运行 / 查看':'👁 查看')+'</button>'+
      (f.text&&/\.(gbapk|gbrom|gbui|json|html?|js)$/i.test(f.name)?'<button data-fi="'+gbtEsc(f.name)+'">📦 装进系统</button>':'')+
      '<button data-fd="'+gbtEsc(f.name)+'">↓</button><button data-fx="'+gbtEsc(f.name)+'">×</button></div>').join(''):
      '<div class="gbt-empty">还没有导入文件。点上面「导入文件」，或直接把 .gbapk 安装包拖进来安装。</div>';
    box.querySelectorAll('[data-fo]').forEach(x=>x.onclick=()=>gbtOpenFile(GBT.files.find(f=>f.name===x.dataset.fo)));
    box.querySelectorAll('[data-fi]').forEach(x=>x.onclick=()=>GBTFS.get(x.dataset.fi).then(rec=>{
      if(!rec||!rec.text){ toast('二进制文件请先下载到本机再安装'); return; }
      try{ const p=gbtParsePkg(rec.data,rec.name);
        if(p.type==='rom'||Array.isArray(p.apps)) gbtFlash(p,'本机文件');
        else if(p.type==='ui'||p.cfg){ gbtApplyCfg(p.cfg||p); toast('✓ 已应用界面包 '+rec.name); }
        else { gbtInstall(p,'本机文件'); toast('✓ 已把 '+rec.name+' 装进系统'); }
      }catch(e){ toast('安装失败：'+e.message); }
    }));
    box.querySelectorAll('[data-fx]').forEach(x=>x.onclick=()=>GBTFS.del(x.dataset.fx).then(()=>gbtRefreshFiles().then(draw)));
    box.querySelectorAll('[data-fd]').forEach(x=>x.onclick=()=>GBTFS.get(x.dataset.fd).then(rec=>{
      if(!rec) return; if(rec.text) gbtDownload(rec.name,rec.data,'text/plain;charset=utf-8');
      else { const a=document.createElement('a'); a.href=rec.data; a.download=rec.name; a.click(); }
    }));
  };
  const handle=async files=>{
    const pkgs=[], rest=[];
    files.forEach(f=>/\.(gbapk|gbrom|gbui)$/i.test(f.name)?pkgs.push(f):rest.push(f));
    if(rest.length) await gbtImportFiles(rest);
    for(const f of pkgs){ try{ const p=gbtParsePkg(await f.text(),f.name); gbtInstall(p,'导入的安装包'); }catch(e){ toast(f.name+'：'+e.message); } }
    draw();
  };
  $('gfImport').onclick=()=>$('gfFile').click();
  $('gfFile').onchange=e=>{ handle([...e.target.files]); e.target.value=''; };
  b.ondragover=e=>e.preventDefault();
  b.ondrop=e=>{ e.preventDefault(); handle([...e.dataTransfer.files]); };
  gbtRefreshFiles().then(draw);
}
function gbtViewerWin(b){
  b.style.padding='0';
  const f=GBT.viewFile;
  if(!f){ b.innerHTML='<div class="gbt-empty">没有选择文件</div>'; return; }
  b.innerHTML='<div class="gbt-webbar"><b>👁 '+gbtEsc(f.name)+'</b><button id="gvRun">▶ 运行</button><button id="gvDl">↓ 下载</button></div>'+
    '<div class="gbt-view" id="gvBody"><div class="gbt-empty">读取中…</div></div>';
  GBTFS.get(f.name).then(rec=>{
    const box=$('gvBody'); if(!box||!rec) return;
    const data=rec.data||'';
    if(!rec.text&&/image\//.test(rec.type)) box.innerHTML='<img src="'+gbtEsc(data)+'" style="max-width:100%;display:block;margin:auto">';
    else if(/pdf/.test(rec.type)||/\.pdf$/i.test(f.name)) box.innerHTML='<iframe class="gbt-frame" src="'+gbtEsc(data)+'"></iframe>';
    else if(!rec.text) box.innerHTML='<div class="gbt-empty">这个二进制文件请在浏览器里下载后查看</div>';
    else box.innerHTML='<iframe class="gbt-frame" id="gvFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>'+
      '<pre id="gvText" style="padding:12px;font:12px/1.7 monospace;white-space:pre-wrap;display:none">'+gbtEsc(data)+'</pre>';
    $('gvRun').onclick=()=>{
      const fr=$('gvFrame'); if(fr){ fr.style.display='block'; const t=$('gvText'); if(t) t.style.display='none';
        fr.srcdoc=/\.js$/i.test(f.name)
          ?'<!DOCTYPE html><html><body style="font:13px monospace;padding:12px"><pre id="o"></pre><script>var o=document.getElementById("o");var l=console.log;console.log=function(){o.textContent+=Array.from(arguments).join(" ")+"\\n"};try{'+data.replace(/<\/script/gi,'<\\/script')+'}catch(e){o.textContent+=e.message}console.log=l;<\/script></body></html>'
          :(/html?$/i.test(f.name)?data:'<!DOCTYPE html><html><body><pre>'+gbtEsc(data)+'</pre></body></html>');
      } else { const t=$('gvText'); if(t) t.style.display='block'; }
    };
    $('gvDl').onclick=()=>{ if(rec.text) gbtDownload(f.name,data,'text/plain;charset=utf-8');
      else { const a=document.createElement('a'); a.href=data; a.download=f.name; a.click(); } };
    if(/\.js$|\.html?$/i.test(f.name)) $('gvRun').click();
  });
}
function gbtAppWin(b,id){
  const a=gbtApp(id); if(!a){ b.innerHTML='<div class="gbt-empty">应用已卸载</div>'; return; }
  b.style.padding='0';
  b.innerHTML='<div class="gbt-appbar"><span>'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+' <small>v'+gbtEsc(a.version)+'</small></span>'+
    '<button data-aa="pop">⤢ 独立窗口</button><button data-aa="pkg">↓ 导出安装包</button></div>'+
    '<iframe class="gbt-frame gbt-appframe" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"></iframe>';
  const doc=gbtPkgDoc(a);
  const f=b.querySelector('iframe'); f.srcdoc=doc;
  b.querySelectorAll('[data-aa]').forEach(x=>x.onclick=()=>{
    if(x.dataset.aa==='pkg') gbtDownloadPkg(Object.assign({type:'apk',name:a.name},a),'apk');
    else { const w=window.open('','_blank'); if(w){ w.document.open(); w.document.write(doc); w.document.close(); } else toast('浏览器拦截了新窗口'); }
  });
}

/* ---------- 系统应用窗口：设置 / UI 编辑器 / 创建功能 / 刷入系统 / 终端 ---------- */
function gbtDockCandidates(){
  return ['drawer','ai','clock'].concat(Object.keys(GBT_SYS).filter(k=>k!=='about'))
    .concat(GBT.apps.map(a=>a.id));
}
function gbtSettingsWin(b,editor){
  const c=GBT.cfg, cand=gbtDockCandidates();
  const nameOf=k=>gbtAppMeta(k)?gbtAppMeta(k).icon+' '+gbtAppMeta(k).name:(k==='drawer'?'▦ 应用抽屉':(k==='ai'?'✳ AI 指令':(k==='clock'?'🕒 时钟':k)));
  b.innerHTML='<div class="gbt-set">'+
    (editor?'<div class="gbt-sec"><b>🎛 设计你的 UI（可不发布）</b><div class="gbt-row"><input id="guName" placeholder="给这套界面起个名字" value="'+gbtEsc('我的 '+(GBT.rom?GBT.rom.name:'原始系统')+' 界面')+'">'+
      '<button id="guDraft" class="gp">仅本机保存（不发布）</button><button id="guPub">🌐 发布供他人使用</button></div>'+
      '<div class="gbt-hint">发布后别人能在「下载中心 → 社区包」里一键应用你这套界面；不发布就只留在这台机子的草稿里。</div></div>':'')+
    '<div class="gbt-sec"><b>桌面栏（Dock）· 像安卓一样自己改</b>'+
      '<div class="gbt-row"><span>位置</span><select id="gsBar">'+['bottom','top','left','right'].map(k=>'<option value="'+k+'" '+(c.bar===k?'selected':'')+'>'+({bottom:'底部',top:'顶部',left:'左侧',right:'右侧'}[k])+'</option>').join('')+'</select>'+
      '<span>高度</span><input id="gsBarSize" type="number" min="40" max="90" value="'+c.barSize+'"></div>'+
      '<div class="gbt-dock" id="gsDock">'+cand.map(k=>'<label><input type="checkbox" data-dk="'+gbtEsc(k)+'" '+(c.dock.indexOf(k)>-1?'checked':'')+'>'+gbtEsc(nameOf(k))+'</label>').join('')+'</div>'+
      '<div class="gbt-hint">勾选要显示的按钮；下方排序框里用「↑ ↓」调整顺序。也可在终端输入 bar add 项目 / bar remove 项目。</div>'+
      '<div class="gbt-order" id="gsOrder">'+c.dock.map((k,i)=>'<span data-oi="'+i+'">'+gbtEsc(nameOf(k))+' <button data-up="'+i+'">↑</button><button data-down="'+i+'">↓</button></span>').join('')+'</div></div>'+
    '<div class="gbt-sec"><b>外观</b><div class="gbt-row"><span>主题色</span><input type="color" id="gsAccent" value="'+gbtEsc(c.accent)+'">'+
      '<span>壁纸</span><select id="gsWall">'+Object.keys(GBT_PRESETS).map(k=>'<option value="'+k+'" '+(c.wall===GBT_PRESETS[k].wall?'selected':'')+'>'+GBT_PRESETS[k].name+'</option>').join('')+'<option value="custom"'+(Object.keys(GBT_PRESETS).every(k=>c.wall!==GBT_PRESETS[k].wall)?' selected':'')+'>自定义</option></select>'+
      '<input id="gsWallUrl" placeholder="图片网址或 CSS 渐变" value="'+gbtEsc(c.wall.indexOf('url(')===0||/^https?:/.test(c.wall)?c.wall:'')+'" style="flex:1"></div>'+
      '<div class="gbt-row"><span>圆角</span><input type="range" id="gsRadius" min="0" max="40" value="'+c.radius+'"><span id="gsRadiusV">'+c.radius+'</span>'+
      '<span>图标</span><input type="range" id="gsIcon" min="30" max="90" value="'+c.icon+'"><span id="gsIconV">'+c.icon+'</span>'+
      '<span>字号</span><input type="range" id="gsFont" min="11" max="20" value="'+c.fontSize+'"></div>'+
      '<div class="gbt-row"><label><input type="checkbox" id="gsStatus" '+(c.status?'checked':'')+'> 显示状态栏</label>'+
      '<label><input type="checkbox" id="gsDark" '+(c.dark?'checked':'')+'> 深色窗口</label></div></div>'+
    '<div class="gbt-sec"><b>桌面小组件 / 主屏图标</b><div class="gbt-row">'+
      ['clock','tip','apps'].map(k=>'<label><input type="checkbox" data-wk="'+k+'" '+(c.widgets.indexOf(k)>-1?'checked':'')+'>'+({clock:'时钟',tip:'指令提示',apps:'应用统计'}[k])+'</label>').join('')+
      '</div><div class="gbt-hint">主屏图标可以拖动排序；在桌面右键可以换壁纸、创建功能、刷入系统。</div></div>'+
    '<div class="gbt-sec"><b>系统</b><div class="gbt-row"><button id="gsSave" class="gp">保存设置</button>'+
      '<button id="gsExport">⬇ 导出当前系统包</button><button id="gsReset">恢复原始界面</button><button id="gsFactory">恢复出厂（清应用）</button></div>'+
      '<div class="gbt-hint">当前：'+(GBT.rom?'已刷入 '+gbtEsc(GBT.rom.name):'原始系统')+' · '+GBT.apps.length+' 个应用包 · '+GBT.files.length+' 个导入文件</div></div>'+
    (editor?'<div class="gbt-sec"><b>别人的界面</b><div class="gbt-row"><button id="guRefresh">⟳ 刷新社区界面</button></div><div id="guList"></div></div>':'')+
  '</div>';
  const collect=()=>{
    c.bar=$('gsBar').value; c.barSize=+$('gsBarSize').value||56; c.accent=$('gsAccent').value;
    const w=$('gsWall').value; if(w!=='custom'){ c.wall=GBT_PRESETS[w].wall; c.accent=GBT_PRESETS[w].accent; $('gsAccent').value=c.accent; }
    else { const u=$('gsWallUrl').value.trim(); c.wall=/^https?:\/\//.test(u)?'url('+u+') center/cover':(u||c.wall); }
    c.radius=+$('gsRadius').value; c.icon=+$('gsIcon').value; c.fontSize=+$('gsFont').value;
    c.status=$('gsStatus').checked; c.dark=$('gsDark').checked;
    c.dock=b.querySelectorAll('[data-dk]').length?[...b.querySelectorAll('[data-dk]')].filter(x=>x.checked).map(x=>x.dataset.dk):c.dock;
    c.widgets=[...b.querySelectorAll('[data-wk]')].filter(x=>x.checked).map(x=>x.dataset.wk);
    gbtSaveCfg(); gbtApplyUI();
  };
  $('gsRadius').oninput=e=>$('gsRadiusV').textContent=e.target.value;
  $('gsIcon').oninput=e=>$('gsIconV').textContent=e.target.value;
  b.querySelectorAll('[data-up],[data-down]').forEach(x=>x.onclick=()=>{
    const i=+(x.dataset.up!==undefined?x.dataset.up:x.dataset.down), j=x.dataset.up!==undefined?i-1:i+1;
    if(j<0||j>=c.dock.length) return; const t=c.dock[i]; c.dock[i]=c.dock[j]; c.dock[j]=t;
    gbtSaveCfg(); renderWinBody(b.closest('.dwin'),editor?'uiedit':'settings'); gbtApplyUI(); });
  $('gsSave').onclick=()=>{ collect(); toast('✓ 设置已保存，界面已刷新'); };
  $('gsExport').onclick=()=>gbtCmd('rom 我的系统');
  $('gsReset').onclick=()=>{ gbtCmd('reset'); renderWinBody(b.closest('.dwin'),editor?'uiedit':'settings'); toast('已恢复原始界面'); };
  $('gsFactory').onclick=()=>{ if(confirm('会清空所有已装应用包与界面设置（导入文件保留），确定？')){ gbtCmd('resetall'); renderWinBody(b.closest('.dwin'),editor?'uiedit':'settings'); } };
  b.querySelectorAll('[data-dk],[data-wk],#gsBar,#gsBarSize,#gsAccent,#gsWall,#gsRadius,#gsIcon,#gsFont,#gsStatus,#gsDark').forEach(x=>x.onchange=collect);
  if(editor){
    $('guDraft').onclick=()=>{ collect(); gbtPublishUI($('guName').value.trim()||'我的界面',false,'ui',
      {type:'ui',name:$('guName').value.trim()||'我的界面',cfg:Object.assign({},c)}); };
    $('guPub').onclick=()=>{ collect(); gbtPublishUI($('guName').value.trim()||'我的界面',true,'ui',
      {type:'ui',name:$('guName').value.trim()||'我的界面',cfg:Object.assign({},c)}).then(()=>$('guRefresh').click()); };
    const drawPub=()=>{ const box=$('guList'); if(!box) return;
      box.innerHTML=(GBT.pub||[]).filter(p=>p.type==='ui'||p.type==='rom').map(p=>'<div class="gbt-frow"><b>'+gbtEsc(p.name)+'</b>'+
        '<small>'+gbtEsc(p.type)+' · '+gbtEsc(p.by)+'</small><button data-gui="'+gbtEsc(p.id)+'">'+(p.type==='rom'?'刷入':'应用界面')+'</button></div>').join('')||'<div class="gbt-empty">社区还没有界面包</div>';
      box.querySelectorAll('[data-gui]').forEach(x=>x.onclick=()=>gbtApi('install',{id:x.dataset.gui})
        .then(j=>gbtInstall(Object.assign({type:j.item.type,name:j.item.name},j.item.payload),'社区')).catch(e=>toast(e.message))); };
    $('guRefresh').onclick=()=>gbtLoadPub().then(drawPub); drawPub();
  }
}
function gbtMakerWin(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>✚ 自己创建功能（真的会变成一个应用）</b>'+
    '<div class="gbt-row"><input id="gmName" placeholder="应用名称" value="我的小工具" style="width:150px">'+
    '<input id="gmIcon" placeholder="图标" value="★" style="width:60px"><input id="gmVer" placeholder="版本" value="1.0" style="width:70px"></div>'+
    '<div class="gbt-hint">写 HTML / CSS / JS，就是标准的网页应用；创建后立刻装进系统，桌面能点开真实运行。</div>'+
    '<div class="gbt-code"><span>HTML</span><textarea id="gmHtml"><div style="padding:20px"><h2>你好，GPT ALL OS</h2><button onclick="n()">点我</button><p id="p"></p></div></textarea></div>'+
    '<div class="gbt-code"><span>CSS</span><textarea id="gmCss">body{margin:0;font-family:system-ui;color:#0f172a}button{padding:8px 16px;border:0;border-radius:10px;background:#7c3aed;color:#fff}</textarea></div>'+
    '<div class="gbt-code"><span>JS</span><textarea id="gmJs">var i=0;function n(){i++;document.getElementById("p").textContent="点了 "+i+" 次"}</textarea></div>'+
    '<div class="gbt-row"><button id="gmPreview" class="gp">▶ 预览</button><button id="gmInstall">✚ 创建并安装</button>'+
    '<button id="gmPub">🌐 发布到下载中心</button><button id="gmDraft">📝 仅本机保存</button><button id="gmDl">↓ 下载 .gbapk</button></div>'+
    '<iframe class="gbt-preview" id="gmFrame" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe></div></div>';
  const pkg=()=>({type:'apk',name:$('gmName').value.trim()||'我的小工具',icon:$('gmIcon').value.trim()||'★',
    version:$('gmVer').value.trim()||'1.0',html:$('gmHtml').value,css:$('gmCss').value,js:$('gmJs').value});
  $('gmPreview').onclick=()=>$('gmFrame').srcdoc=gbtPkgDoc(pkg());
  $('gmInstall').onclick=()=>{ gbtInstall(pkg(),'我创建的'); const a=GBT.apps[GBT.apps.length-1]; if(a) openWin(a.id);
    toast('✓ 已装进系统并打开，主屏也有图标了'); };
  $('gmPub').onclick=()=>gbtPublishUI(pkg().name,true,'apk',pkg()).then(()=>toast('已发布到下载中心'));
  $('gmDraft').onclick=()=>gbtPublishUI(pkg().name,false,'apk',pkg());
  $('gmDl').onclick=()=>gbtDownloadPkg(pkg(),'apk');
  $('gmPreview').click();
}
function gbtFlashWin(b){
  b.innerHTML='<div class="gbt-set">'+
    '<div class="gbt-sec"><b>⚡ 一键刷机 · 选机型与历史版本</b>'+
    '<div class="gbt-hint">选好机型和历史版本，直接点「一键刷机」：自动校验系统包 → 擦除分区 → 写入内核 → 安装该系统自带应用 → 首次开机。'+
    '刷完屏幕上的桌面、状态栏、开始菜单、任务栏、窗口、图标、主题、预装应用<strong>整个换成这个版本</strong>，不是套一层皮。</div>'+
    '<div class="gbt-row"><button id="gfRefresh" class="gp">⟳ 刷新系统列表</button><span id="gfCount" class="gbt-hint"></span></div>'+
    '<div class="gbt-roms" id="gfTpls"><div class="gbt-empty">正在读取系统列表…</div></div>'+
    '<div class="honest" style="margin-top:10px"><b>关于「正版系统」：</b>刷完后这里运行的是该机型 / 该版本的完整系统体验，界面与每个应用都真实可运行；'+
    '厂商正版内核（Windows NT、鸿蒙内核）需要官方授权与真机或官方云电脑，浏览器网页本身不会加载或分发系统镜像。'+
    '每张卡片的「↗ 进入正版系统」和桌面上的 <b>Ⓥ 官方正版系统</b> 图标，会直达厂商官方渠道（微软官方安装介质 / Windows 365、华为官方 HarmonyOS 等）。</div></div>'+
    '<div class="gbt-sec"><b>💾 自己的系统包</b>'+
    '<div class="gbt-row"><button id="gfRom" class="gp">📥 导入 .gbrom</button>'+
    '<input type="file" id="gfRomFile" accept=".gbrom,.json" style="display:none">'+
    '<button id="gfExport">⬇ 导出当前系统</button><button id="gfOrig">恢复出厂系统</button></div>'+
    '<div class="gbt-row"><b>当前系统</b><span id="gfCur"></span></div></div>'+
    '<div class="gbt-sec"><b>社区系统包</b><div id="gfRoms"></div></div>'+
    '<div class="gbt-sec"><b>刷机记录</b><div class="gbt-hint" id="gfLog"></div></div></div>';
  const drawTpl=()=>{
    const box=$('gfTpls'), list=GBT.roms||[];
    const total=list.reduce((n,r)=>n+((r.versions||[]).length||1),0);
    $('gfCount').textContent=list.length+' 个机型 · '+total+' 个历史版本';
    const cur=GBT.rom&&GBT.rom.skin, curVer=GBT.rom&&GBT.rom.verId;
    box.innerHTML=list.map(r=>{
      const vs=r.versions||[], on=cur===r.skin;
      return '<div class="gbt-rom'+(on?' cur':'')+'" style="--ra:'+r.accent+'">'+
      '<div class="gr-head"><div class="gr-ico">'+gbtEsc(r.icon||'◈')+'</div>'+
      '<div class="gr-t"><b>'+gbtEsc(r.name)+'</b><small>'+r.apps+' 个自带应用 · '+(vs.length||1)+' 个历史版本</small></div>'+
      (on?'<span class="gr-live">当前系统</span>':'')+'</div>'+
      '<p>'+gbtEsc(r.desc)+'</p>'+
      '<div class="gr-ver"><span>历史版本</span><select data-gfv="'+gbtEsc(r.id)+'">'+
        (vs.length?vs.map(v=>'<option value="'+gbtEsc(v.id)+'" '+(curVer===v.id?'selected':'')+'>'+gbtEsc(v.label)+' · '+v.year+' · '+gbtEsc(v.ver)+'</option>').join(''):
          '<option value="">'+gbtEsc(r.version)+'</option>')+
      '</select><small class="gv-build"></small></div>'+
      '<div class="gr-btn"><button data-gft="'+gbtEsc(r.id)+'" class="gp">⚡ 一键刷机</button>'+
      '<button data-gfd="'+gbtEsc(r.id)+'">↓ 下载 .gbrom</button>'+
      (r.real?'<a data-gfo="'+gbtEsc(r.real)+'" target="_blank" rel="noopener">↗ 进入正版系统</a>':'')+
      (r.official?'<a data-gfo="'+gbtEsc(r.official)+'" target="_blank" rel="noopener">↗ '+gbtEsc(r.officialName)+'</a>':'')+'</div></div>';
    }).join('')||'<div class="gbt-empty">系统列表读取失败，检查网络后点「刷新系统列表」</div>';
    const buildOf=(card)=>{ const sel=card.querySelector('[data-gfv]'); if(!sel) return '';
      const r=list.find(x=>x.id===sel.dataset.gfv), v=(r.versions||[]).find(x=>x.id===sel.value);
      return v?(v.build||'')+' · '+(v.label||''):''; };
    box.querySelectorAll('.gbt-rom').forEach(card=>{
      const s=card.querySelector('[data-gfv]'), out=card.querySelector('.gv-build');
      if(s){ if(out) out.textContent=buildOf(card); s.onchange=()=>{ if(out) out.textContent=buildOf(card); }; }
    });
    box.querySelectorAll('[data-gft]').forEach(x=>x.onclick=()=>{
      const card=x.closest('.gbt-rom'), sel=card&&card.querySelector('[data-gfv]');
      const ver=sel?sel.value:'';
      x.textContent='刷机中…'; x.disabled=true;
      gbtFlashTemplate(x.dataset.gft,ver).then(()=>{ /* 刷完直接回到该系统桌面 */ })
        .catch(e=>{ x.disabled=false; x.textContent='⚡ 一键刷机'; toast('刷机失败：'+e.message); });
    });
    box.querySelectorAll('[data-gfd]').forEach(x=>x.onclick=()=>{
      const card=x.closest('.gbt-rom'), sel=card&&card.querySelector('[data-gfv]');
      gbtApi('rom',{id:x.dataset.gfd,ver:sel?sel.value:''})
        .then(j=>gbtDownloadPkg(j.item.payload,'rom')).catch(e=>toast(e.message)); });
  };
  const drawCur=()=>{ $('gfCur').innerHTML=GBT.rom
    ? gbtEsc(gbtSysTitle())+(GBT.rom.build?'（'+gbtEsc(GBT.rom.build)+'）':'')+
      '（'+gbtEsc(GBT.rom.from)+' · '+gbtEsc(GBT.cfg.skin||'gbtallui')+'）· '+GBT.apps.length+' 个应用'
    : 'GPT ALL OS 原始系统 · '+GBT.apps.length+' 个应用'; };
  const drawLog=()=>{ $('gfLog').innerHTML=(GBT.bootLog||[]).slice(-8).map(gbtEsc).join('<br>')||'暂无'; };
  const drawPub=()=>{ const box=$('gfRoms'); if(!box) return;
    box.innerHTML=(GBT.pub||[]).filter(p=>p.type==='rom').map(p=>'<div class="gbt-frow"><b>💾 '+gbtEsc(p.name)+'</b>'+
      '<small>'+gbtEsc(p.by)+' · v'+gbtEsc(p.version)+'</small><button data-gfr="'+gbtEsc(p.id)+'">刷入</button>'+
      '<button data-gfp="'+gbtEsc(p.id)+'">↓ 下载</button></div>').join('')||'<div class="gbt-empty">社区还没有系统包</div>';
    box.querySelectorAll('[data-gfr]').forEach(x=>x.onclick=()=>gbtApi('install',{id:x.dataset.gfr}).then(j=>{
      gbtFlash(Object.assign({type:'rom',name:j.item.name},j.item.payload),'社区'); }).catch(e=>toast(e.message)));
    box.querySelectorAll('[data-gfp]').forEach(x=>x.onclick=()=>gbtApi('install',{id:x.dataset.gfp})
      .then(j=>gbtDownloadPkg(Object.assign({type:'rom',name:j.item.name},j.item.payload),'rom')).catch(e=>toast(e.message)));
  };
  $('gfRefresh').onclick=()=>gbtLoadRoms().then(()=>{ drawTpl(); drawCur(); gbtLoadPub().then(drawPub); drawLog(); });
  $('gfRom').onclick=()=>$('gfRomFile').click();
  $('gfRomFile').onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
    try{ gbtFlash(gbtParsePkg(await f.text(),f.name),'导入的系统包'); }
    catch(err){ toast('刷入失败：'+err.message); } e.target.value=''; };
  $('gfExport').onclick=()=>gbtCmd('rom 我的系统');
  $('gfOrig').onclick=()=>{ if(confirm('清空已装应用与界面，回到出厂系统？')){ gbtCmd('resetall'); D.set('gbt_rom',null); GBT.rom=null;
    GBT.cfg.skin='gbtallui'; GBT.cfg.skinVer='gbt1'; gbtSaveCfg(); gbtApplyUI(); toast('已恢复出厂系统'); } };
  gbtLoadRoms().then(()=>{ drawTpl(); drawCur(); drawLog(); });
  gbtLoadPub().then(drawPub); drawCur(); drawLog();
}

function gbtTermWin(b){
  b.innerHTML='<div class="gbt-term"><div id="gtOut" class="gt-out"></div>'+
    '<div class="gt-in"><span>$</span><input id="gtIn" placeholder="输入 help 查看指令，或 ai 把主题改成紫色"></div></div>';
  const out=$('gtOut'), put=s=>{ out.textContent+=s+'\n'; out.scrollTop=out.scrollHeight; };
  put('GPT ALL OS 1.0 · 安卓式框架原始系统 · 指令终端');
  put('输入 help 看全部指令；也可以直接说人话：ai 把桌面栏放到左边');
  $('gtIn').onkeydown=e=>{ if(e.key!=='Enter') return; const v=e.target.value.trim(); e.target.value=''; if(!v) return;
    put('$ '+v); const r=gbtCmd(v);
    if(r&&typeof r.then==='function') r.then(t=>put(String(t))); else if(r) put(String(r));
  };
}
function gbtAboutWin(b){
  b.innerHTML='<div style="max-width:520px;line-height:1.9">'+
    '<h3 style="margin:0 0 8px">◈ GPT ALL OS</h3>'+
    '<p style="color:#64748b">这是一台<strong>自己的系统</strong>：安卓式框架 + 完整系统内核（窗口管理器、可滑动任务栏、可拖动桌面图标、开始菜单、通知中心、系统托盘、剪贴板、回收站、任务管理器、控制面板、全局快捷键、设置持久化）。进去是原始系统，随你改。</p>'+
    '<p style="color:#64748b">· 用 <b>指令</b> 或 <b>跟 AI 说</b> 改界面和桌面：<code>ui accent 粉色</code>、<code>ui bar left</code>、<code>ai 把桌面栏放顶部</code>；<br>'+
    '· 可以 <b>发布自己设计的 UI / 系统包 / 应用包</b> 供他人使用，也可以只存本机不发布；<br>'+
    '· 支持 <b>安装 .gbapk 安装包</b>、<b>刷入 .gbrom 系统包</b>，安装完真的能运行；<br>'+
    '· <b>下载中心</b>能真实下载应用包，<b>文件</b>里能导入、查看、运行 HTML / JS / 图片 / PDF；<br>'+
    '· <b>浏览器</b>能真实打开网页，站点禁止嵌入时用站内代理渲染；<br>'+
    '· <b>系统模板</b>：华为 HarmonyOS / Windows 11 / 小米 HyperOS / macOS / 原生 Android / 原始系统，'+
    '一键刷入后皮肤、桌面栏、开始菜单、窗口样式与 8 个专属应用整套替换；<br>'+
    '· 所有窗口都能 <b>最大化 / 最小化 / 半屏贴靠 / 层叠平铺</b>，双击标题栏还原，拖到左右边缘贴靠。</p>'+
    '<div class="gbt-hint">当前：'+(GBT.rom?'已刷入 '+gbtEsc(GBT.rom.name):'原始系统')+' · '+GBT.apps.length+' 个应用包 · '+
    Object.keys(DESK.wins||{}).length+' 个窗口 · 已开机 '+(DESK.boots||0)+' 次 · 导入文件 '+GBT.files.length+' 个</div></div>';
}
const _gbtOrigWinBody=renderWinBody;
renderWinBody=function(el,id){
  const b=el.querySelector('.dw-body');
  if(id.indexOf('app_')===0) return gbtAppWin(b,id);
  const map={browser:gbtWebWin,store:gbtStoreWin,files:gbtFilesWin,viewer:gbtViewerWin,
    settings:b=>gbtSettingsWin(b,false),uiedit:b=>gbtSettingsWin(b,true),maker:gbtMakerWin,
    flash:gbtFlashWin,term:gbtTermWin,about:gbtAboutWin,web:gbtWebWin};
  if(map[id]){ b.style.padding=''; return map[id](b,el); }
  return _gbtOrigWinBody(el,id);
};

/* ---------- 单台 GPT ALL OS：虚拟机中心 / 更多面板 / 启动初始化 ---------- */
VM_OS.splice(0,VM_OS.length,{id:'gbtallui',name:'GPT ALL OS',ver:'1.0 · 安卓式框架',
  d:'原始系统 · 可指令 / AI 改 UI · 可刷机 · 可装安装包',boot:'正在启动 GPT ALL OS…'});
vmName=function(){ return 'GPT ALL OS'; };
osLabel=function(){ return 'GPT ALL OS · 安卓式框架原始系统'; };
if(!VMSTATE.gbtallui) VMSTATE.gbtallui=Object.assign(blankDesk('gbtallui'),VMSTATE.win11||{},{os:'gbtallui'});
delete VMSTATE.win7; delete VMSTATE.win10; delete VMSTATE.win11;
VMSTATE.gbtallui.os='gbtallui';
CUR_OS='gbtallui'; DESK=VMSTATE.gbtallui; D.set('os',CUR_OS); D.set('vms',VMSTATE);
WIN_APPS.viewer={name:'文件查看',icon:'👁'};
gbtRegisterApps();
renderVMCenter=function(){
  const box=$('vmBody'); if(!box) return;
  const d=VMSTATE.gbtallui, srv=VM_SRV.gbtallui||{}, remote=vmRealUrl('gbtallui');
  box.innerHTML='<div class="gbt-boot">'+
    '<div class="gb-head"><div class="gb-logo">◈</div><div><h2>GPT ALL OS</h2>'+
    '<p>安卓式框架的原始系统 · 不是 Windows · 进去随你改</p></div>'+
    '<span class="gb-state '+(d.on?'live':'')+'">'+(d.on?'● 运行中':'○ 未开机')+'</span></div>'+
    '<div class="gb-actions"><button class="gb-main" id="gbEnter">▣ 进入系统（自动开机）</button>'+
      '<button id="gbStore">⬇ 下载中心</button><button id="gbUi">🎛 UI 编辑器</button>'+
      '<button id="gbFlash">⚡ 系统模板</button><button id="gbMaker">✚ 创建功能</button>'+
      '<button id="gbTask">▤ 任务管理器</button><button id="gbControl">⚙ 控制面板</button></div>'+
    '<div class="gb-feats">'+
      [['🌐','真实打开网页','站内浏览器 + 代理'],['📥','导入并运行文件','图片/PDF/HTML/JS 真能跑'],
       ['📦','装安装包','.gbapk 安装完可用'],['⬇','下载中心','真实下载应用包'],
       ['✳','指令 / AI 改 UI','桌面栏、主题、壁纸、小组件'],['🌐','发布自己的 UI','也可以只存本机不发布'],
       ['⚡','官方系统模板','华为 / Windows / 小米 / macOS / 安卓'],['⤢','窗口最大化最小化','贴靠 / 层叠 / 任务管理器']]
      .map(f=>'<div class="gb-f"><b>'+f[0]+'</b><span>'+f[1]+'</span><small>'+f[2]+'</small></div>').join('')+'</div>'+
    '<div class="gb-meta">实例 #'+gbtEsc(srv.id||'VM-GPTALLOS')+' · 开机 '+(d.boots||0)+' 次 · '+
      Object.keys(DESK.wins||{}).length+' 个窗口 · '+GBT.apps.length+' 个应用包 · '+GBT.files.length+' 个导入文件 · '+
      (GBT.rom?'已刷入 '+gbtEsc(GBT.rom.name):'原始系统')+'</div>'+
    '<div class="gb-foot"><button id="gbReboot">↻ 重启</button><button id="gbOff">⏻ 关机</button>'+
      '<button id="gbFloat">▢ 浮窗</button><button id="gbTemplate">↓ 离线模板</button>'+
      (remote?'<button id="gbReal">⚡ 接入真实远程桌面</button>':'')+'</div>'+
    '<div class="gbt-hint">这台机子进去是一个「原始系统」：安卓式框架（状态栏 / 主屏 / 应用抽屉 / 桌面栏 Dock / 导航键）。'+
      '用 <b>ui</b> 指令、桌面上的 <b>✳ AI 改界面</b> 输入框，或 <b>AI 帮你一起改</b> 来定制；改好可以发布供他人使用，也可以只存本机。'+
      '支持安装 .gbapk 安装包、刷入 .gbrom 系统包，下载中心能真实下载应用，导入的文件也能真实查看与运行。</div>'+
  '</div>';
  $('gbEnter').onclick=()=>openDesktop('gbtallui');
  const go=id=>{ openDesktop('gbtallui'); openWin(id); };
  $('gbStore').onclick=()=>go('store'); $('gbUi').onclick=()=>go('uiedit');
  $('gbFlash').onclick=()=>go('flash'); $('gbMaker').onclick=()=>go('maker');
  $('gbTask').onclick=()=>go('taskmgr'); $('gbControl').onclick=()=>go('control');
  $('gbReboot').onclick=()=>{ vmPower(false); vmPower(true); openDesktop('gbtallui'); toast('已重启 GPT ALL OS'); };
  $('gbOff').onclick=()=>{ vmPower(false); closeOv('desktopOverlay'); $('floatDock').classList.remove('show');
    renderVMCenter(); toast('已关机，进度已保存'); };
  $('gbFloat').onclick=()=>{ if(!DESK.open) openDesktop('gbtallui'); minimizeDesk(); };
  $('gbTemplate').onclick=()=>downloadTemplate('gbtallui');
  if(remote&&$('gbReal')) $('gbReal').onclick=()=>vmEnterReal('gbtallui');
};
secVM=function(){
  $('moreBody').innerHTML='<h3>GPT ALL OS · 一台自己的系统</h3>'+
    '<p>原来的 Windows 7 / 10 / 11 三台已合并为<strong>一台 GPT ALL OS</strong>。它进去是一个<strong>原始系统</strong>，'+
    '不是 Windows：安卓式框架（状态栏、主屏、应用抽屉、可编辑桌面栏 Dock、导航键、小组件），自由度很高。</p>'+
    '<div><button class="btn primary" id="vmCenterBtn">▣ 打开 GPT ALL OS</button><button class="btn" id="vmFloat">打开浮窗</button></div>'+
    '<div class="ext-sub">能干什么</div><div class="more-cards">'+
      [['指令 / AI 改 UI','ui accent 紫色 · ui bar left · ai 把桌面栏放顶部'],
       ['发布或不发布','设计好的 UI 可发布供他人使用，也可只存本机草稿'],
       ['安装 / 刷入','.gbapk 应用包安装即用，.gbrom 系统包可刷入换整套界面'],
       ['下载中心','真实下载应用包，导入的安装包也真能用'],
       ['文件','导入图片 / PDF / HTML / JS，能查看也能真实运行'],
       ['浏览器','真实打开网页，站点禁止嵌入时用站内代理渲染'],
       ['系统内核','任务管理器 / 控制面板 / 通知中心 / 剪贴板 / 回收站 / 快捷键'],
       ['窗口管理','最大化 / 最小化 / 半屏贴靠 / 层叠平铺 / 可滑动任务栏 / 可拖动图标']]
      .map(x=>'<div class="mcard"><b>'+x[0]+'</b><small>'+x[1]+'</small></div>').join('')+'</div>'+
    '<div class="honest"><b>实话实说：</b>这是浏览器里跑的完整系统内核（窗口管理、任务栏、桌面、文件、应用、通知、剪贴板、设置持久化），'+
    '不是厂商 ROM 镜像；刷机模板是「界面皮肤 + 一批真实可运行应用」的系统包。'+
    '真正的鸿蒙 / Windows 内核需要真实设备与授权，网页不加载也不分发系统镜像，模板卡片里给了官方入口。</div>';
  $('vmCenterBtn').onclick=()=>{ closeOv('moreOverlay'); openVMCenter(); };
  $('vmFloat').onclick=()=>{ closeOv('moreOverlay'); if(!DESK.open) openDesktop(CUR_OS); minimizeDesk(); };
};
VM_TPL.gbtallui={title:'GPT ALL OS',file:'GPTALLOS',bg:'linear-gradient(160deg,#0b3d2e,#1b5e20 60%,#004d40)'};
renderVMQuick=function(){
  const box=$('vmQuick'); if(!box) return;
  box.innerHTML='<span class="vq-label">GPT ALL OS · 点开即入</span>'+
    '<button class="vq-btn'+(vmRealUrl('gbtallui')?' real':'')+(DESK.on?' on':'')+'" id="vqGbt">◈ GPT ALL OS<i>'+(vmRealUrl('gbtallui')?'⚡':'▣')+'</i></button>';
  $('vqGbt').onclick=()=>vmQuickEnter('gbtallui');
};
renderVMQuick();
setTimeout(()=>{ GBTFS.init().then(gbtRefreshFiles); gbtLoadStore(); gbtLoadPub(); },600);
netInit();
setInterval(()=>{ const c=$('gbtClock'); if(c) c.textContent=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  const w=$('gbtWidgets'); if(w&&GBT.cfg.widgets.indexOf('clock')>-1) gbtRenderWidgets(); },30000);

/* ==========================================================
   系统内核：窗口管理器 / 任务栏 / 桌面图标 / 系统服务
   让 GPT ALL OS 是一台「系统」而不是一层 UI 皮肤
   ========================================================== */
const SYS={z:20, notes:[], clip:[], recent:[], iconPos:D.get('gbt_iconpos',{})||{},
  closed:[], locked:false, lastFocus:null, tabIdx:0};
const SYS_APPS={
  taskmgr:{name:'任务管理器',icon:'▤'}, notify:{name:'通知中心',icon:'🔔'},
  control:{name:'控制面板',icon:'⚙'}, sysinfo:{name:'系统信息',icon:'ⓘ'},
  clip:{name:'剪贴板',icon:'📋'}, recycle:{name:'回收站',icon:'🗑'},
  search:{name:'搜索',icon:'🔍'}, arrange:{name:'窗口排列',icon:'▦'},
  lock:{name:'锁屏',icon:'🔒'}, official:{name:'官方正版系统',icon:'Ⓥ'},
  network:{name:'网络连接',icon:'📶'}, bluetooth:{name:'蓝牙',icon:'🅱'},
  perf:{name:'性能监视器',icon:'📈'}, storage:{name:'存储管理',icon:'💽'},
  eventlog:{name:'事件日志',icon:'📜'}, power:{name:'电源与电池',icon:'🔋'},
  devices:{name:'设备管理器',icon:'🖥'}, backup:{name:'备份与还原',icon:'💾'},
  region:{name:'区域与语言',icon:'🌏'}, shortcuts:{name:'快捷键',icon:'⌨'},
  services:{name:'系统服务',icon:'🛠'}, vmtools:{name:'虚拟机工具箱',icon:'🧰'}
};
Object.keys(SYS_APPS).forEach(id=>{ GBT_SYS[id]=SYS_APPS[id]; });
if(!Array.isArray(SYS.notes)) SYS.notes=[];
if(!Array.isArray(SYS.clip)) SYS.clip=[];
if(!Array.isArray(SYS.recent)) SYS.recent=[];
if(!Array.isArray(SYS.closed)) SYS.closed=[];

function sysFocus(el){
  if(!el) return;
  document.querySelectorAll('.dwin').forEach(w=>w.classList.remove('active'));
  el.classList.add('active'); el.style.zIndex=++SYS.z; SYS.lastFocus=el.id.replace('dw_','');
}
function sysActive(){ return document.querySelector('.dwin.active:not(.min)'); }
function sysStage(){ const s=$('deskStage'); return s?{w:s.clientWidth,h:s.clientHeight}:{w:1000,h:600}; }
function sysMax(el,id,force){
  if(!el) return;
  const st=DESK.wins&&DESK.wins[id]||{};
  const on=force!==undefined?force:!el.classList.contains('max');
  el.classList.toggle('max',on);
  el.classList.remove('snap-left','snap-right');
  st.max=on; st.snap=''; if(DESK.wins) DESK.wins[id]=st;
  const b=el.querySelector('.wb-max'); if(b) b.textContent=on?'❐':'□';
  saveDesk(); sysFocus(el); renderTaskbar();
}
function sysMin(el,id){
  if(!el) return; el.classList.add('min');
  if(DESK.wins&&DESK.wins[id]) DESK.wins[id].min=true;
  saveDesk(); renderTaskbar();
}
function sysCloseWin(el,id){
  if(!el) return;
  const a=WIN_APPS[id]||{name:id,icon:'▦'};
  SYS.closed.unshift({id,name:a.name,icon:a.icon,at:Date.now()}); SYS.closed=SYS.closed.slice(0,30);
  el.remove(); if(DESK.wins) delete DESK.wins[id]; saveDesk(); renderTaskbar();
}
function sysRestore(id){
  const el=$('dw_'+id);
  if(el){ el.classList.remove('min'); if(DESK.wins&&DESK.wins[id]) DESK.wins[id].min=false;
    sysFocus(el); renderTaskbar(); return true; }
  if(WIN_APPS[id]){ openWin(id); return true; }
  return false;
}
function sysSnap(el,id,side){
  if(!el) return;
  el.classList.remove('max','snap-left','snap-right');
  if(side) el.classList.add('snap-'+side);
  const st=DESK.wins&&DESK.wins[id]||{}; st.max=false; st.snap=side; st.min=false;
  if(DESK.wins) DESK.wins[id]=st;
  const b=el.querySelector('.wb-max'); if(b) b.textContent='□';
  el.classList.remove('min'); sysFocus(el); saveDesk(); renderTaskbar();
}
function sysTile(mode){
  const ws=[...document.querySelectorAll('.dwin')];
  ws.forEach(w=>w.classList.remove('max','snap-left','snap-right','min'));
  const st=sysStage(), n=ws.length; if(!n) return;
  if(mode==='min'){ ws.forEach(w=>sysMin(w,w.id.replace('dw_',''))); return; }
  if(mode==='cascade'){ ws.forEach((w,i)=>{ w.style.left=(20+i*26)+'px'; w.style.top=(20+i*24)+'px';
    w.style.width=''; w.style.height=''; sysFocus(w); }); return; }
  const cols=Math.ceil(Math.sqrt(n)), rows=Math.ceil(n/cols);
  ws.forEach((w,i)=>{ const c=i%cols, r=Math.floor(i/cols);
    w.style.left=(c*st.w/cols)+'px'; w.style.top=(r*st.h/rows)+'px';
    w.style.width=(st.w/cols)+'px'; w.style.height=(st.h/rows)+'px';
    w.style.maxWidth='none'; w.style.maxHeight='none'; w.style.borderRadius='0'; sysFocus(w); });
  toast('已'+({grid:'平铺所有窗口',cascade:'层叠窗口',min:'最小化全部'}[mode]||'排列')+'（'+n+' 个）');
}
function sysNotify(title,body){
  if(!title) return;
  SYS.notes.unshift({title,body:body||'',at:Date.now()}); SYS.notes=SYS.notes.slice(0,30);
  const badge=$('sysTrayNoti'); if(badge) badge.textContent=SYS.notes.length;
  const n=$('notifyOv'); if(n&&n.classList.contains('show')&&typeof drawNotify==='function') drawNotify();
  if(typeof toast==='function'&&!navigator.userAgent.match(/Mobile/i)) toast(title+' · '+(body||'').slice(0,40));
}
function sysClipAdd(t){
  if(!t) return; SYS.clip.unshift({text:String(t).slice(0,4000),at:Date.now()});
  SYS.clip=SYS.clip.slice(0,30);
}
document.addEventListener('copy',()=>{ try{ const t=window.getSelection().toString(); if(t) sysClipAdd(t); }catch(_){} });
function sysTray(){
  const bar=$('deskTaskbar'); if(!bar) return;
  let t=$('sysTray');
  if(!t){ t=document.createElement('div'); t.id='sysTray'; t.className='sys-tray'; bar.appendChild(t); }
  const ni=netInfo(), nb=BT.devices.filter(d=>d.connected).length;
  t.innerHTML='<button id="sysTrayUp" title="显示隐藏图标">⌃</button>'+
    '<button class="tr-net" id="trNet" title="网络连接 · '+(netOn()?(ni.online?ni.type:'设备离线'):'已断开')+'">'+
      (netOn()?(ni.online?'📶':'⚠️'):'🚫')+'</button>'+
    '<button class="tr-bt" id="trBt" title="蓝牙 · '+nb+' 台已连接">'+(nb?'🅱':'ᛒ')+'</button>'+
    '<span class="tr-vol" title="音量">🔊</span>'+
    (NET.battery?'<span class="tr-bat" title="真实电量">'+Math.round(NET.battery.level*100)+'%</span>':'')+
    '<button id="sysTrayNoti" title="通知中心">🔔<i>'+(SYS.notes.length||'')+'</i></button>'+
    '<button id="sysTrayClock" class="tr-clock">'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'</button>';
  $('sysTrayNoti').onclick=e=>{ e.stopPropagation(); $('deskStartMenu').classList.remove('show'); sysNotifyCenter(); };
  $('sysTrayClock').onclick=e=>{ e.stopPropagation(); sysNotifyCenter(); };
  $('sysTrayUp').onclick=e=>{ e.stopPropagation(); openWin('sysinfo'); };
  $('trNet').onclick=e=>{ e.stopPropagation(); openWin('network'); };
  $('trBt').onclick=e=>{ e.stopPropagation(); openWin('bluetooth'); };
}
function sysNotifyCenter(){
  let n=$('notifyOv');
  if(!n){ n=document.createElement('div'); n.id='notifyOv'; n.className='sys-notify'; $('desk').appendChild(n); }
  n.classList.toggle('show');
  if(n.classList.contains('show')) drawNotify();
}
function drawNotify(){
  const n=$('notifyOv'); if(!n) return;
  n.innerHTML='<div class="sn-head"><b>🔔 通知中心 / 快捷设置</b><button id="snClose">×</button></div>'+
    '<div class="sn-quick">'+
      [['wi','📶 网络 '+(netOn()?(netInfo().online?'已连接':'设备离线'):'已断开'),netOn()],
       ['bt','🅱 蓝牙 '+(BT.devices.filter(d=>d.connected).length?'· '+BT.devices.filter(d=>d.connected).length+' 台':'未连接设备'),btOn()],
       ['dark','🌙 深色窗口',!!GBT.cfg.dark],
       ['status','▭ 状态栏',GBT.cfg.status!==false],['run','▤ 显示运行中窗口',GBT.cfg.showRunning!==false],
       ['grid','⊞ 网格吸附',GBT.cfg.iconGrid!==false]]
      .map(q=>'<button data-q="'+q[0]+'" class="'+(q[2]?'on':'')+'">'+q[1]+'</button>').join('')+'</div>'+
    '<div class="sn-list">'+(SYS.notes.length?SYS.notes.map(x=>'<div class="sn-item"><b>'+gbtEsc(x.title)+'</b><small>'+gbtEsc(x.body)+' · '+new Date(x.at).toLocaleTimeString('zh-CN')+'</small></div>').join(''):
      '<div class="gbt-empty">还没有通知。刷机、安装应用、系统操作都会在这里留下记录。</div>')+'</div>'+
    '<div class="sn-foot"><button id="snClear">清空通知</button><button id="snTask">任务管理器</button><button id="snSet">控制面板</button></div>';
  $('snClose').onclick=()=>n.classList.remove('show');
  $('snClear').onclick=()=>{ SYS.notes=[]; const b=$('sysTrayNoti'); if(b) b.textContent=''; drawNotify(); };
  $('snTask').onclick=()=>{ n.classList.remove('show'); openWin('taskmgr'); };
  $('snSet').onclick=()=>{ n.classList.remove('show'); openWin('control'); };
  n.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.q;
    if(k==='wi'){ n.classList.remove('show'); openWin('network'); return; }
    else if(k==='bt'){ n.classList.remove('show'); openWin('bluetooth'); return; }
    else if(k==='dark') GBT.cfg.dark=!GBT.cfg.dark;
    else if(k==='status') GBT.cfg.status=!GBT.cfg.status;
    else if(k==='run') GBT.cfg.showRunning=GBT.cfg.showRunning===false;
    else if(k==='grid') GBT.cfg.iconGrid=GBT.cfg.iconGrid===false;
    gbtSaveCfg(); gbtApplyUI(); drawNotify(); toast('快捷设置已生效');
  });
}
function sysSearchHtml(q){
  const k=String(q||'').toLowerCase();
  const apps=gbtAllApps().filter(a=>!k||(a.name+a.id).toLowerCase().indexOf(k)>-1).slice(0,12);
  const files=(GBT.files||[]).filter(f=>!k||f.name.toLowerCase().indexOf(k)>-1).slice(0,8);
  const roms=(GBT.roms||[]).filter(r=>!k||(r.name+r.id).toLowerCase().indexOf(k)>-1).slice(0,6);
  return '<div class="ss-sec"><b>应用</b>'+(apps.map(a=>'<button data-sa="'+gbtEsc(a.id)+'">'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+'</button>').join('')||'<span>无结果</span>')+'</div>'+
    '<div class="ss-sec"><b>导入的文件</b>'+(files.map(f=>'<button data-sf="'+gbtEsc(f.name)+'">📄 '+gbtEsc(f.name)+'</button>').join('')||'<span>无结果</span>')+'</div>'+
    '<div class="ss-sec"><b>系统模板</b>'+(roms.map(r=>'<button data-sr="'+gbtEsc(r.id)+'">⚡ 刷入 '+gbtEsc(r.name)+'</button>').join('')||'<span>无结果</span>')+'</div>';
}
function sysBindSearch(box){
  if(!box) return;
  box.querySelectorAll('[data-sa]').forEach(b=>b.onclick=()=>{ openWin(b.dataset.sa); box.closest('.desk-startmenu,.dwin')?.classList.remove('show'); });
  box.querySelectorAll('[data-sf]').forEach(b=>b.onclick=()=>{ const f=GBT.files.find(x=>x.name===b.dataset.sf); if(f) gbtOpenFile(f); });
  box.querySelectorAll('[data-sr]').forEach(b=>b.onclick=()=>gbtFlashTemplate(b.dataset.sr).then(()=>toast('已刷入模板')));
}
function sysLock(){
  SYS.locked=true;
  let l=$('sysLock');
  if(!l){ l=document.createElement('div'); l.id='sysLock'; l.className='sys-lock'; $('desk').appendChild(l); }
  const now=()=>{ const d=new Date(); l.innerHTML='<div class="sl-t">'+d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'</div>'+
    '<div class="sl-d">'+d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})+'</div>'+
    '<div class="sl-u">◈ '+gbtEsc(gbtSysTitle())+'</div>'+
    '<button id="slGo">点此解锁 / 回到桌面</button>';
    $('slGo').onclick=()=>{ SYS.locked=false; l.classList.remove('show'); }; };
  now(); l.classList.add('show');
  if(SYS.lockTimer) clearInterval(SYS.lockTimer); SYS.lockTimer=setInterval(()=>{ if(SYS.locked) now(); else clearInterval(SYS.lockTimer); },30000);
}
/* ---------- 全局快捷键：像真系统一样 ---------- */
document.addEventListener('keydown',e=>{
  if(!$('desktopOverlay')||!$('desktopOverlay').classList.contains('show')) return;
  const inField=/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||'');
  if(e.key==='Escape'){
    $('deskStartMenu').classList.remove('show');
    const n=$('notifyOv'); if(n) n.classList.remove('show');
    if(!inField){ const a=sysActive(); if(a) sysMin(a,a.id.replace('dw_','')); }
    return;
  }
  if(inField) return;
  if(e.altKey&&e.key==='Tab'){ e.preventDefault();
    const ws=[...document.querySelectorAll('.dwin')]; if(!ws.length) return;
    SYS.tabIdx=(SYS.tabIdx+1)%ws.length; const w=ws[SYS.tabIdx];
    w.classList.remove('min'); sysFocus(w); return; }
  if(e.ctrlKey&&e.shiftKey&&e.key==='Escape'){ e.preventDefault(); openWin('taskmgr'); return; }
  if(e.ctrlKey&&e.altKey&&e.key.toLowerCase()==='t'){ e.preventDefault(); openWin('term'); return; }
  if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='n'){ e.preventDefault(); sysNotifyCenter(); return; }
  if(e.key==='F11'){ e.preventDefault(); const a=sysActive(); if(a) sysMax(a,a.id.replace('dw_','')); return; }
  if(e.ctrlKey&&e.key==='Escape'){ e.preventDefault(); $('deskStartMenu').classList.toggle('show'); renderStartMenu(); return; }
});
/* ---------- 应用 ↔ 系统 postMessage 桥（应用能调系统能力） ---------- */
window.addEventListener('message',e=>{
  const d=e.data; if(!d||d.gbt!=='sys') return;
  if(d.act==='notify') sysNotify(d.title,d.body);
  else if(d.act==='open'&&WIN_APPS[d.id]) openWin(d.id);
  else if(d.act==='clip'){ sysClipAdd(d.text); if(d.text&&navigator.clipboard) navigator.clipboard.writeText(d.text).catch(()=>{}); }
  else if(d.act==='info') sysNotify('系统','当前 '+(GBT.rom?GBT.rom.name:'GPT ALL OS')+' · '+GBT.apps.length+' 个应用包');
});

/* ---------- 覆盖窗口创建：最大化 / 最小化 / 拖动 / 吸附 / 层级 ---------- */
openWin=function(id,silent){
  const a=WIN_APPS[id]; if(!a) return null;
  if(!DESK.wins) DESK.wins={};
  let el=$('dw_'+id);
  if(el){ el.classList.remove('min'); if(DESK.wins[id]) DESK.wins[id].min=false;
    sysFocus(el); renderWinBody(el,id); renderTaskbar(); saveDesk(); return el; }
  const st=DESK.wins[id]=Object.assign({x:44+((WIN_SEQ*26)%190),y:24+((WIN_SEQ*22)%130),min:false,max:false,snap:''},DESK.wins[id]||{});
  WIN_SEQ++;
  el=document.createElement('div'); el.className='dwin'; el.id='dw_'+id; el.dataset.app=id;
  el.style.left=st.x+'px'; el.style.top=st.y+'px';
  el.innerHTML='<div class="dw-head"><span class="dw-title">'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+'</span>'+
    '<span class="dw-ctl"><button data-a="min" class="wb-min" title="最小化">—</button>'+
    '<button data-a="max" class="wb-max" title="最大化 / 还原">□</button>'+
    '<button data-a="close" class="wb-close" title="关闭">×</button></span></div><div class="dw-body"></div>';
  $('deskWins').appendChild(el);
  el.querySelector('[data-a="min"]').onclick=e=>{ e.stopPropagation(); sysMin(el,id); };
  el.querySelector('[data-a="max"]').onclick=e=>{ e.stopPropagation(); sysMax(el,id); };
  el.querySelector('[data-a="close"]').onclick=e=>{ e.stopPropagation(); sysCloseWin(el,id); };
  el.addEventListener('mousedown',()=>sysFocus(el),true);
  const hd=el.querySelector('.dw-head');
  hd.ondblclick=e=>{ if(e.target.tagName==='BUTTON') return; sysMax(el,id); };
  let drag=null;
  hd.onpointerdown=e=>{
    if(e.target.tagName==='BUTTON'||el.classList.contains('max')) return;
    const r=el.getBoundingClientRect(), sr=$('deskStage').getBoundingClientRect();
    drag={x:e.clientX,y:e.clientY,left:parseFloat(el.style.left)||0,top:parseFloat(el.style.top)||0,sr,r,moved:false};
    try{ hd.setPointerCapture(e.pointerId); }catch(_){}
  };
  hd.onpointermove=e=>{
    if(!drag) return;
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
    if(Math.abs(dx)+Math.abs(dy)<4) return;
    drag.moved=true;
    el.classList.remove('snap-left','snap-right'); el.style.width=''; el.style.height='';
    const sw=drag.sr.width, sh=drag.sr.height;
    el.style.left=Math.max(0,Math.min(sw-80,drag.left+dx))+'px';
    el.style.top=Math.max(0,Math.min(sh-34,drag.top+dy))+'px';
  };
  hd.onpointerup=e=>{
    if(!drag) return; const d=drag; drag=null;
    if(!d.moved) return;
    const relX=e.clientX-d.sr.left, relY=e.clientY-d.sr.top;
    if(relY<10) return sysMax(el,id,true);
    if(relX<12) return sysSnap(el,id,'left');
    if(relX>d.sr.width-12) return sysSnap(el,id,'right');
    st.x=parseFloat(el.style.left)||0; st.y=parseFloat(el.style.top)||0;
    st.snap=''; st.max=false; saveDesk();
  };
  if(st.max) sysMax(el,id,true);
  else if(st.snap) sysSnap(el,id,st.snap);
  if(st.min) el.classList.add('min');
  renderWinBody(el,id); renderTaskbar(); sysFocus(el); if(!silent) saveDesk();
  return el;
};

/* ---------- 任务栏：可横向滑动、可扩容、可排序、显示运行中窗口 ---------- */
function sysTbArrows(){
  const bar=$('deskTaskbar'); if(!bar||$('tbLeft')) return;
  const l=document.createElement('button'), r=document.createElement('button');
  l.id='tbLeft'; r.id='tbRight'; l.className=r.className='tb-arrow'; l.textContent='‹'; r.textContent='›';
  l.title=r.title='左右滑动任务栏';
  bar.insertBefore(l,$('deskTbItems')); bar.insertBefore(r,$('deskTbItems').nextSibling);
  l.onclick=e=>{ e.stopPropagation(); $('deskTbItems').scrollBy({left:-180,behavior:'smooth'}); };
  r.onclick=e=>{ e.stopPropagation(); $('deskTbItems').scrollBy({left:180,behavior:'smooth'}); };
}
renderTaskbar=function(){
  const box=$('deskTbItems'); if(!box) return;
  const dock=(GBT.cfg.dock||[]).slice(0,Math.max(4,+(GBT.cfg.dockCap||16)));
  const running=Object.keys(DESK.wins||{}).filter(id=>WIN_APPS[id]);
  const shown=GBT.cfg.showRunning!==false?running.filter(id=>dock.indexOf(id)<0):[];
  const nameOf=k=>{ const a=gbtAppMeta(k); return a?gbtEsc(a.icon)+' '+gbtEsc(a.name):
    (k==='drawer'?'▦ 应用':(k==='ai'?'✳ AI':(k==='clock'?'🕒 时钟':gbtEsc(k)))); };
  box.innerHTML=dock.map(k=>{
    if(k==='clock') return '<button data-d="clock" class="gbt-tb-clock">'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'</button>';
    if(k==='drawer') return '<button data-d="drawer" title="开始菜单 / 应用抽屉">▦ 应用</button>';
    if(k==='ai') return '<button data-d="ai" title="AI 改界面">✳ AI</button>';
    const a=gbtAppMeta(k); if(!a) return '';
    return '<button data-d="'+gbtEsc(k)+'" draggable="true" data-dk="'+gbtEsc(k)+'">'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+'</button>';
  }).join('')+shown.map(id=>{
    const a=WIN_APPS[id], min=DESK.wins[id]&&DESK.wins[id].min;
    return '<button data-w="'+gbtEsc(id)+'" class="'+(min?'off':'on')+'" title="'+gbtEsc(a.name)+(min?'（最小化）':'（运行中）')+'">'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+'</button>';
  }).join('');
  box.querySelectorAll('[data-d]').forEach(b=>b.onclick=e=>{
    e.stopPropagation(); const k=b.dataset.d;
    if(k==='drawer'){ $('deskStartMenu').classList.toggle('show'); renderStartMenu(); }
    else if(k==='ai'){ const a=$('gbtAiIn'); if(a) a.focus(); }
    else if(k==='clock') sysNotifyCenter();
    else openWin(k);
  });
  box.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>sysRestore(b.dataset.w));
  /* 任务栏按钮拖动排序（真实改变 Dock 顺序） */
  let from=null;
  box.querySelectorAll('[data-dk]').forEach(b=>{
    b.ondragstart=e=>{ from=b.dataset.dk; e.dataTransfer.setData('text/plain',from); };
    b.ondragover=e=>e.preventDefault();
    b.ondrop=e=>{ e.preventDefault(); const to=b.dataset.dk, h=GBT.cfg.dock;
      const i=h.indexOf(from), j=h.indexOf(to); if(i<0||j<0||i===j) return;
      h.splice(i,1); h.splice(j,0,from); gbtSaveCfg(); renderTaskbar(); toast('任务栏顺序已保存'); };
  });
  /* 滚轮 / 触摸横向滑动 */
  box.onwheel=e=>{ if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){ box.scrollLeft+=e.deltaY; e.preventDefault(); } };
  sysTbArrows(); sysTray();
};
/* ---------- 桌面图标：自由移动 + 边界钳制 + 网格吸附 + 位置持久 ---------- */
function sysIconGrid(){
  const c=GBT.cfg, iw=+(c.icon||52), col=iw+16, row=iw+34;
  const box=$('deskIcons');
  const sw=(box&&box.clientWidth)?box.clientWidth:900;
  const sh=(box&&box.clientHeight)?box.clientHeight:560;
  return {col:col,row:row,cols:Math.max(1,Math.floor((sw-14)/col)),rows:Math.max(1,Math.floor((sh-10)/row)),sw:sw,sh:sh,iw:iw,ih:iw+26};
}
/* 找第一个没被占用的桌面格位：新装应用绝不覆盖已有图标 */
function sysFreeSlot(except){
  const g=sysIconGrid(), used={};
  (GBT.cfg.home||[]).forEach(id=>{ if(id===except) return;
    const p=SYS.iconPos[id]; if(p&&typeof p.x==='number'&&typeof p.y==='number')
      used[Math.round((p.x-14)/g.col)+','+Math.round((p.y-10)/g.row)]=id; });
  for(let i=0;i<g.cols*g.rows*2;i++){
    const k=(i%g.cols)+','+Math.floor(i/g.cols);
    if(!used[k]) return {x:14+(i%g.cols)*g.col,y:10+Math.floor(i/g.cols)*g.row};
  }
  const n=(GBT.cfg.home||[]).length;
  return {x:14+(n%g.cols)*g.col+8,y:10+(Math.floor(n/g.cols)%g.rows)*g.row+8};
}
function sysIconDefault(id,i){ return sysFreeSlot(id); }
function sysIconSave(){ D.set('gbt_iconpos',SYS.iconPos); }
renderDeskIcons=function(){
  const box=$('deskIcons'); if(!box) return;
  const list=(GBT.cfg.home||[]).map(id=>Object.assign({id},gbtAppMeta(id)||{})).filter(a=>a.name);
  const cw=box.clientWidth||900, ch=box.clientHeight||560, iw=+(GBT.cfg.icon||52), ih=iw+26;
  box.innerHTML=list.map((a,i)=>{
    let p=SYS.iconPos[a.id];
    if(!p||typeof p.x!=='number'||typeof p.y!=='number'){ p=sysIconDefault(a.id,i); SYS.iconPos[a.id]=p; }
    const x=Math.max(0,Math.min(cw-iw-4,p.x)), y=Math.max(0,Math.min(ch-ih-4,p.y));
    return '<div class="desk-icon gbt-icon" data-app="'+gbtEsc(a.id)+'" style="left:'+x+'px;top:'+y+'px">'+
      '<div class="di">'+gbtEsc(a.icon)+'</div><span>'+gbtEsc(a.name)+'</span></div>';
  }).join('');
  box.querySelectorAll('[data-app]').forEach(el=>{
    const id=el.dataset.app;
    let d=null;
    el.addEventListener('pointerdown',e=>{
      const r=el.getBoundingClientRect(), pr=box.getBoundingClientRect();
      d={x:e.clientX,y:e.clientY,l:parseFloat(el.style.left)||0,t:parseFloat(el.style.top)||0,moved:false,pr};
      try{ el.setPointerCapture(e.pointerId); }catch(_){}
    });
    el.addEventListener('pointermove',e=>{
      if(!d) return; const dx=e.clientX-d.x, dy=e.clientY-d.y;
      if(Math.abs(dx)+Math.abs(dy)<5) return;
      d.moved=true; el.classList.add('dragging');
      const iw2=+(GBT.cfg.icon||52), ih=iw2+26;
      el.style.left=Math.max(0,Math.min((d.pr.width||cw)-iw2-4,d.l+dx))+'px';
      el.style.top=Math.max(0,Math.min((d.pr.height||ch)-ih-4,d.t+dy))+'px';
    });
    const finish=e=>{
      if(!d) return; const moved=d.moved; d=null; el.classList.remove('dragging');
      let x=parseFloat(el.style.left)||0, y=parseFloat(el.style.top)||0;
      if(moved){
        if(GBT.cfg.iconGrid!==false){ const col=iw+16, row=iw+34;
          x=Math.round((x-14)/col)*col+14; y=Math.round((y-10)/row)*row+10; }
        const iw2=iw, ih=iw+26;
        x=Math.max(0,Math.min(cw-iw2-4,x)); y=Math.max(0,Math.min(ch-ih-4,y));
        el.style.left=x+'px'; el.style.top=y+'px';
        SYS.iconPos[id]={x,y}; sysIconSave();
      }
    };
    el.addEventListener('pointerup',e=>{ finish(e); if(!e.target.closest('button')){
      if(!el.dataset.justDragged){ openWin(id); } else delete el.dataset.justDragged; } });
    el.addEventListener('pointercancel',finish);
    el.onclick=e=>{ if(el.dataset.justDragged){ e.preventDefault(); delete el.dataset.justDragged; } };
    /* 拖动过的这一次不算点击打开 */
    el.addEventListener('pointermove',e=>{ if(d&&d.moved) el.dataset.justDragged='1'; });
    el.addEventListener('pointerdown',()=>{ delete el.dataset.justDragged; },true);
    el.oncontextmenu=e=>{ e.preventDefault(); e.stopPropagation();
      const a=gbtApp(id);
      if(a){ if(confirm('卸载 '+a.name+'？')) gbtUninstall(id); }
      else sysIconMenu(e.clientX,e.clientY);
    };
  });
};
function sysIconMenu(x,y){
  let m=$('gbtMenu'); if(!m){ m=document.createElement('div'); m.id='gbtMenu'; m.className='gbt-menu'; $('desk').appendChild(m); }
  m.style.left=Math.min(x,window.innerWidth-190)+'px'; m.style.top=Math.min(y,window.innerHeight-280)+'px';
  m.innerHTML='<button data-g="sort">⊞ 自动排列图标</button><button data-g="wall">🖼 换壁纸</button>'+
    '<button data-g="uiedit">🎛 UI 编辑器</button><button data-g="maker">✚ 创建功能</button>'+
    '<button data-g="term">›_ 指令终端</button><button data-g="flash">⚡ 系统模板</button>'+
    '<button data-g="control">⚙ 控制面板</button><button data-g="export">⬇ 导出系统包</button>';
  m.classList.add('show');
  m.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{ m.classList.remove('show');
    const g=b.dataset.g;
    if(g==='sort'){ SYS.iconPos={}; sysIconSave(); renderDeskIcons(); toast('图标已自动排列'); }
    else if(g==='wall'){ const ks=Object.keys(GBT_PRESETS); gbtCmd('ui wallpaper '+ks[Math.floor(Math.random()*ks.length)]); }
    else if(g==='export') gbtCmd('rom 我的系统');
    else openWin(g);
  });
  setTimeout(()=>document.addEventListener('click',()=>m.classList.remove('show'),{once:true}),30);
}
/* ---------- 开始菜单（Windows 式：搜索 / 固定 / 推荐 / 用户与电源） ---------- */
renderStartMenu=function(rec){
  const box=$('deskStartMenu'); if(!box) return;
  const apps=gbtAllApps(), pinned=(GBT.cfg.dock||[]).filter(k=>k!=='drawer'&&k!=='clock'&&gbtAppMeta(k)).map(k=>({id:k,meta:gbtAppMeta(k)}));
  const recent=(SYS.recent||[]).slice(0,6);
  box.innerHTML='<div class="sm-search">🔍 <input id="ssIn" placeholder="搜索应用、文件、系统模板"></div>'+
    '<div id="ssOut" style="display:none"></div>'+
    '<div class="sm-body"><div class="sm-h"><b>'+(rec?'最近任务':'已固定')+'</b><span>'+apps.length+' 个应用 · '+(GBT.rom?gbtEsc(GBT.rom.name):'GPT ALL OS')+'</span></div>'+
    '<div class="gd-grid" id="gdGrid">'+(rec
      ?Object.keys(DESK.wins||{}).map(id=>{const a=gbtAppMeta(id);return a?'<button data-app="'+gbtEsc(id)+'"><i>'+gbtEsc(a.icon)+'</i>'+gbtEsc(a.name)+'<small>运行中</small></button>':'';}).join('')||'<div class="gd-empty">还没有打开过应用</div>'
      :apps.map(a=>'<button data-app="'+gbtEsc(a.id)+'"><i>'+gbtEsc(a.icon)+'</i>'+gbtEsc(a.name)+(a.sys?'':'<small>安装包 v'+gbtEsc(a.version)+'</small>')+'</button>').join(''))+'</div>'+
    (rec?'':'<div class="sm-h"><b>推荐 / 最近</b></div><div class="sm-rec">'+
      (recent.length?recent.map(r=>'<button data-app="'+gbtEsc(r)+'">'+gbtEsc((gbtAppMeta(r)||{}).icon||'▦')+' '+gbtEsc((gbtAppMeta(r)||{}).name||r)+'<small>最近打开</small></button>').join(''):
        '<span class="gbt-hint">打开应用后会出现在这里</span>')+'</div>')+'</div>'+
    '<div class="gd-foot"><button id="gdSearch2">🔍 搜索</button><button id="gdStore">⬇ 下载中心</button>'+
    '<button id="gdUi">🎛 UI 编辑器</button><button id="gdTask">▤ 任务管理器</button>'+
    '<button id="gdPower">⏻ 电源</button><button id="gdFloat">— 浮窗</button><button id="gdExit">× 退出</button></div>';
  const close=()=>box.classList.remove('show');
  box.querySelectorAll('#gdGrid [data-app],.sm-rec [data-app]').forEach(b=>b.onclick=()=>{
    SYS.recent=[b.dataset.app].concat((SYS.recent||[]).filter(x=>x!==b.dataset.app)).slice(0,10);
    openWin(b.dataset.app); close();
  });
  $('ssIn').oninput=e=>{ const out=$('ssOut'); const q=e.target.value.trim();
    out.style.display=q?'block':'none'; box.querySelector('.sm-body').style.display=q?'none':'block';
    if(q){ out.innerHTML=sysSearchHtml(q); sysBindSearch(out); } };
  $('gdSearch2').onclick=()=>{ close(); openWin('search'); };
  $('gdStore').onclick=()=>{ openWin('store'); close(); };
  $('gdUi').onclick=()=>{ openWin('uiedit'); close(); };
  $('gdTask').onclick=()=>{ openWin('taskmgr'); close(); };
  $('gdPower').onclick=()=>{ close(); sysPowerMenu(); };
  $('gdFloat').onclick=()=>{ close(); minimizeDesk(); };
  $('gdExit').onclick=()=>{ close(); closeDesk(); };
};
function sysPowerMenu(){
  let m=$('gbtMenu'); if(!m) return;
  m.style.left='60%'; m.style.top='70%';
  m.innerHTML='<button data-p="lock">🔒 锁屏</button><button data-p="reboot">↻ 重启系统</button>'+
    '<button data-p="off">⏻ 关机</button><button data-p="exit">× 退出到网页</button>';
  m.classList.add('show');
  m.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{ m.classList.remove('show'); const p=b.dataset.p;
    if(p==='lock') sysLock();
    else if(p==='reboot'){ vmPower(false); vmPower(true); openDesktop('gbtallui'); toast('系统已重启'); }
    else if(p==='off'){ vmPower(false); closeOv('desktopOverlay'); $('floatDock').classList.remove('show'); toast('已关机，进度已保存'); }
    else closeDesk();
  });
}
setInterval(()=>{ const d=new Date(), t=d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  const c=$('sysTrayClock'); if(c) c.textContent=t;
  const b=document.querySelector('.gbt-tb-clock'); if(b) b.textContent=t;
  const g=$('gbtClock'); if(g) g.textContent=t; },30000);

/* ---------- 系统自带应用：任务管理器 / 控制面板 / 通知 / 系统信息等 ---------- */
const SYS_WIN={
 taskmgr(b){
  const draw=()=>{
    const ids=Object.keys(DESK.wins||{}).filter(id=>WIN_APPS[id]);
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>▤ 任务管理器</b>'+
      '<div class="sm-stats"><div><b>'+ids.length+'</b><span>运行进程</span></div><div><b>'+GBT.apps.length+'</b><span>已装应用</span></div>'+
      '<div><b>'+Object.keys(DESK.wins||{}).length+'</b><span>窗口</span></div><div><b>'+(DESK.boots||0)+'</b><span>开机次数</span></div></div>'+
      '<div class="gbt-hint">进程就是当前真实打开的窗口；「结束任务」会真的关掉它。CPU / 内存为估算值，仅供查看。</div></div>'+
      '<div class="gbt-sec"><b>进程</b><div class="tm-list">'+
      (ids.length?ids.map(id=>{ const a=WIN_APPS[id], s=DESK.wins[id]||{}, el=$('dw_'+id);
        return '<div class="tm-row"><span>'+gbtEsc(a.icon)+'</span><b>'+gbtEsc(a.name)+'</b>'+
          '<small>'+(s.max?'最大化':(s.snap?'贴靠 '+s.snap:(s.min?'已最小化':'运行中')))+'</small>'+
          '<small>'+(el?'占用窗口':'后台')+'</small>'+
          '<button data-ts="'+gbtEsc(id)+'">切换至</button><button data-tk="'+gbtEsc(id)+'">结束任务</button></div>'; }).join(''):
        '<div class="gbt-empty">当前没有运行中的进程</div>')+'</div></div>'+
      '<div class="gbt-sec"><b>运行新任务</b><div class="gbt-row"><select id="tmNew">'+
        gbtAllApps().map(a=>'<option value="'+gbtEsc(a.id)+'">'+gbtEsc(a.icon)+' '+gbtEsc(a.name)+'</option>').join('')+
        '</select><button id="tmRun" class="gp">▶ 运行</button><button id="tmAll">结束全部</button><button id="tmRef">⟳ 刷新</button></div>'+
      '<div class="gbt-hint">快捷键：Ctrl+Shift+Esc 打开任务管理器 · Alt+Tab 切换窗口 · F11 最大化 · Ctrl+Esc 开始菜单</div></div></div>';
    b.querySelectorAll('[data-ts]').forEach(x=>x.onclick=()=>{ sysRestore(x.dataset.ts); });
    b.querySelectorAll('[data-tk]').forEach(x=>x.onclick=()=>{ sysCloseWin($('dw_'+x.dataset.tk),x.dataset.tk); sysNotify('结束任务',WIN_APPS[x.dataset.tk].name); draw(); });
    $('tmRun').onclick=()=>{ openWin($('tmNew').value); setTimeout(draw,200); };
    $('tmAll').onclick=()=>{ Object.keys(DESK.wins||{}).forEach(id=>sysCloseWin($('dw_'+id),id)); draw(); };
    $('tmRef').onclick=draw;
  }; draw();
 },
 control(b){
  const c=GBT.cfg;
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🎨 个性化</b><div class="gbt-row">'+
    '<span>主题色</span><input type="color" id="cpAccent" value="'+gbtEsc(c.accent)+'">'+
    '<span>壁纸</span><select id="cpWall">'+Object.keys(GBT_PRESETS).map(k=>'<option value="'+k+'" '+(c.wall===GBT_PRESETS[k].wall?'selected':'')+'>'+GBT_PRESETS[k].name+'</option>').join('')+'</select>'+
    '<span>圆角</span><input type="range" id="cpRadius" min="0" max="40" value="'+c.radius+'">'+
    '<span>图标</span><input type="range" id="cpIcon" min="30" max="90" value="'+c.icon+'"></div>'+
    '<div class="gbt-row"><label><input type="checkbox" id="cpDark" '+(c.dark?'checked':'')+'> 深色窗口</label>'+
    '<label><input type="checkbox" id="cpStatus" '+(c.status?'checked':'')+'> 显示状态栏</label>'+
    '<label><input type="checkbox" id="cpGrid" '+(c.iconGrid!==false?'checked':'')+'> 图标网格吸附</label></div></div>'+
    '<div class="gbt-sec"><b>▤ 任务栏与桌面</b><div class="gbt-row"><span>容量</span><input type="range" id="cpCap" min="4" max="30" value="'+(c.dockCap||16)+'"><span id="cpCapV">'+(c.dockCap||16)+'</span> 项'+
    '<span>位置</span><select id="cpBar">'+['bottom','top','left','right'].map(k=>'<option value="'+k+'" '+(c.bar===k?'selected':'')+'>'+({bottom:'底部',top:'顶部',left:'左侧',right:'右侧'}[k])+'</option>').join('')+'</select></div>'+
    '<div class="gbt-row"><label><input type="checkbox" id="cpRun" '+(c.showRunning!==false?'checked':'')+'> 显示运行中窗口</label>'+
    '<button id="cpSort">⊞ 自动排列图标</button><button id="cpDock">↔ Dock 排序在设置里</button></div>'+
    '<div class="gbt-hint">任务栏装不下的项目可以左右滑动、滚轮横滑或点 ‹ ›；容量滑块能直接增加可固定项目数。</div></div>'+
    '<div class="gbt-sec"><b>📦 应用管理</b><div class="tm-list">'+
      (GBT.apps.length?GBT.apps.map(a=>'<div class="tm-row"><span>'+gbtEsc(a.icon)+'</span><b>'+gbtEsc(a.name)+'</b>'+
        '<small>v'+gbtEsc(a.version)+' · '+gbtEsc(a.from||'')+'</small><button data-cpopen="'+gbtEsc(a.id)+'">打开</button>'+
        '<button data-cpdel="'+gbtEsc(a.id)+'">卸载</button></div>').join(''):'<div class="gbt-empty">还没有安装应用包</div>')+'</div></div>'+
    '<div class="gbt-sec"><b>ⓘ 关于</b><div class="gbt-hint">'+(GBT.rom?gbtEsc(GBT.rom.name)+' v'+gbtEsc(GBT.rom.version):'GPT ALL OS 原始系统')+
      ' · 皮肤 '+gbtEsc(c.skin||'gbtallui')+' · 安卓式框架 · <button id="cpInfo">查看系统信息</button> <button id="cpFlash">⚡ 换系统模板</button></div></div></div>';
  const upd=(k,v)=>{ c[k]=v; gbtSaveCfg(); gbtApplyUI(); };
  $('cpAccent').oninput=e=>upd('accent',e.target.value);
  $('cpRadius').oninput=e=>upd('radius',+e.target.value);
  $('cpIcon').oninput=e=>upd('icon',+e.target.value);
  $('cpWall').onchange=e=>{ upd('wall',GBT_PRESETS[e.target.value].wall); upd('accent',GBT_PRESETS[e.target.value].accent); };
  $('cpDark').onchange=e=>upd('dark',e.target.checked);
  $('cpStatus').onchange=e=>upd('status',e.target.checked);
  $('cpGrid').onchange=e=>upd('iconGrid',e.target.checked);
  $('cpBar').onchange=e=>upd('bar',e.target.value);
  $('cpCap').oninput=e=>{ $('cpCapV').textContent=e.target.value; upd('dockCap',+e.target.value); };
  $('cpRun').onchange=e=>upd('showRunning',e.target.checked);
  $('cpSort').onclick=()=>{ SYS.iconPos={}; sysIconSave(); renderDeskIcons(); toast('图标已自动排列'); };
  $('cpDock').onclick=()=>openWin('uiedit');
  $('cpInfo').onclick=()=>openWin('sysinfo');
  $('cpFlash').onclick=()=>openWin('flash');
  b.querySelectorAll('[data-cpopen]').forEach(x=>x.onclick=()=>openWin(x.dataset.cpopen));
  b.querySelectorAll('[data-cpdel]').forEach(x=>x.onclick=()=>{ gbtUninstall(x.dataset.cpdel); renderWinBody(b.closest('.dwin'),'control'); });
 },
 sysinfo(b){
  const used=JSON.stringify([GBT.cfg,GBT.apps,SYS.iconPos]).length;
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>ⓘ 系统信息</b><div class="si-grid">'+
    [['系统',GBT.rom?GBT.rom.name:'GPT ALL OS 原始系统'],['版本',GBT.rom?GBT.rom.version:'1.0'],
     ['框架','安卓式框架 · 网页操作系统内核'],['皮肤',GBT.cfg.skin||'gbtallui'],
     ['已装应用',GBT.apps.length+' 个'],['系统应用',Object.keys(GBT_SYS).length+' 个'],
     ['导入文件',GBT.files.length+' 个'],['运行中窗口',Object.keys(DESK.wins||{}).length+' 个'],
     ['开机次数',(DESK.boots||0)+' 次'],['配置占用',(used/1024).toFixed(1)+' KB'],
     ['系统模板',(GBT.roms||[]).length+' 套'],['通知',SYS.notes.length+' 条']]
    .map(x=>'<div><small>'+gbtEsc(x[0])+'</small><b>'+gbtEsc(String(x[1]))+'</b></div>').join('')+'</div></div>'+
    '<div class="gbt-sec"><b>⌨ 系统快捷键</b><div class="gbt-hint">'+
    ['Alt+Tab 切换窗口','Ctrl+Shift+Esc 任务管理器','Ctrl+Esc / ⊞ 开始菜单','F11 最大化 / 还原',
     'Ctrl+Alt+T 终端','Ctrl+Shift+N 通知中心','Esc 关菜单并最小化当前窗口','双击标题栏 最大化 / 还原',
     '拖窗口到左 / 右边缘 半屏贴靠','桌面右键 系统菜单'].join(' · ')+'</div></div>'+
    '<div class="gbt-sec"><b>🌐 运行环境</b><div class="gbt-hint">'+gbtEsc(navigator.userAgent.slice(0,160))+'</div>'+
    '<div class="gbt-hint">这台系统运行在浏览器里：窗口管理、任务栏、桌面、文件、应用、通知、剪贴板、设置持久化都是真实的系统服务；'+
    '不需要也不加载任何厂商系统镜像。</div></div></div>';
 },
 notify(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🔔 通知中心</b><div class="gbt-row">'+
    '<button id="snAdd" class="gp">+ 发一条测试通知</button><button id="snClr">清空</button><button id="snOpen">打开侧边通知面板</button></div>'+
    '<div id="snList" class="sn-list"></div></div></div>';
  const draw=()=>{ const box=$('snList'); if(!box) return;
    box.innerHTML=SYS.notes.length?SYS.notes.map(x=>'<div class="sn-item"><b>'+gbtEsc(x.title)+'</b><small>'+gbtEsc(x.body)+' · '+new Date(x.at).toLocaleString('zh-CN')+'</small></div>').join(''):
      '<div class="gbt-empty">暂无通知</div>'; };
  $('snAdd').onclick=()=>{ sysNotify('测试通知','这是来自系统的真实通知 · '+new Date().toLocaleTimeString('zh-CN')); draw(); };
  $('snClr').onclick=()=>{ SYS.notes=[]; draw(); const t=$('sysTrayNoti'); if(t) t.textContent=''; };
  $('snOpen').onclick=()=>sysNotifyCenter(); draw();
 },
 clip(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>📋 剪贴板历史</b><div class="gbt-row">'+
    '<input id="clIn" placeholder="写入剪贴板内容" style="flex:1"><button id="clAdd" class="gp">复制 / 添加</button><button id="clClr">清空</button></div>'+
    '<div class="gbt-hint">在页面里选中文字按 Ctrl+C 也会自动记录；应用也能通过系统桥写入剪贴板。</div>'+
    '<div id="clList"></div></div></div>';
  const draw=()=>{ const box=$('clList'); if(!box) return;
    box.innerHTML=SYS.clip.length?SYS.clip.map((x,i)=>'<div class="gbt-frow"><b>'+gbtEsc(x.text.slice(0,60))+'</b>'+
      '<small>'+new Date(x.at).toLocaleTimeString('zh-CN')+'</small><button data-cl="'+i+'">复制</button></div>').join(''):
      '<div class="gbt-empty">剪贴板是空的</div>';
    box.querySelectorAll('[data-cl]').forEach(y=>y.onclick=()=>{ const t=SYS.clip[+y.dataset.cl].text;
      if(navigator.clipboard) navigator.clipboard.writeText(t).catch(()=>{}); toast('已复制'); }); };
  $('clAdd').onclick=()=>{ const t=$('clIn').value.trim(); if(!t) return;
    sysClipAdd(t); if(navigator.clipboard) navigator.clipboard.writeText(t).catch(()=>{}); $('clIn').value=''; draw(); toast('已复制并记入历史'); };
  $('clClr').onclick=()=>{ SYS.clip=[]; draw(); }; draw();
 },
 recycle(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🗑 回收站</b><div class="gbt-row"><button id="rcClr">清空回收站</button></div>'+
    '<div class="gbt-hint">关闭窗口、卸载应用会先到这里；可「还原」重新打开。</div><div id="rcList"></div></div></div>';
  const draw=()=>{ const box=$('rcList'); if(!box) return;
    box.innerHTML=SYS.closed.length?SYS.closed.map((x,i)=>'<div class="gbt-frow"><span>'+gbtEsc(x.icon)+'</span><b>'+gbtEsc(x.name)+'</b>'+
      '<small>'+new Date(x.at).toLocaleString('zh-CN')+'</small><button data-rc="'+i+'">还原</button></div>').join(''):
      '<div class="gbt-empty">回收站是空的</div>';
    box.querySelectorAll('[data-rc]').forEach(y=>y.onclick=()=>{ const x=SYS.closed.splice(+y.dataset.rc,1)[0];
      if(x) sysRestore(x.id); draw(); }); };
  $('rcClr').onclick=()=>{ SYS.closed=[]; draw(); }; draw();
 },
 search(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🔍 全局搜索</b>'+
    '<div class="gbt-row"><input id="seIn" placeholder="搜应用、导入的文件、系统模板" style="flex:1"><button id="seGo" class="gp">搜索</button></div>'+
    '<div id="seOut"></div></div></div>';
  const go=()=>{ const o=$('seOut'); o.innerHTML=sysSearchHtml($('seIn').value.trim()); sysBindSearch(o); };
  $('seGo').onclick=go; $('seIn').oninput=go; $('seIn').onkeydown=e=>{ if(e.key==='Enter') go(); }; go();
 },
 arrange(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>▦ 窗口排列</b>'+
    '<div class="gb-feats">'+[['cascade','▤ 层叠','窗口像卡片一样叠起来'],['grid','⊞ 平铺','所有窗口平分桌面'],
      ['min','— 全部最小化','一键回到桌面'],['restore','▣ 全部还原','把最小化的窗口叫回来']]
      .map(x=>'<div class="gb-f" style="cursor:pointer" data-ar="'+x[0]+'"><b>'+x[1].slice(0,2)+'</b><span>'+x[1]+'</span><small>'+x[2]+'</small></div>').join('')+'</div>'+
    '<div class="gbt-hint">也可以把窗口拖到左 / 右边缘半屏贴靠，拖到顶部最大化，双击标题栏还原。</div>'+
    '<div class="gbt-row"><button id="arTask">▤ 任务管理器</button><button id="arTray">🔔 通知面板</button></div></div></div>';
  b.querySelectorAll('[data-ar]').forEach(x=>x.onclick=()=>{
    const k=x.dataset.ar;
    if(k==='restore') Object.keys(DESK.wins||{}).forEach(id=>sysRestore(id));
    else sysTile(k);
  });
  $('arTask').onclick=()=>openWin('taskmgr'); $('arTray').onclick=()=>sysNotifyCenter();
 },
 lock(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🔒 锁屏</b>'+
    '<div class="gbt-hint">锁屏后显示大时钟与当前系统名，点「解锁」回到桌面，窗口与进度不会丢。</div>'+
    '<div class="gbt-row"><button id="lkGo" class="gp">🔒 立即锁屏</button></div></div></div>';
  $('lkGo').onclick=()=>sysLock();
 },
 network(b){
  const draw=()=>{
    const i=netInfo(), on=netOn(), cur=NET_APS.find(a=>a.id===NET.ap)||NET_APS[0];
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>📶 网络连接</b>'+
      '<div class="net-hero '+(on&&i.online?'ok':'off')+'"><div class="nh-ico">'+(on?(i.online?'📶':'⚠️'):'🚫')+'</div>'+
      '<div><b>'+(on?(i.online?'已连接网络':'设备离线'):'网络已断开')+'</b>'+
      '<small>'+(on?gbtEsc(i.type)+' · '+gbtEsc(cur.name):'系统内所有联网请求已被拦截')+'</small></div></div>'+
      '<div class="gbt-row"><button id="nwToggle" class="gp">'+(on?'⏻ 断开网络':'⚡ 连接网络')+'</button>'+
      '<button id="nwTest">⟳ 测速全部网络</button><button id="nwRefresh">刷新状态</button></div>'+
      '<div class="gbt-hint">这个开关真实控制系统的联网请求：系统内浏览器、安装包下载、站内代理、AI 通道都会被拦截；设备本身是否在线由浏览器的 navigator.onLine 决定，不模拟。</div></div>'+
      '<div class="gbt-sec"><b>真实网络参数 · Network Information API</b><div class="tm-list">'+
      [['浏览器在线',i.online?'是':'否'],['连接类型',i.type],['有效类型',i.effective],['下行带宽',i.downlink],
       ['往返延迟',i.rtt],['省流量模式',i.saveData],['当前接入点',cur.name],
       ['真实电量',NET.battery?Math.round(NET.battery.level*100)+'%':'本机不支持 Battery API']]
      .map(x=>'<div class="tm-row"><b>'+gbtEsc(x[0])+'</b><small style="flex:1">'+gbtEsc(x[1])+'</small></div>').join('')+
      '</div></div>'+
      '<div class="gbt-sec"><b>可用网络 · 单独连接</b>'+NET_APS.map(a=>{
        const ms=NET.ping[a.id];
        return '<div class="net-ap'+(NET.ap===a.id?' on':'')+'"><span>'+(NET.ap===a.id?'●':'○')+'</span>'+
          '<div><b>'+gbtEsc(a.name)+'</b><small>'+gbtEsc(a.hint)+'</small></div>'+
          '<em>'+(Object.prototype.hasOwnProperty.call(NET.ping,a.id)?(ms==null?'不可用':ms+' ms'):'未测速')+'</em>'+
          '<button data-nw="'+gbtEsc(a.id)+'">'+(NET.ap===a.id?'已接入':'连接')+'</button></div>'; }).join('')+
      '<div class="gbt-hint">「连接」会把这个网络设成系统默认通道，并真实发起一次请求测量往返延迟。</div></div>'+
      '<div class="gbt-sec"><b>连接日志</b><div class="gbt-hint" style="font-family:monospace">'+
      (NET.log.slice(0,12).map(gbtEsc).join('<br>')||'暂无')+'</div></div></div>';
    $('nwToggle').onclick=()=>{ netToggle(!on); draw(); };
    $('nwRefresh').onclick=draw;
    $('nwTest').onclick=()=>{ $('nwTest').textContent='测速中…'; netTestAll().then(()=>{ if($('dw_network')) draw(); }); };
    b.querySelectorAll('[data-nw]').forEach(x=>x.onclick=async()=>{
      const a=netSetAp(x.dataset.nw); toast('已连接 '+a.name+'，正在测延迟…');
      try{ NET.ping[a.id]=await netPing(a); }catch(e){ NET.ping[a.id]=null; }
      netLog(a.name+' 延迟 '+(NET.ping[a.id]==null?'不可用':NET.ping[a.id]+'ms'));
      if($('dw_network')) draw(); });
  };
  draw();
  netTestAll().then(()=>{ if($('dw_network')) draw(); });
 },
 bluetooth(b){
  const draw=()=>{
    const sup=btSupported(), on=btOn(), live=BT.devices.filter(d=>d.connected).length;
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🅱 蓝牙</b>'+
      '<div class="net-hero '+(on&&live?'ok':(on?'idle':'off'))+'"><div class="nh-ico">'+(on?'🅱':'🚫')+'</div>'+
      '<div><b>'+(on?(live?'已连接 '+live+' 台设备':'蓝牙已打开 · 未连接设备'):'蓝牙已关闭')+'</b>'+
      '<small>'+(sup?'Web Bluetooth 可用 · 连接真实设备':'当前浏览器不支持 Web Bluetooth')+'</small></div></div>'+
      '<div class="gbt-row"><button id="btToggle" class="gp">'+(on?'⏻ 关闭蓝牙':'⚡ 打开蓝牙')+'</button>'+
      '<button id="btAdd"'+(on&&sup?' class="gp"':' disabled')+'>＋ 连接蓝牙设备</button>'+
      '<button id="btScan"'+(on&&sup?'':' disabled')+'>📡 扫描附近设备</button></div>'+
      '<div class="gbt-hint">连接时会弹出浏览器/系统的真实蓝牙设备选择器；连上后通过 GATT 读取真实服务和特征值（如电量）。'+
      '需 Chrome / Edge + HTTPS + 本机有蓝牙硬件；浏览器安全策略要求每次连接都由用户手动确认，不能后台自动重连。</div></div>'+
      '<div class="gbt-sec"><b>已配对 / 已连接设备</b><div class="tm-list">'+
      (BT.devices.length?BT.devices.map((d,i)=>'<div class="tm-row"><span>🅱</span><b>'+gbtEsc(d.name)+
        (d.connected?'':'（已断开）')+'</b><small>'+d.services.length+' 个服务'+(d.battery!=null?' · 电量 '+d.battery+'%':'')+'</small>'+
        '<button data-btbat="'+i+'"'+(d.connected?'':' disabled')+'>读电量</button>'+
        '<button data-btdis="'+i+'"'+(d.connected?'':' disabled')+'>断开</button></div>').join(''):
        '<div class="gbt-empty">还没有连接过蓝牙设备</div>')+'</div>'+
      (btHistory().length?'<div class="gbt-hint">历史设备：'+btHistory().slice(0,6).map(h=>gbtEsc(h.name)).join('、')+'</div>':'')+'</div>'+
      (BT.ads.length?'<div class="gbt-sec"><b>扫描到的附近设备</b><div class="tm-list">'+
        BT.ads.slice(0,12).map(a=>'<div class="tm-row"><span>📡</span><b>'+gbtEsc(a.name)+'</b><small>信号 '+gbtEsc(a.rssi)+' dBm</small></div>').join('')+
        '</div><div class="gbt-row"><button id="btStopScan">停止扫描</button></div></div>':'')+
      '<div class="gbt-sec"><b>蓝牙日志</b><div class="gbt-hint" style="font-family:monospace">'+
      (BT.log.slice(0,12).map(gbtEsc).join('<br>')||'暂无')+'</div></div></div>';
    $('btToggle').onclick=()=>{ btToggle(!on); draw(); };
    $('btAdd').onclick=async()=>{
      if(!sup){ toast('当前浏览器不支持 Web Bluetooth，请用 Chrome / Edge 打开本站'); return; }
      if(BT.busy) return; BT.busy=true; $('btAdd').textContent='等待设备选择器…';
      try{ const r=await btConnect(); toast('✓ 已连接 '+r.name); }
      catch(e){ toast('蓝牙连接：'+e.message); btLog('连接失败：'+e.message); }
      finally{ BT.busy=false; if($('dw_bluetooth')) draw(); }
    };
    $('btScan').onclick=async()=>{ try{ await btScan(); toast('正在扫描附近蓝牙设备…'); setTimeout(()=>{ if($('dw_bluetooth')) draw(); },1500); }
      catch(e){ toast(e.message); btLog('扫描：'+e.message); } };
    const stop=$('btStopScan'); if(stop) stop.onclick=()=>{ try{ BT.scan&&BT.scan.stop(); }catch(_){}
      BT.scan=null; BT.ads=[]; btLog('停止扫描'); draw(); };
    b.querySelectorAll('[data-btdis]').forEach(x=>x.onclick=()=>{ btDisconnect(BT.devices[+x.dataset.btdis]); draw(); });
    b.querySelectorAll('[data-btbat]').forEach(x=>x.onclick=async()=>{
      const d=BT.devices[+x.dataset.btbat];
      try{ const v=await btBattery(d); toast('✓ '+d.name+' 电量 '+v+'%'); }
      catch(e){ toast('读取失败：'+e.message); btLog('读电量失败：'+e.message); }
      if($('dw_bluetooth')) draw(); });
  };
  draw();
 },
 official(b){
  const r=GBT.rom||{}, name=gbtSysTitle(r), ver=r.version||'1.0';
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>Ⓥ 官方正版系统入口</b>'+
    '<div class="of-hero" style="--ofc:'+gbtEsc(r.accent||'#34d399')+'">'+
      '<div class="of-ico">'+(r.short||'◈')+'</div><div><b>'+gbtEsc(name)+'</b>'+
      '<small>'+gbtEsc(r.label||r.name||name)+(r.year?' · '+r.year:'')+(r.build?' · Build '+gbtEsc(r.build):'')+'</small></div></div>'+
    '<div class="gbt-hint">当前这台机子已刷入 '+gbtEsc(gbtSysTitle(r))+'。'+
    ' 桌面、任务栏、开始菜单、窗口、预装应用都是这个版本在跑。</div>'+
    (r.real?'<div class="gbt-row"><button id="ofOpen" class="gp">↗ 打开 ' +gbtEsc(r.realName||'厂商官方')+'</button>'+
      '<button id="ofIn">🌐 在系统内浏览器打开</button></div>'+
      '<div class="gbt-hint">'+gbtEsc(r.realDesc||'厂商官方渠道')+'</div>':
      '<div class="gbt-hint">当前是 GPT ALL OS 原始系统（自有系统，无厂商内核）。到「刷入系统」选一个机型和版本，一键刷机后这里会出现对应的官方正版入口。</div>')+
    '<div class="honest" style="margin-top:10px"><b>说明：</b>厂商正版内核（Windows NT / HarmonyOS 内核）需要官方授权、真机或官方云电脑，'+
    '网页不会加载或分发系统镜像；此处的官方入口是厂商自己的正版渠道，Windows 365 / Azure 虚拟桌面等可在浏览器里直接使用正版 Windows。</div></div>'+
    '<div class="gbt-sec"><b>版本信息</b><div class="tm-list">'+
      [['系统',r.name||name],['版本',ver],['内部版本',r.build||'—'],['发布年份',r.year||'—'],
       ['皮肤 / 内核标识',r.skinVer||GBT.cfg.skinVer||'gbtallui'],['刷入来源',r.from||'出厂'],
       ['已装应用',String(GBT.apps.length)+' 个']]
      .map(x=>'<div class="tm-row"><b>'+gbtEsc(x[0])+'</b><small style="flex:1">'+gbtEsc(x[1])+'</small></div>').join('')+
    '</div></div>'+
    '<div class="gbt-sec"><b>切换版本</b><div class="gbt-row"><button id="ofFlash" class="gp">⚡ 一键刷机 / 换历史版本</button>'+
    '<button id="ofInfo">ⓘ 系统信息</button></div></div></div>';
  if(r.real){
    $('ofOpen').onclick=()=>window.open(r.real,'_blank','noopener');
    $('ofIn').onclick=()=>{ GBT.webUrl=r.real; openWin('browser');
      const w=$('dw_browser'); if(w) renderWinBody(w,'browser'); };
  }
  $('ofFlash').onclick=()=>openWin('flash');
  $('ofInfo').onclick=()=>openWin('sysinfo');
 },
 /* ---------- 虚拟机新增系统功能：真实可运行的内核工具 ---------- */
 perf(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>📈 性能监视器</b>'+
   '<div class="sm-stats"><div><b id="pfF">—</b><span>画面帧率</span></div><div><b id="pfM">—</b><span>JS 堆 MB</span></div>'+
   '<div><b id="pfW">0</b><span>窗口</span></div><div><b id="pfU">—</b><span>运行时长</span></div></div>'+
   '<canvas id="pfC" style="width:100%;height:90px;background:#0f172a;border-radius:9px"></canvas>'+
   '<div class="gbt-hint">帧率来自 requestAnimationFrame，内存来自浏览器真实 performance API，窗口数来自桌面内核。</div></div></div>';
  const cv=$('pfC'),x=cv&&cv.getContext('2d'); if(cv){cv.width=560;cv.height=90;}
  let f=0,last=performance.now(),t0=Date.now(),h=[],iv=null;
  const draw=()=>{ const fps=Math.round(f*1000/(performance.now()-last)); f=0;last=performance.now();h.push(fps);if(h.length>60)h.shift();
   const m=performance.memory?(performance.memory.usedJSHeapSize/1048576).toFixed(1):'—';
   if($('pfF'))$('pfF').textContent=fps; if($('pfM'))$('pfM').textContent=m;
   if($('pfW'))$('pfW').textContent=Object.keys(DESK.wins||{}).length;
   const s=Math.floor((Date.now()-t0)/1000); if($('pfU'))$('pfU').textContent=Math.floor(s/60)+'分'+(s%60)+'秒';
   if(x){x.clearRect(0,0,560,90);x.strokeStyle='#34d399';x.lineWidth=2;x.beginPath();h.forEach((v,i)=>{const px=i*560/60,py=90-Math.min(60,v)/60*85;i?x.lineTo(px,py):x.moveTo(px,py)});x.stroke();}
   if(!document.getElementById('pfC')){clearInterval(iv);return;} };
  const loop=()=>{f++;requestAnimationFrame(loop)}; requestAnimationFrame(loop); iv=setInterval(draw,1000); draw();
 },
 storage(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>💽 存储管理</b><div id="stTop" class="sm-stats"></div>'+
   '<div class="gbt-hint" id="stBar">正在读取浏览器存储配额…</div></div>'+
   '<div class="gbt-sec"><b>本机存储条目</b><div class="tm-list" id="stList"></div>'+
   '<div class="gbt-row"><button id="stBak" class="gp">💾 导出系统备份</button><button id="stRef">⟳ 刷新</button></div></div></div>';
  const draw=async()=>{
   let e={usage:0,quota:0}; try{ if(navigator.storage&&navigator.storage.estimate) e=await navigator.storage.estimate(); }catch(_){}
   const u=e.usage||0,q=e.quota||0,pct=q?Math.min(100,u/q*100):0;
   if($('stTop')) $('stTop').innerHTML='<div><b>'+(u/1048576).toFixed(1)+'</b><span>已用 MB</span></div>'+
     '<div><b>'+(q/1048576/1024).toFixed(2)+'</b><span>配额 GB</span></div><div><b>'+localStorage.length+'</b><span>存储键</span></div>';
   if($('stBar')) $('stBar').innerHTML='<div style="height:9px;background:#e2e8f0;border-radius:9px;overflow:hidden"><div style="height:100%;width:'+pct.toFixed(1)+'%;background:#0f766e"></div></div> 已用 '+pct.toFixed(2)+'% · 数据只存这台设备，不上传云端';
   const rows=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); rows.push([k,(localStorage.getItem(k)||'').length]); }
   rows.sort((a,c)=>c[1]-a[1]);
   if($('stList')) $('stList').innerHTML=rows.slice(0,14).map(r=>'<div class="tm-row"><span>▦</span><b>'+gbtEsc(r[0].slice(0,26))+'</b><small>'+(r[1]/1024).toFixed(1)+' KB</small></div>').join('')||'<div class="gbt-empty">暂无本地数据</div>';
  };
  if($('stRef'))$('stRef').onclick=draw; if($('stBak'))$('stBak').onclick=()=>{ openWin('backup'); toast('已打开备份与还原'); }; draw();
 },
 eventlog(b){
  const fmt=v=>typeof v==='string'?v:JSON.stringify(v);
  const draw=()=>{
   const rows=[].concat(
    (SYS.notes||[]).slice().reverse().map(x=>['通知',x.title||'系统',x.body||'']),
    (GBT.bootLog||[]).slice(-8).map(x=>['刷机/启动',fmt(x),'']),
    (NET.log||[]).slice(-6).map(x=>['网络',fmt(x),'']),
    (BT.log||[]).slice(-6).map(x=>['蓝牙',fmt(x),'']));
   b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>📜 事件日志</b>'+
    '<div class="gbt-row"><button id="elRef">⟳ 刷新</button><button id="elAdd">＋ 写一条日志</button><button id="elClr">清空通知</button></div>'+
    '<div class="tm-list">'+rows.map(r=>'<div class="tm-row"><span>▪</span><b>'+gbtEsc(r[0])+'</b><small>'+gbtEsc(String(r[1]).slice(0,70))+'</small><small>'+gbtEsc(String(r[2]).slice(0,40))+'</small></div>').join('')+
    (rows.length?'':'<div class="gbt-empty">暂无事件</div>')+'</div>'+
    '<div class="gbt-hint">日志来自通知中心、开机/刷机记录、网络与蓝牙的真实操作记录。</div></div></div>';
   if($('elRef'))$('elRef').onclick=draw;
   if($('elAdd'))$('elAdd').onclick=()=>{ sysNotify('事件日志','手动记录 · '+new Date().toLocaleTimeString('zh-CN')); draw(); };
   if($('elClr'))$('elClr').onclick=()=>{ SYS.notes=[]; sysTray(); draw(); };
  }; draw();
 },
 power(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🔋 电源与电池</b><div class="sm-stats" id="pwTop"><div><b>—</b><span>正在读取</span></div></div>'+
   '<div class="gbt-row"><button id="pwLock">🔒 立即锁屏</button><button id="pwDesk">🖥 显示桌面</button><button id="pwWake">☀ 保持屏幕常亮</button></div>'+
   '<div class="gbt-hint" id="pwHint">电池信息来自浏览器 Battery API；不支持的设备会显示为外接电源。</div></div></div>';
  const set=(items)=>{ if($('pwTop'))$('pwTop').innerHTML=items.map(x=>'<div><b>'+gbtEsc(String(x[0]))+'</b><span>'+gbtEsc(x[1])+'</span></div>').join(''); };
  const go=async()=>{ try{ if(!navigator.getBattery) throw 0; const a=await navigator.getBattery();
    const up=(a)=>set([[Math.round(a.level*100)+'%','剩余电量'],[a.charging?'充电中':'未充电','充电状态'],[a.chargingTime===Infinity?'—':Math.round(a.chargingTime/60)+' 分','充满还需'],[a.dischargingTime===Infinity?'—':Math.round(a.dischargingTime/60)+' 分','可用时长']]);
    up(a); ['levelchange','chargingchange'].forEach(e=>a.addEventListener(e,()=>up(a)));
   }catch(_){ set([['外接电源','电池状态'],['可用','系统供电'],[new Date().toLocaleTimeString('zh-CN'),'当前时间']]); }
  }; go();
  if($('pwLock'))$('pwLock').onclick=()=>sysLock();
  if($('pwDesk'))$('pwDesk').onclick=()=>{ document.querySelectorAll('.dwin').forEach(w=>w.classList.add('min')); Object.keys(DESK.wins||{}).forEach(id=>DESK.wins[id].min=true); saveDesk(); };
  if($('pwWake'))$('pwWake').onclick=async()=>{ try{ await navigator.wakeLock.request('screen'); toast('✓ 已申请屏幕常亮'); }catch(e){ toast('此浏览器不支持屏幕常亮'); } };
 },
 devices(b){
  const n=navigator,c=navigator.connection||{},s=screen;
  const rows=[['CPU 逻辑核心',n.hardwareConcurrency||'—'],['设备内存',(n.deviceMemory||'—')+' GB'],['屏幕',s.width+'×'+s.height+' @'+(window.devicePixelRatio||1)+'x'],
   ['色彩深度',s.colorDepth+' bit'],['触屏',('ontouchstart' in window)?'支持':'不支持'],['平台',n.platform||'—'],
   ['浏览器语言',(n.languages||[]).join(', ')],['网络类型',c.effectiveType||c.type||'未知'],['下行速率',(c.downlink||'—')+' Mbps'],
   ['Web 蓝牙',n.bluetooth?'可用':'不可用'],['Web USB',n.usb?'可用':'不可用'],['剪贴板',n.clipboard?'可用':'不可用']];
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🖥 设备管理器</b><div class="si-grid">'+
   rows.map(r=>'<div><b>'+gbtEsc(String(r[1]).slice(0,40))+'</b><span>'+gbtEsc(r[0])+'</span></div>').join('')+'</div>'+
   '<div class="gbt-row"><button id="dvBt">🅱 打开蓝牙</button><button id="dvNet">📶 打开网络</button><button id="dvInfo">ⓘ 系统信息</button></div>'+
   '<div class="gbt-hint">以上为本机浏览器真实上报的硬件与能力信息，不是模拟数据。</div></div></div>';
  if($('dvBt'))$('dvBt').onclick=()=>openWin('bluetooth'); if($('dvNet'))$('dvNet').onclick=()=>openWin('network'); if($('dvInfo'))$('dvInfo').onclick=()=>openWin('sysinfo');
 },
 backup(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>💾 备份与还原</b>'+
   '<div class="gbt-hint">把桌面配置、任务栏固定项、已装应用、图标位置与开机记录导出成一个 JSON 文件；还原时从本机文件读回，不经过云端。</div>'+
   '<div class="gbt-row"><button id="bkOut" class="gp">⬇ 导出系统备份</button><button id="bkIn">⬆ 从文件还原</button><input type="file" id="bkFile" accept="application/json,.json" style="display:none"></div>'+
   '<div class="o" id="bkOutText" style="font:12px ui-monospace,monospace;padding:8px;background:#fff;border-radius:8px">准备就绪</div></div></div>';
  const pack=()=>({type:'gbtallos-backup',version:1,at:new Date().toISOString(),cfg:GBT.cfg,apps:GBT.apps,iconPos:SYS.iconPos,bootLog:GBT.bootLog||[],rom:GBT.rom||null});
  if($('bkOut'))$('bkOut').onclick=()=>{ gbtDownload('GPT-ALL-OS-备份-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(pack(),null,2)); if($('bkOutText'))$('bkOutText').textContent='✓ 已导出 '+(GBT.apps||[]).length+' 个应用与桌面配置'; toast('备份已下载到本机'); };
  if($('bkIn'))$('bkIn').onclick=()=>$('bkFile').click();
  if($('bkFile'))$('bkFile').onchange=e=>{ const f=e.target.files&&e.target.files[0]; if(!f)return; const r=new FileReader();
   r.onload=()=>{ try{ const d=JSON.parse(r.result); if(d.type!=='gbtallos-backup') throw new Error('不是 GPT ALL OS 备份文件');
     GBT.cfg=Object.assign({},GBT.cfg,d.cfg||{}); if(Array.isArray(d.apps))GBT.apps=d.apps; if(d.iconPos)SYS.iconPos=d.iconPos;
     if(d.bootLog)GBT.bootLog=d.bootLog; if(d.rom)GBT.rom=d.rom;
     gbtSaveCfg(); gbtSaveApps(); sysIconSave(); gbtRegisterApps(); renderDeskIcons(); renderTaskbar(); gbtApplyUI();
     if($('bkOutText'))$('bkOutText').textContent='✓ 还原成功 · '+new Date().toLocaleString('zh-CN'); toast('✓ 系统配置已还原');
   }catch(err){ if($('bkOutText'))$('bkOutText').textContent='✗ '+err.message; toast('还原失败：'+err.message); } };
   r.readAsText(f); };
 },
 region(b){
  const o=Intl.DateTimeFormat().resolvedOptions(),d=new Date();
  const rows=[['区域设置',o.locale||'—'],['时区',o.timeZone||'—'],['日历',o.calendar||'—'],['数字体系',o.numberingSystem||'—'],
   ['本地时间',d.toLocaleTimeString('zh-CN')],['完整日期',d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})],
   ['货币格式',new Intl.NumberFormat(o.locale,{style:'currency',currency:'CNY'}).format(1234.5)],['UTC 偏移',-d.getTimezoneOffset()/60+' 小时']];
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🌏 区域与语言</b><div class="si-grid">'+
   rows.map(r=>'<div><b>'+gbtEsc(String(r[1]).slice(0,36))+'</b><span>'+gbtEsc(r[0])+'</span></div>').join('')+'</div>'+
   '<div class="gbt-hint">读取浏览器真实国际化设置；切换系统主题与字体请到控制面板。</div>'+
   '<div class="gbt-row"><button id="rgCp">⚙ 控制面板</button><button id="rgRef">⟳ 刷新</button></div></div></div>';
  if($('rgCp'))$('rgCp').onclick=()=>openWin('control'); if($('rgRef'))$('rgRef').onclick=()=>renderWinBody(b.closest('.dwin'),'region');
 },
 shortcuts(b){
  const L=[['Ctrl+Esc','开始菜单','start'],['Ctrl+Shift+Esc','任务管理器','taskmgr'],['Alt+Tab','切换窗口','taskview'],
   ['F11','最大化当前窗口','maxwin'],['Ctrl+K','全局搜索','search'],['Ctrl+Shift+N','通知中心','notify'],
   ['Esc','关闭菜单 / 浮窗','esc'],['Win+L','锁屏','lock']];
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>⌨ 快捷键与手势</b><div class="tm-list">'+
   L.map(x=>'<div class="tm-row"><span>⌨</span><b>'+gbtEsc(x[0])+'</b><small>'+gbtEsc(x[1])+'</small><button data-sk="'+x[2]+'">执行</button></div>').join('')+'</div>'+
   '<div class="gbt-hint">桌面还支持：拖窗口到左/右边缘半屏贴靠、拖到顶部最大化、双击标题栏还原、图标拖动与网格吸附、任务栏滚轮横滑。</div></div></div>';
  b.querySelectorAll('[data-sk]').forEach(x=>x.onclick=()=>{ const k=x.dataset.sk;
   if(k==='start') sysStartMenu&&sysStartMenu(); else if(k==='taskmgr')openWin('taskmgr');
   else if(k==='taskview')openWin('taskmgr'); else if(k==='maxwin'){ const id=SYS.lastFocus;if(id)sysMax($('dw_'+id),id); }
   else if(k==='search')openWin('search'); else if(k==='notify')sysNotifyCenter();
   else if(k==='lock')sysLock(); else if(k==='esc')sysEsc(); });
 },
 services(b){
  const draw=()=>{
   const L=[['系统网络',NET.conn!==false,'netToggle'],['蓝牙',!!BT.on,'btToggle'],['通知中心',SYS.notesEnabled!==false,'notifyT'],
    ['图标网格吸附',GBT.cfg.iconGrid!==false,'gridT'],['深色窗口',!!GBT.cfg.dark,'darkT'],['系统状态栏',!!GBT.cfg.status,'statusT']];
   b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🛠 系统服务</b><div class="tm-list">'+
    L.map(x=>'<div class="tm-row"><span>'+(x[1]?'●':'○')+'</span><b>'+gbtEsc(x[0])+'</b><small>'+(x[1]?'运行中':'已停止')+'</small><button data-sv="'+x[2]+'">'+(x[1]?'停止':'启动')+'</button></div>').join('')+'</div>'+
    '<div class="gbt-hint">服务开关会真实改变系统内核状态，并立即反映到界面与功能中心。</div></div></div>';
   b.querySelectorAll('[data-sv]').forEach(x=>x.onclick=()=>{ const k=x.dataset.sv;
    if(k==='netToggle')netToggle(NET.conn===false); else if(k==='btToggle')btToggle(!BT.on);
    else if(k==='notifyT')SYS.notesEnabled=SYS.notesEnabled===false;
    else if(k==='gridT'){GBT.cfg.iconGrid=GBT.cfg.iconGrid===false;gbtSaveCfg();}
    else if(k==='darkT'){GBT.cfg.dark=!GBT.cfg.dark;gbtSaveCfg();gbtApplyUI();}
    else if(k==='statusT'){GBT.cfg.status=!GBT.cfg.status;gbtSaveCfg();gbtApplyUI();}
    draw(); });
  }; draw();
 },
 vmtools(b){
  const L=[['flash','⚡ 一键刷机 / 历史版本'],['store','🛒 应用商店 / 下载中心'],['files','📁 文件管理器'],
   ['term','›_ 终端'],['appmgr','📦 应用管理'],['features','✨ 功能中心'],['control','⚙ 控制面板'],
   ['official','Ⓥ 官方正版系统'],['network','📶 网络连接'],['browser','🌐 Edge 真浏览器']];
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🧰 虚拟机工具箱</b><div class="gb-feats">'+
   L.map(x=>'<div class="gb-f" style="cursor:pointer" data-vt="'+x[0]+'"><span>'+gbtEsc(x[1])+'</span><small>点开即用</small></div>').join('')+'</div>'+
   '<div class="gbt-hint">把这台 GPT ALL OS 常用的系统能力集中到一个入口；点击后会打开对应的真实系统窗口。</div></div></div>';
  b.querySelectorAll('[data-vt]').forEach(x=>x.onclick=()=>openWin(x.dataset.vt));
 },

};
const _sysPrevWinBody=renderWinBody;
renderWinBody=function(el,id){
  if(SYS_WIN[id]){ const b=el.querySelector('.dw-body'); b.style.padding=''; return SYS_WIN[id](b,el); }
  return _sysPrevWinBody(el,id);
};
/* 把新增系统应用注册进抽屉 / 桌面栏候选，并让系统界面立即生效 */
gbtRegisterApps();
GBT.cfg.skin=GBT.cfg.skin||'gbtallui';
gbtSaveCfg();
if(typeof gbtApplyUI==='function'&&$('desk')) gbtApplyUI();
gbtLoadRoms().then(()=>{ if(typeof renderVMCenter==='function'&&$('vmOverlay')&&$('vmOverlay').classList.contains('show')) renderVMCenter(); });

/* ==========================================================
   Microsoft Edge · 真实浏览器（服务端 Chromium 串流 + CDP 驱动）
   画面来自 Xvfb 里的真实 Chromium，经 x11vnc → websockify → noVNC 同源串流；
   标签 / 地址栏 / 后退 / 前进 / 刷新 / 截图 / 输入全部走 CDP。
   ========================================================== */
const EDGE={tab:'',tabs:[],timer:null,mode:'vnc',frameTimer:null,ready:false};
function edgeShare(){ try{ return new URLSearchParams(location.search).get('sharecode')||'J5ARSIYNDK'; }catch(e){ return 'J5ARSIYNDK'; } }
function edgeOrigin(){ return /github\.io$/i.test(location.hostname)?'https://a067473a40711b7b9.app.workbuddy.host':''; }
function edgeApi(act,b){ return fetch('/api/edge/'+act,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(Object.assign({},b||{}))}).then(r=>r.json()).then(j=>{ if(!j.ok) throw new Error(j.error&&j.error.message||'Edge 指令失败'); return j; }); }
function edgeWsPath(){
  const q=edgeShare(); return 'novnc/websockify'+(q?'?sharecode='+encodeURIComponent(q):'');
}
function edgeTabs(box){
  const t=$('edgTabs'); if(!t) return;
  /* 5 秒轮询不该重绘没变化的标签条，否则会吞掉正在进行的点击 */
  const sig=EDGE.tab+'|'+EDGE.tabs.map(x=>x.id+':'+(x.title||'')+':'+(x.active?'1':'0')).join('|');
  if(t.dataset.sig===sig) return;
  t.dataset.sig=sig;
  t.innerHTML=EDGE.tabs.map(x=>'<button data-et="'+gbtEsc(x.id)+'" class="'+(x.id===EDGE.tab?'on':'')+'" title="'+gbtEsc(x.url)+'">'+
    '<span>'+gbtEsc((x.title||x.url||'新标签').slice(0,16))+'</span><i data-ec="'+gbtEsc(x.id)+'">×</i></button>').join('')+
    '<button id="edgNew" title="新建标签">＋</button>';
  t.querySelectorAll('[data-et]').forEach(b=>b.onclick=e=>{
    if(e.target.dataset.ec){ e.stopPropagation(); edgeApi('close',{targetId:e.target.dataset.ec}).then(edgeSync); return; }
    EDGE.tab=b.dataset.et; edgeApi('activate',{targetId:EDGE.tab}).then(edgeSync);
  });
  if($('edgNew')) $('edgNew').onclick=()=>edgeApi('new',{url:'https://cn.bing.com'}).then(j=>{ EDGE.tab=j.targetId; return edgeSync(); });
}
function edgeSync(){
  return edgeApi('tabs').then(j=>{ EDGE.tabs=j.tabs;
    /* 以服务端记录的「真正前台标签」为准，避免 UI 与 noVNC 画面不同步 */
    const act=EDGE.tabs.find(x=>x.active); if(act) EDGE.tab=act.id;
    else if(!EDGE.tabs.find(x=>x.id===EDGE.tab)) EDGE.tab=(EDGE.tabs[0]||{}).id||'';
    edgeTabs(); const cur=EDGE.tabs.find(x=>x.id===EDGE.tab), inp=$('edgUrl');
    if(inp&&cur&&document.activeElement!==inp) inp.value=cur.url||'';
    const f=$('edgFoot'); if(f) f.textContent='真实 Chromium · '+EDGE.tabs.length+' 个标签 · CDP 驱动 · '+
      (cur?gbtEsc(cur.title||''):'').slice(0,60);
    return j;
  }).catch(e=>{ const f=$('edgFoot'); if(f) f.textContent='Edge 内核未就绪：'+e.message; });
}
/* 截图流备用：WS 不通时用 CDP 截图 + 输入回传，依然是真实 Chromium 画面 */
function edgeFrameMode(b){
  EDGE.mode='frame'; const v=$('edgView');
  v.innerHTML='<img id="edgImg" style="width:100%;height:100%;object-fit:contain;background:#0f172a;display:block">'+
    '<div style="position:absolute;left:8px;top:8px;background:rgba(0,0,0,.65);color:#fff;font-size:10px;padding:3px 8px;border-radius:6px">CDP 截图流 · 真实 Chromium</div>';
  const img=$('edgImg');
  const tick=()=>edgeApi('frame',{targetId:EDGE.tab}).then(j=>{ if(img) img.src='data:image/jpeg;base64,'+j.jpeg; })
    .catch(()=>{}).then(()=>{ if(EDGE.mode==='frame') EDGE.frameTimer=setTimeout(tick,320); });
  tick();
  img.onclick=e=>{ const r=img.getBoundingClientRect(), sc=1280/r.width;
    edgeApi('input',{targetId:EDGE.tab,kind:'mouse',type:'mousePressed',x:(e.clientX-r.left)*sc,y:(e.clientY-r.top)*sc,button:'left',buttons:1,clickCount:1});
    edgeApi('input',{targetId:EDGE.tab,kind:'mouse',type:'mouseReleased',x:(e.clientX-r.left)*sc,y:(e.clientY-r.top)*sc,button:'left',buttons:0,clickCount:1}); };
  img.onwheel=e=>{ e.preventDefault(); const r=img.getBoundingClientRect(), sc=1280/r.width;
    edgeApi('input',{targetId:EDGE.tab,kind:'mouse',type:'mouseWheel',x:(e.clientX-r.left)*sc,y:(e.clientY-r.top)*sc,deltaX:0,deltaY:e.deltaY}); };
}
function edgeVncMode(){
  EDGE.mode='vnc'; if(EDGE.frameTimer){ clearTimeout(EDGE.frameTimer); EDGE.frameTimer=null; }
  const v=$('edgView');
  const q=edgeShare();
  v.innerHTML='<iframe id="edgFrame" title="Microsoft Edge 真实浏览器" '+
    'src="'+edgeOrigin()+'/novnc/vnc.html?autoconnect=true&resize=scale&show_dot_cursor=false'+(q?'&sharecode='+encodeURIComponent(q):'')+
    '&path='+encodeURIComponent(edgeWsPath())+'" '+
    'style="width:100%;height:100%;border:0;background:#0f172a"></iframe>';
}
function gbtEdgeWin(b,initialUrl){
  b.style.padding='0';
  b.innerHTML='<div class="edg-shell">'+
    '<div class="edg-tabs" id="edgTabs"></div>'+
    '<div class="edg-bar">'+
      '<button id="edgBack" title="后退">‹</button><button id="edgFwd" title="前进">›</button>'+
      '<button id="edgReload" title="刷新">⟳</button><button id="edgHome" title="主页">⌂</button>'+
      '<input id="edgUrl" placeholder="输入网址，真实 Chromium 打开（不受 X-Frame-Options 限制）">'+
      '<button id="edgGo" class="gp" title="转到">→</button><button id="edgApp" title="把当前网页装成系统应用">⬇</button>'+
      '<button id="edgDl" title="下载网页到本机文件">📥</button><button id="edgCn" title="国内视频站（YouTube 不可直连时用这里）">📺</button><button id="edgMode" title="切换串流方式">⇄</button>'+
      '<button id="edgRetry" title="重新连接服务端串流">⟳</button>'+
    '</div>'+
    '<div class="edg-cnmenu" id="edgCnMenu">'+
      '<b>国内视频站（可直接播放）</b>'+
      '<button data-cn="https://m.bilibili.com/">📺 哔哩哔哩（手机版）</button>'+
      '<button data-cn="https://v.qq.com/">🎬 腾讯视频</button>'+
      '<button data-cn="https://www.ixigua.com/">🍉 西瓜视频</button>'+
      '<button data-cn="https://www.douyin.com/">🎵 抖音</button>'+
      '<button data-cn="https://cn.bing.com/videos">🔎 必应视频</button>'+
    '</div>'+
    '<div class="edg-view" id="edgView"></div>'+
    '<div class="edg-foot" id="edgFoot">正在连接服务端真实 Chromium…</div></div>';
  const url=()=>{ const v=$('edgUrl').value.trim(); return v; };
  const go=()=>{ if(!url()) return; edgeApi('nav',{url:url(),targetId:EDGE.tab})
    .then(j=>{ EDGE.tab=j.targetId;
      $('edgFoot').textContent=(j.warn?'⚠ '+j.warn:'✓ 已由 CDP 导航到 '+j.url);
      if(j.warn) toast(j.warn);
      if(j.url&&$('edgUrl')) $('edgUrl').value=j.url;
      return edgeSync(); })
    .catch(e=>$('edgFoot').textContent='✗ '+e.message); };
  $('edgGo').onclick=go;
  $('edgUrl').onkeydown=e=>{ if(e.key==='Enter') go(); };
  $('edgBack').onclick=()=>edgeApi('back',{targetId:EDGE.tab}).then(edgeSync);
  $('edgFwd').onclick=()=>edgeApi('forward',{targetId:EDGE.tab}).then(edgeSync);
  $('edgReload').onclick=()=>edgeApi('reload',{targetId:EDGE.tab}).then(edgeSync);
  $('edgHome').onclick=()=>{ $('edgUrl').value='https://cn.bing.com/'; go(); };
  if($('edgCn')) $('edgCn').onclick=()=>{ const m=$('edgCnMenu'); if(m) m.classList.toggle('open'); };
  if($('edgCnMenu')) $('edgCnMenu').querySelectorAll('[data-cn]').forEach(x=>x.onclick=()=>{
    $('edgCnMenu').classList.remove('open');
    edgeApi('nav',{url:x.dataset.cn,targetId:EDGE.tab}).then(j=>{ EDGE.tab=j.targetId;
      if($('edgUrl')) $('edgUrl').value=j.url; if(j.warn) toast(j.warn); return edgeSync(); }).catch(e=>toast(e.message));
  });
  $('edgMode').onclick=()=>{ if(EDGE.mode==='vnc'){ edgeFrameMode(); toast('已切换到 CDP 截图流'); } else { edgeVncMode(); toast('已切换到 noVNC 串流'); } };
  $('edgApp').onclick=()=>{ const u=$('edgUrl').value.trim()||'https://cn.bing.com';
    $('edgFoot').textContent='正在把 '+u+' 装成系统应用…';
    gbtInstallFromUrl(u,'app').then(t=>$('edgFoot').textContent='✓ '+t)
      .catch(e=>$('edgFoot').textContent='✗ '+e.message); };
  $('edgDl').onclick=()=>{ const u=$('edgUrl').value.trim()||'https://cn.bing.com';
    gbtInstallFromUrl(u,'file').then(t=>$('edgFoot').textContent='✓ '+t)
      .catch(e=>$('edgFoot').textContent='✗ '+e.message); };
  const foot=$('edgFoot');
  const startEdge=()=>{
    if(foot) foot.textContent='正在启动服务端真实 Chromium 串流栈…';
    return edgeApi('start').then(j=>{
      if($('edgView')&&!$('edgFrame')) edgeVncMode();
      if(foot&&j.stack) foot.textContent='串流栈就绪 · Xvfb '+(j.stack.xvfb?'✓':'✗')+
        ' / Chromium '+(j.stack.chromium?'✓':'✗')+' / x11vnc '+(j.stack.x11vnc?'✓':'✗');
      return edgeApi('state');
    }).then(j=>{
      if(foot) foot.textContent='真实 Chromium '+j.tabs.length+' 个标签 · Xvfb '+(j.stack.xvfb?'✓':'✗')+
        ' / x11vnc '+(j.stack.x11vnc?'✓':'✗')+' / websockify '+(j.stack.websockify?'✓':'✗');
      EDGE.ready=true;
      if(initialUrl) return edgeApi('nav',{url:initialUrl,targetId:EDGE.tab});
    }).then(j=>{ if(j&&j.url&&$('edgUrl')) $('edgUrl').value=j.url; return edgeSync(); })
      .catch(e=>{ if(foot) foot.textContent='串流栈启动失败：'+e.message+'（点 ⟳ 重新连接）'; });
  };
  if($('edgRetry')) $('edgRetry').onclick=()=>{
    const f=$('edgFrame'); if(f) f.remove(); EDGE.ready=false;
    startEdge(); toast('正在重新连接真实 Chromium…');
  };
  startEdge();
  edgeSync();
  clearInterval(EDGE.timer); EDGE.timer=setInterval(()=>{ if($('edgTabs')) edgeSync(); },5000);
  /* noVNC 连不上：服务端自愈后重载一次，仍失败才降级到 CDP 截图流 */
  setTimeout(()=>{ const f=$('edgFrame'); if(!f||EDGE.mode!=='vnc') return;
    try{ const d=f.contentDocument, st=d&&d.querySelector('#noVNC_status');
      if(st&&/error|fail|未连接|disconnect/i.test(st.textContent||'')) {
        if(!EDGE.retried){ EDGE.retried=true; edgeApi('start').then(()=>{ if($('edgFrame')) edgeVncMode(); }).catch(()=>{});
          toast('串流未就绪，正在自动重连…'); setTimeout(()=>{ if(EDGE.mode==='vnc'&&!$('edgFrame')) edgeVncMode(); },4000); }
        else { edgeFrameMode(); toast('VNC 通道不可用，已切到 CDP 截图流（仍是真实 Chromium）'); }
      }
    }catch(_){}
  },8000);
}
/* 真实应用模式：隐藏浏览器标签栏/地址栏，只跑一个真实站点（YouTube / 哔哩哔哩） */
function gbtEdgeAppWin(b,app){
  b.style.padding='0';
  b.innerHTML='<div class="edg-shell edg-appmode">'+
    '<div class="edg-appbar" style="border-color:'+app.color+'">'+
      '<b>'+app.icon+' '+app.name+'</b><span class="edg-apptip">真实 Chromium · 应用模式</span>'+
      '<span class="edg-appacts">'+
        '<button id="edgBack" title="后退">‹</button>'+
        '<button id="edgReload" title="刷新">⟳</button>'+
        '<button id="edgHome" title="回到首页">⌂</button>'+
        '<button id="edgRetry" title="重新连接服务端串流">⟳ 重连</button>'+
      '</span>'+
    '</div>'+
    '<div class="edg-view" id="edgView"></div>'+
    '<div class="edg-foot" id="edgFoot">正在启动 '+app.name+'…</div></div>';
  const foot=()=>$('edgFoot');
  const home=()=>edgeApi('nav',{url:app.home,targetId:EDGE.tab,mobile:!!app.mobile});
  const sync=()=>edgeApi('tabs').then(j=>{ EDGE.tabs=j.tabs||[];
    const cur=(EDGE.tabs.find(x=>x.id===EDGE.tab)||EDGE.tabs.find(x=>x.active)||{});
    if(cur.id) EDGE.tab=cur.id;
    if(foot()) foot().textContent=app.name+' · '+(cur.title||app.home).slice(0,58)+(app.mobile?' · 移动版应用':'')+' · 真实 Chromium';
    return j;
  }).catch(e=>{ if(foot()) foot().textContent='✗ '+e.message; });
  if($('edgBack')) $('edgBack').onclick=()=>edgeApi('back',{targetId:EDGE.tab}).then(sync).catch(e=>toast(e.message));
  if($('edgReload')) $('edgReload').onclick=()=>edgeApi('reload',{targetId:EDGE.tab}).then(sync).catch(e=>toast(e.message));
  if($('edgHome')) $('edgHome').onclick=()=>home().then(sync).catch(e=>toast(e.message));
  /* noVNC 断线自愈：应用模式与 Edge 一样，检测画面状态 → 拉起串流栈 → 重载画面，仍失败降级 CDP 截图流 */
  const reconnect=(force)=>{
    if(Date.now()<(EDGE.retryAt||0)&&!force) return;
    EDGE.retryAt=Date.now()+6000;
    edgeApi('start').then(()=>{ if($('edgView')) edgeVncMode(); if(foot()) foot().textContent='已重新连接服务端 Chromium'; })
      .catch(e=>{ if(foot()) foot().textContent='重连失败：'+e.message; });
  };
  const checkConn=()=>{
    const f=$('edgFrame'); if(!f||EDGE.mode!=='vnc') return;
    try{ const d=f.contentDocument, st=d&&d.querySelector('#noVNC_status');
      if(st&&/error|fail|未连接|disconnect/i.test(st.textContent||'')){
        if(!EDGE.retried){ EDGE.retried=true; toast(app.name+' 串流断开，正在自动重连…'); reconnect(); }
        else { edgeFrameMode(); toast('VNC 通道不可用，已切到 CDP 截图流（仍是真实 Chromium）'); }
      }
    }catch(_){}
  };
  if($('edgRetry')) $('edgRetry').onclick=()=>{ EDGE.retried=false; reconnect(true); toast('正在重新连接 '+app.name+'…'); };
  edgeApi('start').then(()=>edgeApi('state')).then(j=>{
    if(foot()) foot().textContent='正在打开 '+app.name+'…';
    const ex=(j.tabs||[]).find(t=>(t.url||'').indexOf(app.home)===0);
    if(ex){ EDGE.tab=ex.id; return edgeApi('activate',{targetId:ex.id}).then(()=>edgeApi('nav',{url:app.home,targetId:ex.id,mobile:!!app.mobile})); }
    return edgeApi('new',{url:'about:blank'}).then(n=>{ EDGE.tab=n.targetId;
      return edgeApi('nav',{url:app.home,targetId:n.targetId,mobile:!!app.mobile}); });
  }).then(j=>{ if(j&&j.targetId) EDGE.tab=j.targetId;
    if($('edgView')&&!$('edgFrame')) edgeVncMode();
    if(foot()) foot().textContent=app.name+' 已启动，真实 Chromium 正在渲染…';
    /* 应用模式：全屏，隐藏 Chromium 原生标签栏和地址栏，只看到应用本身 */
    return edgeApi('window',{state:'fullscreen',targetId:EDGE.tab}).catch(()=>{}).then(sync);
  }).catch(e=>{ if(foot()) foot().textContent='启动失败：'+e.message; });
  setTimeout(checkConn,8000);
  clearInterval(EDGE.timer); EDGE.timer=setInterval(()=>{ if($('edgFoot')&&$('edgView')){ sync(); checkConn(); } },5000);
}
function gbtOpenEdgeApp(kind){
  const app=EDGE_APPS[kind]; if(!app) return;
  const ov=$('edgeOverlay'); if(!ov) return;
  closeOv('browserOverlay'); closeOv('moreOverlay'); openOv('edgeOverlay'); EDGE.retried=false;
  const t=$('edgeTitle'); if(t) t.textContent=app.icon+' '+app.name+' · 真实应用（Chromium 内运行）';
  const p=document.querySelector('.edge-panel'); if(p) p.classList.add('app');
  const c=$('edgeClose'); if(c) c.onclick=()=>closeOv('edgeOverlay');
  gbtEdgeAppWin($('edgeHost'),app);
}
/* 侧栏「浏览器」栏目：直接以 noVNC + CDP 方式运行真 Edge */
function gbtOpenEdgeOverlay(url){
  const ov=$('edgeOverlay'); if(!ov) return;
  closeOv('browserOverlay'); openOv('edgeOverlay'); EDGE.retried=false;
  const t=$('edgeTitle'); if(t) t.textContent='🌐 Microsoft Edge · 真浏览器';
  const p=document.querySelector('.edge-panel'); if(p) p.classList.remove('app');
  const c=$('edgeClose'); if(c) c.onclick=()=>closeOv('edgeOverlay');
  edgeApi('window',{state:'normal'}).catch(()=>{});
  gbtEdgeWin($('edgeHost'),url||'');
}
/* 系统内「浏览器」入口直接就是 Edge 真浏览器，不再用 iframe 直连第三方站点 */
GBT_SYS.browser={name:'Microsoft Edge',icon:'🌐'};
GBT_SYS.edge={name:'Microsoft Edge',icon:'🌐'};
WIN_APPS.browser=Object.assign({},WIN_APPS.browser||{},{name:'Microsoft Edge',icon:'🌐'});
const _edgePrevWinBody=renderWinBody;
renderWinBody=function(el,id){
  if(id==='browser'||id==='edge'){ const b=el.querySelector('.dw-body'); b.style.padding=''; return gbtEdgeWin(b); }
  return _edgePrevWinBody(el,id);
};
gbtRegisterApps();

/* ==========================================================
   功能中心：可枚举、可搜索、真实可运行的 100+ 功能
   ========================================================== */
const TL_CSS='html,body{height:100%;margin:0;font:13px system-ui,"PingFang SC",sans-serif;background:#f8fafc;color:#0f172a}'+
 'body{padding:14px;box-sizing:border-box}.tl{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}'+
 'input,textarea,select,button{font:inherit;border:1px solid #cbd5e1;border-radius:8px;padding:6px 9px;background:#fff;color:#0f172a}'+
 'button{cursor:pointer;background:#eef2f7}button:hover{background:#dbeafe}input{flex:1;min-width:70px}'+
 'textarea{width:100%;box-sizing:border-box;min-height:88px;font:12px ui-monospace,monospace}'+
 '.o{margin-top:10px;padding:10px;background:#fff;border:1px solid #e2e8f0;border-radius:9px;white-space:pre-wrap;word-break:break-all;font:12px ui-monospace,monospace;min-height:28px}'+
 '.big{font-size:24px;font-weight:700}.muted{color:#64748b;font-size:11px}';
const TOOLS=[];
function tool(id,name,icon,cat,h,j){ TOOLS.push({id:id,name:name,icon:icon,cat:cat,h:h,j:j}); }
tool('calc','计算器','🧮','小工具','<div class="tl"><input id="d" value="12*8+5"><button id="g">= 计算</button></div><div class="o big" id="o"></div><div class="tl">'+['7','8','9','/','4','5','6','*','1','2','3','-','0','.','(',')','+'].map(k=>'<button data-k="'+k+'">'+k+'</button>').join('')+'</div>',
 'var d=document.getElementById("d"),o=document.getElementById("o");function f(){try{o.textContent=Function("return ("+d.value+")")()}catch(e){o.textContent=e.message}}document.getElementById("g").onclick=f;document.querySelectorAll("[data-k]").forEach(b=>b.onclick=()=>{d.value+=b.dataset.k;f()});d.oninput=f;f();');
tool('stopwatch','秒表','⏱','小工具','<div class="o big" id="o">00:00.00</div><div class="tl"><button id="s">▶ 开始</button><button id="p">⏸</button><button id="r">↺</button><button id="l">记次</button></div><div class="o" id="ls"></div>',
 'var t=0,iv=null,st=0,o=document.getElementById("o");function v(){o.textContent=new Date(t).toISOString().slice(14,22)}document.getElementById("s").onclick=()=>{if(iv)return;st=Date.now()-t;iv=setInterval(()=>{t=Date.now()-st;v()},33)};document.getElementById("p").onclick=()=>{clearInterval(iv);iv=null};document.getElementById("r").onclick=()=>{t=0;v()};document.getElementById("l").onclick=()=>document.getElementById("ls").textContent+=o.textContent+"\\n";');
tool('timer','倒计时','⏳','小工具','<div class="tl"><input id="m" type="number" value="1" style="width:70px;flex:0 0 auto">分钟<button id="s">▶</button><button id="p">⏸</button></div><div class="o big" id="o">就绪</div>',
 'var l=0,iv=null,o=document.getElementById("o");function v(){o.textContent=l>0?"剩 "+Math.floor(l/60)+" 分 "+(l%60)+" 秒":"⏰ 时间到！"}document.getElementById("s").onclick=()=>{clearInterval(iv);l=(+document.getElementById("m").value||1)*60;v();iv=setInterval(()=>{l--;v();if(l<=0){clearInterval(iv);if(window.GBTSYS)GBTSYS.notify("倒计时","时间到！")}},1000)};document.getElementById("p").onclick=()=>clearInterval(iv);');
tool('random','随机数','🎲','小工具','<div class="tl">最小<input id="a" type="number" value="1" style="width:70px;flex:0 0 auto">最大<input id="b" type="number" value="100" style="width:70px;flex:0 0 auto"><button id="g">生成</button></div><div class="o big" id="o">—</div><div class="tl"><button id="c">抛硬币</button><button id="d">掷骰子</button></div>',
 'var o=document.getElementById("o");document.getElementById("g").onclick=()=>{var a=+document.getElementById("a").value,b=+document.getElementById("b").value;o.textContent=Math.floor(Math.random()*(b-a+1))+a};document.getElementById("c").onclick=()=>o.textContent=Math.random()<.5?"正面":"反面";document.getElementById("d").onclick=()=>o.textContent=(Math.floor(Math.random()*6)+1)+" 点";');
tool('password','密码生成','🔑','小工具','<div class="tl">长度<input id="n" type="number" value="16" style="width:70px;flex:0 0 auto"><button id="g">生成</button><button id="m">生成 5 个</button><button id="c">复制</button></div><div class="o big" id="o"></div>',
 'var c="abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*_-+=",o=document.getElementById("o");function g(){var n=+document.getElementById("n").value||16,r="";for(var i=0;i<n;i++)r+=c[Math.floor(Math.random()*c.length)];return r}document.getElementById("g").onclick=()=>o.textContent=g();document.getElementById("m").onclick=()=>o.textContent=Array.from({length:5},g).join("\\n");document.getElementById("c").onclick=()=>{if(window.GBTSYS)GBTSYS.clip(o.textContent)};document.getElementById("g").click();');
tool('unit','单位换算','📏','小工具','<div class="tl"><input id="v" type="number" value="1"><select id="t"><option value="a">公里→英里</option><option value="b">英里→公里</option><option value="c">千克→磅</option><option value="d">厘米→英寸</option><option value="e">摄氏→华氏</option><option value="f">平方米→平方英尺</option></select></div><div class="o big" id="o"></div>',
 'var f={a:x=>x*.621371,b:x=>x*1.609344,c:x=>x*2.204623,d:x=>x/2.54,e:x=>x*9/5+32,f:x=>x*10.7639};function go(){document.getElementById("o").textContent=f[document.getElementById("t").value](+document.getElementById("v").value||0).toFixed(4)}document.getElementById("v").oninput=go;document.getElementById("t").onchange=go;go();');
tool('color','颜色选择','🎨','小工具','<div class="tl"><input type="color" id="c" value="#7c3aed" style="width:56px;flex:0 0 auto;padding:2px"><button id="g">随机</button><button id="a">应用到系统主题</button></div><div class="o" id="o"></div>',
 'var c=document.getElementById("c"),o=document.getElementById("o");function v(x){var r=parseInt(x.slice(1,3),16),g=parseInt(x.slice(3,5),16),b=parseInt(x.slice(5,7),16);o.textContent=x+"  rgb("+r+","+g+","+b+")";o.style.background=x;o.style.color=(r*.3+g*.59+b*.11>140?"#000":"#fff")}c.oninput=()=>v(c.value);document.getElementById("g").onclick=()=>{c.value="#"+Math.floor(Math.random()*16777215).toString(16).padStart(6,"0");v(c.value)};document.getElementById("a").onclick=()=>{parent.postMessage({gbt:"sys",act:"cmd",text:"ui accent "+c.value},"*");o.textContent+="\\n已通知系统主题"};v(c.value);');
tool('textstat','文本统计','📊','小工具','<textarea id="t">GPT ALL OS 是一台真实可运行的网页系统。</textarea><div class="tl"><button id="g">统计</button><button id="c">清空</button></div><div class="o" id="o"></div>',
 'function go(){var s=document.getElementById("t").value;document.getElementById("o").textContent="字符 "+s.length+"\\n不含空白 "+s.replace(/\\s/g,"").length+"\\n词/字 "+(s.match(/[\\u4e00-\\u9fa5]|[a-zA-Z0-9]+/g)||[]).length+"\\n行数 "+s.split("\\n").length+"\\n字节 "+new Blob([s]).size}document.getElementById("t").oninput=go;document.getElementById("g").onclick=go;document.getElementById("c").onclick=()=>{document.getElementById("t").value="";go()};go();');
tool('base64','Base64 编解码','🔡','小工具','<textarea id="t">GPT ALL OS</textarea><div class="tl"><button id="e">编码</button><button id="d">解码</button></div><div class="o" id="o"></div>',
 'var t=document.getElementById("t"),o=document.getElementById("o");document.getElementById("e").onclick=()=>{try{o.textContent=btoa(unescape(encodeURIComponent(t.value)))}catch(e){o.textContent=e.message}};document.getElementById("d").onclick=()=>{try{o.textContent=decodeURIComponent(escape(atob(t.value.trim())))}catch(e){o.textContent="解码失败："+e.message}};');
tool('hash','SHA-256 哈希','#️⃣','小工具','<textarea id="t">hello</textarea><div class="tl"><button id="g">计算 SHA-256</button></div><div class="o" id="o"></div>',
 'document.getElementById("g").onclick=async()=>{var o=document.getElementById("o"),s=document.getElementById("t").value;try{var b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));o.textContent=Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("")}catch(e){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}o.textContent="降级 FNV："+(h>>>0).toString(16)}};');
tool('jsonfmt','JSON 格式化','{ }','小工具','<textarea id="t" style="min-height:130px">{"name":"GPT ALL OS","apps":120,"ok":true}</textarea><div class="tl"><button id="g">美化</button><button id="m">压缩</button><button id="v">校验</button></div><div class="o" id="o"></div>',
 'var t=document.getElementById("t"),o=document.getElementById("o");document.getElementById("g").onclick=()=>{try{o.textContent=JSON.stringify(JSON.parse(t.value),null,2)}catch(e){o.textContent="✗ "+e.message}};document.getElementById("m").onclick=()=>{try{o.textContent=JSON.stringify(JSON.parse(t.value))}catch(e){o.textContent="✗ "+e.message}};document.getElementById("v").onclick=()=>{try{JSON.parse(t.value);o.textContent="✓ 合法 JSON"}catch(e){o.textContent="✗ "+e.message}};');
tool('timestamp','时间戳','🕰','小工具','<div class="tl"><input id="n" type="number" placeholder="毫秒时间戳"><button id="g">转换</button><button id="o2">现在</button></div><div class="o" id="o"></div>',
 'function go(v){var d=new Date(v);document.getElementById("o").textContent="本地 "+d.toLocaleString("zh-CN")+"\\nISO "+d.toISOString()+"\\nUTC "+d.toUTCString()+"\\n毫秒 "+d.getTime()}document.getElementById("g").onclick=()=>go(+document.getElementById("n").value||Date.now());document.getElementById("o2").onclick=()=>{document.getElementById("n").value=Date.now();go(Date.now())};go(Date.now());');
tool('calendar','日历','📅','小工具','<div class="tl"><button id="p">‹ 上月</button><b id="h"></b><button id="n">下月 ›</button><button id="t">本月</button></div><div class="o" id="o"></div>',
 'var y=new Date().getFullYear(),m=new Date().getMonth();function go(){var f=new Date(y,m,1).getDay(),d=new Date(y,m+1,0).getDate(),s=y+" 年 "+(m+1)+" 月\\n日 一 二 三 四 五 六\\n",w=new Date();for(var i=0;i<f;i++)s+="   ";for(var k=1;k<=d;k++){s+=(w.getFullYear()===y&&w.getMonth()===m&&w.getDate()===k?"["+String(k).padStart(2)+"]":String(k).padStart(3))+" ";if((f+k)%7===0)s+="\\n"}document.getElementById("h").textContent=y+"-"+(m+1);document.getElementById("o").textContent=s}document.getElementById("p").onclick=()=>{m--;if(m<0){m=11;y--}go()};document.getElementById("n").onclick=()=>{m++;if(m>11){m=0;y++}go()};document.getElementById("t").onclick=()=>{y=new Date().getFullYear();m=new Date().getMonth();go()};go();');
tool('todo','待办清单','✅','小工具','<div class="tl"><input id="n" placeholder="新任务"><button id="a">＋ 添加</button><button id="c">清除已完成</button></div><div class="o" id="o"></div>',
 'var L=[],o=document.getElementById("o");function go(){o.innerHTML=L.map((x,i)=>"<div style=\'padding:4px;border-bottom:1px solid #eee\'><button data-d=\'"+i+"\'>"+(x.d?"☑":"☐")+"</button> <span style=\'"+(x.d?"text-decoration:line-through;color:#94a3b8":"")+"\'>"+x.t+"</span><button data-x=\'"+i+"\' style=\'float:right\'>×</button></div>").join("")||"<div class=\'muted\'>暂无任务</div>";o.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{L[+b.dataset.d].d=!L[+b.dataset.d].d;go()});o.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>{L.splice(+b.dataset.x,1);go()})}document.getElementById("a").onclick=()=>{var n=document.getElementById("n");if(n.value.trim()){L.push({t:n.value.trim(),d:false});n.value="";go()}};document.getElementById("c").onclick=()=>{L=L.filter(x=>!x.d);go()};document.getElementById("n").onkeydown=e=>{if(e.key==="Enter")document.getElementById("a").click()};go();');
tool('paint','画板','🖌','小工具','<div class="tl"><input type="color" id="c" value="#7c3aed" style="width:50px;flex:0 0 auto;padding:2px"><input type="range" id="w" min="1" max="30" value="5" style="width:90px;flex:0 0 auto"><button id="cl">清空</button><button id="sv">下载 PNG</button></div><canvas id="cv" style="width:100%;height:260px;background:#fff;border:1px solid #e2e8f0;border-radius:9px;touch-action:none"></canvas>',
 'var v=document.getElementById("cv"),x=v.getContext("2d"),d=false;v.width=v.clientWidth*2;v.height=520;x.scale(2,2);function p(e){var r=v.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]}v.onpointerdown=e=>{d=true;var q=p(e);x.beginPath();x.moveTo(q[0],q[1])};v.onpointermove=e=>{if(!d)return;var q=p(e);x.strokeStyle=document.getElementById("c").value;x.lineWidth=+document.getElementById("w").value;x.lineCap="round";x.lineTo(q[0],q[1]);x.stroke()};v.onpointerup=()=>d=false;document.getElementById("cl").onclick=()=>x.clearRect(0,0,600,300);document.getElementById("sv").onclick=()=>{var a=document.createElement("a");a.download="画图.png";a.href=v.toDataURL();a.click()};');
tool('runner','JS 代码运行','›_','小工具','<textarea id="t" style="min-height:110px">console.log("GPT ALL OS 真实运行", 2+2)</textarea><div class="tl"><button id="g">▶ 运行</button></div><div class="o" id="o"></div>',
 'document.getElementById("g").onclick=()=>{var o=document.getElementById("o"),L=[];try{var f=new Function("console",document.getElementById("t").value);f({log:function(){L.push(Array.from(arguments).join(" "))}});o.textContent=L.join("\\n")||"(无输出)"}catch(e){o.textContent="✗ "+e.message}};');
tool('regex','正则测试','.*','小工具','<div class="tl"><input id="p" value="[A-Z]+" style="width:110px;flex:0 0 auto"><input id="t" value="GPT ALL OS 2026"></div><div class="o" id="o"></div>',
 'function go(){try{var r=new RegExp(document.getElementById("p").value,"g"),s=document.getElementById("t").value,m=s.match(r);document.getElementById("o").textContent=m?"匹配 "+m.length+" 处：\\n"+m.join("\\n"):"无匹配"}catch(e){document.getElementById("o").textContent="✗ "+e.message}}document.getElementById("p").oninput=go;document.getElementById("t").oninput=go;go();');
tool('radix','进制转换','🔢','小工具','<div class="tl"><input id="n" value="255"><select id="f"><option value="10">十进制</option><option value="2">二进制</option><option value="16">十六进制</option><option value="8">八进制</option></select></div><div class="o" id="o"></div>',
 'function go(){var f=+document.getElementById("f").value,n=parseInt(document.getElementById("n").value,f);document.getElementById("o").textContent=isNaN(n)?"无效输入":"十进制 "+n+"\\n二进制 "+n.toString(2)+"\\n八进制 "+n.toString(8)+"\\n十六进制 "+n.toString(16).toUpperCase()}document.getElementById("n").oninput=go;document.getElementById("f").onchange=go;go();');
tool('morse','摩斯电码','·−','小工具','<textarea id="t">SOS GPT ALL OS</textarea><div class="tl"><button id="g">编码</button><button id="p">播放</button></div><div class="o" id="o"></div>',
 'var M={A:".-",B:"-...",C:"-.-.",D:"-..",E:".",F:"..-.",G:"--.",H:"....",I:"..",J:".---",K:"-.-",L:".-..",M:"--",N:"-.",O:"---",P:".--.",Q:"--.-",R:".-.",S:"...",T:"-",U:"..-",V:"...-",W:".--",X:"-..-",Y:"-.--",Z:"--..",0:"-----",1:".----",2:"..---",3:"...--",4:"....-",5:".....",6:"-....",7:"--...",8:"---..",9:"----."};function enc(){return document.getElementById("t").value.toUpperCase().split("").map(c=>M[c]||(c===" "?"/":"")).join(" ")}document.getElementById("g").onclick=()=>document.getElementById("o").textContent=enc();document.getElementById("p").onclick=()=>{try{var a=new (window.AudioContext||window.webkitAudioContext)(),s=enc(),t=a.currentTime;s.split("").forEach(c=>{if(c==="."||c==="-"){var o=a.createOscillator(),g=a.createGain();o.frequency.value=600;g.gain.setValueAtTime(.2,t);g.gain.setValueAtTime(0,t+(c==="."?.08:.24));o.connect(g).connect(a.destination);o.start(t);o.stop(t+(c==="."?.08:.24));t+=c==="."?.12:.28}else t+=.1})}catch(e){document.getElementById("o").textContent="音频不可用"}};');
tool('piano','钢琴','🎹','小工具','<div class="tl" id="k"></div><div class="o" id="o">点琴键发声（Web Audio 真实合成）</div>',
 'var K=[261.6,293.7,329.6,349.2,392,440,493.9,523.3],N=["C","D","E","F","G","A","B","C"];document.getElementById("k").innerHTML=K.map((f,i)=>"<button data-i=\'"+i+"\' style=\'padding:14px 12px\'>"+N[i]+"</button>").join("");var a=null;document.querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>{a=a||new (window.AudioContext||window.webkitAudioContext)();var o=a.createOscillator(),g=a.createGain();o.frequency.value=K[+b.dataset.i];o.type="triangle";g.gain.setValueAtTime(.3,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.6);o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.6)});');
tool('dice','骰子与抽签','🎲','小工具','<div class="tl"><button id="d">掷骰子</button><button id="l">抽签</button><input id="n" placeholder="抽签项，用逗号分隔" value="甲,乙,丙"></div><div class="o big" id="o">—</div>',
 'document.getElementById("d").onclick=()=>document.getElementById("o").textContent="⚀⚁⚂⚃⚄⚅"[(Math.floor(Math.random()*6))]+" "+(Math.floor(Math.random()*6)+1);document.getElementById("l").onclick=()=>{var a=document.getElementById("n").value.split(/[,，]/).map(x=>x.trim()).filter(Boolean);document.getElementById("o").textContent=a[Math.floor(Math.random()*a.length)]||"—"};');
tool('worldclock','世界时钟','🌍','小工具','<div class="o" id="o"></div><div class="tl"><button id="g">刷新</button></div>',
 'var Z=[["北京","Asia/Shanghai"],["东京","Asia/Tokyo"],["伦敦","Europe/London"],["纽约","America/New_York"],["洛杉矶","America/Los_Angeles"],["悉尼","Australia/Sydney"]];function go(){document.getElementById("o").textContent=Z.map(x=>x[0]+"  "+new Date().toLocaleString("zh-CN",{timeZone:x[1],hour12:false})).join("\\n")}document.getElementById("g").onclick=go;go();setInterval(go,1000);');
tool('urlenc','URL 编解码','🔗','小工具','<textarea id="t">https://example.com/?q=GPT ALL OS</textarea><div class="tl"><button id="e">编码</button><button id="d">解码</button></div><div class="o" id="o"></div>',
 'var t=document.getElementById("t"),o=document.getElementById("o");document.getElementById("e").onclick=()=>o.textContent=encodeURIComponent(t.value);document.getElementById("d").onclick=()=>{try{o.textContent=decodeURIComponent(t.value)}catch(e){o.textContent=e.message}};');
tool('csv','CSV 转表格','▦','小工具','<textarea id="t">姓名,分数\n小明,95\n小红,88</textarea><div class="tl"><button id="g">转换</button></div><div class="o" id="o" style="white-space:normal"></div>',
 'document.getElementById("g").onclick=()=>{var rows=document.getElementById("t").value.trim().split("\\n").map(r=>r.split(","));document.getElementById("o").innerHTML="<table border=1 cellpadding=6 style=\'border-collapse:collapse\'>"+rows.map((r,i)=>"<tr>"+r.map(c=>"<"+(i?"td":"th")+">"+c.replace(/</g,"&lt;")+"</"+(i?"td":"th")+">").join("")+"</tr>").join("")+"</table>"};');
tool('caesar','凯撒加密','🔐','小工具','<div class="tl"><input id="n" type="number" value="3" style="width:60px;flex:0 0 auto"><button id="e">加密</button><button id="d">解密</button></div><textarea id="t">HELLO GPT ALL OS</textarea><div class="o" id="o"></div>',
 'function f(s,k){return s.replace(/[A-Za-z]/g,c=>{var a=c<="Z"?65:97;return String.fromCharCode((c.charCodeAt(0)-a+k+26)%26+a)})}document.getElementById("e").onclick=()=>document.getElementById("o").textContent=f(document.getElementById("t").value,+document.getElementById("n").value);document.getElementById("d").onclick=()=>document.getElementById("o").textContent=f(document.getElementById("t").value,-+document.getElementById("n").value);');
tool('percent','百分比计算','％','小工具','<div class="tl"><input id="a" type="number" value="80" style="width:80px;flex:0 0 auto"><select id="m"><option value="p">的百分之</option><option value="r">占</option></select><input id="b" type="number" value="20" style="width:80px;flex:0 0 auto"></div><div class="o big" id="o"></div>',
 'function go(){var a=+document.getElementById("a").value,b=+document.getElementById("b").value;document.getElementById("o").textContent=document.getElementById("m").value==="p"?(a*b/100):(b?a/b*100+" %":"—")}document.getElementById("a").oninput=go;document.getElementById("b").oninput=go;document.getElementById("m").onchange=go;go();');
tool('days','日期间隔','🗓','小工具','<div class="tl">从<input id="a" type="date" style="flex:0 0 auto">到<input id="b" type="date" style="flex:0 0 auto"><button id="g">计算</button></div><div class="o big" id="o"></div>',
 'var t=new Date().toISOString().slice(0,10);document.getElementById("a").value=t;document.getElementById("b").value=t;document.getElementById("g").onclick=()=>{var d=(new Date(document.getElementById("b").value)-new Date(document.getElementById("a").value))/86400000;document.getElementById("o").textContent=Math.abs(Math.round(d))+" 天（"+(Math.round(d/7*10)/10)+" 周）"};document.getElementById("g").click();');
tool('emoji','Emoji 选择器','😀','小工具','<div class="tl"><input id="n" placeholder="搜索"><button id="c">复制选中</button></div><div class="o" id="o" style="font-size:22px;line-height:1.8"></div>',
 'var E="😀😂🥰😎🤔👍👏🎉🔥⭐❤️🌈☀️🌙☁️⚡💧🌸🍀🍎🍕☕🎵🎮📱💻📷📚✏️📌🔑🎁🚀🏆⚽🎯🧩🔔💡🛠️📶🅱️🪟🌐📁⚙️".match(/./gu)||[];function go(k){document.getElementById("o").innerHTML=E.filter(x=>!k||x.includes(k)).map(x=>"<button style=\'font-size:20px;padding:4px\' data-e=\'"+x+"\'>"+x+"</button>").join("");document.querySelectorAll("[data-e]").forEach(b=>b.onclick=()=>{if(window.GBTSYS)GBTSYS.clip(b.dataset.e);document.getElementById("n").value=b.dataset.e})}document.getElementById("n").oninput=e=>go(e.target.value);document.getElementById("c").onclick=()=>{if(window.GBTSYS)GBTSYS.clip(document.getElementById("n").value)};go("");');
tool('snake','贪吃蛇','🐍','小游戏','<div class="tl"><button id="s">▶ 开始 / 重开</button><span class="muted">方向键或 WASD</span><b id="sc">0 分</b></div><canvas id="cv" style="width:100%;height:280px;background:#0f172a;border-radius:9px"></canvas>',
 'var v=document.getElementById("cv"),x=v.getContext("2d");v.width=400;v.height=280;var g=null,dir=[1,0],sn=[],fd=[0,0],sc=0,iv=null;function newg(){sn=[[5,5]];dir=[1,0];sc=0;fd=[10,6];document.getElementById("sc").textContent="0 分"}document.addEventListener("keydown",e=>{var k=e.key.toLowerCase();if(k==="arrowright"||k==="d")dir=[1,0];if(k==="arrowleft"||k==="a")dir=[-1,0];if(k==="arrowup"||k==="w")dir=[0,-1];if(k==="arrowdown"||k==="s")dir=[0,1]});function step(){var h=[sn[0][0]+dir[0],sn[0][1]+dir[1]];if(h[0]<0||h[1]<0||h[0]>19||h[1]>13||sn.some(p=>p[0]===h[0]&&p[1]===h[1])){clearInterval(iv);iv=null;return}sn.unshift(h);if(h[0]===fd[0]&&h[1]===fd[1]){sc++;document.getElementById("sc").textContent=sc+" 分";fd=[Math.floor(Math.random()*20),Math.floor(Math.random()*14)]}else sn.pop();x.fillStyle="#0f172a";x.fillRect(0,0,400,280);x.fillStyle="#f87171";x.fillRect(fd[0]*20,fd[1]*20,18,18);x.fillStyle="#34d399";sn.forEach(p=>x.fillRect(p[0]*20,p[1]*20,18,18))}document.getElementById("s").onclick=()=>{clearInterval(iv);newg();iv=setInterval(step,140)};newg();step();');
tool('tictactoe','井字棋','⭕','小游戏','<div class="tl"><button id="r">↺ 重开</button><b id="s">轮到你（X）</b></div><div id="g" style="display:grid;grid-template-columns:repeat(3,72px);gap:6px"></div>',
 'var B=Array(9).fill(""),me=true,g=document.getElementById("g");function win(p){var L=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];return L.some(l=>l.every(i=>B[i]===p))}function draw(){g.innerHTML=B.map((v,i)=>"<button data-i=\'"+i+"\' style=\'height:72px;font-size:28px\'>"+v+"</button>").join("");g.querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>{var i=+b.dataset.i;if(B[i]||!me)return;B[i]="X";me=false;draw();if(win("X"))return document.getElementById("s").textContent="你赢了！";var e=B.map((v,j)=>v?null:j).filter(v=>v!==null);if(e.length){B[e[Math.floor(Math.random()*e.length)]]="O";if(win("O"))return document.getElementById("s").textContent="电脑赢了"}me=true;draw()})}document.getElementById("r").onclick=()=>{B=Array(9).fill("");me=true;document.getElementById("s").textContent="轮到你（X）";draw()};draw();');
tool('typing','打字测速','⌨','小游戏','<div class="o" id="q">GPT ALL OS 是一台真实可运行的系统</div><textarea id="t" placeholder="照着上面打…"></textarea><div class="o big" id="o">等待输入</div>',
 'var st=0,t=document.getElementById("t");t.oninput=()=>{if(!st)st=Date.now();var s=document.getElementById("q").textContent,v=t.value,m=(Date.now()-st)/60000,ok=0;for(var i=0;i<v.length;i++)if(v[i]===s[i])ok++;document.getElementById("o").textContent="速度 "+Math.round(ok/(m||1))+" 字/分 · 正确 "+Math.round(ok/v.length*100)+"%"};');
tool('md','Markdown 预览','📝','小工具','<textarea id="t" style="min-height:120px"># GPT ALL OS\n**真实**可运行的 `系统`\n- 应用 - 任务栏 - 窗口</textarea><div class="o" id="o" style="white-space:normal"></div>',
 'function go(){var s=document.getElementById("t").value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/^### (.*)$/gm,"<h3>$1</h3>").replace(/^## (.*)$/gm,"<h2>$1</h2>").replace(/^# (.*)$/gm,"<h1>$1</h1>").replace(/\\*\\*(.*?)\\*\\*/g,"<b>$1</b>").replace(/`(.*?)`/g,"<code>$1</code>").replace(/^- (.*)$/gm,"<li>$1</li>").replace(/\\n/g,"<br>");document.getElementById("o").innerHTML=s}document.getElementById("t").oninput=go;go();');
tool('diff','文本对比','⇄','小工具','<textarea id="a" placeholder="文本 A">GPT ALL OS 1.0</textarea><textarea id="b" placeholder="文本 B">GPT ALL OS 2.0</textarea><div class="o" id="o"></div>',
 'document.getElementById("b").oninput=go;document.getElementById("a").oninput=go;function go(){var a=document.getElementById("a").value,b=document.getElementById("b").value,i=0;while(i<a.length&&a[i]===b[i])i++;document.getElementById("o").textContent="首个差异位置 "+i+"\\nA: "+a.slice(Math.max(0,i-10),i+20)+"\\nB: "+b.slice(Math.max(0,i-10),i+20)}go();');

/* ---------- 功能注册表：100+ 条真实可执行 ---------- */
const FEATS=[];
function feat(id,name,icon,cat,run,t){ FEATS.push({id:id,name:name,icon:icon,cat:cat,run:run,t:t||null}); }
const FEAT_OPEN=[];
const _featSeen={};
[].concat(Object.keys(SYS_WIN),Object.keys(GBT_SYS)).forEach(id=>{
  if(_featSeen[id]) return; _featSeen[id]=1;
  const a=GBT_SYS[id]||SYS_APPS[id]||{}; FEAT_OPEN.push(id);
  feat('open_'+id,'打开 · '+(a.name||id),a.icon||'▦','系统应用',()=>{ openWin(id); return '已打开 '+(a.name||id); });
});
Object.keys(GBT_COLORS).forEach(c=>feat('color_'+c,'主题色 · '+c,'🎨','个性化',()=>gbtCmd('ui accent '+c)));
Object.keys(GBT_PRESETS).forEach(w=>feat('wall_'+w,'壁纸 · '+w,'🖼','个性化',()=>gbtCmd('ui wallpaper '+w)));
TOOLS.forEach(t=>feat('tool_'+t.id,t.name,t.icon,t.cat==='小游戏'?'小游戏':(t.cat==='小工具'?'小工具':'效率'),null,t));
const FEAT_ACTS=[
 ['tilewin','窗口层叠','▤',()=>{ let i=0; document.querySelectorAll('.dwin').forEach(w=>{ w.classList.remove('max','snap-left','snap-right'); w.style.left=(40+i*26)+'px'; w.style.top=(28+i*24)+'px'; i++; sysFocus(w); }); return '已层叠 '+i+' 个窗口'; }],
 ['sidebyside','左右并排','◫',()=>{ const ws=Array.from(document.querySelectorAll('.dwin')); ws.forEach((w,i)=>sysSnap(w,w.dataset.app,i%2?'right':'left')); return '已并排 '+ws.length+' 个窗口'; }],
 ['minall','全部最小化','—',()=>{ Object.keys(DESK.wins||{}).forEach(id=>{ const w=$('dw_'+id); if(w) sysMin(w,id); }); return '已最小化全部窗口'; }],
 ['showdesk','显示桌面','🖥',()=>{ document.querySelectorAll('.dwin').forEach(w=>w.classList.add('min')); Object.keys(DESK.wins||{}).forEach(id=>DESK.wins[id].min=true); saveDesk(); return '已显示桌面'; }],
 ['restoreall','还原全部窗口','⤢',()=>{ Object.keys(DESK.wins||{}).forEach(id=>sysRestore(id)); return '已还原全部窗口'; }],
 ['closeall','关闭全部窗口','×',()=>{ Object.keys(DESK.wins||{}).forEach(id=>{ const w=$('dw_'+id); if(w) sysCloseWin(w,id); }); return '已关闭全部窗口'; }],
 ['snapleft','当前窗口贴左','◧',()=>{ const id=SYS.lastFocus; if(!id) return '没有聚焦窗口'; sysSnap($('dw_'+id),id,'left'); return '已贴左'; }],
 ['snapright','当前窗口贴右','◨',()=>{ const id=SYS.lastFocus; if(!id) return '没有聚焦窗口'; sysSnap($('dw_'+id),id,'right'); return '已贴右'; }],
 ['maxwin','最大化当前窗口','□',()=>{ const id=SYS.lastFocus; if(!id) return '没有聚焦窗口'; sysMax($('dw_'+id),id); return '已切换最大化'; }],
 ['arrange','自动排列图标','⊞',()=>{ SYS.iconPos={}; sysIconSave(); renderDeskIcons(); return '已自动排列桌面图标'; }],
 ['grid','切换网格吸附','#',()=>{ GBT.cfg.iconGrid=GBT.cfg.iconGrid===false; gbtSaveCfg(); return '网格吸附已'+(GBT.cfg.iconGrid?'开启':'关闭'); }],
 ['barbottom','任务栏置底','⬇',()=>gbtCmd('ui bar bottom')],
 ['bartop','任务栏置顶','⬆',()=>gbtCmd('ui bar top')],
 ['barleft','任务栏置左','⬅',()=>gbtCmd('ui bar left')],
 ['barright','任务栏置右','➡',()=>gbtCmd('ui bar right')],
 ['iconbig','放大图标','🔍',()=>gbtCmd('ui icon '+Math.min(90,+(GBT.cfg.icon||52)+8))],
 ['iconsmall','缩小图标','🔎',()=>gbtCmd('ui icon '+Math.max(24,+(GBT.cfg.icon||52)-8))],
 ['fontbig','放大字体','🅰',()=>gbtCmd('ui font '+Math.min(24,+(GBT.cfg.fontSize||12)+1))],
 ['fontsmall','缩小字体','🔤',()=>gbtCmd('ui font '+Math.max(10,+(GBT.cfg.fontSize||12)-1))],
 ['radius','切换圆角','◯',()=>{ GBT.cfg.radius=+(GBT.cfg.radius||12)>8?4:18; gbtSaveCfg(); gbtApplyUI(); return '窗口/图标圆角已切换'; }],
 ['alpha','切换透明度','🌫',()=>{ GBT.cfg.transparency=+(GBT.cfg.transparency||0)>0?0:0.5; gbtSaveCfg(); gbtApplyUI(); return '任务栏透明度已切换'; }],
 ['dark','深色窗口','🌙',()=>{ GBT.cfg.dark=!GBT.cfg.dark; gbtSaveCfg(); gbtApplyUI(); return '深色窗口已'+(GBT.cfg.dark?'开启':'关闭'); }],
 ['status','系统状态栏','📶',()=>{ GBT.cfg.status=!GBT.cfg.status; gbtSaveCfg(); gbtApplyUI(); return '状态栏已'+(GBT.cfg.status?'显示':'隐藏'); }],
 ['running','显示运行中窗口','▣',()=>{ GBT.cfg.showRunning=GBT.cfg.showRunning===false; gbtSaveCfg(); renderTaskbar(); return '任务栏运行中窗口已'+(GBT.cfg.showRunning!==false?'显示':'隐藏'); }],
 ['dockcap','任务栏扩容','➕',()=>{ GBT.cfg.dockCap=Math.min(40,+(GBT.cfg.dockCap||16)+4); gbtSaveCfg(); renderTaskbar(); return '任务栏容量 '+GBT.cfg.dockCap; }],
 ['noteclear','清空通知','🔔',()=>{ SYS.notes=[]; if(typeof drawNotify==='function') drawNotify(); sysTray(); return '通知已清空'; }],
 ['clipclear','清空剪贴板','📋',()=>{ SYS.clip=[]; return '剪贴板历史已清空'; }],
 ['recclear','清空回收站','🗑',()=>{ SYS.closed=[]; return '回收站已清空'; }],
 ['exportrom','导出系统包','⬇',()=>{ gbtCmd('rom 我的系统'); return '已导出 .gbrom'; }],
 ['bootlog','开机/刷机日志','📜',()=>{ openWin('sysinfo'); return (GBT.bootLog||[]).slice(-3).join(' · ')||'暂无日志'; }],
 ['resetui','恢复默认界面','↺',()=>{ gbtCmd('reset'); return '界面已恢复默认'; }],
 ['fullscreen','全屏桌面','⛶',()=>{ const d=$('desk'); if(!document.fullscreenElement) d.requestFullscreen&&d.requestFullscreen(); else document.exitFullscreen(); return '已切换全屏'; }],
 ['locknow','立即锁屏','🔒',()=>{ sysLock(); return '已锁屏'; }],
 ['quick','快捷操作中心','⚡',()=>{ sysNotifyCenter(); return '已打开快捷操作'; }],
 ['searchall','全局搜索','🔎',()=>{ openWin('search'); return '已打开搜索'; }],
 ['taskview','任务视图','▦',()=>{ openWin('taskmgr'); return '已打开任务视图'; }],
 ['neton','连接网络','📶',()=>{ netToggle(true); return '系统网络已连接'; }],
 ['netoff','断开网络','🚫',()=>{ netToggle(false); return '系统网络已断开（系统内联网请求会被拦截）'; }],
 ['nettest','测速全部网络','⟳',()=>{ netTestAll(); openWin('network'); return '正在真实测速'; }],
 ['netap','切换接入点','🔀',()=>{ const a=NET_APS.find(x=>x.id!==NET.ap)||NET_APS[0]; netSetAp(a.id); return '已接入 '+a.name; }],
 ['bton','打开蓝牙','🅱',()=>{ btToggle(true); return '蓝牙已打开'; }],
 ['btoff','关闭蓝牙','ᛒ',()=>{ btToggle(false); return '蓝牙已关闭并断开设备'; }],
 ['btinfo','蓝牙设备信息','ℹ',()=>{ openWin('bluetooth'); return BT.devices.length+' 台已配对设备'; }],
 ['devinfo','本机设备信息','💻',()=>{ openWin('sysinfo'); return navigator.userAgent.slice(0,80); }],
 ['appmgr','应用管理','📦',()=>{ openWin('appmgr'); return '已打开应用管理'; }],
 ['featcenter','功能中心','✨',()=>{ openWin('features'); return FEATS.length+' 个功能可用'; }],
 ['edgenew','Edge 新建标签','🌐',()=>{ edgeApi('new',{url:'https://cn.bing.com'}); openWin('browser'); return '真实 Chromium 已新建标签'; }],
 ['edgemode','切换 Edge 串流','⇄',()=>{ openWin('browser'); setTimeout(()=>$('edgMode')&&$('edgMode').click(),300); return '已切换串流方式'; }]
];
FEAT_ACTS.forEach(x=>feat(x[0],x[1],x[2],'系统动作',x[3]));
function featRun(f){ try{ return f.run?f.run():''; }catch(e){ return '执行失败：'+e.message; } }
function featKey(f){ return 'f_'+f.id; }
function featPin(f,where){
  const k=featKey(f);
  GBT_SYS[k]={name:f.name,icon:f.icon}; WIN_APPS[k]={name:f.name,icon:f.icon};
  const arr=where==='dock'?GBT.cfg.dock:GBT.cfg.home;
  if(arr.indexOf(k)<0) arr.push(k);
  if(where!=='dock'){ SYS.iconPos[k]=sysFreeSlot(k); sysIconSave(); }
  gbtSaveCfg(); gbtRegisterApps(); gbtApplyUI();
  toast('✓ 已把「'+f.name+'」'+(where==='dock'?'固定到任务栏':'放到桌面'));
}
function featRestore(){
  [].concat(GBT.cfg.home||[],GBT.cfg.dock||[]).forEach(k=>{
    if(k.indexOf('f_')!==0) return; const f=FEATS.find(x=>featKey(x)===k);
    if(f){ GBT_SYS[k]={name:f.name,icon:f.icon}; WIN_APPS[k]={name:f.name,icon:f.icon}; }
  });
  gbtRegisterApps();
}
function sysEsc(v){ return String(v).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function sysTool(b,t){
  b.style.padding='0';
  const doc=gbtPkgDoc({html:t.h,css:TL_CSS,js:t.j});
  b.innerHTML='<iframe class="tl-frame" sandbox="allow-scripts allow-same-origin allow-forms" srcdoc="'+sysEsc(doc)+'"></iframe>';
}
function featBody(b,f){
  const r=featRun(f);
  b.style.padding='';
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>'+gbtEsc(f.icon)+' '+gbtEsc(f.name)+'</b>'+
    '<div class="gbt-hint">分类：'+gbtEsc(f.cat)+' · 这是真实可执行的功能，不是占位按钮。</div>'+
    '<div class="o" style="font-family:monospace;font-size:11.5px;margin:8px 0;padding:10px;background:#f1f5f9;border-radius:9px">'+
    gbtEsc(r||'已执行')+'</div>'+
    '<div class="gbt-row"><button id="fbAgain" class="gp">↻ 再执行一次</button>'+
    '<button id="fbDock">★ 固定到任务栏</button><button id="fbDesk">▣ 放到桌面</button></div></div></div>';
  $('fbAgain').onclick=()=>featBody(b,f);
  $('fbDock').onclick=()=>featPin(f,'dock');
  $('fbDesk').onclick=()=>featPin(f,'home');
}

/* ---------- 功能中心 / 应用管理 ---------- */
const FEAT_CATS=['全部','系统应用','个性化','界面设置','系统动作','小工具','小游戏','效率'];
SYS_WIN.features=function(b){
  const draw=(cat,key)=>{
    cat=cat||'全部'; key=(key||'').toLowerCase();
    const list=FEATS.filter(f=>(cat==='全部'||f.cat===cat)&&(!key||(f.name+f.id+f.cat).toLowerCase().indexOf(key)>-1));
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>✨ 功能中心 · '+FEATS.length+' 项真实功能</b>'+
      '<div class="gbt-hint">每一条点「运行」都会真的执行：打开系统应用、改设置、驱动真实浏览器、或启动一个可交互小程序。'+
      '也能「★ 固定到任务栏」「▣ 放到桌面」，之后就像普通应用一样拖动 / 删除。</div>'+
      '<div class="gbt-row"><input id="fcKey" placeholder="搜索功能…" value="'+gbtEsc(key)+'" style="flex:1">'+
      '<span class="gbt-hint" id="fcCount"></span></div>'+
      '<div class="fc-cats">'+FEAT_CATS.map(c=>'<button data-fc="'+c+'" class="'+(c===cat?'on':'')+'">'+c+'</button>').join('')+'</div>'+
      '<div class="fc-grid" id="fcGrid">'+list.map(f=>'<div class="fc-item"><span>'+gbtEsc(f.icon)+'</span>'+
        '<div><b>'+gbtEsc(f.name)+'</b><small>'+gbtEsc(f.cat)+(f.t?' · 可交互小程序':' · 即时执行')+'</small></div>'+
        '<div class="fc-b"><button data-fr="'+gbtEsc(f.id)+'" class="gp">运行</button>'+
        '<button data-fd="'+gbtEsc(f.id)+'" title="固定到任务栏">★</button>'+
        '<button data-fs="'+gbtEsc(f.id)+'" title="放到桌面">▣</button></div></div>').join('')+
      (list.length?'':'<div class="gbt-empty">没有匹配的功能</div>')+'</div></div></div>';
    $('fcCount').textContent=list.length+' / '+FEATS.length+' 项';
    $('fcKey').oninput=e=>draw(cat,e.target.value);
    b.querySelectorAll('[data-fc]').forEach(x=>x.onclick=()=>draw(x.dataset.fc,$('fcKey').value));
    b.querySelectorAll('[data-fr]').forEach(x=>x.onclick=()=>{
      const f=FEATS.find(y=>y.id===x.dataset.fr); if(!f) return;
      if(f.t){ const k=featKey(f); if(!GBT_SYS[k]) featPin(f,'dock'); openWin(k); }
      else { featRun(f); toast('✓ 已执行 '+f.name); }
    });
    b.querySelectorAll('[data-fd]').forEach(x=>x.onclick=()=>{ const f=FEATS.find(y=>y.id===x.dataset.fd); if(f) featPin(f,'dock'); });
    b.querySelectorAll('[data-fs]').forEach(x=>x.onclick=()=>{ const f=FEATS.find(y=>y.id===x.dataset.fs); if(f) featPin(f,'home'); });
  };
  draw();
};
SYS_WIN.appmgr=function(b){
  const draw=()=>{
    const apps=gbtAllApps();
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>📦 应用管理 · '+apps.length+' 个应用</b>'+
      '<div class="gbt-hint">卸载、导出、固定到任务栏/桌面都真实生效；安装新应用不会清掉已有的图标和任务栏项。</div>'+
      '<div class="gbt-row"><button id="amStore" class="gp">⬇ 下载中心</button><button id="amFeat">✨ 功能中心</button>'+
      '<button id="amImport">📥 导入安装包</button><input type="file" id="amFile" accept=".gbapk,.gbui,.gbrom,.json,.html,.js" style="display:none"></div></div>'+
      '<div class="gbt-sec"><b>已安装应用</b><div class="tm-list">'+apps.map(a=>{
        const pinned=(GBT.cfg.dock||[]).indexOf(a.id)>-1, onDesk=(GBT.cfg.home||[]).indexOf(a.id)>-1;
        return '<div class="tm-row"><span>'+gbtEsc(a.icon)+'</span><b>'+gbtEsc(a.name)+'</b>'+
          '<small>'+(a.sys?'系统应用':'安装包 · v'+gbtEsc(a.version||'1.0'))+'</small>'+
          '<button data-ao="'+gbtEsc(a.id)+'">打开</button>'+
          '<button data-ap="'+gbtEsc(a.id)+'">'+(pinned?'取消固定':'★ 任务栏')+'</button>'+
          '<button data-ah="'+gbtEsc(a.id)+'">'+(onDesk?'移出桌面':'▣ 桌面')+'</button>'+
          (a.sys?'':'<button data-ae="'+gbtEsc(a.id)+'">↓ 导出</button><button data-ax="'+gbtEsc(a.id)+'">× 卸载</button>')+
          (a.id.indexOf('f_')===0?'<button data-ax="'+gbtEsc(a.id)+'">× 删除</button>':'')+'</div>';
      }).join('')+'</div></div></div>';
    $('amStore').onclick=()=>openWin('store'); $('amFeat').onclick=()=>openWin('features');
    $('amImport').onclick=()=>$('amFile').click();
    $('amFile').onchange=async e=>{ const f=e.target.files[0]; if(!f) return;
      try{ const p=gbtParsePkg(await f.text(),f.name); gbtInstall(p,'导入'); draw(); }
      catch(err){ toast('导入失败：'+err.message); } e.target.value=''; };
    b.querySelectorAll('[data-ao]').forEach(x=>x.onclick=()=>openWin(x.dataset.ao));
    b.querySelectorAll('[data-ap]').forEach(x=>x.onclick=()=>{ const id=x.dataset.ap, h=GBT.cfg.dock, i=h.indexOf(id);
      if(i>-1) h.splice(i,1); else h.push(id); gbtSaveCfg(); renderTaskbar(); draw(); });
    b.querySelectorAll('[data-ah]').forEach(x=>x.onclick=()=>{ const id=x.dataset.ah, h=GBT.cfg.home, i=h.indexOf(id);
      if(i>-1){ h.splice(i,1); delete SYS.iconPos[id]; sysIconSave(); }
      else { h.push(id); SYS.iconPos[id]=sysFreeSlot(id); sysIconSave(); }
      gbtSaveCfg(); gbtApplyUI(); draw(); });
    b.querySelectorAll('[data-ae]').forEach(x=>x.onclick=()=>{ const a=gbtApp(x.dataset.ae);
      if(a) gbtDownloadPkg({type:'apk',name:a.name,icon:a.icon,version:a.version,package:a.package,html:a.html,css:a.css,js:a.js},'apk'); });
    b.querySelectorAll('[data-ax]').forEach(x=>x.onclick=()=>{ const id=x.dataset.ax;
      const a=gbtApp(id)||GBT_SYS[id];
      if(!confirm('卸载「'+(a?a.name:id)+'」？')) return;
      if(gbtApp(id)) gbtUninstall(id);
      else { delete GBT_SYS[id]; delete WIN_APPS[id];
        GBT.cfg.home=GBT.cfg.home.filter(k=>k!==id); GBT.cfg.dock=GBT.cfg.dock.filter(k=>k!==id);
        delete SYS.iconPos[id]; sysIconSave(); const el=$('dw_'+id); if(el) el.remove();
        if(DESK.wins) delete DESK.wins[id]; gbtSaveCfg(); gbtApplyUI(); }
      draw(); toast('已删除'); });
  };
  draw();
};
SYS_APPS.features={name:'功能中心',icon:'✨'}; SYS_APPS.appmgr={name:'应用管理',icon:'📦'};
GBT_SYS.features=SYS_APPS.features; GBT_SYS.appmgr=SYS_APPS.appmgr;
const _featPrevWinBody=renderWinBody;
renderWinBody=function(el,id){
  const b=el.querySelector('.dw-body');
  if(id.indexOf('f_')===0){ const f=FEATS.find(x=>featKey(x)===id);
    if(f){ if(f.t) return sysTool(b,f.t); return featBody(b,f); } }
  return _featPrevWinBody(el,id);
};
featRestore();
if(typeof gbtApplyUI==='function'&&$('desk')) gbtApplyUI();

/* ---------- 任务栏增强：开始 / 搜索 / 任务视图 / 快捷操作 / 右键菜单 ---------- */
const _featPrevTaskbar=renderTaskbar;
renderTaskbar=function(){
  _featPrevTaskbar();
  const box=$('deskTbItems'); if(!box||$('tbStart')) return;
  box.insertAdjacentHTML('afterbegin',
    '<button data-tb="start" title="开始菜单" class="tb-start">⊞</button>'+
    '<button data-tb="search" title="全局搜索">🔍</button>'+
    '<button data-tb="view" title="任务视图">▦</button>'+
    '<button data-tb="quick" title="快捷操作 / 通知中心">⚡</button>');
  box.querySelectorAll('[data-tb]').forEach(x=>x.onclick=e=>{ e.stopPropagation(); const k=x.dataset.tb;
    if(k==='start'){ $('deskStartMenu').classList.toggle('show'); renderStartMenu(); }
    else if(k==='search') openWin('search');
    else if(k==='view') openWin('taskmgr');
    else sysNotifyCenter();
  });
  const bar=$('deskTaskbar');
  if(bar&&!bar.dataset.tbmenu){ bar.dataset.tbmenu='1';
    bar.oncontextmenu=e=>{ if(e.target.closest('#deskTbItems')&&e.target.tagName!=='BUTTON') return;
      e.preventDefault(); sysTaskbarMenu(e.clientX,e.clientY); }; }
};
function sysTaskbarMenu(x,y){
  let m=$('tbMenu'); if(!m){ m=document.createElement('div'); m.id='tbMenu'; m.className='gbt-menu'; $('desk').appendChild(m); }
  m.style.left=Math.min(x,window.innerWidth-200)+'px'; m.style.top=Math.max(0,y-250)+'px';
  m.innerHTML=['taskmgr|▤ 任务管理器','control|⚙ 控制面板','features|✨ 功能中心','appmgr|📦 应用管理',
    'network|📶 网络连接','bluetooth|🅱 蓝牙','browser|🌐 Microsoft Edge','store|⬇ 下载中心',
    'arrange|⊞ 自动排列图标','tilewin|▤ 窗口层叠','minall|— 全部最小化','sysinfo|ⓘ 系统信息'].map(s=>{
      const [id,t]=s.split('|'); return '<button data-tm="'+id+'">'+t+'</button>'; }).join('');
  m.classList.add('show');
  m.querySelectorAll('[data-tm]').forEach(b=>b.onclick=()=>{ m.classList.remove('show');
    const id=b.dataset.tm, f=FEATS.find(x=>x.id===id);
    if(f) featRun(f); else openWin(id); });
  setTimeout(()=>document.addEventListener('click',()=>m.classList.remove('show'),{once:true}),30);
}
/* ---------- 窗口自由缩放（拖动标题栏之外，右下角可拉大小） ---------- */
const _featPrevOpen=openWin;
openWin=function(id,silent){
  const el=_featPrevOpen(id,silent); if(!el) return el;
  const st=DESK.wins&&DESK.wins[id];
  if(st&&st.w&&!el.classList.contains('max')&&!el.classList.contains('snap-left')&&!el.classList.contains('snap-right')){
    el.style.width=st.w+'px'; el.style.height=st.h+'px'; }
  if(el.querySelector('.dw-resize')) return el;
  const h=document.createElement('div'); h.className='dw-resize'; h.title='拖动改变窗口大小'; el.appendChild(h);
  let d=null;
  h.addEventListener('pointerdown',e=>{ e.stopPropagation(); const r=el.getBoundingClientRect();
    d={x:e.clientX,y:e.clientY,w:r.width,hh:r.height}; try{ h.setPointerCapture(e.pointerId); }catch(_){} });
  h.addEventListener('pointermove',e=>{ if(!d) return;
    const sr=$('deskStage').getBoundingClientRect();
    const w=Math.max(240,Math.min(sr.width-(el.offsetLeft||0),d.w+e.clientX-d.x));
    const hh=Math.max(160,Math.min(sr.height-(el.offsetTop||0),d.hh+e.clientY-d.y));
    el.classList.remove('max','snap-left','snap-right'); el.style.width=w+'px'; el.style.height=hh+'px'; });
  const fin=()=>{ if(!d) return; d=null; const s=DESK.wins[id];
    if(s){ s.w=el.offsetWidth; s.h=el.offsetHeight; s.max=false; s.snap=''; saveDesk(); } };
  h.addEventListener('pointerup',fin); h.addEventListener('pointercancel',fin);
  return el;
};
/* ---------- 桌面图标右键：应用也能拖动 / 删除 / 固定 ---------- */
const _featPrevIcons=renderDeskIcons;
renderDeskIcons=function(){
  _featPrevIcons();
  document.querySelectorAll('#deskIcons [data-app]').forEach(el=>{
    el.oncontextmenu=e=>{ e.preventDefault(); e.stopPropagation(); sysAppMenu(e.clientX,e.clientY,el.dataset.app); };
  });
};
function sysAppMenu(x,y,id){
  let m=$('gbtMenu'); if(!m){ m=document.createElement('div'); m.id='gbtMenu'; m.className='gbt-menu'; $('desk').appendChild(m); }
  m.style.left=Math.min(x,window.innerWidth-190)+'px'; m.style.top=Math.min(y,window.innerHeight-320)+'px';
  const a=gbtApp(id)||GBT_SYS[id], pin=(GBT.cfg.dock||[]).indexOf(id)>-1;
  m.innerHTML='<div class="gm-t">'+gbtEsc((a&&(a.icon||'▦'))+' '+(a&&a.name||id))+'</div>'+
    ['open|▶ 打开','pin|'+(pin?'☆ 取消固定任务栏':'★ 固定到任务栏'),'export|⬇ 导出安装包',
     'arr|⊞ 自动排列图标','wall|🖼 换壁纸','feat|✨ 功能中心','ctrl|⚙ 控制面板','del|× 卸载 / 删除'].map(s=>{
      const [k,t]=s.split('|'); return '<button data-am="'+k+'">'+t+'</button>'; }).join('');
  m.classList.add('show');
  m.querySelectorAll('[data-am]').forEach(b=>b.onclick=()=>{ m.classList.remove('show'); const k=b.dataset.am;
    if(k==='open') openWin(id);
    else if(k==='pin'){ const h=GBT.cfg.dock, i=h.indexOf(id); if(i>-1) h.splice(i,1); else h.push(id); gbtSaveCfg(); renderTaskbar(); }
    else if(k==='export'){ const ap=gbtApp(id);
      if(ap) gbtDownloadPkg({type:'apk',name:ap.name,icon:ap.icon,version:ap.version,package:ap.package,html:ap.html,css:ap.css,js:ap.js},'apk');
      else toast('系统应用不能导出'); }
    else if(k==='arr'){ SYS.iconPos={}; sysIconSave(); renderDeskIcons(); }
    else if(k==='wall'){ const ks=Object.keys(GBT_PRESETS); gbtCmd('ui wallpaper '+ks[Math.floor(Math.random()*ks.length)]); }
    else if(k==='del'){
      if(!confirm('删除「'+((a&&a.name)||id)+'」？')) return;
      if(gbtApp(id)) gbtUninstall(id);
      else { delete GBT_SYS[id]; delete WIN_APPS[id]; GBT.cfg.home=GBT.cfg.home.filter(k=>k!==id);
        GBT.cfg.dock=GBT.cfg.dock.filter(k=>k!==id); delete SYS.iconPos[id]; sysIconSave();
        const el=$('dw_'+id); if(el) el.remove(); if(DESK.wins) delete DESK.wins[id]; gbtSaveCfg(); gbtApplyUI(); }
    }
    else openWin(k==='feat'?'features':(k==='ctrl'?'control':k));
  });
  setTimeout(()=>document.addEventListener('click',()=>m.classList.remove('show'),{once:true}),30);
}
if(typeof renderTaskbar==='function'&&$('deskTbItems')) renderTaskbar();

/* ---------- 手机形态：刷成华为 / 小米 / Android 时屏幕变竖长，像真手机 ---------- */
function sysPhoneForm(){
  const d=$('desk'); if(!d) return;
  const skin=GBT.cfg.skin||'gbtallui';
  const phone=/^(harmony|hyperos|android)$/.test(skin);
  GBT.cfg.form=phone?'phone':'desktop';
  d.dataset.form=GBT.cfg.form; d.dataset.phoneSkin=skin;
  let n=$('phoneNav');
  if(phone&&!n){
    n=document.createElement('div'); n.id='phoneNav'; n.className='phone-nav';
    n.innerHTML='<button data-pn="back" title="返回">◁</button><button data-pn="home" title="主屏幕">○</button>'+
      '<button data-pn="rec" title="最近任务">▢</button>';
    d.appendChild(n);
    n.querySelectorAll('[data-pn]').forEach(b=>b.onclick=()=>{ const k=b.dataset.pn;
      if(k==='home'){ document.querySelectorAll('.dwin').forEach(w=>w.classList.add('min'));
        Object.keys(DESK.wins||{}).forEach(id=>DESK.wins[id].min=true); saveDesk(); toast('回到主屏幕'); }
      else if(k==='rec') openWin('taskmgr');
      else { const id=SYS.lastFocus; if(id&&$('dw_'+id)) sysCloseWin($('dw_'+id),id); }
    });
  }
  if(!phone&&n) n.remove();
}
let _featLastForm='';
const _featPrevUI=gbtApplyUI;
gbtApplyUI=function(){ const before=_featLastForm; _featPrevUI(); sysPhoneForm();
  const now=GBT.cfg.form;
  if(before&&before!==now){ SYS.iconPos={}; sysIconSave(); }  /* 手机/桌面形态切换后图标按新屏幕重新排布 */
  _featLastForm=now; renderDeskIcons(); };
/* ---------- 下载中心：可下载安装的真实应用 ---------- */
const _featPrevStore=gbtStoreWin;
function featStoreWin(b){
  _featPrevStore(b);
  const sec=document.createElement('div'); sec.className='gbt-sec';
  sec.innerHTML='<b>🏪 应用商店 · 下载即真实安装</b>'+
    '<div class="gbt-hint">点「安装」会把这个小工具真正装进系统：桌面出图标、可打开运行、可最大化/最小化、也能在应用管理里卸载或导出。</div>'+
    '<div class="fc-grid" style="margin-top:8px">'+TOOLS.map(t=>'<div class="fc-item"><span>'+gbtEsc(t.icon)+'</span>'+
      '<div><b>'+gbtEsc(t.name)+'</b><small>'+gbtEsc(t.cat)+' · 1.0</small></div>'+
      '<div class="fc-b"><button data-si="'+gbtEsc(t.id)+'" class="gp">⬇ 安装</button></div></div>').join('')+'</div>';
  sec.style.padding='12px'; b.appendChild(sec);
  sec.querySelectorAll('[data-si]').forEach(x=>x.onclick=()=>{
    const t=TOOLS.find(y=>y.id===x.dataset.si); if(!t) return;
    const ok=gbtInstall({type:'apk',name:t.name,icon:t.icon,version:'1.0',package:'store.'+t.id,
      html:t.h,css:TL_CSS,js:t.j},'应用商店');
    if(ok){ x.textContent='✓ 已安装'; x.disabled=true; toast('✓ 已下载安装 '+t.name+'，桌面有图标'); }
  });
}
const _featStorePrevWinBody=renderWinBody;
renderWinBody=function(el,id){
  if(id==='store'){ const b=el.querySelector('.dw-body'); b.style.padding=''; return featStoreWin(b); }
  if(id==='web'){ const b=el.querySelector('.dw-body'); b.style.padding=''; return gbtEdgeWin(b); }
  return _featStorePrevWinBody(el,id);
};
if(typeof gbtApplyUI==='function'&&$('desk')) gbtApplyUI();

/* ==========================================================
   游戏运行时 GameRuntime · 让应用像手机一样「运行成游戏」
   不是把 .js / .gbapk 显示成源码，而是渲染成可玩的画面：
   · 手机外壳：状态栏、刘海、三键导航、横竖屏、沉浸全屏、虚拟手柄
   · 应用内的 JS 真正执行，canvas 真正绘制，触摸 / 按键 / 震动 / 存档全通
   · 内置 5 个真实可玩游戏；任意 .gbapk / .html / .js 都能切到手机形态
   ========================================================== */
const GB_GAMES=[
 {id:'gb_snake',name:'贪吃蛇',icon:'🐍',orient:'portrait',desc:'经典贪吃蛇 · 方向键 / 滑动 / 手柄，最高分自动存档',
  html:'<div class="gh"><b>🐍 贪吃蛇</b><span id="sc">0 分</span></div><canvas id="cv" width="320" height="420"></canvas><div class="gt">方向键 / WASD / 点画面转向 / 下方手柄</div>',
  css:'body{background:#0b1220;color:#e2e8f0}.gh{display:flex;justify-content:space-between;padding:10px 12px;font-size:13px}canvas{display:block;width:100%;touch-action:none;background:#0b1220}.gt{text-align:center;font-size:11px;color:#64748b;padding:8px}',
  js:`var v=document.getElementById('cv'),x=v.getContext('2d'),CW=320,CH=420,C=16,gw=CW/C,gh=CH/C;
var sn,dir,food,sc,iv,best=GBTSYS.load('snake_best',0);
function hud(){document.getElementById('sc').textContent=sc+' 分 · 最高 '+best;}
function init(){sn=[[6,8]];dir=[1,0];food=[12,8];sc=0;hud();draw();}
function draw(){x.fillStyle='#0b1220';x.fillRect(0,0,CW,CH);x.strokeStyle='#172033';
 for(var i=0;i<gw;i++)for(var j=0;j<gh;j++)x.strokeRect(i*C,j*C,C,C);
 x.fillStyle='#fb7185';x.fillRect(food[0]*C+2,food[1]*C+2,C-4,C-4);
 sn.forEach(function(p,k){x.fillStyle=k?'#34d399':'#a7f3d0';x.fillRect(p[0]*C+1,p[1]*C+1,C-2,C-2)});}
function step(){var h=[sn[0][0]+dir[0],sn[0][1]+dir[1]];
 if(h[0]<0||h[1]<0||h[0]>=gw||h[1]>=gh||sn.some(function(p){return p[0]===h[0]&&p[1]===h[1]})){over();return;}
 sn.unshift(h);
 if(h[0]===food[0]&&h[1]===food[1]){sc++;if(sc>best){best=sc;GBTSYS.save('snake_best',best);}GBTSYS.vibrate(22);
  food=[Math.floor(Math.random()*gw),Math.floor(Math.random()*gh)];hud();}else sn.pop();draw();}
function over(){clearInterval(iv);iv=null;GBTSYS.vibrate(90);
 x.fillStyle='rgba(2,6,23,.82)';x.fillRect(0,CH/2-42,CW,84);x.fillStyle='#fff';x.textAlign='center';
 x.font='bold 20px system-ui';x.fillText('游戏结束 · '+sc+' 分',CW/2,CH/2);
 x.font='12px system-ui';x.fillStyle='#94a3b8';x.fillText('点画面 / 按 A 键重开',CW/2,CH/2+26);}
function start(){clearInterval(iv);init();iv=setInterval(step,135);}
document.addEventListener('keydown',function(e){var k=e.key;
 if(k==='ArrowRight'||k==='d')dir=[1,0];else if(k==='ArrowLeft'||k==='a')dir=[-1,0];
 else if(k==='ArrowUp'||k==='w')dir=[0,-1];else if(k==='ArrowDown'||k==='s')dir=[0,1];
 else if(k===' '||k==='b'){if(!iv)start();}});
v.addEventListener('pointerdown',function(e){if(!iv){start();return;}
 var r=v.getBoundingClientRect(),px=(e.clientX-r.left)*CW/r.width,py=(e.clientY-r.top)*CH/r.height,
 hd=[sn[0][0]*C+C/2,sn[0][1]*C+C/2],dx=px-hd[0],dy=py-hd[1];
 if(Math.abs(dx)>Math.abs(dy))dir=[dx>0?1:-1,0];else dir=[0,dy>0?1:-1];});
start();`},
 {id:'gb_2048',name:'2048 手机版',icon:'🔢',orient:'portrait',desc:'滑动合并方块 · 支持手势滑动与方向键，分数存档',
  html:'<div class="gh"><b>🔢 2048</b><span id="sc">0 分</span></div><div id="g" class="grid"></div><div class="gt">滑动屏幕 / 方向键 / 手柄合并 · <button id="rs">重开</button></div>',
  css:'body{background:#faf8ef;color:#776e65}.gh{display:flex;justify-content:space-between;padding:12px;font-size:14px;font-weight:700}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;padding:8px;touch-action:none}.c{height:64px;display:grid;place-items:center;border-radius:8px;background:#eee4da;font-size:22px;font-weight:800}.n2{background:#eee4da}.n4{background:#ede0c8}.n8{background:#f2b179;color:#fff}.n16{background:#f59563;color:#fff}.n32{background:#f67c5f;color:#fff}.n64{background:#f65e3b;color:#fff}.n128{background:#edcf72;color:#fff}.n256{background:#edcc61;color:#fff}.n512{background:#edc850;color:#fff}.n1024{background:#edc53f;color:#fff;font-size:17px}.n2048{background:#edc22e;color:#fff;font-size:17px}.gt{text-align:center;font-size:11px;padding:10px;color:#9c9287}button{background:#8f7a66;color:#fff;border:0;border-radius:7px;padding:5px 12px}',
  js:`var M,sc=0,best=GBTSYS.load('2048_best',0),box=document.getElementById('g');
function rot(m){var n=[];for(var c=0;c<4;c++)n.push([m[3][c],m[2][c],m[1][c],m[0][c]]);return n;}
function rotN(m,n){for(var i=0;i<n;i++)m=rot(m);return m;}
function left(m){var o=[],moved=false;m.forEach(function(r){var a=r.filter(function(v){return v}),b=[];
 for(var i=0;i<a.length;i++){if(a[i]===a[i+1]){b.push(a[i]*2);sc+=a[i]*2;i++;}else b.push(a[i]);}
 while(b.length<4)b.push(0);o.push(b);if(b.join()!=r.join())moved=true;});return [o,moved];}
function spawn(){var e=[];for(var i=0;i<16;i++)if(!M[Math.floor(i/4)][i%4])e.push(i);
 if(!e.length)return;var p=e[Math.floor(Math.random()*e.length)];M[Math.floor(p/4)][p%4]=Math.random()<.9?2:4;}
function draw(){box.innerHTML=M.map(function(r){return r.map(function(v){return '<div class="c n'+v+'">'+(v||'')+'</div>'}).join('')}).join('');
 document.getElementById('sc').textContent=sc+' 分 · 最高 '+best;}
var turns={ArrowLeft:0,ArrowUp:1,ArrowRight:2,ArrowDown:3};
function move(k){if(!(k in turns))return;var n=turns[k],r=left(rotN(M,n));if(!r[1])return;
 M=rotN(r[0],(4-n)%4);spawn();if(sc>best){best=sc;GBTSYS.save('2048_best',best);}GBTSYS.vibrate(12);draw();}
function reset(){M=[[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];sc=0;spawn();spawn();draw();}
document.addEventListener('keydown',function(e){move(e.key);});
document.getElementById('rs').onclick=reset;
var sx=0,sy=0;box.addEventListener('pointerdown',function(e){sx=e.clientX;sy=e.clientY;});
box.addEventListener('pointerup',function(e){var dx=e.clientX-sx,dy=e.clientY-sy;
 if(Math.abs(dx)+Math.abs(dy)<18)return;move(Math.abs(dx)>Math.abs(dy)?(dx>0?'ArrowRight':'ArrowLeft'):(dy>0?'ArrowDown':'ArrowUp'));});
reset();`},
 {id:'gb_break',name:'打砖块',icon:'🧱',orient:'portrait',desc:'拖动挡板 / 手柄左右移动，A 键发球，真实碰撞物理',
  html:'<div class="gh"><b>🧱 打砖块</b><span id="sc">0 分</span></div><canvas id="cv" width="320" height="420"></canvas><div class="gt">拖动挡板或 ← → · 空格 / A 发球</div>',
  css:'body{background:#0f172a;color:#e2e8f0}.gh{display:flex;justify-content:space-between;padding:10px 12px;font-size:13px}canvas{display:block;width:100%;touch-action:none}.gt{text-align:center;font-size:11px;color:#64748b;padding:8px}',
  js:`var v=document.getElementById('cv'),x=v.getContext('2d'),W=320,H=420;
var pad={x:125,w:70},ball={x:160,y:388,dx:2.6,dy:-3.4},br=[],sc=0,best=GBTSYS.load('break_best',0),ready=true,af=0;
function init(){br=[];for(var r=0;r<5;r++)for(var c=0;c<7;c++)br.push({x:8+c*44,y:38+r*22,w:40,h:16,on:1,c:r});
 ball={x:160,y:388,dx:2.6,dy:-3.4};pad={x:125,w:70};ready=true;sc=0;hud();}
function hud(){document.getElementById('sc').textContent=sc+' 分 · 最高 '+best;}
function loop(){x.fillStyle='#0f172a';x.fillRect(0,0,W,H);
 var cols=['#f87171','#fb923c','#facc15','#34d399','#60a5fa'];
 br.forEach(function(b){if(!b.on)return;x.fillStyle=cols[b.c];x.fillRect(b.x,b.y,b.w,b.h);});
 x.fillStyle='#a7f3d0';x.fillRect(pad.x,H-24,pad.w,9);
 x.fillStyle='#fff';x.beginPath();x.arc(ball.x,ball.y,6,0,7);x.fill();
 if(!ready){ball.x+=ball.dx;ball.y+=ball.dy;
  if(ball.x<6||ball.x>W-6)ball.dx*=-1;if(ball.y<6)ball.dy*=-1;
  if(ball.y>H-30&&ball.y<H-18&&ball.x>pad.x&&ball.x<pad.x+pad.w){ball.dy=-Math.abs(ball.dy);ball.dx+=(ball.x-(pad.x+pad.w/2))/28;}
  for(var i=0;i<br.length;i++){var b=br[i];if(!b.on)continue;
   if(ball.x>b.x-5&&ball.x<b.x+b.w+5&&ball.y>b.y-5&&ball.y<b.y+b.h+5){b.on=0;ball.dy*=-1;sc++;GBTSYS.vibrate(12);
    if(sc>best){best=sc;GBTSYS.save('break_best',best);}hud();break;}}
  if(ball.y>H){ready=true;ball={x:pad.x+pad.w/2,y:H-36,dx:2.6,dy:-3.4};GBTSYS.vibrate(70);}}
 if(!br.some(function(b){return b.on})){init();}
 if(ready){x.fillStyle='#94a3b8';x.textAlign='center';x.font='13px system-ui';x.fillText('点画面 / 按 A 发球',W/2,H/2);}
 af=requestAnimationFrame(loop);}
function moveTo(px){pad.x=Math.max(0,Math.min(W-pad.w,px-pad.w/2));if(ready)ball.x=pad.x+pad.w/2;}
document.addEventListener('keydown',function(e){if(e.key==='ArrowLeft'||e.key==='a')moveTo(pad.x-24);
 else if(e.key==='ArrowRight'||e.key==='d')moveTo(pad.x+pad.w+24);
 else if(e.key===' '||e.key==='b')ready=false;});
v.addEventListener('pointermove',function(e){var r=v.getBoundingClientRect();moveTo((e.clientX-r.left)*W/r.width);});
v.addEventListener('pointerdown',function(e){var r=v.getBoundingClientRect();moveTo((e.clientX-r.left)*W/r.width);ready=false;});
init();loop();`},
 {id:'gb_flap',name:'飞行方块',icon:'🕊',orient:'portrait',desc:'点击 / 空格拍翅膀穿过管道，像手机小游戏一样直接玩',
  html:'<div class="gh"><b>🕊 飞行方块</b><span id="sc">0 分</span></div><canvas id="cv" width="320" height="420"></canvas><div class="gt">点击画面 / 空格 / A 键上升</div>',
  css:'body{background:#0ea5e9;color:#fff}.gh{display:flex;justify-content:space-between;padding:10px 12px;font-size:13px;background:#0284c7}canvas{display:block;width:100%;touch-action:none}.gt{text-align:center;font-size:11px;padding:8px;background:#0284c7}',
  js:`var v=document.getElementById('cv'),x=v.getContext('2d'),W=320,H=420,bird={y:190,vy:0},ps=[],t=0,sc=0,dead=false,best=GBTSYS.load('flap_best',0);
function hud(){document.getElementById('sc').textContent=sc+' 分 · 最高 '+best;}
function flap(){bird.vy=-5.2;GBTSYS.vibrate(8);if(dead){ps=[];t=0;sc=0;dead=false;bird={y:190,vy:0};hud();}}
function loop(){x.fillStyle='#7dd3fc';x.fillRect(0,0,W,H);
 x.fillStyle='#bae6fd';for(var i=0;i<5;i++)x.fillRect((i*70-t/3)%390-10,H-42,50,42);
 if(!dead){t++;bird.vy+=0.24;bird.y+=bird.vy;
  if(t%96===0)ps.push({x:W,g:70+Math.random()*160});
  ps.forEach(function(p){p.x-=1.9;});
  ps=ps.filter(function(p){return p.x>-60;});}
 ps.forEach(function(p){x.fillStyle='#16a34a';
  x.fillRect(p.x,0,44,p.g);x.fillRect(p.x,p.g+116,44,H-p.g-116);
  x.fillStyle='#4ade80';x.fillRect(p.x,p.g-12,44,12);x.fillRect(p.x,p.g+116,44,12);
  if(!dead&&p.x<62&&p.x+44>44&&(bird.y<p.g||bird.y>p.g+116))die();
  if(!dead&&!p.done&&p.x+44<44){p.done=1;sc++;if(sc>best){best=sc;GBTSYS.save('flap_best',best);}hud();}});
 if(!dead&&(bird.y<8||bird.y>H-52))die();
 x.fillStyle=dead?'#f87171':'#facc15';x.fillRect(44,bird.y,22,20);
 x.fillStyle='#0f172a';x.fillRect(58,bird.y+4,4,4);
 if(dead){x.fillStyle='rgba(2,6,23,.72)';x.fillRect(0,H/2-40,W,80);x.fillStyle='#fff';x.textAlign='center';
  x.font='bold 20px system-ui';x.fillText('撞到了 · '+sc+' 分',W/2,H/2);
  x.font='12px system-ui';x.fillText('点画面重新开始',W/2,H/2+24);}
 requestAnimationFrame(loop);}
function die(){dead=true;GBTSYS.vibrate(80);}
document.addEventListener('keydown',function(e){if(e.key===' '||e.key==='ArrowUp'||e.key==='w'||e.key==='b')flap();});
v.addEventListener('pointerdown',flap);hud();loop();`},
 {id:'gb_race',name:'极速赛车',icon:'🏎',orient:'portrait',desc:'三车道躲避车流，← → 变道、B 键加速，越跑越快',
  html:'<div class="gh"><b>🏎 极速赛车</b><span id="sc">0 分</span></div><canvas id="cv" width="320" height="420"></canvas><div class="gt">← → / A D 变道 · B 加速</div>',
  css:'body{background:#1e293b;color:#e2e8f0}.gh{display:flex;justify-content:space-between;padding:10px 12px;font-size:13px}canvas{display:block;width:100%;touch-action:none}.gt{text-align:center;font-size:11px;color:#64748b;padding:8px}',
  js:`var v=document.getElementById('cv'),x=v.getContext('2d'),W=320,H=420,LANE=[64,160,256],car=1,obs=[],t=0,sc=0,sp=3,boost=0,dead=false,best=GBTSYS.load('race_best',0);
function hud(){document.getElementById('sc').textContent=sc+' 分 · 最高 '+best;}
function reset(){car=1;obs=[];t=0;sc=0;sp=3;dead=false;hud();}
function loop(){x.fillStyle='#334155';x.fillRect(0,0,W,H);x.fillStyle='#475569';x.fillRect(28,0,264,H);
 x.strokeStyle='#facc15';x.lineWidth=3;x.setLineDash([18,18]);x.lineDashOffset=-t*sp%36;
 [124,220].forEach(function(l){x.beginPath();x.moveTo(l,0);x.lineTo(l,H);x.stroke();});x.setLineDash([]);
 if(!dead){t++;if(t%46===0)obs.push({l:Math.floor(Math.random()*3),y:-60});
  obs.forEach(function(o){o.y+=sp+(boost?2:0);});obs=obs.filter(function(o){return o.y<H+60;});}
 obs.forEach(function(o){x.fillStyle='#f87171';x.fillRect(LANE[o.l]-20,o.y,40,54);
  x.fillStyle='#fbbf24';x.fillRect(LANE[o.l]-14,o.y+8,28,14);
  if(!dead&&o.l===car&&o.y>H-96&&o.y<H-28)die();});
 x.fillStyle=dead?'#94a3b8':'#38bdf8';x.fillRect(LANE[car]-20,H-88,40,60);
 x.fillStyle='#0f172a';x.fillRect(LANE[car]-14,H-78,28,16);
 if(!dead&&t%12===0){sc++;if(sc>best){best=sc;GBTSYS.save('race_best',best);}hud();if(sc%40===0)sp+=.35;}
 if(dead){x.fillStyle='rgba(2,6,23,.75)';x.fillRect(0,H/2-40,W,80);x.fillStyle='#fff';x.textAlign='center';
  x.font='bold 20px system-ui';x.fillText('撞车了 · '+sc+' 分',W/2,H/2);
  x.font='12px system-ui';x.fillText('按 A 或点画面重开',W/2,H/2+24);}
 requestAnimationFrame(loop);}
function die(){dead=true;GBTSYS.vibrate(90);}
function act(k){if(dead&&(k==='b'||k===' ')){reset();return;}
 if(k==='ArrowLeft'||k==='a')car=Math.max(0,car-1);
 else if(k==='ArrowRight'||k==='d')car=Math.min(2,car+1);
 else if(k==='b'||k===' ')boost=1;}
document.addEventListener('keydown',function(e){act(e.key);});
document.addEventListener('keyup',function(e){if(e.key==='b'||e.key===' ')boost=0;});
v.addEventListener('pointerdown',function(e){var r=v.getBoundingClientRect(),px=(e.clientX-r.left)*W/r.width;
 if(dead){reset();return;}car=px<W/2?Math.max(0,car-1):Math.min(2,car+1);});
hud();loop();`}
];
/* 内置游戏注册成系统应用：抽屉 / 桌面 / 任务栏 / 存档全部真实可用 */
GB_GAMES.forEach(function(g){ GBT_SYS[g.id]={name:g.name,icon:g.icon}; WIN_APPS[g.id]={name:g.name,icon:g.icon}; });
GBT_SYS.gamecenter={name:'游戏中心',icon:'🎮'}; WIN_APPS.gamecenter={name:'游戏中心',icon:'🎮'};
gbtRegisterApps();
GB_GAMES.forEach(function(g){ if((GBT.cfg.home||[]).indexOf(g.id)<0) GBT.cfg.home.push(g.id); });
gbtSaveCfg();

/* ---------- 手机式应用外壳 ---------- */
function gbClock(){ var d=new Date(); return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2); }
function gbPadSend(fr,code,down){
  try{ fr.contentWindow.postMessage({gbt:'pad',code:code,key:code,down:down!==false},'*'); }catch(e){}
}
function gbPhoneShell(b,app,orient){
  b.style.padding='0';
  const land=orient==='landscape';
  const win=b.closest('.dwin');
  if(win&&!win.classList.contains('max')){ win.style.width=land?'660px':'340px'; win.style.height=land?'430px':'660px';
    win.style.maxHeight='88%'; win.style.maxWidth='94%'; }
  b.innerHTML='<div class="gb-ph-wrap'+(land?' land':'')+'">'+
   '<div class="gb-ph-tools"><span class="gb-ph-name">'+gbtEsc(app.icon||'🎮')+' '+gbtEsc(app.name||'应用')+'</span>'+
     '<button data-pt="rotate" title="切换横竖屏">↻ 横/竖屏</button>'+
     '<button data-pt="pad" title="显示或隐藏虚拟手柄">🎮 手柄</button>'+
     '<button data-pt="immerse" title="沉浸式全屏，隐藏窗口边框和系统栏">⛶ 沉浸</button>'+
     '<button data-pt="reload" title="重新运行应用">⟳ 重开</button>'+
     '<span class="gb-ph-state" id="gbPhState">真实运行中</span></div>'+
   '<div class="gb-phone">'+
     '<div class="gb-ph-status"><span id="gbPhClock">'+gbClock()+'</span><span class="gb-ph-notch"></span><span>▮▮▮ ᯤ 🔋</span></div>'+
     '<div class="gb-ph-screen"><iframe class="gb-ph-frame" sandbox="allow-scripts allow-same-origin allow-forms allow-modals" title="'+gbtEsc(app.name||'应用')+'"></iframe></div>'+
     '<div class="gb-ph-nav"><button data-nav="back" title="返回">◁</button><button data-nav="home" title="主屏">○</button><button data-nav="rec" title="最近任务">▢</button></div>'+
   '</div>'+
   '<div class="gb-ph-pad" id="gbPhPad"><div class="gb-dpad">'+
     '<button data-pk="ArrowUp">▲</button><button data-pk="ArrowLeft">◀</button><button data-pk="ArrowDown">▼</button><button data-pk="ArrowRight">▶</button></div>'+
     '<div class="gb-ab"><button data-pk=" ">A</button><button data-pk="b">B</button></div>'+
     '<div class="gb-ph-hint">手柄会把按键送进应用里，游戏不用改代码就能响应</div></div>'+
   '</div>';
  const fr=b.querySelector('.gb-ph-frame');
  const doc=gbtPkgDoc({html:app.html,css:app.css,js:app.js});
  fr.srcdoc=doc;
  const state=b.querySelector('#gbPhState');
  const setDoc=()=>{ fr.srcdoc=doc; if(state) state.textContent='已重新运行'; };
  let ck=null;
  ck=setInterval(()=>{ const c=b.querySelector('#gbPhClock'); if(c) c.textContent=gbClock();
    if(!b.isConnected){ clearInterval(ck); window.removeEventListener('message',onMsg); } },20000);
  /* 虚拟手柄：按下 / 松开 / 触摸取消都发真实键盘事件进 iframe */
  b.querySelectorAll('[data-pk]').forEach(function(btn){
    const code=btn.dataset.pk;
    const down=e=>{ e.preventDefault(); gbPadSend(fr,code,true); btn.classList.add('on');
      if(navigator.vibrate) navigator.vibrate(8); };
    const up=e=>{ e.preventDefault(); gbPadSend(fr,code,false); btn.classList.remove('on'); };
    btn.addEventListener('pointerdown',down); btn.addEventListener('pointerup',up);
    btn.addEventListener('pointercancel',up); btn.addEventListener('pointerleave',up);
  });
  b.querySelectorAll('[data-pt]').forEach(function(btn){ btn.onclick=()=>{
    const k=btn.dataset.pt;
    if(k==='reload'){ setDoc(); return; }
    if(k==='rotate'){ const o=b.querySelector('.gb-ph-wrap').classList.contains('land')?'portrait':'landscape';
      const w=b.closest('.dwin');
      if(w&&!w.classList.contains('max')){ w.style.width=o==='landscape'?'660px':'340px'; w.style.height=o==='landscape'?'430px':'660px'; }
      b.querySelector('.gb-ph-wrap').classList.toggle('land',o==='landscape');
      if(state) state.textContent=o==='landscape'?'已切横屏':'已切竖屏'; return; }
    if(k==='pad'){ const p=b.querySelector('#gbPhPad'); p.classList.toggle('show');
      b.querySelector('.gb-ph-wrap').classList.toggle('padded',p.classList.contains('show')); return; }
    if(k==='immerse'){ const w=b.closest('.dwin'); if(!w) return;
      const on=!w.classList.contains('gb-immersive'); w.classList.toggle('gb-immersive',on);
      if(on){ sysMax(w,w.dataset.app,true); } else { sysMax(w,w.dataset.app,false); }
      if(state) state.textContent=on?'沉浸式全屏':'窗口模式'; return; }
  }; });
  b.querySelectorAll('[data-nav]').forEach(function(btn){ btn.onclick=()=>{
    const k=btn.dataset.nav;
    if(k==='back'||k==='home'){ gbPadSend(fr,'Escape',true); gbPadSend(fr,'Escape',false);
      if(k==='home'){ const w=b.closest('.dwin'); if(w) sysMin(w,w.dataset.app); toast('回到主屏幕'); }
      else if(state) state.textContent='已返回'; }
    else { openWin('taskmgr'); }
  }; });
  /* 应用内错误 / 震动 / 系统桥回传 */
  const onMsg=e=>{ const d=e.data||{}; if(d.gbt!=='sys'||e.source!==fr.contentWindow) return;
    if(d.act==='vibrate'&&navigator.vibrate) navigator.vibrate(d.ms||20);
    else if(d.act==='apperr'&&state) state.textContent='应用提示：'+String(d.msg||'').slice(0,40);
  };
  window.addEventListener('message',onMsg);
  if(state) state.textContent='应用正在真实运行（不是代码预览）';
}
function gbGameById(id){ return GB_GAMES.find(function(g){return g.id===id;}); }
function gbPhoneWin(b,id){
  const g=gbGameById(id);
  if(g) return gbPhoneShell(b,g,g.orient);
  const a=gbtApp(id);
  if(a) return gbPhoneShell(b,{name:a.name,icon:a.icon,html:a.html,css:a.css,js:a.js},a.orient||'portrait');
  b.innerHTML='<div class="gbt-empty">应用不存在</div>';
}
function gbGameCenter(b){
  b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🎮 游戏中心 · 点开就是游戏，不是代码</b>'+
   '<div class="gbt-hint">这些游戏是真实的 canvas 应用：JS 在应用窗口里执行、画面实时绘制、支持键盘 / 触摸 / 虚拟手柄 / 震动，最高分写进系统存档。打开时自动套上手机外壳（状态栏、三键导航、横竖屏、沉浸全屏）。</div>'+
   '<div class="gb-gcards">'+GB_GAMES.map(function(g){return '<div class="gb-gcard"><span>'+g.icon+'</span>'+
     '<div><b>'+gbtEsc(g.name)+'</b><small>'+gbtEsc(g.desc)+'</small></div>'+
     '<button data-gg="'+g.id+'" class="gp">▶ 运行游戏</button></div>';}).join('')+'</div></div>'+
   '<div class="gbt-sec"><b>把自己的应用也变成手机游戏</b><div class="gbt-row">'+
     '<select id="gcSel" style="flex:1;min-width:140px"></select>'+
     '<button id="gcPick" class="gp">📱 用手机形态运行</button>'+
     '<button id="gcMaker">✚ 去创建功能</button></div>'+
     '<div class="gbt-hint">任意 .gbapk 安装包、导入的 .html / .js 文件都能以「手机 App」形态运行：状态栏 + 导航键 + 虚拟手柄，里面长什么样就渲染成什么样，不再显示源码。</div></div></div>';
  b.querySelectorAll('[data-gg]').forEach(function(x){ x.onclick=()=>openWin(x.dataset.gg); });
  $('gcMaker').onclick=()=>openWin('maker');
  const list=gbtAllApps().filter(function(a){return !a.sys;});
  $('gcSel').innerHTML=list.length?list.map(function(a){return '<option value="'+gbtEsc(a.id)+'">'+gbtEsc(a.name)+'</option>';}).join(''):'<option value="">（还没有安装的应用）</option>';
  $('gcPick').onclick=()=>{ const id=$('gcSel').value;
    if(!id){ toast('先到「下载中心」装一个应用'); return openWin('store'); }
    openWin(id);
    const w=$('dw_'+id), a=gbtApp(id), bd=w&&w.querySelector('.dw-body');
    if(a&&bd) gbPhoneShell(bd,{name:a.name,icon:a.icon,html:a.html,css:a.css,js:a.js},'portrait');
  };
}
/* 任意 .gbapk 应用的窗口里加「以手机 App 运行」按钮 */
const _gbPrevAppWin=gbtAppWin;
gbtAppWin=function(b,id){
  const a=gbtApp(id); if(!a) return _gbPrevAppWin(b,id);
  if(a.mode==='game'||a.game) return gbPhoneShell(b,{name:a.name,icon:a.icon,html:a.html,css:a.css,js:a.js},a.orient||'portrait');
  _gbPrevAppWin(b,id);
  const bar=b.querySelector('.gbt-appbar');
  if(!bar) return;
  const btn=document.createElement('button'); btn.dataset.aa='phone'; btn.textContent='📱 手机形态运行';
  bar.appendChild(btn);
  btn.onclick=()=>gbPhoneShell(b,{name:a.name,icon:a.icon,html:a.html,css:a.css,js:a.js},a.orient||'portrait');
};
/* 游戏中心 / 内置游戏接管窗口渲染 */
const _gbPrevWinBody=renderWinBody;
renderWinBody=function(el,id){
  const b=el.querySelector('.dw-body');
  if(id==='gamecenter'){ b.style.padding=''; return gbGameCenter(b); }
  if(gbGameById(id)){ b.style.padding=''; return gbPhoneWin(b,id); }
  return _gbPrevWinBody(el,id);
};
/* 导入的 .js / .gbapk 带游戏内容时，安装后直接以游戏形态跑，不再显示源码 */
const _gbPrevParse=gbtParsePkg;
gbtParsePkg=function(text,filename){
  const j=_gbPrevParse(text,filename);
  const ext=(filename||'').split('.').pop().toLowerCase();
  if(ext==='js'&&!j.mode){
    const src=String(text||'').replace(/<\/script/gi,'<\\/script');
    j.mode='game'; j.icon='🎮';
    j.html='<canvas id="cv" width="320" height="420" style="width:100%;display:block;background:#0f172a"></canvas><div id="gbLog" style="display:none"></div>';
    j.js="var o=document.getElementById('gbLog'),l=console.log;console.log=function(){o.textContent+=Array.from(arguments).join(' ')+'\\n'};try{"+
      src+"}catch(e){o.textContent+=e.message}console.log=l;";
  }
  return j;
};
/* 记录包的运行形态 */
const _gbPrevInstall=gbtInstall;
gbtInstall=function(pkg,from){
  const ok=_gbPrevInstall(pkg,from);
  if(ok&&pkg&&pkg.mode&&pkg.type!=='rom'&&GBT.apps.length){ const a=GBT.apps[GBT.apps.length-1];
    a.mode=pkg.mode; a.orient=pkg.orient||''; gbtSaveApps(); }
  return ok;
};
/* 「创建功能」里写的代码，一键变成手机上的游戏画面，而不是停在代码框 */
const _gbPrevMaker=gbtMakerWin;
gbtMakerWin=function(b,el){
  _gbPrevMaker(b,el);
  const row=b.querySelector('#gmPreview')?.parentElement;
  if(!row) return;
  const run=document.createElement('button'); run.className='gp'; run.textContent='🎮 像手机一样运行';
  row.appendChild(run);
  run.onclick=()=>{
    const p={name:$('gmName').value.trim()||'我的游戏',icon:$('gmIcon').value.trim()||'🎮',
      html:$('gmHtml').value,css:$('gmCss').value,js:$('gmJs').value};
    gbPhoneShell(b,p,'portrait');
    const tools=b.querySelector('.gb-ph-tools');
    if(tools){ const back=document.createElement('button'); back.textContent='‹ 返回代码';
      tools.appendChild(back); back.onclick=()=>_gbPrevMaker(b,el); }
    toast('已按里面的样子运行成游戏，不再是代码');
  };
};
if(typeof gbtApplyUI==='function'&&$('desk')) gbtApplyUI();

/* ==========================================================
   文件管理器 · 真实目录系统（可自己新建 / 重装 / 管理文件夹）
   文件夹树、文本文件、回收站、复制剪切粘贴、拖拽、搜索、排序、
   收藏、属性、批量操作、导入导出、存储统计，全部真实持久化
   ========================================================== */
const FM={
  folders:D.get('gbt_fm_folders',[{path:'/',name:'此电脑',parent:'',at:0,color:'',star:false}]),
  trash:D.get('gbt_fm_trash',[]), star:D.get('gbt_fm_star',[]), recent:D.get('gbt_fm_recent',[]),
  cur:'/', view:D.get('gbt_fm_view','list'), sort:D.get('gbt_fm_sort','name'),
  hidden:D.get('gbt_fm_hidden',false), q:'', sel:[], clip:null, hist:[], back:[],
  get docs(){ return DESK.docs||{}; }
};
function fmSave(){
  D.set('gbt_fm_folders',FM.folders); D.set('gbt_fm_trash',FM.trash);
  D.set('gbt_fm_star',FM.star); D.set('gbt_fm_recent',FM.recent);
  D.set('gbt_fm_view',FM.view); D.set('gbt_fm_sort',FM.sort); D.set('gbt_fm_hidden',FM.hidden);
}
function fmPath(p,name){ return (p==='/'?'':'/')+'/' ; }
function fmReal(){ const c=FM.cur;
  return (c==='/'||c==='__trash__'||c==='__star__'||c==='__recent__')?'/':c; }
function fmFull(parent,name){
  if(!parent||parent.charAt(0)==='_') parent='/';
  return (parent==='/'?'':'/'+parent.replace(/^\//,''))+'/'+name;
}
function fmFolderPath(){ return FM.cur; }
function fmDirs(){ return FM.folders.filter(f=>f.path!=='/'); }
function fmChildren(path){ return fmDirs().filter(f=>f.parent===path); }
function fmFiles(path){ return (GBT.files||[]).filter(f=>(f.folder||'/')===path); }
function fmRec(name){ return (GBT.files||[]).find(f=>f.name===name); }
function fmUnique(name){
  let n=name,i=1,dot=n.lastIndexOf('.');
  while(fmRec(n)){ n=dot>0?name.slice(0,dot)+'('+i+')'+name.slice(dot):name+'('+i+')'; i++; }
  return n;
}
async function fmPut(o){ await GBTFS.init(); await GBTFS.put(o); await gbtRefreshFiles(); }
async function fmRename(name,to){
  const rec=await GBTFS.get(name); if(!rec) return '找不到 '+name;
  to=fmUnique(to); await GBTFS.del(name); await fmPut(Object.assign({},rec,{name:to,at:Date.now()}));
  FM.star=FM.star.map(x=>x===name?to:x); fmSave(); return '已重命名为 '+to;
}
async function fmDel(names){
  names=[].concat(names||[]); let n=0;
  for(const name of names){ const rec=await GBTFS.get(name); if(!rec) continue;
    FM.trash.push({kind:'file',rec:rec,at:Date.now()}); await GBTFS.del(name); n++; }
  fmSave(); await gbtRefreshFiles(); return '已把 '+n+' 个文件放进回收站';
}
async function fmRestore(i){
  const t=i===undefined?FM.trash.length-1:i, it=FM.trash[t]; if(!it) return '回收站是空的';
  if(it.kind==='file'){ const name=fmUnique(it.rec.name); await fmPut(Object.assign({},it.rec,{name:name,at:Date.now()})); }
  else { FM.folders.push(it.folder); fmSave(); }
  FM.trash.splice(t,1); fmSave(); await gbtRefreshFiles(); return '已还原 '+((it.rec&&it.rec.name)||(it.folder&&it.folder.name)||'项目');
}
async function fmPaste(){
  if(!FM.clip||!FM.clip.names.length) return '剪贴板里没有文件';
  let n=0;
  for(const name of FM.clip.names){ const rec=await GBTFS.get(name); if(!rec) continue;
    const to=fmUnique(rec.name);
    await fmPut(Object.assign({},rec,{name:to,folder:fmReal(),at:Date.now()}));
    if(FM.clip.mode==='cut') await GBTFS.del(name);
    n++; }
  const mode=FM.clip.mode; FM.clip=null; await gbtRefreshFiles();
  return (mode==='cut'?'已移动 ':'已复制 ')+n+' 个文件到 '+fmReal();
}
async function fmSetFolder(names,path){
  let n=0; for(const name of [].concat(names)){ const rec=await GBTFS.get(name); if(!rec) continue;
    await fmPut(Object.assign({},rec,{folder:path,at:Date.now()})); n++; }
  return '已把 '+n+' 个文件移动到 '+path;
}
function fmAddRecent(name){ FM.recent=[name].concat(FM.recent.filter(x=>x!==name)).slice(0,20); fmSave(); }
function fmSize(n){ return n>1048576?(n/1048576).toFixed(1)+' MB':(n>1024?(n/1024).toFixed(1)+' KB':n+' B'); }
function fmIcon(f){
  const e=(f.name.split('.').pop()||'').toLowerCase();
  if(/^(png|jpg|jpeg|gif|webp|bmp|svg)$/.test(e)) return '🖼';
  if(/^(mp4|webm|mov|avi|mkv)$/.test(e)) return '🎬';
  if(/^(mp3|wav|ogg|m4a)$/.test(e)) return '🎵';
  if(/^(gbapk|gbrom|gbui)$/.test(e)) return '📦';
  if(/^(pdf)$/.test(e)) return '📕';
  if(/^(zip|rar|7z|tar|gz)$/.test(e)) return '🗜';
  if(/^(js|json|css|html|htm|py|java|c|cpp|xml|log|md|txt|csv)$/.test(e)) return '📄';
  return '📃';
}
function fmCrumb(path){
  if(path==='/') return '<button data-fp="/">此电脑</button>';
  const parts=path.replace(/^\//,'').split('/'); let acc='';
  return '<button data-fp="/">此电脑</button>'+parts.map((p,i)=>{ acc+='/'+p;
    return '<span>›</span><button data-fp="'+gbtEsc(acc)+'">'+gbtEsc(p)+'</button>'; }).join('');
}
function fmSort(a,b){
  const k=FM.sort;
  if(k==='size') return (b.size||0)-(a.size||0);
  if(k==='at') return (b.at||0)-(a.at||0);
  if(k==='type') return String(a.type||'').localeCompare(String(b.type||''));
  return String(a.name).localeCompare(String(b.name),'zh-CN');
}
function fmItemFile(f,i){
  const on=FM.sel.indexOf(f.name)>-1, st=FM.star.indexOf(f.name)>-1;
  return '<div class="fm-item'+(on?' sel':'')+'" data-fi="'+gbtEsc(f.name)+'" draggable="true">'+
    '<span class="fm-ico">'+fmIcon(f)+'</span><div class="fm-t"><b>'+gbtEsc(f.name)+'</b>'+
    '<small>'+fmSize(f.size||0)+' · '+new Date(f.at||Date.now()).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})+'</small></div>'+
    (st?'<span class="fm-star on">★</span>':'')+'</div>';
}
function fmItemDir(d){
  return '<div class="fm-item fm-dir" data-fd="'+gbtEsc(d.path)+'" draggable="true">'+
    '<span class="fm-ico" style="color:'+gbtEsc(d.color||'#fbbf24')+'">📁</span>'+
    '<div class="fm-t"><b>'+gbtEsc(d.name)+'</b><small>文件夹 · '+fmChildren(d.path).length+' 个子目录 · '+fmFiles(d.path).length+' 个文件</small></div>'+
    (d.star?'<span class="fm-star on">★</span>':'')+'</div>';
}
function gbtFileMgrWin(b){
  b.style.padding='0'; b.classList.add('fm-body');
  const w0=b.closest('.dwin');
  if(w0&&!w0.classList.contains('max')){ w0.style.width='780px'; w0.style.height='540px'; w0.style.maxWidth='94%'; }
  const root=()=>GBTFS.init().then(()=>gbtRefreshFiles());
  const draw=()=>{
    if(!b.isConnected) return;
    const dirs=fmChildren(FM.cur).sort((a,c)=>a.name.localeCompare(c.name,'zh-CN'));
    let files=fmFiles(FM.cur);
    if(FM.q) files=files.filter(f=>f.name.toLowerCase().indexOf(FM.q.toLowerCase())>-1);
    files=files.slice().sort(fmSort);
    if(FM.hidden) files=files.filter(f=>f.name.charAt(0)!=='.');
    const inTrash=FM.cur==='__trash__', inStar=FM.cur==='__star__', inRecent=FM.cur==='__recent__';
    const list=inTrash?[]:(inStar?files.filter(f=>FM.star.indexOf(f.name)>-1):
      (inRecent?files.filter(f=>FM.recent.indexOf(f.name)>-1):files));
    const title=inTrash?'🗑 回收站':(inStar?'★ 收藏夹':(inRecent?'◷ 最近文件':(FM.cur==='/'?'此电脑':FM.cur.split('/').pop())));
    const bytes=(GBT.files||[]).reduce((n,f)=>n+(f.size||0),0);
    b.innerHTML='<div class="fm-bar"><button id="fmBack" title="后退">‹</button><button id="fmUp" title="上一级">↑</button>'+
      '<div class="fm-crumb">'+fmCrumb(inTrash||inStar||inRecent?'/':FM.cur)+'<span>›</span><b>'+gbtEsc(title)+'</b></div>'+
      '<input id="fmQ" placeholder="🔍 搜索当前目录" value="'+gbtEsc(FM.q)+'"></div>'+
      '<div class="fm-tools">'+
        '<button id="fmMk" class="gp">＋ 新建文件夹</button><button id="fmNewTxt">＋ 新建文本</button>'+
        '<button id="fmImp">📥 导入文件</button><input type="file" id="fmFile" multiple style="display:none">'+
        '<button id="fmCopy">⧉ 复制</button><button id="fmCut">✂ 剪切</button><button id="fmPaste">📋 粘贴</button>'+
        '<button id="fmRen">✎ 重命名</button><button id="fmDel">🗑 删除</button><button id="fmStar">★ 收藏</button>'+
        '<button id="fmSort">⇅ 排序：'+({name:'名称',size:'大小',at:'时间',type:'类型'}[FM.sort])+'</button>'+
        '<button id="fmView">'+(FM.view==='grid'?'☰ 列表':'▦ 网格')+'</button>'+
        '<button id="fmHide">'+(FM.hidden?'◉ 显示隐藏':'◎ 隐藏隐藏')+'</button>'+
        '<button id="fmSel">☑ 全选</button><button id="fmProp">ⓘ 属性</button>'+
        '<button id="fmExp">⬇ 导出清单</button><button id="fmPack">🗜 导出文件包</button>'+
        '<button id="fmMove">⤳ 移到文件夹</button><button id="fmRestore">↩ 还原</button>'+
        '<button id="fmEmpty">× 清空回收站</button>'+
      '</div>'+
      '<div class="fm-main"><div class="fm-side">'+
        '<div class="fm-sgrp"><b>快捷访问</b>'+
        [['/','🖥 此电脑'],['__star__','★ 收藏夹'],['__recent__','◷ 最近文件'],['__trash__','🗑 回收站']].map(x=>
          '<button data-go="'+x[0]+'" class="'+(FM.cur===x[0]?'on':'')+'">'+x[1]+'</button>').join('')+'</div>'+
        '<div class="fm-sgrp"><b>我的文件夹</b>'+(fmDirs().length?fmDirs().map(d=>
          '<button data-go="'+gbtEsc(d.path)+'" class="'+(FM.cur===d.path?'on':'')+'" style="padding-left:'+(8+(d.path.split('/').length-2)*10)+'px">📁 '+gbtEsc(d.name)+'</button>').join(''):'<small>还没有文件夹，点上面「＋ 新建文件夹」</small>')+'</div>'+
        '<div class="fm-sgrp"><b>存储</b><small>已用 '+fmSize(bytes)+' · '+GBTSafeCount(GBT.files||[])+' 个文件 · '+fmDirs().length+' 个文件夹</small>'+
        '<div class="fm-bar-bg"><i style="width:'+Math.min(100,bytes/1048576/10*100)+'%"></i></div></div></div>'+
      '<div class="fm-content"><div class="fm-list '+FM.view+'" id="fmList">'+
        (inTrash? (FM.trash.length?FM.trash.map((t,i)=>'<div class="fm-item" data-rt="'+i+'"><span class="fm-ico">'+(t.kind==='folder'?'📁':fmIcon(t.rec))+'</span>'+
          '<div class="fm-t"><b>'+gbtEsc((t.rec&&t.rec.name)||(t.folder&&t.folder.name)||'项目')+'</b><small>删除于 '+new Date(t.at).toLocaleString('zh-CN')+'</small></div></div>').join(''):'<div class="gbt-empty">回收站是空的</div>') :
         (FM.cur==='/'||!inStar&&!inRecent?dirs.map(fmItemDir).join(''):'')+
         (list.length?list.map(fmItemFile).join(''):(!dirs.length?'<div class="gbt-empty">这个文件夹还是空的，可以导入文件或新建文本</div>':'')))+
      '</div><div class="fm-status"><span>'+(inTrash?FM.trash.length:(dirs.length+list.length))+' 个项目</span>'+
        '<span>已选 '+FM.sel.length+'</span><span>路径：'+gbtEsc(FM.cur)+'</span>'+
        '<span>'+(FM.clip?FM.clip.mode==='cut'?'剪切 ':'复制 '+FM.clip.names.length+' 项':'剪贴板空')+'</span></div></div></div>'+
      '<div class="fm-menu" id="fmMenu"></div>';
    const go=(p)=>{ FM.hist.push(FM.cur); FM.cur=p; FM.q=''; FM.sel=[]; draw(); };
    b.querySelectorAll('[data-go]').forEach(x=>x.onclick=()=>go(x.dataset.go));
    b.querySelectorAll('[data-fp]').forEach(x=>x.onclick=()=>go(x.dataset.fp));
    $('fmBack').onclick=()=>{ if(FM.hist.length){ FM.back.push(FM.cur); FM.cur=FM.hist.pop(); FM.q=''; draw(); } else toast('已经在最前了'); };
    $('fmUp').onclick=()=>{ const p=FM.cur==='/'?'/':FM.cur.split('/').slice(0,-1).join('/')||'/'; go(p); };
    $('fmQ').oninput=e=>{ FM.q=e.target.value; draw(); const q=b.querySelector('#fmQ'); if(q){ q.focus(); q.setSelectionRange(q.value.length,q.value.length); } };
    const picked=()=>FM.sel.length?FM.sel.slice():null;
    const need=()=>{ if(!FM.sel.length){ toast('先选中一个文件或文件夹'); return null; } return FM.sel.slice(); };
    $('fmMk').onclick=()=>{ const n=(prompt('新文件夹名称','新建文件夹')||'').trim(); if(!n) return;
      const base=fmReal(), p=fmFull(base,n);
      if(FM.folders.some(f=>f.path===p)){ toast('这个文件夹已存在'); return; }
      FM.folders.push({path:p,name:n,parent:base,at:Date.now(),color:'',star:false});
      if(FM.cur!==base) FM.cur=base;
      fmSave(); sysNotify('文件管理器','已新建文件夹 '+n); draw(); toast('✓ 已新建文件夹 '+n); };
    $('fmNewTxt').onclick=async()=>{ const n=(prompt('文本文件名','新建文本.txt')||'').trim(); if(!n) return;
      const name=fmUnique(n); await fmPut({name:name,type:'txt',size:0,at:Date.now(),text:true,data:'',folder:fmReal()});
      draw(); toast('✓ 已新建 '+name+'，双击可以编辑'); };
    $('fmImp').onclick=()=>$('fmFile').click();
    $('fmFile').onchange=async e=>{ const fs=[...e.target.files]; e.target.value='';
      if(!fs.length) return; await GBTFS.init();
      for(const f of fs){ if(f.size>6*1024*1024){ toast(f.name+' 超过 6MB'); continue; }
        const ext=(f.name.split('.').pop()||'').toLowerCase();
        const isText=/^(txt|md|js|json|html|htm|css|csv|xml|py|java|c|cpp|log|gbapk|gbrom|gbui)$/.test(ext);
        const data=await new Promise(r=>{ const rd=new FileReader(); rd.onload=()=>r(rd.result); rd.onerror=()=>r('');
          isText?rd.readAsText(f):rd.readAsDataURL(f); });
        await GBTFS.put({name:fmUnique(f.name),type:f.type||ext,size:f.size,at:Date.now(),text:isText,data:String(data).slice(0,6000000),folder:fmReal()}); }
      await gbtRefreshFiles(); draw(); toast('✓ 已导入 '+fs.length+' 个文件到 '+FM.cur); };
    $('fmCopy').onclick=()=>{ const s=need(); if(!s) return; FM.clip={mode:'copy',names:s}; draw(); toast('已复制 '+s.length+' 项'); };
    $('fmCut').onclick=()=>{ const s=need(); if(!s) return; FM.clip={mode:'cut',names:s}; draw(); toast('已剪切 '+s.length+' 项'); };
    $('fmPaste').onclick=async()=>{ toast(await fmPaste()); draw(); };
    $('fmRen').onclick=async()=>{ const s=need(); if(!s) return;
      const to=(prompt('重命名为',s[0])||'').trim(); if(!to) return; toast(await fmRename(s[0],to)); draw(); };
    $('fmDel').onclick=async()=>{ const s=need(); if(!s) return;
      toast(await fmDel(s)); FM.sel=[]; draw(); };
    $('fmStar').onclick=()=>{ const s=need(); if(!s) return;
      s.forEach(n=>{ const i=FM.star.indexOf(n); i>-1?FM.star.splice(i,1):FM.star.push(n); });
      fmSave(); draw(); toast('已切换收藏'); };
    $('fmSort').onclick=()=>{ const ks=['name','size','at','type']; FM.sort=ks[(ks.indexOf(FM.sort)+1)%ks.length]; fmSave(); draw(); };
    $('fmView').onclick=()=>{ FM.view=FM.view==='grid'?'list':'grid'; fmSave(); draw(); };
    $('fmHide').onclick=()=>{ FM.hidden=!FM.hidden; fmSave(); draw(); };
    $('fmSel').onclick=()=>{ const all=[...b.querySelectorAll('[data-fi]')].map(x=>x.dataset.fi);
      FM.sel=FM.sel.length?[]:all; draw(); };
    $('fmProp').onclick=async()=>{ const s=need(); if(!s) return; const r=await GBTFS.get(s[0]); if(!r) return;
      sysNotify('文件属性',r.name+' · '+fmSize(r.size||0)+' · '+(r.type||'文件')+' · '+new Date(r.at).toLocaleString('zh-CN')+' · 位置 '+(r.folder||'/'));
      toast('属性已发到通知中心'); };
    $('fmExp').onclick=()=>{ const lines=['GPT ALL OS 文件清单 · '+new Date().toLocaleString('zh-CN'),'',
      '文件夹：'].concat(FM.folders.map(f=>'  '+f.path)).concat(['','文件：'])
      .concat((GBT.files||[]).map(f=>'  '+(f.folder||'/')+'/'+f.name+'  '+fmSize(f.size||0)));
      gbtDownload('文件清单.txt',lines.join('\n'),'text/plain;charset=utf-8'); toast('已导出文件清单'); };
    $('fmPack').onclick=async()=>{ const names=FM.sel.length?FM.sel:(GBT.files||[]).filter(f=>(f.folder||'/')===FM.cur).map(f=>f.name);
      const pack={type:'gbpack',name:'文件包',folders:FM.folders,files:[]};
      for(const n of names){ const r=await GBTFS.get(n); if(r) pack.files.push(r); }
      gbtDownload('GPT-ALL-文件包.json',JSON.stringify(pack,null,2),'application/json;charset=utf-8');
      toast('已导出 '+pack.files.length+' 个文件的文件包（可再导入）'); };
    $('fmMove').onclick=async()=>{ const s=need(); if(!s) return;
      const ds=fmDirs().map((d,i)=>(i+1)+'. '+d.path).join('\n');
      const n=prompt('移到哪个文件夹（输入编号）：\n1. /（根目录）\n'+ds,'1'); if(!n) return;
      const p=(+n===1)?'/':(fmDirs()[(+n)-2]||{}).path; if(!p) return;
      toast(await fmSetFolder(s,p)); FM.sel=[]; draw(); };
    $('fmRestore').onclick=async()=>{ toast(await fmRestore()); draw(); };
    $('fmEmpty').onclick=()=>{ if(!confirm('清空回收站？里面的文件将无法还原。')) return;
      FM.trash=[]; fmSave(); draw(); toast('回收站已清空'); };
    /* 选中 / 双击打开 / 右键菜单 / 拖拽 */
    const items=[...b.querySelectorAll('[data-fi],[data-fd],[data-rt]')];
    items.forEach(el=>{
      el.onclick=e=>{ const n=el.dataset.fi; if(!n) return;
        if(e.ctrlKey||e.metaKey){ const i=FM.sel.indexOf(n); i>-1?FM.sel.splice(i,1):FM.sel.push(n); }
        else FM.sel=[n]; draw(); };
      el.ondblclick=async()=>{
        if(el.dataset.fd){ go(el.dataset.fd); return; }
        if(el.dataset.rt){ toast(await fmRestore(+el.dataset.rt)); draw(); return; }
        const n=el.dataset.fi, r=await GBTFS.get(n); if(!r) return; fmAddRecent(n);
        if(r.text&&/^(txt|md|json|js|html|htm|css|csv|log|gbapk|gbrom|gbui)$/i.test(n.split('.').pop())){
          GBT.viewFile={name:n}; openWin('viewer'); }
        else { GBT.viewFile={name:n}; openWin('viewer'); }
      };
      el.oncontextmenu=e=>{ e.preventDefault(); FM.sel=el.dataset.fi?[el.dataset.fi]:[];
        const m=$('fmMenu'); if(!m) return;
        m.innerHTML='<button data-m="open">👁 打开</button><button data-m="ren">✎ 重命名</button>'+
          '<button data-m="copy">⧉ 复制</button><button data-m="cut">✂ 剪切</button>'+
          '<button data-m="del">🗑 删除</button><button data-m="star">★ 收藏</button>'+
          '<button data-m="prop">ⓘ 属性</button><button data-m="dl">↓ 下载</button>'+
          '<button data-m="install">📦 装进系统</button><button data-m="move">⤳ 移到…</button>';
        m.style.display='block'; m.style.left=Math.min(e.clientX,window.innerWidth-180)+'px';
        m.style.top=Math.min(e.clientY,window.innerHeight-280)+'px';
        m.querySelectorAll('[data-m]').forEach(x=>x.onclick=async()=>{ const k=x.dataset.m; m.style.display='none';
          if(k==='open') el.ondblclick();
          else if(k==='ren')$('fmRen').click(); else if(k==='del')$('fmDel').click();
          else if(k==='copy')$('fmCopy').click(); else if(k==='cut')$('fmCut').click();
          else if(k==='star')$('fmStar').click(); else if(k==='prop')$('fmProp').click();
          else if(k==='move')$('fmMove').click();
          else if(k==='dl'){ const r=await GBTFS.get(FM.sel[0]); if(r){ if(r.text)gbtDownload(r.name,r.data,'text/plain;charset=utf-8');
            else { const a=document.createElement('a'); a.href=r.data; a.download=r.name; a.click(); } } }
          else if(k==='install'){ const r=await GBTFS.get(FM.sel[0]); if(r&&r.text){ try{
              const p=gbtParsePkg(r.data,r.name); gbtInstall(p,'文件管理器'); toast('✓ 已装进系统'); }catch(err){ toast(err.message); } } }
        });
      };
      el.ondragstart=e=>{ e.dataTransfer.setData('text/plain',el.dataset.fi||el.dataset.fd||''); };
      el.ondragover=e=>e.preventDefault();
      el.ondrop=async e=>{ e.preventDefault(); const from=e.dataTransfer.getData('text/plain');
        if(el.dataset.fd&&from){ toast(await fmSetFolder(from,el.dataset.fd)); draw(); } };
    });
    const cv=b.querySelector('.fm-content');
    if(cv) cv.onclick=e=>{ if(e.target===cv||e.target.className==='fm-list'){ FM.sel=[]; const m=$('fmMenu'); if(m)m.style.display='none'; draw(); } };
  };
  draw(); root().then(draw);
  /* 拖文件进窗口即可导入到当前目录 */
  b.ondragover=e=>e.preventDefault();
  b.ondrop=async e=>{ e.preventDefault(); if(e.target.closest('.fm-item')) return;
    const fs=[...e.dataTransfer.files]; if(!fs.length) return;
    await gbtImportFiles(fs);
    for(const f of fs){ const r=await GBTFS.get(f.name); if(r) await GBTFS.put(Object.assign({},r,{folder:fmReal()})); }
    await gbtRefreshFiles(); draw(); toast('✓ 已拖入 '+fs.length+' 个文件'); };
}
function GBTSafeCount(a){ return Array.isArray(a)?a.length:0; }
/* 功能中心 / 100+ 功能调用的文件系统 API */
const FM_API={
  open(p){ FM.cur=p||'/'; FM.q=''; const w=$('dw_files'); if(w) renderWinBody(w,'files'); else { openWin('files'); }
    return '已打开 '+(FM.cur==='/'?'此电脑':FM.cur); },
  mkdir(name){ const n=(name||'新建文件夹'), base=fmReal(), p=fmFull(base,n);
    if(FM.folders.some(f=>f.path===p)) return '文件夹已存在：'+p;
    FM.folders.push({path:p,name:n,parent:base,at:Date.now(),color:'',star:false}); fmSave();
    const w=$('dw_files'); if(w) renderWinBody(w,'files'); sysNotify('文件管理器','新建文件夹 '+n); return '✓ 新建文件夹 '+p; },
  mkdirDeep(){ const base=['文档','图片','视频','音乐','下载','应用','游戏','备份'];
    let n=0; base.forEach(x=>{ const p='/'+x; if(!FM.folders.some(f=>f.path===p)){
      FM.folders.push({path:p,name:x,parent:'/',at:Date.now()+n,color:'',star:false}); n++; } });
    fmSave(); const w=$('dw_files'); if(w) renderWinBody(w,'files'); return '✓ 已建好 '+n+' 个常用文件夹（文档/图片/视频/音乐/下载/应用/游戏/备份）'; },
  rmdir(){ const ds=fmDirs(); if(!ds.length) return '还没有文件夹'; const d=ds[ds.length-1];
    FM.folders=FM.folders.filter(f=>f.path!==d.path&&f.parent!==d.path);
    FM.trash.push({kind:'folder',folder:d,at:Date.now()}); fmSave();
    const w=$('dw_files'); if(w) renderWinBody(w,'files'); return '已删除文件夹 '+d.path+'（可在回收站还原）'; },
  color(){ const ds=fmDirs(); if(!ds.length) return '还没有文件夹';
    const cols=['#fbbf24','#60a5fa','#34d399','#f472b6','#a78bfa','#fb7185'];
    const d=ds[Math.floor(Math.random()*ds.length)]; d.color=cols[Math.floor(Math.random()*cols.length)];
    fmSave(); const w=$('dw_files'); if(w) renderWinBody(w,'files'); return '✓ '+d.name+' 文件夹已换色'; },
  starDir(){ const ds=fmDirs(); if(!ds.length) return '还没有文件夹'; const d=ds[0]; d.star=!d.star; fmSave();
    return '✓ '+(d.star?'已收藏 ':'已取消收藏 ')+d.name; },
  newTxt(){ const name=fmUnique('新建文本.txt'); fmPut({name:name,type:'txt',size:0,at:Date.now(),text:true,data:'',folder:fmReal()});
    return '✓ 已新建 '+name+' 到 '+FM.cur; },
  async del(){ const f=(GBT.files||[]).find(x=>(x.folder||'/')===FM.cur);
    return f?await fmDel(f.name):'当前目录没有文件'; },
  async restore(){ return await fmRestore(); },
  emptyTrash(){ const n=FM.trash.length; FM.trash=[]; fmSave(); const w=$('dw_files'); if(w) renderWinBody(w,'files'); return '已清空回收站（'+n+' 项）'; },
  sort(k){ FM.sort=k||'name'; fmSave(); const w=$('dw_files'); if(w) renderWinBody(w,'files'); return '排序已切换为 '+FM.sort; },
  view(){ FM.view=FM.view==='grid'?'list':'grid'; fmSave(); const w=$('dw_files'); if(w) renderWinBody(w,'files'); return '视图：'+FM.view; },
  hidden(){ FM.hidden=!FM.hidden; fmSave(); return '隐藏文件已'+(FM.hidden?'隐藏':'显示'); },
  stats(){ const fs=GBT.files||[], b=fs.reduce((n,f)=>n+(f.size||0),0);
    return fs.length+' 个文件 · '+fmDirs().length+' 个文件夹 · '+fmSize(b)+' · 回收站 '+FM.trash.length+' 项'; },
  trash(){ FM.cur='__trash__'; const w=$('dw_files'); if(w) renderWinBody(w,'files'); else openWin('files');
    return '已打开回收站，'+FM.trash.length+' 项'; },
  star(){ FM.cur='__star__'; const w=$('dw_files'); if(w) renderWinBody(w,'files'); else openWin('files');
    return '已打开收藏夹，'+FM.star.length+' 个星标'; },
  recent(){ FM.cur='__recent__'; const w=$('dw_files'); if(w) renderWinBody(w,'files'); else openWin('files'); return '已打开最近文件'; },
  root(){ FM.cur='/'; const w=$('dw_files'); if(w) renderWinBody(w,'files'); else openWin('files'); return '已回到此电脑'; },
  search(){ FM.q=''; openWin('files'); return '文件管理器已打开，可在搜索框查找'; },
  export(){ const lines=FM.folders.map(f=>f.path).concat((GBT.files||[]).map(f=>(f.folder||'/')+'/'+f.name));
    gbtDownload('文件清单.txt',lines.join('\n'),'text/plain;charset=utf-8'); return '已导出 '+lines.length+' 行清单'; },
  async copyFirst(){ const f=(GBT.files||[])[0]; if(!f) return '还没有文件';
    FM.clip={mode:'copy',names:[f.name]}; return '已复制 '+f.name+'，到目标目录点粘贴'; },
  async paste(){ return await fmPaste(); },
  async moveFirst(){ const f=(GBT.files||[])[0], d=fmDirs()[0]; if(!f||!d) return '需要至少一个文件和一个文件夹';
    return await fmSetFolder(f.name,d.path); },
  async renameFirst(){ const f=(GBT.files||[])[0]; if(!f) return '还没有文件';
    return await fmRename(f.name,'重命名_'+f.name); },
  starFirst(){ const f=(GBT.files||[])[0]; if(!f) return '还没有文件';
    const i=FM.star.indexOf(f.name); i>-1?FM.star.splice(i,1):FM.star.push(f.name); fmSave();
    return (i>-1?'已取消收藏 ':'已收藏 ')+f.name; },
  async propFirst(){ const f=(GBT.files||[])[0]; if(!f) return '还没有文件';
    const r=await GBTFS.get(f.name); sysNotify('文件属性',r.name+' · '+fmSize(r.size||0)+' · '+(r.type||'文件'));
    return r.name+' · '+fmSize(r.size||0); },
  async pack(){ const recs=[]; for(const f of (GBT.files||[]).slice(0,20)){ const r=await GBTFS.get(f.name); if(r) recs.push(r); }
    gbtDownload('GPT-ALL-文件包.json',JSON.stringify({type:'gbpack',folders:FM.folders,files:recs},null,2),'application/json;charset=utf-8');
    return '已打包 '+recs.length+' 个文件'; },
  async importPack(text){ let p; try{ p=JSON.parse(text); }catch(e){ return '不是有效的文件包'; }
    let n=0; for(const r of (p.files||[])){ await GBTFS.put(Object.assign({},r,{name:fmUnique(r.name)})); n++; }
    (p.folders||[]).forEach(f=>{ if(!FM.folders.some(x=>x.path===f.path)) FM.folders.push(f); });
    fmSave(); await gbtRefreshFiles(); return '✓ 已导入文件包：'+n+' 个文件'; },
  count(){ return (GBT.files||[]).length+' 个文件 / '+fmDirs().length+' 个文件夹 / '+FM.trash.length+' 回收站项'; }
};
/* 接管「文件」入口，让原来的文件窗口升级成真实文件管理器 */
gbtFilesWin=function(b){ return gbtFileMgrWin(b); };
SYS_APPS.files={name:'文件管理器',icon:'📁'};
GBT_SYS.files={name:'文件管理器',icon:'📁'};
WIN_APPS.files={name:'文件管理器',icon:'📁'};
gbtRegisterApps();

/* ==========================================================
   设备形态与风格 · 同一台虚拟机可以变成不同设备的样子
   手机 / 平板 / 折叠屏 / 笔记本 / 桌面 / 电视 / 车机 / 手表
   + 10 套视觉风格（玻璃、纸质、霓虹、赛博、复古、极简…）
   ========================================================== */
const GBX_FORMS=[
 {id:'desktop',name:'桌面电脑',icon:'🖥',desc:'宽屏窗口、任务栏置底、可拖动多窗口',accent:'#7c3aed'},
 {id:'phone',name:'智能手机',icon:'📱',desc:'竖长屏、刘海状态栏、底部三键导航',accent:'#34d399'},
 {id:'tablet',name:'平板电脑',icon:'▭',desc:'方正大屏、居中 Dock、适合分屏',accent:'#60a5fa'},
 {id:'fold',name:'折叠屏',icon:'⧉',desc:'窄长双屏、中间折痕、可展开',accent:'#a78bfa'},
 {id:'laptop',name:'笔记本',icon:'💻',desc:'16:10 屏、紧凑任务栏',accent:'#22d3ee'},
 {id:'tv',name:'智能电视',icon:'📺',desc:'超大图标、遥控器式大按钮',accent:'#f87171'},
 {id:'car',name:'车机中控',icon:'🚗',desc:'横屏大按钮、驾驶模式简化界面',accent:'#fb923c'},
 {id:'watch',name:'智能手表',icon:'⌚',desc:'小方表盘、圆形图标、极简卡片',accent:'#f472b6'}
];
const GBX_STYLES=[
 {id:'default',name:'原生',icon:'◈',accent:'#7c3aed',wall:'linear-gradient(135deg,#1e1b4b,#4c1d95 55%,#0f172a)',radius:14},
 {id:'glass',name:'毛玻璃',icon:'🪟',accent:'#38bdf8',wall:'linear-gradient(135deg,#0ea5e9,#6366f1 50%,#ec4899)',radius:22},
 {id:'paper',name:'纸质',icon:'📜',accent:'#a16207',wall:'linear-gradient(135deg,#fef3c7,#fde68a 60%,#fcd34d)',radius:6},
 {id:'neon',name:'霓虹',icon:'💡',accent:'#f472b6',wall:'radial-gradient(circle at 30% 20%,#701a75,#0f172a 60%)',radius:18},
 {id:'cyber',name:'赛博',icon:'🛸',accent:'#22d3ee',wall:'linear-gradient(160deg,#020617,#0e7490 70%,#0891b2)',radius:2},
 {id:'retro',name:'复古像素',icon:'👾',accent:'#16a34a',wall:'linear-gradient(135deg,#052e16,#14532d 60%,#1f2937)',radius:0},
 {id:'minimal',name:'极简',icon:'⚪',accent:'#334155',wall:'#f8fafc',radius:10},
 {id:'ocean',name:'深海',icon:'🌊',accent:'#0ea5e9',wall:'linear-gradient(180deg,#0c4a6e,#0284c7 60%,#0369a1)',radius:20},
 {id:'sakura',name:'樱花粉',icon:'🌸',accent:'#ec4899',wall:'linear-gradient(135deg,#fdf2f8,#fbcfe8 60%,#f9a8d4)',radius:24},
 {id:'gold',name:'黑金',icon:'🏆',accent:'#eab308',wall:'linear-gradient(135deg,#0a0a0a,#1c1917 60%,#422006)',radius:8}
];
const GBX_SKINS=[
 {id:'gbtallui',name:'GPT ALL OS',icon:'◈'},{id:'harmony',name:'鸿蒙 HarmonyOS',icon:'🔷'},
 {id:'hyperos',name:'小米 HyperOS',icon:'🟠'},{id:'win11',name:'Windows 11',icon:'🪟'},
 {id:'macos',name:'macOS',icon:'🍎'},{id:'android',name:'原生 Android',icon:'🤖'},
 {id:'win95',name:'Windows 95',icon:'🖼'},{id:'ios',name:'iOS 风格',icon:'🍏'}
];
function gbDevice(){ return D.get('gbt_device','desktop'); }
function gbStyle(){ return GBT.cfg.gstyle||'default'; }
function gbApplyDevice(){
  const d=$('desk'); if(!d) return;
  const f=gbDevice(), s=GBX_STYLES.find(x=>x.id===gbStyle())||GBX_STYLES[0];
  d.dataset.form=f; d.dataset.device=f; d.dataset.gstyle=s.id;
  if(GBT.cfg.gstyle){ d.style.setProperty('--gAccent',s.accent); d.style.setProperty('--gWall',s.wall);
    d.style.setProperty('--gRadius',s.radius+'px'); }
  const nav=$('phoneNav'); if(nav) nav.style.display=(f==='phone'||f==='fold')?'flex':'none';
}
const _gbFormsPrevUI=gbtApplyUI;
gbtApplyUI=function(){ _gbFormsPrevUI(); gbApplyDevice(); };
function gbSetForm(id){
  const f=GBX_FORMS.find(x=>x.id===id); if(!f) return '未知设备形态';
  D.set('gbt_device',id); GBT.cfg.form=id;
  if(id==='phone'||id==='fold') GBT.cfg.skin=GBT.cfg.skin||'harmony';
  gbtSaveCfg(); gbtApplyUI();
  sysNotify('设备形态','已切换为 '+f.name+' · '+f.desc);
  return '✓ 已切换为 '+f.icon+' '+f.name;
}
function gbSetStyle(id){
  const s=GBX_STYLES.find(x=>x.id===id); if(!s) return '未知风格';
  GBT.cfg.gstyle=id; if(id!=='default'){ GBT.cfg.accent=s.accent; GBT.cfg.wall=s.wall; GBT.cfg.radius=s.radius; }
  gbtSaveCfg(); gbtApplyUI(); sysNotify('视觉风格','已应用「'+s.name+'」');
  return '✓ 已应用 '+s.icon+' '+s.name+' 风格';
}
function gbSetSkin(id){
  const s=GBX_SKINS.find(x=>x.id===id); if(!s) return '未知机型皮肤';
  GBT.cfg.skin=id; gbtSaveCfg(); gbtApplyUI(); sysNotify('机型皮肤','已切换为 '+s.name);
  return '✓ 已切换 '+s.icon+' '+s.name;
}
function gbDeviceInfo(){
  const f=GBX_FORMS.find(x=>x.id===gbDevice())||GBX_FORMS[0], s=GBX_STYLES.find(x=>x.id===gbStyle())||GBX_STYLES[0];
  return f.name+' · '+s.name+'风格 · '+(GBT.cfg.skin||'gbtallui')+' 皮肤';
}
/* 系统应用：设备风格中心 */
SYS_WIN.devstyle=function(b){
  const draw=()=>{
    const f=gbDevice(), st=gbStyle(), sk=GBT.cfg.skin||'gbtallui';
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🎨 设备风格中心</b>'+
      '<div class="gbt-hint">同一台虚拟机可以变成不同设备与不同视觉风格；切换后桌面尺寸、任务栏、图标、圆角、壁纸、状态栏都真实改变，并保存进系统配置。当前：<b>'+gbtEsc(gbDeviceInfo())+'</b></div></div>'+
      '<div class="gbt-sec"><b>设备形态</b><div class="gb-cards">'+GBX_FORMS.map(x=>
        '<div class="gb-card'+(x.id===f?' on':'')+'" data-df="'+x.id+'"><span>'+x.icon+'</span><div><b>'+gbtEsc(x.name)+'</b><small>'+gbtEsc(x.desc)+'</small></div></div>').join('')+'</div></div>'+
      '<div class="gbt-sec"><b>视觉风格</b><div class="gb-cards">'+GBX_STYLES.map(x=>
        '<div class="gb-card'+(x.id===st?' on':'')+'" data-ds="'+x.id+'" style="--cc:'+x.accent+'"><span>'+x.icon+'</span><div><b>'+gbtEsc(x.name)+'</b><small>主题色 '+x.accent+' · 圆角 '+x.radius+'px</small></div></div>').join('')+'</div></div>'+
      '<div class="gbt-sec"><b>机型皮肤</b><div class="gb-cards">'+GBX_SKINS.map(x=>
        '<div class="gb-card'+(x.id===sk?' on':'')+'" data-dk="'+x.id+'"><span>'+x.icon+'</span><div><b>'+gbtEsc(x.name)+'</b><small>刷机皮肤 / 窗口与图标样式</small></div></div>').join('')+'</div></div>'+
      '<div class="gbt-sec"><div class="gbt-row"><button id="dvDefault" class="gp">↺ 恢复桌面默认</button>'+
        '<button id="dvRandom">🎲 随机换一套</button><button id="dvInfo">ⓘ 设备信息</button></div></div></div>';
    b.querySelectorAll('[data-df]').forEach(x=>x.onclick=()=>{ toast(gbSetForm(x.dataset.df)); draw(); });
    b.querySelectorAll('[data-ds]').forEach(x=>x.onclick=()=>{ toast(gbSetStyle(x.dataset.ds)); draw(); });
    b.querySelectorAll('[data-dk]').forEach(x=>x.onclick=()=>{ toast(gbSetSkin(x.dataset.dk)); draw(); });
    $('dvDefault').onclick=()=>{ toast(gbSetForm('desktop')+' / '+gbSetStyle('default')); draw(); };
    $('dvRandom').onclick=()=>{ const a=GBX_FORMS[Math.floor(Math.random()*GBX_FORMS.length)],
      s=GBX_STYLES[Math.floor(Math.random()*GBX_STYLES.length)];
      toast(gbSetForm(a.id)+' / '+gbSetStyle(s.id)); draw(); };
    $('dvInfo').onclick=()=>openWin('devices');
  };
  draw();
};
SYS_APPS.devstyle={name:'设备风格中心',icon:'🎨'};
GBT_SYS.devstyle={name:'设备风格中心',icon:'🎨'};
WIN_APPS.devstyle={name:'设备风格中心',icon:'🎨'};
gbtRegisterApps(); gbApplyDevice();

/* ==========================================================
   系统增强包：游戏运行时可插拔 + 150+ 真实可执行功能 + 新小程序
   全部基于已有内核（文件管理器 / 设备风格 / 窗口 / 网络 / 应用 / 游戏）
   ========================================================== */
FEAT_CATS.push('文件管理','设备风格','游戏与娱乐','网络与连接','安全与隐私','多媒体','开发者','系统增强','效率工具');

/* ---------- 游戏运行时：可以直接插进虚拟机 / 从虚拟机拔掉 ---------- */
const GBX_RUNTIME={
  ids:D.get('gbt_runtime_apps',[]),
  get on(){ return this.ids.length>0&&this.ids.every(id=>!!gbtApp(id)); }
};
function gbRuntimeSave(){ D.set('gbt_runtime_apps',GBX_RUNTIME.ids); }
function gbRuntimeInstall(){
  const before=GBX_RUNTIME.ids.filter(id=>!!gbtApp(id));
  const add=[];
  GB_GAMES.forEach(g=>{
    if(before.some(id=>{ const a=gbtApp(id); return a&&a.name===g.name; })) return;
    const ok=gbtInstall({type:'apk',name:g.name,icon:g.icon,version:'1.0',package:'runtime.'+g.id,
      mode:'game',orient:g.orient,html:g.html,css:g.css,js:g.js},'游戏运行时');
    if(ok) add.push(GBT.apps[GBT.apps.length-1].id);
  });
  GBX_RUNTIME.ids=before.concat(add); gbRuntimeSave();
  const c=GBT.cfg;
  ['gamecenter','gbruntime'].forEach(id=>{ if(c.home.indexOf(id)<0){ c.home.push(id); SYS.iconPos[id]=sysFreeSlot(id); }
    if(c.dock.indexOf(id)<0) c.dock.push(id); });
  gbtSaveCfg(); sysIconSave(); gbtRegisterApps(); gbtApplyUI(); renderTaskbar();
  sysNotify('游戏运行时','已插入虚拟机：'+add.length+' 个游戏包 + 游戏中心 + 运行时面板');
  return '✓ 已插入游戏运行时：新增 '+add.length+' 个真实应用包（共 '+GBX_RUNTIME.ids.length+' 个），桌面/任务栏已就位';
}
function gbRuntimeRemove(){
  const ids=GBX_RUNTIME.ids.slice(); let n=0;
  ids.forEach(id=>{ if(gbtApp(id)){ gbtUninstall(id); n++; } });
  GBX_RUNTIME.ids=[]; gbRuntimeSave();
  sysNotify('游戏运行时','已从虚拟机移除 '+n+' 个游戏包');
  return '✓ 已拔出 '+n+' 个游戏包（游戏中心与内置游戏入口仍可直开）';
}
function gbRuntimeStats(){
  let keys=0; try{ for(let i=0;i<localStorage.length;i++){ if(/^gbg_/.test(localStorage.key(i))) keys++; } }catch(e){}
  return '运行时组件 '+(GBX_RUNTIME.on?'已插入':'未插入')+' · 游戏包 '+GBX_RUNTIME.ids.length+
    ' 个 · 内置游戏 '+GB_GAMES.length+' 个 · 存档 '+keys+' 条';
}
function gbRuntimeClearSaves(){
  let n=0; try{ const ks=[]; for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(/^gbg_/.test(k)) ks.push(k); }
    ks.forEach(k=>localStorage.removeItem(k)); n=ks.length; }catch(e){}
  return '已清空 '+n+' 条游戏存档';
}
SYS_WIN.gbruntime=function(b){
  const draw=()=>{
    b.innerHTML='<div class="gbt-set"><div class="gbt-sec"><b>🎮 游戏运行时 · 可直接插进虚拟机</b>'+
      '<div class="gbt-hint">点「插入」会把游戏运行时做成真正的 .gbapk 应用包装进这台系统：桌面出图标、应用管理里可卸载、任务栏可固定、每个应用打开就是手机式游戏画面（不是代码）。'+
      '当前：<b>'+gbtEsc(gbRuntimeStats())+'</b></div>'+
      '<div class="gbt-row"><button id="rtIn" class="gp">⚡ 一键插入虚拟机</button>'+
        '<button id="rtOut">⏏ 拔出运行时</button><button id="rtCenter">🎮 游戏中心</button>'+
        '<button id="rtClr">🧹 清空游戏存档</button><button id="rtExp">⬇ 导出运行时包</button></div></div>'+
      '<div class="gbt-sec"><b>运行时组件</b><div class="gb-cards">'+
        [['手机外壳','📱','状态栏 / 刘海 / 三键导航 / 横竖屏 / 沉浸全屏'],
         ['虚拟手柄','🕹','D-Pad + A/B，postMessage 派发真实键盘事件'],
         ['应用桥 GBTSYS','🔌','通知 / 剪贴板 / 震动 / 存档 / 打开应用'],
         ['Canvas 渲染','🖼','JS 真实执行，画面实时绘制'],
         ['存档系统','💾','localStorage 保存最高分与进度'],
         ['包格式','📦','.gbapk / .gbrom / .gbui / .html / .js']].map(x=>
          '<div class="gb-card"><span>'+x[1]+'</span><div><b>'+x[0]+'</b><small>'+x[2]+'</small></div></div>').join('')+'</div></div>'+
      '<div class="gbt-sec"><b>游戏包（插入后就是系统里的真实应用）</b><div class="tm-list">'+
        GB_GAMES.map(g=>{ const a=GBT.apps.find(x=>x.name===g.name&&x.package==='runtime.'+g.id);
          return '<div class="tm-row"><span>'+g.icon+'</span><b>'+gbtEsc(g.name)+'</b><small>'+gbtEsc(g.desc)+'</small>'+
            '<button data-rg="'+g.id+'">▶ 运行</button><button data-ri="'+g.id+'">'+(a?'✓ 已插入':'⚡ 插入')+'</button>'+
            (a?'<button data-rp="'+gbtEsc(a.id)+'">★ 任务栏</button><button data-rd="'+gbtEsc(a.id)+'">▣ 桌面</button>':'')+'</div>'; }).join('')+
      '</div></div></div>';
    $('rtIn').onclick=()=>{ toast(gbRuntimeInstall()); draw(); };
    $('rtOut').onclick=()=>{ toast(gbRuntimeRemove()); draw(); };
    $('rtCenter').onclick=()=>openWin('gamecenter');
    $('rtClr').onclick=()=>toast(gbRuntimeClearSaves());
    $('rtExp').onclick=()=>{ gbtDownload('GPT-ALL-游戏运行时.json',JSON.stringify({type:'gbpack',name:'游戏运行时',
      games:GB_GAMES.map(g=>({type:'apk',name:g.name,icon:g.icon,mode:'game',orient:g.orient,html:g.html,css:g.css,js:g.js}))},null,2),
      'application/json;charset=utf-8'); toast('已导出运行时包（含 '+GB_GAMES.length+' 个游戏）'); };
    b.querySelectorAll('[data-rg]').forEach(x=>x.onclick=()=>openWin(x.dataset.rg));
    b.querySelectorAll('[data-ri]').forEach(x=>x.onclick=()=>{
      const g=GB_GAMES.find(y=>y.id===x.dataset.ri);
      const ok=gbtInstall({type:'apk',name:g.name,icon:g.icon,version:'1.0',package:'runtime.'+g.id,
        mode:'game',orient:g.orient,html:g.html,css:g.css,js:g.js},'游戏运行时');
      if(ok){ GBX_RUNTIME.ids.push(GBT.apps[GBT.apps.length-1].id); gbRuntimeSave(); }
      toast(ok?'✓ 已插入 '+g.name:'插入失败'); draw(); });
    b.querySelectorAll('[data-rp]').forEach(x=>x.onclick=()=>{ const c=GBT.cfg.dock,i=c.dock.indexOf(x.dataset.rp);
      i>-1?c.dock.splice(i,1):c.dock.push(x.dataset.rp); gbtSaveCfg(); renderTaskbar(); toast('任务栏已更新'); });
    b.querySelectorAll('[data-rd]').forEach(x=>x.onclick=()=>{ const c=GBT.cfg.home,i=c.home.indexOf(x.dataset.rd);
      if(i>-1){ c.home.splice(i,1); delete SYS.iconPos[x.dataset.rd]; } else { c.home.push(x.dataset.rd); SYS.iconPos[x.dataset.rd]=sysFreeSlot(x.dataset.rd); }
      sysIconSave(); gbtSaveCfg(); gbtApplyUI(); toast('桌面已更新'); });
  };
  draw();
};
SYS_APPS.gbruntime={name:'游戏运行时',icon:'🎮'};
GBT_SYS.gbruntime={name:'游戏运行时',icon:'🎮'};
WIN_APPS.gbruntime={name:'游戏运行时',icon:'🎮'};
gbtRegisterApps();

/* ---------- 新交互小程序（真实可用，进功能中心与下载中心） ---------- */
const GBX_TOOLS=[
 ['stopwatch','秒表','⏱','效率工具','<div class="tl"><button id="s">▶ 开始</button><button id="r">↺ 归零</button></div><div class="o big" id="o">0.00 s</div>',
  'var t=0,iv=null,st=0;function f(){document.getElementById("o").textContent=(t/1000).toFixed(2)+" s"}document.getElementById("s").onclick=()=>{if(iv){clearInterval(iv);iv=null;document.getElementById("s").textContent="▶ 继续"}else{st=Date.now()-t;iv=setInterval(()=>{t=Date.now()-st;f()},30);document.getElementById("s").textContent="⏸ 暂停"}};document.getElementById("r").onclick=()=>{t=0;st=Date.now();f()};'],
 ['pomodoro','番茄钟','🍅','效率工具','<div class="tl"><button id="s">▶ 25 分钟</button><button id="r">↺ 重置</button></div><div class="o big" id="o">25:00</div>',
  'var left=1500,iv=null;function f(){var m=Math.floor(left/60),s=left%60;document.getElementById("o").textContent=("0"+m).slice(-2)+":"+("0"+s).slice(-2)}document.getElementById("s").onclick=()=>{if(iv){clearInterval(iv);iv=null;document.getElementById("s").textContent="▶ 继续"}else{iv=setInterval(()=>{if(--left<=0){clearInterval(iv);iv=null;if(window.GBTSYS)GBTSYS.notify("番茄钟","时间到，休息一下")}f()},1000);document.getElementById("s").textContent="⏸ 暂停"}};document.getElementById("r").onclick=()=>{left=1500;f()};f();'],
 ['randomnum','随机数','🎲','小工具','<div class="tl">从<input id="a" type="number" value="1" style="width:70px;flex:0 0 auto">到<input id="b" type="number" value="100" style="width:70px;flex:0 0 auto"><button id="g">抽取</button></div><div class="o big" id="o">—</div>',
  'document.getElementById("g").onclick=()=>{var a=+document.getElementById("a").value,b=+document.getElementById("b").value;document.getElementById("o").textContent=Math.floor(Math.random()*(b-a+1))+a};document.getElementById("g").click();'],
 ['pwdgen','密码生成','🔑','小工具','<div class="tl">长度<input id="n" type="number" value="16" style="width:60px;flex:0 0 auto"><button id="g">生成</button><button id="c">复制</button></div><div class="o" id="o"></div>',
  'var C="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";function go(){var n=+document.getElementById("n").value||16,a=new Uint32Array(n);crypto.getRandomValues(a);var s=Array.from(a,x=>C[x%C.length]).join("");document.getElementById("o").textContent=s;return s}document.getElementById("g").onclick=go;document.getElementById("c").onclick=()=>{if(window.GBTSYS)GBTSYS.clip(go())};go();'],
 ['picker','取色器','🎨','小工具','<div class="tl"><input id="c" type="color" value="#7c3aed"><button id="g">应用到系统</button></div><div class="o" id="o"></div>',
  'function f(){var v=document.getElementById("c").value;document.getElementById("o").innerHTML="<b style=\'font-size:20px;color:"+v+"\'>"+v+"</b><div style=\'height:36px;border-radius:8px;background:"+v+"\'></div>"}document.getElementById("c").oninput=f;document.getElementById("g").onclick=()=>{if(window.GBTSYS)GBTSYS.notify("取色器","把主题色改成 "+document.getElementById("c").value);parent.postMessage({gbt:"sys",act:"open",id:"settings"},"*")};f();'],
 ['unit','单位换算','📐','效率工具','<div class="tl"><input id="v" type="number" value="1" style="width:90px;flex:0 0 auto"><select id="u"><option value="km-mi">公里 → 英里</option><option value="kg-lb">公斤 → 磅</option><option value="c-f">摄氏 → 华氏</option><option value="m-ft">米 → 英尺</option><option value="cny-usd">人民币 → 美元(约)</option></select></div><div class="o big" id="o"></div>',
  'var T={"km-mi":.621371,"kg-lb":2.20462,"m-ft":3.28084,"cny-usd":.14};function go(){var v=+document.getElementById("v").value,k=document.getElementById("u").value,r=k==="c-f"?v*9/5+32:v*T[k];document.getElementById("o").textContent=Number(r.toFixed(3))}document.getElementById("v").oninput=go;document.getElementById("u").onchange=go;go();'],
 ['timestamp','时间戳','🕒','开发者','<div class="tl"><button id="n">现在</button><button id="c">复制</button></div><div class="o" id="o"></div>',
  'function go(){var d=new Date(),s=d.toLocaleString("zh-CN")+"\\nUnix 秒 "+Math.floor(d.getTime()/1000)+"\\n毫秒 "+d.getTime()+"\\nISO "+d.toISOString();document.getElementById("o").textContent=s;return s}document.getElementById("n").onclick=go;document.getElementById("c").onclick=()=>{if(window.GBTSYS)GBTSYS.clip(String(Math.floor(Date.now()/1000)))};go();'],
 ['base','进制转换','🔢','开发者','<div class="tl"><input id="v" value="255"><select id="b"><option value="2">二进制</option><option value="8">八进制</option><option value="16">十六进制</option></select></div><div class="o" id="o"></div>',
  'function go(){var n=parseInt(document.getElementById("v").value,10)||0,b=+document.getElementById("b").value;document.getElementById("o").textContent="十进制 "+n+"\\n"+b+" 进制 "+n.toString(b).toUpperCase()+"\\n二进制 "+n.toString(2)+"\\n十六进制 0x"+n.toString(16).toUpperCase()}document.getElementById("v").oninput=go;document.getElementById("b").onchange=go;go();'],
 ['textstat','文本统计','📊','效率工具','<textarea id="t" style="min-height:100px">GPT ALL OS 是一台真实可运行的系统</textarea><div class="o" id="o"></div>',
  'function go(){var s=document.getElementById("t").value,c=s.replace(/\\s/g,""),w=(s.match(/[A-Za-z0-9]+/g)||[]).length,h=(s.match(/[\\u4e00-\\u9fa5]/g)||[]).length;document.getElementById("o").textContent="字符 "+s.length+" · 非空白 "+c.length+" · 英文词 "+w+" · 汉字 "+h+" · 行 "+s.split("\\n").length}document.getElementById("t").oninput=go;go();'],
 ['bmi','BMI 计算','⚖','小工具','<div class="tl">身高<input id="h" type="number" value="170" style="width:70px;flex:0 0 auto">cm 体重<input id="w" type="number" value="62" style="width:70px;flex:0 0 auto">kg</div><div class="o big" id="o"></div>',
  'function go(){var h=+document.getElementById("h").value/100,w=+document.getElementById("w").value,b=w/(h*h),s=b<18.5?"偏瘦":b<24?"正常":b<28?"偏重":"肥胖";document.getElementById("o").textContent=b.toFixed(1)+" · "+s}document.getElementById("h").oninput=go;document.getElementById("w").oninput=go;go();'],
 ['dice','骰子与抽签','🎯','小游戏','<div class="tl"><button id="g">🎲 掷骰子</button><button id="p">🥢 抽签</button></div><div class="o big" id="o">—</div>',
  'var S=["大吉","中吉","小吉","吉","末吉","凶"];document.getElementById("g").onclick=()=>document.getElementById("o").textContent="⚄ ".repeat(1)+Math.ceil(Math.random()*6)+" 点";document.getElementById("p").onclick=()=>document.getElementById("o").textContent=S[Math.floor(Math.random()*S.length)];'],
 ['paint','画板','🖌','小游戏','<div class="tl"><input id="c" type="color" value="#7c3aed" style="width:46px;flex:0 0 auto"><button id="cl">清空</button><span class="muted">按住拖动绘制</span></div><canvas id="v" width="320" height="220" style="width:100%;height:220px;background:#fff;border:1px solid #e2e8f0;border-radius:9px;touch-action:none"></canvas>',
  'var v=document.getElementById("v"),x=v.getContext("2d"),on=false;x.lineWidth=4;x.lineCap="round";function pos(e){var r=v.getBoundingClientRect();return [(e.clientX-r.left)*v.width/r.width,(e.clientY-r.top)*v.height/r.height]}v.onpointerdown=e=>{on=true;var p=pos(e);x.beginPath();x.moveTo(p[0],p[1]);x.strokeStyle=document.getElementById("c").value};v.onpointermove=e=>{if(!on)return;var p=pos(e);x.lineTo(p[0],p[1]);x.stroke()};v.onpointerup=()=>on=false;document.getElementById("cl").onclick=()=>x.clearRect(0,0,v.width,v.height);'],
 ['piano','迷你钢琴','🎹','小游戏','<div class="tl"><span class="muted">点琴键发声 · Web Audio 真实合成</span></div><div id="k" style="display:flex;gap:4px"></div><div class="o" id="o">C D E F G A B C</div>',
  'var N=[261.63,293.66,329.63,349.23,392,440,493.88,523.25],L=["C","D","E","F","G","A","B","C"],k=document.getElementById("k");k.innerHTML=L.map((s,i)=>"<button data-i=\'"+i+"\' style=\'flex:1;height:80px;background:"+(i%2?"#e0e7ff":"#fff")+";border:1px solid #cbd5e1;border-radius:0 0 8px 8px;font-size:12px\'>"+s+"</button>").join("");var ac=null;k.querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>{try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();var o=ac.createOscillator(),g=ac.createGain();o.frequency.value=N[+b.dataset.i];o.type="sine";o.connect(g);g.connect(ac.destination);g.gain.setValueAtTime(.2,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.5);o.start();o.stop(ac.currentTime+.5);document.getElementById("o").textContent="♪ "+L[+b.dataset.i]+" "+N[+b.dataset.i]+" Hz"}catch(e){document.getElementById("o").textContent=e.message}});'],
 ['memory','记忆翻牌','🧠','小游戏','<div class="tl"><button id="r">↺ 重开</button><b id="s">0 步</b></div><div id="g" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px"></div>',
  'var E=["🍎","🍋","🍇","🍉","🍒","🥝","🍑","🥥"],D=E.concat(E).sort(()=>Math.random()-.5),O=[],step=0,lock=false,g=document.getElementById("g");function draw(){g.innerHTML=D.map((v,i)=>"<button data-i=\'"+i+"\' style=\'height:56px;font-size:24px\'>"+(O.indexOf(i)>-1||D[i]===""?"":v==="?"?"":(O.indexOf(i)>-1?v:"❓"))+"</button>").join("");g.querySelectorAll("[data-i]").forEach(b=>b.onclick=()=>pick(+b.dataset.i));document.getElementById("s").textContent=step+" 步"}function pick(i){if(lock||O.indexOf(i)>-1||D[i]==="")return;O.push(i);if(O.length===2){step++;lock=true;setTimeout(()=>{var a=O[0],b=O[1];if(D[a]===D[b]){D[a]=D[b]=""}O=[];lock=false;draw()},600)}draw()}document.getElementById("r").onclick=()=>{D=E.concat(E).sort(()=>Math.random()-.5);O=[];step=0;lock=false;draw()};draw();'],
 ['calendar','月历','🗓','效率工具','<div class="tl"><button id="p">‹</button><b id="m"></b><button id="n">›</button></div><div id="g" style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:12px"></div>',
  'var d=new Date();function f(){var y=d.getFullYear(),m=d.getMonth(),t=new Date(y,m,1).getDay(),last=new Date(y,m+1,0).getDate(),td=new Date();document.getElementById("m").textContent=y+" 年 "+(m+1)+" 月";var h=["日","一","二","三","四","五","六"].map(x=>"<b>"+x+"</b>").join("");for(var i=0;i<t;i++)h+="<span></span>";for(var k=1;k<=last;k++)h+="<span style=\'padding:5px;border-radius:6px;background:"+(td.getFullYear()===y&&td.getMonth()===m&&td.getDate()===k?"#7c3aed;color:#fff":"")+"\'>"+k+"</span>";document.getElementById("g").innerHTML=h}document.getElementById("p").onclick=()=>{d.setMonth(d.getMonth()-1);f()};document.getElementById("n").onclick=()=>{d.setMonth(d.getMonth()+1);f()};f();']
];
GBX_TOOLS.forEach(t=>{ tool(t[0],t[1],t[2],t[3],t[4],t[5]);
  feat('xt_'+t[0],t[1],t[2],t[3]==='小游戏'?'小游戏':(t[3]==='开发者'?'开发者':'效率工具'),null,
    {id:t[0],name:t[1],icon:t[2],cat:t[3],h:t[4],j:t[5]}); });
/* 商店里也能真实安装这些小程序与内置游戏 */
const _gbxPrevStore=featStoreWin;
featStoreWin=function(b){
  _gbxPrevStore(b);
  const sec=document.createElement('div'); sec.className='gbt-sec'; sec.style.padding='12px';
  sec.innerHTML='<b>🎮 游戏运行时 · 从商店安装真实游戏</b><div class="fc-grid" style="margin-top:8px">'+
    GB_GAMES.map(g=>'<div class="fc-item"><span>'+g.icon+'</span><div><b>'+gbtEsc(g.name)+'</b><small>手机游戏 · 真实运行</small></div>'+
      '<div class="fc-b"><button data-gi="'+g.id+'" class="gp">⬇ 安装</button></div></div>').join('')+'</div>'+
    '<div class="gbt-hint">安装后是系统里的真实 .gbapk 应用：桌面有图标、打开就是手机式游戏画面、可卸载可导出。'+
    '也可以到「游戏运行时」一键插入全部。</div>';
  b.appendChild(sec);
  sec.querySelectorAll('[data-gi]').forEach(x=>x.onclick=()=>{
    const g=GB_GAMES.find(y=>y.id===x.dataset.gi);
    const ok=gbtInstall({type:'apk',name:g.name,icon:g.icon,version:'1.0',package:'runtime.'+g.id,
      mode:'game',orient:g.orient,html:g.html,css:g.css,js:g.js},'应用商店');
    if(ok&&GBX_RUNTIME.ids.indexOf(GBT.apps[GBT.apps.length-1].id)<0){ GBX_RUNTIME.ids.push(GBT.apps[GBT.apps.length-1].id); gbRuntimeSave(); }
    toast(ok?'✓ 已安装 '+g.name:'安装失败'); x.textContent='✓ 已安装'; x.disabled=true;
  });
};

/* ---------- 150+ 真实功能：结构化注册 ---------- */
const GBX_ACTS=[];
function xf(id,name,icon,cat,run){ GBX_ACTS.push(['x_'+id,name,icon,cat,run]); }
const openX=(id,msg)=>()=>{ openWin(id); return msg||'已打开 '+(gbtAppMeta(id)||{}).name; };
/* 文件管理 35 项 */
xf('fmopen','打开文件管理器','📁','文件管理',openX('files','已打开文件管理器（可新建文件夹）'));
['文档','图片','视频','音乐','下载','应用','游戏','备份','工作','学习'].forEach((n,i)=>
  xf('fmk'+i,'新建文件夹 · '+n,'📂','文件管理',()=>FM_API.mkdir(n)));
xf('fmkdeep','一键建常用文件夹','🗂','文件管理',()=>FM_API.mkdirDeep());
xf('fmrmdir','删除最近文件夹','🗑','文件管理',()=>FM_API.rmdir());
xf('fmcolor','文件夹换个颜色','🎨','文件管理',()=>FM_API.color());
xf('fmstardir','收藏文件夹','★','文件管理',()=>FM_API.starDir());
xf('fmnewtxt','新建文本文件','📄','文件管理',()=>FM_API.newTxt());
xf('fmdel','删除一个文件','×','文件管理',()=>FM_API.del());
xf('fmrestore','还原最近删除','↩','文件管理',()=>FM_API.restore());
xf('fmempty','清空回收站','🧹','文件管理',()=>FM_API.emptyTrash());
['name','size','at','type'].forEach((k,i)=>xf('fmsort'+i,'按'+['名称','大小','时间','类型'][i]+'排序','⇅','文件管理',()=>FM_API.sort(k)));
xf('fmview','切换列表 / 网格视图','▦','文件管理',()=>FM_API.view());
xf('fmhidden','隐藏 / 显示隐藏文件','◉','文件管理',()=>FM_API.hidden());
xf('fmstats','文件存储统计','📊','文件管理',()=>FM_API.stats());
xf('fmtrash','打开回收站','🗑','文件管理',()=>FM_API.trash());
xf('fmstar','打开收藏夹','★','文件管理',()=>FM_API.star());
xf('fmrecent','打开最近文件','◷','文件管理',()=>FM_API.recent());
xf('fmroot','回到此电脑','🖥','文件管理',()=>FM_API.root());
xf('fmsearch','搜索文件','🔍','文件管理',()=>FM_API.search());
xf('fmexport','导出文件清单','⬇','文件管理',()=>FM_API.export());
xf('fmpack','导出文件包','🗜','文件管理',()=>FM_API.pack());
xf('fmcopy','复制首个文件','⧉','文件管理',()=>FM_API.copyFirst());
xf('fmpaste','粘贴到当前目录','📋','文件管理',()=>FM_API.paste());
xf('fmmove','移动首个文件到文件夹','⤳','文件管理',()=>FM_API.moveFirst());
xf('fmrename','重命名首个文件','✎','文件管理',()=>FM_API.renameFirst());
xf('fmstarfile','星标首个文件','⭐','文件管理',()=>FM_API.starFirst());
xf('fmprop','查看文件属性','ⓘ','文件管理',()=>FM_API.propFirst());
xf('fmcount','文件数量速览','🔢','文件管理',()=>FM_API.count());
/* 设备风格 26 项 */
GBX_FORMS.forEach(f=>xf('form_'+f.id,'设备形态 · '+f.name,f.icon,'设备风格',()=>gbSetForm(f.id)));
GBX_STYLES.forEach(s=>xf('style_'+s.id,'视觉风格 · '+s.name,s.icon,'设备风格',()=>gbSetStyle(s.id)));
GBX_SKINS.forEach(s=>xf('skin_'+s.id,'机型皮肤 · '+s.name,s.icon,'设备风格',()=>gbSetSkin(s.id)));
xf('devcenter','设备风格中心','🎨','设备风格',openX('devstyle','已打开设备风格中心'));
xf('devinfo','当前设备形态','ℹ','设备风格',()=>gbDeviceInfo());
xf('devrand','随机换一套设备风格','🎲','设备风格',()=>{
  const a=GBX_FORMS[Math.floor(Math.random()*GBX_FORMS.length)],s=GBX_STYLES[Math.floor(Math.random()*GBX_STYLES.length)];
  return gbSetForm(a.id)+' / '+gbSetStyle(s.id); });
/* 游戏与娱乐 16 项 */
xf('rtinstall','⚡ 插入游戏运行时','🎮','游戏与娱乐',()=>gbRuntimeInstall());
xf('rtremove','⏏ 拔出游戏运行时','⏏','游戏与娱乐',()=>gbRuntimeRemove());
xf('rtpanel','游戏运行时面板','🛠','游戏与娱乐',openX('gbruntime','已打开游戏运行时'));
xf('rtstats','运行时与存档统计','📊','游戏与娱乐',()=>gbRuntimeStats());
xf('rtclear','清空游戏存档','🧹','游戏与娱乐',()=>gbRuntimeClearSaves());
GB_GAMES.forEach((g,i)=>xf('game'+i,'运行游戏 · '+g.name,g.icon,'游戏与娱乐',openX(g.id,'已启动 '+g.name+'（手机式真实游戏）')));
xf('gamecenter','游戏中心','🎯','游戏与娱乐',openX('gamecenter','已打开游戏中心'));
xf('gamerand','随机开一个游戏','🎲','游戏与娱乐',()=>{ const g=GB_GAMES[Math.floor(Math.random()*GB_GAMES.length)]; openWin(g.id); return '已随机启动 '+g.name; });
xf('gameexport','导出游戏运行时包','⬇','游戏与娱乐',()=>{
  gbtDownload('GPT-ALL-游戏运行时.json',JSON.stringify({type:'gbpack',games:GB_GAMES},null,2),'application/json;charset=utf-8');
  return '已导出含 '+GB_GAMES.length+' 个游戏的运行时包'; });
xf('gamephone','手机形态运行已装应用','📱','游戏与娱乐',()=>{ openWin('gamecenter'); return '在游戏中心里选一个应用即可用手机形态运行'; });
/* 网络与连接 12 项 */
xf('neton','连接网络','📶','网络与连接',()=>{ netToggle(true); return '系统网络已连接'; });
xf('netoff','断开网络','🚫','网络与连接',()=>{ netToggle(false); return '系统网络已断开'; });
xf('nettest','测速全部接入点','⟳','网络与连接',()=>{ netTestAll(); openWin('network'); return '正在真实测速'; });
xf('netap','切换接入点','🔀','网络与连接',()=>{ const a=NET_APS.find(x=>x.id!==NET.ap)||NET_APS[0]; netSetAp(a.id); return '已接入 '+a.name; });
xf('netpanel','网络连接面板','🌐','网络与连接',openX('network','已打开网络连接'));
xf('btpanel','蓝牙面板','🅱','网络与连接',openX('bluetooth','已打开蓝牙'));
xf('bton','打开蓝牙','🅱','网络与连接',()=>{ btToggle(true); return '蓝牙已打开'; });
xf('btoff','关闭蓝牙','ᛒ','网络与连接',()=>{ btToggle(false); return '蓝牙已关闭'; });
xf('netlog','网络事件日志','📜','网络与连接',()=>{ openWin('eventlog'); return (NET.log||[]).slice(-3).join(' · ')||'已打开事件日志'; });
xf('netaps','列出接入点','📋','网络与连接',()=>NET_APS.map(a=>a.name+'('+a.latency+'ms)').join(' · '));
xf('btdev','蓝牙设备数','🔢','网络与连接',()=>BT.devices.length+' 台已配对设备');
xf('airplane','飞行模式','✈','网络与连接',()=>{ netToggle(false); btToggle(false); return '飞行模式：网络与蓝牙已关闭'; });
/* 安全与隐私 12 项 */
xf('lock','立即锁屏','🔒','安全与隐私',()=>{ sysLock(); return '已锁屏'; });
xf('clipclear','清空剪贴板历史','📋','安全与隐私',()=>{ SYS.clip=[]; return '剪贴板历史已清空'; });
xf('noteclear','清空通知','🔔','安全与隐私',()=>{ SYS.notes=[]; if(typeof drawNotify==='function')drawNotify(); sysTray(); return '通知已清空'; });
xf('recclear','清空最近任务','▤','安全与隐私',()=>{ SYS.recent=[]; return '最近任务已清空'; });
xf('trashclear','清空回收站','🗑','安全与隐私',()=>FM_API.emptyTrash());
xf('savclear','清空游戏存档','🎮','安全与隐私',()=>gbRuntimeClearSaves());
xf('backup','导出系统备份','💾','安全与隐私',()=>{ openWin('backup'); return '已打开备份与还原'; });
xf('privreport','隐私与数据报告','🛡','安全与隐私',()=>{
  let n=0; try{ for(let i=0;i<localStorage.length;i++) n++; }catch(e){}
  return '本机存储 '+n+' 项 · 应用 '+GBT.apps.length+' 个 · 文件 '+(GBT.files||[]).length+' 个 · 剪贴板 '+SYS.clip.length+' 条 · 通知 '+SYS.notes.length+' 条'; });
let GBX_WAKE=null;
xf('wake','屏幕常亮开关','☀','安全与隐私',()=>{
  if(GBX_WAKE){ GBX_WAKE.release&&GBX_WAKE.release(); GBX_WAKE=null; return '屏幕常亮已关闭'; }
  if(navigator.wakeLock) return navigator.wakeLock.request('screen').then(w=>{ GBX_WAKE=w; return '✓ 屏幕常亮已开启'; });
  return '当前浏览器不支持屏幕常亮'; });
xf('closedclear','清空已关闭窗口记录','×','安全与隐私',()=>{ SYS.closed=[]; return '已清空窗口关闭记录'; });
xf('clipnum','剪贴板条数','📋','安全与隐私',()=>SYS.clip.length+' 条剪贴板历史');
xf('notesnum','通知条数','🔔','安全与隐私',()=>SYS.notes.length+' 条通知');
/* 多媒体 10 项 */
xf('screenshot','截取真实浏览器画面','📷','多媒体',()=>{
  edgeApi('frame',{}).then(j=>{ if(j.jpeg){ const a=document.createElement('a');
    a.href='data:image/jpeg;base64,'+j.jpeg; a.download='GPT-ALL-截图.jpg'; a.click(); toast('✓ 已保存真实 Chromium 截图'); } })
    .catch(e=>toast('截图失败：'+e.message)); return '正在向真实 Chromium 请求截图…'; });
let GBX_SOUND=true;
function gbBeep(f){ if(!GBX_SOUND) return; try{ const A=window.AudioContext||window.webkitAudioContext,ac=new A(),
  o=ac.createOscillator(),g=ac.createGain(); o.frequency.value=f||660; o.connect(g); g.connect(ac.destination);
  g.gain.setValueAtTime(.08,ac.currentTime); g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.18);
  o.start(); o.stop(ac.currentTime+.18); }catch(e){} }
xf('beep','播放提示音','🔔','多媒体',()=>{ gbBeep(880); return '已播放系统提示音'; });
xf('sound','开关系统音效','🔉','多媒体',()=>{ GBX_SOUND=!GBX_SOUND; gbBeep(520); return '系统音效已'+(GBX_SOUND?'开启':'关闭'); });
xf('wallrand','随机换壁纸','🖼','多媒体',()=>{ const ks=Object.keys(GBT_PRESETS); return gbtCmd('ui wallpaper '+ks[Math.floor(Math.random()*ks.length)]); });
xf('bright','切换屏幕亮度','☀','多媒体',()=>{ const d=$('desk'); if(!d) return '桌面未打开';
  const on=d.dataset.dim==='1'; d.dataset.dim=on?'0':'1'; return '屏幕亮度已'+(on?'恢复':'调暗'); });
xf('invert','颜色反转','◐','多媒体',()=>{ const d=$('desk'); if(!d) return '桌面未打开';
  const on=d.dataset.invert==='1'; d.dataset.invert=on?'0':'1'; return '颜色反转已'+(on?'关闭':'开启'); });
xf('anim','开关窗口动画','✨','多媒体',()=>{ const d=$('desk'); if(!d) return '桌面未打开';
  const on=d.dataset.noanim==='1'; d.dataset.noanim=on?'0':'1'; return '窗口动画已'+(on?'开启':'关闭'); });
xf('clockstyle','切换时钟格式','🕒','多媒体',()=>{ GBT.cfg.clock24=!GBT.cfg.clock24; gbtSaveCfg();
  if(typeof sysTray==='function')sysTray(); return '时钟已切换为 '+(GBT.cfg.clock24?'24 小时制':'12 小时制'); });
xf('volume','系统音量测试','🎚','多媒体',()=>{ [440,554,659].forEach((f,i)=>setTimeout(()=>gbBeep(f),i*160)); return '已播放三音阶音量测试'; });
xf('effects','通知 + 音效演示','🎬','多媒体',()=>{ gbBeep(740); sysNotify('系统音效','这是一条带声音的真实通知'); return '已发送通知并播放音效'; });
/* 开发者 14 项 */
xf('term','打开指令终端','›_','开发者',openX('term','已打开指令终端'));
xf('termhelp','终端 · 查看指令表','❓','开发者',()=>{ openWin('term'); return gbtCmd('help').split('\n')[0]+' …（共 '+gbtCmd('help').split('\n').length+' 行）'; });
xf('termver','终端 · 系统版本','ⓘ','开发者',()=>gbtCmd('ver'));
xf('termapps','终端 · 应用列表','📦','开发者',()=>{ const s=gbtCmd('apps'); openWin('term'); return s.split('\n').length+' 个应用'; });
xf('expsys','导出系统状态 JSON','⬇','开发者',()=>{
  gbtDownload('GPT-ALL-系统状态.json',JSON.stringify({at:Date.now(),cfg:GBT.cfg,rom:GBT.rom,apps:GBT.apps,
    wins:DESK.wins,folders:FM.folders,files:(GBT.files||[]).map(f=>({name:f.name,size:f.size,folder:f.folder})),
    device:gbDevice(),feats:FEATS.length},null,2),'application/json;charset=utf-8'); return '✓ 已导出系统状态'; });
xf('expfeats','导出功能清单','📜','开发者',()=>{
  gbtDownload('GPT-ALL-功能清单.txt',FEATS.map((f,i)=>(i+1)+'. ['+f.cat+'] '+f.name).join('\n'),'text/plain;charset=utf-8');
  return '✓ 已导出 '+FEATS.length+' 项功能清单'; });
xf('expapps','导出应用清单','📦','开发者',()=>{
  gbtDownload('GPT-ALL-应用清单.txt',gbtAllApps().map(a=>a.icon+' '+a.name+'  '+a.id+(a.sys?' [系统]':' [安装包]')).join('\n'),'text/plain;charset=utf-8');
  return '✓ 已导出 '+gbtAllApps().length+' 个应用'; });
xf('console','控制台自检','🧪','开发者',()=>{ const x={node:typeof node,FM:!!window.GBTFS,FEATS:FEATS.length,
  GAMES:GB_GAMES.length,RUNTIME:GBX_RUNTIME.on}; console.log('[GPT ALL OS 自检]',x); return '自检结果已写入控制台：'+JSON.stringify(x); });
xf('perf','性能监视器','📈','开发者',openX('perf','已打开性能监视器'));
xf('eventlog','事件日志','📜','开发者',openX('eventlog','已打开事件日志'));
xf('devices','设备管理器','🖥','开发者',openX('devices','已打开设备管理器'));
xf('services','系统服务','🛠','开发者',openX('services','已打开系统服务'));
xf('backupdev','备份与还原','💾','开发者',openX('backup','已打开备份与还原'));
xf('expreport','导出 HTML 系统报告','📄','开发者',()=>{
  const h='<!doctype html><meta charset="utf-8"><title>GPT ALL OS 系统报告</title><h1>GPT ALL OS 系统报告</h1>'+
    '<p>生成时间 '+new Date().toLocaleString('zh-CN')+'</p><ul><li>功能 '+FEATS.length+' 项</li><li>应用 '+gbtAllApps().length+' 个</li>'+
    '<li>游戏 '+GB_GAMES.length+' 个</li><li>文件 '+(GBT.files||[]).length+' 个</li><li>文件夹 '+fmDirs().length+' 个</li>'+
    '<li>设备 '+gbDeviceInfo()+'</li></ul>';
  gbtDownload('GPT-ALL-系统报告.html',h,'text/html;charset=utf-8'); return '✓ 已导出 HTML 报告'; });
/* 系统增强 20 项 */
xf('tile','窗口层叠','▤','系统增强',()=>{ let i=0; document.querySelectorAll('.dwin').forEach(w=>{ w.classList.remove('max','snap-left','snap-right');
  w.style.left=(40+i*26)+'px'; w.style.top=(28+i*24)+'px'; i++; sysFocus(w); }); return '已层叠 '+i+' 个窗口'; });
xf('side','左右并排','◫','系统增强',()=>{ const ws=[...document.querySelectorAll('.dwin')]; ws.forEach((w,i)=>sysSnap(w,w.dataset.app,i%2?'right':'left')); return '已并排 '+ws.length+' 个窗口'; });
xf('minall','最小化全部','—','系统增强',()=>{ Object.keys(DESK.wins||{}).forEach(id=>{ const w=$('dw_'+id); if(w)sysMin(w,id); }); return '已最小化全部'; });
xf('showdesk','显示桌面','🖥','系统增强',()=>{ document.querySelectorAll('.dwin').forEach(w=>w.classList.add('min')); return '已显示桌面'; });
xf('restoreall','还原全部窗口','⤢','系统增强',()=>{ Object.keys(DESK.wins||{}).forEach(id=>sysRestore(id)); return '已还原全部窗口'; });
xf('closeall','关闭全部窗口','×','系统增强',()=>{ Object.keys(DESK.wins||{}).forEach(id=>{ const w=$('dw_'+id); if(w)sysCloseWin(w,id); }); return '已关闭全部窗口'; });
xf('arrange','自动排列图标','⊞','系统增强',()=>{ SYS.iconPos={}; sysIconSave(); renderDeskIcons(); return '图标已自动排列'; });
xf('grid','切换网格吸附','#','系统增强',()=>{ GBT.cfg.iconGrid=GBT.cfg.iconGrid===false; gbtSaveCfg(); return '网格吸附已切换'; });
['bottom','top','left','right'].forEach((p,i)=>xf('bar'+i,'任务栏置'+['底','顶','左','右'][i],['⬇','⬆','⬅','➡'][i],'系统增强',()=>gbtCmd('ui bar '+p)));
xf('iconbig','放大图标','🔍','系统增强',()=>gbtCmd('ui icon '+Math.min(90,+(GBT.cfg.icon||52)+8)));
xf('iconsmall','缩小图标','🔎','系统增强',()=>gbtCmd('ui icon '+Math.max(24,+(GBT.cfg.icon||52)-8)));
xf('fontbig','放大字体','🅰','系统增强',()=>gbtCmd('ui font '+Math.min(24,+(GBT.cfg.fontSize||12)+1)));
xf('fontsmall','缩小字体','🔤','系统增强',()=>gbtCmd('ui font '+Math.max(10,+(GBT.cfg.fontSize||12)-1)));
xf('radius','切换窗口圆角','◯','系统增强',()=>{ GBT.cfg.radius=+(GBT.cfg.radius||12)>8?4:18; gbtSaveCfg(); gbtApplyUI(); return '圆角已切换'; });
xf('alpha','切换毛玻璃透明','🌫','系统增强',()=>{ GBT.cfg.transparency=+(GBT.cfg.transparency||0)>0?0:.5; gbtSaveCfg(); gbtApplyUI(); return '透明度已切换'; });
xf('dark','深色 / 浅色窗口','🌙','系统增强',()=>{ GBT.cfg.dark=!GBT.cfg.dark; gbtSaveCfg(); gbtApplyUI(); return '深色窗口已切换'; });
xf('statustog','显示 / 隐藏状态栏','📶','系统增强',()=>{ GBT.cfg.status=!GBT.cfg.status; gbtSaveCfg(); gbtApplyUI(); return '状态栏已切换'; });
xf('dockcap','任务栏扩容','➕','系统增强',()=>{ GBT.cfg.dockCap=Math.min(40,+(GBT.cfg.dockCap||16)+4); gbtSaveCfg(); renderTaskbar(); return '任务栏容量 '+GBT.cfg.dockCap; });
xf('fullscreen','全屏桌面','⛶','系统增强',()=>{ const d=$('desk'); if(!document.fullscreenElement)d.requestFullscreen&&d.requestFullscreen(); else document.exitFullscreen(); return '已切换全屏'; });
/* 效率工具 12 项 */
xf('searchall','全局搜索','🔎','效率工具',openX('search','已打开全局搜索'));
xf('quick','快捷操作中心','⚡','效率工具',()=>{ sysNotifyCenter(); return '已打开快捷操作'; });
xf('taskview','任务视图','▦','效率工具',openX('taskmgr','已打开任务视图'));
xf('clipboard','剪贴板历史','📋','效率工具',openX('clip','已打开剪贴板'));
xf('notify','通知中心','🔔','效率工具',()=>{ sysNotifyCenter(); return '已打开通知中心'; });
xf('control','控制面板','⚙','效率工具',openX('control','已打开控制面板'));
xf('featcenter','功能中心','✨','效率工具',openX('features','已打开功能中心（'+FEATS.length+' 项）'));
xf('appmgr','应用管理','📦','效率工具',openX('appmgr','已打开应用管理'));
xf('vmtools','虚拟机工具箱','🧰','效率工具',openX('vmtools','已打开虚拟机工具箱'));
xf('shortcuts','快捷键说明','⌨','效率工具',openX('shortcuts','已打开快捷键'));
xf('region','区域与语言','🌏','效率工具',openX('region','已打开区域与语言'));
xf('power','电源与电池','🔋','效率工具',openX('power','已打开电源与电池'));
GBX_ACTS.forEach(a=>feat(a[0],a[1],a[2],a[3],function(){
  const r=a[4]();
  if(r&&typeof r.then==='function'){ r.then(t=>{ try{ sysNotify(a[1],String(t)); }catch(_){} }); return '操作已真实执行，结果已发到通知中心'; }
  return r;
}));
/* 功能中心标题显示总数；运行时新增窗口渲染拦截 */
const _gbxPrevWinBody=renderWinBody;
renderWinBody=function(el,id){
  const b=el.querySelector('.dw-body');
  if(id==='gbruntime'){ b.style.padding=''; return SYS_WIN.gbruntime(b); }
  return _gbxPrevWinBody(el,id);
};
if(typeof renderTaskbar==='function'&&$('deskTbItems')) renderTaskbar();
if(typeof gbtApplyUI==='function'&&$('desk')) gbtApplyUI();
