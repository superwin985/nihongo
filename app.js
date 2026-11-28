window.stopAuto=()=>{};
/* 日语学习系统 — mobile PWA. Clip audio = Immersion Kit originals only (no TTS for clips). */
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>[...el.querySelectorAll(s)];
const main=$('#main'), title=$('#title'), subtitle=$('#subtitle');
const DB='jp_learn_sys_v1';
const state={tab:'ex', ex:null, gold:null, drill:null, twelve:null, shadowSegs:null, shadowTips:null, user:null, view:{}};

async function loadJSON(p){const r=await fetch(p); return r.json()}
function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function addDays(ymd,n){const [y,m,d]=ymd.split('-').map(Number);const dt=new Date(y,m-1,d);dt.setDate(dt.getDate()+n);return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`}
function uid(){return Math.random().toString(36).slice(2,10)}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

/* IndexedDB wrapper */
function idb(){return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('kv'))db.createObjectStore('kv')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function kvGet(k){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('kv').objectStore('kv').get(k);t.onsuccess=()=>res(t.result);t.onerror=()=>rej(t.error)})}
async function kvSet(k,v){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('kv','readwrite').objectStore('kv').put(v,k);t.onsuccess=()=>res();t.onerror=()=>rej(t.error)})}

async function loadUser(){
  let u=await kvGet('user');
  if(!u){
    u={mine:[],stars:{},gold:null,drill:null,review:{},settings:{}};
    await kvSet('user',u);
  }
  state.user=u; return u;
}
async function saveUser(){await kvSet('user',state.user)}

function setTab(tab){window.stopAuto();
  state.tab=tab;
  $$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  render();
  window.scrollTo(0,0);
}

$('#nav').onclick=e=>{const b=e.target.closest('button[data-tab]');if(b)setTab(b.dataset.tab)};

async function boot(){
  if('serviceWorker' in navigator){try{await navigator.serviceWorker.register('./sw.js')}catch(e){}}
  await loadUser();
  const [ex,twelve,goldSeed,drillSeed,segs,tips]=await Promise.all([
    loadJSON('data_ex.json'),loadJSON('twelve.json'),loadJSON('gold_seed.json'),
    loadJSON('drill_seed.json'),loadJSON('shadowing_segs.json'),loadJSON('shadowing_tips.json')
  ]);
  state.ex=ex; state.twelve=twelve; state.shadowSegs=segs; state.shadowTips=tips;
  if(!state.user.gold){
    const t=today();
    state.user.gold={interval:14,items:goldSeed.map(r=>({id:uid(),...r,round:1,added:addDays(t,-14),due:t,level:'new',history:[],demo:true}))};
  }
  if(!state.user.drill){
    state.user.drill={secs:5,cards:drillSeed.map(c=>({...c,id:uid(),tries:0,fast:0,demo:true}))};
  }
  await saveUser();
  render();
}

/* ========== 例句本 ========== */
function deckFilter(){
  const v=state.view.ex||{deck:'all',q:'',star:false,word:''};
  return v;
}
function renderEx(){
  title.textContent='例句本';
  const v=deckFilter();
  const decks=[
    {id:'all',label:'全部用法'},
    {id:'kakeru',label:'かける'},
    {id:'poly',label:'多义词1–100'},
    {id:'fixed',label:'固定搭配'},
    {id:'part',label:'助词'},
    {id:'mine',label:'我加的'},
  ];
  let items=[];
  if(v.deck==='kakeru'){
    items=state.ex.kakeru.map((c,i)=>({key:'k'+i,word:'かける',group:c.g,usage:c.u,usage_zh:c.z,ja:c.ja,zh:c.zh,work:c.work,clips:c.img?[{ja:c.ja,zh:c.zh,work:c.work,img:c.img,aud:c.aud}]:[],star:!!state.user.stars['k'+i]}));
  } else if(v.deck==='mine'){
    items=state.user.mine.map(m=>({...m,key:m.id,clips:m.img?[{ja:m.ja,zh:m.zh,work:m.work||'我加的',img:m.img,aud:m.aud}]:[]}));
  } else {
    items=state.ex.usages.filter(u=>{
      if(v.deck==='fixed') return u.w==='固定搭配';
      if(v.deck==='part') return u.w==='助词';
      if(v.deck==='poly') return u.w!=='固定搭配'&&u.w!=='助词';
      return true;
    }).map(u=>({key:'u'+u.i,word:u.w,group:u.g,usage:u.u,usage_zh:u.z,ja:u.e,zh:'',reading:u.r,clips:u.clips,star:!!u.s||!!state.user.stars['u'+u.i]}));
  }
  if(v.star) items=items.filter(x=>x.star);
  if(v.word) items=items.filter(x=>x.word===v.word);
  if(v.q){const q=v.q.toLowerCase();items=items.filter(x=>[x.word,x.usage,x.usage_zh,x.ja,x.zh,x.group].join(' ').toLowerCase().includes(q))}
  const words=[...new Set(items.map(x=>x.word))].sort();
  const withClips=items.filter(x=>x.clips&&x.clips.length).length;
  main.innerHTML=`
  <div class="chips">${decks.map(d=>`<button class="chip ${v.deck===d.id?'on':''}" data-deck="${d.id}">${d.label}</button>`).join('')}</div>
  <div class="card">
    <input id="exq" placeholder="搜索词、用法、例句、中文" value="${esc(v.q||'')}">
    <div class="row" style="margin-top:8px">
      <select id="exw" style="flex:1"><option value="">全部词</option>${words.map(w=>`<option ${v.word===w?'selected':''}>${esc(w)}</option>`).join('')}</select>
      <label class="row" style="margin:0"><input type="checkbox" id="exstar" ${v.star?'checked':''}> ★</label>
      <button class="btn" id="exAdd">＋ 添加</button>
    </div>
    <div class="muted" style="margin-top:8px">共 ${items.length} 条 · ${withClips} 条有影视原声片段</div>
  </div>
  <div class="list card" style="padding:0" id="exlist">
    ${items.slice(0,80).map((x,i)=>`
      <button class="item" data-i="${i}">
        <div class="row"><span class="badge">${esc(x.word)}</span><span class="muted">${esc(x.group||'')}</span>${x.star?'<span>★</span>':''}${x.clips&&x.clips.length?`<span class="badge">🎬${x.clips.length}</span>`:''}</div>
        <div class="jp">${esc(x.usage||x.ja||'')}</div>
        <div class="zh">${esc(x.usage_zh||x.zh||'')}</div>
      </button>`).join('')||'<div class="empty">没有符合条件的内容</div>'}
    ${items.length>80?`<div class="muted" style="padding:12px">仅显示前 80 条，请用搜索缩小范围</div>`:''}
  </div>`;
  state.view._exItems=items.slice(0,80); state.view._exAll=items;
  $$('[data-deck]').forEach(b=>b.onclick=()=>{state.view.ex={...deckFilter(),deck:b.dataset.deck,word:''};renderEx()});
  $('#exq').onchange=$('#exq').onkeydown=(e)=>{if(e.type==='change'||e.key==='Enter'){state.view.ex={...deckFilter(),q:$('#exq').value.trim()};renderEx()}};
  $('#exw').onchange=()=>{state.view.ex={...deckFilter(),word:$('#exw').value};renderEx()};
  $('#exstar').onchange=()=>{state.view.ex={...deckFilter(),star:$('#exstar').checked};renderEx()};
  $('#exAdd').onclick=()=>renderExAdd();
  $('#exlist').onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;renderExDetail(state.view._exItems[+b.dataset.i])};
  subtitle.textContent=`影视原声 · Immersion Kit · ${state.ex.meta.with_clips}/${state.ex.meta.usages_total} 用法有片段`;
}

const PL=new Audio(); PL.preload='auto'; let AT=null, RUN=null;
const AS=()=>Object.assign({auto:true,pause:3,rep:1,next:true},JSON.parse(localStorage.getItem('apS')||'{}'));
const ASset=o=>localStorage.setItem('apS',JSON.stringify({...AS(),...o}));
window.stopAuto=()=>{PL.pause();PL.onended=null;clearTimeout(AT);clearInterval(AT);AT=null;RUN=null;const b=document.getElementById('apPlay');if(b)b.textContent='▶ 连播'};

/* ===== 跟读评分（严格）：内容（语音识别）+ 语调（音高曲线）+ 节奏（时长与能量包络） ===== */
const SC={};
SC.norm=t=>String(t||'').normalize('NFKC').replace(/[\s、。，．・！？!?「」『』（）()…ー〜~"'“”‘’,.\-—:：;；]/g,'').replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60)).toLowerCase();
SC.lev=(a,b)=>{const m=a.length,n=b.length;let d=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){let p=d[0];d[0]=i;for(let j=1;j<=n;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return d[n]};
SC.diff=(ref,hyp)=>{ // 标出参考句里没读对的字
  const a=[...ref],b=[...hyp],m=a.length,n=b.length,D=Array.from({length:m+1},()=>new Array(n+1).fill(0));
  for(let i=0;i<=m;i++)D[i][0]=i;for(let j=0;j<=n;j++)D[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)D[i][j]=Math.min(D[i-1][j]+1,D[i][j-1]+1,D[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  const ok=new Array(m).fill(false);let i=m,j=n;while(i>0&&j>0){if(a[i-1]===b[j-1]&&D[i][j]===D[i-1][j-1]){ok[i-1]=true;i--;j--}else if(D[i][j]===D[i-1][j-1]+1){i--;j--}else if(D[i][j]===D[i-1][j]+1)i--;else j--}
  return a.map((c,k)=>ok[k]?esc(c):`<b style="color:#c0392b;text-decoration:underline">${esc(c)}</b>`).join('')};
SC.match=(tk,hypRaw)=>{ // 按词对齐：每个词读成汉字写法或假名读音都算对
  const toks=tk.map(t=>Array.isArray(t)?t:[t]),h=[...SC.norm(hypRaw)],n=h.length,T=toks.length,INF=1e9;
  const f=Array.from({length:T+1},()=>new Array(n+1).fill(INF)),bk=Array.from({length:T+1},()=>new Array(n+1).fill(null));
  for(let j=0;j<=n;j++){f[0][j]=j}
  for(let t=0;t<T;t++){const alts=toks[t],mx=Math.max(...alts.map(a=>a.length))+3;
    for(let j=0;j<=n;j++){if(f[t][j]>=INF)continue;
      for(let k=j;k<=Math.min(n,j+mx);k++){const seg=h.slice(j,k).join('');let c=INF;for(const a of alts)c=Math.min(c,SC.lev(a,seg));
        if(f[t][j]+c<f[t+1][k]){f[t+1][k]=f[t][j]+c;bk[t+1][k]=[j,c]}}}
    for(let j=0;j<n;j++)if(f[t+1][j]+1<f[t+1][j+1]){f[t+1][j+1]=f[t+1][j]+1;bk[t+1][j+1]=['ins',j]}}
  let best=INF,bj=0;for(let j=0;j<=n;j++){const c=f[T][j]+(n-j);if(c<best){best=c;bj=j}}
  const bad=new Array(T).fill(false);let t=T,j=bj;while(t>0){const b=bk[t][j];if(!b)break;if(b[0]==='ins'){j=b[1];continue}if(b[1]>0)bad[t-1]=true;j=b[0];t--}
  const L=toks.reduce((p,a)=>p+a[a.length-1].length,0)||1;
  return {acc:Math.max(0,1-best/L),html:toks.map((a,k)=>bad[k]?`<b style="color:#c0392b;text-decoration:underline">${esc(a[0])}</b>`:esc(a[0])).join('')}};
SC.ctx=null;
SC.decode=async src=>{SC.ctx=SC.ctx||new (window.AudioContext||window.webkitAudioContext)();const buf=src instanceof Blob?await src.arrayBuffer():await (await fetch(src)).arrayBuffer();
  const ab=await new Promise((res,rej)=>{const r=SC.ctx.decodeAudioData(buf,res,rej);if(r&&r.then)r.then(res,rej)});
  const ch=ab.getChannelData(0),sr=ab.sampleRate,step=Math.max(1,Math.round(sr/16000)),out=new Float32Array(Math.floor(ch.length/step));for(let k=0;k<out.length;k++)out[k]=ch[k*step];return {x:out,sr:sr/step}};
SC.feat=({x,sr})=>{ // 每 10ms 一帧：能量 + 音高
  const W=Math.round(sr*0.04),H=Math.round(sr*0.01),E=[],F=[];const lo=Math.floor(sr/450),hi=Math.ceil(sr/75);
  for(let s=0;s+W<x.length;s+=H){let e=0;for(let k=0;k<W;k++)e+=x[s+k]*x[s+k];e=Math.sqrt(e/W);E.push(e);
    let best=0,bl=0;let r0=0;for(let k=0;k<W;k++)r0+=x[s+k]*x[s+k];
    if(r0>0){for(let l=lo;l<=hi&&l<W;l++){let r=0;for(let k=0;k+l<W;k++)r+=x[s+k]*x[s+k+l];r/=r0;if(r>best){best=r;bl=l}}}
    F.push(best>0.55?sr/bl:0)}
  const mx=Math.max(...E,1e-9),th=mx*0.12;let a=E.findIndex(v=>v>th),b=E.length-1-[...E].reverse().findIndex(v=>v>th);if(a<0){a=0;b=E.length-1}
  const e=E.slice(a,b+1).map(v=>v/mx),f=F.slice(a,b+1).map((v,k)=>e[k]>0.08?v:0);return {e,f,dur:(b-a+1)*0.01}};
SC.rs=(arr,n)=>{const o=[];for(let k=0;k<n;k++){o.push(arr[Math.min(arr.length-1,Math.floor(k*arr.length/n))])}return o};
SC.semi=f=>{const v=f.filter(x=>x>0).sort((a,b)=>a-b);if(v.length<5)return null;const med=v[v.length>>1];
  let last=null;const s=f.map(x=>x>0?12*Math.log2(x/med):null);for(let k=0;k<s.length;k++){if(s[k]!==null)last=s[k];else s[k]=last}
  const fst=s.find(x=>x!==null)??0;return s.map(x=>x===null?fst:Math.max(-12,Math.min(12,x)))};
SC.corr=(a,b)=>{const n=a.length,ma=a.reduce((p,c)=>p+c,0)/n,mb=b.reduce((p,c)=>p+c,0)/n;let num=0,da=0,db=0;for(let k=0;k<n;k++){num+=(a[k]-ma)*(b[k]-mb);da+=(a[k]-ma)**2;db+=(b[k]-mb)**2}return da&&db?num/Math.sqrt(da*db):0};
SC.score=async(origSrc,blob,refText,heard,tk)=>{
  const [o,m]=await Promise.all([SC.decode(origSrc),SC.decode(blob)]);const fo=SC.feat(o),fm=SC.feat(m),N=80;
  if(fm.dur<0.3)return {total:0,msg:'几乎没录到声音'};
  // 节奏：总时长 + 能量起伏
  const ratio=fm.dur/fo.dur,durPen=Math.abs(Math.log2(ratio)); // 慢一倍 = 1
  const ec=SC.corr(SC.rs(fo.e,N),SC.rs(fm.e,N));
  const rhythm=Math.round(Math.max(0,Math.min(100,100-durPen*120-(1-Math.max(0,ec))*60)));
  // 语调：相对音高曲线（半音）平均差
  const so=SC.semi(fo.f),sm=SC.semi(fm.f);let pitch=null,pd=null;
  if(so&&sm){const a=SC.rs(so,N),b=SC.rs(sm,N);pd=a.reduce((p,c,k)=>p+Math.abs(c-b[k]),0)/N;pitch=Math.round(Math.max(0,Math.min(100,100-(pd-0.8)*22)))}
  // 内容：识别出的文字 vs 原句
  let content=null,diffHtml='',ref=SC.norm(refText),hyp=SC.norm(heard);
  if(heard!=null&&tk&&tk.length){const mm=SC.match(tk,heard);content=Math.round(100*Math.pow(mm.acc,1.6));diffHtml=mm.html}
  else if(heard!=null&&ref){const acc=Math.max(0,1-SC.lev(ref,hyp)/ref.length);content=Math.round(100*Math.pow(acc,1.6));diffHtml=SC.diff(ref,hyp)}
  const parts=[[content,0.5],[pitch,0.3],[rhythm,0.2]].filter(p=>p[0]!=null),w=parts.reduce((p,c)=>p+c[1],0);
  let total=Math.round(parts.reduce((p,c)=>p+c[0]*c[1],0)/w);
  if(content!=null&&content<80)total=Math.min(total,content+10); // 内容错太多，总分封顶
  return {total,content,pitch,rhythm,ratio,pd,heard,diffHtml}};
SC.grade=t=>t>=90?['A','很接近原声']:t>=80?['B','不错，还有细节可抠']:t>=70?['C','能听懂，但不像原声']:t>=60?['D','勉强及格，要多练']:['F','不及格，再跟读几遍'];
SC.rec=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return null;const r=new R();r.lang='ja-JP';r.continuous=true;r.interimResults=false;r.maxAlternatives=1;r.text='';r.ok=false;
  r.onresult=e=>{let t='';for(let k=0;k<e.results.length;k++)t+=e.results[k][0].transcript;r.text=t;r.ok=true};r.onerror=e=>{r.err=e.error||'error'};return r};
function renderExDetail(x,autoStart){
  window.stopAuto();
  const clips=x.clips||[];
  const all=state.view._exAll||state.view._exItems||[x]; const idx=all.indexOf(x);
  const S=AS(); const opt=(v,arr,u)=>arr.map(n=>`<option value="${n}" ${+v===n?'selected':''}>${n}${u}</option>`).join('');
  main.innerHTML=`
  <div class="row"><button class="btn" id="back">← 返回</button>
    <button class="btn" id="prevU" ${idx<=0?'disabled':''}>⏮ 上一个</button>
    <button class="btn" id="nextU" ${idx<0||idx>=all.length-1?'disabled':''}>下一个 ⏭</button>
    <span class="muted">${idx+1}/${all.length}</span></div>
  <div class="card">
    <div class="row"><span class="badge">${esc(x.word)}</span><button class="btn" id="star">${x.star?'★ 已标':'+ ★'}</button>
    <button class="btn" id="toGold">加入记忆本</button></div>
    <div class="big" style="margin-top:8px">${esc(x.usage||'')}</div>
    <div class="zh">${esc(x.usage_zh||'')}</div>
    ${x.ja?`<div class="jp" style="margin-top:10px">${esc(x.ja)}</div>`:''}
  </div>
  ${clips.length?clips.map((c,i)=>`
    <div class="card player" data-ci="${i}">
      ${c.img?`<img class="thumb" loading="lazy" src="${esc(c.img)}" alt="">`:''}
      <div class="jp">▶ ${esc(c.ja)}</div>
      <div class="zh">${esc(c.zh)}</div>
      <div class="muted">🎬 ${esc(c.work)} · 原声音频${c.aud?' · 点卡片播放':' · 无音频'}</div>
      ${c.aud?`<div class="row rec" style="margin-top:8px"><button class="btn" data-rec="${i}">🎤 录音</button><button class="btn" data-my="${i}" disabled>▶ 我的</button><button class="btn" data-cmp="${i}" disabled>⇄ 对比</button><span class="muted" data-rs="${i}"></span></div><div data-sc="${i}"></div>`:''}
    </div>`).join(''):`<div class="card muted">暂无影视片段（Immersion Kit 动画/日剧中未找到贴合义项的句子）。</div>`}
  <div class="card">
    <div class="row"><button class="btn pri" id="apPlay">▶ 连播</button><span id="apStat" class="muted"></span></div>
    <div class="row" style="margin-top:8px">
      <label class="row" style="margin:0">跟读停顿 <select id="sPause">${opt(S.pause,[0,1,2,3,4,5,6,8,10,15],'秒')}</select></label>
      <label class="row" style="margin:0">每词循环 <select id="sRep">${opt(S.rep,[1,2,3,4,5,6,8,10,20],'遍')}</select></label>
    </div>
    <div class="row" style="margin-top:8px">
      <label class="row" style="margin:0"><input type="checkbox" id="sNext" ${S.next?'checked':''}> 自动翻到下一个</label>
      <label class="row" style="margin:0"><input type="checkbox" id="sAuto" ${S.auto?'checked':''}> 打开即播放</label>
    </div>
  </div>
  `;
  const cards=$$('.player',main); const playable=clips.map((c,i)=>c.aud?i:-1).filter(i=>i>=0);
  const stat=t=>{const e=$('#apStat');if(e)e.textContent=t};
  const hi=ci=>cards.forEach((c,i)=>c.style.outline=i===ci?'3px solid var(--brand)':'');
  const go=(j,auto)=>{if(j<0||j>=all.length){window.stopAuto();stat('已到列表末尾');return}renderExDetail(all[j],auto);window.scrollTo(0,0)};
  function wait(sec,label,fn){let n=sec;if(n<=0){fn();return}stat(`${label} ${n}…`);AT=setInterval(()=>{n--;if(n<=0){clearInterval(AT);AT=null;fn()}else stat(`${label} ${n}…`)},1000)}
  function playClip(k){ // k = position in playable
    if(!RUN)return; const ci=playable[k]; RUN.k=k; hi(ci);
    cards[ci].scrollIntoView({behavior:'smooth',block:'center'});
    const S=AS(); stat(`第 ${k+1}/${playable.length} 段 · 第 ${RUN.rep}/${S.rep} 遍`);
    PL.src=clips[ci].aud; PL.currentTime=0; const pr=PL.play(); if(pr)pr.catch(e=>{if(e&&e.name!=='NotAllowedError')return;stat('点 ▶ 连播 开始（手机需先点一下）');RUN=null;$('#apPlay').textContent='▶ 连播'});
    PL.onended=()=>{if(!RUN)return; wait(AS().pause,'跟读',step)};
  }
  function step(){
    if(!RUN)return; const S=AS(); let k=RUN.k+1;
    if(k<playable.length)return playClip(k);
    if(RUN.rep<S.rep){RUN.rep++;return playClip(0)}
    if(S.next&&idx<all.length-1){go(idx+1,true);return}
    window.stopAuto(); hi(-1); stat('播放完毕');
  }
  function start(k=0){
    $('#apPlay').textContent='⏸ 暂停';
    if(!playable.length){ // 无原声：停留后翻页
      RUN={k:0,rep:1}; const S=AS();
      if(S.next&&idx<all.length-1)wait(Math.max(2,S.pause),'无原声，翻页',()=>go(idx+1,true)); else {window.stopAuto();stat('这个用法没有原声片段')}
      return;
    }
    RUN={k,rep:1}; playClip(k);
  }
  $('#apPlay').onclick=()=>{if(RUN){window.stopAuto();stat('已暂停')}else start(0)};
  cards.forEach((c,i)=>c.onclick=()=>{const k=playable.indexOf(i);if(k<0)return;window.stopAuto();start(k)});
  // 跟读录音：录下自己的声音，可重听、可与原声对比；录音保存在本机
  const recKey=ci=>'rec:'+clips[ci].aud;
  const rs=(ci,t)=>{const e=main.querySelector(`[data-rs="${ci}"]`);if(e)e.textContent=t};
  const enable=ci=>['my','cmp'].forEach(k=>{const b=main.querySelector(`[data-${k}="${ci}"]`);if(b)b.disabled=false});
  const recs={};
  async function showScore(ci,b,heard,srState){
    const box=main.querySelector(`[data-sc="${ci}"]`);if(!box)return;
    let r;try{r=await SC.score(clips[ci].aud,b,clips[ci].ja,heard,clips[ci].tk)}catch(e){box.innerHTML='<div class="muted">评分失败：无法读取音频</div>';rs(ci,'已保存');return}
    rs(ci,'已保存');
    if(r.msg){box.innerHTML=`<div class="muted">${r.msg}</div>`;return}
    const [g,txt]=SC.grade(r.total);const col=r.total>=80?'#1e7d4f':r.total>=60?'#b7791f':'#c0392b';
    const key='score:'+clips[ci].aud;let best=0;try{best=(await kvGet(key))||0}catch(e){}if(r.total>best){try{await kvSet(key,r.total)}catch(e){}}
    const tips=[];
    if(r.content!=null&&r.content<90)tips.push('红色的字没读对或漏读了');
    if(r.content==null)tips.push(srState==='unsupported'?'这个浏览器不支持语音识别，只评了语调和节奏':srState==='not-allowed'||srState==='service-not-allowed'?'没有语音识别权限，只评了语调和节奏':'没识别出日语，内容分没算进去（说清楚一点、靠近麦克风再试）');
    if(r.ratio>1.25)tips.push(`比原声慢 ${Math.round((r.ratio-1)*100)}%`);else if(r.ratio<0.8)tips.push(`比原声快 ${Math.round((1-r.ratio)*100)}%`);
    if(r.pitch!=null&&r.pitch<70)tips.push('语调起伏和原声差得多，注意哪里升哪里降');
    if(r.pitch==null)tips.push('音高没测准，语调分没算');
    box.innerHTML=`<div style="margin-top:8px;padding:10px;border-radius:10px;background:#faf7f0">
      <div class="row"><b style="font-size:28px;color:${col}">${r.total}</b><span style="font-size:20px;color:${col}">${g}</span><span class="muted">${txt}${best?` · 最高 ${Math.max(best,r.total)}`:''}</span></div>
      <div class="muted">内容 ${r.content??'—'} · 语调 ${r.pitch??'—'} · 节奏 ${r.rhythm}</div>
      ${r.diffHtml?`<div class="jp" style="margin-top:6px">${r.diffHtml}</div><div class="muted">识别到：${esc(r.heard||'（无）')}</div>`:''}
      ${tips.length?`<div class="muted" style="margin-top:4px">${tips.map(esc).join('；')}</div>`:''}
    </div>`;
  }
  clips.forEach(async(c,ci)=>{if(!c.aud)return;try{const b=await kvGet(recKey(ci));if(b){recs[ci]=b;enable(ci);rs(ci,'有录音');const rb=main.querySelector(`[data-rec="${ci}"]`);if(rb)rb.textContent='🎤 重录'}}catch(e){}});
  const playBlob=b=>new Promise(r=>{PL.onended=null;PL.src=URL.createObjectURL(b);PL.onended=()=>{PL.onended=null;r()};PL.play().catch(()=>r())});
  const playOrig=ci=>new Promise(r=>{PL.onended=null;PL.src=clips[ci].aud;PL.currentTime=0;PL.onended=()=>{PL.onended=null;r()};PL.play().catch(()=>r())});
  let MR=null,MRci=-1,MRt=null;
  async function recStart(ci){
    if(!navigator.mediaDevices||!window.MediaRecorder){rs(ci,'这个浏览器不支持录音');return}
    window.stopAuto();
    let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}})}catch(e){rs(ci,'没有麦克风权限');return}
    const chunks=[];MR=new MediaRecorder(stream);MRci=ci;const SR=SC.rec();if(SR){try{SR.start()}catch(e){}}
    MR.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
    MR.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());clearTimeout(MRt);
      const b=new Blob(chunks,{type:MR.mimeType||'audio/mp4'});MR=null;MRci=-1;
      const btn=main.querySelector(`[data-rec="${ci}"]`);if(btn)btn.textContent='🎤 重录';
      if(!b.size){rs(ci,'没录到声音');return}
      recs[ci]=b;enable(ci);rs(ci,'已保存，评分中…');try{await kvSet(recKey(ci),b)}catch(e){}
      if(SR){try{SR.stop()}catch(e){}await new Promise(r=>setTimeout(r,900))}
      await showScore(ci,b,SR&&SR.ok&&SR.text?SR.text:null,SR?(SR.err||(SR.ok?'':'none')):'unsupported');
      await playBlob(b)};
    MR.start();const btn=main.querySelector(`[data-rec="${ci}"]`);btn.textContent='⏹ 停止';rs(ci,'录音中…');
    MRt=setTimeout(()=>{if(MR&&MR.state==='recording')MR.stop()},20000);
  }
  main.querySelectorAll('.rec').forEach(row=>row.addEventListener('click',async e=>{
    e.stopPropagation();const b=e.target.closest('button');if(!b||b.disabled)return;
    if(b.dataset.rec!==undefined){const ci=+b.dataset.rec;if(MR&&MR.state==='recording'){MR.stop();return}recStart(ci)}
    else if(b.dataset.my!==undefined){window.stopAuto();const ci=+b.dataset.my;if(recs[ci]){rs(ci,'播放我的录音');await playBlob(recs[ci]);rs(ci,'')}}
    else if(b.dataset.cmp!==undefined){window.stopAuto();const ci=+b.dataset.cmp;if(!recs[ci])return;rs(ci,'原声…');await playOrig(ci);rs(ci,'我的…');await playBlob(recs[ci]);rs(ci,'')}
  }));
  $('#sPause').onchange=e=>ASset({pause:+e.target.value});
  $('#sRep').onchange=e=>ASset({rep:+e.target.value});
  $('#sNext').onchange=e=>ASset({next:e.target.checked});
  $('#sAuto').onchange=e=>ASset({auto:e.target.checked});
  $('#back').onclick=()=>{window.stopAuto();renderEx()};
  $('#prevU').onclick=()=>go(idx-1,!!RUN||AS().auto);
  $('#nextU').onclick=()=>go(idx+1,!!RUN||AS().auto);
  if(autoStart||(autoStart===undefined&&S.auto))start(0);
  $('#star').onclick=async()=>{
    const k=x.key; state.user.stars[k]=!state.user.stars[k]; x.star=!!state.user.stars[k]; await saveUser(); renderExDetail(x,false);
  };
  $('#toGold').onclick=async()=>{
    const t=today(); const g=state.user.gold;
    if(g.items.filter(i=>i.added===t&&i.round===1).length>=20){alert('今天记忆本清单已满 20 条');return}
    g.items.push({id:uid(),jp:x.usage||x.ja,kana:x.reading||'',zh:x.usage_zh||x.zh||'',ex:x.ja||'',own:'',scene:x.word||'',round:1,added:t,due:addDays(t,g.interval),level:'new',history:[]});
    await saveUser(); alert('已加入记忆本');
  };
}

function renderExAdd(){
  main.innerHTML=`
  <button class="btn" id="back">← 返回</button>
  <div class="card">
    <div class="big">添加自己的例句</div>
    <div class="muted">可用手机拍照/录音；音频不会用 TTS 冒充影视原声。</div>
    <label>词</label><input id="m_word" placeholder="とる">
    <label>用法</label><input id="m_usage" placeholder="責任を取る">
    <label>中文</label><input id="m_zh" placeholder="承担责任">
    <label>日语例句</label><textarea id="m_ja"></textarea>
    <label>截图（可选）</label><input id="m_img" type="file" accept="image/*" capture="environment">
    <label>音频（可选）</label><input id="m_aud" type="file" accept="audio/*" capture>
    <div class="row" style="margin-top:12px"><button class="btn pri" id="save">保存</button></div>
  </div>`;
  $('#back').onclick=renderEx;
  $('#save').onclick=async()=>{
    const word=$('#m_word').value.trim(), usage=$('#m_usage').value.trim(), zh=$('#m_zh').value.trim(), ja=$('#m_ja').value.trim();
    if(!ja&&!usage){alert('请至少填用法或例句');return}
    const readFile=(f)=>new Promise((res,rej)=>{if(!f)return res('');const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)});
    const img=await readFile($('#m_img').files[0]);
    const aud=await readFile($('#m_aud').files[0]);
    state.user.mine.unshift({id:'m'+Date.now(),word,usage,usage_zh:zh,ja,zh,work:'我加的',img,aud,star:false});
    await saveUser(); renderEx();
  };
}

/* ========== Goldlist ========== */
function renderGold(){
  title.textContent='Goldlist 记忆本';
  subtitle.textContent='先遮答案回想 · A/B/C 蒸馏 · 可从例句本导入';
  const g=state.user.gold; const t=today();
  const due=g.items.filter(i=>i.due<=t);
  const tab=state.view.goldTab||'check';
  main.innerHTML=`
  <div class="seg">
    <button data-g="check" class="${tab==='check'?'on':''}">今日检查 (${due.length})</button>
    <button data-g="add" class="${tab==='add'?'on':''}">添加</button>
    <button data-g="list" class="${tab==='list'?'on':''}">清单 (${g.items.length})</button>
    <button data-g="from" class="${tab==='from'?'on':''}">从例句导入</button>
  </div>
  <div id="goldbody"></div>`;
  $$('[data-g]').forEach(b=>b.onclick=()=>{state.view.goldTab=b.dataset.g;renderGold()});
  const body=$('#goldbody');
  if(tab==='check'){
    const cur=due[0];
    if(!cur){body.innerHTML=`<div class="card"><div class="big">今天没有到期条目</div><div class="muted">等间隔到了再来，或在清单里提前检查。</div></div>`;return}
    let revealed=false;
    const paint=()=>{
      body.innerHTML=`<div class="card">
        <div class="muted">第 ${cur.round} 轮 · 还剩 ${due.length} 条${cur.demo?' · 示例':''}</div>
        <div class="muted">中文意思</div>
        <div class="big">${esc(cur.zh)}</div>
        ${cur.scene?`<div class="muted">场景：${esc(cur.scene)}</div>`:''}
        <label>先遮住答案，写出日语</label>
        <input id="attempt" placeholder="例如：責任を取る" value="">
        <div class="row" style="margin-top:10px" id="act"></div>
        <div id="ans" class="hidden" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)"></div>
      </div>`;
      const act=$('#act');
      if(!revealed){
        act.innerHTML=`<button class="btn pri" id="reveal">显示答案</button>`;
        $('#reveal').onclick=()=>{revealed=true;paint();};
      } else {
        $('#ans').classList.remove('hidden');
        $('#ans').innerHTML=`
          <div class="muted">答案</div><div class="big">${esc(cur.jp)}</div>
          ${cur.kana?`<div class="muted">${esc(cur.kana)}</div>`:''}
          ${cur.ex?`<div style="margin-top:8px">原始例句：${esc(cur.ex)}</div>`:''}
          <label>新场景造句（可选）</label><input id="variant">
          <div class="muted" style="margin-top:8px">给自己评级</div>
          <div class="grid2" style="margin-top:8px">
            <button class="btn pri" data-gr="A">A 已掌握</button>
            <button class="btn warn" data-gr="B">B 不稳</button>
            <button class="btn danger" data-gr="C">C 想不起</button>
          </div>`;
        $$('[data-gr]').forEach(b=>b.onclick=async()=>{
          const gr=b.dataset.gr; const variant=($('#variant')?.value||'').trim();
          const next={...cur,history:[...cur.history,{date:t,grade:gr}]};
          if(gr==='A'){next.level='A';next.due=addDays(t,60)}
          else{next.level=gr;next.round=cur.round+1;next.due=addDays(t,g.interval)}
          if(variant&&gr!=='C') next.own=next.own?next.own+' / '+variant:variant;
          g.items=g.items.map(i=>i.id===cur.id?next:i);
          await saveUser(); renderGold();
        });
      }
    };
    paint();
  } else if(tab==='add'){
    body.innerHTML=`<div class="card">
      <label>日语表达 *</label><input id="fjp">
      <label>读音</label><input id="fkana">
      <label>中文意思 *</label><input id="fzh">
      <label>原始例句</label><input id="fex">
      <label>自己的例句</label><input id="fown">
      <label>场景</label><input id="fscene">
      <div class="row" style="margin-top:10px"><button class="btn pri" id="add">加入清单</button>
      <select id="iv"><option value="14">间隔14天</option><option value="7">7天</option><option value="10">10天</option><option value="21">21天</option></select></div>
      <div class="muted" id="msg"></div>
    </div>`;
    $('#iv').value=String(g.interval);
    $('#add').onclick=async()=>{
      const jp=$('#fjp').value.trim(),zh=$('#fzh').value.trim();
      if(!jp||!zh){$('#msg').textContent='至少填写日语和中文';return}
      const batch=g.items.filter(i=>i.round===1&&i.added===t).length;
      if(batch>=20){$('#msg').textContent='今日清单已满20条';return}
      g.interval=+$('#iv').value;
      g.items.push({id:uid(),jp,kana:$('#fkana').value.trim(),zh,ex:$('#fex').value.trim(),own:$('#fown').value.trim(),scene:$('#fscene').value.trim(),round:1,added:t,due:addDays(t,g.interval),level:'new',history:[]});
      await saveUser(); $('#msg').textContent=`已加入，今日 ${batch+1}/20`; 
    };
  } else if(tab==='list'){
    body.innerHTML=`<div class="card" style="padding:0"><div class="list">${g.items.map(i=>`
      <div class="item">
        <div class="jp">${esc(i.jp)} ${i.demo?'·示例':''}</div>
        <div class="zh">${esc(i.zh)}</div>
        <div class="muted">第${i.round}轮 · ${i.level} · 下次 ${i.due<=t?'今天':i.due}</div>
        <div class="row"><button class="btn" data-early="${i.id}">提前查</button><button class="btn danger" data-del="${i.id}">删除</button></div>
      </div>`).join('')}</div>
      <div class="row" style="padding:12px"><button class="btn" id="clearDemo">删除示例词</button>
      <button class="btn" id="expG">导出JSON</button></div></div>`;
    body.onclick=async e=>{
      const early=e.target.closest('[data-early]'); const del=e.target.closest('[data-del]');
      if(early){g.items=g.items.map(i=>i.id===early.dataset.early?{...i,due:t}:i);await saveUser();state.view.goldTab='check';renderGold()}
      if(del){g.items=g.items.filter(i=>i.id!==del.dataset.del);await saveUser();renderGold()}
    };
    $('#clearDemo').onclick=async()=>{g.items=g.items.filter(i=>!i.demo);await saveUser();renderGold()};
    $('#expG').onclick=()=>{const blob=new Blob([JSON.stringify(g)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='goldlist.json';a.click()};
  } else {
    // from example decks
    const pool=state.ex.usages.filter(u=>u.clips&&u.clips.length).slice(0,200);
    body.innerHTML=`<div class="card muted">从有影视片段的用法里挑进记忆本（今日仍受 20 条上限）。</div>
    <div class="list card" style="padding:0">${pool.slice(0,40).map(u=>`
      <button class="item" data-add="${u.i}"><div class="jp">${esc(u.u)}</div><div class="zh">${esc(u.z)}</div></button>`).join('')}</div>`;
    body.onclick=async e=>{
      const b=e.target.closest('[data-add]'); if(!b)return;
      const u=state.ex.usages.find(x=>String(x.i)===b.dataset.add);
      const batch=g.items.filter(i=>i.round===1&&i.added===t).length;
      if(batch>=20){alert('今日已满20条');return}
      g.items.push({id:uid(),jp:u.u,kana:u.r||'',zh:u.z,ex:u.e||(u.clips[0]&&u.clips[0].ja)||'',own:'',scene:u.w,round:1,added:t,due:addDays(t,g.interval),level:'new',history:[]});
      await saveUser(); alert('已加入'); 
    };
  }
}

/* ========== Drill ========== */
function renderDrill(){
  title.textContent='预期抢答';
  subtitle.textContent='先硬说再对答案 · 影视语感之外的口语反应训练';
  const d=state.user.drill;
  const tab=state.view.drillTab||'idle';
  if(tab==='idle'||tab==='done'){
    main.innerHTML=`<div class="card">
      <div class="big">${tab==='done'?'本轮结束':'抢答训练'}</div>
      <div class="muted">共 ${d.cards.length} 个情境 · 每题 ${d.secs} 秒</div>
      <label>每题时间</label>
      <select id="secs"><option value="3">3秒</option><option value="5">5秒</option><option value="8">8秒</option></select>
      <div class="row" style="margin-top:12px"><button class="btn pri" id="start">开始训练</button>
      <button class="btn" id="list">情境库</button></div>
      <div class="muted" style="margin-top:8px">对方台词可用系统朗读辅助；地道回复对照不替代例句本的影视原声。</div>
    </div>`;
    $('#secs').value=String(d.secs);
    $('#start').onclick=()=>{d.secs=+$('#secs').value; state.view.drill={queue:shuffle(d.cards.map(c=>c.id)),phase:'answer',attempt:'',log:[]}; state.view.drillTab='run'; renderDrill()};
    $('#list').onclick=()=>{state.view.drillTab='list';renderDrill()};
    return;
  }
  if(tab==='list'){
    main.innerHTML=`<button class="btn" id="back">← 返回</button><div class="list card" style="padding:0">${d.cards.map(c=>`
      <div class="item"><div class="jp">${esc(c.line)}</div><div class="zh">${esc(c.scene)}</div>
      <div class="muted">${esc(c.chunk)} · ${c.fast}/${c.tries}</div></div>`).join('')}</div>`;
    $('#back').onclick=()=>{state.view.drillTab='idle';renderDrill()};
    return;
  }
  // run
  const st=state.view.drill; const cur=d.cards.find(c=>c.id===st.queue[0]);
  if(!cur){state.view.drillTab='done';renderDrill();return}
  if(st.phase==='answer'){
    main.innerHTML=`<div class="card">
      <div class="muted">剩余 ${st.queue.length} 题</div>
      <div class="muted">场景：${esc(cur.scene)}</div>
      <div class="big" style="margin-top:8px">${esc(cur.line)}</div>
      <div class="timer" id="tm">${d.secs}</div>
      <div class="muted">不准打草稿，开口说！</div>
      <input id="att" placeholder="顺手记下你说的（可选）">
      <div class="row" style="margin-top:10px"><button class="btn" id="speak">朗读对方的话</button>
      <button class="btn pri" id="done">我说完了</button></div>
    </div>`;
    $('#speak').onclick=()=>speakJA(cur.line);
    speakJA(cur.line);
    let left=d.secs; const iv=setInterval(()=>{left--; const el=$('#tm'); if(!el){clearInterval(iv);return} el.textContent=left; if(left<=0){clearInterval(iv);st.phase='reveal';st.attempt=$('#att')?.value||'';renderDrill()}},1000);
    state.view._iv=iv;
    $('#done').onclick=()=>{clearInterval(iv);st.phase='reveal';st.attempt=$('#att').value;renderDrill()};
  } else {
    main.innerHTML=`<div class="card">
      <div class="muted">场景：${esc(cur.scene)}</div>
      <div class="jp">${esc(cur.line)}</div>
      ${st.attempt?`<div>你的版本：${esc(st.attempt)}</div>`:''}
      <div class="muted" style="margin-top:10px">母语者会这样说</div>
      ${cur.replies.map((r,i)=>`<div class="jp">${i+1}. ${esc(r)}</div>`).join('')}
      <div style="margin-top:8px">关键语块：<b>${esc(cur.chunk)}</b>（${esc(cur.chunkZh)}）</div>
      <div class="muted">中式说法：${esc(cur.wrong)}</div>
      <div class="muted">差异：${esc(cur.diff)}</div>
      <div class="grid2" style="margin-top:12px">
        <button class="btn pri" data-r="fast">秒接</button>
        <button class="btn warn" data-r="stuck">卡壳</button>
        <button class="btn danger" data-r="miss">没接住</button>
      </div>
    </div>`;
    $$('[data-r]').forEach(b=>b.onclick=async()=>{
      const r=b.dataset.r;
      d.cards=d.cards.map(c=>c.id===cur.id?{...c,tries:c.tries+1,fast:c.fast+(r==='fast'?1:0),last:r}:c);
      st.log.push({id:cur.id,result:r});
      let rest=st.queue.slice(1);
      if(r!=='fast'){const pos=Math.min(2,rest.length);rest=[...rest.slice(0,pos),cur.id,...rest.slice(pos)]}
      st.queue=rest; st.phase='answer'; st.attempt='';
      await saveUser(); renderDrill();
    });
  }
}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function speakJA(t){try{const u=new SpeechSynthesisUtterance(t);u.lang='ja-JP';u.rate=1.05;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}}

/* ========== Review ========== */
function renderReview(){
  title.textContent='复习';
  subtitle.textContent='跨模块的简易间隔队列';
  const t=today();
  // queue: gold due + starred example usages due-ish
  const dueGold=state.user.gold.items.filter(i=>i.due<=t);
  const stars=Object.keys(state.user.stars).filter(k=>state.user.stars[k]);
  main.innerHTML=`
  <div class="card">
    <div class="big">今日待复习</div>
    <div>记忆本到期：<b>${dueGold.length}</b></div>
    <div>例句★标记：<b>${stars.length}</b></div>
    <div class="row" style="margin-top:12px">
      <button class="btn pri" id="goGold">去检查记忆本</button>
      <button class="btn" id="goStar">看★例句</button>
    </div>
  </div>
  <div class="card">
    <div class="muted">说明：影视原声片段只在「例句」模块播放 Immersion Kit 音频；记忆本/抢答的朗读是练习辅助，不是例句原声。</div>
  </div>`;
  $('#goGold').onclick=()=>{state.view.goldTab='check';setTab('gold')};
  $('#goStar').onclick=()=>{state.view.ex={deck:'all',q:'',star:true,word:''};setTab('ex')};
}

/* ========== More: 12金句 / 跟读 / 备份 ========== */
function renderMore(){
  title.textContent='更多';
  subtitle.textContent='12金句 · 跟读 · 备份 · 关于';
  const sub=state.view.more||'home';
  if(sub==='home'){
    main.innerHTML=`
    <div class="card"><button class="item" id="twelve"><div class="big">12 金句解构</div><div class="muted">英×日×中对照</div></button></div>
    <div class="card"><button class="item" id="shadow"><div class="big">跟读（海绵盲听）</div><div class="muted">常速 / 70% 慢速 · 已压缩音频</div></button></div>
    <div class="card"><button class="item" id="bak"><div class="big">备份 / 导入</div><div class="muted">导出 JSON（含记忆本、抢答、我加的）</div></button></div>
    <div class="card muted">本系统可安装到主屏幕离线使用。例句音频均为 Immersion Kit 动画/日剧原声，勿公开传播。</div>`;
    $('#twelve').onclick=()=>{state.view.more='twelve';renderMore()};
    $('#shadow').onclick=()=>{state.view.more='shadow';renderMore()};
    $('#bak').onclick=()=>{state.view.more='bak';renderMore()};
    return;
  }
  if(sub==='twelve'){
    main.innerHTML=`<button class="btn" id="back">← 返回</button>`+state.twelve.map(it=>`
      <div class="card">
        <div class="muted">#${it.n}</div>
        <div class="big">${esc(it.en)}</div>
        <div class="jp">${esc(it.jp)}</div>
        <div class="zh">${esc(it.work_zh||'')}</div>
        <div class="muted" style="margin-top:8px">英语陷阱：${esc(it.en_trap)}</div>
        <div class="muted">日语讲解：${esc(it.jp_note)}</div>
        <div style="margin-top:8px">职场：${esc(it.work)}</div>
        <button class="btn" data-speak="${esc(it.jp)}">朗读日语</button>
      </div>`).join('');
    $('#back').onclick=()=>{state.view.more='home';renderMore()};
    main.onclick=e=>{const b=e.target.closest('[data-speak]');if(b)speakJA(b.dataset.speak)};
    return;
  }
  if(sub==='shadow'){
    const tips=(state.shadowTips||[]).slice(0,12);
    main.innerHTML=`<button class="btn" id="back">← 返回</button>
    <div class="card">
      <div class="big">跟读音频</div>
      <div class="muted">来源：N2 听力口语 / 海绵盲听笔记配套音频；已压成单声道 32kbps MP3（iOS Safari 可播）。</div>
      <label>常速</label><audio controls preload="none" src="media/shadowing/normal.mp3"></audio>
      <label>慢速 70%</label><audio controls preload="none" src="media/shadowing/slow70.mp3"></audio>
    </div>
    <div class="card"><div class="big">笔记要点</div>${tips.map(t=>`<div class="muted">• ${esc(t)}</div>`).join('')}</div>
    <div class="card"><div class="big">转写（节选）</div>
      ${(state.shadowSegs||[]).slice(0,40).map(s=>`<div><span class="muted">${esc(s.t)}</span> ${esc(s.text)}</div>`).join('')}
    </div>`;
    $('#back').onclick=()=>{state.view.more='home';renderMore()};
    return;
  }
  if(sub==='bak'){
    main.innerHTML=`<button class="btn" id="back">← 返回</button>
    <div class="card">
      <button class="btn pri" id="exp">导出全部用户数据</button>
      <label>导入 JSON</label><textarea id="imp"></textarea>
      <button class="btn" id="doImp">导入</button>
      <div class="muted" id="msg"></div>
    </div>`;
    $('#back').onclick=()=>{state.view.more='home';renderMore()};
    $('#exp').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state.user)],{type:'application/json'}));a.download='日语学习系统_备份.json';a.click()};
    $('#doImp').onclick=async()=>{try{const u=JSON.parse($('#imp').value);state.user=u;await saveUser();$('#msg').textContent='导入成功'}catch(e){$('#msg').textContent='导入失败'}};
  }
}

function render(){
  if(!state.ex){main.innerHTML='<div class="empty">加载中…</div>';return}
  ({ex:renderEx,gold:renderGold,drill:renderDrill,review:renderReview,more:renderMore})[state.tab]();
}

boot().catch(e=>{main.innerHTML=`<div class="empty">加载失败：${esc(e.message)}</div>`;console.error(e)});
