// 3D 아바타, 착용 파츠, 날개·GM·칭호 이펙트, 계절 테마
import * as THREE_LIB from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { normName } from './firebase.js?v=246';
import {
  BASE_OWNED_IDS,
  CATEGORY_SLOT,
  CLOTHES_CATALOG,
  VALID_HAIR_IDS,
  getLocalClearedAt,
  itemFitsGender
} from './data.js?v=246';
import { state } from './state.js?v=246';

// ---------- 3D 아바타: 기본 몸 + 착용 파츠 (뼈를 공유하는 SkinnedMesh) ----------
const itemGltfCache = {};
const itemGltfLoader = new GLTFLoader();
function loadItemGltf(id) {
  if (!itemGltfCache[id]) {
    itemGltfCache[id] = itemGltfLoader.loadAsync(`./items/${id}.glb?v=246`)
      .catch((err) => { console.warn('아이템 로드 실패:', id, err); return null; });
  }
  return itemGltfCache[id];
}
let avatarMask = null;
const avatarMaskReady = fetch('./avatar_mask.json?v=246').then((r) => r.json()).then((j) => { avatarMask = j; })
  .catch((err) => console.warn('속옷 마스크 로드 실패:', err));
['male', 'female'].forEach((g) => loadItemGltf(`hair_default_${g}`));

function pickAvatarParts(gender, avatar) {
  const byId = (id) => CLOTHES_CATALOG.find((c) => c.id === id);
  const ok = (id, cat) => { const it = byId(id); return it && it.category === cat && itemFitsGender(it, gender) ? it : null; };
  return {
    hair: `hair_default_${gender}`,
    // 입은 옷이 없으면 무료 기본 옷(남: 반팔 반바지 / 여: 가벼운 원피스)
    outfit: ok(avatar?.outfit, 'outfit') || ok(`outfit_default_${gender}`, 'outfit'),
    shoes: ok(avatar?.shoes, 'shoes'),
    wings: ok(avatar?.wings, 'wings')
  };
}

// 몸 모양 조정 (캐릭터마다 몸 복제본을 만들어서 다른 캐릭터에 영향 없음)
//  - 손 크기 줄이기(모두 공통), 신발을 신으면 발을 신발 안으로 접어 넣기
//  - 옷이 덮는 속옷/다리/팔/배 부분 숨기기 (옷 밖으로 살이 삐져나오지 않게)
function reshapeBody(bodyMesh, gender, outfit, shoes) {
  const m = avatarMask?.[gender];
  const g = bodyMesh.geometry;
  if (!g.index) return;
  const posOld = g.attributes.position;
  const posAttr = posOld.clone();
  const n = posAttr.count;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  // 1) 손 크기 줄이기 (손목 바깥쪽 18% 축소 + 바깥으로 2cm)
  const HS = 0.82;
  for (let i = 0; i < n; i += 1) {
    const x = posAttr.getX(i); const y = posAttr.getY(i);
    const ax = Math.abs(x);
    if (ax > 0.30 && y > 0.30 && y < 0.62) {
      const w = clamp01((ax - 0.30) / 0.02);
      const sx = Math.sign(x);
      const pvx = 0.30 * sx;
      const f = 1 - (1 - HS) * w;
      posAttr.setX(i, pvx + (x - pvx) * f + sx * 0.02 * w);
      posAttr.setY(i, 0.43 + (y - 0.43) * f);
    }
  }
  // 2) 신발: 발·발목을 신발 안쪽으로 접어 넣기
  if (shoes?.foot) {
    const FT = shoes.foot.top; const FR = shoes.foot.ramp; const FS = shoes.foot.fs || 0.97; const LIFT = shoes.foot.lift || 0.05;
    const orig = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) { orig[i * 3] = posAttr.getX(i); orig[i * 3 + 1] = posAttr.getY(i); orig[i * 3 + 2] = posAttr.getZ(i); }
    [-1, 1].forEach((sg) => {
      let sx = 0; let sz = 0; let cnt = 0;
      for (let i = 0; i < n; i += 1) {
        const x = orig[i * 3]; const y = orig[i * 3 + 1];
        if (Math.sign(x) === sg && y < FT && Math.abs(x) > 0.02) { sx += x; sz += orig[i * 3 + 2]; cnt += 1; }
      }
      if (!cnt) return;
      const cx = sx / cnt; const cz = sz / cnt;
      for (let i = 0; i < n; i += 1) {
        const x = orig[i * 3]; const y = orig[i * 3 + 1]; const z = orig[i * 3 + 2];
        if (Math.sign(x) === sg && y < FT && Math.abs(x) > 0.02) {
          const w = clamp01((FT - y) / FR);
          posAttr.setX(i, cx + (x - cx) * (1 - FS * w));
          posAttr.setZ(i, cz + (z - cz) * (1 - FS * w));
        }
      }
    });
    for (let i = 0; i < n; i += 1) { if (orig[i * 3 + 1] < LIFT) posAttr.setY(i, LIFT); }
  }
  // 3) 옷이 덮는 부분의 몸 삼각형 숨기기
  const src = g.index.array;
  const hide = new Set();
  if (outfit) {
    if (m) {
      for (let i = 0; i < m.tris.length; i += 1) {
        if (m.ymin[i] >= outfit.mask[0] && m.ymax[i] <= outfit.mask[1]) hide.add(m.tris[i]);
      }
    }
    for (let t = 0; t < src.length / 3; t += 1) {
      const a = src[t * 3]; const b = src[t * 3 + 1]; const c = src[t * 3 + 2];
      const ya = posOld.getY(a); const yb = posOld.getY(b); const yc = posOld.getY(c);
      const ymn = Math.min(ya, yb, yc); const ymx = Math.max(ya, yb, yc);
      const cx = (posOld.getX(a) + posOld.getX(b) + posOld.getX(c)) / 3;
      const cz = (posOld.getZ(a) + posOld.getZ(b) + posOld.getZ(c)) / 3;
      const acx = Math.abs(cx);
      const L = outfit.legs;
      if (L && ymn >= L[0] && ymx <= L[1] && acx < 0.22) { hide.add(t); continue; }
      const A = outfit.arms;
      if (A && acx > A.lo && acx < A.xmax && ymn >= A.ymin && ymx <= A.ymax) { hide.add(t); continue; }
      const B = outfit.belly;
      if (B && acx < B.x && (B.all || cz > 0) && ymn >= B.y0 && ymx <= B.y1) hide.add(t);
    }
  }
  const out = new src.constructor(src.length);
  let k = 0;
  for (let t = 0; t < src.length / 3; t += 1) {
    if (hide.has(t)) continue;
    out[k++] = src[t * 3]; out[k++] = src[t * 3 + 1]; out[k++] = src[t * 3 + 2];
  }
  const ng = new THREE_LIB.BufferGeometry();
  Object.keys(g.attributes).forEach((key) => ng.setAttribute(key, g.attributes[key]));
  ng.setAttribute('position', posAttr);
  ng.setIndex(new THREE_LIB.BufferAttribute(out.slice(0, k), 1));
  bodyMesh.geometry = ng;
}

// ---------- 날개 이펙트 (후광 / 광채 / 떠오르는 반짝이) ----------
// 날개는 뼈대에 붙은 SkinnedMesh 라서, 이펙트는 같은 몸 좌표계(모델 공간)에 따로 붙인다.
const wingVfxList = [];
let wingVfxLastSec = null;
let wingVfxErr = false;
// 3초마다 캐릭터 주변에서 별 모양 반짝이가 한 번 터지듯 나타났다 사라진다 (날개 종류와 상관없이).
// 확실히 보이도록 스프라이트/포인트 대신 후광(Mesh)과 같은 방식의 작은 별 Mesh 를 쓴다.
let sparkleGeo = null;
function makeSparkleStar(color) {
  const T = THREE_LIB;
  if (!sparkleGeo) sparkleGeo = new T.OctahedronGeometry(1, 0);
  const mk = (c) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, depthWrite: false, depthTest: false });
  const outline = mk(0xc8902a); // 밝은 바닥/날개 위에서도 보이도록 은은한 금색 테두리
  const body = mk(color);
  const core = mk(0xffffff);
  const star = new T.Group();
  const add = (mat, sx, sy, ro) => {
    [[sx, sy], [sy, sx]].forEach(([x, y]) => {
      const m = new T.Mesh(sparkleGeo, mat);
      m.scale.set(x, y, Math.min(x, y));
      m.renderOrder = ro;
      star.add(m);
    });
  };
  add(outline, 0.30, 1.35, 30);
  add(body, 0.20, 1.1, 31);
  add(core, 0.09, 0.55, 32);
  star.visible = false;
  return { star, mats: [outline, body, core] };
}
/* ===== GM 소환 효과: 발밑에 금빛 원이 퍼지고 은은한 금빛 기둥이 하늘까지 솟았다가 사라진다 (약 3.2초) ===== */
function makeSummonTextures() {
  const T = THREE_LIB;
  const mk = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    return t;
  };
  // 기둥: 위(하늘)로 갈수록 투명, 아래는 진한 금빛 (캔버스 위쪽 = 기둥 꼭대기)
  const pillar = mk(8, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,240,190,0)');
    gr.addColorStop(0.55, 'rgba(255,226,140,0.28)');
    gr.addColorStop(1, 'rgba(255,214,102,0.8)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const core = mk(8, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.6, 'rgba(255,252,235,0.3)');
    gr.addColorStop(1, 'rgba(255,255,255,0.85)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const glow = mk(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,236,160,0.95)');
    gr.addColorStop(0.5, 'rgba(255,214,102,0.4)');
    gr.addColorStop(1, 'rgba(255,214,102,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  return { pillar, core, glow };
}
let summonTex = null;
let summonRayTex = null;
export function createGmSummon() {
  const T = THREE_LIB;
  if (!summonTex) summonTex = makeSummonTextures();
  if (!summonRayTex) {
    // 중심에서 바깥으로 갈수록 옅어지는 긴 빛줄기
    const c = document.createElement('canvas'); c.width = 256; c.height = 32;
    const g = c.getContext('2d');
    const gx = g.createLinearGradient(0, 0, 256, 0);
    gx.addColorStop(0, 'rgba(255,236,150,1)'); gx.addColorStop(0.25, 'rgba(255,214,96,.6)'); gx.addColorStop(0.7, 'rgba(255,200,80,.2)'); gx.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gx; g.fillRect(0, 0, 256, 32);
    g.globalCompositeOperation = 'destination-in';
    const gy = g.createLinearGradient(0, 0, 0, 32);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.5, 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gy; g.fillRect(0, 0, 256, 32);
    summonRayTex = new T.CanvasTexture(c); summonRayTex.colorSpace = T.SRGBColorSpace;
  }
  const DUR = 3.8;
  const CHEST = GM_FLOAT_Y + 1.9;     // 가슴 높이 (공중에 떠 있는 GM 기준)
  const group = new T.Group();
  const add = (opts) => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, ...opts });
  const center = new T.Group(); center.position.y = CHEST; group.add(center);
  const mats = [];
  // 1) 가슴에서 사방으로 뻗는 긴 빛줄기 (은은하게)
  const rays = [];
  const rayGeos = [];
  const X = new T.Vector3(1, 0, 0);
  for (let i = 0; i < 30; i += 1) {
    const len = 9 + Math.random() * 9;
    const w = 0.5 + Math.random() * 0.8;
    const geo = new T.PlaneGeometry(len, w); geo.translate(len / 2, 0, 0); rayGeos.push(geo);
    const m = add({ map: summonRayTex, opacity: 0 }); mats.push(m);
    const mesh = new T.Mesh(geo, m); mesh.renderOrder = 7;
    // 구 전체로 고르게 퍼지되 수평 방향을 조금 더 많이
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(1 - 2 * Math.random());
    const dir = new T.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.7, Math.sin(ph) * Math.sin(th)).normalize();
    mesh.quaternion.setFromUnitVectors(X, dir);
    mesh.rotateX(Math.random() * Math.PI);
    mesh.userData = { delay: Math.random() * 0.5, peak: 0.4 + Math.random() * 0.3 };
    center.add(mesh); rays.push(mesh);
  }
  // 2) 가슴의 부드러운 빛 덩어리 + 사방으로 번지는 둥근 후광
  const coreS = new T.Sprite(new T.SpriteMaterial({ map: summonTex.glow, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  coreS.renderOrder = 9; center.add(coreS);
  const haloS = new T.Sprite(new T.SpriteMaterial({ map: summonTex.glow, transparent: true, depthWrite: false, depthTest: false, opacity: 0, color: 0xffd66b }));
  haloS.renderOrder = 8; center.add(haloS);
  mats.push(coreS.material, haloS.material);
  // 3) 가슴 높이에서 번지는 둥근 빛의 고리 (수평 + 수직)
  const waveGeo = new T.RingGeometry(0.9, 1.0, 72);
  const waves = [];
  [0, 1, 2].forEach((k) => {
    const m = add({ color: 0xffd35a, opacity: 0 }); mats.push(m);
    const w = new T.Mesh(waveGeo, m); w.renderOrder = 6;
    if (k === 0) w.rotation.x = -Math.PI / 2;           // 수평
    else if (k === 1) w.rotation.y = Math.PI / 2;       // 세로(옆면)
    w.userData = { k, delay: k * 0.18 };
    center.add(w); waves.push(w);
  });
  // 4) 바닥으로도 은은하게 퍼지는 빛
  const floorMat = add({ map: summonTex.glow, opacity: 0 }); mats.push(floorMat);
  const floorGlow = new T.Mesh(new T.CircleGeometry(1, 48), floorMat);
  floorGlow.rotation.x = -Math.PI / 2; floorGlow.position.y = 0.04; floorGlow.renderOrder = 3; group.add(floorGlow);
  // 5) 가슴에서 사방으로 흩어지는 반짝이 가루
  const dustGeo = new T.SphereGeometry(1, 8, 6);
  const dust = [];
  for (let i = 0; i < 36; i += 1) {
    const m = add({ color: i % 2 ? 0xfff1b0 : 0xffffff, opacity: 0 }); mats.push(m);
    const d = new T.Mesh(dustGeo, m); d.renderOrder = 10;
    const th = Math.random() * Math.PI * 2; const ph = Math.acos(1 - 2 * Math.random());
    d.userData = { dir: new T.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.8, Math.sin(ph) * Math.sin(th)), sp: 2.2 + Math.random() * 3.2, size: 0.03 + Math.random() * 0.035, delay: Math.random() * 0.7 };
    center.add(d); dust.push(d);
  }
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const update = (t) => {
    if (t >= DUR) return false;
    const fade = t < 2.3 ? 1 : Math.max(0, 1 - (t - 2.3) / 1.5);
    center.rotation.y = t * 0.12;
    rays.forEach((r) => {
      const lt = t - r.userData.delay;
      const k = ease(lt / 1.4);
      r.scale.set(Math.max(0.001, k), 1, 1);
      r.material.opacity = lt < 0 ? 0 : fade * r.userData.peak * Math.min(1, lt / 0.35);
    });
    const pulse = 1 + Math.sin(t * 4) * 0.05;
    coreS.scale.setScalar((1.6 + ease(t / 0.9) * 2.6) * pulse);
    coreS.material.opacity = fade * 0.75 * ease(t / 0.3);
    haloS.scale.setScalar(3 + ease(t / 1.6) * 11);
    haloS.material.opacity = fade * 0.28 * ease(t / 0.5);
    waves.forEach((w) => {
      const lt = t - w.userData.delay; if (lt < 0) { w.material.opacity = 0; return; }
      const k = ease(lt / 1.9); const s = 0.6 + k * 11;
      w.scale.set(s, s, s);
      w.material.opacity = fade * 0.4 * (1 - k * 0.8);
    });
    const fk = ease((t - 0.1) / 1.6);
    floorGlow.scale.setScalar(1.5 + fk * 9);
    floorMat.opacity = fade * 0.5 * Math.min(1, t / 0.4);
    dust.forEach((d) => {
      const u = d.userData; const lt = t - u.delay;
      if (lt < 0) { d.visible = false; return; }
      d.visible = true;
      const r = 0.3 + lt * u.sp;
      d.position.copy(u.dir).multiplyScalar(r);
      d.scale.setScalar(u.size);
      d.material.opacity = fade * Math.max(0, 1 - r / 11) * 0.9;
    });
    return true;
  };
  const dispose = () => { [...rayGeos, waveGeo, floorGlow.geometry, dustGeo].forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); };
  return { group, update, dispose };
}
/* ===== 이달의 칭호 로그인 효과: 캐릭터를 은은한 금빛이 감싸고 가루가 올라간다 (약 2.5초) ===== */
let crownTex = null;
export function createMonthlyFx() {
  const T = THREE_LIB;
  if (!summonTex) summonTex = makeSummonTextures();
  if (!crownTex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.shadowColor = '#f1d98a'; g.shadowBlur = 16;
    drawCrown(g, 64, 66, 1.6, '#fdf2c4');
    crownTex = new T.CanvasTexture(c); crownTex.colorSpace = T.SRGBColorSpace;
  }
  const DUR = 2.5;
  const group = new T.Group();
  const sprMat = (map, extra = {}) => new T.SpriteMaterial({ map, transparent: true, depthWrite: false, ...extra });
  const auraMat = sprMat(summonTex.glow, { depthTest: false, color: 0xfff0b8 });
  const aura = new T.Sprite(auraMat); aura.scale.set(1.9, 3.4, 1); aura.position.y = 1.35; aura.renderOrder = 12;
  const crownMat = sprMat(crownTex, { depthTest: false });
  const crown = new T.Sprite(crownMat); crown.scale.set(0.55, 0.55, 1); crown.renderOrder = 13;
  const glowMat = new T.MeshBasicMaterial({ map: summonTex.glow, transparent: true, depthWrite: false, side: T.DoubleSide });
  const glow = new T.Mesh(new T.CircleGeometry(1.5, 40), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.03; glow.renderOrder = 3;
  const ringMat = new T.MeshBasicMaterial({ color: 0xf1d98a, transparent: true, depthWrite: false, side: T.DoubleSide });
  const ring = new T.Mesh(new T.RingGeometry(0.94, 1.0, 64), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.renderOrder = 3;
  group.add(glow, ring, aura, crown);
  const dustGeo = new T.SphereGeometry(1, 8, 6);
  const dust = [];
  for (let i = 0; i < 12; i += 1) {
    const m = new T.MeshBasicMaterial({ color: i % 2 ? 0xfff1b0 : 0xffffff, transparent: true, depthWrite: false });
    const d = new T.Mesh(dustGeo, m); d.renderOrder = 14;
    d.userData = { r: 0.25 + Math.random() * 0.55, a: Math.random() * Math.PI * 2, y0: Math.random() * 0.6, sp: 0.5 + Math.random() * 0.7, size: 0.018 + Math.random() * 0.02, delay: Math.random() * 0.5 };
    group.add(d); dust.push(d);
  }
  const mats = [auraMat, crownMat, glowMat, ringMat, ...dust.map((d) => d.material)];
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const update = (t) => {
    if (t >= DUR) return false;
    const fade = t < 1.5 ? 1 : Math.max(0, 1 - (t - 1.5) / 1.0);
    const intro = ease(t / 0.6);
    auraMat.opacity = fade * intro * 0.38;
    glowMat.opacity = fade * intro * 0.8;
    const rs = 0.4 + ease(t / 0.8) * 0.9;
    ring.scale.set(rs, rs, 1); ringMat.opacity = fade * 0.8;
    crown.position.y = 3.0 + ease(t / 1.2) * 0.25;
    crownMat.opacity = fade * Math.min(1, Math.max(0, (t - 0.4) / 0.5)) * 0.95;
    dust.forEach((d) => {
      const u = d.userData; const lt = t - u.delay;
      if (lt < 0) { d.visible = false; return; }
      d.visible = true;
      const y = u.y0 + lt * u.sp * 1.6;
      d.position.set(Math.cos(u.a + lt) * u.r, y, Math.sin(u.a + lt) * u.r);
      d.scale.setScalar(u.size);
      d.material.opacity = fade * Math.min(1, lt * 3) * Math.max(0, 1 - y / 2.8);
    });
    return true;
  };
  const dispose = () => { [glow.geometry, ring.geometry, dustGeo].forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); };
  return { group, update, dispose };
}
function createWingVfx(kind, bodyMesh) {
  if (!bodyMesh.parent) return;
  const T = THREE_LIB;
  const group = new T.Group();
  group.position.copy(bodyMesh.position);
  group.quaternion.copy(bodyMesh.quaternion);
  group.scale.copy(bodyMesh.scale);
  const disposables = [];
  const anim = [];
  const big = kind === 'wings_archangel';
  {
    // 머리 위 천사 고리 (대천사는 크게, 아기 천사는 작게)
    const haloMat = new T.MeshBasicMaterial({ color: 0xffd45a, transparent: true, opacity: 0.95, depthWrite: false });
    const halo = new T.Mesh(new T.TorusGeometry(big ? 0.17 : 0.13, big ? 0.012 : 0.009, 12, 48), haloMat);
    halo.position.set(0, 1.36, -0.09);
    halo.rotation.x = Math.PI / 2 - 0.3;
    group.add(halo);
    disposables.push(halo.geometry, haloMat);
    anim.push((dt, t) => {
      halo.scale.setScalar(1 + Math.sin(t * 2.5) * 0.05);
      halo.position.y = 1.36 + Math.sin(t * 1.6) * 0.012;
      haloMat.opacity = 0.75 + Math.sin(t * 3) * 0.15;
    });
  }
  // 몸 뒤에서 은은하게 번지는 금빛 후광 (날개와 몸이 앞을 가리도록 깊이 검사를 켠다)
  {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,246,200,0.95)');
    gr.addColorStop(0.35, 'rgba(255,214,90,0.55)');
    gr.addColorStop(1, 'rgba(255,190,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const tex = new T.CanvasTexture(c);
    const glowMat = new T.SpriteMaterial({ map: tex, transparent: true, opacity: 0.6, depthWrite: false, depthTest: true });
    const glow = new T.Sprite(glowMat);
    glow.position.set(0, 0.72, -0.42);
    const gs = big ? 2.6 : 1.7;
    glow.scale.set(gs, gs, 1);
    glow.renderOrder = 5;
    group.add(glow);
    disposables.push(tex, glowMat);
    anim.push((dt, t) => {
      const p = 0.5 + 0.5 * Math.sin(t * 1.6);
      glowMat.opacity = (big ? 0.5 : 0.38) + p * 0.2;
      glow.scale.set(gs * (0.95 + p * 0.08), gs * (0.95 + p * 0.08), 1);
    });
  }
  // 3초마다 터지는 반짝이
  const COUNT = kind === 'wings_archangel' ? 6 : 4;
  const LIFE = 1.3;
  const PERIOD = 3;
  const colors = [0xfff3b0, 0xffd45a, 0xffffff, 0xffe27a];
  const stars = [];
  for (let i = 0; i < COUNT; i += 1) {
    const s = makeSparkleStar(colors[i % colors.length]);
    group.add(s.star);
    disposables.push(...s.mats);
    stars.push({ ...s, born: 0, x: 0, y: 0, z: 0, size: 0.05, spin: 0, delay: 0 });
  }
  const ringMat = new T.MeshBasicMaterial({ color: 0xffd966, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, side: T.DoubleSide });
  const ring = new T.Mesh(new T.TorusGeometry(1, 0.018, 8, 56), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  ring.renderOrder = 29;
  ring.visible = false;
  group.add(ring);
  disposables.push(ring.geometry, ringMat);
  let ringU = -1;
  const phase = Math.random() * PERIOD;
  let lastCycle = -1;
  anim.push((dt, t) => {
    const cycle = Math.floor((t + phase) / PERIOD);
    ringU = ((t + phase) - cycle * PERIOD) / 1.1;
    if (cycle !== lastCycle) {
      lastCycle = cycle;
      stars.forEach((st) => {
        const ang = Math.random() * Math.PI * 2;
        const r = 0.5 + Math.random() * 0.65;
        st.x = Math.cos(ang) * r;
        st.z = Math.sin(ang) * r * 0.55;
        st.y = 0.05 + Math.random() * 1.5;
        st.size = 0.016 + Math.random() * 0.02;
        st.spin = (Math.random() - 0.5) * 3;
        st.delay = Math.random() * 0.45;
        st.born = t;
      });
    }
    let lit = 0;
    stars.forEach((st) => {
      const u = (t - st.born - st.delay) / LIFE;
      if (u < 0 || u > 1) { st.star.visible = false; return; }
      const k = Math.sin(Math.PI * u);
      st.star.visible = true;
      st.star.position.set(st.x, st.y + u * 0.12, st.z);
      st.star.scale.setScalar(st.size * (0.4 + k));
      st.star.rotation.z = st.spin * u;
      const op = Math.min(1, k * 1.6);
      st.mats.forEach((m) => { m.opacity = op; });
      lit += 1;
    });
    group.userData.lit = lit;
    ring.visible = ringU >= 0 && ringU <= 1;
    if (ring.visible) {
      const r = 0.15 + ringU * 0.85;
      ring.scale.set(r, r, r);
      ringMat.opacity = (1 - ringU) * 0.5;
    }
  });
  group.matrixAutoUpdate = false;
  wingVfxList.push({ group, disposables, anim, bodyMesh, born: performance.now() * 0.001 });
}
// ---------- GM 전용 이펙트: 'GM' 글자가 캐릭터 둘레를 돈다 (보기용 표시일 뿐, 권한과는 무관) ----------
export const EMOTE_ICONS = {
  dance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.2" fill="currentColor"/><path d="M12 8v6M12 10L6 5M12 10l6-5M12 14l-4 6M12 14l5 5"/></svg>',
  jump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="6" r="2.2" fill="currentColor"/><path d="M12 9v5M12 10l-5 3M12 10l5 3M12 14l-3 3M12 14l3 3"/><path d="M7 21h10" stroke-dasharray="1 3"/></svg>',
  stage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="6" r="2.2" fill="currentColor"/><path d="M11 9v5M11 11L6 14M11 11l5-5M11 14l-3 6M11 14l4 5"/><path d="M19 2v3M17.5 3.5h3" /></svg>',
  bow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="7" r="2.2" fill="currentColor"/><path d="M13 10l-4 4M13 10l3 4M9 14l-1 7M9 14l5 6M13 10l-5-2"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v8"/><circle cx="12" cy="14" r="2.2" fill="currentColor"/><path d="M12 16v3M12 17l-4 3M12 17l4 3M12 15l-4-1M12 15l4-1"/></svg>',
  kick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5" r="2.2" fill="currentColor"/><path d="M8 8v6M8 10l-4 3M8 10l4-2M8 14l-3 6M8 14l11-3"/><path d="M20 8l-2 2M21 12h-2" /></svg>',
  magic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 3l4.5 13.5h-9z" stroke-width="1.5"/></svg>',
  beam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="12" r="3" fill="currentColor"/><path d="M10 12h11M10 9l9-3M10 15l9 3"/></svg>',
  spin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.2" fill="currentColor"/><path d="M12 8v6M12 10l-4 2M12 10l4 2M12 14l-3 4M12 14l3 4"/><path d="M4 13a9 4 0 0 0 16 0" stroke-dasharray="2 2.5"/></svg>',
  axe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 20L15 10"/><path d="M13 5c3-2 6-1 7 0 0 3-1 6-3 8l-5-5z" fill="currentColor"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L5 13h6l-2 9 9-12h-6z" fill="currentColor"/></svg>'
};
// 시즌 한정 스킨 판매 종료 시각 (예: '2027-02-28T23:59:59+09:00'). 비워 두면 기간 표시 없이 계속 판매
export const SEASON_LIMITED_END = '2027-02-28T23:59:59+09:00';
export const SNOWFLAKE_SVG = '<svg class="snow-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>';
// ===== 계절 테마 (겨울 에디션 / 기본) =====
export let currentTheme = 'winter';
try { const t = localStorage.getItem('dtTheme'); if (t === 'spring' || t === 'winter') currentTheme = t; } catch (e) { /* ignore */ }
export function themedImg(name) { return `./${currentTheme === 'winter' ? 'winter-' : ''}${name}.webp?v=246`; }
export function applyTheme(t) {
  if (t !== 'winter' && t !== 'spring') return;
  currentTheme = t;
  try { localStorage.setItem('dtTheme', t); } catch (e) { /* ignore */ }
  document.body.dataset.theme = t;
  document.querySelectorAll('img[data-ti]').forEach((im) => {
    const want = themedImg(im.dataset.ti);
    if (!im.src.endsWith(want.slice(1)) && !(im.dataset.nw === '1' && t === 'winter')) im.src = want;
    if (im.classList.contains('fl')) {
      if (!im.dataset.sw) im.dataset.sw = im.getAttribute('style') || '';
      im.setAttribute('style', t === 'spring' ? (im.dataset.ss || '') : im.dataset.sw);
    }
  });
  const ts = document.getElementById('themeState');
  if (ts) ts.textContent = t === 'winter' ? '겨울 에디션' : '기본';
  const wb = document.getElementById('themeWinterBtn'), sb = document.getElementById('themeSpringBtn');
  if (wb && sb) {
    wb.classList.toggle('active-theme', t === 'winter'); sb.classList.toggle('active-theme', t === 'spring');
    wb.setAttribute('aria-pressed', String(t === 'winter')); sb.setAttribute('aria-pressed', String(t === 'spring'));
  }
}
export const GM_NAMES = ['GM조시', 'GM사라'].map(normName); // GM 계정 이름 (공백·대소문자 무시)
// GM 마다 쓰는 캐릭터 파일 (사라는 리깅 동작 없이 서서 떠다니기만 함)
const GM_MODEL_KEYS = { [normName('GM조시')]: 'gm', [normName('GM사라')]: 'gmsara' };
export const GM_MODEL_FILES = { gm: './gm.glb', gmsara: './gm_sara.glb' };
export const gmKeyOf = (name) => GM_MODEL_KEYS[normName(name)] || 'gm';
/* ===== 칭호: 교사가 칭호마다 받을 학생 한 명을 고른다 (classrooms/main.titleHolders) ===== */
export const TITLE_DEFS = [
  { id: 'quiz', en: 'MONTHLY QUIZ CHAMPION', ko: '이달의 퀴즈왕', tier: 'gold' },
  { id: 'give', en: 'MONTHLY GENEROUS HEART', ko: '이달의 기부왕', tier: 'gold' },
  { id: 'attend', en: 'MONTHLY FAITHFUL ONE', ko: '이달의 출석왕', tier: 'gold' },
  { id: 'kind', en: 'WEEKLY KINDNESS STAR', ko: '이번주 친절왕', tier: 'blue' },
  { id: 'manner', en: 'WEEKLY GRACE & MANNERS', ko: '이번주 매너왕', tier: 'blue' },
  { id: 'focus', en: 'WEEKLY FOCUS MASTER', ko: '이번주 집중왕', tier: 'blue' }
];
export const TITLE_COLORS = { gold: { line: '#f1d98a', fill: 'rgba(176,140,40,0.42)', text: '#fdf2c4', edge: '#3f3008' }, blue: { line: '#7fd3ff', fill: 'rgba(110,200,255,0.26)', text: '#eefaff', edge: '#0d4a75' } };
export function kstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }
export function titlePeriodKey(def) {
  const d = kstNow();
  const y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, '0');
  if (def.tier === 'gold') return `m${y}${m}`;
  const mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000); // 이번 주 월요일
  return `w${mon.getUTCFullYear()}${String(mon.getUTCMonth() + 1).padStart(2, '0')}${String(mon.getUTCDate()).padStart(2, '0')}`;
}
function isBirthdayToday(studentId) {
  const st = studentId && state.students.find((x) => x.id === studentId);
  const b = String(st?.birthday || '');
  if (!/^\d{2}-\d{2}$/.test(b)) return false;
  // 생일 전후 7일씩(총 15일) 동안 생일 칭호 (해가 바뀌는 12월~1월도 가까운 쪽 생일로 계산)
  const d = kstNow();
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const [bm, bd] = b.split('-').map(Number);
  return [-1, 0, 1].some((dy) => Math.abs(Date.UTC(d.getUTCFullYear() + dy, bm - 1, bd) - today) <= 7 * 86400000);
}
export function titleIdsOf(studentId) {
  const ids = TITLE_DEFS.filter((d) => studentId && state.titleHolders[d.id] === studentId).map((d) => d.id);
  if (isBirthdayToday(studentId)) ids.push('birthday'); // 생일 당일 칭호 (효과: 머리 위 케이크와 촛불)
  return ids;
}
function drawStar4(g, sx, sy, r, q, fill) {
  g.beginPath();
  g.moveTo(sx, sy - r); g.lineTo(sx + q, sy - q); g.lineTo(sx + r, sy); g.lineTo(sx + q, sy + q);
  g.lineTo(sx, sy + r); g.lineTo(sx - q, sy + q); g.lineTo(sx - r, sy); g.lineTo(sx - q, sy - q);
  g.closePath(); g.fillStyle = fill; g.fill();
}
function drawCrown(g, cx, cy, sc, fill) {
  g.fillStyle = fill; g.beginPath();
  g.moveTo(cx - 26 * sc, cy + 16 * sc); g.lineTo(cx - 30 * sc, cy - 14 * sc); g.lineTo(cx - 14 * sc, cy + 2 * sc);
  g.lineTo(cx, cy - 20 * sc); g.lineTo(cx + 14 * sc, cy + 2 * sc); g.lineTo(cx + 30 * sc, cy - 14 * sc);
  g.lineTo(cx + 26 * sc, cy + 16 * sc); g.closePath(); g.fill();
}
export function hasMonthlyTitle(studentId) {
  return titleIdsOf(studentId).some((id) => TITLE_DEFS.find((d) => d.id === id)?.tier === 'gold');
}
let titleFxTex = null;
function titleFxTextures() {
  if (titleFxTex) return titleFxTex;
  const T = THREE_LIB;
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  titleFxTex = {
    // 보석이 박힌 얇은 고리 (흰색으로 그리고 색은 재질 색으로 입힌다)
    gem: mk(1024, 32, (g, W) => { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, 13, W, 6); for (let i = 0; i < 12; i += 1) drawStar4(g, i * W / 12 + W / 24, 16, 15, 4, '#ffffff'); }),
    star: mk(128, 128, (g) => { g.shadowColor = '#fff'; g.shadowBlur = 10; drawStar4(g, 64, 64, 58, 9, '#ffffff'); }),
    glow: mk(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); })
  };
  return titleFxTex;
}
// 칭호 띠 색 (이달의 칭호: 금색 / 이번주 칭호: 파란색)
const TITLE_FX = {
  gold: { glow: 0xffe08a, spark: 0xffd25a, rim: 0xfff0b0 },
  blue: { glow: 0xa8dcff, spark: 0x7cc8ff, rim: 0xe8f6ff }
};
// 띠 그림(가로로 긴 리본)을 캐릭터 둘레에 한 바퀴 감는다. 그림 비율 1820:101
const TITLE_BAND_ASPECT = 1820 / 101;
const titleImgTex = {};
function titleImage(name) {
  if (titleImgTex[name]) return titleImgTex[name];
  const T = THREE_LIB;
  const tx = new T.TextureLoader().load(`./${name}.webp?v=246`);
  tx.colorSpace = T.SRGBColorSpace;
  tx.anisotropy = 8;
  titleImgTex[name] = tx;
  return tx;
}
// 칭호마다 머리 위·옆에 떠 있는 장식 그림 (한 번 그려 두고 같이 쓴다)
let titleIconTex = null;
function titleIcons() {
  if (titleIconTex) return titleIconTex;
  const T = THREE_LIB;
  const mk = (glow, f) => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); g.shadowColor = glow; g.shadowBlur = 18; f(g);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  };
  const GG = 'rgba(255,220,120,.9)', BG = 'rgba(150,210,255,.9)';
  const goldG = (g) => { const r = g.createLinearGradient(0, 40, 0, 220); r.addColorStop(0, '#fff6c8'); r.addColorStop(0.5, '#f2c54a'); r.addColorStop(1, '#b97d18'); return r; };
  const blueG = (g) => { const r = g.createLinearGradient(0, 40, 0, 220); r.addColorStop(0, '#f2fbff'); r.addColorStop(0.5, '#7cc6f7'); r.addColorStop(1, '#2f78c4'); return r; };
  const star5 = (g, cx, cy, R, r) => { g.beginPath(); for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r : R; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
  const heart = (g, wings) => {
    if (wings) for (const sd of [-1, 1]) { g.fillStyle = '#ffffff'; g.strokeStyle = '#c9b48a'; g.lineWidth = 4; for (let i = 0; i < 3; i += 1) { g.beginPath(); g.ellipse(128 + sd * (70 + i * 16), 100 + i * 18, 36 - i * 6, 16, sd * (-0.5 + i * 0.25), 0, 7); g.fill(); g.stroke(); } }
    g.fillStyle = goldG(g); g.strokeStyle = '#8a5a10'; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 206); g.bezierCurveTo(wings ? 40 : 30, 140, wings ? 60 : 50, wings ? 60 : 50, 128, wings ? 100 : 92); g.bezierCurveTo(wings ? 196 : 206, wings ? 60 : 50, wings ? 216 : 226, 140, 128, 206); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(98, 104, 15, 9, -0.6, 0, 7); g.fill();
  };
  const star = (gold) => (g) => { g.fillStyle = gold ? goldG(g) : blueG(g); g.strokeStyle = gold ? '#8a5a10' : '#1d5a99'; g.lineWidth = 6; star5(g, 128, 134, 96, 42); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(106, 104, 14, 8, -0.6, 0, 7); g.fill(); };
  const sparkle = (gold) => (g) => { drawStar4(g, 128, 128, 110, 18, gold ? '#fff2b0' : '#e8f7ff'); drawStar4(g, 128, 128, 60, 10, '#ffffff'); };
  titleIconTex = {
    book: mk(GG, (g) => { g.fillStyle = '#fff8e6'; g.strokeStyle = '#8a5a10'; g.lineWidth = 6; g.beginPath(); g.moveTo(128, 80); g.quadraticCurveTo(80, 60, 30, 74); g.lineTo(30, 190); g.quadraticCurveTo(80, 176, 128, 196); g.quadraticCurveTo(176, 176, 226, 190); g.lineTo(226, 74); g.quadraticCurveTo(176, 60, 128, 80); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(128, 80); g.lineTo(128, 196); g.stroke(); g.strokeStyle = '#d9a64c'; g.lineWidth = 4; for (let i = 0; i < 4; i += 1) { g.beginPath(); g.moveTo(48, 100 + i * 20); g.lineTo(110, 104 + i * 20); g.stroke(); g.beginPath(); g.moveTo(146, 104 + i * 20); g.lineTo(208, 100 + i * 20); g.stroke(); } }),
    leaf: mk(GG, (g) => { g.fillStyle = goldG(g); g.strokeStyle = '#8a5a10'; g.lineWidth = 5; g.beginPath(); g.moveTo(60, 200); g.quadraticCurveTo(70, 70, 200, 56); g.quadraticCurveTo(190, 180, 60, 200); g.fill(); g.stroke(); g.beginPath(); g.moveTo(66, 194); g.lineTo(186, 70); g.stroke(); }),
    heartw: mk(GG, (g) => heart(g, true)),
    heart: mk(GG, (g) => heart(g, false)),
    starG: mk(GG, star(true)),
    starB: mk(BG, star(false)),
    sparkleG: mk(GG, sparkle(true)),
    sparkleB: mk(BG, sparkle(false)),
    sprout: mk(GG, (g) => { g.strokeStyle = '#8a5a10'; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 220); g.quadraticCurveTo(124, 160, 128, 120); g.stroke(); g.fillStyle = goldG(g); g.lineWidth = 5; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(128, 124); g.quadraticCurveTo(128 + sd * 30, 60, 128 + sd * 96, 70); g.quadraticCurveTo(128 + sd * 80, 130, 128, 124); g.fill(); g.stroke(); } }),
    bow: mk(BG, (g) => { g.fillStyle = blueG(g); g.strokeStyle = '#1d5a99'; g.lineWidth = 6; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(128, 118); g.bezierCurveTo(128 + sd * 40, 40, 128 + sd * 110, 60, 128 + sd * 100, 120); g.bezierCurveTo(128 + sd * 96, 170, 128 + sd * 40, 150, 128, 124); g.fill(); g.stroke(); g.beginPath(); g.moveTo(128 + sd * 8, 130); g.lineTo(128 + sd * 50, 214); g.lineTo(128 + sd * 24, 200); g.lineTo(128 + sd * 14, 224); g.closePath(); g.fill(); g.stroke(); } g.beginPath(); g.arc(128, 124, 18, 0, 7); g.fill(); g.stroke(); }),
    wings: mk(BG, (g) => { for (const sd of [-1, 1]) { g.fillStyle = '#ffffff'; g.strokeStyle = '#7fb2dc'; g.lineWidth = 5; for (let i = 0; i < 4; i += 1) { g.beginPath(); g.ellipse(128 + sd * (40 + i * 20), 110 + i * 16, 44 - i * 7, 17, sd * (-0.45 + i * 0.2), 0, 7); g.fill(); g.stroke(); } } }),
    focus: mk(BG, (g) => { g.strokeStyle = '#e8f7ff'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 74, 0, 7); g.stroke(); g.lineWidth = 3; g.globalAlpha = 0.6; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.stroke(); g.globalAlpha = 1; drawStar4(g, 128, 128, 70, 14, '#ffffff'); drawStar4(g, 128, 128, 40, 8, '#bfe6ff'); }),
    swirl: mk(BG, (g) => { g.strokeStyle = '#bfe6ff'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.arc(128, 128, 70, Math.PI * 0.2, Math.PI * 1.7); g.stroke(); g.fillStyle = '#bfe6ff'; g.beginPath(); g.moveTo(186, 60); g.lineTo(206, 96); g.lineTo(168, 94); g.closePath(); g.fill(); }),
    // 빛 궤도 선 (끝이 밝은 꼬리), 햇살 빛줄기
    trail: (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 16; const g = c.getContext('2d'); const r = g.createLinearGradient(0, 0, 1024, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.55, 'rgba(255,255,255,.2)'); r.addColorStop(0.97, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 4, 1024, 8); return new T.CanvasTexture(c); })(),
    rays: (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.translate(256, 256); for (let i = 0; i < 28; i += 1) { g.rotate(Math.PI * 2 / 28); const r = g.createLinearGradient(0, 0, 0, -250); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(-(i % 2 ? 5 : 10), 0); g.lineTo(0, -(i % 2 ? 170 : 250)); g.lineTo(i % 2 ? 5 : 10, 0); g.fill(); } return new T.CanvasTexture(c); })()
  };
  return titleIconTex;
}
// 칭호별 장식: 위 두 개(머리 양옆), 옆 두 개(띠 양 끝). 'crown' 은 띠 그림의 왕관 이미지
const TITLE_ICON_SET = {
  quiz: { top: ['crown', 'crown'], side: ['book', 'leaf'], topSize: 0.18 },
  give: { top: ['heartw', 'heartw'], side: ['heart', 'heart'] },
  attend: { top: ['starG', 'sparkleG'], side: ['sprout', 'starG'] },
  kind: { top: ['starB', 'starB'], side: ['swirl', 'swirl'] },
  manner: { top: ['wings', 'wings'], side: ['bow', 'bow'] },
  focus: { top: ['sparkleB', 'focus'], side: ['focus', 'sparkleB'] }
};
function titleIconTexture(name) {
  return name === 'crown' ? titleImage('title-crown-quiz') : titleIcons()[name];
}
// 몸 뒤의 빛(후광·빛줄기)은 늘 카메라 반대쪽에 두어서, 뒤에서 봐도 캐릭터를 가리지 않게 한다
const _camLocal = new THREE_LIB.Vector3();
function keepBehind(sprite, group, dist, y) {
  sprite.onBeforeRender = (renderer, scene, camera) => {
    _camLocal.setFromMatrixPosition(camera.matrixWorld);
    group.worldToLocal(_camLocal);
    _camLocal.y = 0;
    if (_camLocal.lengthSq() < 1e-6) _camLocal.set(0, 0, 1);
    _camLocal.normalize().multiplyScalar(-dist);
    sprite.position.set(_camLocal.x, y, _camLocal.z);
    sprite.updateMatrixWorld();
    sprite.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, sprite.matrixWorld);
  };
}
// 띠 하나 (안쪽 면 → 바깥 면 순서로 그린다). 돌리는 건 spin, 기울기는 pivot
function titleBand(T, group, disposables, map, r, h, y, tiltZ, tiltX, order) {
  const geo = new T.CylinderGeometry(r, r, h, 120, 1, true);
  const pivot = new T.Group(); pivot.position.y = y; pivot.rotation.z = tiltZ; pivot.rotation.x = tiltX;
  const spin = new T.Group(); pivot.add(spin);
  const mats = [[T.BackSide, order, 0.8], [T.FrontSide, order + 1, 1]].map(([side, o, k]) => {
    const mat = new T.MeshBasicMaterial({ map, transparent: true, opacity: 0, side, depthWrite: false, depthTest: true });
    mat.userData.k = k;
    const mesh = new T.Mesh(geo, mat); mesh.renderOrder = o; spin.add(mesh);
    disposables.push(mat);
    return mat;
  });
  group.add(pivot); disposables.push(geo);
  return { pivot, spin, mats };
}
// 칭호 띠: 5초마다 3초 동안 나타났다 사라진다. 칭호가 여러 개면 돌아가며 하나씩.
// 칭호 리본 띠 + 엇갈려 도는 빛 궤도 + 칭호별 장식 + 반짝이 + 뒤쪽 빛줄기 + 발밑 빛
export function createTitleVfx(bodyMesh, titleIds) {
  if (!bodyMesh.parent) return;
  const defs = titleIds.map((id) => TITLE_DEFS.find((d) => d.id === id)).filter(Boolean);
  if (!defs.length) return;
  const T = THREE_LIB;
  const X = titleFxTextures();
  const I = titleIcons();
  const group = new T.Group();
  const disposables = [];
  const mats = [];   // 나타났다 사라질 때 함께 투명도를 바꿀 재질들 { mat, k }
  const fadeMat = (mat, k = 1) => { mats.push({ mat, k }); return mat; };
  const R = 0.7;
  const main = titleBand(T, group, disposables, titleImage(`title-band-${defs[0].id}`), R, 2 * Math.PI * R / TITLE_BAND_ASPECT, 0.74, 0.16, 0.2, 10);
  main.mats.forEach((m) => fadeMat(m, m.userData.k));
  const trails = [[0.98, 0.72, -0.38, 0.9, 0], [0.94, 0.6, 0.36, -1.2, 2], [1.06, 0.8, 0.12, 0.7, 4], [1.0, 0.4, -0.12, 1.1, 1]].map(([r, y, tz, sp, ph]) => {
    const b = titleBand(T, group, disposables, I.trail, r, 0.04, y, tz, 0, 12);
    b.mats.forEach((m) => fadeMat(m, 1));
    return { b, sp, ph };
  });
  const stars = [];
  for (let i = 0; i < 22; i += 1) {
    const mat = fadeMat(new T.SpriteMaterial({ map: X.star, transparent: true, opacity: 0, depthWrite: false }), 1);
    const sp = new T.Sprite(mat); sp.renderOrder = 14;
    const big = i % 7 === 0;
    sp.userData = { a: (i / 22) * Math.PI * 2 * 1.7, r: 0.95 + 0.15 * Math.sin(i * 2.1), y: 0.3 + ((i * 0.37) % 1) * 0.85, s: big ? 0.15 : 0.05 + 0.06 * (((i * 37) % 10) / 10), ph: i * 1.7 };
    group.add(sp); stars.push(sp); disposables.push(mat);
  }
  // 장식 4개 (칭호가 바뀌면 그림도 바뀐다)
  const icons = [[-0.48, 1.26, 0.15, 0.36, 0.25, 'top', 0], [0.48, 1.26, 0.15, 0.36, -0.25, 'top', 1], [-0.96, 0.64, 0.25, 0.26, 0.3, 'side', 0], [0.96, 0.64, 0.25, 0.26, -0.3, 'side', 1]].map(([x, y, z, s, rot, kind, idx]) => {
    const mat = fadeMat(new T.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false, rotation: rot }), 1);
    const sp = new T.Sprite(mat); sp.position.set(x, y, z); sp.renderOrder = 15;
    sp.userData = { x, y, s, kind, idx };
    group.add(sp); disposables.push(mat);
    return sp;
  });
  const haloMat = fadeMat(new T.SpriteMaterial({ map: X.glow, transparent: true, opacity: 0, depthWrite: false }), 0.75);
  const halo = new T.Sprite(haloMat); halo.scale.set(2.8, 2.4, 1); halo.renderOrder = 2;
  keepBehind(halo, group, 0.6, 0.7);
  const rayMat = fadeMat(new T.SpriteMaterial({ map: I.rays, transparent: true, opacity: 0, depthWrite: false }), 0.5);
  const ray = new T.Sprite(rayMat); ray.scale.set(2.4, 2.4, 1); ray.renderOrder = 3;
  keepBehind(ray, group, 0.7, 0.95);
  group.add(halo, ray); disposables.push(haloMat, rayMat);
  const floorMat = fadeMat(new T.MeshBasicMaterial({ map: X.glow, transparent: true, opacity: 0, depthWrite: false }), 0.95);
  const floor = new T.Mesh(new T.CircleGeometry(1.1, 48), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; floor.renderOrder = 3;
  group.add(floor); disposables.push(floorMat, floor.geometry);
  const offset = Math.random() * 5;
  let lastCycle = -1;
  const anim = [(dt, t) => {
    const tt = t + offset;
    const cycle = Math.floor(tt / 5);
    const ph = tt - cycle * 5;
    const cur = defs[cycle % defs.length];
    if (cycle !== lastCycle) {
      lastCycle = cycle;
      const C = TITLE_FX[cur.tier] || TITLE_FX.gold;
      const tex = titleImage(`title-band-${cur.id}`);
      main.mats.forEach((m) => { m.map = tex; m.needsUpdate = true; });
      trails.forEach(({ b }) => b.mats.forEach((m) => m.color.setHex(C.spark)));
      stars.forEach((sp) => sp.material.color.setHex(C.spark));
      haloMat.color.setHex(C.glow); rayMat.color.setHex(C.glow); floorMat.color.setHex(C.glow);
      const set = TITLE_ICON_SET[cur.id] || TITLE_ICON_SET.quiz;
      icons.forEach((sp) => {
        const name = set[sp.userData.kind][sp.userData.idx];
        sp.material.map = titleIconTexture(name); sp.material.needsUpdate = true;
        const s = sp.userData.kind === 'top' && set.topSize ? set.topSize : sp.userData.s;
        sp.userData.sx = s; sp.userData.sy = name === 'crown' ? s * 0.7 : s;
        sp.scale.set(sp.userData.sx, sp.userData.sy, 1);
      });
    }
    const a = ph < 0.8 ? ph / 0.8 : ph < 3 ? 1 : ph < 3.8 ? 1 - (ph - 3) / 0.8 : 0;
    mats.forEach(({ mat, k }) => { mat.opacity = a * k; });
    main.spin.rotation.y = -tt * 0.35;
    trails.forEach(({ b, sp, ph: p }) => { b.spin.rotation.y = tt * sp + p; });
    stars.forEach((sp) => {
      const u = sp.userData; const ang = u.a + tt * 0.5;
      sp.position.set(Math.cos(ang) * u.r, u.y + Math.sin(tt * 1.3 + u.ph) * 0.05, Math.sin(ang) * u.r);
      const tw = 0.6 + 0.4 * Math.sin(tt * 4 + u.ph);
      sp.scale.setScalar(u.s * (0.7 + 0.5 * tw));
      sp.material.opacity = a * tw;
    });
    icons.forEach((sp) => { sp.position.y = sp.userData.y + Math.sin(tt * 2 + sp.userData.x * 3) * 0.03; });
  }];
  group.matrixAutoUpdate = false;
  wingVfxList.push({ group, disposables, anim, bodyMesh, born: performance.now() * 0.001 });
}
// 칭호 중 가장 높은 것 (이달의 칭호 > 이번주 칭호). 없으면 null
export function topTitleDef(studentId) {
  const defs = titleIdsOf(studentId).map((id) => TITLE_DEFS.find((d) => d.id === id)).filter(Boolean);
  return defs.find((d) => d.tier === 'gold') || defs[0] || null;
}
// 칭호 있는 친구가 접속하면: 등 뒤에서 날개가 접힌 채 나타나 활짝 펼쳐지고, 살랑 퍼덕인 뒤 사라진다 (약 3초)
// anchor: 캐릭터 전체 그룹(월드 크기·방향 그대로 따라감)
const titleWingTex = {};
export function createTitleJoinVfx(anchor, tier, hgt = 2.5, y0 = 0) {
  if (!anchor) return;
  const T = THREE_LIB;
  const X = titleFxTextures();
  const gold = tier === 'gold';
  if (!titleWingTex[tier]) {
    const tx = new T.TextureLoader().load(`./title-wing-${gold ? 'gold' : 'blue'}.webp?v=246`);
    tx.colorSpace = T.SRGBColorSpace;
    titleWingTex[tier] = tx;
  }
  // 캐릭터 키(hgt)에 맞춰 크기와 높이를 정한다 (기본 캐릭터 키 약 2.5, y0: 떠 있는 높이)
  const k = Math.max(0.6, Math.min(2, hgt / 2.5));
  const DUR = 3.2;
  const group = new T.Group();
  const disposables = [];
  const root = new T.Group(); root.position.set(0, y0 + hgt * 0.62, -0.28 * k); group.add(root);
  const WS = (gold ? 1.7 : 1.0) * 2.1 * k;
  const geo = new T.PlaneGeometry(1.0 * WS, 1.2 * WS);
  geo.translate(-0.45 * WS, (gold ? 0.06 : 0.122) * 1.2 * WS, 0);
  disposables.push(geo);
  const wings = [-1, 1].map((sd) => {
    const piv = new T.Group(); piv.position.x = sd * 0.17 * k; root.add(piv);
    const mat = new T.MeshBasicMaterial({ map: titleWingTex[tier], transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide });
    const mesh = new T.Mesh(geo, mat); mesh.scale.x = -sd; mesh.renderOrder = 2; piv.add(mesh);
    disposables.push(mat);
    return { piv, mat, sd };
  });
  const haloMat = new T.SpriteMaterial({ map: X.glow, color: gold ? 0xffe7a0 : 0xcfeaff, transparent: true, opacity: 0, depthWrite: false });
  const halo = new T.Sprite(haloMat); halo.scale.set(4.6 * (gold ? 1.7 : 1.1) * k, 3.8 * (gold ? 1.5 : 1.1) * k, 1); halo.position.set(0, 0, -0.35 * k); halo.renderOrder = 1; root.add(halo);
  disposables.push(haloMat);
  const dust = [];
  for (let i = 0; i < 16; i += 1) {
    const m = new T.SpriteMaterial({ map: X.star, color: gold ? 0xf2b733 : 0x6cbcf5, transparent: true, opacity: 0, depthWrite: false });
    const sp = new T.Sprite(m); sp.renderOrder = 15;
    sp.userData = { a: i * 2.4, r: (0.9 + (i % 4) * 0.45) * k, s: (0.12 + (i % 3) * 0.06) * k, y0: (0.6 + ((i * 0.37) % 1) * 2.2) * k, d: (i % 5) * 0.12 };
    group.add(sp); dust.push(sp); disposables.push(m);
  }
  const back = (x) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const born = performance.now() * 0.001;
  const anim = [(dt, sec) => {
    const t = sec - born;
    const p = Math.min(1, t / DUR);
    const open = Math.min(1, p / 0.45);
    const ease = back(open);
    const flap = p > 0.45 ? Math.sin((p - 0.45) * 14) * 0.07 * Math.max(0, 1 - (p - 0.45) * 1.5) : 0;
    const fade = p < 0.75 ? Math.min(1, t / 0.25) : Math.max(0, 1 - (p - 0.75) / 0.25);
    wings.forEach(({ piv, mat, sd }) => {
      piv.rotation.z = -sd * ((1 - ease) * 1.1 + flap);
      piv.rotation.y = -sd * (0.35 + (1 - ease) * 0.9);
      piv.scale.setScalar(0.4 + 0.6 * ease);
      mat.opacity = fade;
    });
    haloMat.opacity = 0.5 * fade;
    dust.forEach((sp) => {
      const u = sp.userData;
      sp.position.set(Math.cos(u.a) * u.r, u.y0 - ((t * 0.5 + u.d) % 1) * 0.8 * k, Math.sin(u.a) * u.r * 0.5 - 0.2 * k);
      sp.scale.setScalar(u.s * (0.7 + 0.3 * Math.sin(t * 6 + u.a)));
      sp.material.opacity = fade;
    });
  }];
  group.matrixAutoUpdate = false;
  wingVfxList.push({ group, disposables, anim, bodyMesh: anchor, born, expire: born + DUR + 0.1 });
}
export const GM_FLOAT_Y = 4.0;
export function isGmName(name) { return GM_NAMES.includes(normName(name)); }
// GM: 'GM ★ GAME MASTER' 리본 띠 세 줄이 엇갈려 돌고, 머리 위에 금 왕관, 뒤에 빛줄기, 발밑에 금빛 마법진
let gmCircleTex = null;
function gmMagicCircle() {
  if (gmCircleTex) return gmCircleTex;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,215,110,.95)'; g.shadowColor = '#ffd45a'; g.shadowBlur = 12;
  for (const [r, w] of [[240, 4], [205, 2], [150, 3], [90, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 12; i += 1) { const a = i / 12 * Math.PI * 2; drawStar4(g, 256 + Math.cos(a) * 222, 256 + Math.sin(a) * 222, 12, 3, '#fff4c0'); }
  g.lineWidth = 2; g.beginPath();
  for (let i = 0; i <= 6; i += 1) { const a = i / 6 * Math.PI * 4; g.lineTo(256 + Math.cos(a) * 150, 256 + Math.sin(a) * 150); }
  g.stroke();
  gmCircleTex = new THREE_LIB.CanvasTexture(c);
  gmCircleTex.colorSpace = THREE_LIB.SRGBColorSpace;
  return gmCircleTex;
}
let gmBandTex = null;
function createGmVfx(bodyMesh) {
  if (!bodyMesh.parent) return;
  const T = THREE_LIB;
  const X = titleFxTextures();
  const I = titleIcons();
  const group = new T.Group();
  const disposables = [];
  if (!gmBandTex) {
    gmBandTex = new T.TextureLoader().load('./title-band-gm.webp?v=246');
    gmBandTex.colorSpace = T.SRGBColorSpace; gmBandTex.anisotropy = 8;
    gmBandTex.wrapS = T.RepeatWrapping; gmBandTex.repeat.x = 2;   // 한 줄에 글씨가 두 번
  }
  const bands = [[1.3, 0.7, -0.42, 0.15, -0.42], [1.2, 0.74, 0.4, -0.05, 0.55], [1.4, 0.62, 0.04, 0.3, -0.3]].map(([r, y, tz, tx, sp], i) => {
    const b = titleBand(T, group, disposables, gmBandTex, r, 2 * Math.PI * r / TITLE_BAND_ASPECT / 2, y, tz, tx, 6 + i * 2);
    b.mats.forEach((m) => { m.opacity = m.userData.k; });
    return { b, sp, i };
  });
  const trail = titleBand(T, group, disposables, I.trail, 1.45, 0.04, 0.9, 0.1, 0, 12);
  trail.mats.forEach((m) => { m.opacity = 1; m.color.setHex(0xffd25a); });
  const crownMat = new T.SpriteMaterial({ map: titleImage('title-crown-gm'), transparent: true, depthWrite: false });
  const crown = new T.Sprite(crownMat); crown.scale.set(0.5, 0.35, 1); crown.position.set(0, 1.5, 0.05); crown.renderOrder = 15;
  const haloMat = new T.SpriteMaterial({ map: X.glow, color: 0xffe08a, transparent: true, opacity: 0.75, depthWrite: false });
  const halo = new T.Sprite(haloMat); halo.scale.set(4, 3.4, 1); halo.renderOrder = 2;
  keepBehind(halo, group, 0.6, 0.7);
  const rayMat = new T.SpriteMaterial({ map: I.rays, color: 0xffe08a, transparent: true, opacity: 0.5, depthWrite: false });
  const ray = new T.Sprite(rayMat); ray.scale.set(3.6, 3.6, 1); ray.renderOrder = 3;
  keepBehind(ray, group, 0.7, 1.0);
  const floorMat = new T.MeshBasicMaterial({ map: X.glow, color: 0xffe08a, transparent: true, opacity: 0.95, depthWrite: false });
  const floor = new T.Mesh(new T.CircleGeometry(1.1, 48), floorMat);
  floor.scale.setScalar(1.6); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; floor.renderOrder = 3;
  const circleMat = new T.MeshBasicMaterial({ map: gmMagicCircle(), transparent: true, depthWrite: false });
  const circle = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), circleMat);
  circle.rotation.x = -Math.PI / 2; circle.position.y = 0.03; circle.renderOrder = 4;
  group.add(crown, halo, ray, floor, circle);
  disposables.push(crownMat, haloMat, rayMat, floorMat, floor.geometry, circleMat, circle.geometry);
  const stars = [];
  for (let i = 0; i < 22; i += 1) {
    const mat = new T.SpriteMaterial({ map: X.star, color: 0xffd25a, transparent: true, depthWrite: false });
    const sp = new T.Sprite(mat); sp.renderOrder = 14;
    sp.userData = { a: (i / 22) * Math.PI * 2 * 1.7, r: 1.2 + 0.25 * Math.sin(i * 2.1), y: 0.2 + ((i * 0.37) % 1) * 1.1, s: (i % 7 === 0 ? 0.2 : 0.07 + 0.08 * (((i * 37) % 10) / 10)), ph: i * 1.7 };
    group.add(sp); stars.push(sp); disposables.push(mat);
  }
  const anim = [(dt, t) => {
    bands.forEach(({ b, sp, i }) => { b.spin.rotation.y = t * sp + i; });
    trail.spin.rotation.y = t * 0.7;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.3);
    haloMat.opacity = 0.6 + pulse * 0.2;
    circle.rotation.z = t * 0.15;
    crown.position.y = 1.5 + Math.sin(t * 1.6) * 0.03;
    stars.forEach((sp) => {
      const u = sp.userData; const ang = u.a + t * 0.4;
      sp.position.set(Math.cos(ang) * u.r, u.y + Math.sin(t * 1.3 + u.ph) * 0.05, Math.sin(ang) * u.r);
      const tw = 0.6 + 0.4 * Math.sin(t * 4 + u.ph);
      sp.scale.setScalar(u.s * (0.7 + 0.5 * tw));
      sp.material.opacity = tw;
    });
  }];
  group.matrixAutoUpdate = false;
  wingVfxList.push({ group, disposables, anim, bodyMesh, born: performance.now() * 0.001 });
}
// 렌더 루프에서 매 프레임 호출 (sec: 초 단위 시간). 사라진 캐릭터의 이펙트는 자동으로 정리한다.
export function tickWingVfx() {
  const sec = performance.now() * 0.001;
  const dt = wingVfxLastSec === null ? 0 : Math.min(Math.max(sec - wingVfxLastSec, 0), 0.1);
  wingVfxLastSec = sec;
  let attached = 0; let shown = 0;
  for (let i = wingVfxList.length - 1; i >= 0; i -= 1) {
    const v = wingVfxList[i];
    const bm = v.bodyMesh;
    let root = bm; while (root.parent) root = root.parent;
    const inScene = !!root.isScene;
    if (inScene) v.seen = true;
    // 아직 장면에 붙기 전(로딩 중)에는 지우지 않고, 한 번 보인 뒤 사라졌을 때만 정리한다
    if ((!inScene && (v.seen || sec - v.born > 20)) || (v.expire && sec > v.expire)) {
      if (v.group.parent) v.group.parent.remove(v.group);
      v.disposables.forEach((d) => d.dispose && d.dispose());
      wingVfxList.splice(i, 1);
      continue;
    }
    if (!inScene) continue;
    // 캐릭터 부모와 상관없이 장면 맨 위에 붙이고, 매 프레임 몸의 월드 행렬을 따라가게 한다
    if (v.group.parent !== root) root.add(v.group);
    // 날개와 같은 좌표: 스킨 메시는 (뼈 월드행렬 × 뼈 역행렬 × bindMatrix) 로 그려지므로 똑같이 맞춘다
    const sk = bm.skeleton;
    if (sk && sk.bones.length) {
      if (v.boneIdx === undefined) {
        const bi = sk.bones.findIndex((b) => b.name === 'Spine02');
        v.boneIdx = bi >= 0 ? bi : Math.min(1, sk.bones.length - 1); // 새 몸 파일은 이름이 달라 2번째 뼈(허리 위)를 쓴다
      }
      const bone = sk.bones[v.boneIdx];
      bone.updateWorldMatrix(true, false);
      v.group.matrix.multiplyMatrices(bone.matrixWorld, sk.boneInverses[v.boneIdx]).multiply(bm.bindMatrix);
    } else {
      bm.updateWorldMatrix(true, false);
      v.group.matrix.copy(bm.matrixWorld);
    }
    v.group.matrixWorldNeedsUpdate = true;
    v.group.visible = true;
    attached += 1;
    v.anim.forEach((fn) => fn(dt, sec));
    shown += v.group.userData.lit || 0;
  }
  const tag = document.getElementById('buildTag');
  if (tag) tag.textContent = `v246 fx:${wingVfxList.length} in:${attached} star:${shown}${wingVfxErr ? ' err' : ''}`;
}

// 몸(model)에 머리/옷/신발/날개를 입힌다. 파일을 받는 동안 몸이 먼저 보이고, 도착하면 입혀진다.
export async function attachAvatarParts(model, gender, avatar) {
  const T = THREE_LIB;
  let bodyMesh = null;
  model.traverse((o) => { if (o.isSkinnedMesh && !bodyMesh) bodyMesh = o; });
  if (!bodyMesh) return;
  if (avatar?._gm && avatar._gmModel) { try { createGmVfx(bodyMesh); } catch (e) { console.warn('gm vfx failed', e); wingVfxErr = true; } return; }
  if (avatar?._titles?.length) { try { createTitleVfx(bodyMesh, avatar._titles); } catch (e) { console.warn('title vfx failed', e); } }
  const parts = pickAvatarParts(gender, avatar);
  if (parts.wings && bodyMesh.parent) { try { createWingVfx(parts.wings.id, bodyMesh); } catch (e) { console.warn('wing vfx failed', e); wingVfxErr = true; } }
  const ids = [parts.hair, parts.outfit?.id, parts.shoes?.id, parts.wings?.id].filter(Boolean);
  const gltfs = await Promise.all([avatarMaskReady, ...ids.map(loadItemGltf)]).then((r) => r.slice(1));
  reshapeBody(bodyMesh, gender, parts.outfit, parts.shoes);
  gltfs.forEach((gltf, gi) => {
    if (!gltf) return;
    let mesh = null;
    gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    if (!mesh) return;
    const sm = new T.SkinnedMesh(mesh.geometry, mesh.material);
    sm.castShadow = true;
    sm.frustumCulled = false;
    sm.position.copy(bodyMesh.position);
    sm.quaternion.copy(bodyMesh.quaternion);
    sm.scale.copy(bodyMesh.scale);
    bodyMesh.parent.add(sm);
    sm.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
  });
}

export function renderShopItemSVG(item) {
  if (item.category && CATEGORY_SLOT[item.category]) {
    return `<img class="item-thumb" src="./thumbs/${item.id}.jpg?v=246" alt="${item.name}" loading="lazy" />`;
  }
  const c = item.color || '#60A5FA';
  const stroke = '#0F172A';

  if (item.slot === 'eyewear') {
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="8" y="23" width="20" height="15" rx="4" fill="${c}" stroke="#FBBF24" stroke-width="2.5"/>
        <rect x="36" y="23" width="20" height="15" rx="4" fill="${c}" stroke="#FBBF24" stroke-width="2.5"/>
        <path d="M28 28 H36 M8 27 L4 25 M56 27 L60 25" stroke="#FBBF24" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (item.id === 'hat-crown') {
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <polygon points="12,46 16,20 26,33 32,16 38,33 48,20 52,46" fill="#FBBF24" stroke="#78350F" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="32" cy="36" r="3.5" fill="#EF4444"/>
        <circle cx="21" cy="38" r="2.8" fill="#3B82F6"/>
        <circle cx="43" cy="38" r="2.8" fill="#10B981"/>
      </svg>
    `;
  }
  if (item.id === 'outfit-jesus-1000') {
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="24" fill="none" stroke="#FDE047" stroke-width="2.5" stroke-dasharray="5 3"/>
        <path d="M21 15 L32 20 L43 15 L51 23 L46 31 L42 29 L42 54 H22 V29 L18 31 L13 23 Z" fill="#FFFDF7" stroke="#D97706" stroke-width="2.4"/>
        <path d="M32 24v16M26 30h12" stroke="#D97706" stroke-width="2.6" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (item.outfitStyle === 'armor') {
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M18 14 H46 L52 24 L45 31 L42 27 V52 H22 V27 L19 31 L12 24 Z" fill="#CBD5E1" stroke="#1E293B" stroke-width="2.5"/>
        <path d="M32 20 V42 M24 28 H40" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (item.outfitStyle === 'suit' || item.outfitStyle === 'princeSuit') {
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M19 14 H45 L51 23 L44 29 L42 26 V52 H22 V26 L20 29 L13 23 Z" fill="${c}" stroke="#0F172A" stroke-width="2.4"/>
        <polygon points="32,16 36,24 32,38 28,24" fill="#F8FAFC"/>
        <polygon points="32,22 35,28 32,39 29,28" fill="#F59E0B"/>
      </svg>
    `;
  }
  if (item.slot === 'top' || item.slot === 'dress') {
    const isDress = item.slot === 'dress';
    return `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M22 14 L32 19 L42 14 L52 22 L47 31 L42 28 L42 ${isDress ? '54' : '48'} L22 ${isDress ? '54' : '48'} L22 28 L17 31 L12 22 Z"
              fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        ${isDress ? '<path d="M22 36 H42" stroke="#FBBF24" stroke-width="2.5"/>' : ''}
        ${item.pattern === 'cross' || item.pattern === 'disciple' ? '<path d="M32 25v14M27 30h10" stroke="#FFF" stroke-width="2.5" stroke-linecap="round"/>' : ''}
        ${item.pattern === 'heart' ? '<circle cx="32" cy="32" r="4.5" fill="#FFF1F2"/>' : ''}
        ${item.pattern === 'star' || item.pattern === 'prince' ? '<circle cx="32" cy="32" r="5" fill="#FEF08A"/>' : ''}
        ${item.pattern === 'armor' ? '<rect x="27" y="24" width="10" height="15" rx="2" fill="none" stroke="#FACC15" stroke-width="2"/>' : ''}
      </svg>
    `;
  }
  if (item.slot === 'bottom') {
    return item.pattern === 'pleat'
      ? `<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="20,18 44,18 52,48 12,48" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/></svg>`
      : `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 16 H44 L47 50 H35 L32 32 L29 50 H17 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  }
  if (item.slot === 'shoes') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M16 28 H32 L38 36 H50 A5 5 0 0 1 55 41 V46 H14 V32 A4 4 0 0 1 18 28 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  }
  if (item.slot === 'neck') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 16 Q32 42 46 16" fill="none" stroke="#FBBF24" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="39" r="7" fill="${c}" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  if (item.slot === 'wrist') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="25" y="12" width="14" height="40" rx="4" fill="${c}" stroke="${stroke}" stroke-width="2.2"/><rect x="21" y="22" width="22" height="20" rx="5" fill="#FBBF24" stroke="${stroke}" stroke-width="2.2"/></svg>`;
  }
  if (item.slot === 'hat' || item.slot === 'animalBody') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="34" r="18" fill="${c}" stroke="${stroke}" stroke-width="2.5"/><circle cx="26" cy="32" r="2.5" fill="#18181B"/><circle cx="38" cy="32" r="2.5" fill="#18181B"/></svg>`;
  }
  if (item.slot === 'hand') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><line x1="20" y1="48" x2="44" y2="16" stroke="${c}" stroke-width="6" stroke-linecap="round"/><circle cx="44" cy="16" r="6" fill="#FEF08A" stroke="${stroke}" stroke-width="2"/></svg>`;
  }
  if (item.slot === 'back') {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M30 32 C16 14 8 22 14 38 C18 46 26 42 30 36 Z" fill="${c}" stroke="${stroke}" stroke-width="2.2"/><path d="M34 32 C48 14 56 22 50 38 C46 46 38 42 34 36 Z" fill="${c}" stroke="${stroke}" stroke-width="2.2"/></svg>`;
  }
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="34" rx="20" ry="12" fill="${c}" stroke="${stroke}" stroke-width="2.5"/><circle cx="22" cy="46" r="4" fill="#334155"/><circle cx="42" cy="46" r="4" fill="#334155"/></svg>`;
}

export function getSeatSpawn(index) {
  const cols = 7;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: -7.2 + col * 2.4, z: -1.0 + row * 2.1, rot: 0 };
}

export function cleanSlot(id, cat, gender) {
  const it = CLOTHES_CATALOG.find((c) => c.id === id);
  return it && it.category === cat && itemFitsGender(it, gender) ? id : '';
}

export function normalizeStudent(raw, idx = 0) {
  const spawn = getSeatSpawn(idx);
  const rawHair = String(raw.avatar?.hair || '');
  const inferredGender = raw.gender || (rawHair.includes('female') ? 'female' : 'male');
  const hairId = VALID_HAIR_IDS.has(rawHair)
    ? rawHair
    : (inferredGender === 'female' ? 'long-female' : 'short-male');
  const baseOwned = Array.isArray(raw.ownedClothes) && raw.ownedClothes.length > 0
    ? raw.ownedClothes
    : [...BASE_OWNED_IDS];

  const serverCleared = typeof raw.chatClearedAt === 'number' ? raw.chatClearedAt : 0;
  const localCleared = getLocalClearedAt(raw.id);

  return {
    ...raw,
    gender: inferredGender,
    coins: typeof raw.coins === 'number' ? raw.coins : 0,
    rot: typeof raw.rot === 'number' ? raw.rot : 0,
    chatClearedAt: Math.max(serverCleared, localCleared),
    online: Boolean(raw.online),
    lastSeen: typeof raw.lastSeen === 'number' ? raw.lastSeen : 0,
    ownedClothes: Array.from(new Set([...baseOwned, ...BASE_OWNED_IDS])),
    x: typeof raw.x === 'number' ? raw.x : spawn.x,
    z: typeof raw.z === 'number' ? raw.z : spawn.z,
    avatar: {
      skin: raw.avatar?.skin || 'cream',
      hair: hairId,
      hairColor: raw.avatar?.hairColor || 'black',
      outfit: cleanSlot(raw.avatar?.outfit, 'outfit', inferredGender),
      shoes: cleanSlot(raw.avatar?.shoes, 'shoes', inferredGender),
      wings: cleanSlot(raw.avatar?.wings, 'wings', inferredGender),
      charSkin: cleanSlot(raw.avatar?.charSkin, 'skin', inferredGender)
    }
  };
}
