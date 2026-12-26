/* ==========================================================
   GPT All · AI 浏览器
   在「一个标签页里」运行一个带多标签的浏览器外壳：地址栏、前进后退、
   新标签页、站内起始页 / AI 搜索结果页、可嵌入站点 iframe、AI 侧栏、
   把页面保存进虚拟机。全程不跳转当前网址。
   依赖 app.js 的 $ / esc / LS / miniStream / byId / routeOf；device.js 的 toast / DeskAPI
   ========================================================== */
'use strict';

const BS = {
  get(k,d){ return LS.get('bs_'+k,d); }, set(k,v){ LS.set('bs_'+k,v); }
};
let BTABS = BS.get('tabs', []);
let BACTIVE = BS.get('active', 0);
let BSEQ = BS.get('seq', 0);
let BAI = BS.get('aiOpen', true);
const BSITES = [
  ['Wikipedia','https://en.wikipedia.org/wiki/Main_Page','百科'],
  ['MDN Web Docs','https://developer.mozilla.org/zh-CN/','开发文档'],
  ['GitHub','https://github.com','代码'],
  ['arXiv','https://arxiv.org','论文'],
  ['OpenStreetMap','https://www.openstreetmap.org/export/embed.html','地图'],
  ['W3Schools','https://www.w3schools.com','教程'],
  ['example.com','https://example.com','测试页'],
  ['本站首页','./index.html','内部']
];
function bsave(){ BS.set('tabs',BTABS); BS.set('active',BACTIVE); BS.set('seq',BSEQ); BS.set('aiOpen',BAI); }
function btab(){ return BTABS[BACTIVE]; }
function bframe(id){ return $('bf_'+id); }
function bIsUrl(s){ return /^(https?:\/\/|\.\/|\/)/i.test(s) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s); }
function bNorm(s){
  s=String(s||'').trim(); if(!s) return '';
  if(/^\.\//.test(s)||/^\//.test(s)) return s;
  if(!/^https?:\/\//i.test(s)) s='https://'+s;
  return s;
}
function bTitle(u){
  try{ const h=new URL(u,location.href).hostname.replace(/^www\./,''); return h; }catch(_){ return String(u).slice(0,28); }
}
function bNewTab(url,title,focus){
  const id=++BSEQ;
  const t={id,title:title||'新标签页',url:url||'',hist:[],hi:-1,kind:'new',at:Date.now()};
  BTABS.push(t); if(focus!==false) BACTIVE=BTABS.length-1;
  bsave(); bRender();
  if(url) bNav(url);
  return t;
}
function bCloseTab(id){
  const i=BTABS.findIndex(t=>t.id===id); if(i<0) return;
  const f=bframe(id); if(f) f.remove();
  BTABS.splice(i,1);
  if(!BTABS.length) bNewTab();
  else { BACTIVE=Math.min(BACTIVE,BTABS.length-1); bsave(); bRender(); }
}
function openBrowser(url,title){
  openOv('browserOverlay');
  if(!BTABS.length) bNewTab();
  if(url){ const t=btab(); if(t && (t.url||t.kind!=='new')) bNewTab(url,title); else bNav(url); }
  else bRender();
}

/* ---------- 渲染 ---------- */
function bRender(){
  const bar=$('bsTabs'); if(!bar) return;
  bar.innerHTML=BTABS.map((t,i)=>'<div class="bs-tab '+(i===BACTIVE?'on':'')+'" data-bt="'+t.id+'">'+
    '<span class="bs-fav">'+esc((t.title||'N')[0].toUpperCase())+'</span><span class="bs-tt">'+esc(t.title||'新标签页')+'</span>'+
    '<button class="bs-x" data-bx="'+t.id+'">×</button></div>').join('')+
    '<button class="bs-new" id="bsNewTab" title="新建标签页">＋</button>';
  bar.querySelectorAll('[data-bt]').forEach(el=>el.onclick=e=>{
    if(e.target.closest('[data-bx]')) return;
    BACTIVE=BTABS.findIndex(t=>t.id===+el.dataset.bt); bsave(); bRender();
  });
  bar.querySelectorAll('[data-bx]').forEach(el=>el.onclick=e=>{ e.stopPropagation(); bCloseTab(+el.dataset.bx); });
  $('bsNewTab').onclick=()=>bNewTab();
  const t=btab();
  $('bsUrl').value=t&&t.url?t.url:'';
  $('bsBack').disabled=!t||t.hi<=0;
  $('bsFwd').disabled=!t||t.hi>=t.hist.length-1;
  $('bsAiPane').classList.toggle('show',BAI);
  $('bsAiBtn').classList.toggle('on',BAI);
  bRenderFrame();
}
function bEnsureFrame(t){
  let f=bframe(t.id);
  if(!f){
    f=document.createElement('iframe');
    f.id='bf_'+t.id; f.className='bs-frame';
    f.setAttribute('referrerpolicy','no-referrer');
    f.setAttribute('allow','fullscreen; clipboard-read; clipboard-write; autoplay');
    $('bsStage').appendChild(f);
  }
  return f;
}
function bRenderFrame(){
  const stage=$('bsStage'); if(!stage) return;
  BTABS.forEach(t=>{ const f=bEnsureFrame(t); f.style.display=(t===btab())?'block':'none'; });
  const t=btab(); if(!t) return;
  const f=bframe(t.id);
  if(t.kind==='new'&&!t.url){ f.removeAttribute('src'); f.srcdoc=bStartHTML(); }
  else if(t.kind==='ai'||t.kind==='srcdoc'){ f.removeAttribute('src'); f.srcdoc=t.html||bStartHTML(); }
  else if(f.dataset.loaded!==t.url){ f.removeAttribute('srcdoc'); f.src=t.url; f.dataset.loaded=t.url; }
  $('bsHint').innerHTML=t.kind==='iframe'&&t.url
    ? '当前标签：<b>'+esc(t.title)+'</b> · '+esc(t.url.slice(0,90))+'　<span>页面空白？该站点可能禁止被嵌入，可「外部打开」或让 AI 代读。</span>'
    : '站内页（AI 结果页 / 起始页）可正常显示，外站能否显示取决于对方是否允许被嵌入。';
}
function bStartHTML(){
  const cards=BSITES.map(s=>'<a class="bcard" href="'+s[1]+'" data-bgo="'+s[1]+'"><b>'+esc(s[0])+'</b><small>'+esc(s[2])+' · '+esc(s[1].replace(/^https?:\/\//,''))+'</small></a>').join('');
  return '<!doctype html><html><head><meta charset="utf-8"><style>'+
    'body{margin:0;padding:34px 26px;font-family:system-ui,"PingFang SC",sans-serif;background:#f6f8fc;color:#172033}'+
    'h1{font-size:22px;margin:0 0 6px}p{color:#6a7590;font-size:13px;margin:0 0 20px}'+
    '.bx{display:flex;gap:8px;max-width:640px;margin-bottom:24px}input{flex:1;padding:11px 14px;border:1px solid #d8dfee;border-radius:10px;font-size:14px;outline:none}'+
    'button{padding:11px 18px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-size:14px;cursor:pointer}'+
    '.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;max-width:900px}'+
    '.bcard{display:block;padding:14px;background:#fff;border:1px solid #e3e9f5;border-radius:12px;text-decoration:none;color:#172033;box-shadow:0 1px 3px rgba(20,40,90,.04)}'+
    '.bcard b{display:block;font-size:14px}.bcard small{display:block;color:#8390a8;font-size:11px;margin-top:5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
    '.tip{margin-top:26px;font-size:12px;color:#8a94aa;max-width:760px;line-height:1.7}'+
    '</style></head><body><h1>新标签页</h1><p>在这一个标签页里浏览，不会跳走当前网址。输入网址或搜索词。</p>'+
    '<div class="bx"><input id="q" placeholder="输入网址，或直接输入想搜的内容"><button id="go">前往</button></div>'+
    '<div class="g">'+cards+'</div><div class="tip">这是浏览器外壳里的起始页。点站点卡片或输入地址后，内容会在<strong>本标签</strong>里加载；不允许被嵌入的站点会显示空白，可用顶部「外部打开」或「AI 代读」。</div>'+
    '<script>function go(v){parent.bFromFrame(v)}document.getElementById("go").onclick=()=>go(document.getElementById("q").value);'+
    'document.getElementById("q").onkeydown=e=>{if(e.key==="Enter")go(e.target.value)};'+
    'document.querySelectorAll("[data-bgo]").forEach(a=>a.onclick=e=>{e.preventDefault();parent.bFromFrame(a.getAttribute("data-bgo"))});<\/script></body></html>';
}
/* 起始页/结果页里的链接点击 → 回到同一个标签内导航 */
function bFromFrame(v){ bNav(v); }

function bSetKind(t,kind,html){ t.kind=kind; if(html!==undefined) t.html=html; bsave(); }

function bNav(raw,push){
  const t=btab(); if(!t) return;
  let v=String(raw||'').trim(); if(!v) return;
  if(v==='bs:start'){ t.url=''; t.title='新标签页'; bSetKind(t,'new'); bRender(); return; }
  if(!bIsUrl(v)){ bSearch(v); return; }
  const url=bNorm(v);
  if(push!==false){
    t.hist=t.hist.slice(0,t.hi+1); t.hist.push(url); t.hi=t.hist.length-1;
  }
  t.url=url; t.title=bTitle(url); t.kind='iframe';
  delete t.html; bsave(); bRender();
  // 5 秒后若 iframe 仍空白，给出可操作的降级提示（不自动改判，避免误伤正常站点）
  const f=bframe(t.id); if(f){ f.dataset.loaded=url;
    setTimeout(()=>{ if(btab()===t&&t.kind==='iframe'){
      const el=$('bsHint'); if(el) el.innerHTML+=' <button class="mini-btn" onclick="bFallback()">页面空白？换成 AI 代读页</button>';
    }},4500); }
}
function bFallback(){
  const t=btab(); if(!t||!t.url) return;
  const html=bFallbackHTML(t.url,t.title);
  t.kind='srcdoc'; t.html=html; bsave(); bRenderFrame();
}
function bFallbackHTML(url,title){
  return '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:50px 30px;font-family:system-ui,"PingFang SC";background:#f7f9fd;color:#1b2540}'+
    'h2{font-size:20px}p{color:#6b7690;font-size:14px;line-height:1.8;max-width:680px}a{color:#2563eb}'+
    '.u{background:#fff;border:1px solid #e2e9f6;padding:12px 16px;border-radius:10px;font-family:monospace;font-size:13px;max-width:680px;word-break:break-all}'+
    '</style></head><body><h2>该站点没有在这个标签里显示</h2><p>浏览器安全策略（X-Frame-Options / CSP）允许网站禁止自己被嵌进别的页面，这是所有浏览器都遵守的规则，网页无法绕过。你可以用下面两种方式继续，<strong>当前网址不会跳转</strong>。</p>'+
    '<div class="u">'+esc(url)+'</div><p style="margin-top:18px"><a href="'+esc(url)+'" target="_blank" rel="noopener">在外部新标签打开（由你本机网络决定能否访问）</a><br>或用右侧「AI 代读」让模型基于网址与你能看到的文本帮你整理内容。</p>'+
    '<p style="font-size:12px;color:#93a0b8">标题：'+esc(title)+'</p></body></html>';
}
function bBack(){ const t=btab(); if(t&&t.hi>0){ t.hi--; bNav(t.hist[t.hi],false); } }
function bFwd(){ const t=btab(); if(t&&t.hi<t.hist.length-1){ t.hi++; bNav(t.hist[t.hi],false); } }
function bReload(){ const t=btab(); if(!t) return; const f=bframe(t.id); if(f){ if(t.kind==='iframe'){ f.src=t.url+'#r='+Date.now(); } else bRenderFrame(); } }
function bHome(){ bNav('bs:start'); }
function bGo(){ bNav($('bsUrl').value); }
function bExternal(){ const t=btab(); if(t&&t.url) window.open(t.url,'_blank','noopener'); }

/* ---------- AI 搜索 / 代读 ---------- */
function bResultHTML(q,txt){
  const safe=String(txt||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))
    .replace(/\n/g,'<br>');
  return '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:36px 30px;font-family:system-ui,"PingFang SC";background:#fff;color:#1b2540;line-height:1.85}'+
    'h1{font-size:22px;margin:0 0 6px}.s{color:#7b87a0;font-size:13px;margin-bottom:24px}.c{max-width:780px;font-size:15px}'+
    '.tag{display:inline-block;background:#eaf1ff;color:#2563eb;border-radius:6px;padding:2px 8px;font-size:12px}'+
    '</style></head><body><span class="tag">AI 结果页</span><h1>'+esc(q.slice(0,80))+'</h1>'+
    '<div class="s">由当前模型在本标签内生成 · 没有跳转页面</div><div class="c">'+safe+'</div></body></html>';
}
async function bSearch(q){
  const t=btab(); if(!t) return;
  t.url='ai:'+q; t.title=q.slice(0,18); t.kind='srcdoc';
  t.html=bResultHTML(q,'正在让模型回答…'); bsave(); bRender();
  let out='';
  const msgs=[{role:'system',content:'你是内置在浏览器标签页里的 AI 搜索助手。用中文给出清晰、简洁、结构化的回答，尽量给出要点和可继续查阅的公开网址。不要声称自己真的打开过网页。'},
             {role:'user',content:q}];
  try{ await miniStream(q,msgs,d=>{ out+=d; t.html=bResultHTML(q,out); bRenderFrame(); }); }
  catch(e){ out='（'+((e&&e.message)||e)+'）'; t.html=bResultHTML(q,out); bRenderFrame(); }
  bsave();
}
function bAiRead(){
  const t=btab(); if(!t) return;
  const q=t.url&&t.url.startsWith('ai:')?t.url.slice(3):('请根据这个网址帮我整理要点与背景：'+t.url+'（标题：'+t.title+'）。如果无法访问该页，请如实说明并给出你能确定的信息与公开检索建议。');
  bSearch(q);
}
async function bAiAsk(q){
  const pane=$('bsAiLog'); if(!pane) return;
  const t=btab();
  const ctx='当前浏览器标签：'+(t?t.title+' | '+(t.url||'起始页'):'无')+'。';
  const el=document.createElement('div'); el.className='bs-ai-msg ai'; el.textContent='…'; pane.appendChild(el); pane.scrollTop=pane.scrollHeight;
  let out='';
  const msgs=[{role:'system',content:'你是 AI 浏览器侧栏助手，用中文简洁回答。'+ctx+'你只能看到标签的标题与网址，看不到跨域 iframe 里的正文，不要假装读过。'},
             {role:'user',content:q}];
  try{ await miniStream(q,msgs,d=>{ out+=d; el.textContent=out; pane.scrollTop=pane.scrollHeight; }); }
  catch(e){ el.textContent='（'+((e&&e.message)||e)+'）'; }
}
function bSaveToVM(){
  const t=btab(); if(!t) return;
  const name='浏览器/'+(t.title||'页面').replace(/[\\/:*?"<>|]/g,'_')+'.url.txt';
  const text='标题：'+(t.title||'')+'\n网址：'+(t.url||'')+'\n保存时间：'+new Date().toLocaleString('zh-CN')+
    '\n来源：AI 浏览器标签页\n\n说明：这是把当前标签页的地址与标题保存进虚拟机文档。网页无法拦截跨域 iframe 内部触发的真实文件下载，'+
    '需要下载文件时请用标签里的下载按钮，或点「外部打开」由本机浏览器下载，再用设备中心的本地文件夹授权放进电脑。';
  if(window.DeskAPI&&window.DeskAPI.saveDoc){ window.DeskAPI.saveDoc(name,text); toast('已保存到虚拟机：'+name); }
  else toast('虚拟机模块未就绪');
}
function bBind(){
  $('bsBack').onclick=bBack; $('bsFwd').onclick=bFwd; $('bsReload').onclick=bReload;
  $('bsHome').onclick=bHome; $('bsGo').onclick=bGo; $('bsNew').onclick=()=>bNewTab();
  $('bsUrl').onkeydown=e=>{ if(e.key==='Enter') bGo(); };
  $('bsExternal').onclick=bExternal; $('bsSaveVM').onclick=bSaveToVM;
  $('bsAiRead').onclick=bAiRead;
  $('bsAiBtn').onclick=()=>{ BAI=!BAI; bsave(); bRender(); };
  $('bsAiSend').onclick=()=>{ const v=$('bsAiInput').value.trim(); if(!v) return;
    const p=$('bsAiLog'); const d=document.createElement('div'); d.className='bs-ai-msg me'; d.textContent=v; p.appendChild(d);
    $('bsAiInput').value=''; bAiAsk(v); };
  $('bsAiInput').onkeydown=e=>{ if(e.key==='Enter') $('bsAiSend').click(); };
  $('bsClose').onclick=()=>closeOv('browserOverlay');
  $('bsOpenVM').onclick=bSaveToVM;
  $('bsQuick').onclick=()=>bAiAsk('帮我总结当前标签页，并给出三个可以继续看的公开网址');
}
window.BrowserAPI={ open:openBrowser, newTab:bNewTab, save:bSaveToVM, fromFrame:bFromFrame };

/* 启动绑定 */
bBind();
