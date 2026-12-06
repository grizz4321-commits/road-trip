'use strict';
/* Shared map math and safe fetching, used by the app and the landmark finder. */
const MI=1609.344;
const fin=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
const str=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n):'';
const okLL=(lat,lon)=>fin(lat,-90,90)&&fin(lon,-180,180);

function hav(a,b){const R=6371008,t=Math.PI/180,dl=(b[0]-a[0])*t,dn=(b[1]-a[1])*t;const h=Math.sin(dl/2)**2+Math.cos(a[0]*t)*Math.cos(b[0]*t)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));}
function cumOf(c){const out=[0];for(let i=1;i<c.length;i++)out[i]=out[i-1]+hav(c[i-1],c[i]);return out;}
function project(c,cum,lat,lon,i0,i1){
  const kx=111320*Math.cos(lat*Math.PI/180),ky=110540;
  let best={off:Infinity,d:0,i:0};
  i0=Math.max(0,i0|0);i1=Math.min(c.length-1,i1|0);
  for(let i=i0;i<i1;i++){
    const ax=(c[i][1]-lon)*kx,ay=(c[i][0]-lat)*ky,bx=(c[i+1][1]-lon)*kx,by=(c[i+1][0]-lat)*ky;
    const vx=bx-ax,vy=by-ay,L2=vx*vx+vy*vy;
    let u=L2?-(ax*vx+ay*vy)/L2:0;u=Math.max(0,Math.min(1,u));
    const px=ax+vx*u,py=ay+vy*u,off=Math.hypot(px,py);
    if(off<best.off)best={off,d:cum[i]+(cum[i+1]-cum[i])*u,i};
  }
  return best;
}
async function getJSON(url,opt={},ms=25000){
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),ms),ext=opt.signal;
  if(ext){if(ext.aborted)ac.abort();else ext.addEventListener('abort',()=>ac.abort(),{once:true});}
  try{
    const r=await fetch(url,{...opt,signal:ac.signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin',redirect:'error'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    return await r.json();
  }
  finally{clearTimeout(tm);}
}

function sampleLine(c,cum,n){
  const out=[],L=cum[cum.length-1];let j=0;
  for(let k=0;k<=n;k++){const d=L*k/n;while(j<cum.length-2&&cum[j+1]<d)j++;out.push(c[j]);}
  return out;
}
function pointAt(c,cum,d){
  let lo=0,hi=cum.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<d)lo=m;else hi=m;}
  const u=Math.max(0,Math.min(1,(d-cum[lo])/((cum[hi]-cum[lo])||1)));
  return [c[lo][0]+(c[hi][0]-c[lo][0])*u,c[lo][1]+(c[hi][1]-c[lo][1])*u];
}
/* Grid index over the full route so distances and crossings are measured exactly and quickly. */
const CELL=.005;
function routeIndex(c,cum){
  const grid=new Map();
  for(let i=0;i<c.length-1;i++){
    const a0=Math.floor(Math.min(c[i][0],c[i+1][0])/CELL),a1=Math.floor(Math.max(c[i][0],c[i+1][0])/CELL);
    const b0=Math.floor(Math.min(c[i][1],c[i+1][1])/CELL),b1=Math.floor(Math.max(c[i][1],c[i+1][1])/CELL);
    if((a1-a0+1)*(b1-b0+1)>2500)continue;
    for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++){const k=a+','+b;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(i);}
  }
  return {c,cum,grid,total:cum[cum.length-1]};
}
function cellsAround(ix,lat,lon,m,fn){
  const ky=110540,kx=111320*Math.cos(lat*Math.PI/180),ra=Math.ceil(m/ky/CELL)+1,rb=Math.ceil(m/kx/CELL)+1;
  const a0=Math.floor(lat/CELL),b0=Math.floor(lon/CELL),seen=new Set();
  for(let a=a0-ra;a<=a0+ra;a++)for(let b=b0-rb;b<=b0+rb;b++){
    const l=ix.grid.get(a+','+b);if(!l)continue;
    for(const i of l){if(!seen.has(i)){seen.add(i);fn(i);}}
  }
}
function nearest(ix,lat,lon,maxM){
  const {c,cum}=ix,kx=111320*Math.cos(lat*Math.PI/180),ky=110540;
  let best={off:Infinity,d:0};
  cellsAround(ix,lat,lon,maxM,i=>{
    const ax=(c[i][1]-lon)*kx,ay=(c[i][0]-lat)*ky,bx=(c[i+1][1]-lon)*kx,by=(c[i+1][0]-lat)*ky;
    const vx=bx-ax,vy=by-ay,L2=vx*vx+vy*vy;
    let u=L2?-(ax*vx+ay*vy)/L2:0;u=Math.max(0,Math.min(1,u));
    const off=Math.hypot(ax+vx*u,ay+vy*u);
    if(off<best.off)best={off,d:cum[i]+(cum[i+1]-cum[i])*u};
  });
  return best;
}
function segX(px,py,qx,qy,ax,ay,bx,by){
  const rx=qx-px,ry=qy-py,sx=bx-ax,sy=by-ay,den=rx*sy-ry*sx;if(Math.abs(den)<1e-9)return null;
  const t=((ax-px)*sy-(ay-py)*sx)/den,u=((ax-px)*ry-(ay-py)*rx)/den;
  return t>=0&&t<=1&&u>=0&&u<=1?u:null;
}
/* Where (meters along the route) does the route cross this line, if at all? */
function crossAt(ix,g){
  const {c,cum}=ix;let best=null;
  for(let j=0;j<g.length-1;j++){
    const p=g[j],q=g[j+1],kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;
    const X=v=>[(v[1]-p[1])*kx,(v[0]-p[0])*ky],[qx,qy]=X(q),len=Math.hypot(qx,qy);
    if(len>20000)continue;
    cellsAround(ix,(p[0]+q[0])/2,(p[1]+q[1])/2,len/2+50,i=>{
      const [ax,ay]=X(c[i]),[bx,by]=X(c[i+1]),u=segX(0,0,qx,qy,ax,ay,bx,by);
      if(u!=null){const d=cum[i]+(cum[i+1]-cum[i])*u;if(best==null||d<best)best=d;}
    });
  }
  return best;
}
/* Is this way part of the road we drive on? Returns where it starts and how long we're on it. */
function onRoute(ix,g,tol){
  let hit=0,d0=Infinity,d1=-Infinity;
  for(const p of g){const n=nearest(ix,p[0],p[1],tol+60);if(n.off<=tol){hit++;d0=Math.min(d0,n.d);d1=Math.max(d1,n.d);}}
  return g.length>=2&&hit/g.length>=.75?{d:d0,len:d1-d0}:null;
}
