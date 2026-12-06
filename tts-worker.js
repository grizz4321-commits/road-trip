/* Built-in voice ("Heart"): the Kokoro-82M speech model running on the phone itself.
   Everything is loaded from this site and kept on the phone after the first download;
   nothing you type or hear is sent anywhere. Runs in a worker so the map stays smooth.
   Text-to-sound steps follow kokoro-js (Apache-2.0); see vendor/NOTICE.md. */
import * as ort from './vendor/ort.wasm.bundle.min.mjs';
import {phonemize as espeak} from './vendor/phonemizer.js';

const FILES=[
  ['vendor/ort-wasm-simd-threaded.wasm','71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4'],
  ['voice/heart.bin','d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b'],
  ['voice/model-0.bin'],['voice/model-1.bin'],['voice/model-2.bin'],['voice/model-3.bin']
];
const MODEL_SHA='6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb';
const SIZES=[11210254,522240,23090318,23090318,23090318,23090317];
const CACHE='awty-voice-v1',SR=24000;
const VOCAB={";":1,":":2,",":3,".":4,"!":5,"?":6,"—":9,"…":10,"\"":11,"(":12,")":13,"“":14,"”":15," ":16,"̃":17,"ʣ":18,"ʥ":19,"ʦ":20,"ʨ":21,"ᵝ":22,"ꭧ":23,"A":24,"I":25,"O":31,"Q":33,"S":35,"T":36,"W":39,"Y":41,"ᵊ":42,"a":43,"b":44,"c":45,"d":46,"e":47,"f":48,"h":50,"i":51,"j":52,"k":53,"l":54,"m":55,"n":56,"o":57,"p":58,"q":59,"r":60,"s":61,"t":62,"u":63,"v":64,"w":65,"x":66,"y":67,"z":68,"ɑ":69,"ɐ":70,"ɒ":71,"æ":72,"β":75,"ɔ":76,"ɕ":77,"ç":78,"ɖ":80,"ð":81,"ʤ":82,"ə":83,"ɚ":85,"ɛ":86,"ɜ":87,"ɟ":90,"ɡ":92,"ɥ":99,"ɨ":101,"ɪ":102,"ʝ":103,"ɯ":110,"ɰ":111,"ŋ":112,"ɳ":113,"ɲ":114,"ɴ":115,"ø":116,"ɸ":118,"θ":119,"œ":120,"ɹ":123,"ɾ":125,"ɻ":126,"ʁ":128,"ɽ":129,"ʂ":130,"ʃ":131,"ʈ":132,"ʧ":133,"ʊ":135,"ʋ":136,"ʌ":138,"ɣ":139,"ɤ":140,"χ":142,"ʎ":143,"ʒ":147,"ʔ":148,"ˈ":156,"ˌ":157,"ː":158,"ʰ":162,"ʲ":164,"↓":169,"→":171,"↗":172,"↘":173,"ᵻ":177};

const url=p=>new URL(p,self.location.href).href;
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async u8=>hex(await crypto.subtle.digest('SHA-256',u8));
const post=(m,t)=>self.postMessage(m,t||[]);

/* Get one file: from the phone's own copy if we have it, otherwise download it once. */
async function getFile(path,cache,onBytes){
  const req=new Request(url(path));
  let r=cache&&await cache.match(req);
  if(r){const b=new Uint8Array(await r.arrayBuffer());onBytes(b.length);return b;}
  r=await fetch(req,{credentials:'omit',redirect:'error',cache:'no-store'});
  if(!r.ok||!r.body)throw new Error('download '+r.status);
  const rd=r.body.getReader(),parts=[];let n=0;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;onBytes(value.length);if(n>40e6)throw new Error('too big');}
  const b=new Uint8Array(n);let o=0;for(const p of parts){b.set(p,o);o+=p.length;}
  return {fresh:b};
}
async function cached(){
  try{const c=await caches.open(CACHE);for(const [p] of FILES)if(!await c.match(url(p)))return false;return true;}catch(e){return false;}
}
let session=null,heart=null,loading=null;
async function load(){
  const cache=await caches.open(CACHE).catch(()=>null);
  const total=SIZES.reduce((a,b)=>a+b,0);let got=0,last=0;
  const tick=n=>{got+=n;const now=Date.now();if(now-last>250){last=now;post({t:'progress',got,total});}};
  const out=[],fresh=[];
  for(const [p,want] of FILES){
    let b=await getFile(p,cache,tick);
    if(b.fresh){b=b.fresh;fresh.push([p,b]);}
    if(want&&await sha(b)!==want){if(cache)await cache.delete(url(p));throw new Error('bad file '+p);}
    out.push(b);
  }
  const parts=out.slice(2),len=parts.reduce((a,b)=>a+b.length,0),model=new Uint8Array(len);
  {let o=0;for(const p of parts){model.set(p,o);o+=p.length;}}
  if(await sha(model)!==MODEL_SHA){if(cache)for(const [p] of FILES.slice(2))await cache.delete(url(p));throw new Error('bad model');}
  /* Only keep files once all of them check out. */
  if(cache)for(const [p,b] of fresh)await cache.put(new Request(url(p)),new Response(b,{headers:{'content-type':'application/octet-stream'}}));
  post({t:'progress',got:total,total});
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmBinary=out[0].buffer.slice(out[0].byteOffset,out[0].byteOffset+out[0].byteLength);
  heart=new Float32Array(out[1].buffer.slice(out[1].byteOffset,out[1].byteOffset+out[1].byteLength));
  session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}

/* ---------- words to speech sounds (after kokoro-js) ---------- */
function year(e){if(e.includes('.'))return e;if(e.includes(':')){const [a,t]=e.split(':').map(Number);return t===0?a+" o'clock":t<10?a+' oh '+t:a+' '+t;}
  const a=parseInt(e.slice(0,4),10);if(a<1100||a%1e3<10)return e;const t=e.slice(0,2),r=parseInt(e.slice(2,4),10),n=e.endsWith('s')?'s':'';
  if(a%1e3>=100&&a%1e3<=999){if(r===0)return t+' hundred'+n;if(r<10)return t+' oh '+r+n;}return t+' '+r+n;}
function money(e){const a=e[0]==='$'?'dollar':'pound';if(isNaN(Number(e.slice(1))))return e.slice(1)+' '+a+'s';
  if(!e.includes('.'))return e.slice(1)+' '+a+(e.slice(1)==='1'?'':'s');
  const [t,r]=e.slice(1).split('.'),n=parseInt(r.padEnd(2,'0'),10);return t+' '+a+(t==='1'?'':'s')+' and '+n+' '+(e[0]==='$'?(n===1?'cent':'cents'):(n===1?'penny':'pence'));}
const point=e=>{const [a,t]=e.split('.');return a+' point '+t.split('').join(' ');};
function tidy(e){
  return e.replace(/[‘’]/g,"'").replace(/[“”«»]/g,'"').replace(/[^\S \n]/g,' ').replace(/  +/g,' ')
    .replace(/\bD[Rr]\.(?= [A-Z])/g,'Doctor').replace(/\b(?:Mr\.|MR\.(?= [A-Z]))/g,'Mister').replace(/\b(?:Ms\.|MS\.(?= [A-Z]))/g,'Miss').replace(/\b(?:Mrs\.|MRS\.(?= [A-Z]))/g,'Mrs')
    .replace(/\bSt\.(?= [A-Z])/g,'Saint').replace(/\bMt\.(?= [A-Z])/g,'Mount').replace(/\bFt\.(?= [A-Z])/g,'Fort').replace(/\betc\.(?! [A-Z])/gi,'etc')
    .replace(/\d*\.\d+|\b\d{4}s?\b|(?<!:)\b(?:[1-9]|1[0-2]):[0-5]\d\b(?!:)/g,year).replace(/(?<=\d),(?=\d)/g,'')
    .replace(/[$£]\d+(?:\.\d+)?(?: hundred| thousand| (?:[bm]|tr)illion)*\b|[$£]\d+\.\d\d?\b/gi,money).replace(/\d*\.\d+/g,point)
    .replace(/(?<=\d)-(?=\d)/g,' to ').replace(/(?<=\d)S/g,' S').replace(/(?<=[BCDFGHJ-NP-TV-Z])'?s\b/g,"'S").replace(/(?<=X')S\b/g,'s')
    .replace(/(?:[A-Za-z]\.){2,} [a-z]/g,m=>m.replace(/\./g,'-')).replace(/(?<=[A-Z])\.(?=[A-Z])/gi,'-').trim();
}
const PUNCT=';:,.!?¡¿—…"«»“”(){}[]';
const PRE=new RegExp('(\\s*['+PUNCT.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+']+\\s*)+','g');
async function sounds(text){
  const t=tidy(text),bits=[];let i=0;
  for(const m of t.matchAll(PRE)){if(i<m.index)bits.push([false,t.slice(i,m.index)]);if(m[0].length)bits.push([true,m[0]]);i=m.index+m[0].length;}
  if(i<t.length)bits.push([false,t.slice(i)]);
  const s=(await Promise.all(bits.map(async ([p,x])=>p?x:(await espeak(x,'en-us')).join(' ')))).join('');
  return s.replace(/kəkˈoːɹoʊ/g,'kˈoʊkəɹoʊ').replace(/ʲ/g,'j').replace(/r/g,'ɹ').replace(/x/g,'k').replace(/ɬ/g,'l')
    .replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g,' ').replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g,'z').replace(/(?<=nˈaɪn)ti(?!ː)/g,'di').trim();
}
async function synth(text,speed){
  const ids=[];for(const ch of await sounds(text)){const v=VOCAB[ch];if(v!=null)ids.push(v);}
  if(!ids.length)throw new Error('no sounds');
  const tok=ids.slice(0,508),n=tok.length;
  const input=new BigInt64Array(n+2);tok.forEach((v,k)=>{input[k+1]=BigInt(v);});
  const style=heart.subarray((Math.min(n,510)-1)*256,Math.min(n,510)*256);
  const r=await session.run({tokens:new ort.Tensor('int64',input,[1,n+2]),style:new ort.Tensor('float32',new Float32Array(style),[1,256]),speed:new ort.Tensor('float32',new Float32Array([speed]),[1])});
  let a=r.audio.data;
  /* Trim the quiet bits at both ends so call-outs start right away. */
  let s=0,e=a.length-1;while(s<e&&Math.abs(a[s])<.01)s++;while(e>s&&Math.abs(a[e])<.01)e--;
  return a.slice(Math.max(0,s-SR*.03|0),Math.min(a.length,e+SR*.08|0));
}

let chain=Promise.resolve();
self.onmessage=e=>{
  const m=e.data||{};
  if(m.t==='check'){cached().then(yes=>post({t:'cached',yes}));return;}
  if(m.t==='init'){
    if(!loading)loading=load().then(()=>post({t:'ready'}),err=>{loading=null;post({t:'error',msg:String(err&&err.message||err).slice(0,200)});});
    return;
  }
  if(m.t==='say'&&typeof m.text==='string'){
    const text=m.text.slice(0,400),speed=Number.isFinite(m.speed)?Math.max(.5,Math.min(2,m.speed)):1,id=m.id;
    chain=chain.then(async()=>{
      try{if(!session)throw new Error('not ready');const t0=performance.now(),pcm=await synth(text,speed);post({t:'audio',id,pcm,ms:performance.now()-t0},[pcm.buffer]);}
      catch(err){post({t:'fail',id,msg:String(err&&err.message||err).slice(0,200)});}
    });
  }
};
