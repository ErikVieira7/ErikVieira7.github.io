/* Cena 3D do site. Uma função, pose(p), desenha tudo a partir de um número:
   0 = abertura com a logo, 1 = título na estrada, 2 a 5 = uma tela do app por parada.
   Se algo falhar, a página continua na versão plana. */
(() => {
const $ = id => document.getElementById(id);
const viagem = $('viagem'), palco = $('palco'), topo = $('topo'), anel = $('anel');
const passos = [...document.querySelectorAll('.passo')];
const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const suave = (a, b, v) => { const t = lim((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

const lib = document.createElement('script');
lib.src = 'three.min.js';
lib.onload = async () => {
  try {
    // Cópias fora da página: em uma imagem visível, width é o tamanho na tela, e a textura sairia vazia.
    const imgs = ['vale', 'painel', 'postos', 'historico'].map(n => Object.assign(new Image(), { src: $('i-' + n).src }));
    await Promise.all(imgs.map(i => i.decode()));
    await montar(window.THREE, imgs);
  } catch (e) {
    document.documentElement.classList.remove('tres');
    console.warn('Sem 3D, versão plana:', e.message);
  }
};
document.head.append(lib);

async function montar(T, imgs) {
  const r = new T.WebGLRenderer({ canvas: palco.querySelector('canvas'), antialias: true, alpha: true });
  r.outputEncoding = T.sRGBEncoding;
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFSoftShadowMap;
  const cena = new T.Scene();
  const cam = new T.PerspectiveCamera(35, 1, .1, 400);
  const meia = d => Math.tan(17.5 * Math.PI / 180) * d; // meia altura visível à distância d

  // Estúdio: painéis de luz que só existem nos reflexos.
  {
    const est = new T.Scene();
    const luz = (x, y, z, w, h, d, c, f) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(f) }));
      m.position.set(x, y, z); est.add(m);
    };
    est.add(new T.Mesh(new T.SphereGeometry(30), new T.MeshBasicMaterial({ color: 0x39424c, side: T.BackSide })));
    luz(0, 12, 2, 14, .2, 10, 0xffffff, 7);
    luz(-13, 3, 6, .2, 9, 7, 0xffffff, 5);
    luz(13, 1, 4, .2, 12, 3, 0xdfffee, 4);
    luz(0, -11, 6, 12, .2, 8, 0x5ce8a4, .5);
    cena.environment = new T.PMREMGenerator(r).fromScene(est, .02).texture;
  }
  const sol = new T.DirectionalLight(0xffffff, 1.1);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  sol.shadow.radius = 7;
  sol.shadow.bias = -.0005;
  Object.assign(sol.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
  cena.add(sol, sol.target);

  const tela = (w, h, pinta) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    pinta(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = r.capabilities.getMaxAnisotropy();
    return t;
  };
  let semente = 7;
  const acaso = () => (semente = semente * 16807 % 2147483647) / 2147483647;

  /* ---------- A logo: um perfil arredondado girado em torno do centro ---------- */
  const perfil = [];
  {
    const cx = .835, w = .16, d = .16, c = .06;
    [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => {
      for (let i = 0; i <= 6; i++) {
        const a = (q + i / 6) * Math.PI / 2;
        perfil.push(new T.Vector2(cx + sx * (w - c) + c * Math.cos(a), sy * (d - c) + c * Math.sin(a)));
      }
    });
    perfil.push(perfil[0].clone());
    perfil.reverse();
  }
  const pecaGeo = (ini, tam) => {
    const g = new T.LatheGeometry(perfil, Math.max(8, Math.round(tam * 26)), ini, tam);
    g.rotateX(Math.PI / 2);
    if (tam > 6.28) return [g];
    const tampas = [ini, ini + tam].map((a, lado) => {
      const s = new T.ShapeGeometry(new T.Shape(perfil)), p = s.attributes.position, n = s.attributes.normal, k = lado ? 1 : -1;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        p.setXYZ(i, x * Math.sin(a), -x * Math.cos(a), y);
        n.setXYZ(i, k * Math.cos(a), k * Math.sin(a), 0);
      }
      return s;
    });
    return [g, ...tampas];
  };
  const louca = (cor, r0, luz) => new T.MeshPhysicalMaterial({ color: cor, roughness: r0, clearcoat: .7, clearcoatRoughness: .18, side: T.DoubleSide, envMapIntensity: luz, fog: false });
  const matCusto = louca(0xe9efec, .36, .5), matSobra = louca(0x08b061, .5, .28);
  const logo = new T.Group(), custo = new T.Group(), sobra = new T.Group();
  logo.add(custo, sobra); cena.add(logo);
  const vestir = (grupo, geos, mat) => {
    grupo.children.forEach(m => m.geometry.dispose());
    grupo.clear();
    geos.forEach(g => { const m = new T.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; grupo.add(m); });
  };
  let fatia = 0;
  const moldar = f => {
    fatia = f;
    const h = f * Math.PI, folga = f > 0 && f < 1 ? .035 : 0;
    vestir(sobra, f > .003 ? pecaGeo(Math.PI / 2 - h + folga, Math.max(.02, 2 * (h - folga))) : [], matSobra);
    vestir(custo, f < .997 ? pecaGeo(Math.PI / 2 + h + folga, Math.max(.02, 2 * (Math.PI - h - folga))) : [], matCusto);
  };
  const parede = new T.Mesh(new T.PlaneGeometry(40, 30), new T.ShadowMaterial({ opacity: .34, fog: false }));
  parede.receiveShadow = true;
  cena.add(parede);

  /* ---------- A estrada ---------- */
  const noite = new T.Color(0x0e1217), verde = new T.Color(0x0b5a3c), fundo = verde.clone();
  cena.fog = new T.Fog(0x0b5a3c, 1, 2);
  const estrada = new T.Group(); cena.add(estrada);
  const CHAO = -1.32;
  const pista = tela(1024, 1024, (c, w, h) => {
    c.fillStyle = '#23282f'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const v = 26 + acaso() * 44 | 0; c.fillStyle = `rgba(${v},${v + 4},${v + 9},.5)`; c.fillRect(acaso() * w, acaso() * h, 2, 3); }
    c.fillStyle = 'rgba(12,14,18,.35)'; [.2, .36, .64, .8].forEach(x => c.fillRect(w * x - 34, 0, 68, h));
    c.fillStyle = '#f0f2f4'; c.fillRect(w * .045, 0, 13, h); c.fillRect(w * .955 - 13, 0, 13, h);
    c.fillStyle = '#ffce33'; [0, .5].forEach(y => c.fillRect(w / 2 - 8, h * y, 16, h * .24));
  });
  pista.wrapT = T.RepeatWrapping; pista.repeat.set(1, 200 / 14);
  const chao = new T.Mesh(new T.PlaneGeometry(9.4, 200), new T.MeshStandardMaterial({ map: pista, roughness: .62, metalness: .1, envMapIntensity: .5 }));
  chao.rotation.x = -Math.PI / 2; chao.position.set(0, CHAO, -100);
  const mato = new T.Mesh(new T.PlaneGeometry(400, 200), new T.MeshBasicMaterial({ color: 0x04060a }));
  mato.rotation.x = -Math.PI / 2; mato.position.set(0, CHAO - .02, -100);
  estrada.add(chao, mato);

  // Morros com luzes de casas no horizonte.
  const morros = new T.Mesh(new T.PlaneGeometry(300, 37.5), new T.MeshBasicMaterial({
    transparent: true, fog: false, depthWrite: false, toneMapped: false,
    map: tela(2048, 256, (c, w, h) => {
      const cume = (x, k) => h * (.60 - .16 * Math.sin(x * .0052 + k) - .13 * Math.sin(x * .0127 + k * 2.3) - .05 * Math.sin(x * .031 + k));
      [['#1c2632', .4], ['#131a23', 3.1]].forEach(([cor, k], j) => {
        c.fillStyle = cor; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 4) c.lineTo(x, cume(x, k) + j * 42);
        c.lineTo(w, h); c.fill();
        for (let i = 0; i < 420; i++) {
          const x = acaso() * w, y0 = cume(x, k) + j * 42, y = y0 + 8 + (h - y0) * Math.sqrt(acaso());
          c.fillStyle = `rgba(255,${200 + acaso() * 40 | 0},${130 + acaso() * 70 | 0},${.15 + acaso() * .6})`;
          c.fillRect(x, y, 2.4, 2);
        }
      });
    }),
  }));
  morros.position.set(0, CHAO + 17, -190); estrada.add(morros);

  // Postes dos dois lados. A câmera olha sempre para -z, então os brilhos são planos comuns.
  const N = 22, ESP = 15;
  const metal = new T.MeshStandardMaterial({ color: 0x20262d, metalness: .3, roughness: .8, envMapIntensity: .35 });
  const mast = new T.InstancedMesh(new T.CylinderGeometry(.04, .065, 6, 8), metal, N);
  const braco = new T.InstancedMesh(new T.BoxGeometry(1.7, .05, .05), metal, N);
  const brilho = tela(128, 128, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#fff'); g.addColorStop(.12, '#ffe3b0'); g.addColorStop(.4, '#5a3d16'); g.addColorStop(1, '#000');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  });
  // Soma luz sem mexer no alfa: com fundo transparente, o modo aditivo comum pintaria quadrados pretos.
  const soma = { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
  const claro = cor => new T.MeshBasicMaterial({ map: brilho, color: cor, transparent: true, depthWrite: false, fog: false, toneMapped: false, ...soma });
  const lampada = new T.InstancedMesh(new T.PlaneGeometry(2.6, 2.6), claro(0xffffff), N);
  const poca = new T.InstancedMesh(new T.PlaneGeometry(9, 12).rotateX(-Math.PI / 2), claro(0x8a6a3a), N);
  [mast, braco, lampada, poca].forEach(m => { m.frustumCulled = false; estrada.add(m); });
  const M = new T.Matrix4(), tinta = new T.Color();
  const postes = (dist, forca) => {
    for (let i = 0; i < N; i++) {
      const lado = i % 2 ? 1 : -1;
      const z = -(((i * ESP / 2 - dist) % (N * ESP / 2)) + N * ESP / 2) % (N * ESP / 2) + 2;
      const f = forca * suave(150, 40, -z) * suave(2, -7, z);
      mast.setMatrixAt(i, M.makeTranslation(lado * 6, CHAO + 3, z));
      braco.setMatrixAt(i, M.makeTranslation(lado * 5.2, CHAO + 6, z));
      lampada.setMatrixAt(i, M.makeTranslation(lado * 4.4, CHAO + 5.9, z + .1));
      poca.setMatrixAt(i, M.makeTranslation(lado * 3.2, CHAO + .015, z));
      lampada.setColorAt(i, tinta.setScalar(f)); poca.setColorAt(i, tinta.setScalar(f * .8));
    }
    [mast, braco, lampada, poca].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  };

  /* ---------- O celular ---------- */
  const redondo = (w, h, c) => {
    const s = new T.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.absarc(x - c, -y + c, c, -Math.PI / 2, 0);
    s.lineTo(x, y - c); s.absarc(x - c, y - c, c, 0, Math.PI / 2);
    s.lineTo(-x + c, y); s.absarc(-x + c, y - c, c, Math.PI / 2, Math.PI);
    s.lineTo(-x, -y + c); s.absarc(-x + c, -y + c, c, Math.PI, Math.PI * 1.5);
    return s;
  };
  // Folha de cantos redondos que mostra o recorte [u0, v0, u1, v1] da imagem (v de cima para baixo).
  const folha = (w, h, c, [u0, v0, u1, v1] = [0, 0, 1, 1]) => {
    const g = new T.ShapeGeometry(redondo(w, h, c), 16), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, mix(u0, u1, p.getX(i) / w + .5), 1 - mix(v1, v0, p.getY(i) / h + .5));
    return g;
  };
  const foto = img => { const t = new T.Texture(img); t.encoding = T.sRGBEncoding; t.anisotropy = r.capabilities.getMaxAnisotropy(); t.needsUpdate = true; return t; };
  const [tVale, tPainel, tPostos, tHist] = imgs.map(foto);
  const mapa = tela(720, 1440, (c, w, h) => {
    c.fillStyle = '#171c23'; c.fillRect(0, 0, w, h);
    c.lineCap = c.lineJoin = 'round';
    const rua = (cor, l, pts) => { c.strokeStyle = cor; c.lineWidth = l; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x * w, y * h) : c.moveTo(x * w, y * h)); c.stroke(); };
    for (let i = -6; i < 16; i++) { rua('#262e38', 14, [[i * .14 - .3, 0], [i * .14 + .2, 1]]); rua('#262e38', 14, [[0, i * .07 + .06], [1, i * .07 - .08]]); }
    rua('#36414e', 34, [[.1, 1], [.3, .74], [.36, .5], [.8, .3], [.9, 0]]);
    rua('#36414e', 34, [[0, .62], [.33, .62], [1, .8]]);
    rua('#93b2ff', 16, [[.2, .87], [.3, .74], [.345, .625], [.62, .7], [.8, .745]]);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(.2 * w, .87 * h, 30, 0, 7); c.fill();
    c.fillStyle = '#2b66ff'; c.beginPath(); c.arc(.2 * w, .87 * h, 21, 0, 7); c.fill();
  });

  const LW = .96, LH = 1.92, fone = new T.Group(); cena.add(fone);
  {
    const corpo = new T.ExtrudeGeometry(redondo(LW + .05, LH + .05, .125), { depth: .07, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, bevelSegments: 5, curveSegments: 24 });
    const m = new T.Mesh(corpo, new T.MeshPhysicalMaterial({ color: 0x747f8c, metalness: 1, roughness: .26, clearcoat: .4 }));
    m.position.z = -.09; fone.add(m);
    const vidro = new T.Mesh(folha(LW + .055, LH + .055, .128), new T.MeshBasicMaterial({ color: 0x040507 }));
    vidro.position.z = -.0005; fone.add(vidro);
  }
  // Folhas transparentes empilhadas: a ordem de pintura é fixa, e nenhuma esconde a de trás.
  let ordem = 0;
  const plano = (g, t, z, extra) => {
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, toneMapped: false, fog: false, transparent: true, depthWrite: false, ...extra }));
    m.position.z = z; m.renderOrder = ++ordem; fone.add(m); return m;
  };
  const visorG = folha(LW, LH, .1);
  const visorA = plano(visorG, mapa, .002), visorB = plano(visorG, mapa, .003);
  const reflexo = plano(visorG, tela(256, 512, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const g = c.createLinearGradient(0, 0, w, h * .62);
    g.addColorStop(.30, '#000'); g.addColorStop(.31, '#1b2026'); g.addColorStop(.52, '#0c0f12'); g.addColorStop(.53, '#000');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }), .004, { depthWrite: false, ...soma });
  // Telas por parada: 1 título, 2 oferta, 3 painel, 4 postos, 5 histórico.
  const visores = [mapa, mapa, mapa, tPostos, tHist];
  // As telas de postos e histórico vêm recortadas do topo; o visor usa a mesma proporção.
  const sombraT = tela(256, 256, (c, w) => { c.filter = 'blur(18px)'; c.fillStyle = '#000'; c.beginPath(); c.roundRect(38, 38, w - 76, w - 76, 26); c.fill(); });
  const cartao = (t, w, h, y, c, rec) => {
    const g = new T.Group(); g.position.y = y;
    const s = new T.Mesh(new T.PlaneGeometry(w * 1.42, h * 1.42), new T.MeshBasicMaterial({ map: sombraT, transparent: true, depthWrite: false, fog: false }));
    const m = new T.Mesh(folha(w, h, c, rec), new T.MeshBasicMaterial({ map: t, toneMapped: false, fog: false, transparent: true, depthWrite: false }));
    const borda = new T.Mesh(folha(w + .012, h + .012, c + .006), new T.MeshBasicMaterial({ color: 0x5b6777, fog: false, transparent: true, depthWrite: false }));
    borda.position.z = -.002;
    [s, borda, m].forEach(o => { o.renderOrder = ++ordem; });
    const corpo = new T.Group(); corpo.add(borda, m); g.add(s, corpo); fone.add(g);
    return { g, s, m, borda, corpo };
  };
  const P = window.RECORTES; // medidas das telas, gravadas na montagem do site
  const cartoes = [
    cartao(tVale, LW * P.vale.w, LW * P.vale.w * P.vale.r, LH * (.5 - P.vale.y), .062),
    cartao(tPainel, LW * P.painel.w, LW * P.painel.w * P.painel.r, LH * (.5 - P.painel.y), .062),
    cartao(tPostos, LW * P.postos.w, LW * P.postos.w * P.postos.r, LH * (.5 - P.postos.y), .045, P.postos.rec),
    cartao(tHist, LW * P.historico.w, LW * P.historico.w * P.historico.r, LH * (.5 - P.historico.y), .045, P.historico.rec),
  ];
  const halo = new T.Mesh(new T.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), claro(0x274a61));
  cena.add(halo);

  /* ---------- Pose ---------- */
  let L = 1, A = 1, H = 1, mx = 0, my = 0, abre = calmo.matches ? 1 : 0;
  const chave = k => {
    const largo = A > 1, dz = largo ? 4.8 : 5.9;
    if (k <= 1) return { x: 0, y: -.28, z: -13, ry: 0 };
    const lado = k % 2 ? -1 : 1;
    if (!largo) return { x: 0, y: .47, z: -dz, ry: -.32 * lado };
    return { x: lado * Math.min(1.5, meia(dz) * A * .5), y: 0, z: -dz, ry: -.46 * lado };
  };
  const pose = p => {
    const t = lim(p);
    /* cores */
    const n = suave(.3, .85, t);
    fundo.copy(verde).lerp(noite, n);
    palco.style.backgroundColor = '#' + fundo.getHexString();
    palco.style.setProperty('--luz', (1 - n).toFixed(3));
    cena.fog.color.copy(fundo);
    cena.fog.near = mix(1, 14, n); cena.fog.far = mix(3, 130, n * n);
    morros.material.opacity = suave(.5, 1, t);

    /* logo: parada no lugar do anel; na passagem, vem na direção de quem olha */
    logo.visible = t < .985; parede.visible = t < .3;
    if (logo.visible) {
      const a = anel.getBoundingClientRect(), s = palco.getBoundingClientRect(), D = 10;
      const x0 = ((a.left + a.width / 2 - s.left) / L * 2 - 1) * meia(D) * A;
      const y0 = (1 - (a.top + a.height / 2 - s.top) / H * 2) * meia(D);
      const R = a.width / H * meia(D) * .97, v = t * t * (3 - 2 * t), z = mix(-D, .4, t ** 1.7);
      logo.position.set(mix(x0, 0, Math.min(1, v * 1.25)), mix(y0, 0, Math.min(1, v * 1.25)), z);
      logo.scale.setScalar(R);
      const e = 1 - (1 - abre) ** 3;
      logo.rotation.set(.16 + my * .14 - t * .16, mix(-1.5, -.42, e) + mx * .22 + t * .42, t * 1.1);
      const meio = fatia > 0 && fatia < 1 ? 1 : 0;
      sobra.position.set(.085 * meio * mix(3.2, 1, e), 0, .1 * meio * mix(6, 1, e));
      custo.position.x = -.03 * meio;
      parede.position.set(0, 0, logo.position.z - R * .95);
      parede.material.opacity = .34 * (1 - suave(0, .25, t));
      sol.position.set(logo.position.x - 2.4, logo.position.y + 3.4, z + 6);
      sol.target.position.copy(logo.position);
    }

    /* estrada */
    estrada.visible = t > .3;
    const dist = p * 27;
    pista.offset.y = (dist / 14) % 1;
    if (estrada.visible) postes(dist, suave(.35, .8, t));
    sol.castShadow = t < .3;

    /* celular */
    fone.visible = halo.visible = p > .55;
    if (fone.visible) {
      const k = Math.min(5, Math.max(1, Math.floor(p))), f = p >= 5 ? 0 : lim(p - k), e = f * f * (3 - 2 * f);
      const a = chave(k), b = chave(Math.min(5, k + 1)), arco = k > 1 ? Math.sin(Math.PI * e) : 0;
      const longe = p < 1 ? mix(-60, 0, suave(.55, 1, p)) : 0;
      fone.position.set(mix(a.x, b.x, e), mix(a.y, b.y, e) + arco * .06, mix(a.z, b.z, e) - arco * 1.1 + longe);
      fone.rotation.set(-.05 + my * .06, mix(a.ry, b.ry, e) + mx * .12, arco * .16 * Math.sign(a.x - b.x || 1));
      visorA.material.map = visores[k - 1]; visorB.material.map = visores[Math.min(4, k)];
      visorB.material.opacity = suave(.45, .55, f);
      reflexo.position.x = 0;
      halo.position.set(fone.position.x, CHAO + .02, fone.position.z + .2);
      const zoom = A > 1 ? 1.26 : 1.4;
      cartoes.forEach((c, i) => {
        const l = 1 - suave(.06, .42, Math.abs(p - (i + 2)));
        c.g.visible = l > .002;
        if (!c.g.visible) return;
        c.corpo.position.z = .012 + .42 * l;
        c.corpo.scale.setScalar(mix(1, zoom, l));
        c.s.position.set(.03 * l, -.05 * l, .008);
        c.s.scale.setScalar(mix(.95, zoom * .98, l));
        c.s.material.opacity = .85 * l;
        const o = suave(0, .3, l); c.m.material.opacity = o; c.borda.material.opacity = o;
      });
    }
    cam.rotation.set(my * -.012, mx * -.02, 0);
  };
  const abertura = p => {
    const t = lim(p), some = 1 - suave(.08, .42, t);
    [...topo.children].forEach(el => { el.style.opacity = some; el.style.visibility = some < .02 ? 'hidden' : ''; });
  };

  /* ---------- Rolagem ---------- */
  const alvo = () => {
    const y = -viagem.getBoundingClientRect().top, alto = topo.offsetHeight, ini = Math.max(0, alto - H);
    if (y < alto) return lim((y - ini) / (alto - ini));
    const base = $('dia').offsetTop;
    for (let i = 0; i < passos.length; i++) {
      const a = base + passos[i].offsetTop, h = passos[i].offsetHeight;
      if (y < a + h) return 1 + i + (i === passos.length - 1 ? 0 : suave(.24, .96, (y - a) / h));
    }
    return passos.length;
  };
  const textos = () => passos.forEach((s, i) => {
    const b = s.getBoundingClientRect(), f = -b.top / b.height, q = s.firstElementChild;
    const o = Math.min(1 - suave(.01, i ? .5 : .24, b.top / H), i === passos.length - 1 ? 1 : 1 - suave(.26, .43, f));
    q.style.opacity = o; q.style.visibility = o < .02 ? 'hidden' : '';
  });

  let cur = 0, px = 0, py = 0, vivo = 0, sujo = true, antes = 0, visivel = true;
  const quadro = agora => {
    vivo = 0;
    const dt = Math.min(.05, (agora - antes) / 1000 || .016); antes = agora;
    const q = alvo(), seg = 1 - Math.exp(-dt * 8);
    if (calmo.matches) { cur = q < 1 ? (q > .5 ? 1 : 0) : Math.round(q); mx = my = 0; abre = 1; }
    else {
      cur = Math.abs(q - cur) < .0006 ? q : cur + (q - cur) * seg;
      mx += (px - mx) * seg * .7; my += (py - my) * seg * .7;
      if (abre < 1) abre = Math.min(1, abre + dt / 1.3);
    }
    textos(); abertura(cur); pose(cur); r.render(cena, cam);
    const mexe = cur !== q || Math.abs(px - mx) + Math.abs(py - my) > .004 || abre < 1;
    if (!calmo.matches && mexe && visivel) acordar();
  };
  const acordar = () => { if (!vivo && visivel) { if (performance.now() - antes > 200) antes = performance.now() - 16; vivo = requestAnimationFrame(quadro); } };
  const medir = () => {
    L = palco.clientWidth; H = palco.clientHeight; A = L / H;
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(L, H, false);
    cam.aspect = A; cam.updateProjectionMatrix(); acordar();
  };
  // Aquecimento: desenha uma vez cada trecho com o palco escondido, para a rolagem não engasgar na estreia.
  L = innerWidth; H = innerHeight; A = L / H;
  r.setSize(L, H, false); cam.aspect = A; cam.updateProjectionMatrix();
  moldar(.4);
  for (const p of [.05, .5, .9, 2, 3.5, 4.5, 5]) {
    pose(p); r.render(cena, cam);
    await new Promise(requestAnimationFrame);
  }
  document.documentElement.classList.add('tres');
  aoMudarFatia = f => { moldar(f); acordar(); };
  $('conta').dispatchEvent(new Event('input'));
  medir(); cur = alvo();
  addEventListener('resize', medir);
  addEventListener('scroll', acordar, { passive: true });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; acordar(); } }, { passive: true });
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; acordar(); }).observe(palco);
  r.domElement.addEventListener('webglcontextlost', () => document.documentElement.classList.remove('tres'));
  // Um link direto (#preco) foi calculado com a página plana; refaz o salto com a altura nova.
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
})();
