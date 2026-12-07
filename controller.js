(() => {
  const FP = 65536, TAU = 4096;
  let W = 128, H = 128, fields = [], objectives = [], assignments = new Map();
  const tile = v => Math.max(0, Math.min(127, Math.floor(v / FP)));
  function pass(h, i) {
    const cls = h.map.terrain[i];
    return (h.rules.terrainSpeed[cls] || 0) > 0;
  }
  function buildField(h, obj) {
    const n = W * H, dist = new Int32Array(n); dist.fill(0x3fffffff);
    const prev = new Int32Array(n); prev.fill(-1);
    const sx = tile(obj.x), sy = tile(obj.y), start = sy * W + sx;
    if (!pass(h, start)) {
      let best = -1, bd = 1e9;
      for (let i=0;i<n;i++) if (pass(h,i)) { const d=Math.abs(i%W-sx)+Math.abs((i/W|0)-sy); if(d<bd){bd=d;best=i;} }
      if(best>=0) { dist[best]=0; const q=[best]; for(let qi=0;qi<q.length;qi++){ const u=q[qi],x=u%W,y=u/W|0; for(const v of [x?u-1:-1,x+1<W?u+1:-1,y?u-W:-1,y+1<H?u+W:-1]) if(v>=0&&pass(h,v)&&dist[v]>dist[u]+1){dist[v]=dist[u]+1;prev[v]=u;q.push(v);} } }
      return {dist,prev};
    }
    dist[start]=0; const q=[start];
    for(let qi=0;qi<q.length;qi++) { const u=q[qi],x=u%W,y=u/W|0; for(const v of [x?u-1:-1,x+1<W?u+1:-1,y?u-W:-1,y+1<H?u+W:-1]) if(v>=0&&pass(h,v)&&dist[v]===0x3fffffff){dist[v]=dist[u]+1;prev[v]=u;q.push(v);} }
    return {dist,prev};
  }
  function angleTo(x,y,tx,ty){ let a=Math.round(Math.atan2(ty-y,tx-x)*TAU/(2*Math.PI)); return (a+TAU)%TAU; }
  function delta(a,b){ let d=(b-a+TAU)%TAU; return d>TAU/2?d-TAU:d; }
  globalThis.controller = {
    draft(h){ return ["mbt","apc","apc","scout"]; },
    hello(h){ globalThis._rules=h.rules; W=h.map.width;H=h.map.height; objectives=h.objectives; fields=objectives.map(o=>buildField(h,o)); assignments=new Map(h.units.map((u,i)=>[u.id, objectives.map((q,j)=>j).sort((a,b)=>(objectives[b].weight||1)-(objectives[a].weight||1))[i%objectives.length]])); },
    tick(o){
      const alive=o.units.filter(u=>u.alive), enemies=o.contacts||[];
      const assigned=alive.map(u=>[u, assignments.get(u.id) ?? 0]);
      return {units:assigned.map(([u,j])=>{
        let target=objectives[j], tx=target.x,ty=target.y;
        const contact=enemies.sort((a,b)=>{const da=(a.x-u.x)**2+(a.y-u.y)**2,db=(b.x-u.x)**2+(b.y-u.y)**2;return da-db;})[0];
        let order={id:u.id,throttle:0,steer:0};
        if(contact){order.aimAt=[contact.x,contact.y]; const d=Math.hypot(contact.x-u.x,contact.y-u.y); if(d<=((globalThis._rules?.units?.[u.kind]?.gun?.maxRange)||30*FP) && u.reload===0 && u.ammo!==0) order.fire=true;}
        const x=tile(u.x),y=tile(u.y),cur=y*W+x, f=fields[j];
        let next=f.prev[cur];
        if(next>=0){tx=(next%W)*FP+FP/2;ty=((next/W|0))*FP+FP/2;}
        const want=angleTo(u.x,u.y,tx,ty), err=delta(u.heading,want);
        order.steer=Math.max(-65536,Math.min(65536,err*80));
        const d=Math.hypot(tx-u.x,ty-u.y);
        order.throttle=Math.hypot(target.x-u.x,target.y-u.y)<(target.radius||FP)*0.65?0:(Math.abs(err)>700?26000:65536);
        return order;
      })};
    }
  };
})();
