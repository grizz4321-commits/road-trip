'use strict';
/* ---------- finding things to spot ----------
   Think like a parent in the front seat: what would you point out?
   - Things you drive over, through or right past beat things somewhere off in the distance.
   - Big beats small: a wide river you cross on a long bridge beats a creek in a pipe.
   - Famous beats unknown (a long Wikipedia article is a good sign people care about it).
   - Kids' favorites count extra: donuts, ice cream, trains, fire stations, playgrounds.
   - The first water tower is exciting, the fifth is not, so mix the kinds.
   - Quiet roads still get a few things: the best of what's there, not a fixed bar.
   Data: free OpenStreetMap map tiles first (fast and reliable), then small live map
   queries for details the tiles leave out (water towers, stoplights), Wikipedia for fame,
   and a state-name lookup for state lines. Any source can fail; the rest still work. */
const Finder=(()=>{
const OVERPASS=['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.private.coffee/api/interpreter'];

/* What kids see and hear. s = how exciting it is, w = miles of warning before it. */
const SPOT={
  sign:{s:10,w:.3,t:()=>'',look:n=>`We're crossing into ${n}! Welcome to ${n}!`},
  tunnel:{s:9.5,w:.35,t:()=>'Tunnel!',look:()=>'Here comes a tunnel! Get ready for it to get dark!'},
  long:{k:'bridge',s:9,w:.4,t:()=>'Long bridge',look:()=>'This is a really long bridge! What can you see down below?'},
  canal:{k:'bridge',s:7.5,w:.4,t:n=>n&&n.length<=16?n:'Canal',look:n=>n?`We're crossing the ${n}! Boats ride on it like a water road!`:'We\'re crossing a canal! Boats ride on it like a water road!'},
  river:{k:'bridge',s:6.5,w:.4,t:n=>n&&n.length<=16?n:'River bridge',look:n=>n?`We're crossing the ${n}! Look down at the water!`:"We're crossing a river! Look down at the water!"},
  riverside:{k:'lake',s:4,w:.3,t:n=>n&&n.length<=16?n:'River',look:n=>`Look out the window! ${n?"That's "+n:"There's a river"} right beside the road!`},
  creek:{k:'bridge',s:3,w:.3,t:n=>n&&n.length<=16?n:'Creek',look:n=>n?`Quick, look down! It's ${n}!`:'Quick, look down at the creek!'},
  train:{s:5.5,w:.3,t:()=>'Train tracks',look:()=>"We're crossing train tracks! Can you spot a train?"},
  trainup:{k:'train',s:5,w:.3,t:()=>'Train bridge',look:()=>"We're going under a train bridge! Is a train up there?"},
  traindown:{k:'train',s:5,w:.3,t:()=>'Train tracks',look:()=>"We're going over train tracks! Look down for a train!"},
  station:{k:'train',s:5,w:.3,t:()=>'Train station',look:n=>`Look for the train station! ${n?'It\'s '+n+'.':''}`},
  park:{k:'fun',s:9,w:.8,t:()=>'Amusement park',look:n=>`Look for roller coasters! That's ${n}.`},
  zoo:{k:'fun',s:8.5,w:.8,t:()=>'Zoo',look:n=>`We're passing ${n}! What animals live there?`},
  aqua:{k:'fun',s:7.5,w:.6,t:()=>'Aquarium',look:n=>`${n} is full of fish and maybe sharks!`},
  waterpark:{k:'fun',s:7,w:.5,t:()=>'Water park',look:n=>`Look for the water slides! That's ${n}.`},
  minigolf:{k:'fun',s:5,w:.3,t:()=>'Mini golf',look:()=>'Look for the mini golf! Can you see any windmills or giant animals?'},
  playground:{k:'fun',s:4.5,w:.25,t:()=>'Playground',look:s=>`There's a playground${s}! Can you see the slide?`},
  attraction:{k:'star',s:4.5,w:.3,t:n=>n.length<=16?n:'Something cool',look:n=>`Look for ${n}!`},
  city:{s:8,w:1.5,t:n=>n,look:n=>`Here comes ${n}! It's a big city. Look at all the tall buildings!`},
  town:{s:4.5,w:.5,t:n=>n,look:n=>`Welcome to ${n}! Wave hello!`},
  village:{k:'town',s:3,w:.3,t:n=>n,look:n=>`We're going through ${n}. Wave hello!`},
  hamlet:{k:'town',s:1.5,w:.2,t:n=>n,look:n=>`This little place is called ${n}!`},
  corner:{k:'signal',s:3.5,w:.3,t:n=>n,look:n=>`Here comes ${n}! Roads go every which way!`},
  plane:{s:8,w:1.2,t:()=>'Airport',look:()=>'There is an airport near here! Look up for airplanes!'},
  wind:{s:8,w:1.5,t:()=>'Windmills',look:()=>'Count the giant windmills! They make electricity from the wind.'},
  light:{s:8,w:1,t:()=>'Lighthouse',look:()=>'Look for the lighthouse! It helps boats find their way.'},
  stadium:{s:7.5,w:.8,t:()=>'Big stadium',look:n=>n?`Look for the giant stadium! It's called ${n}.`:'Look for the giant stadium!'},
  castle:{s:7,w:.5,t:()=>'Castle',look:n=>`Can you spot the castle? It's ${n}!`},
  monument:{k:'castle',s:5,w:.4,t:()=>'Monument',look:n=>`Look for ${n}!`},
  lake:{s:6.5,w:.5,t:n=>n.length<=14?n:'Lake',look:n=>n?`Look for ${n}! Do you see any boats?`:'Look at the lake! Do you see any boats?'},
  silo:{k:'barn',s:4,w:.3,t:()=>'Farm silos',look:s=>`Look for the tall farm silos${s}! They keep food for the farm animals.`},
  game:{k:'star',s:0,w:.3,t:n=>n,look:()=>''},
  tower:{s:5,w:.5,t:()=>'Water tower',look:s=>`Find the water tower${s}! It holds water for the whole town.`},
  radio:{k:'tower',s:3.5,w:.6,t:()=>'Giant tower',look:s=>`See the super tall tower${s}? It sends out radio signals!`},
  peak:{s:6,w:2,t:()=>'Mountain',look:n=>`See that mountain? It's called ${n}!`},
  donut:{s:6.5,w:.3,t:n=>n.length<=14?n:'Donut shop',look:(n,s)=>`Look for ${n}${s}! Can you see the donut sign?`},
  icecream:{k:'ice',s:6.5,w:.3,t:n=>n.length<=14?n:'Ice cream!',look:(n,s)=>`Ice cream alert! Look for ${n}${s}!`},
  burger:{k:'food',s:4.5,w:.3,t:n=>n.length<=14?n:'Burgers',look:(n,s)=>`Look for ${n}${s}! Can you see the sign?`},
  fire:{s:5.5,w:.3,t:()=>'Fire station',look:s=>`Fire station${s}! Can you see a fire truck?`},
  forest:{k:'park',s:6,w:.5,t:n=>n.length<=16?n:'Big forest',look:n=>`We're driving through ${n}! Look at all the trees!`},
  flats:{k:'field',s:7,w:.6,t:n=>n||'The Flats',look:()=>"Look how flat it is! The fields go on and on. How far can you see?"},
  valley:{k:'peak',s:5,w:.5,t:()=>'Big hill',look:()=>'Down, down, down the big hill! Can you feel it in your tummy?'}
};
const GROUP={silo:'silo',game:'game',village:'town',city:'town',hamlet:'town',corner:'town',long:'bridge',river:'river',canal:'canal',creek:'river',riverside:'river',park:'fun',zoo:'fun',aqua:'fun',waterpark:'fun',minigolf:'fun',playground:'fun',monument:'castle',
  trainup:'train',traindown:'train',station:'train',radio:'tower',donut:'treat',icecream:'treat',burger:'treat',flats:'scenery',valley:'scenery',forest:'scenery'};
const grp=x=>GROUP[x.sub]||x.sub;
const sideWord=v=>v>0?' on the left':v<0?' on the right':'';
function mk(sub,name,d,o={}){
  const S=SPOT[sub];name=str(name,80);const sw=sideWord(o.side||0);
  const look=['donut','icecream','burger'].includes(sub)?S.look(name,sw):['tower','radio','fire','playground','silo'].includes(sub)?S.look(sw):S.look(name);
  return {sub,k:S.k||sub,n:(sub==='sign'?name:S.t(name))||name,full:sub==='sign'?'New state':name,look,w:S.w,s:S.s+(o.bonus||0),d,prec:!!o.prec,fame:0,lat:o.lat,lon:o.lon,r:o.r,len:o.len,why:o.why||''};
}
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ---------- route geometry helpers ---------- */
/* Every place the route crosses this line: [{d,lat,lon}] (d = meters along the route). */
function crossings(ix,g){
  const {c,cum}=ix,out=[];
  for(let j=0;j<g.length-1;j++){
    const p=g[j],q=g[j+1],kx=111320*Math.cos(p[0]*Math.PI/180),ky=110540;
    const X=v=>[(v[1]-p[1])*kx,(v[0]-p[0])*ky],[qx,qy]=X(q),len=Math.hypot(qx,qy);
    if(!len||len>20000)continue;
    cellsAround(ix,(p[0]+q[0])/2,(p[1]+q[1])/2,len/2+50,i=>{
      const [ax,ay]=X(c[i]),[bx,by]=X(c[i+1]),u=segX(0,0,qx,qy,ax,ay,bx,by);
      if(u!=null)out.push({d:cum[i]+(cum[i+1]-cum[i])*u,lat:c[i][0]+(c[i+1][0]-c[i][0])*u,lon:c[i][1]+(c[i+1][1]-c[i][1])*u});
    });
  }
  return out;
}
/* +1 if the point is on the driver's left, -1 on the right. */
function sideAt(ix,lat,lon,d){
  const a=pointAt(ix.c,ix.cum,Math.max(0,d-30)),b=pointAt(ix.c,ix.cum,Math.min(ix.total,d+30));
  const kx=Math.cos(lat*Math.PI/180),vx=(b[1]-a[1])*kx,vy=b[0]-a[0],px=(lon-a[1])*kx,py=lat-a[0];
  const cr=vx*py-vy*px;return Math.abs(cr)<1e-12?0:cr>0?1:-1;
}
/* Groups nearby numbers (meters along the route) into clusters. */
function cluster(list,gap,key=x=>x.d){
  const s=[...list].sort((a,b)=>key(a)-key(b)),out=[];
  for(const x of s){const last=out[out.length-1];if(last&&key(x)-key(last[last.length-1])<=gap)last.push(x);else out.push([x]);}
  return out;
}
function lineLen(g){let L=0;for(let i=1;i<g.length;i++)L+=hav(g[i-1],g[i]);return L;}
function inRing(x,y,r){let ins=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [xi,yi]=r[i],[xj,yj]=r[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/((yj-yi)||1e-12)+xi)ins=!ins;}return ins;}
function inPoly(x,y,f){if(x<f.bb[0]||x>f.bb[2]||y<f.bb[1]||y>f.bb[3])return false;let ins=false;for(const r of f.g)if(inRing(x,y,r))ins=!ins;return ins;}
function bbox(g){let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const r of g)for(const [x,y] of r){if(x<a)a=x;if(y<b)b=y;if(x>c)c=x;if(y>d)d=y;}return [a,b,c,d];}

/* ---------- source 1: map tiles ---------- */
const POI_FUN={theme_park:['park',1200],zoo:['zoo',900],aquarium:['aqua',600],water_park:['waterpark',500],miniature_golf:['minigolf',120],stadium:['stadium',700],castle:['castle',500],monument:['monument',200],attraction:['attraction',200],playground:['playground',90],fire_station:['fire',60]};
/* Old bulk-imported map points (fire halls, parks, schools…) were placed on whole arc-seconds, like 43°04′00″ 78°16′20″,
   and often sit hundreds of feet from the real building. Tile coordinates keep about 0.02″, so a point on a whole second
   in both directions is almost surely one of those rough points, not something you can see from the road. */
const roughPoint=(lat,lon)=>{const f=v=>{const t=Math.abs(v)*3600;return Math.abs(t-Math.round(t))<.03;};return f(lat)&&f(lon);};
const TREAT=[[/dunkin|donut|tim horton|krispy/i,'donut'],[/ice cream|creamery|custard|dairy queen|gelato|frozen yogurt|rita'?s|carvel|baskin|cold stone|sweet frog/i,'icecream'],[/mcdonald|burger king|wendy'?s|chick-fil-a|five guys/i,'burger']];
async function tileSource(ix,acc){
  const {c,cum,total}=ix;
  let z=14,near=MVT.tilesNear(c,cum,14,250,4000);
  if(near.length>450){z=13;near=MVT.tilesNear(c,cum,13,250,4000);}
  if(near.length>450)near=near.filter((t,i)=>i%Math.ceil(near.length/450)===0);
  const wz=total>300000?10:11,wide=MVT.tilesNear(c,cum,wz,6000,400);
  const T={z,bnd:[],ww:[],ws:[],wp:[],br:[],tun:[],rail:[],hw:[],poi:new Map(),place:new Map(),lc:new Map(),bld:new Map(),park:[],air:[],peak:[],wname:[]};
  const inTile=(tl,lat,lon)=>{const x=MVT.lon2x(lon,tl.z)-tl.x,y=MVT.lat2y(lat,tl.z)-tl.y;return x>=0&&x<1&&y>=0&&y<1;};
  const nm=p=>str(p['name:en'],80)||str(p.name,80);
  const addPlace=(p,ll,src)=>{
    const name=nm(p);if(!name||!['city','town','village','hamlet'].includes(p.class))return;
    const k=p.class+'|'+norm(name);const o=T.place.get(k);if(!o)T.place.set(k,{cls:p.class,name,lat:ll[0],lon:ll[1],rank:+p.rank||99,src});
  };
  const near1=(tl,L)=>{
    for(const f of L.waterway||[]){
      const p=f.p;if(!['river','canal','stream'].includes(p.class))continue;
      const name=nm(p);if(p.class==='stream'&&!name)continue;
      for(const part of f.g){
        const g=part.map(MVT.toLL(tl.z,tl.x,tl.y,f.e));
        for(const x of crossings(ix,g))if(inTile(tl,x.lat,x.lon))T.ww.push({cls:p.class,name,culvert:p.brunnel==='tunnel',d:x.d,lat:x.lat,lon:x.lon});
        /* Rivers that run right beside the road for a while can be seen too. */
        if(p.class!=='stream'&&p.brunnel!=='tunnel')for(let i=0;i<g.length-1;i++){
          const L=hav(g[i],g[i+1]),n=Math.min(200,Math.ceil(L/50));
          for(let k=0;k<n;k++){const u=k/n,la=g[i][0]+(g[i+1][0]-g[i][0])*u,lo=g[i][1]+(g[i+1][1]-g[i][1])*u;if(!inTile(tl,la,lo))continue;const q=nearest(ix,la,lo,160);if(q.off<=130)T.ws.push({cls:p.class,name,d:q.d,off:q.off,lat:la,lon:lo});}
        }
      }
    }
    for(const f of L.water||[]){
      if(f.t!==3||f.p.class==='swimming_pool')continue;
      for(const part of f.g){
        const g=part.map(MVT.toLL(tl.z,tl.x,tl.y,f.e));
        for(const x of crossings(ix,g))if(inTile(tl,x.lat,x.lon))T.wp.push({cls:f.p.class,d:x.d});
      }
    }
    for(const f of L.transportation||[]){
      const p=f.p;if(f.t!==2)continue;
      for(const part of f.g){
        const g=part.map(MVT.toLL(tl.z,tl.x,tl.y,f.e));
        /* Stretches where we're on a highway: small things beside it are hidden behind ramps, walls and trees. */
        if((p.class==='motorway'||(p.class==='trunk'&&+p.expressway===1))&&+p.ramp!==1){const r=onRoute(ix,g,25);if(r&&r.len>40)T.hw.push({d0:r.d,d1:r.d+r.len});}
        if(p.class==='rail'&&p.brunnel!=='tunnel'&&p.service!=='yard'&&p.service!=='siding'&&p.service!=='spur'){
          for(const x of crossings(ix,g))if(inTile(tl,x.lat,x.lon))T.rail.push({d:x.d,lat:x.lat,lon:x.lon,up:p.brunnel==='bridge'});
        }else if((p.brunnel==='bridge'||p.brunnel==='tunnel')&&!['path','track','rail','transit','ferry'].includes(p.class)){
          const r=onRoute(ix,g,20);if(r&&r.len>5)(p.brunnel==='bridge'?T.br:T.tun).push({d0:r.d,d1:r.d+r.len});
        }
      }
    }
    for(const f of L.boundary||[]){
      const p=f.p,lv=+p.admin_level;if(f.t!==2||!(lv===2||lv===4)||p.maritime===1||p.maritime==='1')continue;
      for(const part of f.g){const g=part.map(MVT.toLL(tl.z,tl.x,tl.y,f.e));for(const x of crossings(ix,g))if(inTile(tl,x.lat,x.lon))T.bnd.push({d:x.d,lv});}
    }
    for(const f of L.poi||[]){
      const p=f.p,ll=MVT.toLL(tl.z,tl.x,tl.y,f.e)(f.g[0][0]),name=nm(p);
      const k=(p.subclass||p.class)+'|'+norm(name)+'|'+ll[0].toFixed(3)+','+ll[1].toFixed(3);
      if(!T.poi.has(k))T.poi.set(k,{cls:p.class,sub:p.subclass,name,lat:ll[0],lon:ll[1]});
    }
    for(const f of L.place||[])addPlace(f.p,MVT.toLL(tl.z,tl.x,tl.y,f.e)(f.g[0][0]),'tile');
    const lc=[];
    for(const lname of ['landcover','landuse','park']){
      for(const f of L[lname]||[]){
        if(f.t!==3)continue;const cls=f.p.class;
        let kind=null;
        if(lname==='landcover')kind=cls==='farmland'?'farm':cls==='wood'?'wood':cls==='grass'?'grass':cls==='wetland'?'wet':null;
        else if(lname==='landuse')kind=['residential','commercial','industrial','retail','neighbourhood','quarry'].includes(cls)?'built':null;
        else kind='park';
        if(!kind)continue;
        lc.push({kind,name:lname==='park'?nm(f.p):'',cls,g:f.g,bb:bbox(f.g),e:f.e});
      }
    }
    if(lc.length)T.lc.set(tl.x+'/'+tl.y,lc);
    /* Building outlines tell towns from open country far better than land-use maps do here. */
    T.bf=(T.bf||0)+(L.building||[]).length;
    for(const f of L.building||[]){const q=f.g[0]&&f.g[0][0];if(!q||q[0]<0||q[1]<0||q[0]>=f.e||q[1]>=f.e)continue;const ll=MVT.toLL(tl.z,tl.x,tl.y,f.e)(q),k=Math.floor(ll[0]*500)+','+Math.floor(ll[1]*500);T.bld.set(k,(T.bld.get(k)||0)+1);}
  };
  const wide1=(tl,L)=>{
    for(const f of L.place||[])addPlace(f.p,MVT.toLL(tl.z,tl.x,tl.y,f.e)(f.g[0][0]),'wide');
    for(const f of L.aerodrome_label||[]){const name=nm(f.p);if(name&&['international','public','regional'].includes(f.p.class))T.air.push({name,ll:MVT.toLL(tl.z,tl.x,tl.y,f.e)(f.g[0][0])});}
    for(const f of L.mountain_peak||[]){const name=nm(f.p);if(name&&f.p.class==='peak')T.peak.push({name,ele:+f.p.ele||0,ll:MVT.toLL(tl.z,tl.x,tl.y,f.e)(f.g[0][0])});}
    for(const f of L.water_name||[]){const name=nm(f.p);if(name&&f.p.class==='lake')T.wname.push({name,ll:MVT.toLL(tl.z,tl.x,tl.y,f.e)(f.g[0][0])});}
  };
  const [rn,rw]=await Promise.all([
    MVT.fetchTiles(near,['waterway','water','transportation','poi','place','landcover','landuse','park','building','boundary'],near1,{par:8}),
    MVT.fetchTiles(wide,['place','aerodrome_label','mountain_peak','water_name'],wide1,{par:4})
  ]);
  T.stat={near:near.length,ok:rn.ok,bad:rn.bad,wide:wide.length,wok:rw.ok,z,bf:T.bf||0,bcells:T.bld.size,bsum:[...T.bld.values()].reduce((a,b)=>a+b,0)};
  if(!rn.ok&&!rw.ok)throw new Error('tiles');
  acc.tiles=T;
  return T;
}

/* What's beside the road every 100 m: farm, wood, grass, wet, built, park (with name) or ''. */
function landAlong(ix,T){
  const step=100,n=Math.floor(ix.total/step),out=[];
  for(let k=0;k<=n;k++){
    const d=k*step,p=pointAt(ix.c,ix.cum,d),z=T.z;
    const fx=MVT.lon2x(p[1],z),fy=MVT.lat2y(p[0],z),tx=Math.floor(fx),ty=Math.floor(fy),list=T.lc.get(tx+'/'+ty)||[];
    let kind='',park='';
    for(const f of list){
      const x=(fx-tx)*f.e,y=(fy-ty)*f.e;if(!inPoly(x,y,f))continue;
      if(f.kind==='park'){if(f.name)park=f.name;continue;}
      if(f.kind==='built'||!kind)kind=f.kind;
    }
    /* Lots of buildings nearby means town, whatever the land-use map says. */
    let nb=0;const a=Math.floor(p[0]*500),b=Math.floor(p[1]*500);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)nb+=T.bld.get((a+i)+','+(b+j))||0;
    if(nb>=30)kind='built';
    out.push({d,kind,park,nb});
  }
  return out;
}

/* Turn tile data into candidates. */
function tileCands(ix,T,fame){
  const out=[];
  /* Bridges and tunnels we drive on, joined when pieces touch. */
  const spans=list=>cluster(list.map(s=>({d:s.d0,e:s.d1})),25).map(g=>({d0:Math.min(...g.map(s=>s.d)),d1:Math.max(...g.map(s=>s.e))}));
  const bridges=spans(T.br),tunnels=spans(T.tun);
  const onBridge=d=>bridges.find(b=>d>=b.d0-25&&d<=b.d1+25);
  /* Water areas we drive across: pairs of shore crossings close together. */
  const water=cluster(T.wp,250).filter(g=>g.length>=2).map(g=>({d0:g[0].d,d1:g[g.length-1].d}));
  const waterAt=d=>water.find(w=>d>=w.d0-40&&d<=w.d1+40);
  const at=d=>{const q=pointAt(ix.c,ix.cum,d);return {lat:q[0],lon:q[1]};};
  /* Rivers, canals and creeks. Water that only goes through a pipe under the road can't be seen. */
  const used=new Set();
  const groups=new Map();
  for(const x of T.ww){const k=x.cls+'|'+norm(x.name);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
  for(const [,list] of groups){
    for(const g of cluster(list,400)){
      const vis=g.filter(x=>!x.culvert);if(!vis.length)continue;
      const x=vis[0],d=vis.reduce((a,b)=>a+b.d,0)/vis.length,b=onBridge(d),w=waterAt(d);
      const width=w?w.d1-w.d0:0,blen=b?b.d1-b.d0:0;
      let sub=x.cls==='canal'?'canal':x.cls==='river'?'river':'creek';
      const creekish=/\b(creek|brook|run|kill|branch|ditch|drain)\b/i.test(x.name);
      if(sub==='river'&&creekish&&width<25)sub='creek';
      if(sub==='creek'&&width>=25)sub='river';
      const f=fame.get('w|'+norm(x.name))||0;
      const size=(width>0?Math.min(2,Math.log2(1+width/20)):0)+Math.min(1,blen/150);
      const bonus=size-(creekish&&sub!=='canal'?.8:0);
      if(sub==='creek'&&!b&&!w&&f<.5)continue;
      const c=mk(sub,x.name,d,{prec:true,bonus,...at(d),r:150,why:`water ${Math.round(width)}m, bridge ${Math.round(blen)}m, fame ${f.toFixed(1)}`});
      c.fame=f*.8;out.push(c);if(b)used.add(b);
    }
  }
  /* A river alongside the road: the road keeps close to it for at least 400 m. */
  const wsg=new Map();for(const x of T.ws){const k=x.cls+'|'+norm(x.name);if(!wsg.has(k))wsg.set(k,[]);wsg.get(k).push(x);}
  for(const [,list] of wsg)for(const g of cluster(list,250)){
    const d0=g[0].d,d1=g[g.length-1].d;if(d1-d0<400)continue;
    const x=g.reduce((a,b)=>a.off<b.off?a:b),f=fame.get('w|'+norm(x.name))||0;
    if(out.some(c=>['river','canal','creek'].includes(c.sub)&&norm(c.full)===norm(x.name)&&c.d>=d0-300&&c.d<=d1+300&&d1-d0<1500))continue;
    const c=mk('riverside',x.name,d0+150,{prec:true,side:sideAt(ix,x.lat,x.lon,x.d),bonus:Math.min(1.5,(d1-d0)/2000)+(x.cls==='canal'?1:0),lat:x.lat,lon:x.lon,r:300,why:`beside the road ${Math.round(d1-d0)}m, closest ${Math.round(x.off)}m`});
    c.fame=f*.8;out.push(c);
  }
  /* Wide unnamed water we cross on a bridge still counts. */
  for(const w of water){
    const d=(w.d0+w.d1)/2,width=w.d1-w.d0;
    if(width<30||out.some(x=>Math.abs(x.d-d)<300))continue;
    const b=onBridge(d);if(!b)continue;used.add(b);
    out.push(mk('river','',d,{prec:true,bonus:Math.min(2,Math.log2(1+width/20)),...at(d),r:150,why:`unnamed water ${Math.round(width)}m`}));
  }
  for(const b of bridges){const len=b.d1-b.d0;if(len>=300&&!used.has(b))out.push(mk('long','',b.d0,{prec:true,bonus:Math.min(1.5,len/3000),...at(b.d0),r:100,why:`bridge ${Math.round(len)}m`}));}
  for(const t of tunnels){const len=t.d1-t.d0;if(len>=80)out.push(mk('tunnel','',t.d0,{prec:true,bonus:Math.min(1,len/2000),...at(t.d0),r:100,why:`tunnel ${Math.round(len)}m`}));}
  /* Train tracks: over, under or across. */
  for(const g of cluster(T.rail,200)){
    const x=g[0],up=g.some(r=>r.up),down=!up&&onBridge(x.d);
    out.push(mk(up?'trainup':down?'traindown':'train','',x.d,{prec:true,lat:x.lat,lon:x.lon,r:150,why:up?'rail bridge over us':down?'we bridge the rail':'level crossing'}));
  }
  /* Roadside things: close enough to see from the car. */
  for(const p of T.poi.values()){
    let sub=null,lim=0;
    const fun=p.sub==='viewpoint'?null:(POI_FUN[p.sub]||POI_FUN[p.cls]);
    if(fun){[sub,lim]=fun;}
    else if(p.cls==='railway'&&p.sub==='station'){sub='station';lim=250;}
    else if(p.cls==='ice_cream'){sub='icecream';lim=120;}
    else if(p.name&&['fast_food','cafe','restaurant','ice_cream','shop','bakery'].includes(p.cls)){for(const [re,s] of TREAT)if(re.test(p.name)){sub=s;lim=120;break;}}
    if(!sub)continue;
    if(['park','zoo','aqua','waterpark','minigolf','stadium','castle','monument','attraction','station'].includes(sub)&&!p.name)continue;
    const n=nearest(ix,p.lat,p.lon,lim);if(n.off>lim)continue;
    if(roughPoint(p.lat,p.lon))continue;
    /* From the highway you can't see a fire station or a playground, even a close one. */
    if((sub==='fire'||sub==='playground')&&T.hw.some(h=>n.d>=h.d0-100&&n.d<=h.d1+100))continue;
    const side=sideAt(ix,p.lat,p.lon,n.d);
    /* House rule: when there's a donut stop to pick, Tim Hortons always wins over Dunkin'. */
    const pref=sub==='donut'&&/tim horton/i.test(p.name)?3:0;
    /* A fire station with no name on the map is often an old or doubtful entry. */
    const doubt=sub==='fire'&&!p.name?-1.5:0;
    out.push(mk(sub,p.name,n.d,{prec:true,side,bonus:1-2*n.off/lim+pref+doubt,lat:p.lat,lon:p.lon,r:Math.max(150,lim),why:`${Math.round(n.off)}m from road`}));
  }
  /* Towns: big ones count from farther away; driving right through counts most. */
  for(const p of T.place.values()){
    const lim=p.cls==='city'?4000:p.cls==='town'?1500:p.cls==='village'?700:250;
    const n=nearest(ix,p.lat,p.lon,lim);if(n.off>lim)continue;
    const t=mk(p.cls,p.name,n.d,{prec:true,bonus:.5-n.off/lim,lat:p.lat,lon:p.lon,r:lim,why:`${Math.round(n.off)}m from road`});
    /* A town we only pass by on the highway: you see its sign, not its streets. */
    if(n.off>1200){t.s-=2;t.far=true;t.look=`We're passing ${p.name}! Can you spot its sign?`;}
    out.push(t);
    /* A crossroads named "… Corners" that we drive through is a landmark on a quiet road. */
    if(/\bcorners?$/i.test(p.name)&&n.off<=250)out.push(mk('corner',p.name,n.d,{prec:true,lat:p.lat,lon:p.lon,r:250,why:'named corner'}));
  }
  for(const a of T.air){const n=nearest(ix,a.ll[0],a.ll[1],1800);if(n.off<=1800)out.push(mk('plane',a.name,n.d,{prec:true,bonus:-1.5*n.off/1800,lat:a.ll[0],lon:a.ll[1],r:1800}));}
  for(const a of T.peak){if(a.ele<900)continue;const n=nearest(ix,a.ll[0],a.ll[1],4000);if(n.off<=4000)out.push(mk('peak',a.name,n.d,{prec:true,bonus:-1.5*n.off/4000,lat:a.ll[0],lon:a.ll[1],r:4000}));}
  for(const a of T.wname){const n=nearest(ix,a.ll[0],a.ll[1],1200);if(n.off<=1200)out.push(mk('lake',a.name,n.d,{prec:true,bonus:-n.off/1200,lat:a.ll[0],lon:a.ll[1],r:1200}));}
  return out;
}

/* ---------- source 2: details the tiles leave out (small live map queries) ---------- */
function boxes(ix,len,pad){
  const {c,cum}=ix,out=[];let b=null,start=0;
  for(let i=0;i<c.length;i++){
    const p=c[i];
    if(!b){b=[p[0],p[1],p[0],p[1]];start=cum[i];}
    b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);
    if(cum[i]-start>=len&&i<c.length-1){out.push(b);b=[p[0],p[1],p[0],p[1]];start=cum[i];}
  }
  if(b)out.push(b);
  return out.map(b=>{const dl=pad/110540,dn=pad/(111320*Math.cos(b[0]*Math.PI/180));return [b[0]-dl,b[1]-dn,b[2]+dl,b[3]+dn].map(v=>v.toFixed(5)).join(',');});
}
/* Ask the main server first; if it hasn't answered in a few seconds, also ask the next backup. First good answer wins. */
function overpassOnce(q,ms){
  return new Promise((resolve,reject)=>{
    const ac=new AbortController();let left=OVERPASS.length,done=false;
    OVERPASS.forEach((u,i)=>setTimeout(()=>{
      if(done){left--;return;}
      getJSON(u+'?data='+encodeURIComponent(q),{signal:ac.signal},ms).then(j=>{
        if(!done&&j&&Array.isArray(j.elements)){done=true;ac.abort();resolve(j.elements);}else if(--left===0&&!done)reject(new Error('overpass'));
      },()=>{if(--left===0&&!done)reject(new Error('overpass'));});
    },i*4000));
  });
}
async function overpass(q,ms,until){
  let err=new Error('overpass');
  for(let round=0;round<3;round++){
    if(Date.now()>until)throw err;
    try{return await overpassOnce(q,Math.max(3000,Math.min(ms,until-Date.now())));}catch(e){err=e;}
    if(Date.now()+1500+round*2500>until)break;
    await wait(1500+round*2500);
  }
  throw err;
}
async function detailSource(ix,acc){
  const B=boxes(ix,6000,700),groups=[];
  for(let i=0;i<B.length;i+=5)groups.push(B.slice(i,i+5));
  /* Never hold the trip up for long: these are extras. */
  const els=[],until=Date.now()+40000;let ok=0,bad=0,gi=0;
  async function worker(){
    while(gi<groups.length){
      const g=groups[gi++];
      const q=`[out:json][timeout:20];(${g.map(b=>`nwr["man_made"="water_tower"](${b});way["building"="water_tower"](${b});nwr["man_made"="silo"](${b});way["building"="silo"](${b});node["man_made"="tower"]["tower:type"="communication"](${b});node["highway"="traffic_signals"](${b});`).join('')});out tags center;`;
      try{els.push(...(await overpass(q,Math.max(3000,Math.min(12000,until-Date.now())),until)).slice(0,4000));ok++;}catch(e){bad++;}
    }
  }
  await Promise.all([worker(),worker()]);
  if(!ok)throw new Error('details');
  const lights=[],out=[],towers=new Map(),silos=[];
  for(const el of els){
    const t=el&&el.tags||{},lat=el.lat??(el.center&&el.center.lat),lon=el.lon??(el.center&&el.center.lon);if(!okLL(lat,lon))continue;
    if(t.highway==='traffic_signals'){const n=nearest(ix,lat,lon,40);if(n.off<=30)lights.push({d:n.d,lat,lon});continue;}
    const k=el.type+el.id;if(towers.has(k))continue;towers.set(k,1);
    const kind=t.man_made==='water_tower'||t.building==='water_tower'?'tower':t.man_made==='silo'||t.building==='silo'?'silo':t.man_made==='tower'?'radio':null;
    if(!kind)continue;
    const lim=kind==='tower'?500:kind==='radio'?900:120,n=nearest(ix,lat,lon,lim);if(n.off>lim)continue;
    /* Farm silos: only the ones right beside the road, and a farm's group of silos counts once. */
    if(kind==='silo'){silos.push({d:n.d,off:n.off,lat,lon,h:parseFloat(t.height)||0});continue;}
    const name=str(t.name,60),unique=(name?1:0)+(t.wikidata||t.wikipedia?1:0)+(t['building:shape']||t['tower:construction']||t.height?.5:0);
    /* Right beside the road is what makes a tower stand out. */
    const close=n.off<=120?2.5:n.off<=250?1.5:n.off<=400?.5:0;
    out.push(mk(kind,name,n.d,{prec:true,side:sideAt(ix,lat,lon,n.d),bonus:close+unique,lat,lon,r:Math.max(300,lim),why:`${Math.round(n.off)}m from road${unique?', named':''}`}));
  }
  for(const g of cluster(silos,200)){
    const x=g.reduce((a,b)=>a.off<b.off?a:b),tall=g.some(s=>s.h>=20)?.5:0;
    out.push(mk('silo','',x.d,{prec:true,side:sideAt(ix,x.lat,x.lon,x.d),bonus:(x.off<=50?1.5:x.off<=90?.8:0)+Math.min(1,(g.length-1)*.3)+tall,lat:x.lat,lon:x.lon,r:200,why:`${g.length} silo${g.length>1?'s':''}, ${Math.round(x.off)}m from road`}));
  }
  /* One stoplight per crossing, even when it has several signal heads mapped. */
  const L=cluster(lights,70).map(g=>({d:g.reduce((a,b)=>a+b.d,0)/g.length,lat:g[0].lat,lon:g[0].lon}));
  acc.details={ok,bad,lights:L.length};
  return {out,lights:L};
}

/* ---------- source 3: Wikipedia ---------- */
function wclass(d){
  if(/^(independent |capital |consolidated )?city\b|^largest city|^county seat/.test(d))return {sub:'city',lim:3000};
  if(/^(town|borough|village)\b/.test(d))return {sub:'town',lim:1000};
  if(/amusement park|theme park/.test(d))return {sub:'park',lim:1000};
  if(/\bzoo\b/.test(d))return {sub:'zoo',lim:800};
  if(/aquarium/.test(d))return {sub:'aqua',lim:600};
  if(/\bairport\b/.test(d)&&!/heliport|seaplane/.test(d))return {sub:'plane',lim:1800};
  if(/\blighthouse\b/.test(d))return {sub:'light',lim:2000};
  if(/\bcastle\b/.test(d))return {sub:'castle',lim:500};
  if(/\b(stadium|ballpark|speedway|raceway)\b/.test(d))return {sub:'stadium',lim:700};
  if(/\btunnel\b/.test(d))return {sub:'tunnel',lim:250};
  if(/\bbridge\b/.test(d)&&!/covered bridge/.test(d))return {sub:'long',lim:120};
  if(/^(river|tributary)\b|\briver in\b/.test(d))return {sub:'river',fameOnly:true};
  if(/^((man-made|artificial) )?(lake|reservoir)\b|\b(lake|reservoir) in\b/.test(d))return {sub:'lake',fameOnly:true};
  if(/^(mountain|peak|summit)\b|\bmountain in\b/.test(d))return {sub:'peak',lim:4000};
  if(/\bwind farm\b/.test(d))return {sub:'wind',lim:2000};
  if(/\bwater tower\b/.test(d))return {sub:'tower',lim:400};
  return null;
}
const fameOf=len=>clamp((Math.log10(fin(len,1,1e8)?len:1)-3.7)*1.6,0,2.5);
async function wikiCands(ix,acc){
  const {c,cum,total}=ix,n=Math.min(40,Math.max(2,Math.ceil(total/10000))),pts=sampleLine(c,cum,n),pages=new Map();
  const one=async p=>{const j=await getJSON(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${p[0].toFixed(5)}|${p[1].toFixed(5)}&ggsradius=10000&ggslimit=100&prop=coordinates|description|info&colimit=max`,{},20000);return Object.values((j&&j.query&&j.query.pages)||{});};
  for(let i=0;i<pts.length;i+=6){
    const rs=await Promise.allSettled(pts.slice(i,i+6).map(one));
    rs.forEach(r=>{if(r.status==='fulfilled')r.value.forEach(pg=>{if(pg&&pg.pageid)pages.set(pg.pageid,pg);});});
  }
  if(!pages.size)throw new Error('wikipedia');
  const out=[],fame=[];
  for(const pg of pages.values()){
    const cl=wclass(str(pg.description,200).toLowerCase());if(!cl)continue;
    const name=str(pg.title,120).replace(/\s*\([^)]*\)/g,'').split(',')[0].trim().slice(0,80);if(!name)continue;
    const f=fameOf(pg.length);
    if(cl.fameOnly){fame.push({sub:cl.sub,name,f});continue;}
    const co=Array.isArray(pg.coordinates)&&pg.coordinates[0];if(!co||!okLL(co.lat,co.lon))continue;
    const nn=nearest(ix,co.lat,co.lon,cl.lim);if(nn.off>cl.lim)continue;
    const x=mk(cl.sub,name,nn.d,{bonus:-1.5*nn.off/cl.lim,lat:co.lat,lon:co.lon,r:cl.lim});x.fame=f;out.push(x);
  }
  acc.wiki={pages:pages.size};
  return {out,fame};
}
/* How famous is each named river, canal or lake we cross? Looked up by name. */
async function waterFame(names){
  const m=new Map(),list=[...new Set(names.filter(Boolean))].slice(0,50);if(!list.length)return m;
  const j=await getJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=info|description|pageprops&ppprop=disambiguation&titles='+encodeURIComponent(list.join('|')),{},15000);
  const q=j&&j.query||{},map=new Map(list.map(x=>[x,x]));
  for(const a of [...(q.normalized||[]),...(q.redirects||[])]){if(a&&typeof a.from==='string'&&typeof a.to==='string')for(const [k,v] of map)if(v===a.from)map.set(k,a.to);}
  const byTitle=new Map(Object.values(q.pages||{}).filter(p=>p&&p.pageid&&!(p.pageprops&&'disambiguation' in p.pageprops)).map(p=>[p.title,p]));
  for(const [k,v] of map){
    const p=byTitle.get(v);if(!p)continue;
    if(!/river|canal|creek|stream|brook|lake|reservoir|waterway|tributary/i.test(str(p.description,200)))continue;
    m.set('w|'+norm(k),fameOf(p.length));
  }
  return m;
}

/* ---------- source 4: state lines ---------- */
/* Which state (or province, or country) is this point of the route in? One small lookup, paced to stay polite. */
async function stateAt(ix,d){
  const p=pointAt(ix.c,ix.cum,Math.max(0,Math.min(ix.total,d)));
  try{const j=await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=5&lat=${p[0].toFixed(5)}&lon=${p[1].toFixed(5)}`,{headers:{'Accept-Language':'en'}},10000);
    const a=j&&j.address||{};return str(a.state||a.province||a.region||a.country,40);}
  catch(e){return '';}
  finally{await wait(1100);}
}
/* The map tiles show where borders are, so most trips need no lookups at all.
   Crossings close together (a road along a border) count as one; we look up the state on each side. */
async function stateLinesFromTiles(ix,T){
  const out=[];
  for(const g of cluster(T.bnd,3000)){
    const d0=g[0].d,d1=g[g.length-1].d;
    const before=await stateAt(ix,d0-1000),after=await stateAt(ix,d1+1000);
    if(!before||!after||before===after)continue;
    const q=pointAt(ix.c,ix.cum,d1);out.push(mk('sign',after,d1,{prec:true,lat:q[0],lon:q[1],r:3000}));
  }
  return out;
}
/* Backup when the map tiles could not be loaded: sample the route and ask. */
async function stateLines(ix){
  const {c,cum,total}=ix;if(total<30000)return [];
  const t0=Date.now();
  const ask=async d=>{
    const p=pointAt(c,cum,d);
    try{const j=await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=5&lat=${p[0].toFixed(5)}&lon=${p[1].toFixed(5)}`,{headers:{'Accept-Language':'en'}},10000);
      const a=j&&j.address||{};return str(a.state||a.province||a.region||a.country,40);}
    catch(e){return '';}
    finally{await wait(1100);}
  };
  const n=Math.min(16,Math.max(2,Math.round(total/25000))),ds=[],ss=[];
  for(let k=0;k<=n;k++){if(Date.now()-t0>35000)return [];ds.push(total*k/n);ss.push(await ask(total*k/n));}
  const out=[];
  for(let k=0;k<n;k++){
    if(!ss[k]||!ss[k+1]||ss[k]===ss[k+1])continue;
    let lo=ds[k],hi=ds[k+1];
    for(let b=0;b<4&&Date.now()-t0<50000;b++){const mid=(lo+hi)/2,s=await ask(mid);if(s===ss[k])lo=mid;else if(s)hi=mid;else break;}
    const q=pointAt(c,cum,(lo+hi)/2);out.push(mk('sign',ss[k+1],(lo+hi)/2,{prec:true,lat:q[0],lon:q[1],r:3000}));
  }
  return out;
}

/* ---------- source 5: how high the road is (free elevation map tiles) ---------- */
const ELEV='https://elevation-tiles-prod.s3.amazonaws.com/terrarium/';
async function pixels(url){
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),15000);
  try{
    const r=await fetch(url,{signal:ac.signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin',redirect:'error'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const b=await r.blob();if(b.size>2e6)throw new Error('too big');
    const bm=await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
    if(bm.width!==256||bm.height!==256)throw new Error('size');
    const cv=typeof OffscreenCanvas==='function'?new OffscreenCanvas(256,256):Object.assign(document.createElement('canvas'),{width:256,height:256});
    const cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(bm,0,0);bm.close&&bm.close();
    return cx.getImageData(0,0,256,256).data;
  }finally{clearTimeout(tm);}
}
/* Height in meters every 100 m along the route (null where unknown). */
async function elevAlong(ix,acc){
  const z=ix.total>250000?10:11,step=100,n=Math.floor(ix.total/step),pts=[],need=new Map();
  for(let k=0;k<=n;k++){const p=pointAt(ix.c,ix.cum,k*step),fx=MVT.lon2x(p[1],z),fy=MVT.lat2y(p[0],z),x=Math.floor(fx),y=Math.floor(fy);pts.push({fx,fy,key:x+'/'+y});if(!need.has(x+'/'+y))need.set(x+'/'+y,{x,y});}
  if(need.size>120)throw new Error('elevation: too far');
  const px=new Map(),list=[...need.values()];let i=0;
  async function worker(){while(i<list.length){const t=list[i++];for(let a=0;a<2;a++){try{px.set(t.x+'/'+t.y,await pixels(`${ELEV}${z}/${t.x}/${t.y}.png`));break;}catch(e){await wait(500);}}}}
  await Promise.all([worker(),worker(),worker(),worker()]);
  if(!px.size)throw new Error('elevation');
  acc.elev={tiles:list.length,ok:px.size,z};
  return pts.map(p=>{
    const d=px.get(p.key);if(!d)return null;
    const X=Math.min(255,Math.floor((p.fx%1)*256)),Y=Math.min(255,Math.floor((p.fy%1)*256)),o=(Y*256+X)*4;
    const e=d[o]*256+d[o+1]+d[o+2]/256-32768;return e>-500&&e<9000?e:null;
  });
}

/* ---------- scenery: wide flat valley floors, big hills, named woods ---------- */
function sceneryCands(ix,land,elev){
  const out=[],at=d=>{const q=pointAt(ix.c,ix.cum,d);return {lat:q[0],lon:q[1]};};
  /* Driving through a named park or forest for a while. */
  const parks=new Map();
  land.forEach(s=>{if(s.park){const p=parks.get(s.park)||{n:0,d:s.d};p.n++;parks.set(s.park,p);}});
  for(const [name,p] of parks)if(p.n>=10&&/forest|park|preserve|reserve|woods/i.test(name))out.push(mk('forest',name,p.d,{prec:true,bonus:Math.min(1.5,p.n/40),...at(p.d),r:300,why:`${(p.n/10).toFixed(1)} km inside`}));
  if(!elev||!elev.length)return out;
  /* Smooth the heights a little: the map is coarse and bridges show up as bumps. */
  const n=elev.length,e=elev.map((v,k)=>{let s=0,c=0;for(let j=Math.max(0,k-2);j<=Math.min(n-1,k+2);j++)if(elev[j]!=null){s+=elev[j];c++;}return c?s/c:null;});
  const known=e.filter(v=>v!=null);if(known.length<n*.8)return out;
  const range=Math.max(...known)-Math.min(...known);
  /* Flat stretches: the road stays within a few meters for 2 km or more, through open fields. */
  let k=0;
  while(k<n){
    if(e[k]==null){k++;continue;}
    let lo=e[k],hi=e[k],j=k;
    while(j+1<n&&e[j+1]!=null&&Math.max(hi,e[j+1])-Math.min(lo,e[j+1])<=6){j++;lo=Math.min(lo,e[j]);hi=Math.max(hi,e[j]);}
    const len=(j-k)*100;
    if(len>=2000){
      const seg=land.slice(k,j+1),open=seg.filter(s=>['farm','grass','wet',''].includes(s.kind)).length/seg.length,built=seg.filter(s=>s.kind==='built').length/seg.length;
      /* A valley floor: higher ground on both sides within about 3 km. */
      const before=e.slice(Math.max(0,k-30),k).filter(v=>v!=null),after=e.slice(j+1,j+31).filter(v=>v!=null);
      const rise=Math.min(before.length?Math.max(...before)-hi:0,after.length?Math.max(...after)-hi:0);
      const valley=rise>=20;
      if(open>=.6&&built<=.25&&valley){
        const d=k*100+len/2;
        out.push(mk('flats','The Flats',d,{prec:true,len,bonus:Math.min(1,len/5000)+(valley?Math.min(1.5,rise/40):0),...at(d),r:Math.max(800,len/2),why:`flat ${(len/1000).toFixed(1)} km, ${Math.round(open*100)}% open, ${Math.round(built*100)}% built, valley rise ${Math.round(rise)}m`}));
      }
      k=j+1;
    }else k++;
  }
  /* Big hills: the road drops or climbs 60 m or more within 2 km. */
  for(let a=0;a+20<n;a+=5){
    if(e[a]==null||e[a+20]==null)continue;
    const drop=e[a]-e[a+20];
    if(Math.abs(drop)>=60&&!out.some(x=>x.sub==='valley'&&Math.abs(x.d-a*100)<4000)){
      const d=a*100+500;out.push(mk('valley','',d,{prec:true,bonus:Math.min(1.5,(Math.abs(drop)-60)/60),...at(d),r:1000,why:`${drop>0?'down':'up'} ${Math.round(Math.abs(drop))}m in 2 km`}));
      if(drop<0){const x=out[out.length-1];x.look='Up, up, up the big hill! Can our car make it to the top?';}
    }
  }
  return out;
}

/* ---------- putting it together ---------- */
/* The same place found by different sources: keep one, with the best details. */
function merge(list,fame){
  const fm=new Map();fame.forEach(x=>{const k=x.sub+'|'+norm(x.name);fm.set(k,Math.max(fm.get(k)||0,x.f));});
  list.forEach(x=>{const k=x.sub+'|'+norm(x.full);if(fm.has(k))x.fame=Math.max(x.fame,fm.get(k));});
  list.forEach(x=>{if(x.far)x.fame=Math.min(x.fame,.8);});
  list.sort((a,b)=>(b.prec-a.prec)||(b.s+b.fame-a.s-a.fame));
  const kept=[];
  for(const x of list){
    const g=grp(x),near=g==='town'?2500:g==='fun'?1500:g==='tower'?1500:g==='silo'?300:g==='treat'?300:g==='bridge'?600:1500;
    const m=kept.find(y=>{
      if(grp(y)!==g)return false;
      if(x.full&&y.full&&norm(x.full)===norm(y.full)&&Math.abs(y.d-x.d)<20000)return true;
      if(Math.abs(y.d-x.d)>=near)return false;
      return g!=='town'||!x.full||!y.full;
    });
    if(!m){kept.push(x);continue;}
    m.fame=Math.max(m.fame,x.fame);
    if(!m.full&&x.full)m.full=x.full;
    if(m.sub==='long'&&['river','canal'].includes(x.sub)&&x.full){m.look=`We're on a long bridge over the ${x.full}! Look down at the water!`;}
    if(!m.prec&&x.prec){m.d=x.d;m.prec=true;m.lat=x.lat;m.lon=x.lon;m.r=x.r;if(x.far){m.far=true;m.look=x.look;m.s=Math.min(m.s,x.s);}}
    if(m.far||x.far&&m.prec===x.prec){m.fame=Math.min(m.fame,.8);}
  }
  return kept;
}
/* Pick the best few, spread out over the drive, mixing kinds. On quiet routes this
   naturally picks smaller things, because it takes the best of what's there. */
/* Spotting games for stretches where the map has nothing worth pointing out. */
const GAMES={
  farm:[['Farm animals','barn','Farm game! Look for cows, horses or a tractor. Who can spot one first?'],['Count the cows','barn','Cow game! How many cows can you count before the next stop?']],
  wood:[['Deer watch','park','Woods game! Look carefully between the trees. Can you spot a deer?']],
  built:[['Red car hunt','star','Car game! Who can spot a red car first?'],['Find a flag','star','Flag game! Who can find a flag first?']],
  any:[['Truck wave','star','Wave game! Wave at a big truck. Will the driver wave back?'],['I spy yellow','star','I spy game! Find something yellow out your window!'],['Spot a bird','star','Bird game! Can you spot a bird flying in the sky?'],['Red car hunt','star','Car game! Who can spot a red car first?'],['Find a flag','star','Flag game! Who can find a flag first?'],['Count the cows','barn','Cow game! How many cows can you count before the next stop?']]
};
/* Pick the best few, spread out over the drive, mixing kinds. On quiet routes this
   naturally picks smaller things, because it takes the best of what's there.
   every = the parent's "at least one stop every so many meters". */
/* How long a call-out takes to say (on the slow side, so slower voices fit too), plus a breath before the next. */
const sayLen=look=>('Look out your window! '+(look||'')).split(/\s+/).length*.36+.8+2.5;
function chooseStops(cands,ix,durS,customs,adj,every,land,timeAt){
  const total=ix.total,mins=durS/60,N=Math.max(mins<8?2:Math.max(3,Math.min(12,Math.round(mins/10))),Math.floor(total/every));
  /* Keep stops apart: never closer than about 45 seconds of driving, and a bit less likely when close. */
  const gap=Math.min(every,Math.max(1500,total/(N+1)*.5)),minSep=Math.min(every*.4,Math.max(700,total/Math.max(60,durS)*45)),lo=Math.min(500,total*.03),hi=total-Math.min(400,total*.03);
  /* Every call-out must finish before the next one starts. Call-outs begin about 150 ft (46 m) before a stop,
     and the time between two comes from the route's own driving times where we have them. */
  const tAt=typeof timeAt==='function'?timeAt:(d=>d/total*durS),
    clash=(a,b)=>{const [p,q]=a.d<=b.d?[a,b]:[b,a];return tAt(Math.max(0,q.d-46))-tAt(Math.max(0,p.d-46))<sayLen(p.look);};
  let pool=cands.filter(x=>x.d>lo&&x.d<hi).map(x=>({...x,score:x.s+x.fame+(adj[grp(x)]||0)+(x.boost||0)}));
  /* House rule: if there's a Tim Hortons anywhere on the trip, leave Dunkin' off entirely. */
  const isTims=x=>x.sub==='donut'&&/tim horton/i.test(x.full),isDunkin=x=>x.sub==='donut'&&/dunkin/i.test(x.full);
  if(pool.some(isTims))pool=pool.filter(x=>!isDunkin(x));
  /* A bar for what's worth pointing out. Quiet roads get a lower bar for a few more,
     so a short drive through farm country still has something to look for. */
  const want=Math.min(N,Math.max(3,Math.ceil(mins/20))),picked=[...customs],count={},names={};
  const take=x=>{x.used=true;picked.push(x);count[grp(x)]=(count[grp(x)]||0)+1;if(x.full)names[norm(x.full)]=(names[norm(x.full)]||0)+1;};
  const value=x=>{const g=grp(x),rep=['treat','fire','train','silo'].includes(g)?3:x.score>=9?.8:1.6;return x.score-rep*(count[g]||0)-4*(names[norm(x.full)]||0);};
  for(const floor of [4,2.5]){
    for(;;){
      const n=picked.length-customs.length;
      if(n>=N||(floor<4&&n>=want))break;
      let best=null,bv=-1e9;
      for(const x of pool){
        if(x.used||x.score<floor||(floor<4&&count[grp(x)]))continue;
        let v=value(x),ok=true;
        for(const p of picked){const dd=Math.abs(p.d-x.d);if(dd<minSep||clash(p,x)){ok=false;break;}if(dd<gap)v-=1.5*(1-dd/gap);}
        if(ok&&v>=floor&&v>bv){bv=v;best=x;}
      }
      if(!best)break;
      take(best);
    }
  }
  /* The parent's rule: never more than "every" between stops (counting the start and the destination).
     Fill each long stretch with the best real thing near its middle; if there's nothing, a spotting game. */
  let games=0;
  for(let guard=0;guard<400;guard++){
    const marks=[0,...picked.map(p=>p.d).sort((a,b)=>a-b),total];
    let a=-1;for(let i=0;i+1<marks.length;i++)if(marks[i+1]-marks[i]>every+1){a=i;break;}
    if(a<0)break;
    /* Add as few as needed: the next one goes where evenly spaced stops would put it, give or take. */
    const s0=marks[a],s1=marks[a+1],L=s1-s0,need=Math.ceil(L/every)-1,ideal=s0+L/(need+1),sep=Math.min(minSep,every*.3);
    /* Small real places beat yet another game once a few games are on the list. */
    const bar=games>=3?1:2.5;
    let best=null,bv=-1e9;
    for(const x of pool){
      if(x.used||x.score<bar||x.d<=s0+sep||x.d>s0+every||x.d>=s1-sep||picked.some(p=>clash(p,x)))continue;
      const v=value(x)+3*(1-Math.min(1,Math.abs(x.d-ideal)/(every/2)));
      if(v>bv){bv=v;best=x;}
    }
    if(best){take(best);continue;}
    /* Nothing real here: a spotting game, suited to what's outside. */
    const k=Math.min(land.length-1,Math.max(0,Math.round(ideal/100))),kind=land[k]&&land[k].kind,list=GAMES[kind==='farm'?'farm':kind==='wood'?'wood':kind==='built'?'built':'any'];
    const recent=picked.filter(p=>p.sub==='game').sort((x,y)=>Math.abs(x.d-ideal)-Math.abs(y.d-ideal)).slice(0,3).map(p=>p.n);
    const opts=list.concat(GAMES.any).filter(g=>!recent.includes(g[0]));
    const gm=opts.length?opts[games%opts.length]:GAMES.any[games%GAMES.any.length],q=pointAt(ix.c,ix.cum,ideal);games++;
    const g=mk('game',gm[0],ideal,{prec:true,lat:q[0],lon:q[1],r:300,why:'spotting game'});g.k=gm[1];g.look=gm[2];g.full='';g.used=true;picked.push(g);
  }
  const ideas=pool.filter(x=>!x.used&&x.score>=1.5).sort((a,b)=>b.score-a.score).slice(0,15);
  return {picked:picked.sort((a,b)=>a.d-b.d),ideas:ideas.sort((a,b)=>a.d-b.d),pool};
}
const asStop=x=>({n:str(x.n,40)||str(x.full,40)||'Stop',full:str(x.full,80),k:x.k,m:x.d/MI,look:str(x.look,160),w:x.w||.5,c:!!x.c,lat:x.lat,lon:x.lon,r:x.r||300,sub:x.sub});

/* Runs every source at once and calls onUpdate as results come in.
   opts: customs (parent's saved spots on this route), adj (per-kind likes), nick(x) → saved nickname. */
async function findStops(ix,durS,opts={}){
  const customs=opts.customs||[],adj=opts.adj||{},onUpdate=opts.onUpdate||(()=>{}),acc={};
  /* At least one stop every so many miles (the parent sets it; 1 to 20, normally 5). */
  const everyM=()=>{const v=typeof opts.every==='function'?opts.every():opts.every;return (fin(v,1,20)?v:5)*MI;};
  const st={tiles:'…',details:'…',wiki:'…',states:'…',elev:'…'};
  let tileList=[],detail={out:[],lights:[]},wiki={out:[],fame:[]},states=[],fame=new Map(),land=[],elev=null;
  let tilesData=null;
  const run=()=>{
    const list=[...tileList,...sceneryCands(ix,land,elev),...detail.out,...wiki.out,...states].map(x=>({...x}));
    /* Stoplights at a named crossroads make it a "corner". */
    for(const l of detail.lights){
      const town=list.find(x=>(x.sub==='hamlet'||/\bcorners?$/i.test(x.full))&&Math.abs(x.d-l.d)<300&&nearest(ix,x.lat,x.lon,400).off<=300);
      if(town&&!list.some(x=>x.sub==='corner'&&Math.abs(x.d-l.d)<400))list.push(mk('corner',town.full,l.d,{prec:true,lat:l.lat,lon:l.lon,r:200,why:'stoplight at '+town.full}));
      const cn=list.find(x=>x.sub==='corner'&&Math.abs(x.d-l.d)<400);if(cn&&!cn.lit){cn.lit=true;cn.s+=3;cn.d=l.d;cn.why+=', stoplight';cn.look=`Here comes ${cn.full}! Watch the traffic light. Is it red or green?`;}
    }
    /* The first crossroads with a stoplight gets the fun name. */
    /* A flat valley with a town in it is the town, not open fields. */
    for(let i=list.length-1;i>=0;i--){const f=list[i];if(f.sub==='flats'&&list.some(t=>['town','city','village'].includes(t.sub)&&Math.abs(t.d-f.d)<f.len/2+300&&t.why&&parseFloat(t.why)<=700))list.splice(i,1);}
    list.forEach(x=>{if(opts.nick){const n=opts.nick(x);if(n){x.n=n.t;x.boost=2;if(n.look)x.look=n.look;}}});
    const {picked,ideas,pool}=chooseStops(merge(list,wiki.fame),ix,durS,customs,adj,everyM(),land,opts.timeAt);
    /* The first crossroads with a stoplight on the list gets the fun name. */
    const lit=picked.find(x=>x.sub==='corner'&&x.lit&&!x.boost);if(lit)lit.n='Crazy Corner';
    return {stops:picked.map(asStop),ideas:ideas.map(asStop),lights:detail.lights.map(l=>l.d/MI),status:{...st},pool,acc};
  };
  const push=()=>{try{onUpdate(run());}catch(e){}};
  const T=tileSource(ix,acc).then(async t=>{
    tilesData=t;land=landAlong(ix,t);acc.land=land;
    const names=[...new Set([...t.ww,...t.ws].filter(x=>x.name).map(x=>x.name))];
    try{fame=await waterFame(names);}catch(e){}
    tileList=tileCands(ix,t,fame);st.tiles='ok';push();
  }).catch(e=>{st.tiles='failed';});
  const D=detailSource(ix,acc).then(r=>{detail=r;st.details='ok';push();}).catch(()=>{st.details='failed';});
  const W=wikiCands(ix,acc).then(r=>{wiki=r;st.wiki='ok';push();}).catch(()=>{st.wiki='failed';});
  /* State lines: from the map tiles when they loaded (no lookups unless we cross a border), otherwise the old way. */
  const S=T.then(()=>tilesData?stateLinesFromTiles(ix,tilesData):stateLines(ix)).then(r=>{states=r;st.states='ok';if(r.length)push();}).catch(()=>{st.states='failed';});
  const E=elevAlong(ix,acc).then(r=>{elev=r;acc.elevArr=r;st.elev='ok';if(land.length)push();}).catch(()=>{st.elev='failed';});
  await Promise.all([T,D,W,S,E]);
  const res=run();
  /* Lets the app re-pick with a new spacing without asking the map services again. */
  res.repick=()=>run();
  res.failed=st.tiles==='failed'&&st.details==='failed'&&st.wiki==='failed';
  res.partial=!res.failed&&(st.tiles==='failed'||st.details==='failed');
  return res;
}
return {findStops,SPOT,GROUP,roughPoint};
})();
