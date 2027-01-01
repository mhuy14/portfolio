/* Thick glass: the wall, the discs and every glass pane are drawn on one canvas behind the page, so the panes really bend what is behind them.
   Plain WebGL, no library. Without WebGL or with motion off, the page keeps its painted glass. */
(() => {
  'use strict';
  const root = document.documentElement, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const WEIGHT = 1;   // how light the cards are: 0 thick glass, .5 slim, 1 a hairline. Only the contact blocks stay real glass
  const ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

  // ---------- Selected work: two sets of three, the arrows fade from one set to the next
  const bests = $('.bests'), works = bests ? $$('.best', bests) : [], SET = 3, sets = Math.ceil(works.length / SET);
  let set = 0, dir = 1; const TURN = 0.46, LAG = 0.06;
  const slot = [0, 0, 0];   // which set each of the three places shows now
  // Phones and tablets: no sets, all the works stand in one swipe strip of plain pictures
  const narrow = matchMedia('(max-width: 960px)'), nav = $('.best-nav'), arrows = $$('.best-arrow');
  const strip = () => !!bests && narrow.matches;
  const putSlot = (k, n) => { slot[k] = n; if (strip()) return; const held = works.some((a, i) => i % SET === k && a.contains(document.activeElement)); works.forEach((a, i) => { if (i % SET === k) { a.hidden = Math.floor(i / SET) !== n; a.style.order = k; } }); if (held && works[n * SET + k]) works[n * SET + k].focus({ preventScroll: true }); };
  const putSet = () => { for (let k = 0; k < SET; k += 1) putSlot(k, set); };
  const count = $('.best-count');
  const nth = (n) => ((n % sets) + sets) % sets;
  let pend = 0;   // arrows pressed while the blocks are still turning
  const two = (n) => String(n).padStart(2, '0');
  let idx = 0, goal = null, settle = 0;   // the card in front, the card an arrow is heading for
  const paint = (i) => {
    idx = i; if (count) count.textContent = `${two(i + 1)} / ${two(works.length)}`;
    arrows.forEach((b) => b.setAttribute('aria-disabled', String(+b.dataset.d < 0 ? i === 0 : i === works.length - 1)));
  };
  const label = () => { if (strip()) paint(idx); else if (count) count.textContent = `${nth(set + pend) + 1} / ${sets}`; };
  const plainTurn = (d) => { set = nth(set + d); putSet(); label(); };
  let turn = plainTurn;
  let choice = '';
  try { choice = localStorage.getItem('mh-motion') || ''; } catch (_) {}
  choice = choice || (window.name.match(/^mh-motion:(on|off)$/) || [])[1] || '';
  const calmPage = choice ? choice === 'off' : matchMedia('(prefers-reduced-motion: reduce)').matches;

  const spot = (i) => Math.min(works[i].offsetLeft - works[0].offsetLeft, bests.scrollWidth - bests.clientWidth);   // where the strip rests on card i
  const nearest = () => works.reduce((best, _, i) => (Math.abs(spot(i) - bests.scrollLeft) < Math.abs(spot(best) - bests.scrollLeft) ? i : best), 0);
  const step = (d) => {
    const to = clamp((goal ?? idx) + d, 0, works.length - 1); goal = to; paint(to);
    bests.scrollTo({ left: spot(to), behavior: calmPage ? 'auto' : 'smooth' });
  };
  const landed = () => { clearTimeout(settle); if (!strip()) return; goal = null; paint(nearest()); ready(); };
  let ready = () => {};   // with the glass on: get the pictures ready for the opening effect
  const mode = () => {
    if (!works.length) return;
    goal = null;
    const held = nav && nav.contains(document.activeElement) ? document.activeElement : null;
    if (strip()) { works.forEach((a) => { a.hidden = false; a.style.order = ''; }); paint(nearest()); }
    else { bests.scrollLeft = 0; arrows.forEach((b) => b.removeAttribute('aria-disabled')); putSet(); label(); }
    if (held) held.focus({ preventScroll: true });
  };
  arrows.forEach((b) => b.addEventListener('click', () => (strip() ? step(+b.dataset.d) : turn(+b.dataset.d))));
  // Desktop: the other set's pictures are loaded and decoded as soon as an arrow is pointed at
  const warm = () => { if (strip()) return; works.forEach((a) => { if (!a.hidden) return; const i = $('img', a); i.loading = 'eager'; i.decode().catch(() => {}); }); ready(); };
  arrows.forEach((b) => ['pointerenter', 'focus'].forEach((t) => b.addEventListener(t, warm)));
  if (bests) {
    bests.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(landed, 140); }, { passive: true });
    bests.addEventListener('scrollend', landed);
    ['pointerdown', 'wheel'].forEach((t) => bests.addEventListener(t, () => { goal = null; }, { passive: true }));
    $('.hero-inner').addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!d || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !e.target.closest('.best, .best-nav')) return;
      e.preventDefault();
      if (!strip()) { turn(d); return; }
      const onCard = e.target.closest('.best'); if (onCard) { idx = works.indexOf(onCard); goal = null; }
      step(d); if (onCard) works[idx].focus({ preventScroll: true });
    });
    narrow.addEventListener('change', mode); addEventListener('resize', () => { if (strip()) { clearTimeout(settle); settle = setTimeout(landed, 180); } });
  }
  mode();
  if (calmPage) return;
  const cv = document.createElement('canvas'); cv.className = 'lens'; cv.setAttribute('aria-hidden', 'true');
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return;

  const NP = 16, ND = 12;   // a tall screen on 3d.html shows up to 12 panes and 9 discs
  const FS = `precision highp float;
uniform vec2 R;uniform vec3 O;uniform float night,nP,nD,bloom,air;uniform vec2 Lt;
uniform vec4 P[${NP}],Q[${NP}],D[${ND}],E[${ND}],S[3],X[3],C[3];
uniform sampler2D tF,t0,t1,t2;
vec4 rad(vec2 u,vec2 c,vec2 s,vec3 k,float a,float e){return vec4(k/255.,a*clamp(1.-length((u-c)/s)/e,0.,1.));}
vec3 over(vec3 b,vec4 f){return mix(b,f.rgb,f.a);}
vec3 wall(vec2 p){vec2 u=p/R;float g=clamp(u.y*.85+u.x*.2,0.,1.);vec3 a=vec3(0.),b=a;
  if(night<.999){a=mix(vec3(.984,.961,.933),vec3(.957,.925,.902),g);
  a=over(a,rad(u,vec2(.82,.98),vec2(.62,.60),vec3(190.,210.,234.),.62,.74));a=over(a,rad(u,vec2(.04,.42),vec2(.52,.58),vec3(255.,205.,190.),.7,.74));a=over(a,rad(u,vec2(.88,.06),vec2(.58,.62),vec3(255.,170.,128.),.62,.72));}
  if(night>.001){b=mix(vec3(.078,.063,.055),vec3(.051,.047,.051),g);
  b=over(b,rad(u,vec2(.84,1.),vec2(.60,.56),vec3(48.,74.,116.),.36,.74));b=over(b,rad(u,vec2(.02,.60),vec2(.50,.56),vec3(120.,46.,40.),.34,.74));b=over(b,rad(u,vec2(.90,.04),vec2(.56,.58),vec3(214.,78.,38.),.36,.72));}
  return mix(a,b,night);}
vec3 ramp(float t,vec3 a,vec3 b,vec3 c){return t<.46?mix(a,b,clamp(t/.46,0.,1.)):mix(b,c,clamp((t-.46)/.46,0.,1.));}
vec3 back(vec2 p,float soft){vec3 c=wall(p);
  for(int i=0;i<${ND};i++){if(float(i)>=nD)break;vec4 d=D[i],e=E[i];vec2 l=p-d.xy;float q=length(l);if(q>d.z+soft*1.2)continue;
    float t=.5+dot(l,e.xy)/(d.z*2.56);
    vec3 em=mix(ramp(t,vec3(1.,.741,.525),vec3(.969,.455,.227),vec3(.863,.267,.098)),ramp(t,vec3(1.,.639,.4),vec3(.933,.353,.149),vec3(.616,.169,.047)),max(night,e.w));
    vec3 sk=mix(ramp(t,vec3(.894,.941,.988),vec3(.682,.816,.949),vec3(.475,.663,.871)),ramp(t,vec3(.612,.776,.949),vec3(.251,.475,.729),vec3(.102,.247,.447)),max(night,e.w));
    c=mix(c,mix(em,sk,d.w),smoothstep(d.z+soft,d.z-soft,q)*e.z);}
  return c;}
float box(vec2 l,vec2 h,float r){vec2 q=abs(l)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 nrm(vec2 l,vec2 h,float r){vec2 q=abs(l)-h+r;vec2 n=q.x>0.&&q.y>0.?normalize(q):(q.x>q.y?vec2(1.,0.):vec2(0.,1.));return n*vec2(l.x<0.?-1.:1.,l.y<0.?-1.:1.);}
vec3 pic(int k,vec2 u){u=clamp(u,0.,1.);vec4 c=k==0?C[0]:k==1?C[1]:C[2];u=c.xy+u*c.zw;return k==0?texture2D(t0,u).rgb:k==1?texture2D(t1,u).rgb:texture2D(t2,u).rgb;}
uniform float K0;
vec3 rim(vec3 c,vec2 n,float m,float d,float t,vec2 L,float dark,float K){
  float a=max(dot(n,L),0.),b=max(dot(n,-L),0.);
  c*=1.-(.20*b+.07)*sin(3.1416*t)*(1.-.4*dark)*(1.-K);
  c+=m*(pow(a,3.)*.85+pow(b,6.)*.42)*mix(1.,.62,dark)*(1.-.75*K);
  c=mix(c,vec3(1.),smoothstep(mix(2.1,1.5,K),.5,d)*(.34+.62*a+.3*b)*mix(1.,.7,dark));
  c=mix(c,vec3(1.),smoothstep(.13,0.,abs(t-.86))*max(1.-2.5*K,0.)*(.10+.34*pow(b,2.)+.22*pow(a,4.))*mix(1.,.45,dark));c=mix(c,vec3(.34,.15,.07),smoothstep(.45,1.,K)*(1.-min(dark*2.,1.))*smoothstep(1.7,.6,d)*.24);return c;}
void main(){vec2 s=vec2(gl_FragCoord.x/O.z,O.y-gl_FragCoord.y/O.z),p=s;p.y+=O.x;
  float hid=0.;   // deep inside a pane or a block the wall behind is covered: do not draw it
  for(int k=0;k<3;k++){vec2 l=abs(p-S[k].xy);if(X[k].w>.999&&l.x<S[k].z*abs(X[k].z)*.85-40.&&l.y<S[k].w*.85-40.)hid=1.;}
  for(int i=0;i<${NP};i++){if(float(i)>=nP)break;vec2 l=abs(p-P[i].xy);if(Q[i].y>.999&&l.x<P[i].z-34.&&l.y<P[i].w-34.)hid=1.;}
  vec2 fu=p/R,fs=vec2(1.15/64.,1.15/40.);vec2 w=vec2(0.);if(air>.5)w=(texture2D(tF,fu).xy*.28+(texture2D(tF,fu+fs).xy+texture2D(tF,fu-fs).xy+texture2D(tF,fu+fs*vec2(1.,-1.)).xy+texture2D(tF,fu-fs*vec2(1.,-1.)).xy)*.18-.50196)*-110.*step(0.,p.y)*step(p.y,R.y);vec2 b=p+w;vec3 col=hid>.5?vec3(0.):back(b,1.1/O.z);col+=clamp(dot(w,Lt)*.0011,-.03,.032);
  col=mix(col,vec3(1.,.97,.93),bloom);
  for(int i=0;i<${NP};i++){if(float(i)>=nP)break;vec4 r=P[i],q=Q[i];vec2 l=p-r.xy;if(abs(l.x)>r.z+2.||abs(l.y)>r.w+2.)continue;
    float sd=box(l,r.zw,q.x);if(sd>1.)continue;float K=K0;if(q.z>1.5){q.z-=2.;K=min(K0,.3);}float d=-sd,B=min(q.w,min(r.z,r.w)*.42)*mix(1.,.14,K),t=clamp(d/B,0.,1.),m=pow(1.-t,1.9);vec2 n=nrm(l,r.zw,q.x);
    vec2 f=n*m*-64.*(1.-K);float so=mix(5.,70.,smoothstep(B*.35,B*1.05,d));vec2 z=b+f*q.y;
    vec3 c=t<1.?vec3(back(z+f*-.16,so).r,back(z,so).g,back(z+f*.18,so).b):back(z,so);
    float g=clamp(.5+dot(l,vec2(.883,.469))/(r.z+r.w)*.62,0.,1.),v=smoothstep(.25,1.,t);
    vec3 a=mix(c,vec3(1.),(g<.34?mix(.72,.42,g/.34):g<.66?mix(.42,.34,(g-.34)/.32):mix(.34,.5,(g-.66)/.34))*mix(.18,1.,v));
    vec3 k=mix(c*1.12,vec3(.071,.047,.039),.60*mix(.25,1.,v));k+=(g<.34?mix(.11,.03,g/.34):.03)*v;
    c=mix(a,k,night);c=mix(c,mix(vec3(.80,.235,.11),vec3(.66,.165,.06),g),q.z*mix(.55,.95,v));
    c=rim(c,n,m,d,t,Lt,max(night,q.z*.5),K);col=mix(col,c,clamp(.5+d*O.z,0.,1.)*q.y);}
  float K=K0;for(int k=0;k<3;k++){vec4 r=S[k],x=X[k];if(x.w<.01)continue;vec2 l=p-r.xy;vec2 far=max(r.zw*1.3+60.,r.zw+150.);if(abs(l.x)>far.x||abs(l.y)>far.y)continue;
    float sh=box(l-vec2(0.,26.),r.zw*vec2(abs(x.z),1.)-16.,20.);
    vec2 h=r.zw,hi=h-15.*(1.-K);float R0=26.,dep=(20.+6.*abs(x.z))*(1.-.9*K*abs(x.z));vec2 off=x.xy*dep*vec2(3.6,3.6)+vec2((1.-abs(x.z))*-38.*sign(x.z+.0001),0.);
    vec2 le=l*(1.+dot(l/h,x.xy*vec2(1.,1.))*.34);le.x/=max(abs(x.z),.03);
    float fr=box(le,h,R0)*max(abs(x.z),.2);if(fr>-1.){col*=1.-.34*x.w*max(exp(-max(sh,0.)*.045)-.005,0.);}
    float sid=1e3,at=0.;if(fr>-1.&&abs(l.x)<h.x*max(abs(x.z),.03)*1.3+abs(off.x)+8.&&abs(l.y)<h.y*1.3+abs(off.y)+8.)for(int j=1;j<=10;j++){float e=float(j)/10.;vec2 o=off*e;vec2 lb=(l-o)*(1.+dot(l/h,x.xy)*.34);lb.x/=max(abs(x.z),.03);float q=box(lb,h,R0)*max(abs(x.z),.2);if(q<sid){sid=q;at=e;}}
    if(sid<1.){vec2 n=nrm(le,h,R0);vec3 c=back(b-n*26.,14.);vec3 ed=pic(k,le/h*.5*.94+.5);c=mix(c,ed,.34);float a=max(dot(n,Lt),0.);c=mix(c,vec3(1.),.16+.5*pow(a,2.)+.22*smoothstep(.72,1.,at));c*=mix(.86,1.,smoothstep(0.,.4,at));col=mix(col,c,clamp(.5-sid*O.z,0.,1.)*x.w);}
    if(fr<1.){float d=-fr,B=24.*mix(1.,.1,K),t=clamp(d/B,0.,1.),m=pow(1.-t,1.7);vec2 n=nrm(le,h,R0),f=n*m*-min(40.,min(h.x,h.y)*.13)*(1.-K);
      vec3 c=pic(k,(le+f)/hi*.5+.5);
      if(t<1.){c.r=pic(k,(le+f*.86)/hi*.5+.5).r;c.b=pic(k,(le+f*1.16)/hi*.5+.5).b;c=mix(c,back(b+f*1.6,10.),.30*m*(1.-K));c=mix(c,vec3(1.),.16*m*(1.-K));c=rim(c,n,m,d,t,Lt,night*.5,K);}
      float gs=dot(le/h,vec2(.8,.6))-x.x*7.-x.y*4.+.35;c+=(.10*smoothstep(.34,0.,abs(gs))+.05*smoothstep(.05,0.,abs(gs-.52)))*(1.-.7*K);
      col=mix(col,c,clamp(.5+d*O.z,0.,1.)*x.w);}}
  col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(col,1.);}`;
  const GRAIN_V = `attribute vec4 a;uniform vec2 R;uniform float T,pr,t,cs;uniform vec4 rA,rD;uniform sampler2D tA,tD;varying vec4 v;
void main(){vec2 u=a.xy;float k=smoothstep(a.z*.34,a.z*.34+.66,t),b=sin(3.14159*k);vec2 A=rA.xy+u*rA.zw,D=rD.xy+u*rD.zw,p=mix(A,D,k*k*(3.-2.*k));
  float w=a.w*6.283;p+=b*(vec2(sin(u.y*7.+w*.35+T*.9)+.55*sin(u.x*13.-T*1.3+w),cos(u.x*8.+w*.35-T*.8)*.8+.5*cos(u.y*12.+T+w))*R.y*.055+vec2(cos(w),sin(w))*R.y*.035*a.z);
  vec4 c=texture2D(tA,u),d=texture2D(tD,u);v=vec4(mix(c.rgb,d.rgb,smoothstep(.35,.75,k)),mix(c.a,1.,smoothstep(.4,.7,k))*smoothstep(0.,.1,t));v.rgb*=1.+b*.1;
  gl_PointSize=cs*pr*mix(1.5,1.32+.6*a.w*a.w,smoothstep(0.,.35,b));gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,0.,1.);}`, GRAIN_F = `precision mediump float;varying vec4 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(v.rgb,v.a*smoothstep(.5,.3,d));}`;

  const program = (g, vs, fs) => {
    const make = (type, code) => { const s = g.createShader(type); g.shaderSource(s, code); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
    const p = g.createProgram(); g.attachShader(p, make(g.VERTEX_SHADER, vs)); g.attachShader(p, make(g.FRAGMENT_SHADER, fs)); g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); g.useProgram(p);
    const cache = {}; return (n) => (n in cache ? cache[n] : (cache[n] = g.getUniformLocation(p, n)));
  };
  const texture = (g, unit, src) => {
    const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, t);
    [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v));
    if (src) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
    return t;
  };
  let U, flow, blank, V, H, CH, pr, dpr, cap = 1.75; const M = 180;
  try {
    U = program(gl, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', FS);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    flow = texture(gl, 0); blank = texture(gl, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    ['tF', 't0', 't1', 't2'].forEach((n, i) => gl.uniform1i(U(n), i));
  } catch (e) { console.warn(e); return; }
  $('.wall').after(cv); root.classList.add('has-lens');

  const size = () => {
    V = root.clientWidth; H = innerHeight; CH = H + 2 * M; dpr = devicePixelRatio || 1; pr = Math.min(dpr, cap, Math.sqrt(3.2e6 / (V * CH)));
    cv.width = Math.round(V * pr); cv.height = Math.round(CH * pr); cv.style.width = `${V}px`; cv.style.height = `${CH}px`; gl.viewport(0, 0, cv.width, cv.height);
  };

  // ---------- the air: the pointer pushes, the push is carried along and dies down
  const STILL = 2.8, GW = 64, GH = 40, cell = () => new Float32Array(GW * GH), bytes = new Uint8Array(GW * GH * 4).fill(128);
  let vx = cell(), vy = cell(), ox = cell(), oy = cell(), nx = cell(), ny = cell(), at = null, was = null, calm = 9, still = true, mx = 0, my = 0, ax = 0, ay = 0;
  const read = (f, x, y) => { x = clamp(x, 0, GW - 1.001); y = clamp(y, 0, GH - 1.001); const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * GW + i; return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + GW] * (1 - a) + f[k + GW + 1] * a) * b; };
  const stir = (dt) => {
    let moved = false;
    if (at && was && dt) {
      const dx = at[0] - was[0], dy = at[1] - was[1], l = Math.hypot(dx, dy);
      if (l > 0.5) {
        moved = true; const s = Math.min(1, 1500 * dt / l), px = dx / dt * s, py = dy / dt * s, r = Math.max(60, H * 0.09);
        for (let j = 0; j < GH; j += 1) for (let i = 0; i < GW; i += 1) {
          const X = i / (GW - 1) * V - at[0], Y = j / (GH - 1) * H - at[1], t = clamp(-(X * dx + Y * dy) / (l * l)), e = Math.exp(-((X + dx * t) ** 2 + (Y + dy * t) ** 2) / (r * r)) * 0.5, k = j * GW + i;
          vx[k] += (px - vx[k]) * e; vy[k] += (py - vy[k]) * e;
        }
      }
    }
    was = at && [...at]; calm = moved ? 0 : calm + dt;
    if (calm > STILL) return;
    const gx = dt / V * GW, gy = dt / H * GH, f = Math.exp(-dt * 1.9), f2 = Math.exp(-dt * 1.5);
    for (let j = 0; j < GH; j += 1) for (let i = 0; i < GW; i += 1) {
      const k = j * GW + i, x = i - vx[k] * gx, y = j - vy[k] * gy;
      nx[k] = read(vx, x, y) * f; ny[k] = read(vy, x, y) * f;
      ox[k] = (read(ox, x, y) + vx[k] * dt * 0.75) * f2; oy[k] = (read(oy, x, y) + vy[k] * dt * 0.75) * f2;
    }
    [vx, nx] = [nx, vx]; [vy, ny] = [ny, vy];
    const last = clamp((STILL - calm) / 0.9);
    for (let k = 0; k < GW * GH; k += 1) { bytes[k * 4] = clamp(128 + ox[k] * 1.6 * last, 0, 255); bytes[k * 4 + 1] = clamp(128 + oy[k] * 1.6 * last, 0, 255); }
  };
  const sendFlow = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, flow); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes); };
  sendFlow();

  // ---------- what stands on the page
  const discs = $$('.disc'), panes = $$('.glass'), show = new Map(), cast = new Map(), tilt = [[0, 0], [0, 0], [0, 0]], pop = [0, 0, 0];
  const orange = (e) => e.matches('.door.is-main') || (e.matches('.skills > .glass') && e === $('.skills > .glass'));
  const facts = new Map(panes.map((e) => [e, { orange: orange(e), thick: e.matches('.contact-chamber, .next-step'), r: 0 }]));
  const measure = () => { panes.forEach((e) => { facts.get(e).r = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 28; }); cast.forEach((c, a) => { c.pos = place(a); }); };
  const tried = new Set();
  const casting = (a) => {
    if (tried.has(a)) return; tried.add(a);
    const i = $('img', a), got = async () => {
      try {
        const o = new Image(); o.src = i.currentSrc || i.src; await o.decode(); if (dead) return;   // its own copy: a srcset picture reports its size on the page, not its real pixels
        const k = Math.min(1, 1200 / o.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(o.naturalWidth * k); c.height = Math.round(o.naturalHeight * k); c.getContext('2d').drawImage(o, 0, 0, c.width, c.height);
        const t = texture(gl, 4, c); if (gl.getError()) return;
        cast.set(a, { t, o, pos: place(a), A: c.width / c.height, crop: [0, 0, 1, 1] }); a.classList.add('is-cast'); wake(1);
      } catch (_) { /* opened straight from a folder: the browser keeps the picture to itself, so the plain one stays */ }
    };
    i.loading = 'eager'; if (i.complete && i.naturalWidth) got(); else i.addEventListener('load', got, { once: true });
  };
  const place = (a) => getComputedStyle($('img', a)).objectPosition.split(' ').map((v) => parseFloat(v) / 100);

  // ---------- one frame, drawn only while something moves
  let awake = 0, lt = 0, running = false, intro = 1, night = -1, slow = 0, seenFrames = 0, turned = 9, opening = null, rush = false, dead = false, topNow = null;
  const lag = [0, 0, 0], drawn = [null, null, null];
  const f4 = (n, rows) => { const a = new Float32Array(rows.length * 4); rows.forEach((r, i) => a.set(r, i * 4)); gl.uniform4fv(U(n), a); };
  const foot = $('.foot');
  const draw = (dt) => {
    const soft = 1 - Math.exp(-dt / 0.13);
    const sy = scrollY, end = foot ? foot.getBoundingClientRect().bottom + sy : sy + CH, top = Math.round(clamp(sy - M, 0, Math.max(0, end - CH)));
    const up = top - sy, seen = (q, m = 40) => q.width && q.bottom > up - m && q.top < up + CH + m;
    const go = 1 - Math.pow(1 - clamp(intro / 0.96), 3.2), e2 = ease(0.34, 1, go), D = [], E = [];
    discs.forEach((d, n) => {
      const q = d.getBoundingClientRect(); if (!q.width) return;
      let x = q.left + q.width / 2, y = q.top + q.height / 2, r = q.width / 2; const sky = d.classList.contains('sky'), other = !!d.closest('.is-b, .is-c'), first = intro < 1 && n < 2;
      if (first) { const R1 = sky ? r : Math.min(V, H) * 0.27, x1 = sky ? x : V / 2, y1 = H + (sky ? r * 2 : R1 * 0.72), top1 = Math.min(y, H * 0.5) - H * 0.06, b = go; if (sky) { x = mix(x1, x, e2); y = mix(y1, y, e2); } else { const c = clamp(b), yy = (1 - c) * (1 - c) * y1 + 2 * (1 - c) * c * top1 + c * c * y; x = mix(x1, x, e2); y = yy; } r = mix(R1, r, e2); } else if (!seen(q, 120)) return;
      const light = sky ? (night > 0.5 && !other ? [0.342, -0.94] : [-0.342, 0.94]) : (other ? [-0.342, -0.94] : [0.342, 0.94]);
      if (D.length < ND) { D.push([x + mx * (sky ? -9 : 12), y + my * (sky ? -7 : 9), r, sky ? 1 : 0]); E.push([...light, opening ? Math.max(0, 1 - (performance.now() - opening.t) / 240) : 1, other ? 1 : 0]); }
    });
    const P = [], Q = []; let busy = false;
    panes.forEach((e) => {
      const q = e.getBoundingClientRect(); if (!seen(q)) return;
      const want = e.matches('.reveal-card:not(.is-in), .reveal:not(.is-in)') || e.closest('.reveal:not(.is-in)') || intro < 0.4 || opening ? 0 : 1, got = mix(show.get(e) ?? 0, want, soft), now = Math.abs(got - want) > 0.004 ? got : want; show.set(e, now); if (now !== want) busy = true;
      if (now < 0.01 || P.length >= NP) return;
      const f = facts.get(e), small = Math.min(q.width, q.height);
      P.push([q.left + q.width / 2, q.top + q.height / 2, q.width / 2, q.height / 2]); Q.push([Math.min(f.r, small / 2), now, (f.orange ? 1 : 0) + (f.thick ? 2 : 0), clamp(small * 0.12, 11, 19)]);
    });
    // the three blocks of selected work
    const S = [], X = [], C = [], now3 = [0, 1, 2].map((k) => works[slot[k] * SET + k]);
    for (let k = 0; k < 3; k += 1) {
      const a = now3[k], c = !strip() && a && cast.get(a), q = a && $('img', a).getBoundingClientRect(); let s = [0, 0, 1, 1], x = [0, 0, 1, 0];
      if (c && seen(q)) {
        const B = q.width / q.height, w = Math.min(1, B / c.A), h = Math.min(1, c.A / B); c.crop = [(1 - w) * c.pos[0], (1 - h) * c.pos[1], w, h];
        const u = clamp((turned - lag[k]) / TURN), fade = turned < 9 ? Math.abs(1 - 2 * u) : 1, slide = turned < 9 ? dir * 14 * (u < 0.5 ? -2 * u : 2 - 2 * u) : 0, near = at && at[0] > q.left - 20 && at[0] < q.right + 20 && at[1] > q.top - 20 && at[1] < q.bottom + 20;
        const wx = near ? clamp((at[0] - q.left) / q.width * 2 - 1, -1, 1) * mix(0.2, 0.03, WEIGHT) : WEIGHT > 0.2 ? 0 : mx * 0.09 + 0.04 * (k - 1), wy = near ? clamp((at[1] - q.top) / q.height * 2 - 1, -1, 1) * mix(0.17, 0.028, WEIGHT) : WEIGHT > 0.2 ? 0 : my * 0.08 - 0.06;
        tilt[k][0] = mix(tilt[k][0], wx, soft); tilt[k][1] = mix(tilt[k][1], wy, soft); pop[k] = mix(pop[k], near ? 1 : 0, soft);
        if (Math.abs(tilt[k][0] - wx) + Math.abs(tilt[k][1] - wy) > 0.003) busy = true;
        const z = 1 + pop[k] * 0.025; s = [q.left + q.width / 2 + slide, q.top + q.height / 2 - pop[k] * 6, q.width / 2 * z, q.height / 2 * z];
        x = [tilt[k][0], tilt[k][1], 1, opening ? (opening.a === a ? 1 - ease(20, 170, opening.go ? performance.now() - opening.go : 0) : Math.max(0, 1 - (performance.now() - opening.t) / 200)) : 1]; if (opening) busy = true; x[3] *= fade * fade * (3 - 2 * fade);
        if (intro < 1) { const e = ease(0.3, 0.54, intro); x[3] *= e; s[1] += (1 - e) * 26; }
        drawn[k] = { left: s[0] - s[2] * x[2], top: s[1] - s[3], width: s[2] * 2 * x[2], height: s[3] * 2 };
      }
      S.push(s); X.push(x); C.push(c ? c.crop : [0, 0, 1, 1]); gl.activeTexture(gl.TEXTURE1 + k); gl.bindTexture(gl.TEXTURE_2D, c ? c.t : blank);
    }
    if (top !== topNow) { topNow = top; cv.style.transform = `translate3d(0,${top}px,0)`; }   // after every measurement, so the page is laid out once a frame
    if (calm <= STILL) { still = false; sendFlow(); } else still = true;
    const L = [-0.62 + mx * 0.7, -0.78 + my * 0.45], ll = Math.hypot(...L);
    gl.uniform2f(U('R'), V, H); gl.uniform3f(U('O'), up, CH, cv.height / CH); gl.uniform1f(U('night'), night); gl.uniform1f(U('K0'), WEIGHT); gl.uniform1f(U('air'), still ? 0 : 1); gl.uniform1f(U('bloom'), intro < 1 ? 0.55 * (1 - ease(0, 0.3, intro)) : 0); gl.uniform2f(U('Lt'), L[0] / ll, L[1] / ll);
    gl.uniform1f(U('nP'), P.length); gl.uniform1f(U('nD'), D.length); if (P.length) { f4('P', P); f4('Q', Q); } if (D.length) { f4('D', D); f4('E', E); }
    f4('S', S); f4('X', X); f4('C', C); gl.drawArrays(gl.TRIANGLES, 0, 3);
    return busy;
  };
  const loop = (now) => {
    if (dead) { running = false; return; }
    const raw = now - lt, dt = Math.min(0.05, raw / 1000); lt = now;
    if (raw < 250 && running) { slow += raw > 26 ? 1 : 0; seenFrames += 1; if (seenFrames >= 60) { if (slow > 26 && cap > 0.6) { cap = Math.max(0.6, Math.min(pr, cap) * 0.78); size(); } slow = seenFrames = 0; } }
    awake -= dt; stir(dt);
    mx += (ax - mx) * (1 - Math.exp(-dt / 0.22)); my += (ay - my) * (1 - Math.exp(-dt / 0.22));
    const dark = root.classList.contains('is-dusk') || root.classList.contains('is-dark') ? 1 : 0; if (night < 0) night = dark; night += clamp(dark - night, -dt / 0.6, dt / 0.6);
    if (intro < 1) { intro = Math.min(1, intro + dt / (rush ? 0.5 : 1.7)); if (intro > 0.1) root.classList.remove('lens-wait'); if (intro > 0.3) root.classList.remove('is-rising'); }
    if (turned < 9 && !opening) { turned += dt; for (let k = 0; k < SET; k += 1) if (slot[k] !== set && turned - lag[k] >= TURN / 2) putSlot(k, set); if (turned > TURN + Math.max(...lag)) { turned = 9; const d = pend % sets; pend = 0; if (d) flip(d); } }
    const busy = draw(dt);
    if (awake > 0 || busy || intro < 1 || turned < 9 || !still || Math.abs(dark - night) > 0.001 || Math.abs(ax - mx) + Math.abs(ay - my) > 0.004) requestAnimationFrame(loop); else running = false;
  };
  const wake = (s = 0.4) => { awake = Math.max(awake, s); if (!running) { running = true; if (dead) { running = false; return; } lt = performance.now(); requestAnimationFrame(loop); } };

  // ---------- the arrows: each block fades to the next work
  const flip = (d) => {
    dir = Math.sign(d); turned = 0; set = nth(set + d); let n = 0; works.forEach(casting);
    for (let k = 0; k < SET; k += 1) { const a = works[slot[k] * SET + k], q = a && a.getBoundingClientRect(); lag[k] = q && q.bottom > 0 && q.top < H ? LAG * n++ : 0; }   // only the blocks in view wait for each other
    label(); wake(1.4);
  };
  turn = (d) => { if (opening) return; if (dead) plainTurn(d); else if (turned < 9) { pend += d; label(); } else flip(d); };

  // ---------- opening a work: the block breaks into grains, and they settle into the full picture
  let bail = 0;
  const restore = () => {   // back from the project page, or the project page never came
    clearTimeout(bail); try { sessionStorage.removeItem('mh-open'); } catch (_) {}
    if (opening) { const x = opening.g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    opening = null; turned = 9; pend = 0; root.classList.remove('is-opening'); $$('.scatter, .scatter-veil').forEach((x) => x.remove()); if (works.length) { putSet(); label(); } wake(1);
  };
  const scatter = (a, href) => {
    const c = cast.get(a), layer = document.createElement('canvas'); layer.className = 'scatter'; layer.setAttribute('aria-hidden', 'true');
    const g = c && layer.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: false }); if (!g) return false;
    const k = Math.min(devicePixelRatio || 1, 1.5), full = new Image(), W = V, T = innerHeight; let ready = false;
    if (strip()) { const q = $('img', a).getBoundingClientRect(), B = q.width / q.height, w = Math.min(1, B / c.A), h = Math.min(1, c.A / B), p = place(a); c.crop = [(1 - w) * p[0], (1 - h) * p[1], w, h]; }   // cut as the page cuts it
    opening = { a, t: performance.now(), g }; root.classList.add('is-opening'); document.body.append(layer); layer.width = W * k; layer.height = T * k; layer.style.width = `${W}px`; layer.style.height = `${T}px`;
    const go = () => {
      const q = (!strip() && drawn[works.indexOf(a) % SET]) || $('img', a).getBoundingClientRect(), img = ready ? full : c.o, iw = img.naturalWidth, ih = img.naturalHeight, s = Math.min(W * 0.84 / iw, T * 0.74 / ih), w = iw * s, h = ih * s, x = (W - w) / 2, y = (T - h) / 2 + 24;
      const shrink = (i, sx, sy, sw, sh) => { const o = document.createElement('canvas'); o.width = 512; o.height = 512; o.getContext('2d').drawImage(i, sx, sy, sw, sh, 0, 0, 512, 512); return o; };
      const u = program(g, GRAIN_V, GRAIN_F), cols = W < 800 ? 120 : 220, rows = W < 800 ? 110 : 170, n = cols * rows, pts = new Float32Array(n * 4);
      for (let i = 0; i < n; i += 1) { pts[i * 4] = (i % cols + 0.5) / cols; pts[i * 4 + 1] = (Math.floor(i / cols) + 0.5) / rows; pts[i * 4 + 2] = Math.random(); pts[i * 4 + 3] = Math.random(); }
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, pts, g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
      texture(g, 0, shrink(c.o, c.crop[0] * c.o.naturalWidth, c.crop[1] * c.o.naturalHeight, c.crop[2] * c.o.naturalWidth, c.crop[3] * c.o.naturalHeight)); texture(g, 1, shrink(img, 0, 0, iw, ih)); g.uniform1i(u('tA'), 0); g.uniform1i(u('tD'), 1);
      g.viewport(0, 0, layer.width, layer.height); g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
      const veil = new Image(); veil.className = 'scatter-veil'; veil.src = img.src; veil.alt = ''; Object.assign(veil.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); document.body.append(veil);
      const t0 = performance.now(); let done = false; opening.go = t0; wake(3);
      const tick = (now) => {
        if (!opening || opening.g !== g) return;
        const o = Math.min(1, (now - t0) / 600), t = ease(0, 1, o) * 0.5 + o * 0.5; g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
        g.uniform2f(u('R'), W, T); g.uniform1f(u('T'), o * 1.5); g.uniform1f(u('pr'), k); g.uniform1f(u('t'), t); g.uniform4f(u('rA'), q.left, q.top, q.width, q.height); g.uniform4f(u('rD'), x, y, w, h);
        g.uniform1f(u('cs'), mix(Math.max(q.width / cols, q.height / rows), Math.max(w / cols, h / rows), clamp(t * 1.4 - 0.2))); g.drawArrays(g.POINTS, 0, n); veil.style.opacity = ease(0.72, 0.96, o);
        if (o < 1) requestAnimationFrame(tick); else if (!done) { done = true; try { sessionStorage.setItem('mh-open', '1'); } catch (_) {} location.href = href; bail = setTimeout(restore, 8000); }
      };
      requestAnimationFrame(tick);
    };
    full.src = a.dataset.full; const wait = new Promise((r) => { setTimeout(r, 120); }); Promise.race([full.decode().then(() => { ready = true; }).catch(() => {}), wait]).then(() => { try { go(); } catch (_) { location.href = href; } });
    return true;
  };
  works.forEach((a) => a.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (opening) { e.preventDefault(); return; }
    if (scatter(a, a.getAttribute('href'))) e.preventDefault();
  }));
  addEventListener('pageshow', (e) => { if (e.persisted && opening) restore(); wake(1); });
  works.forEach((a) => ['pointerenter', 'focus'].forEach((t) => a.addEventListener(t, () => { if (a.dataset.full && cast.has(a)) new Image().src = a.dataset.full; }, { once: true })));   // the full picture is ready before the click

  // ---------- first visit: the orange sun rises, then takes its place behind the card
  if (bests && !location.hash && scrollY < 20) { let seen = ''; try { seen = sessionStorage.getItem('mh-sun'); sessionStorage.setItem('mh-sun', '1'); } catch (_) {} if (!seen) { intro = 0; root.classList.add('is-rising'); if (!performance.getEntriesByType('paint').length) root.classList.add('lens-wait'); setTimeout(() => root.classList.remove('lens-wait'), 400); setTimeout(() => root.classList.remove('is-rising'), 2500); } }
  ['wheel', 'keydown', 'touchstart', 'pointerdown'].forEach((t) => addEventListener(t, () => { rush = true; root.classList.remove('lens-wait'); }, { passive: true }));

  addEventListener('scroll', () => { was = null; if (scrollY > 20) rush = true; wake(0.35); }, { passive: true });
  addEventListener('pointermove', (e) => { at = [e.clientX, e.clientY]; if (e.pointerType === 'mouse') { ax = e.clientX / V * 2 - 1; ay = e.clientY / H * 2 - 1; } wake(0.3); }, { passive: true });
  const gone = () => { at = was = null; wake(0.5); }; root.addEventListener('pointerleave', gone); ['pointerup', 'pointercancel'].forEach((t) => addEventListener(t, (e) => { if (e.pointerType !== 'mouse') gone(); }, { passive: true }));
  let sized = 0; const coarse = matchMedia('(pointer: coarse)');   // a phone's address bar may come and go without a new canvas
  const fit = () => { const tall = Math.abs(innerHeight - H); if (root.clientWidth !== V || (devicePixelRatio || 1) !== dpr || tall > (coarse.matches ? 170 : 90)) { size(); if (night >= 0) draw(0); } measure(); wake(0.6); };
  addEventListener('resize', fit); new ResizeObserver(() => { cancelAnimationFrame(sized); sized = requestAnimationFrame(fit); }).observe($('main'));
  new MutationObserver(() => wake(1)).observe(root, { attributes: true, attributeFilter: ['class', 'lang'] });
  ['transitionrun', 'animationstart', 'click'].forEach((t) => document.addEventListener(t, () => wake(1), { passive: true }));
  cv.addEventListener('webglcontextlost', () => { dead = true; turned = 9; set = nth(set + pend); pend = 0; putSet(); label(); root.classList.remove('has-lens', 'lens-wait', 'is-rising'); cv.remove(); works.forEach((a) => a.classList.remove('is-cast')); });
  ready = () => works.forEach(casting);
  size(); measure(); works.slice(0, SET).forEach(casting); setTimeout(() => works.forEach(casting), 2600); wake(2);
})();
