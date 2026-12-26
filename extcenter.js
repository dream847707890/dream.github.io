/* ==========================================================
   GPT All · 拓展中心：可发布 / 不发布，发布后所有访客可见并可安装
   依赖 device.js 的 EXTS / D / applyExt / renderExtList / extName / esc / toast / openOv
   ========================================================== */
'use strict';
function ecApi(path,extra){
  return fetch('/api/ext/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(Object.assign({token:((window.MineState&&MineState.token)||'')},extra||{}))}).then(async r=>{
      let j={}; try{ j=await r.json(); }catch(_){ throw new Error('服务端返回异常（HTTP '+r.status+'）'); }
      if(!r.ok||!j.ok) throw new Error((j.error&&j.error.message)||('HTTP '+r.status));
      return j;
    });
}
/* 在「我的扩展」列表每项后面插入发布 / 取消发布按钮 */
const _origRenderExtList=window.renderExtList;
window.renderExtList=function(){
  _origRenderExtList.apply(this,arguments);
  const box=$('extList'); if(!box) return;
  box.querySelectorAll('.ext-item').forEach((el,i)=>{
    const e=EXTS[i]; if(!e) return;
    const b=document.createElement('button');
    b.textContent=e.pubId?'取消发布':'发布';
    b.className=e.pubId?'pub-on':'';
    b.onclick=async()=>{
      b.disabled=true;
      try{
        if(e.pubId){
          await ecApi('unpublish',{id:e.pubId,ownerKey:e.ownerKey});
          delete e.pubId; delete e.ownerKey; D.set('exts',EXTS);
          toast('已取消发布，从此只有你自己能用'); window.renderExtList();
        }else{
          const j=await ecApi('publish',{name:e.name,desc:'来自 '+esc(e.name)+' · '+e.code.length+' 字符，可一键安装',code:e.code});
          e.pubId=j.id; e.ownerKey=j.ownerKey; e.publishedAt=Date.now(); D.set('exts',EXTS);
          toast('✓ 已发布到拓展中心，所有访客都能看到并使用'); window.renderExtList();
        }
      }catch(err){ b.disabled=false; toast('操作失败：'+((err&&err.message)||err)); }
    };
    el.appendChild(b);
    if(e.pubId){ const tag=document.createElement('span'); tag.className='pub-tag'; tag.textContent='已发布'; el.appendChild(tag); }
  });
};
/* 拓展中心列表 */
async function ecLoad(){
  const box=$('ecList'), st=$('ecState'); if(!box) return;
  st.textContent='正在读取大家发布的扩展…';
  try{
    const j=await ecApi('list');
    EC_ITEMS=j.items||[];
    box.innerHTML=EC_ITEMS.length?EC_ITEMS.map((e,i)=>'<div class="ec-item"><div class="ec-ico">'+esc((e.name||'★').slice(0,1))+'</div>'+
      '<div class="ec-info"><b>'+esc(e.name)+'</b><small>'+esc(e.desc||'')+'</small>'+
      '<span>by '+esc(e.author||'匿名访客')+' · '+new Date(e.at).toLocaleString('zh-CN')+' · '+esc((e.code||'').length)+' 字符 · 已安装 '+(e.installs||0)+' 次</span></div>'+
      '<button class="btn primary" data-ei="'+i+'">安装到我的扩展</button><button class="btn" data-ec="'+i+'">查看代码</button></div>').join(''):
      '<div class="mail-empty">拓展中心还没有人发布扩展。你可以在「我的扩展」里写一个，然后点「发布」——发布后所有人都能在这里看到并使用；不发布就只有你自己用。</div>';
    box.querySelectorAll('[data-ei]').forEach(b=>b.onclick=async()=>{
      const e=EC_ITEMS[+b.dataset.ei]; if(!e) return;
      b.disabled=true;
      try{
        await ecApi('install',{id:e.id});
        EXTS.push({id:'inst'+Date.now().toString(36),name:e.name,code:e.code,on:true,from:'拓展中心 · '+(e.author||'匿名访客')});
        D.set('exts',EXTS); applyExt(); st.textContent='✓ 已安装「'+e.name+'」，去任务专栏 / 侧栏看看';
        toast('已安装扩展：'+e.name); ecLoad();
      }catch(err){ b.disabled=false; st.textContent='安装失败：'+((err&&err.message)||err); }
    });
    box.querySelectorAll('[data-ec]').forEach(b=>b.onclick=()=>{
      const e=EC_ITEMS[+b.dataset.ec]; if(!e) return;
      $('extCode').value=e.code; ecTab('mine'); $('extCode').focus(); toast('代码已载入编辑器，检查后再点「应用扩展」');
    });
    st.textContent='共 '+EC_ITEMS.length+' 个已发布扩展';
  }catch(err){ box.innerHTML='<div class="honest">读取失败：'+esc((err&&err.message)||err)+'</div>'; st.textContent=''; }
}
let EC_ITEMS=[];
function ecTab(t){
  document.querySelectorAll('.ext-tabs button').forEach(b=>b.classList.toggle('on',b.dataset.et===t));
  $('extMineBody').style.display=t==='mine'?'':'none';
  $('extCenterBody').style.display=t==='center'?'':'none';
  if(t==='center') ecLoad(); else window.renderExtList();
}
document.querySelectorAll('.ext-tabs [data-et]').forEach(b=>b.onclick=()=>ecTab(b.dataset.et));
$('ecRefresh').onclick=ecLoad;
window.ecLoad=ecLoad;
