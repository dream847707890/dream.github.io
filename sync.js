/* ==========================================================
   GPT All · 账号对话同步
   未登录：对话只在本机（游客会话，随时可见）
   登录：本机 + 云端合并后同步到该账号，另一台登录同一账号的设备自动看到
   退出：立即回到「只有本机」的游客会话，云端对话不再显示；重新登录才恢复
   ========================================================== */
'use strict';
const SYNC={
  token:'', at:0, timer:null, pushTimer:null, busy:false, lastPush:0,
  g(k,d){ return LS.get('sync_'+k,d); }, s(k,v){ LS.set('sync_'+k,v); }
};
function syncApi(path,extra){
  return fetch('/api/sync/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(Object.assign({token:SYNC.token},extra||{}))}).then(async r=>{
      let j={}; try{ j=await r.json(); }catch(_){ throw new Error('服务端返回异常（HTTP '+r.status+'）'); }
      if(!r.ok||!j.ok) throw new Error((j.error&&j.error.message)||('HTTP '+r.status));
      return j;
    });
}
/* 云端只能放文本：图片 data URL 与本机 blob 产物不能跨设备 */
function cloudSafe(chats){
  try{ return JSON.parse(JSON.stringify(chats||[])).slice(0,200).map(c=>{
    c.msgs=(c.msgs||[]).slice(-80).map(m=>{
      if(m.images) delete m.images;
      if(m.media) m.media=m.media.filter(x=>x&&x.url&&!x.url.startsWith('blob:'));
      if(m.text&&m.text.length>30000) m.text=m.text.slice(0,30000)+'…（同步截断）';
      m.streaming=false; return m;
    });
    return c;
  }); }catch(_){ return []; }
}
function mergeChats(cloud,local){
  const map=new Map();
  (cloud||[]).forEach(c=>{ if(c&&c.id) map.set(c.id,c); });
  (local||[]).forEach(c=>{ if(!c||!c.id) return;
    const e=map.get(c.id);
    if(!e||(c.msgs||[]).length>(e.msgs||[]).length) map.set(c.id,c);
  });
  return [...map.values()];
}
function applyChats(list,active){
  S.chats=list.length?list:[{id:uid(),title:'新对话',msgs:[],created:Date.now()}];
  S.active=(active&&S.chats.some(c=>c.id===active))?active:S.chats[0].id;
  LS.set('chats',S.chats); LS.set('active',S.active);
  renderWhenIdle();
}
/* 打字 / 软键盘弹出期间不做全量重绘，避免抢主线程导致键盘唤起慢 */
function typingNow(){
  const a=document.activeElement;
  return !!(window.KB&&KB.open)||!!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName||''));
}
function renderWhenIdle(){
  if(!(window.KB&&KB.open)){ if(typeof renderAll==='function') renderAll(); return; }
  let n=0;
  const t=setInterval(()=>{
    n++;
    if(!(window.KB&&KB.open)||n>20){ clearInterval(t); if(typeof renderAll==='function') renderAll(); }
  },300);
}
function guestSave(){ LS.set('guest_chats',S.chats); LS.set('guest_active',S.active); }
function guestGet(){ const c=LS.get('guest_chats',null); return Array.isArray(c)&&c.length?c:null; }
function syncSettingOn(){ return !window.MineState||MineState.settings.cloudSync!==false; }
function syncBadge(txt){
  const d=$('mineDot'); if(d) d.textContent=txt;
  const b=document.querySelector('.free-badge');
  if(b) b.textContent=txt?'● 本站完全免费 · 对话已登录同步':'● 本站完全免费 · 数据仅存本机';
}
async function syncPush(force){
  if(!SYNC.token||!syncSettingOn()||SYNC.busy) return;
  const chats=cloudSafe(S.chats);
  try{ const j=await syncApi('push',{chats,at:SYNC.at});
    SYNC.at=j.at||Date.now(); SYNC.lastPush=Date.now();
    if(force) toast('已同步 '+chats.length+' 个对话到账号');
  }catch(e){ console.warn('sync push:',e.message); }
}
function queuePush(){
  if(!SYNC.token||!syncSettingOn()) return;
  clearTimeout(SYNC.pushTimer);
  SYNC.pushTimer=setTimeout(()=>syncPush(false),1400);
}
async function syncPull(show){
  if(!SYNC.token||!syncSettingOn()||SYNC.busy) return;
  try{
    const j=await syncApi('pull');
    if(j.at&&j.at!==SYNC.at&&!ctrl){
      SYNC.at=j.at; applyChats(j.chats||[],LS.get('active',null));
      if(show) toast('已从账号拉取 '+((j.chats||[]).length)+' 个对话');
    }
  }catch(e){ console.warn('sync pull:',e.message); }
}
async function syncAttach(token){
  if(!token) return syncDetach();
  SYNC.token=token; SYNC.busy=true;
  try{
    if(!syncSettingOn()){ syncBadge(''); return; }
    const j=await syncApi('pull');
    SYNC.at=j.at||0;
    const local=guestGet()||S.chats;
    const merged=mergeChats(j.chats||[],local);
    LS.set('cloud_cache',j.chats||[]);
    applyChats(merged,LS.get('active',null));
    await syncPush(false);
    syncBadge('●');
    toast('已登录：'+merged.length+' 个对话已与账号同步');
  }catch(e){ console.warn('sync attach:',e.message); toast('账号同步暂不可用，本机会话不受影响'); }
  finally{ SYNC.busy=false; }
  clearInterval(SYNC.timer);
  SYNC.timer=setInterval(()=>{ if(document.visibilityState!=='hidden'&&!typingNow()) syncPull(false); },30000);
  window.addEventListener('focus',syncOnFocus);
}
function syncOnFocus(){
  if(!SYNC.token||typingNow()) return;
  setTimeout(()=>{ if(!typingNow()) syncPull(false); },600);
}
async function syncDetach(){
  const had=!!SYNC.token;
  clearInterval(SYNC.timer); window.removeEventListener('focus',syncOnFocus);
  clearTimeout(SYNC.pushTimer);
  if(had&&syncSettingOn()) await syncPush(false);
  SYNC.token=''; SYNC.at=0;
  LS.set('cloud_cache',cloudSafe(S.chats));
  const g=guestGet()||[{id:uid(),title:'新对话',msgs:[],created:Date.now()}];
  applyChats(g,LS.get('guest_active',null)); guestSave(); syncBadge('');
  if(had) toast('已退出账号：现在只显示这台设备上的对话，登录回来即可恢复账号对话');
}
/* 包装 save：登录后每次保存都会排队同步；未登录时更新游客会话 */
const _origSave=window.save;
window.save=function(){
  _origSave.apply(this,arguments);
  if(SYNC.token) queuePush(); else guestSave();
};
/* 会话变更钩子（mine.js 登录 / 退出 / 失效时触发） */
window.onMineSessionChange=tok=>{ if(tok) syncAttach(tok); else syncDetach(); };
/* 页面启动时恢复登录态 */
if(window.MineState&&MineState.token){
  syncAttach(MineState.token);
}else{
  if(!guestGet()) guestSave();
  syncBadge('');
}
