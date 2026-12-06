'use strict';
/* Temporary developer page: runs the landmark finder on a route given in the address (#from=…&to=…)
   and prints what it found and why. Holds no places of its own. */
(async()=>{
  const out=document.getElementById('out'),lines=[];
  const log=s=>{lines.push(s);out.textContent=lines.join('\n');};
  const h=new URLSearchParams(location.hash.slice(1)),t0=Date.now(),sec=()=>((Date.now()-t0)/1000).toFixed(1)+'s';
  const geo=async q=>{
    const m=/^(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)$/.exec(q);if(m)return [+m[1],+m[3]];
    const r=await getJSON('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q='+encodeURIComponent(q),{},15000);
    if(!Array.isArray(r)||!r[0])throw new Error('not found: '+q);return [+r[0].lat,+r[0].lon];
  };
  try{
    const a=await geo(h.get('from')||'');await new Promise(r=>setTimeout(r,1100));const b=await geo(h.get('to')||'');
    const ll=p=>p[1].toFixed(6)+','+p[0].toFixed(6);
    const r=await getJSON(`https://router.project-osrm.org/route/v1/driving/${ll(a)};${ll(b)}?overview=full&geometries=geojson`,{},25000);
    const rt=r.routes[0],c=rt.geometry.coordinates.map(q=>[q[1],q[0]]),cum=cumOf(c),ix=routeIndex(c,cum);
    log(`Route ${(ix.total/MI).toFixed(1)} mi, ${Math.round(rt.duration/60)} min, ${c.length} pts`);
    const res=await Finder.findStops(ix,rt.duration,{every:+(h.get('every')||5),onUpdate:u=>log(`[${sec()}] update: ${u.stops.length} stops; ${JSON.stringify(u.status)}`)});
    log(`[${sec()}] done. ${JSON.stringify(res.status)} acc=${JSON.stringify({tiles:res.acc.tiles&&res.acc.tiles.stat,details:res.acc.details,wiki:res.acc.wiki,elev:res.acc.elev})}`);
    if(res.acc.elevArr){const E=res.acc.elevArr,L=res.acc.land||[];let row='';for(let k=0;k<E.length;k+=8){row+=`${(k/16.09).toFixed(1)}:${E[k]==null?'?':Math.round(E[k])}${L[k]?(L[k].kind[0]||'-')+L[k].nb:''} `;}log('ELEV every 0.5mi (m + land f/w/g/b/-): '+row);}
    log('\nPICKED:');res.stops.forEach(s=>log(`  mi ${s.m.toFixed(1).padStart(5)}  ${s.sub.padEnd(10)} ${s.n}  (${s.full})  "${s.look}"`));
    log('\nIDEAS:');res.ideas.forEach(s=>log(`  mi ${s.m.toFixed(1).padStart(5)}  ${s.sub.padEnd(10)} ${s.n}  (${s.full})`));
    log(`\nSTOPLIGHTS (${res.lights.length}): `+res.lights.map(m=>m.toFixed(1)).join(', '));
    log('\nALL CANDIDATES (after merge):');
    res.pool.sort((x,y)=>x.d-y.d).forEach(x=>log(`  mi ${(x.d/MI).toFixed(1).padStart(5)} ${x.score.toFixed(1).padStart(5)} ${x.used?'*':' '} ${x.sub.padEnd(10)} ${x.n} | ${x.full} | ${x.why||''}`));
    const T=res.acc.tiles;
    if(T){
      log('\nWATERWAY CROSSINGS (raw):');T.ww.sort((x,y)=>x.d-y.d).forEach(x=>log(`  mi ${(x.d/MI).toFixed(2)} ${x.cls} ${x.name}${x.culvert?' (culvert)':''}`));
      log('BORDER CROSSINGS (raw): '+T.bnd.map(b=>(b.d/MI).toFixed(2)+'(L'+b.lv+')').join(' '));
      log('RIVER BESIDE ROAD (raw, by name): '+[...new Set(T.ws.map(x=>x.name))].map(n=>{const a=T.ws.filter(x=>x.name===n);return `${n||'?'} ${(Math.min(...a.map(x=>x.d))/MI).toFixed(1)}-${(Math.max(...a.map(x=>x.d))/MI).toFixed(1)}mi min ${Math.round(Math.min(...a.map(x=>x.off)))}m`;}).join('; '));
      log('\nWATER AREA EDGES: '+T.wp.sort((x,y)=>x.d-y.d).map(x=>(x.d/MI).toFixed(2)+x.cls[0]).join(' '));
      log('BRIDGES: '+T.br.sort((x,y)=>x.d0-y.d0).map(x=>(x.d0/MI).toFixed(2)+'+'+Math.round(x.d1-x.d0)+'m').join(' '));
      log('PLACES within 1km: '+[...T.place.values()].map(p=>({p,n:nearest(ix,p.lat,p.lon,1200)})).filter(x=>x.n.off<=1000).sort((x,y)=>x.n.d-y.n.d).map(({p,n})=>`${(n.d/MI).toFixed(1)} ${p.name}(${p.cls},${Math.round(n.off)}m)`).join(', '));
    }
  }catch(e){log('ERROR '+(e&&e.stack||e));}
})();
