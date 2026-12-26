/* ==========================================================
   GPT All · 视频生成升级：AI 分镜脚本 + 多镜头切换 + 内容全变
   替换 app.js 的 runVideoTask：按用户内容生成 N 幕不同画面，支持硬切 / 淡入淡出 / 交叉溶解，
   每幕有独立提示词、独立画面、独立镜头运动与字幕，最长 60 秒。
   ========================================================== */
'use strict';
const V2_VIEWS=[
  ['全景远景','广角建立镜头，展示完整环境与天气光线'],
  ['主体中景','主体居中清晰呈现，背景虚化'],
  ['侧面视角','45 度侧拍，展示轮廓与空间层次'],
  ['俯拍全貌','高空俯视，展示布局与纹理'],
  ['低角度仰拍','贴近地面的仰视视角，强调气势'],
  ['逆光剪影','逆光与光晕，暖色调氛围'],
  ['细节特写','局部微距特写，材质与细节清晰'],
  ['动作瞬间','动态瞬间，轻微运动模糊'],
  ['纵深构图','前景遮挡 + 纵深透视，层次丰富'],
  ['收尾远景','画面渐远，收束感构图']
];
const V2_MOVES=['push','pull','pan','pan','push','static'];
function v2Local(raw,N){
  return Array.from({length:N},(_,i)=>({
    desc:raw+'，'+V2_VIEWS[i%V2_VIEWS.length][1]+'，第 '+(i+1)+' 幕，与前面几幕构图完全不同',
    cap:(raw.length>16?raw.slice(0,16):raw)+' · 第 '+(i+1)+' 幕',
    move:V2_MOVES[i%V2_MOVES.length]
  }));
}
async function v2Script(raw,N,style,ai){
  const fb=v2Local(raw,N);
  if(ai===false) return fb;
  let out='';
  const q='你在为一段 '+N+' 个镜头的短片写分镜脚本。主题是：「'+raw+'」，画面风格：'+(style||'写实照片')+'。\n'+
    '只输出一个 JSON 数组，不要解释、不要代码块标记。每个元素形如 {"desc":"这一幕完整画面描述，用于文生图，必须具体到主体/环境/光线/构图","cap":"这一幕的中文短字幕，不超过 14 字","move":"push|pull|pan|static 之一"}。\n'+
    '要求：'+N+' 幕必须彼此不同（不同景别、不同视角、不同时间点），整体讲清「'+raw+'」这件事，字幕连起来有叙事。';
  const work=(async()=>{ try{ await miniAsk(q,d=>{ out+=d; },'你是电影分镜师，只输出 JSON 数组。'); }catch(_){ } })();
  await Promise.race([work,new Promise(r=>setTimeout(r,14000))]);
  try{
    const m=out.match(/\[[\s\S]*\]/); if(!m) return fb;
    const arr=JSON.parse(m[0]);
    if(!Array.isArray(arr)||!arr.length) return fb;
    return Array.from({length:N},(_,i)=>{
      const a=arr[i%arr.length]||{};
      return {desc:String(a.desc||fb[i].desc).slice(0,300),cap:String(a.cap||fb[i].cap).slice(0,20),
        move:['push','pull','pan','static'].includes(a.move)?a.move:fb[i].move};
    });
  }catch(_){ return fb; }
}
function v2ShotCount(secs,opt){
  if(opt&&opt!=='auto'&&+opt>0) return Math.max(2,Math.min(12,+opt));
  return secs<=5?4:secs<=10?5:secs<=20?6:secs<=30?8:secs<=45?10:12;
}
function v2DrawFallback(cx,k,N,raw){
  const hue=(k*47+200)%360;
  const g=cx.createLinearGradient(0,0,512,512);
  g.addColorStop(0,'hsl('+hue+',55%,22%)'); g.addColorStop(1,'hsl('+((hue+60)%360)+',60%,48%)');
  cx.fillStyle=g; cx.fillRect(0,0,512,512);
  cx.fillStyle='hsla('+((hue+30)%360)+',80%,70%,.55)';
  cx.beginPath(); cx.arc(120+k*31,110+k*17,54+k*6,0,Math.PI*2); cx.fill();
  cx.fillStyle='rgba(0,0,0,.32)';
  for(let j=0;j<4;j++){ cx.beginPath(); cx.moveTo(0,512); cx.lineTo(90+j*150+k*13,220+j*38); cx.lineTo(220+j*150+k*13,512); cx.fill(); }
  cx.strokeStyle='rgba(255,255,255,.12)'; cx.lineWidth=1;
  for(let x=0;x<512;x+=32){ cx.beginPath(); cx.moveTo(x,0); cx.lineTo(x,512); cx.stroke(); }
}
function v2Scene(cx,img,shot,k,t,move,cap,raw,N,secs,elapsed){
  cx.save(); cx.fillStyle='#0b1020'; cx.fillRect(0,0,512,512);
  let z=1, ox=0, oy=0;
  if(move==='push') z=1+0.18*t; else if(move==='pull') z=1.18-0.18*t;
  else if(move==='pan') ox=-(512*0.16)*t;
  const w=512*z, h=512*z, dx=-(w-512)/2+ox, dy=-(h-512)/2+oy;
  if(img){ try{ cx.drawImage(img,dx,dy,w,h); }catch(_){ v2DrawFallback(cx,k,N,raw); } }
  else v2DrawFallback(cx,k,N,raw);
  const grad=cx.createLinearGradient(0,350,0,512);
  grad.addColorStop(0,'rgba(0,0,0,0)'); grad.addColorStop(1,'rgba(0,0,0,.82)');
  cx.fillStyle=grad; cx.fillRect(0,340,512,172);
  cx.fillStyle='#fff'; cx.textAlign='center';
  cx.font='bold 23px sans-serif'; cx.fillText(cap||('第 '+(k+1)+' 幕'),256,442);
  cx.font='13px sans-serif'; cx.fillStyle='rgba(255,255,255,.72)';
  cx.fillText('镜头 '+(k+1)+'/'+N+' · '+(elapsed|0)+' / '+secs+' 秒',256,478);
  cx.restore();
}
/* 并发受限地生成每个镜头的不同画面 */
async function v2Images(shots,style,ai,onProg){
  const out=new Array(shots.length).fill(null);
  const seed=Date.now()+Math.floor(Math.random()*99999);
  let cursor=0;
  const worker=async()=>{
    while(cursor<shots.length){
      const i=cursor++;
      const u=imgUrl(shots[i].desc+'，'+(style||'写实照片')+'，电影感',seed+i*7919);
      try{
        const im=await Promise.race([loadImg(u,true),new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout')),16000))]);
        out[i]={im,url:u};
      }catch(_){ out[i]=null; }
      onProg&&onProg(out.filter(Boolean).length,shots.length);
    }
  };
  await Promise.all([worker(),worker(),worker()]);
  return out;
}
window.runVideoTask=async function(p,opts){
  opts=opts||{};
  const secs=Math.min(60,Math.max(5,+opts.seconds||10)), raw=opts.raw||p;
  const style=opts.style||'', cut=opts.cut||'hard';
  const N=v2ShotCount(secs,opts.shots);
  const ai=window.MineState?MineState.settings.videoAiScript!==false:true;
  const aiMsg=pushTaskMsg('生成视频：'+raw+'（'+secs+' 秒 · '+N+' 个镜头 · '+({hard:'硬切',fade:'淡入淡出',dissolve:'交叉溶解'}[cut]||'硬切')+'）');
  aiMsg.text='正在按「'+raw+'」写 '+N+' 幕分镜脚本…'; renderMessages();
  try{
    const shots=await v2Script(raw,N,style,ai);
    aiMsg.text='分镜已定，正在为 '+N+' 幕各生成一张不同的画面…'; renderMessages();
    const pics=await v2Images(shots,style,ai,(done,total)=>{ aiMsg.text='正在生成第 '+done+' / '+total+' 幕画面…'; renderMessages(); });
    aiMsg.media=pics.filter(Boolean).map(x=>({type:'image',url:x.url}));
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){
      aiMsg.text='当前浏览器不支持本地视频合成，已展示 '+pics.filter(Boolean).length+' 幕分镜图：\n\n'+shots.map((s,i)=>(i+1)+'. '+s.desc).join('\n');
      return finishTaskMsg(aiMsg);
    }
    const cv=document.createElement('canvas'); cv.width=512; cv.height=512;
    const cx=cv.getContext('2d'), stream=cv.captureStream(12);
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(x=>MediaRecorder.isTypeSupported?.(x))||'video/webm';
    const rec=new MediaRecorder(stream,{mimeType:mime}), chunks=[];
    rec.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
    const done=new Promise(r=>rec.onstop=r);
    rec.start();
    const frames=secs*12, seg=Math.ceil(frames/N), t0=Date.now();
    for(let k=0;k<frames;k++){
      const idx=Math.min(N-1,Math.floor(k/seg)), local=(k%seg)/seg;
      const shot=shots[idx], pic=pics[idx];
      cx.save();
      v2Scene(cx,pic?pic.im:null,shot,idx,local,shot.move,shot.cap,raw,N,secs,k/12);
      /* 镜头切换：硬切 / 淡入淡出 / 交叉溶解 */
      const edge=k%seg;
      if(edge<5&&idx>0&&cut!=='hard'){
        if(cut==='fade'){ cx.fillStyle='rgba(0,0,0,'+(1-edge/5)*.9+')'; cx.fillRect(0,0,512,512); }
        else if(cut==='dissolve'){
          const prev=pics[idx-1], a=1-edge/5;
          cx.globalAlpha=a;
          v2Scene(cx,prev?prev.im:null,shots[idx-1],idx-1,1,shots[idx-1].move,shots[idx-1].cap,raw,N,secs,k/12);
          cx.globalAlpha=1;
          cx.globalAlpha=1-a;
          v2Scene(cx,pic?pic.im:null,shot,idx,local,shot.move,shot.cap,raw,N,secs,k/12);
          cx.globalAlpha=1;
        }
      }
      cx.restore();
      if(k%24===0){ aiMsg.text='正在合成 '+secs+' 秒 / '+N+' 镜头视频… 已完成 '+Math.round(k/frames*100)+'%'; renderMessages(); }
      await new Promise(r=>setTimeout(r,Math.max(0,(k+1)*83-(Date.now()-t0))));
    }
    rec.stop(); await done;
    const url=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));
    aiMsg.media=[{type:'video',url:url}].concat(aiMsg.media);
    aiMsg.text='✓ 已按「'+raw+'」生成 '+secs+' 秒视频：'+N+' 个不同镜头（'+({hard:'硬切',fade:'淡入淡出',dissolve:'交叉溶解'}[cut])+'）、'+
      pics.filter(Boolean).length+' 张按分镜生成的画面、每幕独立镜头运动与字幕。内容随你填的描述整体变化，不是同一张图换字幕。\n\n'+
      '分镜脚本：\n'+shots.map((s,i)=>(i+1)+'. '+s.cap+' — '+s.desc.slice(0,90)).join('\n')+
      (pics.filter(Boolean).length<N?'\n\n（'+(N-pics.filter(Boolean).length)+' 幕的文生图未返回，已用本地程序化画面兜底，镜头与内容仍然不同）':'');
    attLog('video-generate',raw+' · '+N+' 镜头',secs);
  }catch(e){ aiMsg.text='视频合成未完成：'+((e&&e.message)||e)+(aiMsg.media.length?'；已展示分镜图。':''); }
  finishTaskMsg(aiMsg);
};
