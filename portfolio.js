(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // These are illustrative mathematical surfaces, separate from the research data.
  function illustrations() {
    const canvas = $('.art canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const names = ['Gaussian mixture', 'Radial wave', 'Twin peaks'];
    const bell = (x, y) => Math.exp(-(x*x + y*y) / 2);
    const functions = [
      (x,y) => 294*bell((x-.10+.13*y)/.31,(y+.28)/.35)
             + 121*bell((x+.46-.17*y)/.28,(y-.34)/.29)
             + 109*bell((x-.60+.10*y)/.26,(y-.47)/.27),
      (x,y) => {
        const r = Math.sqrt(x*x + y*y*.67);
        return 86*bell(x/.64,y/.66) + 179*Math.cos(10*r)*Math.exp(-3.95*r*r);
      },
      (x,y) => 238*bell((x+.44+.10*y)/.23,(y+.13)/.41)
             + 266*bell((x-.40-.12*y)/.26,(y-.13)/.38)
    ];
    const steps = 168, rows = 91;
    const surfaces = [];
    let current = 0, animation = 0;
    function surface(n) {
      if (!surfaces[n]) {
        const heights = new Float32Array((steps+1)*(rows+1));
        for (let j=0; j<=rows; j++)
          for (let i=0; i<=steps; i++)
            heights[j*(steps+1)+i] = functions[n](i*2/steps-1,j*2/rows-1);
        surfaces[n] = heights;
      }
      return surfaces[n];
    }
    const shown = surface(0).slice();
    function draw() {
      const scale = canvas.width/800;
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.clearRect(0,0,800,510);
      const left = (j) => 188 - 176*j/rows;
      const floor = (j) => 309 + 164*j/rows;
      const dx = 600/steps;
      // Weave the front rows over the back rows, as in a wireframe relief.
      for(let j=0; j<=rows; j++) {
        const x0=left(j), y0=floor(j), offset=j*(steps+1);
        const depth=j/rows;
        ctx.beginPath();
        for(let i=0; i<=steps; i++) ctx.lineTo(x0+i*dx, y0-31*i/steps-shown[offset+i]);
        ctx.strokeStyle='rgba(31,69,247,'+(.32+.60*depth)+')';
        ctx.lineWidth=1.18;
        ctx.stroke();
        if (j < rows) {
          ctx.beginPath();
          for(let i=0; i<=steps; i+=2) {
            ctx.moveTo(x0+i*dx,y0-31*i/steps-shown[offset+i]);
            ctx.lineTo(left(j+1)+i*dx,floor(j+1)-31*i/steps-shown[offset+steps+1+i]);
          }
          ctx.strokeStyle='rgba(29,72,249,'+(.17+.39*depth)+')';
          ctx.lineWidth=.92;
          ctx.stroke();
        }
      }
      const fade = ctx.createLinearGradient(0,0,0,485);
      fade.addColorStop(0,'#fff');
      fade.addColorStop(.55,'#fff');
      fade.addColorStop(.84,'rgba(255,255,255,.68)');
      fade.addColorStop(1,'rgba(255,255,255,.12)');
      ctx.globalCompositeOperation='destination-in';
      ctx.fillStyle=fade;
      ctx.fillRect(0,0,800,510);
      const edge=ctx.createLinearGradient(0,0,800,0);
      for(const p of [0,.12,.24,.76,.88,1]) edge.addColorStop(p,'rgba(255,255,255,'+Math.min(1,.1+Math.min(p,1-p)*4)+')');
      ctx.fillStyle=edge;
      ctx.fillRect(0,0,800,510);
      ctx.globalCompositeOperation='source-over';
    }
    function resize() {
      const w = Math.round(canvas.clientWidth*Math.min(devicePixelRatio||1,2));
      if (w<1) return;
      canvas.width=w;
      canvas.height=Math.round(w*510/800);
      draw();
    }
    function change(step) {
      cancelAnimationFrame(animation);
      current=(current+step+names.length)%names.length;
      const before=shown.slice(), after=surface(current), start=performance.now();
      $('#fig-id').textContent='Fig. 0'+(current+1);
      $('#fig-name').textContent=names[current];
      function render(now) {
        const t=reduce.matches ? 1 : Math.min(1,Math.max(0,(now-start)/650));
        const k=t*t*(3-2*t);
        for(let i=0;i<shown.length;i++) shown[i]=before[i]+(after[i]-before[i])*k;
        draw();
        if(t<1) animation=requestAnimationFrame(render);
      }
      animation=requestAnimationFrame(render);
    }
    resize();
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe($('.surface'));
    else addEventListener('resize',resize);
    $('.art figcaption').hidden=false;
    document.querySelectorAll('.art button').forEach((b,i)=>b.onclick=()=>change(i?1:-1));
  }

  function projectFilter() {
    const controls = $('.filters');
    const items = [...document.querySelectorAll('[data-project]')];
    const buttons = [...controls.querySelectorAll('[data-filter]')];
    function select(button) {
      const key=button.dataset.filter;
      let n=0;
      items.forEach(item => {
        item.hidden = key!=='all' && key!==item.dataset.project;
        if (!item.hidden) n++;
      });
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      $('#count').textContent=n+(n===1?' project':' projects');
    }
    buttons.forEach(b=>b.onclick=()=>select(b));
    controls.hidden=false;
  }

  function research() {
    const area=$('#research-showcase'), scene=$('.scene');
    const narrow=matchMedia('(max-width: 700px)');
    const nativeScroll=CSS.supports('animation-timeline: view()') &&
      CSS.supports('animation-range: contain 0% contain 100%') &&
      CSS.supports('view-timeline-inset: 0px 0px');
    let frame=0, enabled=false;
    const clamp=value=>Math.min(1,Math.max(0,value));
    function smooth(p,start,end) {
      const t=Math.min(1,Math.max(0,(p-start)/(end-start)));
      return t*t*(3-2*t);
    }
    function render() {
      frame=0;
      if(!enabled) return;
      const box=area.getBoundingClientRect();
      const travel=box.height-scene.offsetHeight;
      if(travel<=0) return;
      const p=clamp(-box.top/travel);
      const zoom=smooth(p,0,.66);
      // Match the page velocity at both sticky boundaries.
      const glide=.06*clamp(1-p/.12)**2-.16*clamp((p-.68)/.32)**2;
      const style=scene.style;
      style.setProperty('--drift-y',glide*travel+'px');
      style.setProperty('--zoom',1+zoom*(narrow.matches ? .035 : .075));
      style.setProperty('--accent',zoom);
      style.setProperty('--explain',smooth(p,.10,.52));
      style.setProperty('--action',smooth(p,.44,.82));
      scene.classList.toggle('ready',p>.63);
    }
    function schedule() {
      if (!frame && enabled) frame=requestAnimationFrame(render);
    }
    function measure() {
      enabled=!reduce.matches && CSS.supports('height: 100svh') &&
        innerHeight>=680 && scene.scrollHeight<=innerHeight+1;
      area.classList.toggle('sticky',enabled);
      area.classList.toggle('native-scroll',enabled && nativeScroll);
      if (nativeScroll) return;
      if (!enabled) {
        scene.classList.toggle('ready',false);
        return;
      }
      schedule();
    }
    addEventListener('resize',measure);
    if (!nativeScroll) addEventListener('scroll',schedule,{passive:true});
    reduce.addEventListener('change',measure);
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(scene);
    measure();
  }

  function copyEmail() {
    if (!navigator.clipboard || !navigator.clipboard.writeText) return;
    const button=$('.channels button'), answer=$('.channels [role="status"]');
    let clear;
    button.hidden=false;
    button.onclick=async()=>{
      try {
        await navigator.clipboard.writeText($('.channels a').textContent.trim());
        button.classList.add('done');
        answer.textContent='Copied';
      } catch {
        answer.textContent='Select the email to copy it.';
      }
      clearTimeout(clear);
      clear=setTimeout(()=>{button.classList.remove('done');answer.textContent=''},2500);
    };
  }
  projectFilter();
  copyEmail();
  illustrations();
  research();
})();
