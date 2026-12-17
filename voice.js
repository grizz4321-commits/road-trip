'use strict';
/* The built-in "Heart" voice, seen from the app: downloads it once, makes every line of the
   trip ahead of time (call-outs have to start the moment we reach a spot), keeps those lines
   on the phone in case the page reloads mid-trip, and plays them. Anything not ready yet
   falls back to the phone's own voice, so a slow phone never misses a call-out. */
const Voice=(()=>{
  const LINES='awty-voice-lines-v1',SR=24000,MB=105;
  let worker=null,state='off',pct=0,err='',listeners=[],ctx=null,src=null;
  const mem=new Map(),waiting=new Map();let queue=[],running=false,seq=0,want=new Set();
  const emit=()=>listeners.forEach(f=>{try{f({state,pct,err});}catch(e){}});
  const key=(text,speed)=>speed.toFixed(2)+'|'+text;
  async function lineUrl(k){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(k));return location.origin+'/awty-line/'+[...new Uint8Array(h)].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('');}
  function boot(){
    if(worker)return worker;
    try{worker=new Worker('tts-worker.js?v=7',{type:'module'});}catch(e){state='failed';err='no worker';emit();return null;}
    worker.onmessage=e=>{
      const m=e.data||{};
      if(m.t==='progress'){pct=Math.min(100,Math.round(m.got/m.total*100));emit();}
      else if(m.t==='ready'){state='ready';pct=100;emit();pump();}
      else if(m.t==='error'){state='failed';err=String(m.msg||'');emit();}
      else if(m.t==='cached'){const f=checkWait;checkWait=null;if(m.yes&&state==='off')load();if(f)f(!!m.yes);}
      else if(m.t==='audio'||m.t==='fail'){const w=waiting.get(m.id);waiting.delete(m.id);if(w)w(m);}
    };
    worker.onerror=()=>{state='failed';err='worker';emit();};
    return worker;
  }
  /* Start the one-time download (or load the copy already on the phone). */
  function load(){if(state==='loading'||state==='ready')return;if(!boot())return;state='loading';err='';emit();worker.postMessage({t:'init'});}
  /* Already on the phone? Then load it quietly; otherwise the app decides whether to download. */
  let checkWait=null;
  function checkCached(){return new Promise(res=>{if(!boot())return res(false);checkWait=res;worker.postMessage({t:'check'});});}
  function make(text,speed){
    return new Promise(res=>{const id=++seq;waiting.set(id,m=>res(m));worker.postMessage({t:'say',id,text,speed});});
  }
  async function remember(k,pcm){
    mem.set(k,pcm);
    try{const c=await caches.open(LINES),i16=new Int16Array(pcm.length);for(let i=0;i<pcm.length;i++)i16[i]=Math.max(-32768,Math.min(32767,pcm[i]*32767));
      await c.put(new Request(await lineUrl(k)),new Response(i16.buffer,{headers:{'content-type':'application/octet-stream'}}));}catch(e){}
  }
  async function recall(k){
    try{const c=await caches.open(LINES),r=await c.match(await lineUrl(k));if(!r)return null;const i16=new Int16Array(await r.arrayBuffer()),f=new Float32Array(i16.length);
      for(let i=0;i<i16.length;i++)f[i]=i16[i]/32767;mem.set(k,f);return f;}catch(e){return null;}
  }
  /* Work through the trip's lines one at a time, nearest-first. */
  async function pump(){
    if(running||state!=='ready')return;
    running=true;
    try{
      while(queue.length){
        const [text,speed]=queue.shift(),k=key(text,speed);
        if(mem.has(k)||!want.has(k)||await recall(k))continue;
        const m=await make(text,speed);
        if(m.t==='audio'&&m.pcm&&want.has(k)){await remember(k,m.pcm);emit();}
      }
    }finally{running=false;}
  }
  /* The lines of this trip, in the order they'll be heard. Older trips' lines are cleared away. */
  function prepare(lines,speed){
    const ks=new Set(lines.map(t=>key(t,speed)));want=ks;
    for(const k of [...mem.keys()])if(!ks.has(k))mem.delete(k);
    queue=lines.map(t=>[t,speed]);pump();
    (async()=>{try{const c=await caches.open(LINES),keep=new Set(await Promise.all([...ks].map(lineUrl)));for(const r of await c.keys())if(!keep.has(r.url))await c.delete(r);}catch(e){}})();
  }
  function unlock(){
    try{if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC({sampleRate:SR});}if(ctx.state==='suspended')ctx.resume();}catch(e){}
  }
  function stop(){try{if(src){src.onended=null;src.stop();}}catch(e){}src=null;}
  /* Returns how many seconds it will talk, or 0 if it couldn't play. onEnd runs when it finishes on its own. */
  function playPcm(pcm,onEnd){
    unlock();if(!ctx||ctx.state!=='running')return 0;
    try{stop();const b=ctx.createBuffer(1,pcm.length,SR);b.copyToChannel(pcm,0);const s=ctx.createBufferSource();src=s;s.buffer=b;s.connect(ctx.destination);
      s.onended=()=>{if(src===s)src=null;if(onEnd)onEnd();};s.start();return pcm.length/SR;}catch(e){return 0;}
  }
  /* Play a line if it's ready; 0 means "use the phone's voice this time". */
  function play(text,speed,onEnd){const p=mem.get(key(text,speed));return p?playPcm(p,onEnd):0;}
  /* Make and play one line right now (the "Hear it" button). Resolves with how long it took. */
  async function sayNow(text,speed){
    unlock();
    if(state!=='ready')return null;
    const k=key(text,speed);let p=mem.get(k),ms=0,t0=performance.now();
    if(!p){
      const m=await make(text,speed);ms=m.ms||performance.now()-t0;
      if(m.t!=='audio')return null;p=m.pcm;
    }
    return {ms,sec:p.length/SR,silent:!playPcm(p)};
  }
  return {load,checkCached,prepare,play,sayNow,unlock,stop,MB,
    get state(){return state;},get pct(){return pct;},
    ready:k=>mem.has(k),count:()=>({ready:[...want].filter(k=>mem.has(k)).length,all:want.size}),
    on(f){listeners.push(f);}};
})();
