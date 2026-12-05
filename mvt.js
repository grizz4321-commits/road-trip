'use strict';
/* Reads free OpenStreetMap vector map tiles (Mapbox Vector Tile format) from OpenFreeMap.
   The tiles come from a fast cache, so they are far more reliable than live map queries.
   Everything read here is outside data: sizes are capped and every number is checked. */
const MVT=(()=>{
  const HOST='https://tiles.openfreemap.org/';
  const td=new TextDecoder('utf-8');

  /* A tiny protocol-buffer reader with bounds checks. */
  function Reader(buf){this.b=buf;this.p=0;this.end=buf.length;}
  Reader.prototype.varint=function(){
    let v=0,mul=1,b;
    for(let i=0;i<10;i++){
      if(this.p>=this.end)throw new Error('pbf');
      b=this.b[this.p++];v+=(b&0x7f)*mul;mul*=128;
      if(b<0x80)return v;
    }
    throw new Error('pbf');
  };
  Reader.prototype.svarint=function(){const v=this.varint();return v%2===1?(v+1)/-2:v/2;};
  Reader.prototype.sub=function(){const n=this.varint();if(n<0||this.p+n>this.end)throw new Error('pbf');const r=new Reader(this.b.subarray(this.p,this.p+n));this.p+=n;return r;};
  Reader.prototype.string=function(){const r=this.sub();return td.decode(r.b);};
  Reader.prototype.skip=function(wt){
    if(wt===0)this.varint();
    else if(wt===1)this.p+=8;
    else if(wt===2){const n=this.varint();this.p+=n;}
    else if(wt===5)this.p+=4;
    else throw new Error('pbf');
    if(this.p>this.end)throw new Error('pbf');
  };
  Reader.prototype.packed=function(){const r=this.sub(),out=[];while(r.p<r.end&&out.length<200000)out.push(r.varint());return out;};

  function value(r){
    let v=null;
    while(r.p<r.end){
      const tag=r.varint(),f=tag>>3,wt=tag&7;
      if(f===1&&wt===2)v=r.string();
      else if(f===2&&wt===5){if(r.p+4>r.end)throw new Error('pbf');v=new DataView(r.b.buffer,r.b.byteOffset+r.p,4).getFloat32(0,true);r.p+=4;}
      else if(f===3&&wt===1){if(r.p+8>r.end)throw new Error('pbf');v=new DataView(r.b.buffer,r.b.byteOffset+r.p,8).getFloat64(0,true);r.p+=8;}
      else if((f===4||f===5)&&wt===0)v=r.varint();
      else if(f===6&&wt===0)v=r.svarint();
      else if(f===7&&wt===0)v=!!r.varint();
      else r.skip(wt);
    }
    return v;
  }

  /* Turns drawing commands into lists of points in tile units. */
  function geometry(cmds,type){
    const parts=[];let x=0,y=0,cur=null,i=0;
    while(i<cmds.length){
      const c=cmds[i++],id=c&7,n=c>>3;
      if(id===1||id===2){
        for(let k=0;k<n&&i+1<cmds.length;k++){
          const dx=cmds[i++],dy=cmds[i++];
          x+=dx%2===1?(dx+1)/-2:dx/2;y+=dy%2===1?(dy+1)/-2:dy/2;
          if(id===1||!cur){cur=[];parts.push(cur);}
          if(cur.length<20000)cur.push([x,y]);
        }
      }else if(id===7){if(cur&&cur.length)cur.push(cur[0]);}
      else break;
      if(parts.length>5000)break;
    }
    return type===1?parts.flat().map(p=>[p]):parts;
  }

  /* Decodes the layers we ask for. Returns {layer:[{t:type,p:props,g:[[ [x,y],… ],…],e:extent}]} */
  function decode(buf,want){
    const r=new Reader(buf),out={};
    while(r.p<r.end){
      const tag=r.varint(),f=tag>>3,wt=tag&7;
      if(f!==3||wt!==2){r.skip(wt);continue;}
      const L=r.sub();let name='',ext=4096;const keys=[],vals=[],feats=[];
      while(L.p<L.end){
        const t=L.varint(),lf=t>>3,lw=t&7;
        if(lf===1&&lw===2)name=L.string();
        else if(lf===2&&lw===2)feats.push(L.sub());
        else if(lf===3&&lw===2)keys.push(L.string());
        else if(lf===4&&lw===2)vals.push(value(L.sub()));
        else if(lf===5&&lw===0)ext=L.varint()||4096;
        else L.skip(lw);
      }
      if(!want.has(name))continue;
      const list=out[name]||(out[name]=[]);
      for(const F of feats.slice(0,20000)){
        let type=0,tags=[],cmds=[];
        while(F.p<F.end){
          const t=F.varint(),ff=t>>3,fw=t&7;
          if(ff===2&&fw===2)tags=F.packed();
          else if(ff===3&&fw===0)type=F.varint();
          else if(ff===4&&fw===2)cmds=F.packed();
          else F.skip(fw);
        }
        const p={};
        for(let k=0;k+1<tags.length;k+=2){const key=keys[tags[k]],v=vals[tags[k+1]];if(typeof key==='string'&&v!=null)p[key]=v;}
        if(type<1||type>3)continue;
        list.push({t:type,p,g:geometry(cmds,type),e:ext});
      }
    }
    return out;
  }

  /* Tile math (Web Mercator). */
  const n2=z=>2**z;
  const lon2x=(lon,z)=>(lon+180)/360*n2(z);
  const lat2y=(lat,z)=>{const r=lat*Math.PI/180;return (1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n2(z);};
  const x2lon=(x,z)=>x/n2(z)*360-180;
  const y2lat=(y,z)=>{const k=Math.PI*(1-2*y/n2(z));return Math.atan(Math.sinh(k))*180/Math.PI;};
  /* Converts a feature's tile-unit points to [lat,lon]. */
  const toLL=(z,x,y,e)=>q=>[y2lat(y+q[1]/e,z),x2lon(x+q[0]/e,z)];

  /* Which tiles at zoom z come within m meters of the route? */
  function tilesNear(c,cum,z,m,cap){
    const set=new Map(),L=cum[cum.length-1],step=Math.max(50,m/2);
    let j=0;
    for(let d=0;d<=L+step;d+=step){
      const dd=Math.min(d,L);while(j<cum.length-2&&cum[j+1]<dd)j++;
      const u=(dd-cum[j])/((cum[j+1]-cum[j])||1),lat=c[j][0]+(c[j+1][0]-c[j][0])*u,lon=c[j][1]+(c[j+1][1]-c[j][1])*u;
      const dLat=m/110540,dLon=m/(111320*Math.cos(lat*Math.PI/180));
      const x0=Math.floor(lon2x(lon-dLon,z)),x1=Math.floor(lon2x(lon+dLon,z)),y0=Math.floor(lat2y(lat+dLat,z)),y1=Math.floor(lat2y(lat-dLat,z));
      for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=z+'/'+x+'/'+y;if(!set.has(k))set.set(k,{z,x,y,d:dd});}
      if(set.size>cap)break;
    }
    return [...set.values()];
  }

  let tpl=null;
  async function template(){
    if(tpl)return tpl;
    const j=await getJSON(HOST+'planet',{},12000);
    const t=j&&Array.isArray(j.tiles)&&j.tiles[0];
    /* Only accept tile addresses on the same host, in the shape we expect. */
    if(typeof t!=='string'||!t.startsWith(HOST)||!/^https:\/\/tiles\.openfreemap\.org\/[A-Za-z0-9_\/.-]+\{z\}\/\{x\}\/\{y\}\.pbf$/.test(t))throw new Error('tiles');
    return tpl=t;
  }
  async function bytes(url,ms){
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),ms);
    try{
      const r=await fetch(url,{signal:ac.signal,credentials:'omit',referrerPolicy:'strict-origin-when-cross-origin',redirect:'error'});
      if(r.status===204||r.status===404)return new Uint8Array(0);
      if(!r.ok)throw new Error('HTTP '+r.status);
      const len=+r.headers.get('content-length');if(len>4e6)throw new Error('too big');
      let b=new Uint8Array(await r.arrayBuffer());
      if(b.length>8e6)throw new Error('too big');
      if(b.length>2&&b[0]===0x1f&&b[1]===0x8b&&typeof DecompressionStream==='function'){
        const s=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
        b=new Uint8Array(await new Response(s).arrayBuffer());
      }
      return b;
    }finally{clearTimeout(tm);}
  }
  /* Fetches tiles a few at a time, with one retry each. Calls each(tile,layers) as they arrive. */
  async function fetchTiles(tiles,want,each,{par=8,ms=15000}={}){
    const t=await template();let i=0,ok=0,bad=0;
    const W=new Set(want);
    async function worker(){
      while(i<tiles.length){
        const tl=tiles[i++],url=t.replace('{z}',tl.z).replace('{x}',tl.x).replace('{y}',tl.y);
        let b=null;
        for(let a=0;a<2&&!b;a++){try{b=await bytes(url,ms);}catch(e){if(a===0)await new Promise(r=>setTimeout(r,600));}}
        if(!b){bad++;continue;}
        try{each(tl,decode(b,W));ok++;}catch(e){bad++;}
      }
    }
    await Promise.all(Array.from({length:Math.min(par,tiles.length)},worker));
    return {ok,bad};
  }
  return {decode,tilesNear,fetchTiles,toLL,lon2x,lat2y};
})();
