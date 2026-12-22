// Page de téléchargement CapoQuest : cercles de feu (WebGL) et Capo en vol (vidéo à fond transparent).
(() => {
  const $ = s => document.querySelector(s);
  const scene = $('#scene'), stores = [...document.querySelectorAll('.store')];
  const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;

  // --- Quel cercle est actif ? ---
  // Souris ou clavier : il tourne au survol, le clic ouvre le store aussitôt.
  // Doigt : rien ne tourne au départ ; au toucher, il accélère pendant DUREE puis le store s'ouvre.
  const DUREE = 2000;
  let actif = -1;
  function activer(i) {
    actif = i;
    stores.forEach((s, k) => s.classList.toggle('actif', k === i));
    $('#capo').style.transform = i < 0 || calme ? '' : `translateX(${i ? 3 : -3}%) rotate(${i ? 4 : -4}deg)`;
  }
  let depart = 0, minuteur = 0, doigt = false; // depart : heure du toucher, 0 si aucun lancement en cours
  function annuler() { clearTimeout(minuteur); depart = 0; activer(-1); }
  addEventListener('pointerdown', e => { doigt = e.pointerType === 'touch'; }, true);
  stores.forEach((s, i) => {
    s.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') activer(i); });
    s.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') activer(-1); });
    s.addEventListener('focus', () => { if (s.matches(':focus-visible') && !depart) activer(i); });
    s.addEventListener('blur', () => { if (!depart) activer(-1); });
    s.addEventListener('click', e => {
      if (!e.isTrusted || !doigt || calme) return; // le clic lancé par le minuteur passe ici
      e.preventDefault();
      if (depart && actif === i) return; // déjà en train de s'ouvrir
      clearTimeout(minuteur);
      activer(i); depart = performance.now();
      minuteur = setTimeout(() => { s.click(); minuteur = setTimeout(annuler, 1500); }, DUREE);
    });
  });
  addEventListener('pageshow', e => { if (e.persisted) annuler(); }); // retour depuis le store
  if (!calme && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => {
    $('#fond').style.transform = `translate(${(.5 - e.clientX / innerWidth) * 1.6}%,${(.5 - e.clientY / innerHeight) * 1.6}%)`;
  });

  // --- Outils WebGL ---
  // Les fichiers passent par un blob : la page marche ainsi aussi dans un cadre isolé.
  const charger = async (url, type) => URL.createObjectURL(new Blob([await (await fetch(url)).arrayBuffer()], {type}));
  function programme(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return n => n ? gl.getUniformLocation(p, n) : p;
  }
  function texture(gl) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  // --- Cercles de feu ---
  const VS_FEU = `attribute vec2 a;uniform vec2 centre,taille;varying vec2 p;
    void main(){p=a;gl_Position=vec4(centre+a*taille,0.,1.);}`;
  const FS_FEU = `precision highp float;varying vec2 p;uniform sampler2D t;uniform float temps,angle,vitesse,force,reflet;
    float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
    float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
      return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    vec3 cercle(vec2 q,float a){float c=cos(a),s=sin(a);q=mat2(c,-s,s,c)*q;
      return texture2D(t,q*.5+.5).rgb*step(max(abs(q.x),abs(q.y)),1.);}
    void main(){
      float r=length(p);if(r>1.||r<.3)discard;
      // les flammes ondulent et montent
      vec2 m=vec2(n(p*5.+vec2(0.,-temps*2.6)),n(p*5.+vec2(7.3,-temps*2.9)))-.5;
      m+=.5*(vec2(n(p*12.+vec2(3.,-temps*5.)),n(p*12.+vec2(9.,-temps*5.4)))-.5);
      vec2 q=p+m*mix(.03,.13,smoothstep(.55,.95,r))*(1.+reflet*1.6);
      // deux couches qui se relaient : la forme des flammes change sans cesse
      float k=smoothstep(.3,.7,n(p*3.+vec2(temps*.8,-temps*1.3)));
      vec3 c=mix(cercle(q,angle),cercle(q,angle*1.12+2.2),k);
      // traînée quand le cercle tourne vite
      float v=vitesse*.045;
      c=mix(c,max(c,(cercle(q,angle-v)+cercle(q,angle-v*2.)+cercle(q,angle-v*3.))*.42),min(abs(vitesse),1.));
      c*=(.86+.28*n(vec2(temps*4.,1.)))*force;
      c*=1.-smoothstep(.86,1.,r);
      if(reflet>.5)c*=.34*smoothstep(-.2,.9,-p.y)*(.6+.8*n(p*vec2(4.,22.)));
      gl_FragColor=vec4(c,1.);}`;
  const VS_ET = `attribute vec3 a;uniform float ratio;varying float v;void main(){v=a.z;gl_Position=vec4(a.xy,0.,1.);gl_PointSize=ratio*(1.5+3.*a.z);}`;
  const FS_ET = `precision mediump float;varying float v;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.55*v+.12,.12*v)*v*smoothstep(1.,.1,d),1.);}`;

  async function feu() {
    const cv = $('#feu'), gl = cv.getContext('webgl', {alpha: false, antialias: false});
    if (!gl) return;
    const pf = programme(gl, VS_FEU, FS_FEU), pe = programme(gl, VS_ET, FS_ET);
    const img = new Image(); img.src = await charger('assets/cercle.jpg', 'image/jpeg'); await img.decode();
    texture(gl); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    const carre = gl.createBuffer(), points = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, carre);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const u = Object.fromEntries(['centre', 'taille', 'temps', 'angle', 'vitesse', 'force', 'reflet'].map(n => [n, gl.getUniformLocation(pf(), n)]));
    const uRatio = pe('ratio');

    let W, H, ratio, cercles;
    const etat = stores.map((_, i) => ({angle: i * 1.3, vitesse: 0, force: 1}));
    function mesurer() {
      ratio = Math.min(devicePixelRatio || 1, 1.5);
      W = scene.clientWidth; H = scene.clientHeight; cv.width = W * ratio; cv.height = H * ratio;
      cercles = stores.map(s => ({x: s.offsetLeft, y: s.offsetTop, r: s.offsetWidth / 2}));
    }
    new ResizeObserver(mesurer).observe(scene); mesurer();

    const braises = [];
    function semer(i, dt) {
      const e = etat[i], c = cercles[i], sens = i ? 1 : -1;
      let nb = dt * (9 + 85 * Math.abs(e.vitesse) / 3.2);
      while (nb > 0 && braises.length < 260) {
        if (nb < 1 && Math.random() > nb) break;
        nb--;
        const a = Math.random() * 6.283, R = c.r * (1 + Math.random() * .18), w = Math.abs(e.vitesse) * c.r * .8;
        braises.push({x: c.x + Math.cos(a) * R, y: c.y + Math.sin(a) * R,
          vx: -Math.sin(a) * w * sens + (Math.random() - .5) * 30, vy: Math.cos(a) * w * sens - 25 - Math.random() * 45, vie: 1, d: .8 + Math.random() * 1.4});
      }
    }

    let avant = performance.now();
    function image(t) {
      const dt = Math.min((t - avant) / 1000, .05); avant = t;
      gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(pf());
      gl.bindBuffer(gl.ARRAY_BUFFER, carre); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(u.temps, calme ? 1 : t / 1000 % 1000);
      etat.forEach((e, i) => {
        const on = i === actif, c = cercles[i], sens = i ? 1 : -1;
        // démarrage progressif, puis le cercle ralentit en douceur quand on le quitte
        const elan = on && depart ? Math.min((performance.now() - depart) / DUREE, 1) : 0;
        if (elan) e.vitesse = Math.max(e.vitesse, .6 + 13 * elan * elan); // toucher : accélération continue
        else e.vitesse += ((on && !calme ? 3.2 : 0) - e.vitesse) * (1 - Math.exp(-dt * (on ? 3 : 1.6)));
        e.force += ((on ? 1.25 + .5 * elan : 1) - e.force) * (1 - Math.exp(-dt * 5));
        e.angle += e.vitesse * sens * dt;
        const cote = c.r / .66 * (1 + .03 * (e.force - 1) / .25);
        gl.uniform1f(u.angle, e.angle); gl.uniform1f(u.vitesse, e.vitesse * sens / 3.2);
        gl.uniform1f(u.force, e.force);
        const dessiner = (y, ty, reflet) => {
          gl.uniform1f(u.reflet, reflet);
          gl.uniform2f(u.centre, c.x / W * 2 - 1, 1 - y / H * 2);
          gl.uniform2f(u.taille, cote / W * 2, ty / H * 2);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
        dessiner(c.y, cote, 0);
        dessiner(c.y + c.r * 1.75, -cote * .55, 1); // reflet au sol
        if (!calme) semer(i, dt);
      });
      const pts = [];
      for (let i = braises.length; i--;) {
        const b = braises[i];
        b.vie -= dt / b.d;
        if (b.vie <= 0) { braises.splice(i, 1); continue; }
        b.vx *= 1 - dt * 1.2; b.vy -= dt * 30;
        b.x += b.vx * dt; b.y += b.vy * dt;
        pts.push(b.x / W * 2 - 1, 1 - b.y / H * 2, b.vie);
      }
      if (pts.length) {
        gl.useProgram(pe()); gl.uniform1f(uRatio, ratio);
        gl.bindBuffer(gl.ARRAY_BUFFER, points); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, pts.length / 3);
      }
      requestAnimationFrame(image);
    }
    cv.addEventListener('webglcontextlost', () => scene.classList.remove('gl'));
    scene.classList.add('gl');
    requestAnimationFrame(image);
  }

  // --- Capo : la moitié haute de la vidéo porte l'image, la moitié basse sa transparence ---
  // Capo bouge dès l'ouverture, sans aucun geste. Si le téléphone refuse la lecture automatique
  // (mode économie d'énergie...), une image animée, jamais bloquée, prend le relais.
  let releve = false;
  function relais() {
    if (releve) return;
    releve = true;
    const anime = new Image();
    anime.onload = () => { $('#vol img').src = anime.src; $('#vol').classList.remove('video'); };
    anime.src = 'assets/capo-anime.webp';
  }
  async function capo() {
    const cv = $('#vol canvas'), gl = cv.getContext('webgl', {premultipliedAlpha: true});
    if (!gl) return relais();
    const p = programme(gl, `attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}`,
      `precision mediump float;varying vec2 v;uniform sampler2D t;void main(){
        float y=1.-v.y;vec3 c=texture2D(t,vec2(v.x,min(y*.5,.499))).rgb;float a=texture2D(t,vec2(v.x,max(.5+y*.5,.501))).r;
        a=smoothstep(.06,.94,a);gl_FragColor=vec4(min(c,vec3(a)),a);}`);
    gl.useProgram(p()); texture(gl);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p(), 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const v = document.createElement('video');
    v.muted = v.defaultMuted = v.loop = v.autoplay = v.playsInline = true;
    for (const a of ['muted', 'autoplay', 'playsinline']) v.setAttribute(a, '');
    v.style.cssText = 'width:2px;height:2px;opacity:.01'; // présente dans la page : iOS l'exige pour la lire seule
    $('#vol').append(v);
    v.src = await charger('assets/capo.mp4', 'video/mp4');
    const lire = () => v.play().catch(e => { if (e.name !== 'AbortError') relais(); });
    document.addEventListener('visibilitychange', () => document.hidden || releve || lire());
    let pret = false;
    (function image() {
      if (releve) { v.remove(); return; }
      if (v.readyState >= 2 && v.currentTime > 0) {
        if (!pret) { pret = true; cv.width = v.videoWidth; cv.height = v.videoHeight / 2; gl.viewport(0, 0, cv.width, cv.height); $('#vol').classList.add('video'); }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      requestAnimationFrame(image);
    })();
    lire();
    setTimeout(() => { if (!pret && !document.hidden) relais(); }, 1500);
  }

  feu().catch(e => console.warn('feu', e));
  capo().catch(e => { console.warn('capo', e); relais(); });
})();
