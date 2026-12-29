// Schematics are unfolded for readability. Positions are not propagation times.
(() => {
  const el = id => document.getElementById(id);
  const put = (id, value) => { const node=el(id); if(node.textContent!==value) node.textContent=value; };
  const press = (id, active) => {
    el(id).setAttribute('aria-pressed',String(active));
    el(id).classList.toggle('on',active);
  };
  const click = (id, fn) => el(id).addEventListener('click',fn);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // One clock per visible figure. Pausing doesn't disable manual adjustments.
  function clock(name, frame, reset) {
    const lab=el(name+'-lab'), details=lab.closest('details');
    let visible=false, playing=!motion.matches, time=0, last=null, request=0;
    function sync() {
      cancelAnimationFrame(request); last=null;
      put(name+'-play',playing?'Pause':'Play');
      if(visible && !document.hidden && (!details || details.open) && playing)
        request=requestAnimationFrame(tick);
    }
    function tick(now) {
      if(last===null || now-last>=32) {
        const dt=last===null?0:Math.min(.08,(now-last)/1000);
        time+=dt; last=now; frame(time,dt);
      }
      request=requestAnimationFrame(tick);
    }
    function play(on) { playing=on; sync(); }
    click(name+'-play',()=>play(!playing));
    click(name+'-reset',()=>{time=0;reset();play(!motion.matches);frame(0,0)});
    motion.addEventListener('change',()=>play(!motion.matches));
    document.addEventListener('visibilitychange',sync);
    if(details) details.addEventListener('toggle',sync);
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(lab);
    sync(); frame(0,0);
    return {play, refresh:()=>frame(time,0)};
  }
  window.opticsClock=clock;
  function move(id,path,f) {
    const marker=el(id), route=el(path);
    marker.setAttribute('visibility',f>=0 && f<=1?'visible':'hidden');
    if(f<0 || f>1) return;
    const p=route.getPointAtLength(f*route.getTotalLength());
    marker.setAttribute('transform','translate('+p.x+' '+p.y+')');
  }
  function trace(ctx,points,color,width=4) {
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  const axes='#a8bfd7', blue='#79c7ff', mint='#6ee4bf';
  const actions={};
  if(el('tl-lab')){
  const c=el('tl-canvas').getContext('2d'), delay=el('tl-delay');
  let ent=true,bell=true,real=false,scan=null;
  const overlap=t=>Math.exp(-.5*(t/65)**2);
  const coincidence=t=>1-.94*overlap(t);
  function chart() {
    const t=+delay.value, x=390+1.45*t;
    el('carriage').setAttribute('transform','translate('+t*.14+' 0)');
    el('wp1').setAttribute('transform','rotate('+(ent?22.5:0)+')');
    el('wp12').setAttribute('transform','rotate('+(bell?22.5:0)+')');
    put('tl-delay-val',t+' fs');put('tl-tele-hom',(100*overlap(t)).toFixed(1)+'%');
    put('tl-tele-state',ent?'(|HH⟩ + |VV⟩)/√2':'|HH⟩');
    put('tl-tele-meas',bell?'Bell basis':'Product basis');
    put('tl-tele-rank',real?'10 vs 9':'16 vs 16');
    put('tl-scan',scan===null?'Scan delay':'Stop scan');
    c.clearRect(0,0,720,360);c.font='24px Arial';c.textAlign='right';
    for(const n of [0,.5,1]){
      const y=270-230*n;c.fillStyle=axes;c.fillText(n.toFixed(1),76,y+8);
      trace(c,[[100,y],[680,y]],'#37506b',2);
    }
    c.textAlign='center';
    for(const v of [-200,-100,0,100,200]) c.fillText(v,390+v*1.45,305);
    c.fillText('Delay (fs)',390,345);
    c.setLineDash([7,7]);trace(c,[[390,20],[390,270]],axes,2);c.setLineDash([]);
    if(ent && bell) {
      trace(c,Array.from({length:401},(_,i)=>[100+i*1.45,270-230*coincidence(i-200)]),blue,5);
      const y=270-230*coincidence(t);
      trace(c,[[x,y],[x,270]],mint,3);
      c.fillStyle=mint;c.beginPath();c.arc(x,y,10,0,2*Math.PI);c.fill();
      put('tl-result','Relative rate  '+coincidence(t).toFixed(3)+'  ·  '+t+' fs');
    } else {
      c.fillStyle='#f0f6ff';c.fillText('Select entangled input and',390,120);
      c.fillText('Bell projection for the dip.',390,172);
      put('tl-result','Outside the alignment model');
    }
  }
  function tlFrame(t) {
    if(scan!==null) {
      scan=Math.min(6,scan+(t-prev));delay.value=2*Math.round(-100+200*scan/6);
      if(scan>=6)scan=null;
      chart();
    }
    prev=t;
    // Same source time, fixed perpendicular input axes, variable upper-arm transit.
    const phase=(t+1.35)%2.65;
    const carriage=(Math.hypot(79,79)+84+delay.value*.14)/el('route-a').getTotalLength();
    const adjusted=phase<=.72?carriage*phase/.72:
      carriage+(1-carriage)*(phase-.72)/(1.08+delay.value*.0028);
    move('pulse-a','route-a',adjusted);
    move('pulse-b','route-b',phase/1.8);
  }
  let prev=0;
  function tlUI(){
    for(const [key,val] of Object.entries({'wp1-prod':!ent,'wp1-ent':ent,'wp12-prod':!bell,'wp12-ent':bell,'sec-complex':!real,'sec-real':real}))
      press('tl-'+key,val);
    chart();
  }
  tlUI();
  const tl=clock('tl',tlFrame,()=>{ent=bell=true;real=false;delay.value=0;scan=null;tlUI()});
  for(const [key,set] of Object.entries({'wp1-prod':()=>ent=false,'wp1-ent':()=>ent=true,'wp12-prod':()=>bell=false,'wp12-ent':()=>bell=true,'sec-complex':()=>real=false,'sec-real':()=>real=true}))
    click('tl-'+key,()=>{set();tlUI()});
  function setDelay(v){delay.value=v;scan=null;chart();tl.refresh()}
  delay.oninput=()=>setDelay(delay.value);
  click('tl-scan',()=>{
    if(scan!==null){scan=null;chart();return}
    ent=bell=true;scan=0;tlUI();tl.refresh();tl.play(true);
  });
  Object.assign(actions,{source:()=>{ent=!ent;tlUI()},measurement:()=>{bell=!bell;tlUI()},zero:()=>setDelay(0)});
  }
  if(el('hoi-lab')){
  const paths=[...'abcd'];
  // Shared transverse wavevectors, phase convention and fixed four-field normalization.
  function intensity(mask,phi,x,parallel=true) {
    let re=0,im=0;
    for(let i=0;i<4;i++){
      if(!(mask & (1<<i)) || (i===3 && !parallel))continue;
      const angle=phi[i]+(2*i-3)*8*x;
      re+=Math.cos(angle);im+=Math.sin(angle);
    }
    return (re*re+im*im+Number(!parallel && !!(mask&8)))*Math.exp(-2*x*x)/16;
  }
  function phases(prefix){
    return paths.map(k=>{
      const input=el(prefix+'-'+k),value=+input.value*Math.PI/180;
      put(prefix+'-'+k+'-val',value.toFixed(2)+' rad');
      input.setAttribute('aria-valuetext',value.toFixed(2)+' radians');
      return value;
    });
  }
  window.fourRail={intensity,phases,paths};
  const h=el('hoi-canvas').getContext('2d');
  const slider=k=>el('hoi-phase-'+k);
  let mask=15, aligned=true, sweep=null;
  // Pairwise reconstruction uses only empty, single and pair frames.
  function reconstruct(bits, read){
    const n=bits.length;
    let total=(n-1)*(n-2)/2*read(0);
    bits.forEach((bit,i)=>{
      total-=(n-2)*read(bit);
      for(let j=0;j<i;j++)total+=read(bit|bits[j]);
    });
    return total;
  }
  function compare(){
    const keys=el('target').value.toLowerCase().split('');
    const bits=keys.map(k=>1<<paths.indexOf(k));
    const selected=bits.reduce((sum,b)=>sum|b,0);
    const p=phases('hoi-phase'),test=p.slice(),shift=+el('offset').value/100;
    test[paths.indexOf(keys[0])]+=shift;
    put('offset-label',shift.toFixed(2)+' rad');
    const curves=['','',''];
    let peak=0;
    for(let i=0;i<=500;i++){
      const x=i/250-1;
      const predicted=reconstruct(bits,m=>intensity(m,p,x,aligned));
      const direct=intensity(selected,test,x,aligned);
      const residual=direct-predicted;
      peak=Math.max(peak,Math.abs(residual));
      [160-direct*139,160-predicted*139,243-residual*84].forEach((y,j)=>{
        curves[j]+=(i?'L':'M')+(47+615*i/500).toFixed(2)+' '+y.toFixed(2);
      });
    }
    ['direct','estimate','difference'].forEach((k,i)=>el(k).setAttribute('d',curves[i]));
    put('metric','Maximum absolute residual for '+el('target').value+' = '+peak.toFixed(4)+' on the normalized intensity scale. The dashed prediction overlaps the simulated profile at zero shift.');
  }
  el('target').onchange=el('offset').oninput=compare;
  click('clear-shift',()=>{el('offset').value=0;compare()});
  function camera(){
    compare();
    const phi=phases('hoi-phase');
    const active=paths.filter((k,i)=>mask&(1<<i)).join('').toUpperCase();
    const coherent=aligned?active:active.replace('D','');
    const pairs=[];
    for(let i=0;i<coherent.length;i++)for(let j=i+1;j<coherent.length;j++)pairs.push(coherent[i]+coherent[j]);
    put('hoi-paths',active||'Dark');put('hoi-pairs',String(pairs.length));
    put('hoi-centre',intensity(mask,phi,0,aligned).toFixed(3));
    put('hoi-pol',aligned?'Parallel':'D orthogonal');
    put('hoi-result',pairs.join(' · ')||(mask?'No interference':'All shutters closed'));
    put('hoi-scan',sweep===null?'Sweep phase A':'Stop sweep');
    paths.forEach((k,i)=>el('dial-'+k).setAttribute('transform','rotate('+slider(k).value+' '+(121+i*94)+' 188)'));
    h.clearRect(0,0,720,360);
    const pts=[];
    for(let i=0;i<720;i+=2){
      const value=intensity(mask,phi,(i-360)/360,aligned),l=Math.sqrt(value);
      h.fillStyle='rgb('+Math.round(12+210*l)+','+Math.round(28+220*l)+','+Math.round(51+204*l)+')';
      h.fillRect(i,10,2,153);pts.push([i,320-132*value]);
    }
    trace(h,[[0,320],[720,320]],axes,2);trace(h,pts,blue);
    h.textAlign='center';h.fillStyle=axes;h.font='23px Arial';h.fillText('Transverse position',360,352);
  }
  function hoiUI(){
    paths.forEach((k,i)=>{
      const on=!!(mask&(1<<i));
      el('out-'+k).style.opacity=on?1:.09;
      el('bus-'+k).style.opacity=mask&((2<<i)-1)?1:.09;
      el('gate-'+k).style.opacity=on?1:.4;
      el('gate-'+k).setAttribute('aria-pressed',String(on));
      press('hoi-shut-'+k,on);
    });
    press('hoi-fix-toggle',aligned);put('hoi-fix-toggle',aligned?'D parallel to A–C':'D orthogonal to A–C');
    camera();
  }
  function hoiFrame(t,dt){
    if(sweep!==null){
      sweep=Math.min(6,sweep+dt);slider('a').value=Math.round(-180+60*sweep);
      if(sweep>=6)sweep=null;
      camera();
    }
    const distance=((t+.89)%2.7)*250;
    paths.forEach((k,i)=>{
      const route='track-'+k;
      const f=distance/el(route).getTotalLength();
      move('spot-'+k,route,(mask&(1<<i))||distance<169+94*i?f:-1);
    });
  }
  hoiUI();
  const hoi=clock('hoi',hoiFrame,()=>{mask=15;aligned=true;el("offset").value=0;el("target").value="ABCD";paths.forEach(k=>slider(k).value=0);sweep=null;hoiUI()});
  paths.forEach((k,i)=>{
    click('hoi-shut-'+k,()=>{mask^=1<<i;hoiUI();hoi.refresh()});
    slider(k).oninput=()=>{sweep=null;camera()};
    actions['angle-'+k]=()=>{const v=+slider(k).value+45;slider(k).value=v>180?v-360:v;slider(k).oninput()};
  });
  click('hoi-fix-toggle',()=>{aligned=!aligned;hoiUI()});
  click('hoi-scan',()=>{
    if(sweep!==null){sweep=null;camera();return}
    sweep=0;hoi.refresh();hoi.play(true);
  });
  }
  for(const node of document.querySelectorAll('[data-action]')){
    const key=node.dataset.action;
    node.onclick=actions[key]||(()=>el('hoi-shut-'+key.slice(-1)).click());
    node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();node.onclick()}};
  }
})();
