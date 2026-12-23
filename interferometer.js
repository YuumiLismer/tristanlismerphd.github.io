// Ideal equal-amplitude fields. The drift and feedback are illustrative.
(() => {
  const el=id=>document.getElementById(id);
  const set=(id,v)=>{if(el(id).textContent!==v)el(id).textContent=v};
  const canvas=el('interferometer-canvas'),ctx=canvas.getContext('2d');
  const width=canvas.width,height=174, image=ctx.createImageData(width,height);
  const paths=['a','b','c'], A=el('phase-a'),B=el('phase-b');
  const average=new Float64Array(width), profile=new Float64Array(width);
  const env=Float64Array.from({length:height},(_,i)=>Math.exp(-3*((2*i-height)/height)**2));
  const seq=[7,3,5,6,1,2,4,0], counts=[];
  let open=7,locked=true,elapsed=0,index=-1,init=true,result='—',correction=[0,0];
  function intensity(mask,u,v,x) {
    const a=mask&1,b=(mask>>1)&1,c=(mask>>2)&1;
    return Math.max(0,(a+b+c+2*(a*b*Math.cos(u-v-23*x)+
      a*c*Math.cos(u-49*x)+b*c*Math.cos(v-26*x)))/9)*Math.exp(-2.4*x*x);
  }
  function kappa(p) {
    const ab=p[3]-p[1]-p[2]+p[0],ac=p[5]-p[1]-p[4]+p[0],bc=p[6]-p[2]-p[4]+p[0];
    const norm=Math.abs(ab)+Math.abs(ac)+Math.abs(bc);
    return norm<1e-8?'—':((p[7]-p[3]-p[5]-p[6]+p[1]+p[2]+p[4]-p[0])/norm).toFixed(5).replace('-0.00000','0.00000');
  }
  function line(values,color){
    ctx.beginPath();
    for(let i=0;i<width;i++)ctx.lineTo(i,304-110*values[i]);
    ctx.strokeStyle=color;ctx.lineWidth=2.4;ctx.stroke();
  }
  function controls(mask) {
    const running=index>=0;
    for(const [i,k] of paths.entries()){
      const btn=el('shutter-'+k),on=!!(mask&(1<<i));
      btn.disabled=running;btn.setAttribute('aria-pressed',String(on));
      btn.classList.toggle('on',on);
    }
    A.disabled=B.disabled=el('lock-toggle').disabled=running;
    el('lock-toggle').setAttribute('aria-pressed',String(locked));
    set('lock-toggle',locked?'Phase lock on':'Phase lock off');
    set('lock-status-text',locked?'Locked':'Free drift');
    set('kappa-measure',running?'Cancel sweep':'Run κ sweep');
    set('tele-state',paths.filter((k,i)=>mask&(1<<i)).join('').toUpperCase()||'Dark');
    set('tele-kappa',running?(index+1)+' / 8':result);
    for(const k of ['a','b'])set('phase-'+k+'-val',(+el('phase-'+k).value).toFixed(2)+' rad');
  }
  function frame(t,dt){
    const drift=[1.8*Math.sin(t*1.4)+.6*Math.sin(2.6*t),1.6*Math.sin(.84*t)-.7*Math.sin(1.87*t)];
    if(locked)for(let i=0;i<2;i++)correction[i]+=(drift[i]-correction[i])*(1-Math.exp(-dt*22));
    const da=drift[0]-correction[0],db=drift[1]-correction[1];
    const u=+A.value+da,v=+B.value+db;
    if(index>=0 && (elapsed+=dt)>=.55){
      elapsed=0;counts[seq[index]]=intensity(seq[index],u,v,0);
      if(++index===seq.length){index=-1;result=kappa(counts)}
      init=true;
    }
    const mask=index<0?open:seq[index];
    controls(mask);
    const weight=init?1:1-Math.exp(-dt);
    let lo=Infinity,hi=0;
    for(let i=0;i<width;i++){
      const x=2*i/width-1;
      const value=profile[i]=intensity(mask,u,v,x);
      average[i]+=weight*(value-average[i]);
      if(Math.abs(x)<.33){
        const unscaled=value*Math.exp(2.4*x*x);
        lo=Math.min(lo,unscaled);hi=Math.max(hi,unscaled);
      }
    }
    init=false;
    for(let y=0,p=0;y<height;y++)for(let i=0;i<width;i++){
      const l=Math.sqrt(average[i]*env[y]);
      image.data[p++]=12+235*l*l;image.data[p++]=28+220*l;
      image.data[p++]=51+204*Math.sqrt(l);image.data[p++]=255;
    }
    ctx.fillStyle='#0c1c33';ctx.fillRect(0,0,width,canvas.height);ctx.putImageData(image,0,0);
    ctx.fillStyle='#2d425c';for(let y of [194,249,304])ctx.fillRect(0,y,width,1);
    line(profile,'#93caff');line(average,'#62e7bf');
    set('tele-vis',(mask&(mask-1))&&hi>0?((hi-lo)/(hi+lo)*100).toFixed(1)+'%':'—');
    set('tele-err',(Math.hypot(da,db)*1000).toFixed(0)+' mrad');
  }
  const clock=window.opticsClock('drift',frame,()=>{
    open=7;locked=true;elapsed=0;index=-1;init=true;result='—';correction=[0,0];A.value=B.value=0;
  });
  function change(){init=true;result='—';clock.refresh()}
  for(const [i,k] of paths.entries())el('shutter-'+k).onclick=()=>{open^=1<<i;change()};
  A.oninput=B.oninput=change;
  el('lock-toggle').onclick=()=>{locked=!locked;change()};
  el('kappa-measure').onclick=()=>{
    index=index<0?0:-1;elapsed=0;change();if(index===0)clock.play(true);
  };
})();
