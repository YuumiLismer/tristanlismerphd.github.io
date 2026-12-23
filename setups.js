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
  const h=el('hoi-canvas').getContext('2d'), A=el('hoi-slide-a'), B=el('hoi-slide-b');
  let open=[true,true,true], aligned=true, sweep=null;
  function phase(deg,lambda) {
    const r=deg*Math.PI/180,n=lambda===633?1.5151:1.511;
    return 2*Math.PI*1e6/lambda*(Math.sqrt(n*n-Math.sin(r)**2)-Math.cos(r));
  }
  function camera(){
    const [a,b,d]=open.map(Number), sum=a+b+d;
    const pairs=[a*b?'AB':'',aligned*a*d?'AC':'',aligned*b*d?'BC':''].filter(Boolean);
    const ref=aligned && a && b;
    const pa=phase(A.value,790),pb=phase(B.value,790);
    const pd=(1+Math.cos(phase(A.value,633)-phase(B.value,633)))/2;
    put('hoi-tele-cam',pairs.join(', ')||(sum?'No fringes':'Dark'));
    put('hoi-tele-pd',ref?'A–B fringes':'No fringes');
    put('hoi-tele-diag',aligned?'Aligned':'C orthogonal');
    put('hoi-tele-rank','ABC'.split('').filter((_,i)=>open[i]).join('')||'None');
    put('hoi-result',ref?'Reference intensity  '+pd.toFixed(3)+'  ·  normalized':'Reference interference unavailable');
    put('hoi-scan',sweep===null?'Sweep slide A':'Stop sweep');
    for(const [k,input] of [['a',A],['b',B]]){
      put('hoi-slide-'+k+'-val',Number(input.value).toFixed(2)+'°');
      el('slide-'+k).setAttribute('transform','rotate('+(90+Number(input.value))+')');
    }
    h.clearRect(0,0,720,360);
    const pts=[];
    for(let i=0;i<720;i+=2){
      const x=(i-360)/360, u=pa-20*x,v=pb+6*x,w=32*x;
      const value=Math.exp(-2*x*x)*Math.max(0,sum+2*a*b*Math.cos(u-v)+
        2*aligned*d*(a*Math.cos(u-w)+b*Math.cos(v-w)))/9;
      const l=Math.sqrt(value);
      h.fillStyle='rgb('+Math.round(12+210*l)+','+Math.round(28+220*l)+','+Math.round(51+204*l)+')';
      h.fillRect(i,10,2,153);
      pts.push([i,320-132*value]);
    }
    trace(h,[[0,320],[720,320]],axes,2);trace(h,pts,blue);
    h.textAlign='center';h.fillStyle=axes;h.font='23px Arial';h.fillText('Transverse position',360,352);
  }
  function hoiUI() {
    const beams={a:open[0],b:open[1],c:open[2],ab:open[0]||open[1]};
    for(const [key,on] of Object.entries(beams)){
      el('beam-'+key).style.opacity=on?1:.09;
      if(key==='ab')continue;
      el('gate-'+key).style.opacity=on?1:.35;
      press('hoi-shut-'+key,on);
    }
    el('to-camera').style.opacity=open.some(Boolean)?1:.09;
    el('to-pd').style.opacity=open[0]||open[1]&&aligned?1:.09;
    el('hwp').style.opacity=aligned?1:.35;
    press('hoi-fix-toggle',aligned);put('hoi-fix-toggle',aligned?'HWP and polarizers in':'HWP and polarizers out');
    camera();
  }
  let previous=0;
  function hoiFrame(t){
    if(sweep!==null){
      sweep=Math.min(8,sweep+t-previous);A.value=8+Math.round(sweep*25)*.02;
      if(sweep>=8)sweep=null;camera();
    }
    previous=t;
    const f=(t+.6)%2.4;
    // Equal lengths from PBS1 to PBS4; the common input to B and C is omitted.
    move('spot-a','signal-a',open[0]?f/1.22:-1);
    move('spot-b','signal-b',open[1]?(f-.65)/.57:-1);
    move('spot-c','signal-c',open[2]?(f-.65)/1.11:-1);
    move('spot-ab','signal-ab',open[0]||open[1]?(f-1.22)/.54:-1);
    move('spot-cam','to-camera',open.some(Boolean)?(f-1.76)/.34:-1);
    move('spot-ref','to-pd',open[0]||aligned&&open[1]?(f-1.22)/.23:-1);
  }
  hoiUI();
  const hoi=clock('hoi',hoiFrame,()=>{open=[true,true,true];aligned=true;A.value=10;B.value=12;sweep=null;hoiUI()});
  for(const [i,k] of ['a','b','c'].entries())click('hoi-shut-'+k,()=>{open[i]=!open[i];hoiUI();hoi.refresh()});
  click('hoi-fix-toggle',()=>{aligned=!aligned;hoiUI();hoi.refresh()});
  A.oninput=B.oninput=()=>{sweep=null;camera()};
  click('hoi-scan',()=>{
    if(sweep!==null){sweep=null;camera();return}
    sweep=0;hoi.refresh();hoi.play(true);
  });
  function advance(input){input.value=+input.value>=+input.max?input.min:+input.value+.02;input.oninput()}
  const actions={source:()=>{ent=!ent;tlUI()},measurement:()=>{bell=!bell;tlUI()},zero:()=>setDelay(0),
    'slide-a':()=>advance(A),'slide-b':()=>advance(B),fix:()=>el('hoi-fix-toggle').click()};
  for(const node of document.querySelectorAll('[data-action]')){
    const key=node.dataset.action;
    node.onclick=actions[key]||(()=>el('hoi-shut-'+key.slice(-1)).click());
    node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();node.onclick()}};
  }
})();
