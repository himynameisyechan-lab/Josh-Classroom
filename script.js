import * as THREE_LIB from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
window.THREE = THREE_LIB;
console.info('정릉제일교회 3D v224');
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore,
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  orderBy,
  limit,
  where,
  onSnapshot,
  runTransaction,
  increment,
  deleteField,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

import {
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  updatePassword,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCeLeUZ7zUOEPd3c4EAxDIdVehNypPN9A8',
  authDomain: 'joshclassroom-edf20.firebaseapp.com',
  projectId: 'joshclassroom-edf20',
  storageBucket: 'joshclassroom-edf20.firebasestorage.app',
  messagingSenderId: '593008733745',
  appId: '1:593008733745:web:6abcd7af12c9da7a672f10',
  measurementId: 'G-85C2V7YGP5'
};

const MAX_STUDENTS = 30;
const QUIZ_COUNTED_ROUNDS = 3; // 하루에 순위 점수로 인정되는 퀴즈 판 수
const ONLINE_TIMEOUT_MS = 90000;
const HEARTBEAT_INTERVAL_MS = 30000;

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = initializeAuth(app, { persistence: inMemoryPersistence });
const signupAuth = initializeAuth(initializeApp(firebaseConfig, 'signup'), { persistence: inMemoryPersistence });
const toEmail = (id) => `${id.trim().toLowerCase()}@church.example`;
// 비밀번호 초기화를 하면 새 로그인 계정(아이디.r2, .r3 …)으로 옮겨 가므로 버전별 이메일을 만든다
const MAX_AUTH_VER = 5;
const toEmailV = (id, ver) => (ver > 1 ? `${id.trim().toLowerCase()}.r${ver}@church.example` : toEmail(id));
// 비밀번호 초기화 때마다 새로 만드는 6자리 임시 비밀번호 (고정값을 쓰면 아이디만 알아도 로그인할 수 있음)
const makeTempPassword = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, '0');
};
// 비밀번호 초기화를 막아 둘 학생 이름
const normName = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const NO_RESET_NAMES = ['GM조시', 'GM사라'].map(normName);
const isNoReset = (stu) => NO_RESET_NAMES.includes(normName(stu?.name));
const classroomDocRef = doc(db, 'classrooms', 'main');
const studentsColRef = collection(db, 'classrooms', 'main', 'students');
const messagesColRef = collection(db, 'classrooms', 'main', 'messages');
const mutesColRef = collection(db, 'classrooms', 'main', 'mutes');
// 로그인 아이디는 선생님만 읽을 수 있는 곳에 따로 둔다 (학생 문서는 반 친구 모두가 읽을 수 있음)
const accountsColRef = collection(db, 'classrooms', 'main', 'accounts');
let loginIdById = new Map();
const loginIdOf = (stu) => (stu && (loginIdById.get(stu.id) || stu.loginId)) || '';
let mutedIds = new Set();

const PROFANITY_PATTERNS = [
  /시[발빨팔]/gi,
  /씨[발빨팔바]/gi,
  /ㅅㅂ/g,
  /ㅆㅂ/g,
  /병[신쉰]/gi,
  /ㅂㅅ/g,
  /개새끼/gi,
  /새끼/gi,
  /존나/gi,
  /ㅈㄴ/g,
  /지랄/gi,
  /ㅈㄹ/g,
  /미친[놈년]/gi,
  /꺼져/gi,
  /닥쳐/gi,
  /뒤져/gi,
  /죽어라/gi,
  /바보/gi,
  /멍청이/gi,
  /찐따/gi,
  /fuck/gi,
  /shit/gi,
  /bitch/gi,
  /asshole/gi
];

function filterBadWords(rawText) {
  let clean = String(rawText || '');
  PROFANITY_PATTERNS.forEach((regex) => {
    clean = clean.replace(regex, (match) => '*'.repeat(match.length));
  });
  return clean;
}

function getLocalClearedAt(userKey) {
  try {
    return Number(localStorage.getItem(`chat_cleared_${userKey}`) || 0);
  } catch {
    return 0;
  }
}

function setLocalClearedAt(userKey, ts) {
  try {
    localStorage.setItem(`chat_cleared_${userKey}`, String(ts));
  } catch {
    // 무시
  }
}

const SKIN_OPTIONS = [
  { id: 'cream', label: '크림', color: '#F5E6CC' },
  { id: 'white', label: '화이트', color: '#FFE8D6' },
  { id: 'brown', label: '브라운', color: '#8D5524' },
  { id: 'green', label: '초록', color: '#58B368' },
  { id: 'ghost-blue', label: '블루', color: '#9CC5E8' }
];

const HAIR_COLOR_OPTIONS = [
  { id: 'black', label: '검정색', color: '#27272A' },
  { id: 'brown', label: '갈색', color: '#6B3E26' },
  { id: 'gold', label: '금색', color: '#EAB308' },
  { id: 'wine', label: '레드와인', color: '#7F1D1D' }
];

const HAIR_OPTIONS = [
  { id: 'short-male', label: '남자 캐릭터', gender: 'male' },
  { id: 'long-female', label: '여자 캐릭터', gender: 'female' }
];

const VALID_HAIR_IDS = new Set(['short-male', 'mid-male', 'long-female', 'short-female']);

const COIN_IMG = './coin.webp?v=224';
const coinImg = (size = '') => `<img class="coin-ico ${size}" src="${COIN_IMG}" alt="" draggable="false" />`;
// 종류별 일괄 가격 (코인). hat / mount 는 아이템이 생길 때까지 칸만 예약.
const ITEM_PRICE_OVERRIDE = { wings_small: 1500, outfit_default_male: 0, outfit_default_female: 0 };
const ITEM_PRICING = { outfit: 200, hair: 800, shoes: 100, wings: 3000, hat: 600, mount: 8000, skin: 1000 };
const CATEGORY_SLOT = { outfit: 'outfit', hair: 'hairStyle', shoes: 'shoes', wings: 'wings', skin: 'charSkin' };
// 캐릭터 스킨: 몸 전체를 바꾸는 시즌 한정 캐릭터. 고유 동작 이름은 GLB 안의 애니메이션 이름
// dance / jump 버튼에 연결되는 고유 동작. 배열이면 순서대로 이어서 재생 (web: 거미줄 표시)
const SKIN_MODELS = {
  skin_kpopstar: { file: 'items/skin_kpopstar.glb', gender: 'female', dance: 'All_Night_Dance', jump: 'Gentlemans_Bow', scale: 2.9, icons: ['stage', 'bow'], danceLabel: '댄스', jumpLabel: '무대인사' },
  skin_spiderhero: { file: 'items/skin_spiderhero.glb', gender: 'male', dance: ['Spider_Shoot', 'Spider_Hang', 'Spider_Drop'], jump: 'Step_Step_Turn_Kick', web: true, scale: 2.9, icons: ['web', 'kick'], danceLabel: '거미줄 타기', jumpLabel: '발차기' }
};

// mask: [minY, maxY] — 이 높이 안에 있는 '속옷 부분'만 숨김 (팔·다리·손은 항상 보임)
const CLOTHES_CATALOG = [
  { id: 'outfit_hoodie', category: 'outfit', name: '요나의 후디', gender: 'all', mask: [0.25, 0.76] },
  { id: 'outfit_windbreaker', category: 'outfit', name: '엘리야의 바람막이', gender: 'all', mask: [0.25, 0.76] },
  { id: 'outfit_cargo', category: 'outfit', name: '느헤미야의 작업복', gender: 'male', mask: [0.15, 0.76], legs: [0.045, 0.55], arms: { lo: 0.09, xmax: 0.315, ymin: 0.38, ymax: 0.80 } },
  { id: 'outfit_suit', category: 'outfit', name: '솔로몬의 수트', gender: 'male', mask: [0.15, 0.76], legs: [0.10, 0.55], arms: { lo: 0.17, xmax: 0.315, ymin: 0.38, ymax: 0.77 } },
  { id: 'outfit_tennis', category: 'outfit', name: '미리암의 원피스', gender: 'female', mask: [0.40, 0.76], belly: { x: 0.14, y0: 0.50, y1: 0.66, all: false } },
  { id: 'outfit_esther', category: 'outfit', name: '에스더 드레스', gender: 'female', mask: [0.30, 0.76], belly: { x: 0.19, y0: 0.36, y1: 0.64, all: true }, arms: { lo: 0.09, xmax: 0.22, ymin: 0.38, ymax: 0.80 } },
  { id: 'outfit_default_male', category: 'outfit', name: '기본 옷', gender: 'male', mask: [0.15, 0.76], isDefault: true, arms: { lo: 0.13, xmax: 0.245, ymin: 0.38, ymax: 0.74 } },
  { id: 'outfit_default_female', category: 'outfit', name: '기본 옷', gender: 'female', mask: [0.15, 0.76], isDefault: true, arms: { lo: 0.25, xmax: 0.34, ymin: 0.38, ymax: 0.53 } },
  { id: 'shoes_sneakers', category: 'shoes', name: '복음의 신 스니커즈', gender: 'all', foot: { top: 0.20, ramp: 0.10 } },
  { id: 'shoes_boots', category: 'shoes', name: '여호수아의 부츠', gender: 'male', foot: { top: 0.34, ramp: 0.20 } },
  { id: 'shoes_platform', category: 'shoes', name: '룻의 플랫폼 슈즈', gender: 'female', foot: { top: 0.22, ramp: 0.05, fs: 0.99, lift: 0.06 } },
  { id: 'wings_small', category: 'wings', name: '가브리엘의 날개', gender: 'all' },
  { id: 'wings_archangel', category: 'wings', name: '미가엘의 날개', gender: 'all' },
  { id: 'skin_kpopstar', category: 'skin', name: '케이팝스타', gender: 'female', limited: true, season: '2026년 12월' },
  { id: 'skin_spiderhero', category: 'skin', name: '스파이더 히어로', gender: 'male', limited: true, season: '2026년 12월' }
].map((it) => ({ ...it, slot: CATEGORY_SLOT[it.category], price: ITEM_PRICE_OVERRIDE[it.id] ?? ITEM_PRICING[it.category] }));

const SLOT_LABELS = {
  outfit: '한벌옷',
  hairStyle: '헤어스타일',
  shoes: '신발',
  wings: '날개/망토',
  charSkin: '캐릭터 스킨'
};

const ITEM_CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'outfit', label: '한벌옷' },
  { id: 'shoes', label: '신발' },
  { id: 'wings', label: '날개' },
  { id: 'skin', label: '스킨' }
];

const BASE_OWNED_IDS = [];
const itemFitsGender = (item, gender) => !item.gender || item.gender === 'all' || item.gender === gender;
const AVATAR_SLOTS = ['outfit', 'shoes', 'wings', 'charSkin'];

// ---------- 3D 아바타: 기본 몸 + 착용 파츠 (뼈를 공유하는 SkinnedMesh) ----------
const itemGltfCache = {};
const itemGltfLoader = new GLTFLoader();
function loadItemGltf(id) {
  if (!itemGltfCache[id]) {
    itemGltfCache[id] = itemGltfLoader.loadAsync(`./items/${id}.glb?v=224`)
      .catch((err) => { console.warn('아이템 로드 실패:', id, err); return null; });
  }
  return itemGltfCache[id];
}
let avatarMask = null;
const avatarMaskReady = fetch('./avatar_mask.json?v=224').then((r) => r.json()).then((j) => { avatarMask = j; })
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
function createGmSummon() {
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
function createMonthlyFx() {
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
const EMOTE_ICONS = {
  dance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="2.2" fill="currentColor"/><path d="M12 8v6M12 10L6 5M12 10l6-5M12 14l-4 6M12 14l5 5"/></svg>',
  jump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="6" r="2.2" fill="currentColor"/><path d="M12 9v5M12 10l-5 3M12 10l5 3M12 14l-3 3M12 14l3 3"/><path d="M7 21h10" stroke-dasharray="1 3"/></svg>',
  stage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="6" r="2.2" fill="currentColor"/><path d="M11 9v5M11 11L6 14M11 11l5-5M11 14l-3 6M11 14l4 5"/><path d="M19 2v3M17.5 3.5h3" /></svg>',
  bow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="7" r="2.2" fill="currentColor"/><path d="M13 10l-4 4M13 10l3 4M9 14l-1 7M9 14l5 6M13 10l-5-2"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v8"/><circle cx="12" cy="14" r="2.2" fill="currentColor"/><path d="M12 16v3M12 17l-4 3M12 17l4 3M12 15l-4-1M12 15l4-1"/></svg>',
  kick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="5" r="2.2" fill="currentColor"/><path d="M8 8v6M8 10l-4 3M8 10l4-2M8 14l-3 6M8 14l11-3"/><path d="M20 8l-2 2M21 12h-2" /></svg>'
};
// 시즌 한정 스킨 판매 종료 시각 (예: '2027-02-28T23:59:59+09:00'). 비워 두면 기간 표시 없이 계속 판매
const SEASON_LIMITED_END = '2027-01-31T23:59:59+09:00';
const SNOWFLAKE_SVG = '<svg class="snow-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>';
// ===== 계절 테마 (겨울 에디션 / 기본) =====
let currentTheme = 'winter';
try { const t = localStorage.getItem('dtTheme'); if (t === 'spring' || t === 'winter') currentTheme = t; } catch (e) { /* ignore */ }
function themedImg(name) { return `./${currentTheme === 'winter' ? 'winter-' : ''}${name}.webp?v=224`; }
function applyTheme(t) {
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
const GM_NAMES = ['GM조시', 'GM사라'].map(normName); // GM 계정 이름 (공백·대소문자 무시)
// GM 마다 쓰는 캐릭터 파일 (사라는 리깅 동작 없이 서서 떠다니기만 함)
const GM_MODEL_KEYS = { [normName('GM조시')]: 'gm', [normName('GM사라')]: 'gmsara' };
const GM_MODEL_FILES = { gm: './gm.glb', gmsara: './gm_sara.glb' };
const gmKeyOf = (name) => GM_MODEL_KEYS[normName(name)] || 'gm';
/* ===== 칭호: 교사가 칭호마다 받을 학생 한 명을 고른다 (classrooms/main.titleHolders) ===== */
const TITLE_DEFS = [
  { id: 'quiz', en: 'MONTHLY QUIZ CHAMPION', ko: '이달의 퀴즈왕', tier: 'gold' },
  { id: 'give', en: 'MONTHLY GENEROUS HEART', ko: '이달의 기부왕', tier: 'gold' },
  { id: 'attend', en: 'MONTHLY FAITHFUL ONE', ko: '이달의 출석왕', tier: 'gold' },
  { id: 'kind', en: 'WEEKLY KINDNESS STAR', ko: '이번주 친절왕', tier: 'blue' },
  { id: 'manner', en: 'WEEKLY GRACE & MANNERS', ko: '이번주 매너왕', tier: 'blue' },
  { id: 'focus', en: 'WEEKLY FOCUS MASTER', ko: '이번주 집중왕', tier: 'blue' }
];
const TITLE_COLORS = { gold: { line: '#f1d98a', fill: 'rgba(176,140,40,0.42)', text: '#fdf2c4', edge: '#3f3008' }, blue: { line: '#7fd3ff', fill: 'rgba(110,200,255,0.26)', text: '#eefaff', edge: '#0d4a75' } };
let titleHolders = {};
let titleHistory = {};
function kstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }
function titlePeriodKey(def) {
  const d = kstNow();
  const y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, '0');
  if (def.tier === 'gold') return `m${y}${m}`;
  const mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000); // 이번 주 월요일
  return `w${mon.getUTCFullYear()}${String(mon.getUTCMonth() + 1).padStart(2, '0')}${String(mon.getUTCDate()).padStart(2, '0')}`;
}
function isBirthdayToday(studentId) {
  const st = studentId && students.find((x) => x.id === studentId);
  const b = String(st?.birthday || '');
  if (!/^\d{2}-\d{2}$/.test(b)) return false;
  // 생일 전후 7일씩(총 15일) 동안 생일 칭호 (해가 바뀌는 12월~1월도 가까운 쪽 생일로 계산)
  const d = kstNow();
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const [bm, bd] = b.split('-').map(Number);
  return [-1, 0, 1].some((dy) => Math.abs(Date.UTC(d.getUTCFullYear() + dy, bm - 1, bd) - today) <= 7 * 86400000);
}
function titleIdsOf(studentId) {
  const ids = TITLE_DEFS.filter((d) => studentId && titleHolders[d.id] === studentId).map((d) => d.id);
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
function hasMonthlyTitle(studentId) {
  return titleIdsOf(studentId).some((id) => TITLE_DEFS.find((d) => d.id === id)?.tier === 'gold');
}
function makeTitleTexture(def) {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 128;
  const g = c.getContext('2d');
  const col = TITLE_COLORS[def.tier] || TITLE_COLORS.gold;
  const royal = def.tier === 'gold'; // 이달의 칭호: 앤틱 골드 + 이중 테두리 + 왕관
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const units = 2; const unit = 2048 / units;
  if (royal) {
    g.fillStyle = 'rgba(176,140,40,0.42)'; g.fillRect(0, 0, 2048, 128);
    g.strokeStyle = '#f1d98a'; g.lineWidth = 3;
    g.strokeRect(8, 8, 2032, 112); g.strokeRect(17, 17, 2014, 94);
    g.font = '700 40px "Noto Serif KR", Georgia, "Times New Roman", serif';
    if ('letterSpacing' in g) g.letterSpacing = '3px';
    for (let k = 0; k < units; k += 1) {
      const x = unit * k + unit * 0.45;
      g.lineWidth = 8; g.strokeStyle = col.edge; g.strokeText(def.en, x, 66);
      g.fillStyle = col.text; g.fillText(def.en, x, 66);
      drawCrown(g, unit * k + unit * 0.945, 66, 0.8, '#fdf2c4');
    }
  } else {
    g.fillStyle = col.fill; g.fillRect(0, 0, 2048, 128);
    g.fillStyle = col.line; g.fillRect(0, 8, 2048, 4); g.fillRect(0, 116, 2048, 4);
    g.font = '800 44px "Noto Serif KR", Georgia, "Times New Roman", serif';
    if ('letterSpacing' in g) g.letterSpacing = '3px';
    for (let k = 0; k < units; k += 1) {
      const x = unit * k + unit * 0.46;
      g.lineWidth = 9; g.strokeStyle = col.edge; g.strokeText(def.en, x, 66);
      g.fillStyle = col.text; g.fillText(def.en, x, 66);
      drawStar4(g, unit * k + unit * 0.955, 64, 16, 5, col.line);
    }
  }
  const tex = new THREE_LIB.CanvasTexture(c);
  tex.colorSpace = THREE_LIB.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
// 칭호 띠: 5초마다 3초 동안 은은하게 나타났다 사라진다. 칭호가 여러 개면 돌아가며 하나씩.
function createTitleVfx(bodyMesh, titleIds) {
  if (!bodyMesh.parent) return;
  const defs = titleIds.map((id) => TITLE_DEFS.find((d) => d.id === id)).filter(Boolean);
  if (!defs.length) return;
  const T = THREE_LIB;
  const group = new T.Group();
  const disposables = [];
  const texs = defs.map(makeTitleTexture);
  disposables.push(...texs);
  const grand = defs.some((d) => d.tier === 'gold');
  const geo = new T.CylinderGeometry(0.72, 0.72, 0.26, 80, 1, true);
  const pivot = new T.Group();
  pivot.position.set(0, 0.55, 0);
  pivot.rotation.z = 0.05;
  const spin = new T.Group();
  pivot.add(spin);
  const mats = [];
  [[T.BackSide, 10], [T.FrontSide, 11]].forEach(([side, order]) => {
    const mat = new T.MeshBasicMaterial({ map: texs[0], transparent: true, opacity: 0, side, depthWrite: false, depthTest: true });
    const mesh = new T.Mesh(geo, mat);
    mesh.renderOrder = order;
    spin.add(mesh);
    mats.push(mat);
    disposables.push(mat);
  });
  group.add(pivot);
  disposables.push(geo);
  const offset = Math.random() * 5;
  let lastCycle = -1;
  const anim = [(dt, t) => {
    const tt = t + offset;
    const cycle = Math.floor(tt / 5);
    const ph = tt - cycle * 5;
    if (cycle !== lastCycle) { lastCycle = cycle; mats.forEach((m) => { m.map = texs[cycle % texs.length]; m.needsUpdate = true; }); }
    const a = ph < 0.8 ? ph / 0.8 : ph < 3 ? 1 : ph < 3.8 ? 1 - (ph - 3) / 0.8 : 0;
    const cur = defs[cycle % defs.length];
    const gold = cur.tier === 'gold';
    mats[0].opacity = a * (gold ? 0.6 : 0.5);
    mats[1].opacity = a * (gold ? 0.95 : 0.8);
    spin.rotation.y = -tt * 0.35;
  }];
  group.matrixAutoUpdate = false;
  wingVfxList.push({ group, disposables, anim, bodyMesh, born: performance.now() * 0.001 });
}
const GM_FLOAT_Y = 4.0;
function isGmName(name) { return GM_NAMES.includes(normName(name)); }
function makeGmBandTexture() {
  const W = 4096; const H = 128; const UNITS = 12;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 200, 60, 0.30)';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255, 238, 160, 0.95)';
  g.fillRect(0, 5, W, 7);
  g.fillRect(0, H - 12, W, 7);
  g.font = '900 78px "Noto Serif KR", Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const unit = W / UNITS;
  for (let k = 0; k < UNITS; k += 1) {
    const x = unit * k + unit * 0.36;
    g.lineWidth = 12; g.strokeStyle = '#6b3500';
    g.strokeText('GM', x, H / 2 + 4);
    g.fillStyle = '#ffd54a';
    g.fillText('GM', x, H / 2 + 4);
    // 네 꼭짓점 별
    const sx = unit * k + unit * 0.78; const sy = H / 2; const r = 24; const q = 7;
    g.beginPath();
    g.moveTo(sx, sy - r); g.lineTo(sx + q, sy - q); g.lineTo(sx + r, sy); g.lineTo(sx + q, sy + q);
    g.lineTo(sx, sy + r); g.lineTo(sx - q, sy + q); g.lineTo(sx - r, sy); g.lineTo(sx - q, sy - q);
    g.closePath();
    g.lineWidth = 5; g.strokeStyle = '#8a4b00'; g.stroke();
    g.fillStyle = '#fff6c4'; g.fill();
  }
  const tex = new THREE_LIB.CanvasTexture(c);
  tex.colorSpace = THREE_LIB.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
// 'GM' 이 적힌 금빛 띠 두 줄이 서로 반대로 기울어진 채 캐릭터 둘레를 돈다
function createGmVfx(bodyMesh) {
  if (!bodyMesh.parent) return;
  const T = THREE_LIB;
  const group = new T.Group();
  const disposables = [];
  const tex = makeGmBandTexture();
  disposables.push(tex);
  const bands = [];
  // 투명 띠는 그리는 순서가 섞이기 쉬워서, 띠마다 '뒤쪽 면'과 '앞쪽 면'을 따로 만들어
  // 큰 띠 뒤 → 작은 띠 뒤 → 작은 띠 앞 → 큰 띠 앞 순서로 그린다.
  [{ r: 1.38, tilt: -0.24, speed: -0.42, back: 6, front: 9 }, { r: 1.18, tilt: 0.22, speed: 0.55, back: 7, front: 8 }].forEach((cfg) => {
    const geo = new T.CylinderGeometry(cfg.r, cfg.r, 0.24, 96, 1, true);
    const pivot = new T.Group();
    pivot.position.set(0, 0.74, 0);
    pivot.rotation.z = cfg.tilt;
    const spin = new T.Group();
    pivot.add(spin);
    [['back', T.BackSide, cfg.back], ['front', T.FrontSide, cfg.front]].forEach(([, side, order]) => {
      const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, side, depthWrite: false, depthTest: true });
      const mesh = new T.Mesh(geo, mat);
      mesh.renderOrder = order;
      spin.add(mesh);
      disposables.push(mat);
    });
    group.add(pivot);
    disposables.push(geo);
    bands.push({ mesh: spin, speed: cfg.speed });
  });
  // 은은한 광채: 몸 뒤의 부드러운 금빛 후광 + 바닥 빛 + 천천히 오르는 빛 알갱이
  const glowCv = document.createElement('canvas');
  glowCv.width = glowCv.height = 128;
  const gg = glowCv.getContext('2d');
  const grad = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,236,170,0.95)');
  grad.addColorStop(0.35, 'rgba(255,214,110,0.45)');
  grad.addColorStop(1, 'rgba(255,200,80,0)');
  gg.fillStyle = grad; gg.fillRect(0, 0, 128, 128);
  const glowTex = new T.CanvasTexture(glowCv);
  disposables.push(glowTex);
  const auraMat = new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: true, blending: T.AdditiveBlending, opacity: 0.32 });
  const aura = new T.Sprite(auraMat);
  aura.position.set(0, 0.62, -0.05);
  aura.scale.set(1.9, 1.9, 1);
  aura.renderOrder = 4;
  group.add(aura);
  disposables.push(auraMat);
  const floorMat = new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.4 });
  const floorGlow = new T.Mesh(new T.PlaneGeometry(1.7, 1.7), floorMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, 0.012, 0);
  floorGlow.renderOrder = 3;
  group.add(floorGlow);
  disposables.push(floorMat, floorGlow.geometry);
  const motes = [];
  const moteMat = new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.7 });
  disposables.push(moteMat);
  for (let i = 0; i < 10; i += 1) {
    const m = new T.Sprite(moteMat);
    const sz = 0.05 + Math.random() * 0.05;
    m.scale.set(sz, sz, 1);
    m.renderOrder = 12;
    group.add(m);
    motes.push({ m, ang: Math.random() * Math.PI * 2, rad: 0.38 + Math.random() * 0.4, ph: Math.random(), sp: 0.12 + Math.random() * 0.1 });
  }
  const anim = [(dt, t) => {
    bands.forEach((b) => { b.mesh.rotation.y = t * b.speed; });
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.3);
    auraMat.opacity = 0.26 + pulse * 0.14;
    floorMat.opacity = 0.32 + pulse * 0.14;
    motes.forEach((mt) => {
      const u = (t * mt.sp + mt.ph) % 1;
      mt.m.position.set(Math.cos(mt.ang + t * 0.3) * mt.rad, 0.05 + u * 1.2, Math.sin(mt.ang + t * 0.3) * mt.rad * 0.6);
    });
  }];
  group.matrixAutoUpdate = false;
  wingVfxList.push({ group, disposables, anim, bodyMesh, born: performance.now() * 0.001 });
}
// 렌더 루프에서 매 프레임 호출 (sec: 초 단위 시간). 사라진 캐릭터의 이펙트는 자동으로 정리한다.
function tickWingVfx() {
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
    if (!inScene && (v.seen || sec - v.born > 20)) {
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
  if (tag) tag.textContent = `v224 fx:${wingVfxList.length} in:${attached} star:${shown}${wingVfxErr ? ' err' : ''}`;
}

// 몸(model)에 머리/옷/신발/날개를 입힌다. 파일을 받는 동안 몸이 먼저 보이고, 도착하면 입혀진다.
async function attachAvatarParts(model, gender, avatar) {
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

function renderShopItemSVG(item) {
  if (item.category && CATEGORY_SLOT[item.category]) {
    return `<img class="item-thumb" src="./thumbs/${item.id}.jpg?v=224" alt="${item.name}" loading="lazy" />`;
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

function getSeatSpawn(index) {
  const cols = 7;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: -7.2 + col * 2.4, z: -1.0 + row * 2.1, rot: 0 };
}

function cleanSlot(id, cat, gender) {
  const it = CLOTHES_CATALOG.find((c) => c.id === id);
  return it && it.category === cat && itemFitsGender(it, gender) ? id : '';
}

function normalizeStudent(raw, idx = 0) {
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

let className = '정릉제일교회 유치아동부';
let teacherChatClearedAt = getLocalClearedAt('teacher');
let students = [];
let messages = [];
let currentSession = null;
// 지금 로그인한 학생 (선생님이면 null). 말씀 보상처럼 화면 코드 밖에서도 쓰므로 맨 위에 둔다
function getLoggedInStudent() {
  if (!currentSession || currentSession.role !== 'student') return null;
  return students.find((s) => s.id === currentSession.studentId) || null;
}
let currentStudioMode = 'wardrobe';
let currentWardrobeCategory = 'all';
let currentShopCategory = 'all';
let previewItem = null;
let heartbeatTimer = null;
let knownOnlineIds = new Set();
let hasLoadedInitialStudents = false;

function isStudentOnline(stu, now = Date.now()) {
  if (!stu) return false;
  if (currentSession?.role === 'student' && currentSession.studentId === stu.id) {
    return true;
  }
  return Boolean(stu.online) && (now - (stu.lastSeen || 0)) < ONLINE_TIMEOUT_MS;
}

function getOnlineStudents() {
  const now = Date.now();
  return students.filter((s) => isStudentOnline(s, now));
}

async function saveRoomConfig() {
  try {
    await setDoc(classroomDocRef, {
      className,
      maxStudents: MAX_STUDENTS,
      updatedAt: Date.now()
    }, { merge: true });
  } catch (err) {
    console.error('반 설정 저장 실패:', err);
    alert(`저장 실패: ${err.message}`);
  }
}


// ===== 오늘의 말씀 (개역한글) =====
let todayWord = null; // { bi(1~66), c1, v1, c2, v2 }
let bibleIndex = null;
const bibleCache = {};
let bibleAllLoaded = false;
const wordState = { pos: 0, sel: { bi: 43, c1: 3, v1: 16, c2: 3, v2: 21 }, hits: null, query: '' };
const wordEsc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

async function bibleLoadIndex() {
  if (bibleIndex) return bibleIndex;
  const r = await fetch('./bible/index.json?v=224');
  bibleIndex = await r.json();
  return bibleIndex;
}
const BIBLE_GROUPS = [[1, 5], [6, 17], [18, 22], [23, 39], [40, 44], [45, 66]]; // 파일 수를 줄이려고 여러 권씩 묶어 둠
const bibleGroupLoading = {};
async function bibleLoadBook(bi) {
  if (bibleCache[bi]) return bibleCache[bi];
  const g = BIBLE_GROUPS.findIndex(([a, b]) => bi >= a && bi <= b) + 1;
  if (!bibleGroupLoading[g]) {
    bibleGroupLoading[g] = fetch(`./bible/g${g}.json?v=224`).then((r) => { if (!r.ok) throw new Error('본문 파일 없음'); return r.json(); })
      .then((d) => { Object.keys(d).forEach((k) => { bibleCache[Number(k)] = d[k]; }); }).catch((e) => { bibleGroupLoading[g] = null; throw e; });
  }
  await bibleGroupLoading[g];
  if (!bibleCache[bi]) throw new Error('본문 없음');
  return bibleCache[bi];
}
// 한 장 안에서 절 번호와 (합쳐진 절의) 끝 번호를 계산
function bibleChapterVerses(arr, c) {
  const ch = arr[c - 1] || [];
  const out = [];
  for (let i = 0; i < ch.length; i += 1) {
    if (!ch[i]) continue;
    let j = i + 1;
    while (j < ch.length && !ch[j]) j += 1;
    out.push({ c, s: i + 1, e: j, t: ch[i] });
  }
  return out;
}
async function wordVersesOf(w) {
  const arr = await bibleLoadBook(w.bi);
  const list = [];
  for (let c = w.c1; c <= w.c2; c += 1) {
    bibleChapterVerses(arr, c).forEach((v) => {
      if (c === w.c1 && v.e < w.v1) return;
      if (c === w.c2 && v.s > w.v2) return;
      list.push(v);
    });
  }
  return list;
}
function wordRefLabel(w) {
  const name = bibleIndex?.[w.bi - 1]?.n || '';
  if (w.c1 === w.c2) return `${name} ${w.c1}장 ${w.v1}${w.v2 !== w.v1 ? `~${w.v2}` : ''}절`;
  return `${name} ${w.c1}장 ${w.v1}절 ~ ${w.c2}장 ${w.v2}절`;
}

const WORD_RECOMMEND = [[19,34,8,34,8],[42,18,16,18,16],[24,33,3,33,3],[45,5,8,5,8],[20,15,1,15,1],[43,15,5,15,5],[24,29,11,29,11],[19,19,1,19,1],[41,9,23,9,23],[40,5,14,5,16],[19,27,1,27,1],[1,1,1,1,3],[40,19,14,19,14],[62,4,19,4,19],[45,8,28,8,28],[54,4,12,4,12],[49,2,8,2,9],[6,1,9,1,9],[41,12,30,12,31],[66,21,4,21,4],[46,13,4,13,7],[23,43,1,43,1],[45,10,9,10,9],[19,23,1,23,6],[23,9,6,9,6],[43,14,6,14,6],[46,10,31,10,31],[49,4,32,4,32],[19,136,1,136,1],[1,1,27,1,27],[40,5,9,5,9],[47,12,9,12,9],[20,3,5,3,6],[1,1,31,1,31],[58,13,8,13,8],[46,13,13,13,13],[51,3,20,3,20],[59,1,5,1,5],[19,121,1,121,2],[1,12,2,12,2],[58,13,5,13,5],[19,133,1,133,1],[40,11,28,11,30],[9,16,7,16,7],[1,28,15,28,15],[36,3,17,3,17],[20,22,6,22,6],[45,15,13,15,13],[46,16,14,16,14],[40,28,19,28,20],[50,4,4,4,7],[20,1,7,1,7],[50,4,13,4,13],[19,56,3,56,3],[43,14,27,14,27],[44,1,8,1,8],[33,6,8,6,8],[19,118,24,118,24],[62,1,9,1,9],[66,3,20,3,20],[43,8,12,8,12],[23,40,31,40,31],[62,4,11,4,11],[40,18,20,18,20],[52,5,16,5,18],[40,7,7,7,8],[42,2,10,2,11],[19,139,14,139,14],[40,22,37,22,39],[43,3,16,3,16],[20,18,10,18,10],[19,91,11,91,11],[5,31,6,31,6],[49,6,1,6,3],[58,11,1,11,1],[51,3,23,3,23],[60,5,7,5,7],[42,6,31,6,31],[19,37,4,37,4],[45,12,12,12,12],[43,10,11,10,11],[40,6,9,6,13],[45,8,38,8,39],[62,4,7,4,8],[48,5,22,5,23],[19,46,1,46,1],[55,1,7,1,7],[20,16,3,16,3],[2,20,12,20,12],[23,41,10,41,10],[59,4,8,4,8],[19,1,1,1,3],[21,3,11,3,11],[44,16,31,16,31],[5,6,5,6,7],[20,17,17,17,17],[19,100,1,100,5],[60,4,8,4,8],[43,11,25,11,25],[35,3,18,3,18],[47,5,17,5,17],[43,1,12,1,12],[43,15,12,15,13],[21,12,1,12,1],[43,13,34,13,34],[19,119,105,119,105],[40,6,33,6,33]]; // 아이들에게 좋은 말씀 107개 (섞어 둔 순서대로 하루에 하나씩)
const wordDayOf = (ms) => Math.floor(((ms || 0) + 9 * 3600 * 1000) / 86400000);
// 오늘 보여줄 말씀: 선생님이 오늘 정했으면 그것, 아니면 날짜에 따라 추천 말씀
function effectiveWord() {
  const today = wordDayOf(Date.now());
  // 선생님 화면은 예배용으로 자유롭게 고른 범위(이 기기에서만 보임). 학생 화면은 항상 오늘의 추천 말씀
  if (currentSession?.role === 'teacher' && wordState.tw) return { ...wordState.tw, src: 'mine' };
  const r = WORD_RECOMMEND[((today % WORD_RECOMMEND.length) + WORD_RECOMMEND.length) % WORD_RECOMMEND.length];
  return { bi: r[0], c1: r[1], v1: r[2], c2: r[3], v2: r[4], src: 'auto' };
}

async function renderWord() {
  const body = document.getElementById('wordBody');
  const desc = document.getElementById('wordDesc');
  if (!body) return;
  const isTeacher = currentSession?.role === 'teacher';
  try { await bibleLoadIndex(); } catch (e) { body.innerHTML = '<p class="word-empty">성경 목록을 불러오지 못했어요.</p>'; return; }
  if (desc) desc.textContent = isTeacher ? '예배용으로 원하는 말씀을 찾아 보세요. 학생들의 오늘의 말씀(매일 자동 추천)과는 별개예요. 키보드 ← → 로 넘겨요.' : '오늘의 말씀을 한 절씩 읽어요.';
  body.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = `word-wrap${isTeacher ? ' has-side' : ''}`;
  const stage = document.createElement('div');
  stage.id = 'wordStage';
  stage.className = 'word-stage';
  const view = document.createElement('div');
  view.id = 'wordViewer';
  view.className = 'word-viewer';
  stage.appendChild(view);
  wrap.appendChild(stage);
  if (isTeacher) {
    const side = document.createElement('div');
    side.className = 'word-side';
    wrap.appendChild(side);
    buildWordTeacher(side);
  }
  body.appendChild(wrap);
  await renderWordViewer();
}

// 말씀이 길면 글자 크기를 줄여서 카드 안에 전부 보이게 한다 (전체화면 포함)
function fitWordText() {
  const card = document.querySelector('#wordViewer .word-card');
  const tx = card?.querySelector('.word-tx');
  if (!card || !tx) return;
  tx.style.fontSize = '';
  let size = parseFloat(getComputedStyle(tx).fontSize);
  let guard = 40;
  while (card.scrollHeight > card.clientHeight + 1 && size > 16 && guard-- > 0) {
    size *= 0.93;
    tx.style.fontSize = `${size}px`;
  }
}
window.addEventListener('resize', () => { if (document.getElementById('wordViewer')) fitWordText(); });

function wordToggleFull(force) {
  const stage = document.getElementById('wordStage');
  if (!stage) return;
  const on = typeof force === 'boolean' ? force : !stage.classList.contains('word-full');
  stage.classList.toggle('word-full', on);
  document.body.classList.toggle('word-fs', on);
  renderWordViewer();
  try {
    if (on && stage.requestFullscreen) stage.requestFullscreen().catch(() => {});
    else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  } catch (e) { /* 아이폰처럼 전체화면 API가 없으면 화면 가득 채우기만 한다 */ }
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) {
    document.getElementById('wordStage')?.classList.remove('word-full');
    document.body.classList.remove('word-fs');
    renderWordViewer();
  }
});
// 키보드: → ↓ 스페이스 PageDown = 다음 / ← ↑ PageUp = 이전 / F = 전체화면 / Esc = 닫기
window.addEventListener('keydown', (e) => {
  const v = document.getElementById('wordView');
  if (!v || v.classList.contains('hidden')) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const k = e.key;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); document.getElementById('wordNext')?.click(); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); document.getElementById('wordPrev')?.click(); }
  else if ((k === 'f' || k === 'F' || k === 'ㄹ') && currentSession?.role === 'teacher') { e.preventDefault(); wordToggleFull(); }
  else if (k === 'Escape') wordToggleFull(false);
});

const WORD_REWARD = 50;
async function claimWordReward() {
  const stu = getLoggedInStudent();
  if (currentSession?.role !== 'student' || !stu) return null;
  const day = Math.floor((Date.now() + 9 * 3600 * 1000) / 86400000); // 한국 시간 기준 날짜
  if (wordState.claim?.day === day) return wordState.claim.status;
  wordState.claim = { day, status: 'pending' };
  let status = 'fail';
  try {
    const ref = doc(studentsColRef, stu.id);
    await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data();
      if (!d) throw new Error('학생 정보를 찾을 수 없습니다.');
      if (d.wordDay === day) { status = 'already'; return; }
      tx.update(ref, { coins: Number(d.coins || 0) + WORD_REWARD, wordDay: day });
      status = 'got';
    });
  } catch (err) { console.error('말씀 보상 저장 실패:', err); status = 'fail'; }
  wordState.claim = status === 'fail' ? null : { day, status };
  return status;
}

async function renderWordViewer() {
  const view = document.getElementById('wordViewer');
  if (!view) return;
  const w = effectiveWord();
  const isTeacher = currentSession?.role === 'teacher';
  const nowEl = document.getElementById('wsNow');
  if (nowEl) nowEl.textContent = `지금 화면: ${wordRefLabel(w)} (${w.src === 'mine' ? '내가 고른 말씀' : '오늘의 추천 말씀'})`;
  let list;
  try { list = await wordVersesOf(w); } catch (e) { view.innerHTML = '<div class="word-card"><p class="word-empty">말씀을 불러오지 못했어요.</p></div>'; return; }
  if (!list.length) { view.innerHTML = '<div class="word-card"><p class="word-empty">정한 범위에 본문이 없어요.</p></div>'; return; }
  const key = `${w.bi}:${w.c1}:${w.v1}:${w.c2}:${w.v2}`;
  if (wordState.key !== key) { wordState.key = key; wordState.pos = 0; }
  wordState.pos = Math.max(0, Math.min(list.length - 1, wordState.pos));
  const v = list[wordState.pos];
  const vlabel = v.e > v.s ? `${v.s}~${v.e}절` : `${v.s}절`;
  const last = wordState.pos === list.length - 1;
  const full = document.getElementById('wordStage')?.classList.contains('word-full');
  view.innerHTML = `
    <div class="word-top">
      <span class="word-ref">${wordEsc(wordRefLabel(w))}</span>
      <span class="word-src">${w.src === 'mine' ? '내가 고른 말씀 (학생에게는 안 보여요)' : '오늘의 추천 말씀'}</span>
      ${isTeacher ? `<button type="button" class="wbtn ghost" id="wordFull" title="전체화면 (F)">${full ? '닫기 (Esc)' : '전체화면'}</button>` : ''}
    </div>
    <div class="word-card">
      <div class="word-vn">${wordEsc(w.c1 !== w.c2 ? `${v.c}장 ${vlabel}` : vlabel)}</div>
      <div class="word-tx">${wordEsc(v.t)}</div>
      ${last ? '<div class="word-done">끝까지 읽었어요!</div><div class="word-done" id="wordReward"></div>' : ''}
    </div>
    <div class="word-foot">
      <div class="word-bar"><i style="width:${((wordState.pos + 1) / list.length) * 100}%"></i></div>
      <div class="word-cnt">${wordState.pos + 1} / ${list.length}</div>
      <div class="word-nav">
        <button type="button" class="wbtn ghost" id="wordPrev" ${wordState.pos === 0 ? 'disabled' : ''}>이전</button>
        <button type="button" class="wbtn" id="wordNext" ${last ? 'disabled' : ''}>다음 절</button>
      </div>
    </div>`;
  if (last && currentSession?.role === 'student') {
    claimWordReward().then((st) => {
      const el = document.getElementById('wordReward');
      if (!el || !st || st === 'pending') return;
      el.textContent = st === 'got' ? `${WORD_REWARD}코인을 받았어요!` : st === 'already' ? '오늘 말씀 코인은 이미 받았어요.' : '코인을 저장하지 못했어요. 다시 마지막 절을 열어 보세요.';
    });
  }
  fitWordText();
  const wf = document.getElementById('wordFull');
  if (wf) wf.onclick = () => wordToggleFull();
  document.getElementById('wordPrev').onclick = () => { wordState.pos -= 1; renderWordViewer(); };
  document.getElementById('wordNext').onclick = () => { wordState.pos += 1; renderWordViewer(); };
}

function buildWordTeacher(body) {
  const box = document.createElement('div');
  box.className = 'word-set';
  const opts = bibleIndex.map((b, i) => `<option value="${i + 1}" ${b.c ? '' : 'disabled'}>${wordEsc(b.n)}${b.c ? '' : ' (본문 없음)'}</option>`).join('');
  box.innerHTML = `
    <h3>말씀 찾기 (예배용)</h3>
    <p class="panel-desc" id="wsNow" style="margin:0"></p>
    <div class="word-row"><label>책</label><select id="wsBook" class="select-input">${opts}</select></div>
    <div class="word-row"><label>시작</label><select id="wsC1" class="select-input"></select><select id="wsV1" class="select-input"></select></div>
    <div class="word-row"><label>끝</label><select id="wsC2" class="select-input"></select><select id="wsV2" class="select-input"></select></div>
    <div class="word-row"><button type="button" id="wsSave" class="wbtn" style="flex:1">이 범위로 보기</button>
      <button type="button" id="wsClear" class="wbtn ghost" style="flex:1" title="오늘의 추천 말씀으로 돌아가요">추천 말씀</button></div>
    <p class="panel-desc" id="wsMsg"></p>
    <h3 style="margin-top:6px">말씀 검색</h3>
    <div class="word-row"><input id="wsQ" class="text-input" placeholder="찾을 단어 (예: 사랑, 믿음)" /><button type="button" id="wsFind" class="wbtn" style="flex:0 0 auto">검색</button></div>
    <div id="wsRes" class="word-res"></div>`;
  body.appendChild(box);
  const $ = (id) => box.querySelector(id);
  const S = wordState.sel;
  { const ew = effectiveWord(); Object.assign(S, { bi: ew.bi, c1: ew.c1, v1: ew.v1, c2: ew.c2, v2: ew.v2 }); }
  if (!bibleIndex[S.bi - 1]?.c) S.bi = 43;
  const fill = (el, n, cur) => { el.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}${el.id.includes('C') ? '장' : '절'}</option>`).join(''); el.value = String(Math.min(Math.max(1, cur), n)); };
  async function refresh(keep) {
    $('#wsBook').value = String(S.bi);
    const arr = await bibleLoadBook(S.bi);
    const nc = arr.length;
    S.c1 = Math.min(S.c1, nc); S.c2 = Math.min(S.c2, nc);
    if (S.c2 < S.c1) S.c2 = S.c1;
    fill($('#wsC1'), nc, S.c1); fill($('#wsC2'), nc, S.c2);
    fill($('#wsV1'), (arr[S.c1 - 1] || []).length, S.v1);
    fill($('#wsV2'), (arr[S.c2 - 1] || []).length, S.v2);
    S.v1 = Number($('#wsV1').value); S.v2 = Number($('#wsV2').value);
    if (S.c1 === S.c2 && S.v2 < S.v1) { S.v2 = S.v1; $('#wsV2').value = String(S.v2); }
    const list = await wordVersesOf(S);
    $('#wsMsg').textContent = `${wordRefLabel(S)} · 총 ${list.length}절`;
  }
  $('#wsBook').onchange = () => { S.bi = Number($('#wsBook').value); S.c1 = 1; S.v1 = 1; S.c2 = 1; S.v2 = 1; refresh(); };
  $('#wsC1').onchange = () => { S.c1 = Number($('#wsC1').value); S.v1 = 1; if (S.c2 < S.c1) { S.c2 = S.c1; S.v2 = 1; } refresh(); };
  $('#wsV1').onchange = () => { S.v1 = Number($('#wsV1').value); refresh(); };
  $('#wsC2').onchange = () => { S.c2 = Number($('#wsC2').value); S.v2 = 1; if (S.c2 < S.c1) { S.c1 = S.c2; S.v1 = 1; } refresh(); };
  $('#wsV2').onchange = () => { S.v2 = Number($('#wsV2').value); refresh(); };
  $('#wsSave').onclick = async () => {
    const list = await wordVersesOf(S);
    if (!list.length) { $('#wsMsg').textContent = '이 범위에는 본문이 없어요.'; return; }
    wordState.tw = { bi: S.bi, c1: S.c1, v1: S.v1, c2: S.c2, v2: S.v2 };
    wordState.pos = 0;
    $('#wsMsg').textContent = `"${wordRefLabel(S)}"을(를) 화면에 띄웠어요.`;
    renderWordViewer();
  };
  $('#wsClear').onclick = () => {
    wordState.tw = null; wordState.pos = 0;
    $('#wsMsg').textContent = '오늘의 추천 말씀으로 돌아갔어요.';
    const ew = effectiveWord(); Object.assign(S, { bi: ew.bi, c1: ew.c1, v1: ew.v1, c2: ew.c2, v2: ew.v2 });
    refresh(); renderWordViewer();
  };
  async function find() {
    const q = $('#wsQ').value.trim();
    const res = $('#wsRes');
    if (q.length < 1) { res.innerHTML = ''; return; }
    res.innerHTML = '<p class="panel-desc">찾는 중...</p>';
    const hits = [];
    for (let bi = 1; bi <= bibleIndex.length && hits.length < 60; bi += 1) {
      if (!bibleIndex[bi - 1].c) continue;
      let arr; try { arr = await bibleLoadBook(bi); } catch (e) { continue; }
      for (let c = 0; c < arr.length && hits.length < 60; c += 1) {
        for (let v = 0; v < arr[c].length; v += 1) {
          if (arr[c][v] && arr[c][v].includes(q)) { hits.push({ bi, c: c + 1, v: v + 1, t: arr[c][v] }); if (hits.length >= 60) break; }
        }
      }
    }
    if (!hits.length) { res.innerHTML = '<p class="panel-desc">찾은 말씀이 없어요.</p>'; return; }
    const hi = (t) => wordEsc(t).split(wordEsc(q)).join(`<mark>${wordEsc(q)}</mark>`);
    res.innerHTML = hits.map((h, i) => `<div class="word-hit"><b>${wordEsc(bibleIndex[h.bi - 1].n)} ${h.c}:${h.v}</b> ${hi(h.t)}<div class="hb"><button type="button" data-i="${i}" data-k="s">시작으로</button><button type="button" data-i="${i}" data-k="e">끝으로</button></div></div>`).join('')
      + (hits.length >= 60 ? '<p class="panel-desc">60개까지만 보여요. 더 정확한 단어로 찾아 보세요.</p>' : '');
    res.querySelectorAll('button[data-i]').forEach((b) => {
      b.onclick = async () => {
        const h = hits[Number(b.dataset.i)];
        if (b.dataset.k === 's') { S.bi = h.bi; S.c1 = h.c; S.v1 = h.v; S.c2 = h.c; S.v2 = h.v; }
        else if (h.bi === S.bi) { S.c2 = h.c; S.v2 = h.v; if (S.c2 < S.c1 || (S.c2 === S.c1 && S.v2 < S.v1)) { S.c1 = h.c; S.v1 = h.v; } }
        else { S.bi = h.bi; S.c1 = h.c; S.v1 = h.v; S.c2 = h.c; S.v2 = h.v; }
        await refresh(); box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
  }
  $('#wsFind').onclick = find;
  $('#wsQ').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } };
  refresh().catch(() => { $('#wsMsg').textContent = '본문을 불러오지 못했어요.'; });
}

async function saveStudentDoc(stu) {
  if (!stu?.id) return;
  try {
    await updateDoc(doc(studentsColRef, stu.id), { avatar: stu.avatar });
  } catch (err) {
    console.error('학생 데이터 저장 실패:', err);
    alert(`학생 저장 실패: ${err.message}`);
  }
}

async function setStudentPresence(studentId, isOnline) {
  if (!studentId) return;
  const target = students.find((s) => s.id === studentId);
  const now = isOnline ? Date.now() : 0;
  if (target) {
    target.online = isOnline;
    target.lastSeen = now;
  }
  try {
    await updateDoc(doc(studentsColRef, studentId), { online: isOnline, lastSeen: now });
  } catch (err) {
    console.error('온라인 상태 갱신 실패:', err);
  }
}

function startPresenceHeartbeat(studentId) {
  stopPresenceHeartbeat();
  setStudentPresence(studentId, true);
  heartbeatTimer = setInterval(() => {
    if (currentSession?.role === 'student' && currentSession.studentId === studentId) {
      setStudentPresence(studentId, true);
    }
  }, HEARTBEAT_INTERVAL_MS);
}

function stopPresenceHeartbeat() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

async function patchStudentTransform(stu) {
  if (!stu?.id) return;
  try {
    await updateDoc(doc(studentsColRef, stu.id), {
      x: stu.x,
      z: stu.z,
      rot: stu.rot,
      online: true,
      lastSeen: Date.now()
    });
  } catch (err) {
    console.error('위치 동기화 실패:', err);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const loginScreen = document.getElementById('loginScreen');
  const mainApp = document.getElementById('mainApp');
  const loginClassTitle = document.getElementById('loginClassTitle');
  const loginCapacityNotice = document.getElementById('loginCapacityNotice');

  const selectStudentRoleBtn = document.getElementById('selectStudentRoleBtn');
  const selectTeacherRoleBtn = document.getElementById('selectTeacherRoleBtn');
  const teacherLoginForm = document.getElementById('teacherLoginForm');
  const teacherPinInput = document.getElementById('teacherPinInput');
  const studentLoginForm = document.getElementById('studentLoginForm');
  const studentPinInput = document.getElementById('studentPinInput');

  const sessionBadge = document.getElementById('sessionBadge');
  const headerCoinBadge = document.getElementById('headerCoinBadge');
  const headerCoinText = document.getElementById('headerCoinText');
  const headerClassTitle = document.getElementById('headerClassTitle');
  const classroomTabBtn = document.getElementById('classroomTabBtn');
  const wardrobeTabBtn = document.getElementById('wardrobeTabBtn');
  const changePwBtn = document.getElementById('changePwBtn');
  const shopTabBtn = document.getElementById('shopTabBtn');
  const teacherTabBtn = document.getElementById('teacherTabBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  const classroomView = document.getElementById('classroomView');
  const studioView = document.getElementById('studioView');
  const teacherView = document.getElementById('teacherView');

  const controlTargetName = document.getElementById('controlTargetName');
  const classroomCountBadge = document.getElementById('classroomCountBadge');
  const classroom3dCanvasWrap = document.getElementById('classroom3dCanvasWrap');
  const shalomToast = document.getElementById('shalomToast');
  const nametagOverlay = document.getElementById('nametagOverlay');
  const classroomDpad = document.getElementById('classroomDpad');

  const chatMessageList = document.getElementById('chatMessageList');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const chatSendBtn = document.getElementById('chatSendBtn');
  const clearChatBtn = document.getElementById('clearChatBtn');

  const studioPanelTitle = document.getElementById('studioPanelTitle');
  const studioStudentLabel = document.getElementById('studioStudentLabel');
  const studentCoinDisplay = document.getElementById('studentCoinDisplay');
  const previewStudentName = document.getElementById('previewStudentName');
  const studio3dCanvasWrap = document.getElementById('studio3dCanvasWrap');
  const previewBanner = document.getElementById('previewBanner');
  const previewBannerText = document.getElementById('previewBannerText');
  const resetPreviewBtn = document.getElementById('resetPreviewBtn');
  const equippedSummary = document.getElementById('equippedSummary');
  const wardrobeSectionGroup = document.getElementById('wardrobeSectionGroup');
  const shopSectionGroup = document.getElementById('shopSectionGroup');
  const skinOptionsEl = document.getElementById('skinOptions');
  const hairOptionsEl = document.getElementById('hairOptions');
  const hairColorOptionsEl = document.getElementById('hairColorOptions');
  const wardrobeOptionsEl = document.getElementById('wardrobeOptions');
  const shopCategoryTabs = document.getElementById('shopCategoryTabs');
  const shopItemGrid = document.getElementById('shopItemGrid');
  const saveStatusText = document.getElementById('saveStatusText');

  const classNameForm = document.getElementById('classNameForm');
  const classNameInput = document.getElementById('classNameInput');
  const addStudentForm = document.getElementById('addStudentForm');
  const teacherQuotaText = document.getElementById('teacherQuotaText');
  const newStudentName = document.getElementById('newStudentName');
  const newStudentPin = document.getElementById('newStudentPin');
  const addStudentSubmitBtn = document.getElementById('addStudentSubmitBtn');
  const teacherStudentList = document.getElementById('teacherStudentList');

  function setLoginRoleTab(role) {
    const isTeacher = role === 'teacher';
    selectStudentRoleBtn?.classList.toggle('active', !isTeacher);
    selectStudentRoleBtn?.setAttribute('aria-selected', String(!isTeacher));
    selectTeacherRoleBtn?.classList.toggle('active', isTeacher);
    selectTeacherRoleBtn?.setAttribute('aria-selected', String(isTeacher));

    studentLoginForm?.classList.toggle('hidden', isTeacher);
    teacherLoginForm?.classList.toggle('hidden', !isTeacher);
  }

  selectStudentRoleBtn?.addEventListener('click', () => setLoginRoleTab('student'));
  selectTeacherRoleBtn?.addEventListener('click', () => setLoginRoleTab('teacher'));

  let shalomTimer = null;
  // 접속/퇴장 변화를 알린다 (입장: 샬롬 환영, 퇴장: 로그아웃 알림)
  function applyPresenceChange(prevById) {
    const now = Date.now();
    const nextOnlineIds = new Set();
    let joinedName = null;
    students.forEach((stu) => {
      if (isStudentOnline(stu, now)) {
        nextOnlineIds.add(stu.id);
        if (hasLoadedInitialStudents && !knownOnlineIds.has(stu.id)) {
          joinedName = stu.name;
          if (isGmName(stu.name)) room3D.pendingGmSummons.set(stu.id, Date.now()); // GM 입장: 소환 효과
          else if (hasMonthlyTitle(stu.id)) room3D.pendingMonthlyFx.set(stu.id, Date.now()); // 이달의 칭호: 은은한 빛
        }
      }
    });
    let leftName = null;
    if (hasLoadedInitialStudents) {
      knownOnlineIds.forEach((id) => {
        if (nextOnlineIds.has(id)) return;
        if (currentSession?.role === 'student' && currentSession.studentId === id) return;
        const prev = (prevById && prevById.get(id)) || students.find((s) => s.id === id);
        if (prev?.name) leftName = prev.name;
      });
    }
    knownOnlineIds = nextOnlineIds;
    hasLoadedInitialStudents = true;
    const inRoom = currentSession && classroomView && !classroomView.classList.contains('hidden');
    if (inRoom) {
      if (leftName) showToastText(`${leftName}님이 로그아웃했어요`);
      else if (joinedName) showShalomToast(joinedName);
    }
    return Boolean(joinedName || leftName);
  }

  function showToastText(text) {
    if (!shalomToast) return;
    shalomToast.textContent = text;
    shalomToast.classList.remove('hidden');
    clearTimeout(shalomTimer);
    shalomTimer = setTimeout(() => shalomToast.classList.add('hidden'), 2200);
  }

  function showShalomToast(nickname) {
    if (!shalomToast || !nickname) return;
    shalomToast.textContent = `샬롬, ${nickname}님 환영합니다`;
    shalomToast.classList.remove('hidden');
    clearTimeout(shalomTimer);
    shalomTimer = setTimeout(() => {
      shalomToast.classList.add('hidden');
    }, 2200);
  }

  const room3D = {
    scene: null,
    camera: null,
    renderer: null,
    boardMesh: null,
    studentEntries: new Map(),
    gmSummons: [],
    pendingGmSummons: new Map(),
    pendingMonthlyFx: new Map(),
    effects: [],
    initialized: false
  };

  const studio3D = {
    scene: null,
    camera: null,
    renderer: null,
    avatarGroup: null,
    effects: [],
    initialized: false
  };

  function getEffectiveAvatar(student) {
    if (!student) return null;
    const base = { ...student.avatar };
    if (previewItem && !previewItem.comingSoon && previewItem.slot) {
      base[previewItem.slot] = previewItem.id;
    }
    return base;
  }

  function formatChatTime(ts) {
    const d = new Date(ts || Date.now());
    return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }

  function renderChat() {
    if (!chatMessageList) return;
    const isTeacher = currentSession?.role === 'teacher';
    if (clearChatBtn) clearChatBtn.classList.toggle('hidden', !isTeacher);

    const loggedStudent = getLoggedInStudent();
    const clearedAt = isTeacher
      ? Math.max(Number(teacherChatClearedAt || 0), getLocalClearedAt('teacher'))
      : Math.max(Number(loggedStudent?.chatClearedAt || 0), getLocalClearedAt(loggedStudent?.id || ''));

    const visibleMessages = messages.filter((msg) => Number(msg.createdAt || 0) > clearedAt);

    chatMessageList.innerHTML = '';
    if (visibleMessages.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'chat-item';
      empty.style.color = 'var(--text-muted)';
      empty.textContent = '아직 올라온 메시지가 없습니다.';
      chatMessageList.appendChild(empty);
      return;
    }

    visibleMessages.forEach((msg) => {
      const row = document.createElement('div');
      row.className = 'chat-item';

      const sender = document.createElement('span');
      sender.className = 'chat-sender';
      sender.textContent = `${msg.sender}:`;
      const senderStu = students.find((st) => st.name === msg.sender);
      if (senderStu && canMute() && senderStu.id !== getLoggedInStudent()?.id) {
        sender.classList.add('mutable');
        sender.title = mutedIds.has(senderStu.id) ? '눌러서 뮤트 해제' : '눌러서 뮤트';
        sender.addEventListener('click', () => toggleMute(senderStu));
      }
      if (senderStu && mutedIds.has(senderStu.id)) row.classList.add('chat-muted');

      const text = document.createElement('span');
      text.textContent = filterBadWords(msg.text);

      const time = document.createElement('span');
      time.className = 'chat-time';
      time.textContent = formatChatTime(msg.createdAt);

      const badges = document.createDocumentFragment();
      const who = students.find((st) => st.name === msg.sender);
      if (who) {
        titleIdsOf(who.id).forEach((tid) => {
          const def = TITLE_DEFS.find((d) => d.id === tid) || (tid === 'birthday' ? { ko: '생일 축하해요' } : null);
          if (!def) return;
          const im = document.createElement('img');
          im.className = 'chat-title-badge';
          im.src = `./chat-title-${tid}.webp?v=224`;
          im.alt = def.ko; im.title = def.ko; im.draggable = false;
          badges.appendChild(im);
        });
      }
      if (GM_NAMES.includes(normName(msg.sender))) row.classList.add('chat-gm');
      row.append(badges, sender, text, time);
      chatMessageList.appendChild(row);
    });

    chatMessageList.scrollTop = chatMessageList.scrollHeight;
  }

  // 뮤트: 선생님과 GM만 켜고 끌 수 있다. 뮤트된 학생은 채팅을 보낼 수 없다 (서버 규칙에서도 막힘)
  function canMute() {
    if (currentSession?.role === 'teacher') return true;
    const me = getLoggedInStudent();
    return !!(me && isGmName(me.name));
  }
  async function toggleMute(stu) {
    if (!canMute() || !stu) return;
    const on = mutedIds.has(stu.id);
    if (!window.confirm(on ? `${stu.name} 학생의 뮤트를 해제할까요?` : `${stu.name} 학생을 뮤트할까요? 채팅을 보낼 수 없게 돼요.`)) return;
    try {
      if (on) await deleteDoc(doc(mutesColRef, stu.id));
      else await setDoc(doc(mutesColRef, stu.id), { by: currentSession?.role === 'teacher' ? 'teacher' : (getLoggedInStudent()?.id || ''), at: Date.now() });
    } catch (err) {
      alert(`뮤트 변경 실패: ${err.message}`);
    }
  }
  function syncMuteUI() {
    const me = getLoggedInStudent();
    const muted = !!(me && currentSession?.role !== 'teacher' && mutedIds.has(me.id));
    if (chatInput) {
      chatInput.disabled = muted;
      if (muted) chatInput.placeholder = '뮤트 중이라 채팅을 보낼 수 없어요';
      else chatInput.placeholder = '메시지를 입력하세요 (최대 120자)';
    }
    if (chatSendBtn) chatSendBtn.disabled = muted;
  }

  async function sendChatMessage() {
    if (!currentSession) return;
    if (currentSession.role !== 'teacher' && mutedIds.has(currentSession.studentId)) { alert('뮤트 중이라 채팅을 보낼 수 없어요.'); return; }
    const rawText = (chatInput?.value || '').trim();
    if (!rawText) return;

    const filteredText = filterBadWords(rawText).slice(0, 120);
    const senderName = currentSession.role === 'teacher'
      ? '교사'
      : (getLoggedInStudent()?.name || '학생');

    if (chatInput) chatInput.value = '';
    try {
      await addDoc(messagesColRef, {
        sender: senderName,
        senderId: currentSession.role === 'teacher' ? 'teacher' : currentSession.studentId,
        role: currentSession.role,
        text: filteredText,
        createdAt: Date.now()
      });
    } catch (err) {
      console.error('채팅 전송 실패:', err);
      alert(`채팅 전송 실패: ${err.message}`);
    }
  }

  chatForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    sendChatMessage();
    return false;
  });

  chatSendBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    sendChatMessage();
  });

  chatInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      sendChatMessage();
    }
  });

  clearChatBtn?.addEventListener('click', async () => {
    if (currentSession?.role !== 'teacher') return;
    if (!confirm('모임 채팅 내역을 모두 비울까요?')) return;
    try {
      const snap = await getDocs(messagesColRef);
      await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
      messages = [];
      renderChat();
    } catch (err) {
      console.error('채팅 비우기 실패:', err);
    }
  });

  function disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.isSkinnedMesh && obj.skeleton) obj.skeleton.dispose();
      if (obj.geometry) obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      materials.forEach((m) => {
        if (m.map && obj.userData?.ownsTexture) {
          m.map.dispose();
        }
        m.dispose();
      });
    });
  }

  function animateAvatarEffects(effects, timeSec) {
    const cycle3s = timeSec % 3.0;
    const burstFactor = cycle3s < 0.75
      ? Math.sin((cycle3s / 0.75) * Math.PI)
      : 0;

    effects.forEach((fx) => {
      if (fx.type === 'flame') {
        const cycle = (timeSec * fx.speed + fx.phase) % 1;
        const rise = cycle * (fx.riseHeight || 0.38);
        const flicker = 0.75 + 0.35 * Math.sin(timeSec * 18 + fx.phase * 2.1);
        const scaleXZ = (1 - cycle * 0.52) * flicker;
        const scaleY = (0.88 + cycle * 0.92) * flicker;

        fx.mesh.position.x = fx.baseX + Math.sin(timeSec * 13 + fx.phase) * 0.05;
        fx.mesh.position.y = fx.baseY + rise;
        fx.mesh.position.z = fx.baseZ + Math.cos(timeSec * 11 + fx.phase) * 0.035;
        fx.mesh.rotation.z = (fx.baseRotZ || 0) + Math.sin(timeSec * 16 + fx.phase) * 0.25;
        fx.mesh.scale.set(scaleXZ, scaleY, scaleXZ);
        if (fx.mesh.material) {
          fx.mesh.material.opacity = Math.max(0.1, (1 - cycle) * 0.96);
        }
      } else if (fx.type === 'star') {
        const pulse = 0.65 + 0.55 * Math.sin(timeSec * fx.speed + fx.phase) + burstFactor * 0.45;
        fx.mesh.position.y = fx.baseY + Math.sin(timeSec * 2.8 + fx.phase) * 0.1;
        fx.mesh.rotation.y = timeSec * 2.8 + fx.phase;
        fx.mesh.rotation.z = timeSec * 2.0;
        fx.mesh.scale.setScalar(pulse);
        if (fx.mesh.material) {
          fx.mesh.material.opacity = Math.min(1, 0.48 + 0.52 * Math.abs(Math.sin(timeSec * fx.speed + fx.phase)) + burstFactor * 0.35);
        }
      } else if (fx.type === 'wingFlap') {
        fx.mesh.rotation.y = fx.baseRotY + Math.sin(timeSec * fx.speed + fx.phase) * fx.amp;
      } else if (fx.type === 'floatBob') {
        fx.mesh.position.y = fx.baseY + Math.sin(timeSec * fx.speed + fx.phase) * fx.amp;
      } else if (fx.type === 'spinRing') {
        fx.mesh.rotation.z = timeSec * fx.speed + fx.phase;
        fx.mesh.scale.setScalar(1 + burstFactor * 0.22);
      } else if (fx.type === 'spinWheel') {
        fx.mesh.rotation.x = timeSec * fx.speed;
      } else if (fx.type === 'jesusPulseMat') {
        if (fx.mesh.material) {
          fx.mesh.material.emissiveIntensity = 0.35 + burstFactor * 2.1;
        }
      } else if (fx.type === 'jesusHaloBurst') {
        fx.mesh.scale.setScalar(1 + burstFactor * 0.42);
        if (fx.mesh.material) {
          fx.mesh.material.opacity = Math.min(1, 0.35 + burstFactor * 0.65);
        }
      } else if (fx.type === 'jesusRay') {
        fx.mesh.rotation.z = fx.baseRotZ + timeSec * 0.65;
        const rayScale = 0.75 + burstFactor * 0.85;
        fx.mesh.scale.set(rayScale, rayScale, 1);
        if (fx.mesh.material) {
          fx.mesh.material.opacity = 0.14 + burstFactor * 0.62;
        }
      }
    });
  }

  function resizeRenderer(state, wrap, fallbackW, fallbackH) {
    if (!state.initialized || !wrap) return;
    const w = wrap.clientWidth || fallbackW;
    const h = wrap.clientHeight || fallbackH;
    if (w <= 0 || h <= 0) return;
    state.camera.aspect = w / h;
    state.camera.updateProjectionMatrix();
    state.renderer.setSize(w, h);
  }

  function resizeAll3D() {
    resizeRenderer(room3D, classroom3dCanvasWrap, 1040, 540);
    resizeRenderer(studio3D, studio3dCanvasWrap, 330, 330);
  }
  window.addEventListener('resize', resizeAll3D);

  function makeChurchBannerTexture(titleText) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 14;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 58px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = '#FBBF24';
    ctx.font = '700 26px "Noto Sans KR", sans-serif';
    ctx.fillText('3D SUNDAY SCHOOL · WELCOME', canvas.width / 2, canvas.height / 2 + 54);

    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    return texture;
  }

  function makeClothesTexture(baseColor, pattern) {
    const THREE = window.THREE;
    if (!THREE || !pattern) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 512, 512);

    if (pattern === 'prince') {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 14;
      ctx.strokeRect(20, 20, 472, 472);
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(240, 0, 32, 512);
      [130, 220, 310, 400].forEach((by) => {
        ctx.beginPath();
        ctx.arc(256, by, 13, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (pattern === 'disciple') {
      ctx.fillStyle = '#5C3A1E';
      ctx.fillRect(0, 315, 512, 48);
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(226, 305, 60, 68);
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = 10;
      ctx.strokeRect(18, 18, 476, 476);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.24)';
      ctx.beginPath();
      ctx.moveTo(90, 0);
      ctx.lineTo(190, 0);
      ctx.lineTo(390, 512);
      ctx.lineTo(290, 512);
      ctx.closePath();
      ctx.fill();
    } else if (pattern === 'stripe') {
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      for (let y = 24; y < 512; y += 64) {
        ctx.fillRect(0, y, 512, 20);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 8;
      ctx.strokeRect(16, 16, 480, 480);
    } else if (pattern === 'stripeV') {
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      for (let x = 20; x < 512; x += 56) {
        ctx.fillRect(x, 0, 14, 512);
      }
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(246, 0, 20, 512);
    } else if (pattern === 'trim') {
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(0, 34, 512, 20);
      ctx.fillRect(0, 458, 512, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(236, 54, 40, 404);
    } else if (pattern === 'vest') {
      ctx.fillStyle = 'rgba(20, 83, 45, 0.38)';
      ctx.fillRect(0, 0, 152, 512);
      ctx.fillRect(360, 0, 152, 512);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 6;
      ctx.strokeRect(152, 0, 208, 512);
      ctx.fillStyle = '#FDE047';
      [150, 250, 350].forEach((by) => {
        ctx.beginPath();
        ctx.arc(256, by, 11, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (pattern === 'armor') {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 14;
      ctx.strokeRect(24, 24, 464, 464);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 6;
      ctx.strokeRect(54, 54, 404, 404);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(244, 125, 24, 160);
      ctx.fillRect(194, 175, 124, 24);
    } else if (pattern === 'cross') {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 8;
      ctx.strokeRect(18, 18, 476, 476);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(242, 136, 28, 138);
      ctx.fillRect(204, 174, 104, 28);
    } else if (pattern === 'heart') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 8;
      ctx.strokeRect(20, 20, 472, 472);
      ctx.fillStyle = '#FFF1F2';
      ctx.beginPath();
      ctx.arc(232, 195, 30, 0, Math.PI * 2);
      ctx.arc(280, 195, 30, 0, Math.PI * 2);
      ctx.lineTo(256, 258);
      ctx.closePath();
      ctx.fill();
    } else if (pattern === 'star') {
      ctx.fillStyle = '#FEF08A';
      const cx = 256;
      const cy = 205;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 56 : 24;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (pattern === 'pocket' || pattern === 'stitch') {
      ctx.strokeStyle = pattern === 'stitch' ? '#FDE68A' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 6;
      ctx.strokeRect(80, 120, 110, 120);
      ctx.strokeRect(322, 120, 110, 120);
    } else if (pattern === 'cargo') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(50, 150, 95, 130);
      ctx.fillRect(367, 150, 95, 130);
    } else if (pattern === 'sideLine') {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(36, 0, 24, 512);
      ctx.fillRect(452, 0, 24, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { ownsTexture: true };
    return tex;
  }

  const nameMedalCache = {};
  function getNameMedal(tid, onLoad) {
    let im = nameMedalCache[tid];
    if (!im) { im = new Image(); im.src = `./chat-title-${tid}.webp?v=224`; nameMedalCache[tid] = im; }
    if (!im.complete) im.addEventListener('load', onLoad, { once: true });
    return im;
  }
  function makeNameSprite(labelText, isMine, isGm = false, titleIds = []) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const FONT = '700 28px "Noto Sans KR", sans-serif';
    const MEDAL = 40, GAP = 6;
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = FONT;
    const textW = measure.measureText(labelText).width;
    const medalsW = titleIds.length ? titleIds.length * MEDAL + (titleIds.length - 1) * GAP + 8 : 0;
    const W = Math.max(256, Math.ceil(textW + medalsW + 64));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;

    const draw = () => {
      ctx.clearRect(0, 0, W, 72);
      const pillW = W - 24;
      if (isGm) ctx.fillStyle = 'rgba(6, 6, 8, 0.97)';
      else if (titleIds.includes('birthday')) {
        // 생일 기간: 금빛 대신 무지개빛 이름표
        const pf = ctx.createLinearGradient(12, 0, W - 12, 0);
        ['#FF8FA3', '#FFB86B', '#FFE46B', '#7FE08A', '#6BCBFF', '#A98BFF', '#FF8FD0'].forEach((c, i, arr) => pf.addColorStop(i / (arr.length - 1), c));
        ctx.fillStyle = pf;
      } else {
        const pf = ctx.createLinearGradient(0, 10, 0, 62);
        pf.addColorStop(0, '#F7D468'); pf.addColorStop(0.55, '#E5A92E'); pf.addColorStop(1, '#C98A1C');
        ctx.fillStyle = pf;
      }
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(12, 10, pillW, 52, 22);
      ctx.fill();
      // 금빛 그라데이션 테두리 (GM 은 광채 + 반짝이, 일반은 차분하게, 내 캐릭터는 더 밝게)
      const bg = ctx.createLinearGradient(12, 10, W - 12, 62);
      bg.addColorStop(0, '#FFF3B0'); bg.addColorStop(0.35, '#F2B934'); bg.addColorStop(0.65, '#FFE58A'); bg.addColorStop(1, '#D9922B');
      ctx.strokeStyle = isGm ? bg : (titleIds.includes('birthday') ? '#FFFFFF' : (isMine ? '#FFF6D0' : '#FBE49A'));
      ctx.lineWidth = isGm ? 5 : (isMine ? 4 : 3);
      if (isGm) { ctx.shadowColor = 'rgba(255, 210, 90, 0.95)'; ctx.shadowBlur = 12; }
      ctx.stroke();
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      if (isGm) {
        ctx.strokeStyle = 'rgba(255, 240, 170, 0.55)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(18, 16, pillW - 12, 40, 17); ctx.stroke();
        const spark = (x, y, r, a) => {
          ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#FFF6C8';
          ctx.shadowColor = 'rgba(255, 215, 100, 1)'; ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y);
          ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); ctx.restore();
        };
        spark(30, 14, 7, 1); spark(W - 32, 58, 6, 0.95); spark(W - 20, 18, 4.5, 0.9); spark(48, 60, 3.5, 0.8); spark(W / 2, 11, 3, 0.75);
      }
      // 칭호 메달 + 이름 (가운데 정렬)
      const total = medalsW + textW;
      let x = (W - total) / 2;
      titleIds.forEach((tid) => {
        const im = getNameMedal(tid, () => { draw(); texture.needsUpdate = true; });
        if (!isGm) { ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'; ctx.beginPath(); ctx.arc(x + MEDAL / 2, 36, MEDAL / 2 + 1, 0, Math.PI * 2); ctx.fill(); }
        if (im.complete && im.naturalWidth) ctx.drawImage(im, x, 36 - MEDAL / 2, MEDAL, MEDAL);
        x += MEDAL + GAP;
      });
      if (titleIds.length) x += 2;
      ctx.font = FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (isGm) {
        const gg = ctx.createLinearGradient(0, 18, 0, 56);
        gg.addColorStop(0, '#FFF0A8'); gg.addColorStop(0.5, '#F5C542'); gg.addColorStop(1, '#C98A12');
        ctx.fillStyle = gg;
        ctx.shadowColor = 'rgba(255, 205, 80, 0.5)'; ctx.shadowBlur = 7;
        ctx.fillText(labelText, x, 37);
      } else {
        ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = titleIds.includes('birthday') ? 'rgba(96, 52, 128, 0.8)' : 'rgba(120, 70, 8, 0.75)';
        ctx.strokeText(labelText, x, 37);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(labelText, x, 37);
      }
      ctx.shadowBlur = 0;
      texture.needsUpdate = true;
    };
    draw();

    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, 3.05, 0);
    sprite.scale.set(1.75 * W / 256, 0.49, 1);
    sprite.userData = { ownsTexture: true };
    return sprite;
  }

  function syncClassNameUI() {
    if (loginClassTitle) loginClassTitle.textContent = className;
    
    if (classNameInput && document.activeElement !== classNameInput) {
      classNameInput.value = className;
    }

    const loggedStu = getLoggedInStudent();
    if (headerCoinBadge && headerCoinText) {
      if (loggedStu) {
        headerCoinBadge.classList.remove('hidden');
        headerCoinText.textContent = `${loggedStu.coins} 코인`;
      } else {
        headerCoinBadge.classList.add('hidden');
      }
    }

    const onlineCount = getOnlineStudents().length;
    const countText = `${students.length} / ${MAX_STUDENTS}명 등록 · ${onlineCount}명 온라인`;
    if (loginCapacityNotice) {
      loginCapacityNotice.textContent = 'OPEN BETA';
    }
    if (teacherQuotaText) {
      teacherQuotaText.textContent = `(${students.length} / ${MAX_STUDENTS}명)`;
    }
    if (addStudentSubmitBtn) {
      const isFull = students.length >= MAX_STUDENTS;
      addStudentSubmitBtn.disabled = isFull;
      addStudentSubmitBtn.textContent = isFull ? `정원 초과 (${MAX_STUDENTS}명)` : '학생 추가';
    }

    if (room3D.boardMesh && window.THREE) {
      if (room3D.boardMesh.material.map) {
        room3D.boardMesh.material.map.dispose();
      }
      room3D.boardMesh.material.map = makeChurchBannerTexture(className);
      room3D.boardMesh.material.needsUpdate = true;
    }
  }

  function addFlameParticles(parentGroup, outEffects, anchors) {
    const THREE = window.THREE;
    const palette = [
      { color: '#FFF176', geo: () => new THREE.ConeGeometry(0.11, 0.28, 10) },
      { color: '#FF9100', geo: () => new THREE.ConeGeometry(0.14, 0.34, 10) },
      { color: '#FF3D00', geo: () => new THREE.ConeGeometry(0.13, 0.26, 10) },
      { color: '#FFEA00', geo: () => new THREE.SphereGeometry(0.09, 10, 8) }
    ];

    anchors.forEach((a, idx) => {
      const spec = palette[idx % palette.length];
      const fMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: 0.92
      });
      const mesh = new THREE.Mesh(spec.geo(), fMat);
      mesh.position.set(a.x, a.y, a.z);
      mesh.rotation.z = a.rotZ || 0;
      parentGroup.add(mesh);

      if (Array.isArray(outEffects)) {
        outEffects.push({
          type: 'flame',
          mesh,
          baseX: a.x,
          baseY: a.y,
          baseZ: a.z,
          baseRotZ: a.rotZ || 0,
          riseHeight: a.rise || 0.36,
          speed: 1.9 + (idx % 4) * 0.32,
          phase: idx * 1.15
        });
      }
    });
  }

  // 모든 착용 아이템에 가격대별 이펙트 자동 부여 (비쌀수록 화려함)
  function applyPriceTierEffects(group, equippedItems, outEffects) {
    const THREE = window.THREE;
    if (!Array.isArray(outEffects) || !equippedItems.length) return;

    // 200코인 이상 전설 효과는 각 아이템 전용 이펙트가 처리하므로, 여기서는 10~199코인 구간 중 최고가 아이템 기준으로 등급 이펙트를 표시
    const nonLegendaryPriced = equippedItems.filter((it) => it && !it.comingSoon && it.price >= 10 && it.price < 200);
    if (nonLegendaryPriced.length === 0) return;

    const maxPrice = Math.max(...nonLegendaryPriced.map((it) => it.price));

    if (maxPrice >= 50) {
      // 50~199코인 (유니크): 이중 황금/시안 회전 오라 + 6개 별빛 입자
      const outerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.66, 0.88, 36),
        new THREE.MeshBasicMaterial({ color: '#FDE047', transparent: true, opacity: 0.52, side: THREE.DoubleSide })
      );
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.y = 0.045;
      group.add(outerRing);
      outEffects.push({ type: 'spinRing', mesh: outerRing, speed: 1.6, phase: 0 });

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const sx = Math.cos(ang) * 0.78;
        const sy = 0.65 + (i % 3) * 0.42;
        const sz = Math.sin(ang) * 0.78;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.085, 0),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#38BDF8', transparent: true, opacity: 0.92 })
        );
        star.position.set(sx, sy, sz);
        group.add(star);
        outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 4.5 + i * 0.35, phase: i * 1.0 });
      }
    } else if (maxPrice >= 20) {
      // 20~49코인 (에픽): 빛나는 발밑 오라 링 + 4개 별빛 입자
      const epicRing = new THREE.Mesh(
        new THREE.RingGeometry(0.58, 0.74, 32),
        new THREE.MeshBasicMaterial({ color: '#60A5FA', transparent: true, opacity: 0.42, side: THREE.DoubleSide })
      );
      epicRing.rotation.x = -Math.PI / 2;
      epicRing.position.y = 0.04;
      group.add(epicRing);
      outEffects.push({ type: 'spinRing', mesh: epicRing, speed: 1.2, phase: 0.4 });

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const sx = Math.cos(ang) * 0.72;
        const sy = 0.85 + (i % 2) * 0.45;
        const sz = Math.sin(ang) * 0.72;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.07, 0),
          new THREE.MeshBasicMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.85 })
        );
        star.position.set(sx, sy, sz);
        group.add(star);
        outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 3.8 + i * 0.4, phase: i * 1.4 });
      }
    } else if (maxPrice >= 10) {
      // 10~19코인 (레어): 은은하게 반짝이는 빛 입자 2개
      for (let i = 0; i < 2; i++) {
        const sx = i === 0 ? -0.62 : 0.62;
        const sy = 1.15 + i * 0.3;
        const sz = 0.15;
        const spark = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.06, 0),
          new THREE.MeshBasicMaterial({ color: '#FEF08A', transparent: true, opacity: 0.8 })
        );
        spark.position.set(sx, sy, sz);
        group.add(spark);
        outEffects.push({ type: 'star', mesh: spark, baseY: sy, speed: 3.4, phase: i * 1.6 });
      }
    }
  }

  function addJesus1000Effect(group, outEffects) {
    const THREE = window.THREE;
    if (!Array.isArray(outEffects)) return;

    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 2.08, -0.34);

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.07, 16, 48),
      new THREE.MeshStandardMaterial({
        color: '#FEF08A',
        emissive: '#F59E0B',
        emissiveIntensity: 1.5,
        roughness: 0.15
      })
    );
    haloGroup.add(haloRing);

    const rayCount = 8;
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2;
      const ray = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.56, 6),
        new THREE.MeshBasicMaterial({
          color: '#FEF9C3',
          transparent: true,
          opacity: 0.45
        })
      );
      ray.position.set(Math.cos(ang) * 1.08, Math.sin(ang) * 1.08, -0.02);
      ray.rotation.z = ang - Math.PI / 2;
      haloGroup.add(ray);
      outEffects.push({
        type: 'jesusRay',
        mesh: ray,
        baseRotZ: ang - Math.PI / 2,
        phase: i * 0.5
      });
    }

    group.add(haloGroup);
    outEffects.push({
      type: 'jesusHaloBurst',
      mesh: haloGroup,
      phase: 0
    });

    const floorLightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.1, 48),
      new THREE.MeshBasicMaterial({
        color: '#FDE047',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      })
    );
    floorLightRing.rotation.x = -Math.PI / 2;
    floorLightRing.position.y = 0.05;
    group.add(floorLightRing);
    outEffects.push({ type: 'spinRing', mesh: floorLightRing, speed: 1.6, phase: 0 });

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const sx = Math.cos(ang) * 0.94;
      const sy = 0.72 + (i % 4) * 0.38;
      const sz = Math.sin(ang) * 0.94;
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#FEF9C3' : '#FBBF24',
          transparent: true,
          opacity: 0.95
        })
      );
      star.position.set(sx, sy, sz);
      group.add(star);
      outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 4.6 + i * 0.35, phase: i * 0.8 });
    }
  }

  function addOutfit200Effect(group, item, outEffects) {
    const THREE = window.THREE;
    if (!item || item.price < 200 || !Array.isArray(outEffects)) return;

    if (item.jesusAura) {
      addJesus1000Effect(group, outEffects);
      return;
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.82, 36),
      new THREE.MeshBasicMaterial({
        color: item.auraEffect === 'sparkle' ? '#7DD3FC' : '#FDE047',
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);
    outEffects.push({ type: 'spinRing', mesh: ring, speed: 1.5, phase: 0 });

    if (item.auraEffect === 'flame') {
      addFlameParticles(group, outEffects, [
        { x: -0.48, y: 1.05, z: 0.12, rise: 0.28 },
        { x: 0.48, y: 1.05, z: 0.12, rise: 0.28 },
        { x: 0, y: 1.32, z: -0.26, rise: 0.32 }
      ]);
    } else {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const sx = Math.cos(ang) * 0.78;
        const sy = 0.72 + (i % 3) * 0.36;
        const sz = Math.sin(ang) * 0.78;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.09, 0),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#FEF08A' : '#38BDF8',
            transparent: true,
            opacity: 0.92
          })
        );
        star.position.set(sx, sy, sz);
        group.add(star);
        outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 4.4 + i * 0.4, phase: i * 1.1 });
      }
    }
  }

  // 엘리야의 백마 조형 (더 말처럼 보이는 몸통·가슴·목·주둥이·콧구멍·눈·귀·갈기·꼬리·굽)
  function createSacredWhiteHorse(THREE, xPos, zPos) {
    const horseGroup = new THREE.Group();
    horseGroup.position.set(xPos, 0, zPos);

    const whiteCoat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FEF9C3',
      emissiveIntensity: 0.28,
      roughness: 0.32
    });
    const maneGold = new THREE.MeshStandardMaterial({
      color: '#FDE047',
      emissive: '#F59E0B',
      emissiveIntensity: 0.55,
      roughness: 0.25
    });
    const hoofGold = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      metalness: 0.88,
      roughness: 0.15
    });
    const eyeDark = new THREE.MeshBasicMaterial({ color: '#18181B' });
    const noseTint = new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.5 });

    // 몸통 + 가슴 근육 + 엉덩이 볼륨
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.58, 12, 20), whiteCoat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.62, 0);
    torso.castShadow = true;

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), whiteCoat);
    chest.position.set(0, 0.65, 0.28);

    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), whiteCoat);
    rump.position.set(0, 0.64, -0.28);

    // 우아하게 뻗은 목
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 0.52, 16), whiteCoat);
    neck.position.set(0, 0.94, 0.36);
    neck.rotation.x = 0.45;
    neck.castShadow = true;

    // 말 머리 (이마 + 긴 주둥이 + 콧구멍 + 눈 + 쫑긋한 귀)
    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.26), whiteCoat);
    cranium.position.set(0, 1.15, 0.52);
    cranium.rotation.x = 0.35;

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 0.28, 14), noseTint);
    muzzle.rotation.x = Math.PI / 2 + 0.35;
    muzzle.position.set(0, 1.03, 0.72);

    [-0.085, 0.085].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), eyeDark);
      eye.position.set(ex, 1.17, 0.58);
      horseGroup.add(eye);

      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.16, 8), whiteCoat);
      ear.position.set(ex * 0.75, 1.31, 0.48);
      ear.rotation.x = 0.15;
      ear.rotation.z = ex > 0 ? -0.15 : 0.15;
      horseGroup.add(ear);
    });

    // 황금 갈기 (목 뒤를 따라 흐르는 층) & 풍성한 꼬리
    for (let m = 0; m < 4; m++) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), maneGold);
      tuft.scale.set(0.7, 1.3, 1.2);
      tuft.position.set(0, 1.18 - m * 0.1, 0.42 - m * 0.06);
      horseGroup.add(tuft);
    }

    const tailTop = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.48, 12), maneGold);
    tailTop.position.set(0, 0.48, -0.54);
    tailTop.rotation.x = -0.38;

    // 가슴 황금 마구(장식 띠)
    const harness = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.022, 8, 24), hoofGold);
    harness.position.set(0, 0.68, 0.28);
    harness.rotation.x = 0.35;

    horseGroup.add(torso, chest, rump, neck, cranium, muzzle, tailTop, harness);

    // 4다리 (허벅지 + 하퇴 + 금빛 말굽)
    [[-0.14, -0.32, false], [0.14, -0.32, false], [-0.14, 0.3, true], [0.14, 0.3, true]].forEach(([lx, lz, isFront]) => {
      const upperLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.28, 10), whiteCoat);
      upperLeg.position.set(lx, 0.4, lz);
      const lowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.24, 10), whiteCoat);
      lowerLeg.position.set(lx, 0.18, isFront ? lz + 0.03 : lz - 0.02);
      lowerLeg.rotation.x = isFront ? -0.12 : 0.08;
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.07, 10), hoofGold);
      hoof.position.set(lx, 0.035, isFront ? lz + 0.04 : lz - 0.03);
      horseGroup.add(upperLeg, lowerLeg, hoof);
    });

    return horseGroup;
  }

  function buildMountGroup(mountId, outEffects) {
    const THREE = window.THREE;
    if (!mountId) return { group: null, riderY: 0 };

    const group = new THREE.Group();
    const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });

    if (mountId === 'mount-kickboard') {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 1.35), mat('#0EA5E9'));
      deck.position.set(0, 0.16, 0.05);
      const wheelF = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), mat('#18181B'));
      wheelF.rotation.z = Math.PI / 2;
      wheelF.position.set(0, 0.11, 0.62);
      const wheelB = wheelF.clone();
      wheelB.position.set(0, 0.11, -0.52);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 10), mat('#CBD5E1', { metalness: 0.6 }));
      stem.position.set(0, 0.65, 0.55);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 10), mat('#18181B'));
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 1.15, 0.55);
      group.add(deck, wheelF, wheelB, stem, bar);
      return { group, riderY: 0.22 };
    }

    if (mountId === 'mount-skateboard') {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 1.3), mat('#F97316'));
      board.position.set(0, 0.14, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.065, 0.28), mat('#FEF08A'));
      stripe.position.set(0, 0.14, 0);
      group.add(board, stripe);
      [[-0.22, -0.42], [0.22, -0.42], [-0.22, 0.42], [0.22, 0.42]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), mat('#18181B'));
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.07, wz);
        group.add(w);
      });
      return { group, riderY: 0.18 };
    }

    if (mountId === 'mount-lamb' || mountId === 'mount-donkey') {
      const isLamb = mountId === 'mount-lamb';
      const bodyMat = mat(isLamb ? '#FFFBEB' : '#F8FAFC', { roughness: 0.85 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.65, 8, 16), bodyMat);
      body.rotation.x = Math.PI / 2;
      body.position.set(0, 0.55, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), mat(isLamb ? '#FDE68A' : '#E2E8F0'));
      head.position.set(0, 0.85, 0.52);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat('#FBBF24', { metalness: 0.7 }));
      bell.position.set(0, 0.58, 0.56);
      group.add(body, head, bell);

      [[-0.2, -0.32], [0.2, -0.32], [-0.2, 0.32], [0.2, 0.32]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.45, 10), bodyMat);
        leg.position.set(lx, 0.22, lz);
        group.add(leg);
      });
      return { group, riderY: 0.75 };
    }

    if (mountId === 'mount-cloud') {
      const cloudMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#E0F2FE',
        emissiveIntensity: 0.55,
        roughness: 0.4
      });
      [
        [0, 0.35, 0, 0.68],
        [-0.55, 0.3, 0.1, 0.48],
        [0.55, 0.3, 0.1, 0.48],
        [-0.35, 0.32, -0.38, 0.45],
        [0.35, 0.32, -0.38, 0.45],
        [0, 0.36, 0.45, 0.46]
      ].forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), cloudMat);
        m.position.set(px, py, pz);
        group.add(m);
      });

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.25, 36),
        new THREE.MeshBasicMaterial({ color: '#FDE047', transparent: true, opacity: 0.75, side: THREE.DoubleSide })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.08;
      group.add(halo);

      if (Array.isArray(outEffects)) {
        outEffects.push({ type: 'floatBob', mesh: group, baseY: 0, speed: 2.4, amp: 0.14, phase: 0 });
        outEffects.push({ type: 'spinRing', mesh: halo, speed: 1.5, phase: 0 });
        for (let i = 0; i < 8; i++) {
          const star = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.09, 0),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#7DD3FC', transparent: true, opacity: 0.9 })
          );
          const ang = (i / 8) * Math.PI * 2;
          const sx = Math.cos(ang) * 1.15;
          const sy = 0.45 + (i % 3) * 0.25;
          const sz = Math.sin(ang) * 1.15;
          star.position.set(sx, sy, sz);
          group.add(star);
          outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 4.2 + i * 0.4, phase: i * 0.9 });
        }
      }
      return { group, riderY: 0.65 };
    }

    // 엘리야의 백마와 불수레 (흰색 + 금색 신성 전차 + 반짝임 + 고퀄 백마 2두)
    if (mountId === 'mount-chariot') {
      const pureWhiteMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#FEF9C3',
        emissiveIntensity: 0.45,
        metalness: 0.35,
        roughness: 0.15
      });
      const radiantGold = new THREE.MeshStandardMaterial({
        color: '#FDE047',
        emissive: '#F59E0B',
        emissiveIntensity: 0.75,
        metalness: 0.9,
        roughness: 0.12
      });

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.22, 1.48), pureWhiteMat);
      base.position.set(0, 0.36, -0.2);
      const trimTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.52), radiantGold);
      trimTop.position.set(0, 0.49, -0.2);

      // 유선형 곡선 느낌의 전차 앞방패 + 측면 날개 부조
      const frontShield = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.62, 0.74, 24, 1, false, -Math.PI / 2, Math.PI), pureWhiteMat);
      frontShield.position.set(0, 0.78, 0.16);

      const frontRim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.04, 10, 28, Math.PI), radiantGold);
      frontRim.rotation.x = Math.PI / 2;
      frontRim.position.set(0, 1.14, 0.16);

      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 1.25), pureWhiteMat);
      sideL.position.set(-0.61, 0.72, -0.25);
      const sideR = sideL.clone();
      sideR.position.set(0.61, 0.72, -0.25);

      // 측면 황금 날개 장식
      [-0.68, 0.68].forEach((sx) => {
        const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.85), radiantGold);
        sideWing.position.set(sx, 0.82, -0.15);
        sideWing.rotation.x = 0.18;
        group.add(sideWing);
      });

      // 전차 전면 황금 십자 휘장
      const emblemV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.05), radiantGold);
      emblemV.position.set(0, 0.82, 0.81);
      const emblemH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.05), radiantGold);
      emblemH.position.set(0, 0.86, 0.81);

      group.add(base, trimTop, frontShield, frontRim, sideL, sideR, emblemV, emblemH);

      // 회전하는 황금 바퀴 2개 (바퀴살 포함)
      [-0.74, 0.74].forEach((wx) => {
        const wheelGroup = new THREE.Group();
        wheelGroup.position.set(wx, 0.45, -0.2);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 14, 32), radiantGold);
        rim.rotation.y = Math.PI / 2;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 14), pureWhiteMat);
        hub.rotation.z = Math.PI / 2;
        wheelGroup.add(rim, hub);

        for (let sp = 0; sp < 4; sp++) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.84, 0.04), radiantGold);
          spoke.rotation.x = (sp / 4) * Math.PI;
          wheelGroup.add(spoke);
        }

        group.add(wheelGroup);
        if (Array.isArray(outEffects)) {
          outEffects.push({ type: 'spinWheel', mesh: wheelGroup, speed: 3.2 });
        }
      });

      // 백마 2마리 + 황금 고삐 & 연결 막대
      const horseL = createSacredWhiteHorse(THREE, -0.44, 1.44);
      const horseR = createSacredWhiteHorse(THREE, 0.44, 1.44);
      group.add(horseL, horseR);

      const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.25, 10), radiantGold);
      centerPole.rotation.x = Math.PI / 2;
      centerPole.position.set(0, 0.56, 0.95);
      group.add(centerPole);

      [-0.44, 0.44].forEach((hx) => {
        const rein = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.0, 8), radiantGold);
        rein.rotation.x = Math.PI / 2 - 0.16;
        rein.position.set(hx, 0.92, 0.98);
        group.add(rein);
      });

      // 반짝이는 신성한 빛 입자 10개 + 바닥 금빛 후광
      const chariotAura = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.45, 40),
        new THREE.MeshBasicMaterial({ color: '#FEF08A', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      chariotAura.rotation.x = -Math.PI / 2;
      chariotAura.position.set(0, 0.05, 0.35);
      group.add(chariotAura);

      if (Array.isArray(outEffects)) {
        outEffects.push({ type: 'floatBob', mesh: group, baseY: 0, speed: 2.5, amp: 0.08, phase: 0.4 });
        outEffects.push({ type: 'spinRing', mesh: chariotAura, speed: 1.4, phase: 0 });
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          const sx = Math.cos(ang) * 1.12;
          const sy = 0.72 + (i % 4) * 0.34;
          const sz = 0.35 + Math.sin(ang) * 1.18;
          const sparkle = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.11, 0),
            new THREE.MeshBasicMaterial({
              color: i % 2 === 0 ? '#FEF9C3' : '#FACC15',
              transparent: true,
              opacity: 0.96
            })
          );
          sparkle.position.set(sx, sy, sz);
          group.add(sparkle);
          outEffects.push({ type: 'star', mesh: sparkle, baseY: sy, speed: 4.8 + i * 0.38, phase: i * 0.8 });
        }
      }
      return { group, riderY: 0.5 };
    }

    if (mountId === 'mount-throne') {
      const radiantGold = mat('#FACC15', { metalness: 0.8, roughness: 0.15, emissive: '#D97706', emissiveIntensity: 0.45 });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 0.35, 32), radiantGold);
      pedestal.position.y = 0.25;
      const haloRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.35, 0.06, 12, 40),
        new THREE.MeshBasicMaterial({ color: '#FEF08A' })
      );
      haloRing.position.set(0, 1.45, -0.55);
      group.add(pedestal, haloRing);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 1.45, 3.6, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: '#FEF9C3', transparent: true, opacity: 0.16, side: THREE.DoubleSide })
      );
      pillar.position.y = 1.8;
      group.add(pillar);

      if (Array.isArray(outEffects)) {
        outEffects.push({ type: 'floatBob', mesh: group, baseY: 0, speed: 2.0, amp: 0.18, phase: 0 });
        outEffects.push({ type: 'spinRing', mesh: haloRing, speed: 1.8, phase: 0 });
        for (let i = 0; i < 10; i++) {
          const star = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.11, 0),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FDE047' : '#38BDF8', transparent: true, opacity: 0.95 })
          );
          const ang = (i / 10) * Math.PI * 2;
          const sx = Math.cos(ang) * 1.3;
          const sy = 0.6 + (i % 4) * 0.3;
          const sz = Math.sin(ang) * 1.3;
          star.position.set(sx, sy, sz);
          group.add(star);
          outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 5.0 + i * 0.35, phase: i * 0.7 });
        }
      }
      return { group, riderY: 0.45 };
    }

    return { group: null, riderY: 0 };
  }

  // 리깅된 기본 캐릭터 (male.glb / female.glb)
  const bodyModels = {};
  const modelFailed = {};
  function skinIdOf(a) {
    const cfg = a?.charSkin && SKIN_MODELS[a.charSkin];
    return cfg && cfg.gender === (String(a?.hair).includes('female') ? 'female' : 'male') ? a.charSkin : null;
  }
  function modelPending(a) {
    if (a?._gm) { const gk = a._gmKey || 'gm'; return !bodyModels[gk] && !modelFailed[gk]; }
    const sk = skinIdOf(a);
    if (sk) return !bodyModels[sk] && !modelFailed[sk];
    const g = String(a?.hair).includes('female') ? 'female' : 'male';
    return !bodyModels[g] && !modelFailed[g];
  }
  ['male', 'female'].forEach(async (name) => {
    try {
      const gltf = await new GLTFLoader().loadAsync(`./${name}.glb?v=224`);
      bodyModels[name] = gltf;
      console.log(`${name} 3D 모델 로드 완료`);
      room3D.studentEntries?.forEach((entry) => { entry.signature = ''; });
      if (currentSession) refreshActiveView();
    } catch (err) {
      console.warn(`${name} 모델을 불러오지 못했습니다:`, err);
      modelFailed[name] = true;
      room3D.studentEntries?.forEach((entry) => { entry.signature = ''; });
      if (currentSession) refreshActiveView();
    }
  });

  // GM 전용 캐릭터(gm.glb)는 GM 계정이 화면에 있을 때만 한 번 불러온다
  const gmLoading = {};
  function ensureGmModel(gk = 'gm') {
    if (bodyModels[gk] || gmLoading[gk]) return;
    gmLoading[gk] = true;
    new GLTFLoader().loadAsync(`${GM_MODEL_FILES[gk] || GM_MODEL_FILES.gm}?v=224`).then((g) => {
      bodyModels[gk] = g;
      room3D.studentEntries?.forEach((entry) => { entry.signature = ''; });
      if (currentSession) refreshActiveView();
    }).catch((err) => { console.warn(`${gk} GM 모델을 불러오지 못했습니다:`, err); modelFailed[gk] = true; if (currentSession) refreshActiveView(); });
  }

  // 캐릭터 스킨(케이팝스타 등)은 쓰는 사람이 화면에 있을 때 한 번만 불러온다
  const skinLoading = {};
  function ensureSkinModel(id) {
    if (bodyModels[id] || skinLoading[id] || !SKIN_MODELS[id]) return;
    skinLoading[id] = true;
    new GLTFLoader().loadAsync(`./${SKIN_MODELS[id].file}?v=224`).then((g) => {
      bodyModels[id] = g;
      room3D.studentEntries?.forEach((entry) => { entry.signature = ''; });
      if (currentSession) refreshActiveView();
    }).catch((err) => { console.warn(`${id} 를 불러오지 못했습니다:`, err); modelFailed[id] = true; if (currentSession) refreshActiveView(); });
  }

  function buildModelCharacter(a) {
    const gender = String(a?.hair).includes('female') ? 'female' : 'male';
    const skinId = skinIdOf(a);
    if (skinId) { ensureSkinModel(skinId); if (!bodyModels[skinId] && !modelFailed[skinId]) return null; }
    const useSkin = skinId && bodyModels[skinId] ? skinId : null;
    const gk = a?._gm ? (a._gmKey || 'gm') : null;
    if (gk) ensureGmModel(gk);
    if (gk && !bodyModels[gk] && !modelFailed[gk]) return null; // GM 모델 로드 전엔 남자 캐릭터로 대신하지 않음
    const gltf = (gk && bodyModels[gk]) ? bodyModels[gk] : (useSkin ? bodyModels[useSkin] : bodyModels[gender]);
    if (!gltf) return null;
    const T = window.THREE;
    const group = new T.Group();
    const body = cloneRig(gltf.scene);
    const skinScale = useSkin && SKIN_MODELS[useSkin]?.scale ? SKIN_MODELS[useSkin].scale : 2.1;
    body.scale.setScalar((gk && bodyModels[gk]) ? 2.5 : skinScale);
    body.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; }
    });
    group.add(body);
    if (!useSkin) attachAvatarParts(body, gender, (gk && bodyModels[gk]) ? { ...a, _gmModel: true } : a);
    else if (a?._titles?.length) {
      let skinMesh = null;
      body.traverse((o) => { if (o.isSkinnedMesh && !skinMesh) skinMesh = o; });
      if (skinMesh) { try { createTitleVfx(skinMesh, a._titles); } catch (e) { console.warn('title vfx failed', e); } }
    }
    const mixer = new T.AnimationMixer(body);
    const walk = T.AnimationClip.findByName(gltf.animations, 'Walking') || gltf.animations[0];
    // 동작이 하나도 없는 모델(GM사라)은 서 있는 자세 그대로 두고 위아래로만 떠다닌다
    const noClip = { play() {}, stop() {}, reset() { return this; }, fadeIn() { return this; }, isRunning: () => false };
    const rig = { mixer, walk: walk ? mixer.clipAction(walk) : noClip, last: null, clips: gltf.animations, emote: null };
    const bobOnly = !walk;
    // GM 공중 부양 동작: Meshy 'GM POSE1' 전체(10초)를 쓰되, 끝→처음 이음새만 1초 동안 부드럽게 섞어 끊김 없이 반복
    const hoverClip = T.AnimationClip.findByName(gltf.animations, 'GM_Hover');
    if (hoverClip) {
      rig.hover = mixer.clipAction(hoverClip);
      rig.hover.setLoop(T.LoopRepeat, Infinity);
    }
    // 춤 / 점프: 한 번 재생하고 끝나면 원래 자세로. 스킨은 고유 동작(여러 동작을 이어서 재생 가능)
    const sc = useSkin ? SKIN_MODELS[useSkin] : null;
    let web = null;
    if (sc?.web) {
      const geo = new T.CylinderGeometry(0.011, 0.011, 1, 6);
      geo.translate(0, 0.5, 0);
      const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128;
      const cx = cv.getContext('2d');
      const gr = cx.createLinearGradient(0, 128, 0, 0); // 아래(손)에서 위(천장)로 점점 옅어진다
      gr.addColorStop(0, 'rgba(176,186,206,0.95)'); gr.addColorStop(0.45, 'rgba(176,186,206,0.7)'); gr.addColorStop(1, 'rgba(176,186,206,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 4, 128);
      const wtex = new T.CanvasTexture(cv);
      web = new T.Mesh(geo, new T.MeshBasicMaterial({ map: wtex, transparent: true, depthWrite: false }));
      web.position.set(-0.12 * skinScale / 2.1, 2.75 * skinScale / 2.1, 0);
      web.visible = false;
      group.add(web);
    }
    // 생일 케이크: 머리 위에 떠서 천천히 돌고, 촛불이 깜빡인다
    let cake = null, flame = null, glow = null;
    if (a?._titles?.includes('birthday')) {
      cake = new T.Group();
      const mat = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.55 });
      const layer = (r, h, y, c) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 28), mat(c)); m.position.y = y; return m; };
      cake.add(layer(0.36, 0.2, 0.1, '#f7b9d0'), layer(0.25, 0.17, 0.285, '#fff1dc'));
      [[0.36, 0.2], [0.25, 0.37]].forEach(([r, y]) => { const t = new T.Mesh(new T.TorusGeometry(r, 0.032, 8, 32), mat('#ffffff')); t.rotation.x = Math.PI / 2; t.position.y = y; cake.add(t); });
      for (let i = 0; i < 6; i++) { const b = new T.Mesh(new T.SphereGeometry(0.035, 10, 8), mat(i % 2 ? '#ff5a7a' : '#ffd84d')); const ang = i / 6 * Math.PI * 2; b.position.set(Math.cos(ang) * 0.3, 0.215, Math.sin(ang) * 0.3); cake.add(b); }
      const candle = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.2, 10), mat('#6fc7ff')); candle.position.y = 0.46; cake.add(candle);
      flame = new T.Mesh(new T.ConeGeometry(0.04, 0.13, 10), new T.MeshBasicMaterial({ color: '#ffb12b' })); flame.position.y = 0.62; cake.add(flame);
      const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gx = gc.getContext('2d');
      const gg = gx.createRadialGradient(32, 32, 2, 32, 32, 30); gg.addColorStop(0, 'rgba(255,230,140,.95)'); gg.addColorStop(1, 'rgba(255,200,80,0)'); gx.fillStyle = gg; gx.fillRect(0, 0, 64, 64);
      glow = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(gc), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      glow.scale.set(0.55, 0.55, 1); glow.position.y = 0.62; cake.add(glow);
      cake.scale.setScalar(1.05);
      group.add(cake);
    }
    const tickCake = () => {
      const t = performance.now() / 1000;
      cake.position.y = skinScale * 1.2 + 0.32 + Math.sin(t * 2) * 0.05;
      cake.rotation.y = t * 0.8;
      const f = 0.9 + Math.sin(t * 17) * 0.12 + Math.sin(t * 29) * 0.08;
      flame.scale.set(f, 0.9 + (f - 0.9) * 1.6, f); glow.material.opacity = 0.75 + (f - 0.9) * 1.5;
    };
    rig.stage = -1;
    rig.queue = [];
    rig.kind = '';
    const startClip = (clip, stage) => {
      const prev = rig.emote;
      const act = mixer.clipAction(clip);
      act.reset();
      act.setLoop(T.LoopOnce, 1);
      act.clampWhenFinished = true; // 다음 동작이 시작될 때까지 마지막 자세를 유지 (한 프레임 튀는 것 방지)
      act.play();
      rig.emote = act;
      rig.stage = stage;
      if (prev && prev !== act) prev.stop();
    };
    const endEmote = () => {
      if (rig.emote) { rig.emote.stop(); rig.emote = null; }
      rig.queue = []; rig.stage = -1;
      if (web) web.visible = false;
    };
    // 동작이 끝나면 마지막 자세에서 기본 자세로 0.5초 동안 서서히 섞어 되돌린다 (뚝 끊기지 않게)
    const fadeEndEmote = () => {
      const act = rig.emote;
      if (!act) { endEmote(); return; }
      rig.emote = null; rig.queue = []; rig.stage = -1;
      if (web) web.visible = false;
      act.fadeOut(0.5);
      setTimeout(() => { if (rig.emote !== act) act.stop(); }, 560);
    };
    rig.endEmote = endEmote;
    rig.playEmote = (kind) => {
      const spec = sc ? (kind === 'jump' ? sc.jump : sc.dance) : (kind === 'jump' ? '_360_Power_Spin_Jump' : 'ymca_dance');
      const clips = (Array.isArray(spec) ? spec : [spec]).map((n) => T.AnimationClip.findByName(gltf.animations, n));
      if (!clips.length || clips.some((c) => !c)) return 0;
      endEmote();
      rig.kind = kind;
      rig.walk.stop();
      rig.hover?.stop();
      rig.queue = clips.slice(1);
      startClip(clips[0], 0);
      return clips.reduce((sum, c) => sum + c.duration, 0);
    };
    // 거미줄: 쏘는 순간부터 위로 자라고, 내려올 때 사라진다
    rig.tick = () => {
      if (bobOnly) { const t = performance.now() / 1000; body.position.y = Math.sin(t * 1.5) * 0.07; }
      if (cake) tickCake();
      if (!web) return;
      if (!rig.emote || rig.stage < 0 || rig.kind === 'jump') { web.visible = false; return; }
      const t = rig.emote.time;
      let p = 0;
      if (rig.stage === 0) p = Math.min(1, Math.max(0, (t - 0.4) / 0.35));
      else if (rig.stage === 1) p = 1;
      else p = t < 0.3 ? 1 : 0;
      web.visible = p > 0.01;
      web.scale.y = Math.max(0.01, 9 * (skinScale / 2.1) * p);
    };
    mixer.addEventListener('finished', (e) => {
      if (!rig.emote || e.action !== rig.emote) return;
      if (rig.queue.length) { const next = rig.queue.shift(); startClip(next, rig.stage + 1); return; }
      fadeEndEmote();
    });
    group.userData.rig = rig;
    return group;
  }

  function buildRoblox3DCharacter(avatarData, outEffects = null) {
    const THREE = window.THREE;
    if (!THREE) return null;
    const model = buildModelCharacter(avatarData);
    if (model) return model;
    if (modelPending(avatarData)) return null; // 모델이 올 때까지 임시 캐릭터를 보여주지 않는다

    const skinObj = SKIN_OPTIONS.find((s) => s.id === avatarData?.skin) || SKIN_OPTIONS[0];
    const hairColorObj = HAIR_COLOR_OPTIONS.find((c) => c.id === avatarData?.hairColor) || HAIR_COLOR_OPTIONS[0];
    const topObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.top && !c.comingSoon) || CLOTHES_CATALOG[0];
    const bottomObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.bottom && !c.comingSoon)
      || CLOTHES_CATALOG.find((c) => c.id === 'bottom-basic');
    const dressObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.dress && !c.comingSoon) || null;
    const shoesObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.shoes && !c.comingSoon)
      || CLOTHES_CATALOG.find((c) => c.id === 'shoes-basic');
    const animalBodyObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.animalBody && !c.comingSoon) || null;
    const eyewearId = avatarData?.eyewear || '';
    const eyewearObj = CLOTHES_CATALOG.find((c) => c.id === eyewearId && !c.comingSoon) || null;
    const neckId = avatarData?.neck || '';
    const neckObj = CLOTHES_CATALOG.find((c) => c.id === neckId && !c.comingSoon) || null;
    const wristId = avatarData?.wrist || '';
    const wristObj = CLOTHES_CATALOG.find((c) => c.id === wristId && !c.comingSoon) || null;
    const hairId = avatarData?.hair || 'short-male';
    const handId = avatarData?.hand || '';
    const handObj = CLOTHES_CATALOG.find((c) => c.id === handId && !c.comingSoon) || null;
    const hatId = avatarData?.hat || '';
    const hatObj = CLOTHES_CATALOG.find((c) => c.id === hatId && !c.comingSoon) || null;
    const backId = avatarData?.back || '';
    const backObj = CLOTHES_CATALOG.find((c) => c.id === backId && !c.comingSoon) || null;
    const mountId = avatarData?.mount || '';
    const mountObj = CLOTHES_CATALOG.find((c) => c.id === mountId && !c.comingSoon) || null;

    const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
    const skinMat = mat(skinObj.color);

    const topTex = makeClothesTexture(topObj.color, topObj.pattern);
    const topMat = topTex
      ? new THREE.MeshStandardMaterial({
          map: topTex,
          roughness: topObj.legendary ? 0.25 : 0.6,
          metalness: topObj.legendary ? 0.35 : 0.05,
          emissive: topObj.legendary ? '#F59E0B' : '#000000',
          emissiveIntensity: topObj.legendary ? 0.35 : 0
        })
      : mat(topObj.color);

    const isSkirt = bottomObj.pattern === 'pleat';
    const bottomTex = makeClothesTexture(bottomObj.color, bottomObj.pattern);
    const bottomMat = bottomTex
      ? new THREE.MeshStandardMaterial({ map: bottomTex, roughness: 0.6, side: isSkirt ? THREE.DoubleSide : THREE.FrontSide })
      : mat(bottomObj.color, { side: isSkirt ? THREE.DoubleSide : THREE.FrontSide });

    const hairMat = mat(hairColorObj.color, { roughness: 0.5, side: THREE.DoubleSide });
    const shoeMat = mat(shoesObj.color, shoesObj.legendary ? { roughness: 0.25, metalness: 0.45 } : {});
    const eyeMat = mat('#18181B', { roughness: 0.25 });
    const shineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const blushMat = new THREE.MeshBasicMaterial({ color: '#FF9BB0', transparent: true, opacity: 0.5 });

    const rootGroup = new THREE.Group();
    const { group: mountGroup, riderY } = buildMountGroup(mountId, outEffects);
    if (mountGroup) {
      rootGroup.add(mountGroup);
    }

    const group = new THREE.Group();
    group.position.y = riderY;
    rootGroup.add(group);

    const add = (geo, m, x, y, z) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      group.add(mesh);
      return mesh;
    };

    // 다리 & 신발
    const legPivots = [];
    [-0.17, 0.17].forEach((lx) => {
      const legPivot = new THREE.Group();
      legPivot.position.set(lx, 0.52, 0);

      const legMat = animalBodyObj ? mat(animalBodyObj.color, { roughness: 0.85 }) : skinMat;
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.42, 16), legMat);
      legMesh.position.set(0, -0.19, 0);
      legMesh.castShadow = true;

      const shoeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), shoeMat);
      shoeMesh.position.set(0, -0.42, 0.05);
      shoeMesh.scale.set(1, 0.65, 1.35);
      shoeMesh.castShadow = true;

      legPivot.add(legMesh, shoeMesh);

      if (shoesObj.id === 'shoes-wing') {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.03), mat('#E0F2FE', { emissive: '#38BDF8', emissiveIntensity: 0.6 }));
        wing.position.set(lx > 0 ? 0.16 : -0.16, -0.38, 0.02);
        legPivot.add(wing);
      }

      group.add(legPivot);
      legPivots.push(legPivot);
    });

    // 의상 / 동물 몸 슈트 / 한벌옷
    let sleeveMat = topMat;
    if (animalBodyObj) {
      const furMat = mat(animalBodyObj.color, { roughness: 0.88 });
      add(new THREE.CapsuleGeometry(0.4, 0.34, 10, 22), furMat, 0, 0.96, 0);
      if (animalBodyObj.animalBodyType === 'lion') {
        const tail = add(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), furMat, 0, 0.72, -0.44);
        tail.rotation.x = -0.6;
        add(new THREE.SphereGeometry(0.1, 12, 10), mat('#92400E'), 0, 0.54, -0.62);
      } else {
        add(new THREE.SphereGeometry(0.12, 12, 10), furMat, 0, 0.72, -0.42);
      }
      sleeveMat = furMat;
      addOutfit200Effect(group, animalBodyObj, outEffects);
    } else if (dressObj) {
      const isJesus = Boolean(dressObj.jesusAura);
      const style = dressObj.outfitStyle || 'dress';
      const isArmor = style === 'armor';
      const isSuit = style === 'suit' || style === 'princeSuit';

      const dressMat = new THREE.MeshStandardMaterial({
        color: dressObj.color,
        roughness: isArmor ? 0.22 : (dressObj.legendary ? 0.22 : 0.5),
        metalness: isArmor ? 0.82 : (dressObj.legendary ? 0.38 : 0.06),
        emissive: isJesus ? '#FDE047' : (dressObj.legendary && !isArmor ? '#F59E0B' : '#000000'),
        emissiveIntensity: isJesus ? 0.55 : (dressObj.legendary && !isArmor ? 0.25 : 0),
        side: THREE.DoubleSide
      });

      const torsoMesh = add(new THREE.CapsuleGeometry(0.36, isSuit || isArmor ? 0.34 : 0.28, 8, 20), dressMat, 0, 1.02, 0);

      if (isSuit || isArmor) {
        add(new THREE.CylinderGeometry(0.36, 0.38, 0.28, 24), dressMat, 0, 0.62, 0);
        if (isSuit) {
          add(new THREE.BoxGeometry(0.16, 0.34, 0.04), mat('#FFFFFF'), 0, 1.12, 0.35);
          add(new THREE.BoxGeometry(0.05, 0.24, 0.05), mat(style === 'princeSuit' ? '#F59E0B' : '#DC2626'), 0, 1.06, 0.37);
          if (style === 'princeSuit') {
            // 황금 견장 & 금장 벨트
            [-0.36, 0.36].forEach((sx) => {
              add(new THREE.BoxGeometry(0.16, 0.06, 0.24), mat('#FACC15', { metalness: 0.75 }), sx, 1.28, 0);
            });
            const belt = add(new THREE.TorusGeometry(0.35, 0.032, 10, 24), mat('#FACC15', { metalness: 0.75 }), 0, 0.76, 0);
            belt.rotation.x = Math.PI / 2;
          }
        } else {
          add(new THREE.BoxGeometry(0.06, 0.26, 0.05), mat('#FACC15', { metalness: 0.7 }), 0, 1.08, 0.36);
          add(new THREE.BoxGeometry(0.22, 0.06, 0.05), mat('#FACC15', { metalness: 0.7 }), 0, 1.12, 0.36);
          [-0.38, 0.38].forEach((sx) => {
            add(new THREE.SphereGeometry(0.16, 14, 12), mat('#CBD5E1', { metalness: 0.85, roughness: 0.2 }), sx, 1.26, 0);
          });
        }
      } else {
        // 예쁜 여자 드레스 (2단 레이어 스커트 + 리본/프릴 장식)
        const skirtFlare = new THREE.Mesh(
          new THREE.CylinderGeometry(0.31, isJesus ? 0.68 : 0.64, 0.6, 28, 1, true),
          dressMat
        );
        skirtFlare.position.set(0, 0.5, 0);
        skirtFlare.castShadow = true;
        group.add(skirtFlare);

        if (style === 'ribbonDress') {
          // 레이스 하단 프릴 링 + 앞면 왕리본
          const laceRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.62, 0.035, 10, 32),
            mat('#FFFFFF', { roughness: 0.4 })
          );
          laceRing.rotation.x = Math.PI / 2;
          laceRing.position.set(0, 0.22, 0);
          group.add(laceRing);

          const bowCenter = add(new THREE.SphereGeometry(0.055, 12, 10), mat('#FDE047'), 0, 0.82, 0.36);
          const bowL = add(new THREE.ConeGeometry(0.08, 0.14, 8), mat('#FDE047'), -0.09, 0.82, 0.35);
          bowL.rotation.z = Math.PI / 2;
          const bowR = add(new THREE.ConeGeometry(0.08, 0.14, 8), mat('#FDE047'), 0.09, 0.82, 0.35);
          bowR.rotation.z = -Math.PI / 2;
        }

        const sashColor = isJesus ? '#7E22CE' : '#FBBF24';
        const sash = new THREE.Mesh(
          new THREE.TorusGeometry(0.33, isJesus ? 0.042 : 0.03, 10, 24),
          mat(sashColor, { metalness: 0.4 })
        );
        sash.rotation.x = Math.PI / 2;
        sash.position.set(0, 0.78, 0);
        group.add(sash);

        if (isJesus && Array.isArray(outEffects)) {
          outEffects.push({ type: 'jesusPulseMat', mesh: torsoMesh, phase: 0 });
          outEffects.push({ type: 'jesusPulseMat', mesh: skirtFlare, phase: 0.2 });
        }
      }

      sleeveMat = dressMat;
      addOutfit200Effect(group, dressObj, outEffects);
    } else {
      if (isSkirt) {
        const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.54, 0.42, 24, 1, true), bottomMat);
        skirt.position.set(0, 0.54, 0);
        skirt.castShadow = true;
        group.add(skirt);
      } else {
        add(new THREE.CylinderGeometry(0.37, 0.4, 0.3, 24), bottomMat, 0, 0.62, 0);
      }
      add(new THREE.CapsuleGeometry(0.36, 0.3, 8, 20), topMat, 0, 1.0, 0);
      addOutfit200Effect(group, topObj, outEffects);
      addOutfit200Effect(group, bottomObj, outEffects);
    }

    // 팔
    const armPivots = [];
    [-1, 1].forEach((side) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.43, 1.2, 0);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.32, 6, 12), sleeveMat);
      arm.position.set(side * 0.04, -0.18, 0);
      arm.rotation.z = side * 0.3;
      arm.castShadow = true;

      const handMat = animalBodyObj ? sleeveMat : skinMat;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), handMat);
      hand.position.set(side * 0.12, -0.44, 0);
      hand.castShadow = true;

      armPivot.add(arm, hand);

      if (wristId && side === 1) {
        const wItem = CLOTHES_CATALOG.find((c) => c.id === wristId);
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.115, 0.025, 10, 20),
          mat(wItem?.color || '#1E293B', { roughness: 0.3 })
        );
        band.rotation.x = Math.PI / 2;
        band.position.set(side * 0.1, -0.36, 0.02);
        armPivot.add(band);

        if (wristId === 'wrist-watch' || wristId === 'wrist-gold') {
          const dial = new THREE.Mesh(
            new THREE.BoxGeometry(0.09, 0.03, 0.09),
            mat(wristId === 'wrist-gold' ? '#FEF08A' : '#38BDF8', { emissive: wristId === 'wrist-gold' ? '#F59E0B' : '#0284C7', emissiveIntensity: 0.4 })
          );
          dial.position.set(side * 0.11, -0.35, 0.12);
          armPivot.add(dial);
        }
      }

      group.add(armPivot);
      armPivots.push(armPivot);
    });

    if (neckId) {
      const nItem = CLOTHES_CATALOG.find((c) => c.id === neckId);
      const chain = new THREE.Mesh(
        new THREE.TorusGeometry(0.24, 0.018, 10, 24, Math.PI * 1.35),
        mat(neckId === 'neck-pearl' ? '#FFFFFF' : '#FBBF24', { metalness: neckId === 'neck-pearl' ? 0.1 : 0.7, roughness: 0.25 })
      );
      chain.rotation.x = Math.PI / 2 - 0.15;
      chain.rotation.z = -Math.PI * 0.17;
      chain.position.set(0, 1.24, 0.06);
      group.add(chain);

      const pendant = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        mat(nItem?.color || '#FBBF24', { emissive: nItem?.color || '#FBBF24', emissiveIntensity: 0.4 })
      );
      pendant.position.set(0, 1.04, 0.34);
      group.add(pendant);
    }

    // 얼굴 또는 동물 얼굴
    const headY = 1.95;
    const isAnimalFace = Boolean(hatObj?.animalFace);

    if (isAnimalFace && hatObj.animalFace === 'lamb') {
      const woolMat = mat('#FFFBEB', { roughness: 0.9 });
      const snoutMat = mat('#FDE68A', { roughness: 0.7 });
      add(new THREE.SphereGeometry(0.64, 32, 24), woolMat, 0, headY, 0);
      add(new THREE.BoxGeometry(0.36, 0.28, 0.24), snoutMat, 0, headY - 0.06, 0.56);
      [-0.18, 0.18].forEach((ex) => {
        add(new THREE.SphereGeometry(0.075, 16, 12), eyeMat, ex, headY + 0.06, 0.58);
        add(new THREE.SphereGeometry(0.025, 8, 8), shineMat, ex + 0.02, headY + 0.085, 0.63);
      });
      add(new THREE.SphereGeometry(0.05, 12, 10), mat('#F472B6'), 0, headY - 0.02, 0.69);
      [-0.58, 0.58].forEach((ex, idx) => {
        const ear = add(new THREE.CapsuleGeometry(0.09, 0.24, 6, 10), woolMat, ex, headY + 0.06, 0.04);
        ear.rotation.z = idx === 0 ? 0.9 : -0.9;
      });
    } else if (isAnimalFace && hatObj.animalFace === 'lion') {
      const maneMat = mat('#92400E', { roughness: 0.85 });
      const lionSkin = mat('#F59E0B', { roughness: 0.65 });
      const muzzleMat = mat('#FDE68A', { roughness: 0.7 });
      add(new THREE.SphereGeometry(0.74, 28, 22), maneMat, 0, headY, -0.04);
      add(new THREE.SphereGeometry(0.56, 28, 22), lionSkin, 0, headY, 0.08);
      add(new THREE.BoxGeometry(0.38, 0.26, 0.24), muzzleMat, 0, headY - 0.08, 0.56);
      [-0.18, 0.18].forEach((ex) => {
        add(new THREE.SphereGeometry(0.075, 16, 12), eyeMat, ex, headY + 0.06, 0.58);
        add(new THREE.SphereGeometry(0.025, 8, 8), shineMat, ex + 0.02, headY + 0.085, 0.63);
      });
      add(new THREE.SphereGeometry(0.065, 12, 10), mat('#78350F'), 0, headY - 0.01, 0.69);
      [-0.44, 0.44].forEach((ex) => {
        add(new THREE.SphereGeometry(0.14, 14, 12), lionSkin, ex, headY + 0.48, 0.06);
      });
    } else {
      add(new THREE.SphereGeometry(0.6, 32, 24), skinMat, 0, headY, 0);

      [-0.2, 0.2].forEach((ex) => {
        add(new THREE.SphereGeometry(0.075, 16, 12), eyeMat, ex, headY, 0.55).scale.set(1, 1.2, 0.6);
        add(new THREE.SphereGeometry(0.025, 8, 8), shineMat, ex + 0.025, headY + 0.035, 0.6);
      });

      [-0.33, 0.33].forEach((bx) => {
        add(new THREE.SphereGeometry(0.09, 16, 8), blushMat, bx, headY - 0.12, 0.47).scale.set(1, 0.6, 0.3);
      });

      const smile = add(new THREE.TorusGeometry(0.07, 0.018, 8, 16, Math.PI), eyeMat, 0, headY - 0.14, 0.57);
      smile.rotation.z = Math.PI;

      const cap = add(new THREE.SphereGeometry(0.64, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), hairMat, 0, headY, 0);
      cap.rotation.x = -0.35;

      const backHalf = (thetaLen) => add(
        new THREE.SphereGeometry(0.65, 32, 16, Math.PI, Math.PI, 0, thetaLen), hairMat, 0, headY, -0.02
      );

      if (hairId === 'long-female') {
        backHalf(Math.PI * 0.55);
        add(new THREE.CylinderGeometry(0.65, 0.56, 0.75, 32, 1, true, Math.PI / 2, Math.PI), hairMat, 0, headY - 0.36, -0.02);
      } else if (hairId === 'short-female') {
        backHalf(Math.PI * 0.72);
      } else if (hairId === 'mid-male') {
        const tuft = add(new THREE.SphereGeometry(0.2, 16, 12), hairMat, 0.12, headY + 0.55, 0.32);
        tuft.scale.set(1.4, 0.7, 1);
      } else {
        add(new THREE.ConeGeometry(0.09, 0.22, 12), hairMat, 0, headY + 0.72, 0);
      }
    }

    // 선글라스
    if (eyewearId) {
      const isGoldGlasses = eyewearId === 'glasses-gold';
      const frameMat = mat(isGoldGlasses ? '#FACC15' : '#1E293B', { metalness: 0.75, roughness: 0.2 });
      const lensMat = new THREE.MeshStandardMaterial({
        color: isGoldGlasses ? '#FEF08A' : '#090D16',
        emissive: isGoldGlasses ? '#F59E0B' : '#1E3A8A',
        emissiveIntensity: 0.4,
        roughness: 0.1,
        metalness: 0.55
      });

      [-0.21, 0.21].forEach((lx) => {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.04), lensMat);
        lens.position.set(lx, headY + 0.02, 0.64);
        group.add(lens);

        const rim = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.18, 0.03), frameMat);
        rim.position.set(lx, headY + 0.02, 0.63);
        group.add(rim);
      });

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), frameMat);
      bridge.position.set(0, headY + 0.04, 0.64);
      group.add(bridge);
    }

    // 머리 악세사리 (생명의 금 면류관 보석 세공 강화)
    if (!isAnimalFace) {
      if (hatId === 'hat-cap') {
        const capMat = mat('#1E3A8A', { roughness: 0.5 });
        const dome = add(new THREE.SphereGeometry(0.66, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), capMat, 0, headY + 0.03, 0);
        dome.rotation.x = -0.15;
        const brim = add(new THREE.CylinderGeometry(0.55, 0.58, 0.06, 24), capMat, 0, headY + 0.26, 0.44);
        brim.scale.set(0.95, 1, 0.75);
        brim.rotation.x = 0.15;
      } else if (hatId === 'hat-beanie') {
        const beanieMat = mat('#DC2626', { roughness: 0.85 });
        const dome = add(new THREE.SphereGeometry(0.67, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), beanieMat, 0, headY + 0.02, 0);
        dome.rotation.x = -0.1;
        add(new THREE.SphereGeometry(0.15, 16, 12), mat('#FEF2F2'), 0, headY + 0.72, -0.05);
      } else if (hatId === 'hat-bunny') {
        const bandMat = mat('#F9A8D4');
        const innerMat = mat('#FCE7F3');
        add(new THREE.TorusGeometry(0.62, 0.045, 10, 28, Math.PI), bandMat, 0, headY + 0.08, 0.02);
        [-0.24, 0.24].forEach((ex, i) => {
          const ear = add(new THREE.CapsuleGeometry(0.09, 0.45, 8, 12), bandMat, ex, headY + 0.85, 0.02);
          ear.rotation.z = i === 0 ? 0.14 : -0.14;
          const inner = add(new THREE.CapsuleGeometry(0.045, 0.34, 6, 10), innerMat, ex, headY + 0.84, 0.07);
          inner.rotation.z = i === 0 ? 0.14 : -0.14;
        });
      } else if (hatId === 'hat-bear') {
        const bearMat = mat('#92400E');
        const innerMat = mat('#FDE68A');
        add(new THREE.TorusGeometry(0.62, 0.045, 10, 28, Math.PI), bearMat, 0, headY + 0.08, 0.02);
        [-0.36, 0.36].forEach((ex) => {
          add(new THREE.SphereGeometry(0.17, 16, 14), bearMat, ex, headY + 0.62, 0.02);
          add(new THREE.SphereGeometry(0.1, 14, 12), innerMat, ex, headY + 0.62, 0.11);
        });
      } else if (hatId === 'hat-crown') {
        const goldMat = mat('#FBBF24', { roughness: 0.2, metalness: 0.8, emissive: '#D97706', emissiveIntensity: 0.35 });
        const gemColors = [
          { color: '#EF4444', emissive: '#DC2626' }, // 루비
          { color: '#3B82F6', emissive: '#2563EB' }, // 사파이어
          { color: '#10B981', emissive: '#059669' }, // 에메랄드
          { color: '#38BDF8', emissive: '#0284C7' }, // 다이아몬드
          { color: '#E879F9', emissive: '#C026D3' }  // 자수정
        ];

        add(new THREE.CylinderGeometry(0.31, 0.26, 0.22, 20), goldMat, 0, headY + 0.72, 0);
        const rimBottom = add(new THREE.TorusGeometry(0.27, 0.026, 10, 24), goldMat, 0, headY + 0.62, 0);
        rimBottom.rotation.x = Math.PI / 2;

        // 왕관 둘레 8개 보석 + 5개 뿔 끝 진주/보석
        for (let g = 0; g < 8; g++) {
          const ang = (g / 8) * Math.PI * 2;
          const gc = gemColors[g % gemColors.length];
          const gemMat = new THREE.MeshStandardMaterial({
            color: gc.color,
            emissive: gc.emissive,
            emissiveIntensity: 0.85,
            roughness: 0.12,
            metalness: 0.3
          });
          add(
            new THREE.OctahedronGeometry(0.042, 0),
            gemMat,
            Math.cos(ang) * 0.295,
            headY + 0.71,
            Math.sin(ang) * 0.295
          );
        }

        for (let i = 0; i < 5; i++) {
          const angle = (i / 5) * Math.PI * 2;
          const px = Math.cos(angle) * 0.27;
          const pz = Math.sin(angle) * 0.27;
          add(new THREE.ConeGeometry(0.065, 0.16, 8), goldMat, px, headY + 0.88, pz);
          const gc = gemColors[(i + 1) % gemColors.length];
          add(
            new THREE.SphereGeometry(0.036, 10, 8),
            new THREE.MeshStandardMaterial({ color: gc.color, emissive: gc.emissive, emissiveIntensity: 0.9 }),
            px,
            headY + 0.97,
            pz
          );
        }
      }
    }

    // 손 / 성물 & 무기 이펙트 강화
    if (handId) {
      const handGroup = new THREE.Group();
      handGroup.position.set(-0.14, -0.44, 0.15);
      handGroup.rotation.x = 0.55;
      handGroup.rotation.z = -0.18;

      if (handId === 'hand-bat') {
        const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.95, 16), mat('#C68B59', { roughness: 0.5 }));
        bat.position.y = 0.38;
        bat.castShadow = true;
        handGroup.add(bat);
      } else if (handId === 'hand-wand') {
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.82, 12), mat('#FDF2F8'));
        stick.position.y = 0.34;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.17, 0),
          new THREE.MeshStandardMaterial({ color: '#F472B6', emissive: '#EC4899', emissiveIntensity: 0.85, roughness: 0.2 })
        );
        star.position.y = 0.82;
        handGroup.add(stick, star);
      } else if (handId === 'hand-carrot') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 12), mat('#A16207'));
        handle.position.y = 0.3;
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.44, 16), mat('#F97316'));
        head.rotation.z = Math.PI / 2;
        head.position.y = 0.68;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mat('#22C55E'));
        leaf.position.set(0.24, 0.68, 0);
        handGroup.add(handle, head, leaf);
      } else if (handId === 'hand-sword') {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 12), mat('#78350F'));
        grip.position.y = 0.08;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), mat('#F59E0B'));
        guard.position.y = 0.22;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.76, 0.03), mat('#CBD5E1', { metalness: 0.4, roughness: 0.3 }));
        blade.position.y = 0.62;
        handGroup.add(grip, guard, blade);
      } else if (handId === 'hand-paladin') {
        const goldMat = mat('#FBBF24', { metalness: 0.75, roughness: 0.2 });
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.3, 12), mat('#1E3A8A'));
        grip.position.y = 0.08;
        const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), goldMat);
        pommel.position.y = -0.08;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.1), goldMat);
        guard.position.y = 0.25;
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.08, 0),
          new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 1.1 })
        );
        gem.position.set(0, 0.25, 0.05);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 1.12, 0.038),
          new THREE.MeshStandardMaterial({ color: '#E0F2FE', emissive: '#38BDF8', emissiveIntensity: 1.05, roughness: 0.12 })
        );
        blade.position.y = 0.84;
        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(0.1, 0.24, 4),
          new THREE.MeshStandardMaterial({ color: '#E0F2FE', emissive: '#38BDF8', emissiveIntensity: 1.05 })
        );
        tip.rotation.y = Math.PI / 4;
        tip.position.y = 1.51;
        handGroup.add(grip, pommel, guard, gem, blade, tip);

        if (Array.isArray(outEffects)) {
          for (let s = 0; s < 3; s++) {
            const sp = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.065, 0),
              new THREE.MeshBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.9 })
            );
            const sy = 0.55 + s * 0.38;
            sp.position.set(s % 2 === 0 ? 0.11 : -0.11, sy, 0.04);
            handGroup.add(sp);
            outEffects.push({ type: 'star', mesh: sp, baseY: sy, speed: 5.2 + s, phase: s * 1.1 });
          }
        }
      } else if (handId === 'hand-trident') {
        const goldMat = mat('#F59E0B', { metalness: 0.8, roughness: 0.2 });
        const aquaGlow = new THREE.MeshStandardMaterial({ color: '#6EE7B7', emissive: '#10B981', emissiveIntensity: 1.15 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.2, 12), goldMat);
        shaft.position.y = 0.46;
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.075, 0.075), goldMat);
        cross.position.y = 1.08;
        const centerProng = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.48, 8), aquaGlow);
        centerProng.position.y = 1.34;
        const leftProng = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.38, 8), aquaGlow);
        leftProng.position.set(-0.2, 1.27, 0);
        const rightProng = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.38, 8), aquaGlow);
        rightProng.position.set(0.2, 1.27, 0);
        handGroup.add(shaft, cross, centerProng, leftProng, rightProng);

        if (Array.isArray(outEffects)) {
          for (let s = 0; s < 3; s++) {
            const drop = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.065, 0),
              new THREE.MeshBasicMaterial({ color: '#6EE7B7', transparent: true, opacity: 0.9 })
            );
            const sy = 1.1 + s * 0.16;
            drop.position.set((s - 1) * 0.16, sy, 0.05);
            handGroup.add(drop);
            outEffects.push({ type: 'star', mesh: drop, baseY: sy, speed: 5.0 + s, phase: s * 0.9 });
          }
        }
      } else if (handId === 'hand-mjolnir') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.88, 12), mat('#78350F'));
        handle.position.y = 0.32;
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.52, 0.32, 0.34),
          mat('#475569', { metalness: 0.72, roughness: 0.22 })
        );
        head.position.y = 0.84;
        const core = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.11, 0.37),
          new THREE.MeshStandardMaterial({ color: '#93C5FD', emissive: '#3B82F6', emissiveIntensity: 1.25 })
        );
        core.position.y = 0.84;
        handGroup.add(handle, head, core);

        if (Array.isArray(outEffects)) {
          for (let s = 0; s < 4; s++) {
            const bolt = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.07, 0),
              new THREE.MeshBasicMaterial({ color: '#93C5FD', transparent: true, opacity: 0.95 })
            );
            const sy = 0.74 + (s % 2) * 0.22;
            bolt.position.set(s < 2 ? -0.28 : 0.28, sy, s % 2 === 0 ? 0.16 : -0.16);
            handGroup.add(bolt);
            outEffects.push({ type: 'star', mesh: bolt, baseY: sy, speed: 6.2 + s, phase: s * 0.8 });
          }
        }
      } else if (handId === 'hand-dragonsword') {
        const darkMetal = mat('#18181B', { metalness: 0.65, roughness: 0.28 });
        const magmaMat = new THREE.MeshStandardMaterial({
          color: '#FB923C',
          emissive: '#EA580C',
          emissiveIntensity: 1.15,
          roughness: 0.18
        });
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 12), darkMetal);
        grip.position.y = 0.08;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.13), mat('#DC2626', { metalness: 0.55 }));
        guard.position.y = 0.26;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.22, 0.048), darkMetal);
        blade.position.y = 0.9;
        const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.16, 0.058), magmaMat);
        coreStrip.position.y = 0.9;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), magmaMat);
        tip.rotation.y = Math.PI / 4;
        tip.position.y = 1.64;
        handGroup.add(grip, guard, blade, coreStrip, tip);

        addFlameParticles(handGroup, outEffects, [
          { x: -0.12, y: 0.55, z: 0.04, rise: 0.3 },
          { x: 0.12, y: 0.85, z: -0.04, rise: 0.34 },
          { x: -0.08, y: 1.15, z: 0.04, rise: 0.36 },
          { x: 0.08, y: 1.42, z: -0.03, rise: 0.38 }
        ]);
      }

      armPivots[0].add(handGroup);
    }

    // 날개 / 망토
    if (backId === 'back-cape-red' || backId === 'back-cape-glow') {
      const isGlow = backId === 'back-cape-glow';
      const capeMat = isGlow
        ? new THREE.MeshStandardMaterial({
            color: '#FDE047',
            emissive: '#F59E0B',
            emissiveIntensity: 0.85,
            roughness: 0.22,
            side: THREE.DoubleSide
          })
        : mat('#DC2626', { roughness: 0.65, side: THREE.DoubleSide });

      const cape = add(new THREE.BoxGeometry(0.78, 0.98, 0.05), capeMat, 0, 0.84, -0.37);
      cape.rotation.x = 0.22;

      if (isGlow) {
        const aura = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.98, 32),
          new THREE.MeshBasicMaterial({ color: '#FEF08A', transparent: true, opacity: 0.5, side: THREE.DoubleSide })
        );
        aura.position.set(0, 0.95, -0.44);
        group.add(aura);
      }
    } else if (backId === 'back-wing-angel') {
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#BAE6FD',
        emissiveIntensity: 0.55,
        roughness: 0.3
      });
      const featherGold = mat('#FDE047', { emissive: '#F59E0B', emissiveIntensity: 0.45 });
      [-1, 1].forEach((side, idx) => {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.22, 1.1, -0.35);
        wingPivot.rotation.y = -side * 0.22;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.32, 0.06), wingMat);
        upper.position.set(side * 0.4, 0.1, 0);
        upper.rotation.z = side * 0.42;

        const mid = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.055), featherGold);
        mid.position.set(side * 0.33, -0.04, -0.01);
        mid.rotation.z = side * 0.25;

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.05), wingMat);
        lower.position.set(side * 0.27, -0.18, 0);
        lower.rotation.z = side * 0.14;

        wingPivot.add(upper, mid, lower);
        group.add(wingPivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: wingPivot,
            baseRotY: wingPivot.rotation.y,
            speed: 3.4,
            amp: 0.18,
            phase: idx * 0.4
          });
        }
      });
    } else if (backId === 'back-wing-fairy') {
      const upperMat = new THREE.MeshStandardMaterial({
        color: '#E879F9',
        emissive: '#C026D3',
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.88,
        roughness: 0.2
      });
      const lowerMat = new THREE.MeshStandardMaterial({
        color: '#F472B6',
        emissive: '#DB2777',
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.88,
        roughness: 0.2
      });

      [-1, 1].forEach((side, idx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.18, 1.08, -0.35);
        pivot.rotation.y = -side * 0.28;

        const topWing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.26, 0.04, 20), upperMat);
        topWing.rotation.x = Math.PI / 2;
        topWing.scale.set(1.3, 1, 0.88);
        topWing.position.set(side * 0.48, 0.24, 0);
        topWing.rotation.z = side * 0.35;

        const botWing = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.2, 0.04, 20), lowerMat);
        botWing.rotation.x = Math.PI / 2;
        botWing.position.set(side * 0.36, -0.22, 0);
        botWing.rotation.z = -side * 0.25;

        pivot.add(topWing, botWing);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 5.8,
            amp: 0.25,
            phase: idx * 0.25
          });
        }
      });
    } else if (backId === 'back-wing-dragon') {
      const boneMat = mat('#1E1B4B', { roughness: 0.3, metalness: 0.4 });
      const membraneMat = new THREE.MeshStandardMaterial({
        color: '#7C3AED',
        emissive: '#5B21B6',
        emissiveIntensity: 0.85,
        roughness: 0.3
      });

      [-1, 1].forEach((side, idx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 1.12, -0.36);
        pivot.rotation.y = -side * 0.24;

        const topBone = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.07), boneMat);
        topBone.position.set(side * 0.5, 0.26, 0);
        topBone.rotation.z = side * 0.48;

        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), mat('#FDE047', { emissive: '#F59E0B', emissiveIntensity: 0.5 }));
        claw.position.set(side * 0.94, 0.5, 0);
        claw.rotation.z = -side * 0.5;

        const web1 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.04), membraneMat);
        web1.position.set(side * 0.46, 0.05, 0);
        web1.rotation.z = side * 0.32;

        const web2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.04), membraneMat);
        web2.position.set(side * 0.34, -0.22, 0);
        web2.rotation.z = side * 0.1;

        pivot.add(topBone, claw, web1, web2);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 3.0,
            amp: 0.18,
            phase: idx * 0.3
          });
        }
      });
    } else if (backId === 'back-wing-galaxy') {
      const cosmicOuter = new THREE.MeshStandardMaterial({
        color: '#312E81',
        emissive: '#6366F1',
        emissiveIntensity: 0.95,
        roughness: 0.22
      });
      const cosmicInner = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0EA5E9',
        emissiveIntensity: 1.05,
        roughness: 0.18
      });

      [-1, 1].forEach((side, sideIdx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 1.12, -0.36);
        pivot.rotation.y = -side * 0.25;

        const w1 = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.34, 0.06), cosmicOuter);
        w1.position.set(side * 0.48, 0.2, 0);
        w1.rotation.z = side * 0.46;

        const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.25, 0.065), cosmicInner);
        w2.position.set(side * 0.4, -0.04, 0.01);
        w2.rotation.z = side * 0.26;

        const w3 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.05), cosmicOuter);
        w3.position.set(side * 0.3, -0.26, 0);
        w3.rotation.z = side * 0.06;

        pivot.add(w1, w2, w3);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 3.2,
            amp: 0.17,
            phase: sideIdx * 0.35
          });

          for (let i = 0; i < 5; i++) {
            const starMesh = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.095, 0),
              new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#7DD3FC', transparent: true, opacity: 0.95 })
            );
            const sx = side * (0.34 + i * 0.16);
            const sy = 0.92 + (i % 3) * 0.2;
            const sz = -0.45;
            starMesh.position.set(sx, sy, sz);
            group.add(starMesh);

            outEffects.push({
              type: 'star',
              mesh: starMesh,
              baseY: sy,
              speed: 4.8 + i * 0.7,
              phase: sideIdx * 1.9 + i * 1.3
            });
          }
        }
      });
    } else if (backId === 'back-wing-phoenix') {
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#FF5722',
        emissive: '#FF3D00',
        emissiveIntensity: 1.15,
        roughness: 0.18
      });

      [-1, 1].forEach((side) => {
        const upper = add(new THREE.BoxGeometry(0.86, 0.34, 0.06), wingMat, side * 0.56, 1.18, -0.36);
        upper.rotation.z = side * 0.44;
        upper.rotation.y = -side * 0.25;

        const lower = add(new THREE.BoxGeometry(0.62, 0.25, 0.05), wingMat, side * 0.45, 0.92, -0.36);
        lower.rotation.z = side * 0.16;
        lower.rotation.y = -side * 0.25;

        const anchors = [];
        for (let i = 0; i < 8; i++) {
          anchors.push({
            x: side * (0.28 + i * 0.12),
            y: 0.94 + (i % 3) * 0.15,
            z: -0.44 - (i % 2) * 0.03,
            rotZ: -side * (0.12 + (i % 3) * 0.08),
            rise: 0.44
          });
        }
        addFlameParticles(group, outEffects, anchors);
      });
    } else if (backId === 'back-wing-thunder') {
      const boltMat = new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        emissive: '#0284C7',
        emissiveIntensity: 1.2,
        roughness: 0.15
      });
      const goldTrim = mat('#FACC15', { metalness: 0.75, roughness: 0.2, emissive: '#F59E0B', emissiveIntensity: 0.4 });

      [-1, 1].forEach((side, sideIdx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 1.14, -0.36);
        pivot.rotation.y = -side * 0.24;

        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldTrim);
        core.position.set(side * 0.14, 0.04, 0);

        const blade1 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.15, 4), boltMat);
        blade1.position.set(side * 0.6, 0.34, 0);
        blade1.rotation.z = -side * 1.05;

        const blade2 = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.92, 4), boltMat);
        blade2.position.set(side * 0.52, 0.04, 0);
        blade2.rotation.z = -side * 1.32;

        const blade3 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.74, 4), boltMat);
        blade3.position.set(side * 0.42, -0.22, 0);
        blade3.rotation.z = -side * 1.55;

        pivot.add(core, blade1, blade2, blade3);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 4.5,
            amp: 0.16,
            phase: sideIdx * 0.3
          });
        }
      });
    }

    // 착용 중인 모든 아이템의 최고 가격 등급에 따라 오라/입자 자동 추가
    applyPriceTierEffects(
      group,
      [dressObj, topObj, bottomObj, animalBodyObj, shoesObj, eyewearObj, neckObj, wristObj, hatObj, handObj, backObj, mountObj],
      outEffects
    );

    rootGroup.userData.limbPivots = { legPivots, armPivots };
    return rootGroup;
  }

  function initRoom3D() {
    if (room3D.initialized || !classroom3dCanvasWrap) return;

    if (!window.THREE) {
      classroom3dCanvasWrap.innerHTML = '<p style="padding:20px;">3D 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.</p>';
      return;
    }

    try {
      const THREE = window.THREE;
      const width = classroom3dCanvasWrap.clientWidth || 1040;
      const height = classroom3dCanvasWrap.clientHeight || 540;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#F7EEDB');

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 140);
      const HOME_TARGET = new THREE.Vector3(0, 1, 5.5);
      const cam = { turns: 0, yaw: 0, pitch: 0.46, dist: 30 };
      room3D.cam = cam;
      const updateCamera = () => {
        const goal = (cam.turns * Math.PI) / 2;
        cam.yaw += (goal - cam.yaw) * 0.14;
        if (Math.abs(goal - cam.yaw) < 0.002) cam.yaw = goal;
        const cp = Math.cos(cam.pitch);
        // 폰처럼 세로로 긴 화면에서는 내 캐릭터를 따라가며 가까이 보여준다 (선생님 계정은 고정 화면)
        let goalX = 0; let goalZ = 5.5; let goalY = 1; let follow = false;
        const me = getLoggedInStudent();
        const myEntry = me ? room3D.studentEntries.get(me.id) : null;
        if (myEntry && myEntry.group) {
          follow = true;
          goalX = Math.max(-14, Math.min(14, myEntry.group.position.x));
          goalZ = Math.max(-2, Math.min(18, myEntry.group.position.z));
          // 공중에 떠 있는 GM 은 카메라 초점도 캐릭터 높이에 맞춘다
          if (myEntry.group.userData?.floatY) goalY = myEntry.group.userData.floatY + 1.3; // 둥실 흔들림은 따라가지 않음
        }
        const nowMs = performance.now();
        const cdt = Math.min(0.1, (nowMs - (room3D._camT || nowMs)) * 0.001); room3D._camT = nowMs;
        const ck = 1 - Math.exp(-cdt * 9); // 프레임 속도와 무관한 부드러운 추적
        HOME_TARGET.x += (goalX - HOME_TARGET.x) * ck;
        HOME_TARGET.z += (goalZ - HOME_TARGET.z) * ck;
        HOME_TARGET.y += (goalY - HOME_TARGET.y) * ck;
        const dist = cam.dist * (follow ? (camera.aspect < 1.25 ? 0.7 : 0.85) : 1);
        camera.position.set(
          HOME_TARGET.x + Math.sin(cam.yaw) * cp * dist,
          HOME_TARGET.y + Math.sin(cam.pitch) * dist,
          HOME_TARGET.z + Math.cos(cam.yaw) * cp * dist
        );
        camera.lookAt(HOME_TARGET);
        // 강단 쪽에서 볼 때는 앞벽 장식을 숨겨 시야를 가리지 않게 함
        const behind = camera.position.z < -6.4;
        scene.children.forEach((o) => {
          if (o.userData.stage) o.visible = !behind;
          // 벽지 패널: 카메라가 벽 바깥쪽에 있으면 숨겨서 시야를 가리지 않게 함
          const wn = o.userData.wallN;
          if (wn) {
            const inside = (camera.position.x - o.userData.wallP[0]) * wn[0] + (camera.position.z - o.userData.wallP[1]) * wn[1] > 0.5; // 벽 안쪽 면에서 0.5 이내로 다가오면 미리 숨겨 화면이 막히지 않게
            o.visible = inside && !(o.userData.stage && behind);
          }
        });
      };
      updateCamera();
      room3D.updateCamera = updateCamera;

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.localClippingEnabled = true;
      classroom3dCanvasWrap.innerHTML = '';
      classroom3dCanvasWrap.appendChild(renderer.domElement);
      document.getElementById('camTurnBtn')?.addEventListener('click', () => { cam.turns += 1; });
      renderer.domElement.style.touchAction = 'none';
      // 줌: 마우스 휠 / 두 손가락 핀치
      const ZOOM_MIN = 9, ZOOM_MAX = 42;
      const setZoom = (d) => { cam.dist = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, d)); };
      renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(cam.dist * (e.deltaY > 0 ? 1.08 : 0.92)); }, { passive: false });
      const zPtrs = new Map();
      let pinchStart = 0, pinchDist0 = 0;
      renderer.domElement.addEventListener('pointerdown', (e) => {
        zPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (zPtrs.size === 2) { const [a, b] = [...zPtrs.values()]; pinchStart = Math.hypot(a.x - b.x, a.y - b.y); pinchDist0 = cam.dist; }
      });
      renderer.domElement.addEventListener('pointermove', (e) => {
        if (!zPtrs.has(e.pointerId)) return;
        zPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (zPtrs.size === 2 && pinchStart > 0) { const [a, b] = [...zPtrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 0) setZoom(pinchDist0 * (pinchStart / d)); }
      });
      const zEnd = (e) => { zPtrs.delete(e.pointerId); pinchStart = 0; };
      renderer.domElement.addEventListener('pointerup', zEnd);
      renderer.domElement.addEventListener('pointercancel', zEnd);
      renderer.domElement.addEventListener('pointerleave', zEnd);

      scene.add(new THREE.HemisphereLight(0xfffbeb, 0x334155, 1.65));
      const dirLight = new THREE.DirectionalLight(0xfffaf0, 1.5);
      dirLight.position.set(10, 20, 16);
      dirLight.castShadow = true;
      Object.assign(dirLight.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, far: 90 });
      dirLight.shadow.mapSize.set(2048, 2048);
      scene.add(dirLight);

      const woodMat = new THREE.MeshStandardMaterial({ color: '#C8A97E', roughness: 0.78 });
      const wallMat = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.9 });
      const beamMat = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.7 });
      const carpetMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.85 });
      const pewMat = new THREE.MeshStandardMaterial({ color: '#9A5B2C', roughness: 0.65 });

      // 대리석 타일 바닥
      const marbleTex = (() => {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 512;
        const g = cv.getContext('2d');
        g.fillStyle = '#f4efe8';
        g.fillRect(0, 0, 512, 512);
        g.strokeStyle = 'rgba(215, 205, 195, 0.4)';
        g.lineWidth = 4;
        for (let i = 0; i < 15; i++) {
          g.beginPath();
          g.moveTo(Math.random() * 512, Math.random() * 512);
          g.bezierCurveTo(Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512, Math.random() * 512);
          g.stroke();
        }
        g.strokeStyle = '#d5cbbd';
        g.lineWidth = 2;
        g.strokeRect(0, 0, 512, 512);
        const t = new THREE.CanvasTexture(cv);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(14, 10);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
      })();
      const marbleMat = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.3, metalness: 0.05 });

      // 골드 테두리 레드 카펫
      const carpetTex = (() => {
        const cv = document.createElement('canvas');
        cv.width = 256;
        cv.height = 1024;
        const g = cv.getContext('2d');
        g.fillStyle = '#8b1524';
        g.fillRect(0, 0, 256, 1024);
        g.fillStyle = 'rgba(120, 10, 20, 0.2)';
        for (let y = 0; y < 1024; y += 4) g.fillRect(0, y, 256, 2);
        g.fillStyle = '#d4af37';
        g.fillRect(10, 0, 8, 1024);
        g.fillRect(238, 0, 8, 1024);
        g.fillStyle = '#f3e5ab';
        g.fillRect(26, 0, 3, 1024);
        g.fillRect(227, 0, 3, 1024);
        const t = new THREE.CanvasTexture(cv);
        t.wrapS = THREE.ClampToEdgeWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1, 2.3);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        return t;
      })();
      const goldCarpetMat = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.85, metalness: 0.1 });

      const floor = new THREE.Mesh(new THREE.BoxGeometry(44, 0.3, 30), marbleMat);
      floor.position.set(0, -0.15, 8.5);
      floor.receiveShadow = true;
      scene.add(floor);

      const carpet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.02, 27.95), goldCarpetMat);
      carpet.position.set(0, 0.01, 9.525);
      carpet.receiveShadow = true;

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(44, 11.5, 0.3), wallMat);
      backWall.position.set(0, 5.6, -6.2);
      scene.add(backWall);

      const oldPillars = [];
      [-21.7, -8.5, 8.5, 21.7].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.8, 0.5), beamMat);
        pillar.position.set(px, 4.25, -5.95);
        oldPillars.push(pillar);
      });

      const oldWindows = new THREE.Group();
      [-15, 15].forEach((wx) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.1, 0.16), beamMat);
        frame.position.set(wx, 3.2, -6.02);
        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 2.8, 0.18),
          new THREE.MeshBasicMaterial({ color: '#7DD3FC' })
        );
        glass.position.set(wx, 3.2, -6.01);
        oldWindows.add(frame, glass);
      });

      const crossGroup = new THREE.Group();
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.65, 0.14), new THREE.MeshStandardMaterial({ color: '#F59E0B', metalness: 0.5, roughness: 0.3 }));
      vBar.position.set(0, 3.9, -5.96);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.14), new THREE.MeshStandardMaterial({ color: '#F59E0B', metalness: 0.5, roughness: 0.3 }));
      hBar.position.set(0, 4.15, -5.96);
      crossGroup.add(vBar, hBar);

      const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 2.8), beamMat);
      stageDeck.position.set(0, 0.12, -4.6);
      stageDeck.receiveShadow = true;

      const pulpit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 0.9), new THREE.MeshStandardMaterial({ color: '#854D0E', roughness: 0.6 }));
      pulpit.position.set(0, 0.8, -4.2);
      pulpit.castShadow = true;

      const boardMesh = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 1.65, 0.14),
        new THREE.MeshStandardMaterial({ map: makeChurchBannerTexture(className), roughness: 0.6 })
      );
      boardMesh.position.set(0, 5.45, -5.96);
      boardMesh.visible = false; // 현판 제거 (십자가로 대체)

      const oldPews = new THREE.Group();
      [[-8.6, 1], [8.6, 1], [-8.6, 4.8], [8.6, 4.8], [-8.6, 8.6], [8.6, 8.6]].forEach(([bx, bz]) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.85), pewMat);
        seat.position.set(bx, 0.48, bz);
        seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 0.14), pewMat);
        back.position.set(bx, 0.82, bz + 0.36);
        back.castShadow = true;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.78), beamMat);
        legL.position.set(bx - 2.5, 0.24, bz);
        const legR = legL.clone();
        legR.position.set(bx + 2.5, 0.24, bz);
        oldPews.add(seat, back, legL, legR);
      });

      // 3D 가구 (불러오기에 성공하면 위의 임시 도형을 대체)
      const place = (model, axis, size, x, baseY, z, ry = 0) => {
        model.rotation.y = ry;
        const dims = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
        model.scale.setScalar(size / (axis === 'h' ? dims.y : dims.x));
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const c = box.getCenter(new THREE.Vector3());
        model.position.set(x - c.x, baseY - box.min.y, z - c.z);
        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        if (z <= -5.7) model.userData.stage = true;
        scene.add(model);
      };
      const loadProp = async (name, build, fallback) => {
        try {
          const { scene: model } = await new GLTFLoader().loadAsync(`./${name}.glb?v=224`);
          if (['door', 'pillar', 'cross', 'vase', 'banner', 'pony', 'wall', 'win2', 'lamp', 'table', 'bible', 'door2'].includes(name)) {
            model.traverse((o) => { if (o.isMesh && o.material) { o.material.metalness = 0.04; o.material.metalnessMap = null; o.material.roughness = 0.85; o.material.roughnessMap = null; o.material.needsUpdate = true; } });
          }
          build(model);
          if (fallback) fallback();
        } catch (err) {
          console.warn(`${name}.glb 를 불러오지 못해 기본 도형을 유지합니다:`, err);
        }
      };
      loadProp('banner', (m) => { place(m, 'w', 19.4, 0, 0.45, -5.4); m.userData.stage = true; }); // 강단 쪽에서 볼 때는 가랜드 배너를 숨김
      // 벽지 패널: 네 면을 타일처럼 이어 붙인다
      loadProp('wall', (m) => {
        const b0 = new THREE.Box3().setFromObject(m);
        const sz = b0.getSize(new THREE.Vector3());
        const ct = b0.getCenter(new THREE.Vector3());
        const H = 11.35;
        const sy = H / sz.y;
        const half = (sz.z * sy) / 2;
        const addTile = (cx, cz, rotY, len, stage, wn, wp) => {
          const inner = m.clone(true);
          inner.position.set(-ct.x, -b0.min.y, -ct.z);
          // 패널 가장자리 테두리(이음선)를 잘라내서 이웃 패널과 매끈하게 붙도록 함
          const tx = Math.cos(rotY); const tz = -Math.sin(rotY);
          const cdot = cx * tx + cz * tz;
          const clips = [
            new THREE.Plane(new THREE.Vector3(tx, 0, tz), len / 2 - cdot),
            new THREE.Plane(new THREE.Vector3(-tx, 0, -tz), len / 2 + cdot),
          ];
          inner.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.clippingPlanes = clips; } });
          const sc = new THREE.Group();
          sc.scale.set((len * 1.1) / sz.x, sy, sy);
          sc.add(inner);
          const g = new THREE.Group();
          g.rotation.y = rotY;
          g.position.set(cx, 0, cz);
          g.add(sc);
          if (stage) g.userData.stage = true;
          g.userData.wallN = wn; g.userData.wallP = wp;
          scene.add(g);
        };
        const wallRun = (n, from, total) => Array.from({ length: n }, (_, i) => from + (i + 0.5) * (total / n));
        const fw = 44 - half * 2;
        wallRun(4, -22 + half * 2, fw).forEach((x) => { addTile(x, -6.05 + half, 0, fw / 4, true, [0, 1], [0, -6.05 + half * 2]); addTile(x, 23.5 - half, Math.PI, fw / 4, false, [0, -1], [0, 23.5 - half * 2]); });
        wallRun(3, -6.05, 29.55).forEach((z) => { addTile(-22 + half, z, Math.PI / 2, 29.55 / 3, false, [1, 0], [-22 + half * 2, 0]); addTile(22 - half, z, -Math.PI / 2, 29.55 / 3, false, [-1, 0], [22 - half * 2, 0]); });
      });
      // 아치 창문: 벽 3곳 (앞벽 왼쪽, 왼쪽 벽, 오른쪽 벽)
      loadProp('win2', (m) => {
        const b0 = new THREE.Box3().setFromObject(m);
        const sz = b0.getSize(new THREE.Vector3());
        const ct = b0.getCenter(new THREE.Vector3());
        const k = 6.6 / sz.y;
        const addWin = (cx, cz, rotY, wn, wp, stage) => {
          const inner = m.clone(true);
          inner.position.set(-ct.x, -b0.min.y, -ct.z);
          const sc = new THREE.Group();
          sc.scale.setScalar(k);
          sc.add(inner);
          const g = new THREE.Group();
          g.rotation.y = rotY;
          g.position.set(cx, 3.2, cz);
          g.add(sc);
          // 유리: 창틀 안쪽을 파스텔 하늘색으로 채움 (비어 보이는 부분 없애기)
          const gw = sz.x * k * 0.8; const gr = gw / 2; const gh = sz.y * k * 0.9;
          const shp = new THREE.Shape();
          shp.moveTo(-gr, 0.3); shp.lineTo(gr, 0.3); shp.lineTo(gr, gh - gr); shp.absarc(0, gh - gr, gr, 0, Math.PI, false); shp.lineTo(-gr, 0.3);
          const gcv = document.createElement('canvas'); gcv.width = 4; gcv.height = 128;
          const gctx = gcv.getContext('2d');
          const gg2 = gctx.createLinearGradient(0, 0, 0, 128);
          gg2.addColorStop(0, '#cfe9ff'); gg2.addColorStop(0.65, '#e8f4ff'); gg2.addColorStop(1, '#ffe4ee');
          gctx.fillStyle = gg2; gctx.fillRect(0, 0, 4, 128);
          const gtex = new THREE.CanvasTexture(gcv);
          if (THREE.SRGBColorSpace) gtex.colorSpace = THREE.SRGBColorSpace;
          const geo = new THREE.ShapeGeometry(shp, 24);
          const pos = geo.attributes.position; const uv = geo.attributes.uv;
          for (let q = 0; q < pos.count; q += 1) uv.setXY(q, 0.5, Math.min(1, Math.max(0, pos.getY(q) / gh)));
          const glass = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: gtex }));
          glass.position.set(0, 0, 0.05);
          g.add(glass);
          if (stage) g.userData.stage = true;
          g.userData.wallN = wn; g.userData.wallP = wp;
          scene.add(g);
        };
        addWin(-15, -6.05 + 0.4, 0, [0, 1], [0, -6.05 + 0.8], true);
        addWin(-22 + 0.4, 8, Math.PI / 2, [1, 0], [-22 + 0.8, 0], false);
        addWin(22 - 0.4, 8, -Math.PI / 2, [-1, 0], [22 - 0.8, 0], false);
      });
      // 양 무드등 3개: 따뜻한 빛무리 포함
      loadProp('lamp', (m) => {
        m.traverse((o) => { if (o.isMesh && o.material) { o.material.emissive = new THREE.Color(0xfff3a8); o.material.emissiveIntensity = 0.25; } });
        const gcv = document.createElement('canvas'); gcv.width = gcv.height = 128;
        const gx = gcv.getContext('2d');
        const gr = gx.createRadialGradient(64, 64, 0, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,236,170,0.9)'); gr.addColorStop(0.4, 'rgba(255,214,120,0.4)'); gr.addColorStop(1, 'rgba(255,200,90,0)');
        gx.fillStyle = gr; gx.fillRect(0, 0, 128, 128);
        const gtex = new THREE.CanvasTexture(gcv);
        [[5, -3.2, -0.5], [-19, 17, 0.9], [19, 17, -0.9]].forEach(([lx, lz, ry]) => {
          place(m.clone(true), 'h', 4.2, lx, 0, lz, ry);
          const gs = new THREE.Sprite(new THREE.SpriteMaterial({ map: gtex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32 }));
          gs.position.set(lx, 3.9, lz);
          gs.scale.set(3.2, 3.2, 1);
          gs.renderOrder = 6;
          scene.add(gs);
          const pl = new THREE.PointLight(0xfff3a8, 14, 9, 1.4);
          pl.position.set(lx, 3.9, lz);
          scene.add(pl);
        });
      });
      loadProp('table', (m) => place(m, 'h', 4.2, -13, 0, 16.5, 0.35));
      loadProp('bible', (m) => place(m, 'w', 10.83, -15, 0, 2, Math.PI / 2 - 0.4));
      // 입구 문: 입구 쪽 벽에 바닥부터 천장까지 꽉 차게
      loadProp('door2', (m) => {
        const b0 = new THREE.Box3().setFromObject(m);
        const sz = b0.getSize(new THREE.Vector3());
        const ct = b0.getCenter(new THREE.Vector3());
        const k = 11.35 / sz.y;
        const inner = m.clone(true);
        inner.position.set(-ct.x, -b0.min.y, -ct.z);
        const sc = new THREE.Group();
        sc.scale.set(k, k, k * 0.35);
        sc.add(inner);
        const g = new THREE.Group();
        g.rotation.y = Math.PI;
        g.position.set(0, 0, 23.13 - (sz.z * k * 0.35) / 2 + 0.1);
        g.add(sc);
        g.userData.wallN = [0, -1]; g.userData.wallP = [0, 22.9];
        scene.add(g);
      });
      loadProp('pony', (m) => place(m, 'h', 6.8, 13.5, 0, -0.8, -0.45));
      loadProp('rug', (m) => place(m, 'w', 16.8, 0, 0.02, 6, 0));

      const sideWallL = new THREE.Mesh(new THREE.PlaneGeometry(30, 11.5), wallMat);
      sideWallL.rotation.y = Math.PI / 2;
      sideWallL.position.set(-22, 5.6, 8.5);
      const sideWallR = new THREE.Mesh(new THREE.PlaneGeometry(30, 11.5), wallMat);
      sideWallR.rotation.y = -Math.PI / 2;
      sideWallR.position.set(22, 5.6, 8.5);
      const entryWall = new THREE.Mesh(new THREE.PlaneGeometry(44, 11.5), wallMat);
      entryWall.rotation.y = Math.PI;
      entryWall.position.set(0, 5.6, 23.5);
      scene.add(sideWallL, sideWallR, entryWall);

      // 강단 뒤 벽 장식은 '강단 쪽'에서 볼 때 숨김
      scene.children.forEach((o) => { if ((o.isMesh || o.isGroup) && o.position.z <= -5.7) o.userData.stage = true; });
      crossGroup.userData.stage = true;
      oldWindows.userData.stage = true;

      room3D.scene = scene;
      room3D.camera = camera;
      room3D.renderer = renderer;
      room3D.boardMesh = boardMesh;
      room3D.initialized = true;

      let prevTime = performance.now();
      const startTime = prevTime;

      function animateRoom(now) {
        requestAnimationFrame(animateRoom);
        const current = now || performance.now();
        const dt = Math.min((current - prevTime) * 0.001, 0.1);
        prevTime = current;

        if (classroomView && !classroomView.classList.contains('hidden') && room3D.renderer) {
          const sec = (current - startTime) * 0.001;
          room3D.tickHeldMove?.(dt);
          const lerpAlpha = Math.min(1, dt * 22);

          room3D.studentEntries.forEach((entry) => {
            const dx = entry.targetX - entry.group.position.x;
            const dz = entry.targetZ - entry.group.position.z;
            const dist = Math.hypot(dx, dz);

            entry.group.position.x += dx * lerpAlpha;
            entry.group.position.z += dz * lerpAlpha;
            entry.group.rotation.y += (entry.targetRot - entry.group.rotation.y) * lerpAlpha;
            const floatY = entry.group.userData?.floatY || 0;
            if (floatY) entry.group.position.y = floatY + Math.sin(sec * 1.7) * 0.14; // 둥실둥실

            const rig = entry.group.userData?.rig;
            if (rig) {
              const dt = Math.min(0.05, sec - (rig.last ?? sec));
              rig.last = sec;
              if (rig.emote && dist > 0.05) { if (rig.endEmote) rig.endEmote(); else { rig.emote.stop(); rig.emote = null; } }
              if (!rig.emote) {
                if (floatY && rig.hover) {
                  rig.walk.stop();
                  if (!rig.hover.isRunning()) rig.hover.reset().fadeIn(0.5).play();
                } else if (dist > 0.02 && !floatY) rig.walk.play(); else rig.walk.stop();
              }
              rig.mixer.update(dt);
              rig.tick?.();
            }
            const pivots = entry.group.userData?.limbPivots;
            if (pivots) {
              const swing = dist > 0.02 && !floatY ? Math.sin(sec * 16) * 0.55 : 0;
              pivots.legPivots[0].rotation.x = swing;
              pivots.legPivots[1].rotation.x = -swing;
              pivots.armPivots[0].rotation.x = -swing * 0.8;
              pivots.armPivots[1].rotation.x = swing * 0.8;
            }
          });

          // GM 소환 효과: 캐릭터가 화면에 나타나면 시작하고, 캐릭터 위치를 따라간다
          room3D.pendingGmSummons.forEach((ts, id) => {
            if (Date.now() - ts > 10000) { room3D.pendingGmSummons.delete(id); return; } // 오래된 신호는 버림
            const en = room3D.studentEntries.get(id);
            if (!en?.group) return;
            room3D.pendingGmSummons.delete(id);
            const fx = createGmSummon();
            room3D.scene.add(fx.group);
            room3D.gmSummons.push({ id, fx, t0: sec });
          });
          room3D.pendingMonthlyFx.forEach((ts, id) => {
            if (Date.now() - ts > 10000) { room3D.pendingMonthlyFx.delete(id); return; }
            const en = room3D.studentEntries.get(id);
            if (!en?.group) return;
            room3D.pendingMonthlyFx.delete(id);
            const fx = createMonthlyFx();
            room3D.scene.add(fx.group);
            room3D.gmSummons.push({ id, fx, t0: sec });
          });
          for (let i = room3D.gmSummons.length - 1; i >= 0; i -= 1) {
            const g = room3D.gmSummons[i];
            const en = room3D.studentEntries.get(g.id);
            if (en?.group) g.fx.group.position.set(en.group.position.x, 0, en.group.position.z);
            if (!g.fx.update(sec - g.t0)) {
              room3D.scene.remove(g.fx.group);
              g.fx.dispose();
              room3D.gmSummons.splice(i, 1);
            }
          }

          room3D.updateCamera?.();
          animateAvatarEffects(room3D.effects, sec);
          tickWingVfx();
          room3D.renderer.render(room3D.scene, room3D.camera);
        }
      }
      requestAnimationFrame(animateRoom);
    } catch (err) {
      console.error('3D 교회실 초기화 오류:', err);
    }
  }

  // GM 등장 연출: GM 이 새로 접속하면 예배당 가운데에 알림이 뜬다 (조시는 화면 흔들림, 사라는 흔들림 없이 빛)
  const GM_FX = {
    gm: { name: 'GM조시', shake: true, enter: '대지가 흔들립니다', rumble: 'GM조시로 인해 대지가 진동합니다' },
    gmsara: { name: 'GM사라', shake: false, enter: '', rumble: null }
  };
  let gmSeen = {}, gmLastShow = {}, gmActive = [], gmRumbleIdx = 0;
  function playGmEntrance(k) {
    const fx = GM_FX[k]; if (!fx) return;
    const wrap = document.querySelector('.classroom-stage-wrap');
    if (!wrap) return;
    wrap.querySelector('.gm-entrance')?.remove();
    const el = document.createElement('div');
    el.className = 'gm-entrance';
    el.innerHTML = `<b>${fx.name}가 등장했습니다</b>${fx.enter ? `<span>${fx.enter}</span>` : ''}`;
    wrap.appendChild(el);
    if (fx.shake) {
      classroom3dCanvasWrap?.classList.add('gm-quake');
      try { navigator.vibrate?.([90, 50, 90, 50, 180]); } catch (e) { /* 지원 안 하는 기기 */ }
      setTimeout(() => classroom3dCanvasWrap?.classList.remove('gm-quake'), 1700);
    }
    setTimeout(() => el.remove(), 4200);
  }
  // GM 이 있는 동안 10초마다 1.5초씩 짧은 알림 (조시만 가벼운 흔들림 + 진동). GM 이 둘이면 번갈아 보여 준다
  let gmRumbleTimer = null;
  function gmRumble() {
    const wrap = document.querySelector('.classroom-stage-wrap');
    const rk = gmActive.filter((k) => GM_FX[k]?.rumble);
    if (!wrap || wrap.querySelector('.gm-entrance') || document.hidden || !rk.length) return;
    const fx = GM_FX[rk[gmRumbleIdx++ % rk.length]];
    wrap.querySelector('.gm-rumble')?.remove();
    const el = document.createElement('div');
    el.className = 'gm-rumble';
    el.textContent = fx.rumble;
    wrap.appendChild(el);
    if (fx.shake) {
      classroom3dCanvasWrap?.classList.add('gm-quake-s');
      try { navigator.vibrate?.([60, 40, 60]); } catch (e) { /* 지원 안 하는 기기 */ }
      setTimeout(() => classroom3dCanvasWrap?.classList.remove('gm-quake-s'), 900);
    }
    setTimeout(() => el.remove(), 1500);
  }
  function setGmRumble(on) {
    if (on && !gmRumbleTimer) gmRumbleTimer = setInterval(gmRumble, 10000);
    else if (!on && gmRumbleTimer) { clearInterval(gmRumbleTimer); gmRumbleTimer = null; }
  }
  function checkGmEntrance(onlineStudents, loggedStudent) {
    if (!hasLoadedInitialStudents) return;
    const myKey = loggedStudent && isGmName(loggedStudent.name) ? gmKeyOf(loggedStudent.name) : null;
    const nowKeys = [...new Set(onlineStudents.filter((st) => isGmName(st.name)).map((st) => gmKeyOf(st.name)))];
    // 본인 GM 화면에서는 본인 연출 제외 (다른 GM 연출은 보임)
    gmActive = nowKeys.filter((k) => k !== myKey);
    classroom3dCanvasWrap?.classList.toggle('gm-tremor', gmActive.some((k) => GM_FX[k]?.shake));
    setGmRumble(gmActive.some((k) => GM_FX[k]?.rumble));
    Object.keys(GM_FX).forEach((k) => {
      const here = nowKeys.includes(k);
      const entered = here && !gmSeen[k];
      gmSeen[k] = here;
      if (!entered || k === myKey) return;
      if (Date.now() - (gmLastShow[k] || 0) < 10 * 60 * 1000) return; // 잠깐 끊겼다 돌아온 경우 반복 방지
      gmLastShow[k] = Date.now();
      playGmEntrance(k);
    });
  }

  function renderClassroom() {
    initRoom3D();
    resizeRenderer(room3D, classroom3dCanvasWrap, 1040, 540);
    renderChat();

    const onlineStudents = getOnlineStudents();
    checkGmEntrance(onlineStudents, getLoggedInStudent());
    const loggedStudent = getLoggedInStudent();
    if (classroomCountBadge) {
      classroomCountBadge.textContent = `${onlineStudents.length}명 온라인`;
    }
    if (controlTargetName) {
      controlTargetName.textContent = loggedStudent
        ? `${loggedStudent.name} (내 3D 아바타)`
        : '교사 관전 모드';
    }
    if (classroomDpad) classroomDpad.classList.toggle('hidden', !loggedStudent);
    document.getElementById('emoteBar')?.classList.toggle('hidden', !loggedStudent);
    {
      const sk = loggedStudent && SKIN_MODELS[loggedStudent.avatar?.charSkin];
      const dB = document.getElementById('danceBtn'), jB = document.getElementById('jumpBtn');
      if (dB) { dB.title = sk ? sk.danceLabel : '춤'; dB.innerHTML = EMOTE_ICONS[(sk && sk.icons && sk.icons[0]) || 'dance']; }
      if (jB) { jB.title = sk ? sk.jumpLabel : '점프'; jB.innerHTML = EMOTE_ICONS[(sk && sk.icons && sk.icons[1]) || 'jump']; }
    }
    if (!document.body.classList.contains('fs-room')) document.getElementById('fsBtn')?.classList.toggle('hidden', currentSession?.role !== 'teacher');
    if (nametagOverlay) nametagOverlay.innerHTML = '';

    if (onlineStudents.length === 0 && nametagOverlay) {
      const emptyChip = document.createElement('span');
      emptyChip.className = 'roster-chip';
      emptyChip.textContent = '현재 온라인인 학생이 없습니다.';
      nametagOverlay.appendChild(emptyChip);
    } else {
      onlineStudents.forEach((stu) => {
        const isMine = loggedStudent && loggedStudent.id === stu.id;
        if (nametagOverlay) {
          const chip = document.createElement('span');
          chip.className = `roster-chip ${isMine ? 'active' : ''}`;
          chip.append(`${stu.name} · `);
          chip.insertAdjacentHTML('beforeend', `${coinImg('xs')}${Number(stu.coins) || 0} 코인`);
          nametagOverlay.appendChild(chip);
        }
      });
    }

    if (!room3D.initialized || !window.THREE) return;
    const THREE = window.THREE;

    const activeIds = new Set(onlineStudents.map((s) => s.id));
    for (const [id, entry] of room3D.studentEntries.entries()) {
      if (!activeIds.has(id)) {
        room3D.scene.remove(entry.group);
        disposeGroup(entry.group);
        room3D.studentEntries.delete(id);
      }
    }

    const nextEffects = [];

    onlineStudents.forEach((stu) => {
      const isMine = Boolean(loggedStudent && loggedStudent.id === stu.id);
      const nextSig = `${JSON.stringify(stu.avatar)}|${isMine ? '1' : '0'}|${stu.name}|t:${titleIdsOf(stu.id).join(',')}`;
      let entry = room3D.studentEntries.get(stu.id);

      if (!entry || entry.signature !== nextSig) {
        if (entry) {
          room3D.scene.remove(entry.group);
          disposeGroup(entry.group);
        }
        const entryEffects = [];
        const tIds = titleIdsOf(stu.id);
        const charGroup = buildRoblox3DCharacter({ ...stu.avatar, ...(isGmName(stu.name) ? { _gm: true, _gmKey: gmKeyOf(stu.name) } : {}), _titles: tIds }, entryEffects);
        if (!charGroup) return;
        charGroup.userData.effects = entryEffects;
        const floatY = isGmName(stu.name) ? GM_FLOAT_Y : 0; // GM 은 걸어 다니지 않고 공중에 떠 있음
        if (floatY) charGroup.userData.floatY = floatY;

        const sprite = makeNameSprite(stu.name, isMine, isGmName(stu.name), tIds);
        if (sprite) {
          if (tIds.includes('birthday')) sprite.userData.bd = true;
          if (isGmName(stu.name)) sprite.position.y = 3.5;
          else { const sk = SKIN_MODELS[skinIdOf(stu.avatar)]; if (sk?.scale) sprite.position.y = 3.05 + (sk.scale - 2.1) * 1.2; }
          if (sprite.userData.bd) sprite.position.y += 0.8;
          charGroup.add(sprite);
        }

        if (isMine) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.62, 0.82, 40),
            new THREE.MeshBasicMaterial({ color: '#38BDF8', side: THREE.DoubleSide })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.03 - floatY;
          charGroup.add(ring);
        }

        const startX = stu.x ?? 0;
        const startZ = stu.z ?? 1.2;
        const startRot = stu.rot ?? 0;
        charGroup.position.set(startX, floatY, startZ);
        charGroup.rotation.y = startRot;
        room3D.scene.add(charGroup);

        entry = {
          group: charGroup,
          targetX: startX,
          targetZ: startZ,
          targetRot: startRot,
          signature: nextSig
        };
        room3D.studentEntries.set(stu.id, entry);
        nextEffects.push(...entryEffects);
      } else {
        if (!isMine) {
          entry.targetX = stu.x ?? entry.targetX;
          entry.targetZ = stu.z ?? entry.targetZ;
          entry.targetRot = stu.rot ?? entry.targetRot;
        }
        if (entry.group.userData?.effects) {
          nextEffects.push(...entry.group.userData.effects);
        }
      }
    });

    room3D.effects = nextEffects;
  }

  const DIR_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const DIR_ROT = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
  let moveSaveTimer = null;

  const heldDirs = new Set();
  const MOVE_SPEED = 4.9; // 초당 이동 거리 (이전의 1.5배)
  function tickHeldMove(dt) {
    if (!heldDirs.size || !classroomView || classroomView.classList.contains('hidden')) return;
    const student = getLoggedInStudent();
    if (!student) return;
    const q = (((room3D.cam?.turns ?? 0) % 4) + 4) % 4;
    const sn = [0, 1, 0, -1][q];
    const cs = [1, 0, -1, 0][q];
    let vx = 0; let vz = 0;
    heldDirs.forEach((dir) => {
      const v = { up: [-sn, -cs], down: [sn, cs], right: [cs, -sn], left: [-cs, sn] }[dir];
      if (v) { vx += v[0] || 0; vz += v[1] || 0; }
    });
    const len = Math.hypot(vx, vz);
    if (len < 0.01) return;
    vx /= len; vz /= len;
    student.x = Math.min(21, Math.max(-21, student.x + vx * MOVE_SPEED * dt));
    student.z = Math.min(21.5, Math.max(-3.2, student.z + vz * MOVE_SPEED * dt));
    student.rot = Math.atan2(vx, vz);
    const entry = room3D.studentEntries.get(student.id);
    if (entry) {
      entry.targetX = student.x;
      entry.targetZ = student.z;
      entry.targetRot = student.rot;
      entry.group.rotation.y = student.rot;
    }
    clearTimeout(moveSaveTimer);
    moveSaveTimer = setTimeout(() => patchStudentTransform(student), 900);
  }
  room3D.tickHeldMove = tickHeldMove;

  function moveStudent(dir, stepOverride) {
    if (!classroomView || classroomView.classList.contains('hidden')) return;
    const student = getLoggedInStudent();
    if (!student) return;

    const step = stepOverride || 0.54; // 이동속도 1.5배 (0.36 → 0.54)
    const q = (((room3D.cam?.turns ?? 0) % 4) + 4) % 4;
    const sn = [0, 1, 0, -1][q];
    const cs = [1, 0, -1, 0][q];
    const vec = { up: [-sn, -cs], down: [sn, cs], right: [cs, -sn], left: [-cs, sn] }[dir];
    if (!vec) return;
    const dx = vec[0] || 0;
    const dz = vec[1] || 0;
    student.x = Math.min(21, Math.max(-21, student.x + dx * step));
    student.z = Math.min(21.5, Math.max(-3.2, student.z + dz * step));
    student.rot = Math.atan2(dx, dz);

    const entry = room3D.studentEntries.get(student.id);
    if (entry) {
      entry.targetX = student.x;
      entry.targetZ = student.z;
      entry.targetRot = student.rot;
      entry.group.rotation.y = student.rot;
    }

    clearTimeout(moveSaveTimer);
    moveSaveTimer = setTimeout(() => patchStudentTransform(student), 900);
  }

  window.addEventListener('keydown', (e) => {
    if (loginScreen && !loginScreen.classList.contains('hidden')) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const dir = DIR_KEYS[e.key];
    if (!dir || !getLoggedInStudent() || !classroomView || classroomView.classList.contains('hidden')) return;
    e.preventDefault();
    heldDirs.add(dir);
  });
  window.addEventListener('keyup', (e) => { const d = DIR_KEYS[e.key]; if (d) heldDirs.delete(d); });
  window.addEventListener('blur', () => heldDirs.clear());

  let holdTimer = null;
  function stopHold() {
    clearInterval(holdTimer);
    holdTimer = null;
  }
  if (classroomDpad) {
    classroomDpad.querySelectorAll('.dpad-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        heldDirs.add(btn.dataset.dir);
      });
      const release = () => heldDirs.delete(btn.dataset.dir);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, release));
    });
  }
  // ===== 교사 전체화면: 교실만 크게 (채팅은 켜고 끌 수 있음) =====
  const fsBtn = document.getElementById('fsBtn');
  const fsChatBtn = document.getElementById('fsChatBtn');
  function setFsRoom(on) {
    document.body.classList.toggle('fs-room', on);
    if (!on) document.body.classList.remove('fs-chat');
    fsBtn?.classList.toggle('hidden', !(currentSession?.role === 'teacher') || on);
    fsChatBtn?.classList.toggle('hidden', !on);
    if (fsBtn) fsBtn.querySelector('#fsBtnText').textContent = '전체화면';
    if (fsChatBtn) fsChatBtn.querySelector('#fsChatText').textContent = '채팅 켜기';
    const closeBtn = document.getElementById('fsCloseBtn');
    if (on && !closeBtn) {
      const b = document.createElement('button');
      b.type = 'button'; b.id = 'fsCloseBtn'; b.className = 'fs-btn';
      b.innerHTML = '<span>✕ 나가기</span>';
      b.addEventListener('click', () => exitFsRoom());
      document.querySelector('.classroom-stage-wrap')?.appendChild(b);
    }
    if (!on) document.getElementById('fsCloseBtn')?.remove();
    setTimeout(resizeAll3D, 60);
    setTimeout(resizeAll3D, 400);
  }
  function enterFsRoom() {
    if (currentSession?.role !== 'teacher') return;
    setFsRoom(true);
    const el = document.documentElement;
    try { (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); } catch (e) { /* 아이폰 등은 화면 덮기 방식만 사용 */ }
  }
  function exitFsRoom() {
    setFsRoom(false);
    try { if (document.fullscreenElement) document.exitFullscreen?.(); else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.(); } catch (e) { /* ignore */ }
  }
  fsBtn?.addEventListener('click', enterFsRoom);
  fsChatBtn?.addEventListener('click', () => {
    const on = document.body.classList.toggle('fs-chat');
    fsChatBtn.querySelector('#fsChatText').textContent = on ? '채팅 끄기' : '채팅 켜기';
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('fs-room')) setFsRoom(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('fs-room')) exitFsRoom(); });

  // ===== 춤 / 점프: 내 화면에서 바로 재생 + 내 문서에 신호를 남겨 친구 화면에도 보이게 =====
  const emoteSeen = new Map();
  function playEmoteFor(studentId, kind) {
    const entry = room3D.studentEntries.get(studentId);
    const rig = entry?.group?.userData?.rig;
    return rig?.playEmote ? rig.playEmote(kind) : 0;
  }
  let emoteCooling = false;
  async function sendEmote(kind) {
    const me = getLoggedInStudent();
    if (!me || emoteCooling) return;
    const dur = playEmoteFor(me.id, kind);
    if (!dur) return;
    emoteCooling = true;
    const btns = [document.getElementById('danceBtn'), document.getElementById('jumpBtn')];
    btns.forEach((b) => { if (b) b.disabled = true; });
    setTimeout(() => { emoteCooling = false; btns.forEach((b) => { if (b) b.disabled = false; }); }, Math.max(2000, dur * 1000 + 300));
    try {
      const at = Math.max(Date.now(), Number(me.emoteAt || 0) + 1600);
      me.emote = kind; me.emoteAt = at;
      emoteSeen.set(me.id, at);
      await updateDoc(doc(studentsColRef, me.id), { emote: kind, emoteAt: at });
    } catch (err) {
      console.warn('동작 신호 보내기 실패:', err);
    }
  }
  document.getElementById('danceBtn')?.addEventListener('click', () => sendEmote('dance'));
  document.getElementById('jumpBtn')?.addEventListener('click', () => sendEmote('jump'));
  // 친구가 보낸 동작 신호 받기 (처음 불러올 때와 오래된 신호는 무시)
  function handleEmoteSignals() {
    const meId = currentSession?.role === 'student' ? currentSession.studentId : null;
    students.forEach((stu) => {
      const at = Number(stu.emoteAt || 0);
      if (!at || emoteSeen.get(stu.id) === at) return;
      const first = !emoteSeen.has(stu.id);
      emoteSeen.set(stu.id, at);
      if (first || stu.id === meId) return;
      if (Math.abs(Date.now() - at) > 15000) return;
      if (stu.emote === 'dance' || stu.emote === 'jump') playEmoteFor(stu.id, stu.emote);
    });
  }
  window.__handleEmoteSignals = handleEmoteSignals;

  window.addEventListener('pointerup', stopHold);
  window.addEventListener('pointercancel', stopHold);

  function initStudio3D() {
    if (studio3D.initialized || !studio3dCanvasWrap || !window.THREE) return;

    try {
      const THREE = window.THREE;
      const width = studio3dCanvasWrap.clientWidth || 330;
      const height = studio3dCanvasWrap.clientHeight || 330;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#1E293B');

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 1.9, 7.8);
      camera.lookAt(0, 1.3, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      studio3dCanvasWrap.innerHTML = '';
      studio3dCanvasWrap.appendChild(renderer.domElement);

      scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.85));
      const light = new THREE.DirectionalLight(0xfffaf0, 1.65);
      light.position.set(3, 6, 4);
      scene.add(light);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.25, 0.14, 48),
        new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4, metalness: 0.3 })
      );
      pad.position.y = -0.07;
      scene.add(pad);

      const padRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.03, 10, 48),
        new THREE.MeshBasicMaterial({ color: '#F59E0B' })
      );
      padRing.rotation.x = Math.PI / 2;
      padRing.position.y = 0.01;
      scene.add(padRing);

      studio3D.scene = scene;
      studio3D.camera = camera;
      studio3D.renderer = renderer;
      studio3D.initialized = true;

      const startTime = performance.now();
      function animateStudio(now) {
        requestAnimationFrame(animateStudio);
        if (studioView && !studioView.classList.contains('hidden') && studio3D.renderer) {
          const sec = ((now || performance.now()) - startTime) * 0.001;
          if (studio3D.avatarGroup) {
            studio3D.avatarGroup.rotation.y += 0.012;
          }
          animateAvatarEffects(studio3D.effects, sec);
          tickWingVfx();
          studio3D.renderer.render(studio3D.scene, studio3D.camera);
        }
      }
      requestAnimationFrame(animateStudio);
    } catch (err) {
      console.error('3D 스튜디오 초기화 오류:', err);
    }
  }

  // 상점 미리보기: 아바타에 입히지 않고, 아이템 3D 모양만 천천히 돌려서 보여줌
  function renderStudentStudio() {
    const student = getLoggedInStudent();
    if (!student) return;

    initStudio3D();
    resizeRenderer(studio3D, studio3dCanvasWrap, 330, 330);

    const isShopMode = currentStudioMode === 'shop';
    if (studioPanelTitle) {
      const titleImg = studioPanelTitle.querySelector('img');
      if (titleImg) {
        titleImg.dataset.ti = isShopMode ? 'ptitle-talentshop' : 'ptitle-mywardrobe';
        titleImg.src = themedImg(titleImg.dataset.ti);
        titleImg.alt = isShopMode ? 'Talent Shop' : 'My Wardrobe';
      }
    }
    wardrobeSectionGroup?.classList.toggle('hidden', isShopMode);
    shopSectionGroup?.classList.toggle('hidden', !isShopMode);

    const activeAvatar = getEffectiveAvatar(student);
    const genderLabel = student.gender === 'female' ? '여' : '남';
    if (studioStudentLabel) studioStudentLabel.textContent = `${student.name} (${genderLabel})`;
    if (studentCoinDisplay) studentCoinDisplay.textContent = `${student.coins} 코인`;
    if (previewStudentName) previewStudentName.textContent = `${student.name}의 3D 아바타`;

    if (previewBanner && previewBannerText) {
      if (previewItem && !previewItem.comingSoon) {
        previewBanner.classList.remove('hidden');
        previewBannerText.textContent = `미리보기 중: ${previewItem.name} (${previewItem.price} 코인)`;
      } else {
        previewBanner.classList.add('hidden');
      }
    }

    studio3D.effects = [];
    if (studio3D.initialized) {
      if (studio3D.avatarGroup) {
        studio3D.scene.remove(studio3D.avatarGroup);
        disposeGroup(studio3D.avatarGroup);
      }
      const nextGroup = buildRoblox3DCharacter(isGmName(student?.name) ? { ...activeAvatar, _gm: true, _gmKey: gmKeyOf(student?.name) } : activeAvatar, studio3D.effects);
      if (nextGroup) {
        studio3D.scene.add(nextGroup);
        studio3D.avatarGroup = nextGroup;
      }
    }

    const equippedNames = ['outfit', 'shoes', 'wings', 'charSkin']
      .map((slot) => {
        const id = activeAvatar[slot];
        if (!id) return null;
        const found = CLOTHES_CATALOG.find((c) => c.id === id && !c.comingSoon);
        if (!found) return null;
        return previewItem?.id === found.id ? `${found.name} (미리보기)` : found.name;
      })
      .filter(Boolean);
    if (equippedSummary) {
      equippedSummary.textContent = `착용 중: ${equippedNames.join(' · ') || '기본 모습'}`;
    }

    if (!isShopMode) {
      if (hairOptionsEl) {
        hairOptionsEl.innerHTML = '';
        HAIR_OPTIONS.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `chip-btn ${student.avatar.hair === opt.id ? 'selected' : ''}`;
          btn.textContent = opt.label;
          btn.addEventListener('click', async () => {
            previewItem = null;
            student.avatar.hair = opt.id;
            student.gender = opt.gender;
            renderStudentStudio();
            if (saveStatusText) saveStatusText.textContent = '저장 중...';
            await saveStudentDoc(student);
            if (saveStatusText) saveStatusText.textContent = '저장되었습니다';
          });
          hairOptionsEl.appendChild(btn);
        });
      }

      if (hairColorOptionsEl) {
        hairColorOptionsEl.innerHTML = '';
        HAIR_COLOR_OPTIONS.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `chip-btn ${student.avatar.hairColor === opt.id ? 'selected' : ''}`;
          btn.innerHTML = `<span class="swatch" style="background:${opt.color}"></span>${opt.label}`;
          btn.addEventListener('click', async () => {
            previewItem = null;
            student.avatar.hairColor = opt.id;
            renderStudentStudio();
            if (saveStatusText) saveStatusText.textContent = '저장 중...';
            await saveStudentDoc(student);
            if (saveStatusText) saveStatusText.textContent = '염색이 저장되었습니다';
          });
          hairColorOptionsEl.appendChild(btn);
        });
      }

      if (skinOptionsEl) {
        skinOptionsEl.innerHTML = '';
        SKIN_OPTIONS.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `chip-btn ${student.avatar.skin === opt.id ? 'selected' : ''}`;
          btn.innerHTML = `<span class="swatch" style="background:${opt.color}"></span>${opt.label}`;
          btn.addEventListener('click', async () => {
            previewItem = null;
            student.avatar.skin = opt.id;
            renderStudentStudio();
            if (saveStatusText) saveStatusText.textContent = '저장 중...';
            await saveStudentDoc(student);
            if (saveStatusText) saveStatusText.textContent = '저장되었습니다';
          });
          skinOptionsEl.appendChild(btn);
        });
      }

      if (wardrobeOptionsEl) {
        wardrobeOptionsEl.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.className = 'wardrobe-category-wrap';

        const tabRow = document.createElement('div');
        tabRow.className = 'shop-tabs';
        if (currentWardrobeCategory === 'skin') currentWardrobeCategory = 'all';
        ITEM_CATEGORIES.filter((cat) => cat.id !== 'skin').forEach((cat) => {
          const tab = document.createElement('button');
          tab.type = 'button';
          tab.className = `shop-tab-btn ${currentWardrobeCategory === cat.id ? 'active' : ''}`;
          tab.textContent = cat.label;
          tab.addEventListener('click', () => {
            currentWardrobeCategory = cat.id;
            renderStudentStudio();
          });
          tabRow.appendChild(tab);
        });
        wrap.appendChild(tabRow);

        const removableSlots = AVATAR_SLOTS;
        const change = async (slot, id) => {
          previewItem = null;
          student.avatar[slot] = id;
          renderStudentStudio();
          if (saveStatusText) saveStatusText.textContent = '저장 중...';
          await saveStudentDoc(student);
          if (saveStatusText) saveStatusText.textContent = id ? '저장되었습니다' : '해제되었습니다';
        };
        const findItem = (id) => CLOTHES_CATALOG.find((i) => i.id === id && !i.comingSoon);

        // 장착 창
        const equip = document.createElement('div');
        equip.className = 'equip-grid';
        const slots = { outfit: '👕', shoes: '👟', wings: '🪽', charSkin: '★' };
        Object.entries(slots).forEach(([slot, emptyIcon]) => {
          const item = findItem(student.avatar[slot]);
          const cell = document.createElement('button');
          cell.type = 'button';
          cell.className = `equip-slot ${item ? 'filled' : ''}`;
          cell.innerHTML = `<small>${SLOT_LABELS[slot] || slot}</small>
            <span class="inv-art">${item ? renderShopItemSVG(item) : emptyIcon}</span>
            <b>${item ? item.name : '비어 있음'}</b>
            ${item && removableSlots.includes(slot) ? '<i>✕</i>' : ''}`;
          cell.addEventListener('click', () => {
            if (!item) return;
            if (removableSlots.includes(slot)) return change(slot, '');
            currentWardrobeCategory = item.category;
            renderStudentStudio();
          });
          equip.appendChild(cell);
        });
        wrap.insertBefore(equip, tabRow);

        // 가방 (보유 아이템)
        const owned = CLOTHES_CATALOG.filter((item) => !item.comingSoon
          && item.category !== 'skin' // 스킨은 아래 '내 스킨' 칸에서 따로
          && student.ownedClothes.includes(item.id)
          && itemFitsGender(item, student.gender)
          && (currentWardrobeCategory === 'all' || item.category === currentWardrobeCategory));
        const bag = document.createElement('div');
        bag.className = 'inv-grid';
        owned.forEach((item) => {
          const on = student.avatar[item.slot] === item.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `inv-item ${on ? 'equipped' : ''}`;
          btn.innerHTML = `<span class="inv-art">${renderShopItemSVG(item)}</span><b>${item.name}</b>${on ? '<i>착용 중</i>' : ''}`;
          btn.addEventListener('click', () => change(item.slot, on && removableSlots.includes(item.slot) ? '' : item.id));
          bag.appendChild(btn);
        });
        if (!owned.length) bag.textContent = '이 카테고리에 아직 아이템이 없어요. 상점에서 구매해 보세요.';
        wrap.appendChild(bag);
        wardrobeOptionsEl.appendChild(wrap);

        // 내 스킨: 산 캐릭터 스킨만 따로 모아 보고 바로 입고 벗기
        const skinHost = document.getElementById('mySkins');
        if (skinHost) {
          skinHost.innerHTML = '<div class="section-title-row"><h3>내 스킨</h3><span class="hint-inline">산 캐릭터 스킨을 입고 벗어요</span></div>';
          const mine = CLOTHES_CATALOG.filter((i) => i.category === 'skin' && student.ownedClothes.includes(i.id) && itemFitsGender(i, student.gender));
          const grid = document.createElement('div');
          grid.className = 'my-skin-grid';
          mine.forEach((item) => {
            const on = student.avatar.charSkin === item.id;
            const sk = SKIN_MODELS[item.id] || {};
            const card = document.createElement('div');
            card.className = `my-skin-card${on ? ' on' : ''}`;
            card.innerHTML = `<div class="ms-art"><img src="./thumbs/${item.id}.jpg?v=224" alt="${item.name}" loading="lazy" /></div>
              <div class="ms-season">${item.season ? `${item.season} 한정판` : '시즌 한정'}</div>
              <div class="ms-name">${item.name}</div>
              <div class="ms-acts"><span>${sk.danceLabel || ''}</span><span>${sk.jumpLabel || ''}</span></div>`;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = on ? 'ms-btn off' : 'ms-btn';
            btn.textContent = on ? '벗기' : '입기';
            btn.addEventListener('click', () => change('charSkin', on ? '' : item.id));
            card.appendChild(btn);
            grid.appendChild(card);
          });
          if (!mine.length) {
            const p = document.createElement('p');
            p.className = 'my-skin-empty';
            p.textContent = '아직 스킨이 없어요. 달란트 상점의 시즌 한정 스킨에서 만나 보세요.';
            skinHost.appendChild(p);
          } else skinHost.appendChild(grid);
        }
      }
    }

    if (isShopMode) {
      if (shopCategoryTabs) {
        shopCategoryTabs.innerHTML = '';
        ITEM_CATEGORIES.filter((cat) => cat.id !== 'skin').forEach((cat) => {
          const tab = document.createElement('button');
          tab.type = 'button';
          tab.className = `shop-tab-btn ${currentShopCategory === cat.id ? 'active' : ''}`;
          tab.textContent = cat.label;
          tab.addEventListener('click', () => {
            currentShopCategory = cat.id;
            renderStudentStudio();
          });
          shopCategoryTabs.appendChild(tab);
        });
      }

      if (shopItemGrid) {
        shopItemGrid.innerHTML = '';
        const filteredItems = CLOTHES_CATALOG.filter((item) => {
          if (item.limited) return false; // 시즌 한정은 아래 별도 창에서 판매
          if (!itemFitsGender(item, student.gender)) return false;
          if (!item.comingSoon && item.price <= 0) return false;
          if (currentShopCategory === 'all') return true;
          return item.category === currentShopCategory;
        });
        const seasonItems = CLOTHES_CATALOG.filter((item) => item.limited && itemFitsGender(item, student.gender));
        const seasonEl = document.getElementById('seasonShop');
        const seasonEnd = SEASON_LIMITED_END ? new Date(SEASON_LIMITED_END).getTime() : 0;
        const seasonOver = Boolean(seasonEnd) && Date.now() >= seasonEnd;
        let seasonGrid = null;
        if (seasonEl) {
          seasonEl.innerHTML = '';
          seasonEl.classList.toggle('hidden', !seasonItems.length);
          if (seasonItems.length) {
            let left = '';
            if (seasonEnd && !seasonOver) {
              const ms = seasonEnd - Date.now();
              left = `<span class="season-left">남은 기간: ${Math.floor(ms / 86400000)}일 ${Math.floor(ms % 86400000 / 3600000)}시간</span>`;
            } else if (seasonOver) left = '<span class="season-left">판매 종료</span>';
            seasonEl.innerHTML = `<div class="season-head"><div><h3>${SNOWFLAKE_SVG}시즌 한정 스킨 (SEASON LIMITED)${SNOWFLAKE_SVG}</h3><p>시즌이 끝나면 더 이상 살 수 없는 특별한 스킨이에요. 산 스킨은 계속 입을 수 있어요.</p></div>${left}</div><div class="season-grid"></div>`;
            seasonGrid = seasonEl.querySelector('.season-grid');
          }
        }

        [...filteredItems, ...seasonItems].forEach((item) => {
          if (item.comingSoon) {
            const card = document.createElement('div');
            card.className = 'shop-item-card coming-soon-card';
            card.innerHTML = `
              <div>
                <span class="coming-soon-badge">SEASON LIMITED</span>
                <div class="coming-soon-title">COMING SOON</div>
                <div class="coming-soon-sub">NEW SEASON ITEM</div>
              </div>
              <button type="button" class="buy-btn owned" disabled>COMING SOON</button>
            `;
            shopItemGrid.appendChild(card);
            return;
          }

          const alreadyOwned = student.ownedClothes.includes(item.id);
          const canAfford = student.coins >= item.price;
          const isPreviewing = previewItem?.id === item.id;

          const card = document.createElement('div');
          card.className = `shop-item-card ${item.price >= 3000 ? 'legendary' : ''} ${isPreviewing ? 'previewing' : ''}`;
          const slotLabel = SLOT_LABELS[item.slot] || '악세사리';
          const effectTag = '';
          if (item.limited) {
            const sk = SKIN_MODELS[item.id] || {};
            card.className = `season-card ${isPreviewing ? 'previewing' : ''}`;
            card.innerHTML = `
              <div class="season-ribbon">${item.season ? `${item.season} 한정판` : '시즌 한정'}</div>
              <div class="season-art"><img src="./thumbs/${item.id}.jpg?v=224" alt="${item.name}" loading="lazy" /></div>
              <div class="season-name">${item.name}</div>
              <div class="season-acts"><span>${sk.danceLabel || ''}</span><span>${sk.jumpLabel || ''}</span></div>
              <div class="season-price">${coinImg('xs')}${item.price} 코인 · 캐릭터 스킨 · ${item.gender === 'female' ? '여자' : '남자'} 전용${isPreviewing ? ' · 미리보기' : ''}</div>
            `;
          } else card.innerHTML = `
            <div class="shop-item-top">
              <span class="cloth-art-box">${renderShopItemSVG(item)}</span>
              <div>
                <div class="shop-item-title">${item.name}${item.limited ? ' <span class="limited-badge">시즌 한정</span>' : ''}</div>
                <div class="shop-item-meta">${coinImg('xs')}${item.price} 코인 · ${slotLabel}${effectTag}${isPreviewing ? ' · 미리보기' : ''}</div>
              </div>
            </div>
          `;

          card.addEventListener('click', async (e) => {
            if (e.target.closest('button')) return;
            if (alreadyOwned) {
              previewItem = null;
              student.avatar[item.slot] = item.id;
              renderStudentStudio();
              if (saveStatusText) saveStatusText.textContent = '저장 중...';
              await saveStudentDoc(student);
              if (saveStatusText) saveStatusText.textContent = `'${item.name}' 착용 완료`;
            } else {
              previewItem = isPreviewing ? null : item;
              if (saveStatusText) {
                saveStatusText.textContent = previewItem ? `'${item.name}' 미리보기 중` : '미리보기 해제';
              }
              renderStudentStudio();
            }
          });

          const buyBtn = document.createElement('button');
          buyBtn.type = 'button';
          if (alreadyOwned) {
            buyBtn.className = 'buy-btn owned';
            buyBtn.textContent = '보유 중 (클릭 시 착용)';
            buyBtn.disabled = true;
          } else {
            buyBtn.className = 'buy-btn';
            if (item.limited && seasonOver) { buyBtn.textContent = '판매가 끝났어요'; buyBtn.disabled = true; }
            else if (canAfford) buyBtn.innerHTML = `구매하기 (${coinImg('xs')}${item.price} 코인)`;
            else buyBtn.textContent = `코인 부족 (${item.price} 필요)`;
            buyBtn.disabled = !canAfford || Boolean(item.limited && seasonOver);
            buyBtn.addEventListener('click', async (e) => {
              e.stopPropagation();
              buyBtn.disabled = true;
              let dbg = '';
              try {
                const ref = doc(studentsColRef, student.id);
                await runTransaction(db, async (tx) => {
                  const d = (await tx.get(ref)).data();
                  if (!d || d.coins < item.price || (d.ownedClothes || []).includes(item.id)) {
                    throw new Error(d && d.coins < item.price ? `코인이 부족합니다. (${d.coins} / ${item.price})` : '구매할 수 없습니다.');
                  }
                  // 예전 아이템 값(shoes-basic 등)이 남아 있어도 규칙에 걸리지 않게 새 슬롯만 정리해서 보냄
                  const g = String(d.avatar?.hair || '').includes('female') ? 'female' : 'male';
                  // 서버 규칙: 입고 있는 옷은 '내가 산 것'이어야 함 → 안 산 아이템(교사가 넣어준 값 등)이 입혀져 있으면 비워서 보냄
                  const ownedNow = new Set([...(d.ownedClothes || []), item.id]);
                  const keepOwned = (v, cat) => {
                    const s = cleanSlot(v, cat, g);
                    return s && (ownedNow.has(s) || /^outfit_default_/.test(s)) ? s : '';
                  };
                  const avatar = {
                    skin: d.avatar?.skin || 'cream',
                    hair: d.avatar?.hair || (g === 'female' ? 'long-female' : 'short-male'),
                    hairColor: d.avatar?.hairColor || 'black',
                    outfit: keepOwned(d.avatar?.outfit, 'outfit'),
                    shoes: keepOwned(d.avatar?.shoes, 'shoes'),
                    wings: keepOwned(d.avatar?.wings, 'wings'),
                    charSkin: keepOwned(d.avatar?.charSkin, 'skin'),
                    [item.slot]: item.id
                  };
                  dbg = `\n\n[진단] 문서ID=${student.id === auth.currentUser?.uid ? '내 계정과 같음' : '내 계정과 다름!'}`
                    + ` / 아이템=${item.id}(${item.slot}, ${item.price})`
                    + ` / 코인 ${d.coins} (${typeof d.coins}) → ${d.coins - item.price}`
                    + ` / 보유 ${(d.ownedClothes || []).length}개${Array.isArray(d.ownedClothes) ? '' : ' (목록 아님!)'}`
                    + ` / 입는옷 ${JSON.stringify([avatar.outfit, avatar.shoes, avatar.wings, avatar.charSkin])}`
                    + ` / 원래 필드 ${Object.keys(d).join(',')}`;
                  tx.update(ref, {
                    coins: d.coins - item.price,
                    ownedClothes: [...(d.ownedClothes || []), item.id],
                    avatar
                  });
                });
                previewItem = null;
                if (saveStatusText) saveStatusText.textContent = `'${item.name}' 구매 및 착용 완료`;
              } catch (err) {
                alert(`구매 실패: ${err.message}${dbg}`);
                buyBtn.disabled = false;
              }
            });
          }

          card.appendChild(buyBtn);
          (item.limited ? seasonGrid : shopItemGrid)?.appendChild(card);
        });
      }
    }
  }

  resetPreviewBtn?.addEventListener('click', () => {
    previewItem = null;
    if (saveStatusText) saveStatusText.textContent = '미리보기 해제';
    renderStudentStudio();
  });

  function enterApp(initialTab) {
    if (loginScreen) loginScreen.classList.add('hidden');
    if (mainApp) mainApp.classList.remove('hidden');

    if (currentSession.role === 'teacher') {
      previewItem = null;
      if (sessionBadge) sessionBadge.textContent = 'TEACHER MODE';
      wardrobeTabBtn?.classList.add('hidden');
      shopTabBtn?.classList.add('hidden');
      document.getElementById('quizTabBtn')?.classList.add('hidden');
      document.getElementById('friendsTabBtn')?.classList.add('hidden');
      document.getElementById('hallTabBtn')?.classList.remove('hidden');
      document.getElementById('titleTabBtn')?.classList.remove('hidden');
      document.getElementById('wordTabBtn')?.classList.remove('hidden');
      teacherTabBtn?.classList.remove('hidden');
      changePwBtn?.classList.add('hidden');
      syncClassNameUI();
      switchTab(initialTab === 'wardrobe' || initialTab === 'shop' ? 'classroom' : initialTab);
    } else {
      const stu = getLoggedInStudent();
      if (sessionBadge) sessionBadge.textContent = `STUDENT · ${stu?.name || ''}`;
      wardrobeTabBtn?.classList.remove('hidden');
      shopTabBtn?.classList.remove('hidden');
      document.getElementById('quizTabBtn')?.classList.remove('hidden');
      document.getElementById('friendsTabBtn')?.classList.remove('hidden');
      document.getElementById('hallTabBtn')?.classList.remove('hidden');
      document.getElementById('titleTabBtn')?.classList.remove('hidden');
      document.getElementById('wordTabBtn')?.classList.remove('hidden');
      teacherTabBtn?.classList.add('hidden');
      changePwBtn?.classList.remove('hidden');
      if (stu && isGmName(stu.name)) room3D.pendingGmSummons.set(stu.id, Date.now());
      else if (stu && hasMonthlyTitle(stu.id)) room3D.pendingMonthlyFx.set(stu.id, Date.now());
      recordDailyLogin(currentSession.studentId);
      syncClassNameUI();
      startPresenceHeartbeat(currentSession.studentId);
      if (stu?.name) showShalomToast(stu.name);
      switchTab(initialTab === 'teacher' ? 'classroom' : initialTab);
    }
  }


  // ===== 미니게임: 성경 퀴즈 (한 문제 20코인, 하루 최대 100코인) =====
  // 첫 번째 보기가 정답이다 (게임을 시작할 때 보기 순서를 섞는다)
  const QUIZ_RAW = [
    ['하나님이 일을 마치시고 쉬신 날은 몇째 날인가요?', '일곱째 날', '첫째 날', '셋째 날', '여섯째 날'],
    ['창세기 1장 1절 "태초에 하나님이 ○○을 창조하시니라"의 ○○은?', '천지', '사람', '빛', '바다'],
    ['하나님이 사람을 만드실 때 사용하신 것은?', '흙', '물', '돌', '불'],
    ['아담과 하와가 살던 동산의 이름은?', '에덴 동산', '겟세마네 동산', '갈멜 동산', '시온 동산'],
    ['하나님이 먹지 말라고 하신 열매가 열리는 나무는?', '선악을 알게 하는 나무', '올리브나무', '종려나무', '뽕나무'],
    ['가인과 아벨의 부모님은 누구인가요?', '아담과 하와', '아브라함과 사라', '이삭과 리브가', '노아와 그의 아내'],
    ['노아가 하나님 말씀대로 만든 큰 배는?', '방주', '뗏목', '돛단배', '통통배'],
    ['방주에 탄 노아의 가족은 모두 몇 명인가요?', '8명', '4명', '12명', '2명'],
    ['홍수 때 비가 내린 기간은?', '40일 낮밤', '7일', '100일', '3일'],
    ['홍수가 끝나가는 것을 알려 주려고 올리브 잎을 물고 온 새는?', '비둘기', '까마귀', '독수리', '참새'],
    ['홍수가 끝난 뒤 하나님이 약속의 표로 보여주신 것은?', '무지개', '별', '구름', '번개'],
    ['사람들이 하늘에 닿으려고 쌓다가 멈춘 탑은?', '바벨탑', '에펠탑', '다윗탑', '느보탑'],
    ['하나님이 아브람에게 지어 주신 새 이름은?', '아브라함', '이스라엘', '베드로', '바울'],
    ['아브라함이 하나님께 약속받은 자손은 무엇만큼 많다고 했나요?', '하늘의 별과 바닷가의 모래', '나뭇잎', '빗방울', '들꽃'],
    ['아브라함과 사라가 늙어서 낳은 약속의 아들은?', '이삭', '이스마엘', '야곱', '에서'],
    ['이삭이 태어났을 때 아브라함의 나이는?', '100세', '30세', '50세', '70세'],
    ['아브라함이 이삭을 바치려 할 때 하나님이 준비하신 제물은?', '숫양', '소', '비둘기', '염소'],
    ['이삭의 아내 이름은?', '리브가', '라헬', '레아', '사라'],
    ['배고플 때 팥죽 한 그릇에 장자의 명분을 판 사람은?', '에서', '야곱', '이삭', '요셉'],
    ['야곱이 돌베개를 베고 자다가 꿈에서 본 것은?', '하늘에 닿은 사다리', '불붙은 떨기나무', '무지개', '큰 물고기'],
    ['야곱의 새 이름은?', '이스라엘', '아브라함', '시몬', '요셉'],
    ['야곱의 아들은 모두 몇 명인가요?', '12명', '7명', '10명', '70명'],
    ['야곱이 특별히 사랑해서 채색옷을 지어 준 아들은?', '요셉', '르우벤', '유다', '베냐민'],
    ['요셉이 형들에게 팔려 간 나라는?', '이집트(애굽)', '바벨론', '앗수르', '로마'],
    ['요셉이 꿈을 풀어 주고 총리가 된 나라의 왕을 부르는 이름은?', '바로', '다윗', '솔로몬', '느부갓네살'],
    ['갈대상자에 담겨 나일강에 띄워졌다가 공주에게 발견된 아기는?', '모세', '요셉', '사무엘', '다윗'],
    ['모세가 하나님을 만난 불이 붙었는데도 타지 않던 것은?', '떨기나무', '감람나무', '종려나무', '성전'],
    ['모세의 형으로 함께 일한 사람은?', '아론', '여호수아', '갈렙', '레위'],
    ['모세의 누나 이름은?', '미리암', '드보라', '한나', '룻'],
    ['하나님이 이집트에 내리신 재앙은 모두 몇 가지인가요?', '10가지', '7가지', '12가지', '3가지'],
    ['이스라엘 백성이 이집트를 떠나 마른 땅처럼 건넌 바다는?', '홍해', '갈릴리 바다', '지중해', '사해'],
    ['광야에서 이스라엘 백성이 아침마다 하늘에서 받아 먹은 음식은?', '만나', '오병이어', '무교병', '포도'],
    ['광야에서 밤에 이스라엘 백성을 인도한 것은?', '불기둥', '별', '달', '천사'],
    ['이스라엘 백성이 광야에서 지낸 기간은?', '40년', '4년', '400년', '14년'],
    ['모세가 시내산에서 하나님께 받은 것은?', '십계명', '방주 설계도', '금송아지', '왕관'],
    ['다음 중 십계명에 있는 말씀은?', '도둑질하지 말라', '거짓말해도 괜찮다', '이웃을 미워하라', '쉬지 말고 일하라'],
    ['십계명이 새겨진 것은?', '돌판', '나무판', '양피지', '금판'],
    ['모세가 산에 있을 때 백성들이 만든 우상은?', '금송아지', '금사자', '은말', '청동 독수리'],
    ['모세의 뒤를 이어 이스라엘을 이끌고 가나안에 들어간 지도자는?', '여호수아', '갈렙', '아론', '다윗'],
    ['이스라엘 백성이 요단강을 건너 들어간 땅은?', '가나안', '이집트', '바벨론', '로마'],
    ['일곱째 날 이스라엘 백성이 여리고 성을 몇 바퀴 돌았나요?', '7바퀴', '1바퀴', '12바퀴', '40바퀴'],
    ['정탐꾼을 숨겨 주어 여리고 성에서 구원받은 여인은?', '라합', '룻', '드보라', '한나'],
    ['이스라엘을 이끈 여자 사사로 유명한 사람은?', '드보라', '룻', '한나', '에스더'],
    ['기드온이 하나님의 뜻을 확인하려고 밤새 밖에 놓아둔 것은?', '양털', '물맷돌', '나팔', '등불'],
    ['기드온과 함께 싸운 용사는 모두 몇 명이었나요?', '300명', '30명', '100명', '3000명'],
    ['기드온의 용사들이 손에 든 것은?', '나팔과 항아리 속 횃불', '칼과 방패', '활과 화살', '물맷돌'],
    ['엄청난 힘의 비밀이 긴 머리카락에 있었던 사람은?', '삼손', '기드온', '엘리야', '다니엘'],
    ['삼손의 힘의 비밀을 알아내려고 한 여인은?', '들릴라', '룻', '라합', '한나'],
    ['이삭을 줍다가 보아스를 만난 여인은?', '룻', '한나', '라합', '드보라'],
    ['룻의 시어머니 이름은?', '나오미', '한나', '사라', '엘리사벳'],
    ['오랫동안 기도해서 아들 사무엘을 얻은 여인은?', '한나', '룻', '미리암', '에스더'],
    ['밤에 소년 사무엘을 부르신 분은?', '하나님', '엘리 제사장', '사울 왕', '천사 가브리엘'],
    ['사무엘이 처음에 자기를 부르는 줄 알고 달려간 사람은?', '엘리 제사장', '한나', '사울', '다윗'],
    ['이스라엘의 첫 번째 왕은?', '사울', '다윗', '솔로몬', '아합'],
    ['사무엘이 기름을 부을 때 다윗은 무엇을 하고 있었나요?', '양을 치고 있었어요', '칼 싸움을 하고 있었어요', '성을 쌓고 있었어요', '왕궁에서 잔치를 하고 있었어요'],
    ['다윗이 연주한 악기는?', '수금(하프)', '피아노', '트럼펫', '바이올린'],
    ['물맷돌로 골리앗을 물리친 소년은?', '다윗', '사울', '요나단', '삼손'],
    ['다윗이 골리앗과 싸울 때 가지고 나간 것은?', '물매와 돌', '칼', '창', '활'],
    ['다윗과 가장 친했던 사울 왕의 아들은?', '요나단', '압살롬', '요압', '아브넬'],
    ['다윗이 사울 왕을 피해 숨었던 곳은?', '동굴', '성', '배', '탑'],
    ['"여호와는 나의 ○○○시니 내게 부족함이 없으리로다"(시편 23편)에서 ○○○은?', '목자', '왕', '친구', '선생님'],
    ['다윗이 많이 쓴 성경 책은?', '시편', '잠언', '전도서', '욥기'],
    ['솔로몬이 하나님께 구한 것은?', '지혜', '부자가 되는 것', '오래 사는 것', '전쟁에서 이기는 것'],
    ['솔로몬이 예루살렘에 지은 건물은?', '성전', '바벨탑', '방주', '피라미드'],
    ['솔로몬이 많이 쓴 성경 책은?', '잠언', '시편', '이사야', '욥기'],
    ['엘리야가 갈멜산에서 기도하자 하늘에서 내려온 것은?', '불', '눈', '물고기', '메추라기'],
    ['엘리야에게 까마귀가 가져다준 것은?', '떡과 고기', '금', '편지', '포도'],
    ['엘리야는 어떻게 하늘로 올라갔나요?', '불말과 불수레를 타고 회오리바람 속으로', '구름을 타고', '사다리를 타고', '큰 새를 타고'],
    ['엘리야의 뒤를 이은 선지자는?', '엘리사', '이사야', '예레미야', '아모스'],
    ['나아만 장군이 병이 낫기 위해 요단강에 몸을 담근 횟수는?', '7번', '3번', '10번', '1번'],
    ['성벽이 무너진 예루살렘에서 성벽을 다시 쌓도록 이끈 사람은?', '느헤미야', '에스라', '다니엘', '욥'],
    ['왕비가 되어 자기 민족을 구한 여인은?', '에스더', '마리아', '사라', '리브가'],
    ['에스더를 키워 준 사촌 오빠는?', '모르드개', '하만', '아하수에로', '다니엘'],
    ['에스더의 민족을 없애려고 한 악한 신하는?', '하만', '모르드개', '느헤미야', '바로'],
    ['큰 고난 속에서도 하나님을 믿은 사람은?', '욥', '요나', '아합', '사울'],
    ['"임마누엘"은 무슨 뜻일까요?', '하나님이 우리와 함께 계시다', '하나님이 만드셨다', '하나님이 보고 계신다', '하나님이 사랑하신다'],
    ['하나님이 요나에게 가서 말씀을 전하라고 하신 큰 도시는?', '니느웨', '예루살렘', '바벨론', '다메섹'],
    ['하나님을 피해 달아나던 요나가 폭풍우를 만난 곳은?', '바다 위 배', '사막', '산 위', '성 안'],
    ['큰 물고기 뱃속에서 며칠을 지냈나요?', '사흘', '하루', '일주일', '40일'],
    ['사자 굴에 들어갔지만 다치지 않은 사람은?', '다니엘', '요나', '느헤미야', '이사야'],
    ['다니엘이 하루에 몇 번 하나님께 기도했나요?', '세 번', '한 번', '열 번', '일곱 번'],
    ['다니엘이 왕궁에서 먹지 않고 대신 먹은 음식은?', '채소와 물', '고기와 포도주', '케이크', '과자'],
    ['금 신상에 절하지 않아 풀무불에 들어간 세 친구는?', '사드락, 메삭, 아벳느고', '베드로, 야고보, 요한', '시몬, 안드레, 빌립', '르우벤, 시므온, 레위'],
    ['예수님의 어머니 이름은?', '마리아', '엘리사벳', '한나', '마르다'],
    ['예수님의 양아버지 이름은?', '요셉', '야곱', '베드로', '사가랴'],
    ['천사가 마리아에게 예수님의 탄생을 알려 준 천사는?', '가브리엘', '미가엘', '라파엘', '우리엘'],
    ['예수님이 태어나신 마을은?', '베들레헴', '나사렛', '여리고', '가버나움'],
    ['아기 예수님이 누우신 곳은?', '구유', '요람', '침대', '바구니'],
    ['동방 박사들을 예수님께 인도한 것은?', '별', '구름', '불기둥', '천사'],
    ['동방 박사들이 예수님께 드린 선물은?', '황금, 유향, 몰약', '은, 보석', '사과, 포도', '책, 연필'],
    ['예수님이 어릴 때 자라신 마을은?', '나사렛', '베들레헴', '예루살렘', '여리고'],
    ['예수님께 세례를 베푼 사람은?', '세례 요한', '베드로', '사도 요한', '바울'],
    ['예수님이 세례를 받으신 강은?', '요단강', '나일강', '유프라테스강', '한강'],
    ['예수님이 세례받으실 때 하늘에서 내려온 것은?', '비둘기 같은 성령님', '불', '별', '구름'],
    ['예수님이 광야에서 금식하신 기간은?', '40일', '7일', '3일', '100일'],
    ['예수님이 처음 제자로 부르신 베드로와 안드레의 직업은?', '어부', '군인', '의사', '농부'],
    ['예수님의 제자는 모두 몇 명이었나요?', '12명', '7명', '10명', '70명'],
    ['세리였다가 예수님의 제자가 된 사람은?', '마태', '베드로', '도마', '빌립'],
    ['예수님이 사랑하시는 제자로 불린 사람은?', '요한', '야고보', '빌립', '마태'],
    ['눈으로 보아야 믿겠다고 말한 제자는?', '도마', '빌립', '안드레', '마태'],
    ['예수님을 은 삼십에 팔아넘긴 제자는?', '가룟 유다', '베드로', '도마', '요한'],
    ['예수님을 세 번 모른다고 한 제자는?', '베드로', '요한', '안드레', '야고보'],
    ['예수님이 가르쳐 주신 기도는 어떤 말로 시작하나요?', '하늘에 계신 우리 아버지여', '사랑하는 주님', '거룩하신 예수님', '주여 주여'],
    ['예수님이 물을 포도주로 바꾸신 곳은?', '가나 혼인 잔치', '베다니', '예루살렘 성전', '갈릴리 바다'],
    ['오병이어에서 어린아이가 가져온 것은?', '떡 5개와 물고기 2마리', '떡 2개와 물고기 5마리', '떡 7개와 물고기 3마리', '떡 12개와 물고기 1마리'],
    ['오병이어로 배불리 먹고 남은 조각을 모은 바구니는 몇 개였나요?', '12 바구니', '5 바구니', '7 바구니', '1 바구니'],
    ['예수님이 폭풍을 잠잠하게 하신 곳은?', '갈릴리 바다', '요단강', '홍해', '사해'],
    ['예수님이 바다 위를 걸어오실 때 따라 걷다가 빠진 제자는?', '베드로', '요한', '도마', '마태'],
    ['친구들이 중풍병자를 예수님께 데려가려고 뜯은 것은?', '지붕', '벽', '문', '바닥'],
    ['12년 동안 혈루증을 앓던 여인이 만진 것은?', '예수님의 옷자락', '예수님의 손', '예수님의 발', '예수님의 지팡이'],
    ['예수님이 죽은 지 나흘 된 사람을 살리셨어요. 그 사람은?', '나사로', '야이로', '디모데', '바디매오'],
    ['예수님을 보려고 뽕나무에 올라간 사람은?', '삭개오', '니고데모', '바디매오', '나사로'],
    ['"선한 사마리아 사람" 이야기에서 강도 만난 사람을 도운 사람은?', '사마리아 사람', '제사장', '레위인', '로마 군인'],
    ['집을 반석 위에 지은 지혜로운 사람은 무엇을 이겼나요?', '비와 바람', '불', '지진', '눈'],
    ['잃어버린 양 한 마리를 찾으러 간 목자는 나머지 양들을 어떻게 했나요?', '남겨 두고 찾으러 갔어요', '모두 데려갔어요', '팔았어요', '포기했어요'],
    ['탕자의 비유에서 아들이 돌아오자 아버지는 어떻게 했나요?', '달려가 안아 주었어요', '야단쳐서 쫓아냈어요', '모른 척했어요', '문을 닫았어요'],
    ['예수님이 말씀하신 겨자씨는 어떤 씨앗인가요?', '모든 씨 중에 가장 작은 씨', '가장 큰 씨', '눈에 안 보이는 씨', '돌처럼 단단한 씨'],
    ['열 처녀의 비유에서 슬기로운 처녀들이 준비한 것은?', '기름', '금', '빵', '물'],
    ['마르다와 마리아 중 예수님 발 앞에 앉아 말씀을 들은 사람은?', '마리아', '마르다', '둘 다 요리만 했어요', '둘 다 외출했어요'],
    ['예수님이 어린아이처럼 되어야 들어갈 수 있다고 하신 곳은?', '하나님 나라', '학교', '성전', '왕궁'],
    ['예수님이 성전에서 장사하는 사람들에게 화내신 이유는?', '성전은 기도하는 집이기 때문에', '시장이 필요해서', '돈을 걷으려고', '문을 닫으려고'],
    ['예수님이 예루살렘에 들어가실 때 타신 동물은?', '어린 나귀', '말', '낙타', '소'],
    ['예수님이 예루살렘에 들어가실 때 사람들이 흔든 것은?', '종려나무 가지', '깃발', '꽃다발', '손수건'],
    ['예수님이 마지막 만찬에서 제자들의 무엇을 씻기셨나요?', '발', '손', '얼굴', '머리'],
    ['예수님이 잡히시기 전에 기도하신 곳은?', '겟세마네 동산', '가나', '베다니', '갈릴리'],
    ['예수님이 십자가에 못 박히신 언덕은?', '골고다', '시내산', '갈멜산', '시온산'],
    ['예수님의 무덤 입구를 막고 있던 것은?', '큰 돌', '나무문', '철문', '두꺼운 천'],
    ['예수님은 돌아가신 지 며칠째 되는 날 다시 살아나셨나요?', '사흘째', '첫째 날', '이레째', '40일째'],
    ['부활하신 예수님을 맨 처음 만난 사람은?', '막달라 마리아', '베드로', '요한', '도마'],
    ['부활하신 예수님이 제자들에게 하신 부탁은?', '온 세상에 복음을 전하라', '조용히 지내라', '성을 지켜라', '집으로 돌아가라'],
    ['예수님이 부활하신 뒤 하늘로 올라가신 일을 무엇이라고 하나요?', '승천', '탄생', '변화산', '세례'],
    ['오순절에 제자들에게 임하신 분은?', '성령님', '천사', '모세', '엘리야'],
    ['오순절에 제자들 머리 위에 나타난 것은?', '불의 혀 같은 것', '별', '구름', '무지개'],
    ['예수님을 만난 뒤 이름이 사울에서 바뀐 사람은?', '바울', '바나바', '디모데', '스데반'],
    ['바울이 다메섹으로 가는 길에 본 것은?', '강한 빛', '무지개', '불붙은 떨기나무', '큰 물고기'],
    ['바울의 직업은?', '천막 만드는 일', '어부', '의사', '농부'],
    ['감옥에 갇힌 바울과 실라가 한밤중에 한 일은?', '기도하고 찬양했어요', '탈출을 계획했어요', '울면서 잠들었어요', '간수와 싸웠어요'],
    ['디모데에게 어릴 때부터 믿음을 가르쳐 준 사람은?', '외할머니 로이스와 어머니 유니게', '마리아', '한나', '나오미'],
    ['사도행전을 쓴 사람은?', '누가', '마가', '요한', '야고보'],
    ['다음 중 복음서가 아닌 책은?', '사도행전', '마태복음', '마가복음', '요한복음'],
    ['고린도전서 13장에서 믿음, 소망, 사랑 중 제일은?', '사랑', '믿음', '소망', '지혜'],
    ['다음 중 성령의 열매는?', '기쁨', '미움', '시기', '다툼'],
    ['하나님이 세상을 사랑하셔서 우리에게 주신 선물은?', '독생자 예수님', '금', '땅', '성'],
    ['구약성경은 모두 몇 권인가요?', '39권', '27권', '66권', '12권'],
    ['신약성경은 모두 몇 권인가요?', '27권', '39권', '66권', '12권'],
    ['성경은 모두 몇 권일까요?', '66권', '39권', '27권', '100권'],
    ['구약성경의 첫 번째 책은?', '창세기', '출애굽기', '시편', '마태복음'],
    ['신약성경의 첫 번째 책은?', '마태복음', '요한복음', '사도행전', '로마서'],
    ['성경의 마지막 책은?', '요한계시록', '말라기', '사도행전', '유다서'],
    ['하나님이 셋째 날 만드신 것은?', '땅과 바다, 풀과 나무', '해와 달과 별', '새와 물고기', '사람'],
    ['하나님이 넷째 날 만드신 것은?', '해와 달과 별', '새와 물고기', '땅과 식물', '사람'],
    ['하나님이 다섯째 날 만드신 것은?', '물고기와 새', '땅의 동물', '해와 달', '사람'],
    ['하나님이 여섯째 날 만드신 것은?', '땅의 동물과 사람', '빛', '해와 달', '물고기와 새'],
    ['하나님은 만드신 모든 것을 보시고 어떻게 말씀하셨나요?', '보시기에 좋았다', '조금 아쉽다', '더 만들어야겠다', '다시 만들자'],
    ['아담이 동물들에게 해 준 일은?', '이름을 지어 주었어요', '집을 지어 주었어요', '먹이를 팔았어요', '모두 쫓아냈어요'],
    ['하나님이 아담의 갈빗대로 만드신 사람은?', '하와', '사라', '리브가', '라헬'],
    ['에덴 동산에서 하와를 유혹한 동물은?', '뱀', '사자', '곰', '늑대'],
    ['방주의 문을 닫아 주신 분은?', '하나님', '노아', '셈', '천사'],
    ['노아의 세 아들은 누구인가요?', '셈, 함, 야벳', '가인, 아벨, 셋', '이삭, 야곱, 에서', '르우벤, 시므온, 레위'],
    ['아브라함이 하나님 말씀을 따라 떠난 고향은?', '갈대아 우르', '로마', '나사렛', '예루살렘'],
    ['롯의 삼촌은 누구인가요?', '아브라함', '이삭', '노아', '야곱'],
    ['사라가 아이를 낳게 될 거라는 말을 듣고 한 일은?', '웃었어요', '울었어요', '화를 냈어요', '노래했어요'],
    ['"이삭"의 뜻은 무엇일까요?', '웃음', '약속', '빛', '평화'],
    ['하갈이 낳은 아브라함의 아들은?', '이스마엘', '이삭', '에서', '요셉'],
    ['야곱이 라헬과 결혼하려고 처음에 일한 기간은?', '7년', '1년', '3년', '20년'],
    ['야곱이 얍복 나루에서 밤새 씨름한 상대는?', '하나님의 천사', '에서', '라반', '이삭'],
    ['요셉이 형들에게 팔린 값은?', '은 이십', '은 삼십', '금 백 냥', '은 열 냥'],
    ['요셉이 7년 풍년 동안 한 일은?', '곡식을 저장했어요', '곡식을 모두 팔았어요', '성을 쌓았어요', '여행을 다녔어요'],
    ['요셉의 꿈에서 해와 달과 열한 별이 한 일은?', '요셉에게 절했어요', '땅에 떨어졌어요', '노래했어요', '사라졌어요'],
    ['아기 모세는 몇 달 동안 숨겨져 자랐나요?', '석 달', '한 달', '열 달', '일 년'],
    ['모세가 이집트를 떠나 양을 치며 살던 곳은?', '미디안 광야', '가나안', '로마', '에돔'],
    ['모세가 바로 앞에 지팡이를 던지자 무엇이 되었나요?', '뱀', '새', '물고기', '돌'],
    ['이집트에 내린 첫 번째 재앙은?', '나일강 물이 피로 변했어요', '개구리', '메뚜기', '어둠'],
    ['유월절에 이스라엘 백성이 문 설주에 바른 것은?', '어린 양의 피', '물감', '기름', '진흙'],
    ['유월절은 무엇을 기억하는 절기인가요?', '이집트에서 나온 일', '노아의 홍수', '예수님의 탄생', '성령님이 오신 일'],
    ['모세가 홍해 앞에서 지팡이를 들자 어떻게 되었나요?', '바다가 갈라졌어요', '비가 내렸어요', '배가 나타났어요', '산이 열렸어요'],
    ['마라의 쓴 물을 달게 한 것은?', '나뭇가지', '설탕', '소금', '꿀'],
    ['모세가 광야에서 반석을 치자 나온 것은?', '물', '빵', '불', '금'],
    ['아말렉과 싸울 때 모세의 팔을 붙들어 준 사람은?', '아론과 훌', '여호수아와 갈렙', '미리암과 아론', '레위와 유다'],
    ['가나안을 정탐하고 믿음으로 보고한 두 사람은?', '여호수아와 갈렙', '모세와 아론', '다윗과 요나단', '엘리야와 엘리사'],
    ['길을 막고 말을 한 발람의 동물은?', '나귀', '사자', '낙타', '소'],
    ['광야에서 불뱀에 물린 사람이 놋뱀을 바라보면 어떻게 되었나요?', '나았어요', '더 아팠어요', '도망쳤어요', '잠들었어요'],
    ['여호수아가 "나와 내 집은 ○○○를 섬기겠노라"고 했어요. ○○○는?', '여호와', '바알', '금송아지', '왕'],
    ['엘리 제사장이 일하던 하나님의 집이 있던 곳은?', '실로', '예루살렘', '베들레헴', '여리고'],
    ['사무엘이 기름을 부어 왕으로 세운 사람은?', '사울', '요나단', '엘리', '아합'],
    ['사울 왕의 모습은 어땠나요?', '모든 백성보다 키가 컸어요', '아주 작았어요', '눈이 하나였어요', '머리가 없었어요'],
    ['다윗의 아버지 이름은?', '이새', '야곱', '보아스', '사울'],
    ['다윗은 이새의 아들 중 몇째였나요?', '막내', '맏아들', '둘째', '외아들'],
    ['골리앗은 어느 나라 사람인가요?', '블레셋', '이집트', '바벨론', '로마'],
    ['다윗은 누구의 이름으로 골리앗에게 나아갔나요?', '만군의 여호와', '사울 왕', '자기 이름', '요나단'],
    ['다윗이 왕이 된 뒤 도읍으로 삼은 성은?', '예루살렘', '베들레헴', '여리고', '나사렛'],
    ['솔로몬이 두 엄마의 재판에서 아기를 나누라고 하자 진짜 엄마는 어떻게 했나요?', '아기를 살려 달라고 했어요', '칼을 잡았어요', '가만히 있었어요', '도망갔어요'],
    ['솔로몬의 지혜를 듣고 먼 나라에서 찾아온 사람은?', '스바 여왕', '에스더', '드보라', '룻'],
    ['솔로몬이 성전을 짓는 데 걸린 기간은?', '7년', '1년', '30년', '70년'],
    ['엘리야 때 이스라엘의 악한 왕은?', '아합', '다윗', '히스기야', '요시야'],
    ['엘리야와 함께한 사르밧 과부의 가루 통과 기름병은 어떻게 되었나요?', '떨어지지 않았어요', '금방 비었어요', '깨졌어요', '도둑맞았어요'],
    ['갈멜산에서 엘리야가 이긴 거짓 신의 선지자들이 섬긴 신은?', '바알', '다곤', '몰렉', '그모스'],
    ['다니엘이 꿈을 풀어 준 바벨론 왕은?', '느부갓네살', '바로', '헤롯', '아합'],
    ['룻과 결혼한 사람은?', '보아스', '엘리', '사울', '나단'],
    ['"여호와를 경외하는 것이 ○○의 근본이니라"(잠언 1장 7절)에서 ○○은?', '지식', '돈', '힘', '나이'],
    ['"주의 말씀은 내 발의 ○이요 내 길의 빛이니이다"(시편 119편)에서 ○은?', '등', '신', '짐', '칼'],
    ['예수님은 열두 살 때 성전에서 무엇을 하고 계셨나요?', '선생님들의 말씀을 듣고 질문하셨어요', '장사를 하셨어요', '주무셨어요', '놀이를 하셨어요'],
    ['예수님이 태어나신 소식을 천사들에게서 먼저 들은 사람들은?', '들판의 목자들', '왕', '제사장', '군인'],
    ['헤롯 왕을 피해 아기 예수님의 가족이 간 나라는?', '이집트', '로마', '바벨론', '앗수르'],
    ['세례 요한이 먹은 음식은?', '메뚜기와 석청', '빵과 포도주', '쌀밥', '사과'],
    ['세례 요한이 입은 옷은 무엇으로 만들었나요?', '낙타 털', '비단', '양털', '가죽 끈'],
    ['변화산에서 예수님과 이야기한 두 사람은?', '모세와 엘리야', '아브라함과 이삭', '다윗과 솔로몬', '요나와 다니엘'],
    ['예수님과 함께 변화산에 간 세 제자는?', '베드로, 야고보, 요한', '마태, 빌립, 도마', '안드레, 바울, 마가', '유다, 시몬, 바돌로매'],
    ['예수님이 고쳐 주신 열 명의 나병 환자 중 감사하러 돌아온 사람은 몇 명인가요?', '한 명', '열 명', '다섯 명', '세 명'],
    ['예수님이 우물가 사마리아 여인에게 달라고 하신 것은?', '물', '빵', '돈', '옷'],
    ['예수님이 "나는 선한 ○○이다"라고 하셨어요. ○○은?', '목자', '왕', '군인', '농부'],
    ['예수님은 우리에게 "세상의 빛과 ○○"이라고 하셨어요.', '소금', '물', '불', '별'],
    ['예수님이 "남에게 ○○받고자 하는 대로 너희도 남을 ○○하라"고 하셨어요.', '대접', '무시', '미움', '선물'],
    ['예수님이 가장 큰 계명이라고 하신 것은?', '하나님과 이웃을 사랑하는 것', '열심히 공부하는 것', '돈을 모으는 것', '경기에서 이기는 것'],
    ['"나는 포도나무요 너희는 ○○라"(요한복음 15장)에서 ○○는?', '가지', '뿌리', '열매', '잎'],
    ['예수님이 살리신 야이로의 딸은 몇 살이었나요?', '열두 살', '다섯 살', '스무 살', '일곱 살'],
    ['예수님은 오천 명을 어디에 앉게 하셨나요?', '풀밭', '배 안', '성전', '집 안'],
    ['엠마오로 가던 제자들은 언제 예수님이신 줄 알았나요?', '빵을 떼어 주실 때', '길을 걸을 때', '바다 위에서', '무덤 앞에서'],
    ['하늘로 올라가신 예수님은 어떻게 하겠다고 약속하셨나요?', '다시 오시겠다', '다시는 오지 않겠다', '다른 별로 가겠다', '모두 잊겠다'],
    ['미문 앞에 앉아 있던 사람은 베드로의 말을 듣고 어떻게 되었나요?', '걷고 뛰며 하나님을 찬양했어요', '도망갔어요', '화를 냈어요', '잠들었어요'],
    ['제자들이 처음 "그리스도인"이라고 불린 곳은?', '안디옥', '예루살렘', '로마', '나사렛'],
    ['바울과 함께 전도 여행을 한 사람은?', '바나바', '모세', '요나', '아합'],
    ['에베소서에서 "성령의 검"은 무엇이라고 했나요?', '하나님의 말씀', '기도', '믿음', '사랑'],
    ['"내게 능력 주시는 자 안에서 내가 ○○ 할 수 있느니라"(빌립보서 4장 13절)에서 ○○는?', '모든 것을', '아무것도', '조금만', '가끔만'],
    ['"하나님은 ○○이시라"(요한일서 4장 8절)에서 ○○은?', '사랑', '부자', '군대', '바람'],
    ['예수님이 "구하라 그러면 ○○"고 하셨어요.', '주실 것이요', '잊어버릴 것이요', '혼날 것이요', '늦을 것이요'],
    ['"기뻐하라 쉬지 말고 ○○하라 범사에 감사하라"(데살로니가전서 5장)에서 ○○는?', '기도', '일', '공부', '운동'],
    ['"여호와를 바라는 자는 새 힘을 얻어 ○○처럼 날아오르리라"(이사야 40장 31절)에서 ○○은?', '독수리', '참새', '비둘기', '오리']
  ];
  const QUIZ_BANK = QUIZ_RAW.map(([q, ...c]) => ({ q, c, a: 0 }));
  const QUIZ_PER_GAME = 5;
  const QUIZ_REWARD = 20;
  const QUIZ_DAILY_MAX = 100;
  const quizState = { picked: [], idx: 0, correct: 0, locked: false, earnedToday: 0 };
  const kstDay = () => Math.floor((Date.now() + 9 * 3600 * 1000) / 86400000);
  const monthKeyOf = (offset = 0) => {
    const d = new Date(Date.now() + 9 * 3600 * 1000);
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1));
    return String(t.getUTCFullYear() * 100 + t.getUTCMonth() + 1);
  };
  const monthLabel = (key) => `${Number(key.slice(4))}월`;
  const QUIZ_PRIZES = [500, 300, 100];
  let quizPrizeMonths = [];
  const rankingOf = (key) => students
    .map((st) => ({ id: st.id, name: st.name, score: Number(st.quizScores?.[key] || 0) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name), 'ko'));
  const MEDALS = [1, 2, 3].map((n) => `<img class="medal" src="./medal-${n}.webp?v=224" alt="${n}등" draggable="false" />`);

  function renderQuizBoard() {
    const box = document.getElementById('quizBoard');
    if (!box) return;
    const me = getLoggedInStudent();
    const key = monthKeyOf();
    const rows = rankingOf(key);
    const top = rows.slice(0, 10);
    const prevKey = monthKeyOf(-1);
    const prev = rankingOf(prevKey).slice(0, 3);
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    let html = `<h3>${monthLabel(key)} 리더보드</h3><p class="quiz-board-hint">정답을 맞힌 개수가 점수예요. 매달 1일에 새로 시작해요! 1등 ${QUIZ_PRIZES[0]} · 2등 ${QUIZ_PRIZES[1]} · 3등 ${QUIZ_PRIZES[2]}코인</p>`;
    if (!top.length) {
      html += '<p class="quiz-board-empty">아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</p>';
    } else {
      html += '<ol class="quiz-rank">' + top.map((r, i) => `<li class="${i < 3 ? 'r' + (i + 1) : ''} ${me && r.id === me.id ? 'me' : ''}"><span class="rk">${MEDALS[i] || `<span class="rn">${i + 1}</span>`}</span><span class="nm">${esc(r.name)}</span><span class="sc">${r.score}점</span></li>`).join('') + '</ol>';
    }
    if (me) {
      const mine = rows.findIndex((r) => r.id === me.id);
      html += `<p class="quiz-board-me">${mine >= 0 ? `내 순위: ${mine + 1}등 (${rows[mine].score}점)` : '이번 달 내 점수: 0점'}</p>`;
    }
    if (prev.length) {
      const done = quizPrizeMonths.includes(prevKey);
      html += `<div class="quiz-prev"><strong>${monthLabel(prevKey)} 우승자</strong> ${prev.map((r, i) => `${MEDALS[i]} ${esc(r.name)}`).join('  ')}${done ? '' : ' <em>(시상 준비 중)</em>'}</div>`;
    }
    box.innerHTML = html;
  }

  function updateQuizPrizeCard() {
    const info = document.getElementById('quizPrizeInfo');
    const btn = document.getElementById('quizPrizeBtn');
    if (!info || !btn) return;
    const prevKey = monthKeyOf(-1);
    const winners = rankingOf(prevKey).slice(0, 3);
    const done = quizPrizeMonths.includes(prevKey);
    if (!winners.length) {
      info.textContent = `${monthLabel(prevKey)}에는 퀴즈 기록이 없어요.`;
      btn.disabled = true;
    } else if (done) {
      info.textContent = `${monthLabel(prevKey)} 시상을 이미 마쳤어요: ${winners.map((w, i) => `${i + 1}등 ${w.name}`).join(', ')}`;
      btn.disabled = true;
    } else {
      info.textContent = `${monthLabel(prevKey)} 우승자: ${winners.map((w, i) => `${i + 1}등 ${w.name}(${w.score}점) +${QUIZ_PRIZES[i]}코인`).join(', ')}`;
      btn.disabled = false;
    }
    btn.textContent = `${monthLabel(prevKey)} 퀴즈 시상하기`;
  }

  async function awardQuizPrizes() {
    if (currentSession?.role !== 'teacher') return;
    const prevKey = monthKeyOf(-1);
    const winners = rankingOf(prevKey).slice(0, 3);
    if (!winners.length) return;
    if (!window.confirm(`${monthLabel(prevKey)} 퀴즈 우승자에게 코인을 지급할까요?\n` + winners.map((w, i) => `${i + 1}등 ${w.name} +${QUIZ_PRIZES[i]}코인`).join('\n'))) return;
    try {
      await runTransaction(db, async (tx) => {
        const cls = await tx.get(classroomDocRef);
        const awarded = (cls.data() || {}).quizPrizeMonths || [];
        if (awarded.includes(prevKey)) throw new Error('이미 시상한 달이에요.');
        const snaps = [];
        for (const w of winners) snaps.push(await tx.get(doc(studentsColRef, w.id)));
        snaps.forEach((snap, i) => {
          if (!snap.exists()) return;
          tx.update(snap.ref, { coins: Number(snap.data().coins || 0) + QUIZ_PRIZES[i] });
        });
        tx.set(classroomDocRef, { quizPrizeMonths: [...awarded, prevKey] }, { merge: true });
      });
      alert('시상이 완료되었어요!');
    } catch (err) {
      alert(`시상 실패: ${err.message}`);
    }
    updateQuizPrizeCard();
  }
  document.getElementById('quizPrizeBtn')?.addEventListener('click', awardQuizPrizes);

  async function loadQuizEarned() {
    const stu = getLoggedInStudent();
    if (!stu) return 0;
    try {
      const d = (await getDoc(doc(studentsColRef, stu.id))).data() || {};
      quizState.earnedToday = d.gameDay === kstDay() ? Number(d.gameEarned || 0) : 0;
      quizState.roundsToday = d.quizDay === kstDay() ? Number(d.quizRounds || 0) : 0;
    } catch (err) {
      console.warn('퀴즈 기록 읽기 실패', err);
    }
    return quizState.earnedToday;
  }

  function paintQuizBadge() {
    const badge = document.getElementById('quizDailyBadge');
    if (badge) badge.textContent = `오늘 ${quizState.earnedToday} / ${QUIZ_DAILY_MAX} 코인 · 순위 ${Math.min(quizState.roundsToday || 0, QUIZ_COUNTED_ROUNDS)}/${QUIZ_COUNTED_ROUNDS}판`;
  }

  async function renderQuizStart() {
    const body = document.getElementById('quizBody');
    if (!body) return;
    await loadQuizEarned();
    paintQuizBadge();
    renderQuizBoard();
    const full = quizState.earnedToday >= QUIZ_DAILY_MAX;
    body.innerHTML = `
      <h3>성경 퀴즈에 도전해요!</h3>
      <p>5문제 중 맞힌 만큼 코인을 받아요. (한 문제당 ${QUIZ_REWARD}코인)</p>
      <p>${full ? '오늘 받을 수 있는 코인은 다 받았어요. 그래도 연습으로 풀어 볼 수 있어요!' : `오늘 받을 수 있는 코인: ${QUIZ_DAILY_MAX - quizState.earnedToday}`}</p>
      <button type="button" class="quiz-btn" id="quizStartBtn">시작하기</button>`;
    document.getElementById('quizStartBtn')?.addEventListener('click', startQuiz);
  }

  function startQuiz() {
    const pool = [...QUIZ_BANK];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    quizState.picked = pool.slice(0, QUIZ_PER_GAME).map((item) => {
      const order = item.c.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      return { q: item.q, c: order.map((k) => item.c[k]), a: order.indexOf(item.a) };
    });
    quizState.idx = 0;
    quizState.correct = 0;
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const body = document.getElementById('quizBody');
    const item = quizState.picked[quizState.idx];
    if (!body || !item) return;
    quizState.locked = false;
    const dots = quizState.picked.map((_, i) => `<i class="${i < quizState.idx ? 'done' : i === quizState.idx ? 'now' : ''}"></i>`).join('');
    body.innerHTML = `
      <div class="quiz-progress">${dots}</div>
      <div class="quiz-q"></div>
      <div class="quiz-choices"></div>
      <div class="quiz-note" id="quizNote"></div>`;
    body.querySelector('.quiz-q').textContent = `${quizState.idx + 1}. ${item.q}`;
    const box = body.querySelector('.quiz-choices');
    item.c.forEach((text, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-choice';
      btn.textContent = text;
      btn.addEventListener('click', () => answerQuiz(i, box));
      box.appendChild(btn);
    });
  }

  function answerQuiz(picked, box) {
    if (quizState.locked) return;
    quizState.locked = true;
    const item = quizState.picked[quizState.idx];
    const btns = [...box.querySelectorAll('.quiz-choice')];
    btns.forEach((b, i) => {
      b.disabled = true;
      if (i === item.a) b.classList.add('right');
      else if (i === picked) b.classList.add('wrong');
    });
    const ok = picked === item.a;
    if (ok) quizState.correct += 1;
    const note = document.getElementById('quizNote');
    if (note) note.textContent = ok ? '정답이에요! 🎉' : '아쉬워요, 초록색이 정답이에요.';
    const last = quizState.idx >= quizState.picked.length - 1;
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'quiz-btn';
    next.textContent = last ? '결과 보기' : '다음 문제';
    next.addEventListener('click', () => {
      if (last) finishQuiz(); else { quizState.idx += 1; renderQuizQuestion(); }
    });
    box.parentElement.appendChild(next);
  }

  async function finishQuiz() {
    const body = document.getElementById('quizBody');
    const stu = getLoggedInStudent();
    if (!body || !stu) return;
    body.innerHTML = '<h3>결과를 저장하는 중...</h3>';
    const want = quizState.correct * QUIZ_REWARD;
    let granted = 0;
    let failed = false;
    let counted = false;
    let roundsToday = quizState.roundsToday || 0;
    if (quizState.correct > 0) {
      try {
        const ref = doc(studentsColRef, stu.id);
        await runTransaction(db, async (tx) => {
          const d = (await tx.get(ref)).data();
          if (!d) throw new Error('학생 정보를 찾을 수 없습니다.');
          const day = kstDay();
          const mk = monthKeyOf();
          const earned = d.gameDay === day ? Number(d.gameEarned || 0) : 0;
          granted = Math.max(0, Math.min(want, QUIZ_DAILY_MAX - earned));
          const rounds = d.quizDay === day ? Number(d.quizRounds || 0) : 0;
          counted = rounds < QUIZ_COUNTED_ROUNDS;
          const patch = {};
          if (counted) {
            const scores = { ...(d.quizScores || {}) };
            scores[mk] = Number(scores[mk] || 0) + quizState.correct;
            patch.quizScores = scores;
            patch.quizDay = day;
            patch.quizRounds = rounds + 1;
          }
          roundsToday = counted ? rounds + 1 : rounds;
          if (granted > 0) {
            patch.coins = d.coins + granted;
            patch.gameDay = day;
            patch.gameEarned = earned + granted;
          }
          if (Object.keys(patch).length) tx.update(ref, patch);
          quizState.earnedToday = earned + granted;
          quizState.roundsToday = roundsToday;
        });
      } catch (err) {
        console.error('퀴즈 결과 저장 실패:', err);
        failed = true;
        granted = 0;
      }
    }
    paintQuizBadge();
    const rankNote = failed || quizState.correct === 0 ? ''
      : counted ? `순위에 반영됐어요 (오늘 ${roundsToday}/${QUIZ_COUNTED_ROUNDS}판)`
        : `오늘 순위에 반영되는 ${QUIZ_COUNTED_ROUNDS}판을 모두 했어요. 더 풀어도 순위 점수는 오르지 않아요.`;
    const msg = failed
      ? '코인을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요.'
      : granted > 0 ? `${granted}코인을 받았어요!`
        : want > 0 ? '오늘 받을 수 있는 코인은 모두 받았어요.' : '다음에는 코인을 받아 봐요!';
    body.innerHTML = `
      <h3>${quizState.picked.length}문제 중 ${quizState.correct}문제 정답!</h3>
      <div class="quiz-big">${failed ? '' : `+${granted}`}</div>
      <p>${msg}</p>
      ${rankNote ? `<p>${rankNote}</p>` : ''}
      <button type="button" class="quiz-btn" id="quizAgainBtn">한 번 더</button>`;
    document.getElementById('quizAgainBtn')?.addEventListener('click', renderQuizStart);
    setTimeout(renderQuizBoard, 600);
  }


  // ===== 친구 / 선물 / 명예의 전당 =====
  const GIFT_AMOUNT = 50;
  const GIFT_DAILY_LIMIT = 3;
  const giftsColRef = collection(db, 'classrooms', 'main', 'gifts');
  const escHtml = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  async function recordDailyLogin(studentId) {
    try {
      const day = kstDay();
      const mk = monthKeyOf();
      const ref = doc(studentsColRef, studentId);
      await runTransaction(db, async (tx) => {
        const d = (await tx.get(ref)).data();
        if (!d || d.lastLoginDay === day) return;
        const counts = { ...(d.loginCounts || {}) };
        counts[mk] = Number(counts[mk] || 0) + 1;
        tx.update(ref, { lastLoginDay: day, loginCounts: counts });
      });
    } catch (err) {
      console.warn('접속 기록 저장 실패', err);
    }
  }

  async function renderFriends() {
    const grid = document.getElementById('friendsGrid');
    const me = getLoggedInStudent();
    if (!grid || !me) return;
    const badge = document.getElementById('friendsCoinBadge');
    if (badge) badge.innerHTML = `${coinImg('sm')}${Number(me.coins) || 0} 코인`;
    const day = kstDay();
    const mk = monthKeyOf();
    let sentTo = new Set();
    try {
      const snap = await getDocs(query(giftsColRef, where('from', '==', me.id), where('day', '==', day)));
      snap.forEach((g) => sentTo.add(g.data().to));
    } catch (err) {
      console.warn('선물 기록 읽기 실패', err);
    }
    const friends = students.filter((st) => st.id !== me.id).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
    if (!friends.length) {
      grid.innerHTML = '<p class="friends-empty">아직 친구가 없어요.</p>';
      return;
    }
    const nameOf = (id) => CLOTHES_CATALOG.find((it) => it.id === id)?.name || '';
    grid.innerHTML = '';
    friends.forEach((fr) => {
      const online = isStudentOnline(fr);
      const done = sentTo.has(fr.id);
      const poor = (me.coins || 0) < GIFT_AMOUNT;
      const maxed = !done && sentTo.size >= GIFT_DAILY_LIMIT;
      const wear = [nameOf(fr.avatar?.charSkin), nameOf(fr.avatar?.outfit), nameOf(fr.avatar?.shoes), nameOf(fr.avatar?.wings)].filter(Boolean);
      const card = document.createElement('div');
      card.className = 'friend-card';
      card.innerHTML = `
        <div class="friend-head">
          <span class="friend-avatar ${fr.gender === 'female' ? 'f' : 'm'}">${escHtml(String(fr.name || '?').slice(0, 1))}</span>
          <div class="friend-name"><strong>${escHtml(fr.name)}</strong><span class="friend-state ${online ? 'on' : ''}">${online ? '접속 중' : '오프라인'}</span></div>
        </div>
        <ul class="friend-stats">
          <li><span>성경퀴즈</span><b>${Number(fr.quizScores?.[mk] || 0)}점</b></li>
          <li><span>이번 달 접속</span><b>${Number(fr.loginCounts?.[mk] || 0)}일</b></li>
          <li><span>이번 달 기부</span><b>${Number(fr.giftTotals?.[mk] || 0)}코인</b></li>
        </ul>
        <p class="friend-wear">${wear.length ? escHtml(wear.join(' · ')) : '기본 모습'}</p>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'friend-gift-btn';
      if (done || poor || maxed) btn.textContent = done ? '오늘 선물 완료' : maxed ? `오늘 ${GIFT_DAILY_LIMIT}번 다 선물했어요` : '코인이 부족해요';
      else btn.innerHTML = `${coinImg('sm')}${GIFT_AMOUNT}코인 선물하기`;
      btn.disabled = done || poor || maxed;
      btn.addEventListener('click', () => giftFriend(fr, btn));
      card.appendChild(btn);
      grid.appendChild(card);
    });
  }

  async function giftFriend(friend, btn) {
    const me = getLoggedInStudent();
    if (!me || !friend) return;
    if (!window.confirm(`${friend.name}에게 ${GIFT_AMOUNT}코인을 선물할까요?`)) return;
    btn.disabled = true;
    const day = kstDay();
    const mk = monthKeyOf();
    try {
      const giverRef = doc(studentsColRef, me.id);
      const friendRef = doc(studentsColRef, friend.id);
      const giftRef = doc(giftsColRef, `${day}_${me.id}_${friend.id}`);
      await runTransaction(db, async (tx) => {
        const g = (await tx.get(giverRef)).data();
        const f = (await tx.get(friendRef)).data();
        const already = await tx.get(giftRef);
        if (!g || !f) throw new Error('친구 정보를 찾을 수 없어요.');
        if (already.exists()) throw new Error('오늘은 이미 이 친구에게 선물했어요.');
        if (Number(g.coins || 0) < GIFT_AMOUNT) throw new Error('코인이 부족해요.');
        const usedToday = g.giftDay === day ? Number(g.giftCount || 0) : 0;
        if (usedToday >= GIFT_DAILY_LIMIT) throw new Error(`하루에 ${GIFT_DAILY_LIMIT}번까지만 선물할 수 있어요.`);
        const totals = { ...(g.giftTotals || {}) };
        totals[mk] = Number(totals[mk] || 0) + GIFT_AMOUNT;
        tx.set(giftRef, { from: me.id, to: friend.id, amount: GIFT_AMOUNT, day, month: mk, createdAt: Date.now() });
        tx.update(giverRef, { coins: Number(g.coins) - GIFT_AMOUNT, giftTotals: totals, lastGiftTo: friend.id, giftDay: day, giftCount: usedToday + 1 });
        tx.update(friendRef, { coins: Number(f.coins || 0) + GIFT_AMOUNT });
      });
      alert(`${friend.name}에게 ${GIFT_AMOUNT}코인을 선물했어요!`);
    } catch (err) {
      alert(`선물하지 못했어요: ${err.message}`);
    }
    renderFriends();
  }

  function renderTitlesTab() {
    const body = document.getElementById('titleBody');
    if (!body) return;
    const isTeacher = currentSession?.role === 'teacher';
    const sorted = [...students].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
    const desc = document.getElementById('titleDesc');
    if (desc) desc.textContent = isTeacher
      ? '칭호마다 받을 학생을 골라 주세요. 고르면 그 학생 캐릭터에 칭호 띠가 5초마다 나타나요.'
      : '지금 칭호를 받은 친구들이에요. 캐릭터 주변에 칭호 띠가 5초마다 나타나요.';
    body.innerHTML = '';
    TITLE_DEFS.forEach((def) => {
      const col = TITLE_COLORS[def.tier] || TITLE_COLORS.gold;
      const card = document.createElement('div');
      card.className = 'title-card';
      card.style.setProperty('--tc', col.line);
      const head = document.createElement('div');
      head.className = 'title-card-head';
      head.innerHTML = `<b class="title-en">${def.en}</b><small class="title-ko">${def.ko}</small>`;
      card.appendChild(head);
      const holderId = titleHolders[def.id] || '';
      if (isTeacher) {
        const sel = document.createElement('select');
        sel.className = 'title-select';
        const none = document.createElement('option');
        none.value = ''; none.textContent = '(아직 없음)';
        sel.appendChild(none);
        sorted.forEach((st) => {
          const o = document.createElement('option');
          o.value = st.id;
          o.textContent = `${loginIdOf(st) || '아이디 미등록'} · ${st.name}`;
          sel.appendChild(o);
        });
        sel.value = students.some((st) => st.id === holderId) ? holderId : '';
        sel.addEventListener('change', async () => {
          sel.disabled = true;
          try {
            const pk = titlePeriodKey(def);
            const who = students.find((st) => st.id === sel.value);
            await updateDoc(classroomDocRef, {
              [`titleHolders.${def.id}`]: sel.value,
              [`titleHistory.${pk}.${def.id}`]: sel.value ? { id: sel.value, name: who?.name || '' } : deleteField()
            });
          } catch (err) {
            alert(`칭호 저장 실패: ${err.message}`);
          }
          sel.disabled = false;
        });
        card.appendChild(sel);
      } else {
        const who = students.find((st) => st.id === holderId);
        const p = document.createElement('div');
        p.className = 'title-holder';
        p.textContent = who ? who.name : '(아직 없음)';
        card.appendChild(p);
      }
      body.appendChild(card);
    });
    renderTitleHistory(isTeacher);
  }

  // 지난 칭호 기록 (관리자만, 최신이 위): 월간은 '26.12', 주간은 '26.12.14 주'
  function renderTitleHistory(isTeacher) {
    const host = document.getElementById('titleHistory');
    if (!host) return;
    host.innerHTML = '';
    host.classList.toggle('hidden', !isTeacher);
    if (!isTeacher) return;
    const nameOf = (rec) => (students.find((st) => st.id === rec.id)?.name) || rec.name || '(알 수 없음)';
    const build = (prefix, title, labelOf, defs) => {
      const keys = Object.keys(titleHistory).filter((k) => k.startsWith(prefix)).sort().reverse();
      const sec = document.createElement('div');
      sec.className = 'title-hist-sec';
      sec.innerHTML = `<h3>${title}</h3>`;
      if (!keys.length) { const p = document.createElement('p'); p.className = 'title-hist-empty'; p.textContent = '아직 기록이 없어요. 칭호를 고르면 여기에 쌓여요.'; sec.appendChild(p); }
      keys.forEach((k) => {
        const rec = titleHistory[k] || {};
        const parts = defs.filter((d) => rec[d.id]?.id).map((d) => `<span class="th-chip"><i>${d.ko.replace(/^이달의 |^이번주 /, '')}</i>${nameOf(rec[d.id])}</span>`);
        if (!parts.length) return;
        const row = document.createElement('div');
        row.className = 'title-hist-row';
        row.innerHTML = `<b>${labelOf(k)}</b><div>${parts.join('')}</div>`;
        sec.appendChild(row);
      });
      host.appendChild(sec);
    };
    build('m', '월간 칭호 기록', (k) => `${k.slice(3, 5)}.${k.slice(5, 7)}`, TITLE_DEFS.filter((d) => d.tier === 'gold'));
    build('w', '주간 칭호 기록', (k) => `${k.slice(3, 5)}.${k.slice(5, 7)}.${k.slice(7, 9)} 주`, TITLE_DEFS.filter((d) => d.tier !== 'gold'));
  }

  function renderHall() {
    const body = document.getElementById('hallBody');
    if (!body) return;
    const cats = [
      { key: 'loginCounts', title: '접속왕', unit: '일', icon: 'hall-login' },
      { key: 'quizScores', title: '성경퀴즈왕', unit: '점', icon: 'hall-quiz' },
      { key: 'giftTotals', title: '기부왕', unit: '코인', icon: 'hall-gift' }
    ];
    const months = new Set([monthKeyOf()]);
    students.forEach((st) => cats.forEach((ct) => Object.keys(st[ct.key] || {}).forEach((k) => months.add(k))));
    const list = [...months].sort().reverse().slice(0, 12);
    const now = monthKeyOf();
    body.innerHTML = '';
    list.forEach((mk) => {
      const sec = document.createElement('div');
      sec.className = 'hall-month';
      const cols = cats.map((ct) => {
        const rows = students
          .map((st) => ({ name: st.name, v: Number(st[ct.key]?.[mk] || 0) }))
          .filter((r) => r.v > 0)
          .sort((a, b) => b.v - a.v || String(a.name).localeCompare(String(b.name), 'ko'));
        const top = rows[0];
        const tied = top ? rows.filter((r) => r.v === top.v).map((r) => escHtml(r.name)).join(', ') : '';
        return `<div class="hall-cell"><span class="hall-icon"><img src="./${ct.icon}.webp?v=224" alt="" draggable="false" /></span><span class="hall-title">${ct.title}</span>${top ? `<strong class="hall-name">${tied}</strong><span class="hall-score">${top.v}${ct.unit}</span>` : '<span class="hall-empty">아직 없어요</span>'}</div>`;
      }).join('');
      sec.innerHTML = `<h3>${monthLabel(mk)}${mk === now ? ' <em>진행 중</em>' : ''}</h3><div class="hall-row">${cols}</div>`;
      body.appendChild(sec);
    });
  }

  function switchTab(target) {
    if (target === 'teacher' && currentSession?.role !== 'teacher') return;
    if ((target === 'wardrobe' || target === 'shop' || target === 'quiz' || target === 'friends') && currentSession?.role !== 'student') return;
    if (target !== 'shop') {
      previewItem = null;
    }

    classroomView?.classList.add('hidden');
    studioView?.classList.add('hidden');
    teacherView?.classList.add('hidden');
    document.getElementById('quizView')?.classList.add('hidden');
    document.getElementById('quizTabBtn')?.classList.remove('active');
    document.getElementById('friendsView')?.classList.add('hidden');
    document.getElementById('hallView')?.classList.add('hidden');
    document.getElementById('friendsTabBtn')?.classList.remove('active');
    document.getElementById('hallTabBtn')?.classList.remove('active');
    document.getElementById('titleView')?.classList.add('hidden');
    document.getElementById('titleTabBtn')?.classList.remove('active');
    document.getElementById('wordView')?.classList.add('hidden');
    document.getElementById('wordTabBtn')?.classList.remove('active');

    classroomTabBtn?.classList.remove('active');
    wardrobeTabBtn?.classList.remove('active');
    shopTabBtn?.classList.remove('active');
    teacherTabBtn?.classList.remove('active');

    if (target === 'classroom') {
      classroomView?.classList.remove('hidden');
      classroomTabBtn?.classList.add('active');
      renderClassroom();
      requestAnimationFrame(resizeAll3D);
    } else if (target === 'wardrobe' || target === 'shop') {
      currentStudioMode = target;
      studioView?.classList.remove('hidden');
      if (target === 'wardrobe') wardrobeTabBtn?.classList.add('active');
      if (target === 'shop') shopTabBtn?.classList.add('active');
      if (saveStatusText) saveStatusText.textContent = '';
      renderStudentStudio();
      requestAnimationFrame(resizeAll3D);
    } else if (target === 'friends') {
      document.getElementById('friendsView')?.classList.remove('hidden');
      document.getElementById('friendsTabBtn')?.classList.add('active');
      renderFriends();
    } else if (target === 'hall') {
      document.getElementById('hallView')?.classList.remove('hidden');
      document.getElementById('hallTabBtn')?.classList.add('active');
      renderHall();
    } else if (target === 'word') {
      document.getElementById('wordView')?.classList.remove('hidden');
      document.getElementById('wordTabBtn')?.classList.add('active');
      renderWord();
    } else if (target === 'titles') {
      document.getElementById('titleView')?.classList.remove('hidden');
      document.getElementById('titleTabBtn')?.classList.add('active');
      renderTitlesTab();
    } else if (target === 'quiz') {
      document.getElementById('quizView')?.classList.remove('hidden');
      document.getElementById('quizTabBtn')?.classList.add('active');
      renderQuizStart();
    } else if (target === 'teacher') {
      teacherView?.classList.remove('hidden');
      teacherTabBtn?.classList.add('active');
      renderTeacherPanel();
    }
  }

  classroomTabBtn?.addEventListener('click', () => switchTab('classroom'));
  wardrobeTabBtn?.addEventListener('click', () => switchTab('wardrobe'));
  shopTabBtn?.addEventListener('click', () => switchTab('shop'));
  teacherTabBtn?.addEventListener('click', () => switchTab('teacher'));
  document.getElementById('quizTabBtn')?.addEventListener('click', () => switchTab('quiz'));
  document.getElementById('friendsTabBtn')?.addEventListener('click', () => switchTab('friends'));
  document.getElementById('hallTabBtn')?.addEventListener('click', () => switchTab('hall'));
  document.getElementById('titleTabBtn')?.addEventListener('click', () => switchTab('titles'));
  document.getElementById('wordTabBtn')?.addEventListener('click', () => switchTab('word'));

  // 학생이 직접 비밀번호를 바꾸는 창
  changePwBtn?.addEventListener('click', () => {
    if (currentSession?.role !== 'student') return;
    if (document.getElementById('pwDialog')) return;
    const wrap = document.createElement('div');
    wrap.id = 'pwDialog';
    wrap.className = 'pw-dialog-back';
    wrap.innerHTML = `
      <form class="pw-dialog" autocomplete="off">
        <h3>비밀번호 변경</h3>
        <input type="password" class="text-input" id="pwOld" placeholder="지금 비밀번호" required />
        <input type="password" class="text-input" id="pwNew" placeholder="새 비밀번호 (6자 이상)" minlength="6" required />
        <input type="password" class="text-input" id="pwNew2" placeholder="새 비밀번호 한 번 더" minlength="6" required />
        <p class="pw-msg" id="pwMsg"></p>
        <div class="pw-actions">
          <button type="button" class="ghost-btn" id="pwCancel">취소</button>
          <button type="submit" class="small-btn" id="pwSave">변경하기</button>
        </div>
      </form>`;
    document.body.appendChild(wrap);
    const close = () => wrap.remove();
    wrap.querySelector('#pwCancel').addEventListener('click', close);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = wrap.querySelector('#pwMsg');
      const oldPw = wrap.querySelector('#pwOld').value;
      const n1 = wrap.querySelector('#pwNew').value;
      const n2 = wrap.querySelector('#pwNew2').value;
      if (n1.length < 6) { msg.textContent = '새 비밀번호는 6자 이상이어야 해요.'; return; }
      if (n1 !== n2) { msg.textContent = '새 비밀번호 두 개가 서로 달라요.'; return; }
      if (n1 === oldPw) { msg.textContent = '지금 비밀번호와 다른 것으로 정해 주세요.'; return; }
      const btn = wrap.querySelector('#pwSave');
      btn.disabled = true; msg.textContent = '변경 중…';
      try {
        const user = auth.currentUser;
        const cred = EmailAuthProvider.credential(user.email, oldPw);
        await reauthenticateWithCredential(user, cred);
        await updatePassword(user, n1);
        close();
        alert('비밀번호가 변경되었어요. 다음 로그인부터 새 비밀번호를 사용하세요.');
      } catch (err) {
        const c = err?.code || '';
        msg.textContent = /wrong-password|invalid-credential/.test(c) ? '지금 비밀번호가 맞지 않아요.'
          : /too-many/.test(c) ? '시도가 너무 많아요. 잠시 후 다시 해 주세요.'
          : `변경 실패: ${err.message}`;
        btn.disabled = false;
      }
    });
    wrap.querySelector('#pwOld').focus();
  });

  // ===== 아래로 스크롤하면 상단 메뉴를 숨기고, 위로 올리면 다시 보여줌 (폰·노트북 모두) =====
  (() => {
    // 흔들림 방지: 같은 방향으로 충분히 스크롤했을 때만 바꾸고, 바뀐 직후엔 잠깐 쉰다
    let lastY = window.scrollY;
    let run = 0;            // 같은 방향으로 누적된 스크롤 거리 (아래 +, 위 -)
    let lockUntil = 0;
    let ticking = false;
    const HIDE_AFTER = 48, TOP_SAFE = 40; // 위로 올려도 안 나오고, 맨 위(40px 이내)에 와야 다시 보임
    const mq = window.matchMedia('(max-width: 820px)');
    const body = document.body;
    const set = (hidden) => {
      if (body.classList.contains('topbar-hidden') === hidden) return;
      body.classList.toggle('topbar-hidden', hidden);
      lockUntil = performance.now() + 380;
      run = 0;
    };
    const update = () => {
      ticking = false;
      const y = Math.max(0, window.scrollY);
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const diff = y - lastY;
      lastY = y;
      if (y < TOP_SAFE) { run = 0; set(false); return; }
      // 맨 아래에서 튕기는 구간(iOS 고무줄)과 거의 스크롤할 게 없는 화면은 무시
      if (maxY < 220 || y > maxY - 2) { run = 0; return; }
      if (performance.now() < lockUntil) return;
      if (!diff) return;
      run = (Math.sign(run) === Math.sign(diff)) ? run + diff : diff;
      if (run > HIDE_AFTER) set(true);
    };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    mq.addEventListener?.('change', () => { lastY = window.scrollY; run = 0; set(false); });

    // 탭을 눌러 화면이 바뀌면 메뉴를 다시 보이게
    document.addEventListener('click', (e) => { if (e.target.closest?.('.tab-btn')) { run = 0; set(false); } }, true);
  })();

  // ===== 점검 모드 (선생님 ON/OFF) =====
  const maintRef = doc(db, 'public', 'status');
  let maintenance = false;
  function applyMaintenance() {
    document.body.classList.toggle('maint-on', maintenance);
    if (!maintenance) document.body.classList.remove('maint-admin');
    const ab = document.getElementById('maintAdminBtn');
    if (ab) ab.textContent = document.body.classList.contains('maint-admin') ? '점검 화면으로' : '관리자 로그인';
    const sb = studentLoginForm?.querySelector('button[type="submit"]');
    if (sb) sb.disabled = maintenance;
    const st = document.getElementById('maintState');
    if (st) { st.textContent = maintenance ? '켜짐' : '꺼짐'; st.classList.toggle('maint-on', maintenance); }
    const mb = document.getElementById('maintBtn');
    if (mb) mb.textContent = maintenance ? '점검 끝내기' : '점검 시작';
    if (maintenance && currentSession?.role === 'student') {
      logoutBtn?.click();
      setTimeout(() => alert('점검이 시작되어 로그아웃되었어요. 잠시 뒤에 다시 들어와 주세요.'), 300);
    }
  }
  onSnapshot(maintRef, (snap) => { maintenance = Boolean(snap.data()?.maintenance); const th = snap.data()?.theme; if (th === 'winter' || th === 'spring') applyTheme(th); applyMaintenance(); }, (err) => console.warn('점검 상태를 읽지 못했어요:', err?.code));
  document.getElementById('maintAdminBtn')?.addEventListener('click', () => {
    const on = document.body.classList.toggle('maint-admin');
    if (on) setLoginRoleTab('teacher');
    document.getElementById('maintAdminBtn').textContent = on ? '점검 화면으로' : '관리자 로그인';
  });
  document.getElementById('maintBtn')?.addEventListener('click', async () => {
    if (currentSession?.role !== 'teacher') return;
    const next = !maintenance;
    if (next && !confirm('점검을 시작하면 접속 중인 모든 학생이 바로 로그아웃돼요. 시작할까요?')) return;
    try { await setDoc(maintRef, { maintenance: next, at: Date.now() }, { merge: true }); } catch (err) { alert(`점검 설정 실패: ${err.message}`); }
  });

  [['themeWinterBtn', 'winter'], ['themeSpringBtn', 'spring']].forEach(([id, t]) => {
    document.getElementById(id)?.addEventListener('click', async () => {
      if (currentSession?.role !== 'teacher') return;
      if (t === currentTheme) return;
      try { await setDoc(maintRef, { theme: t }, { merge: true }); applyTheme(t); } catch (err) { alert(`테마 변경 실패: ${err.message}`); }
    });
  });
  applyTheme(currentTheme);

  logoutBtn?.addEventListener('click', async () => {
    if (document.body.classList.contains('fs-room')) exitFsRoom();
    const leavingRole = currentSession?.role || null;
    const leavingStudentId = leavingRole === 'student' ? currentSession.studentId : null;
    const clearedTime = Date.now();

    stopPresenceHeartbeat();
    currentSession = null;
    previewItem = null;
    shalomToast?.classList.add('hidden');

    if (leavingStudentId) {
      setLocalClearedAt(leavingStudentId, clearedTime);
      students = students.map((s) => (
        s.id === leavingStudentId ? { ...s, online: false, lastSeen: 0, chatClearedAt: clearedTime } : s
      ));
      try {
        await updateDoc(doc(studentsColRef, leavingStudentId), {
          online: false,
          lastSeen: 0,
          chatClearedAt: clearedTime
        });
      } catch (err) {
        console.error('학생 로그아웃 처리 실패:', err);
      }
    } else if (leavingRole === 'teacher') {
      setLocalClearedAt('teacher', clearedTime);
      teacherChatClearedAt = clearedTime;
      try {
        await setDoc(classroomDocRef, { teacherChatClearedAt: clearedTime }, { merge: true });
      } catch (err) {
        console.error('교사 채팅 기준 저장 실패:', err);
      }
    }

    stopSync();
    await signOut(auth);
    document.body.classList.remove('maint-admin');
    applyMaintenance();
    mainApp?.classList.add('hidden');
    loginScreen?.classList.remove('hidden');
  });

  async function login(id, password, role) {
    if (role === 'student' && maintenance) { alert('지금은 점검 중이에요. 잠시 뒤에 다시 들어와 주세요.'); return; }
    try {
      let user = null;
      let usedVer = 1;
      if (role === 'teacher') {
        ({ user } = await signInWithEmailAndPassword(auth, toEmail(id), password));
        if (!(await getDoc(doc(db, 'teachers', user.uid))).exists()) throw new Error('권한 없음');
      } else {
        // 초기화된 계정이면 새 버전 이메일로 로그인된다. 마지막으로 성공한 버전을 먼저 시도.
        const key = `authVer:${id.trim().toLowerCase()}`;
        let hint = 1;
        try { hint = Number(localStorage.getItem(key)) || 1; } catch (e) { /* ignore */ }
        const order = [hint, ...[1, 2, 3, 4, 5].filter((v) => v !== hint)].filter((v) => v <= MAX_AUTH_VER);
        let lastErr = null;
        for (const ver of order) {
          try {
            const cred = await signInWithEmailAndPassword(auth, toEmailV(id, ver), password);
            if (!(await getDoc(doc(studentsColRef, cred.user.uid))).exists()) {
              await signOut(auth);
              lastErr = new Error('옛 계정');
              continue;
            }
            user = cred.user;
            usedVer = ver;
            break;
          } catch (err) {
            lastErr = err;
            if (/too-many-requests/.test(err?.code || '')) break;
          }
        }
        if (!user) throw lastErr || new Error('로그인 실패');
        try { localStorage.setItem(key, String(usedVer)); } catch (e) { /* ignore */ }
      }
      const loginTime = Date.now();
      setLocalClearedAt(role === 'teacher' ? 'teacher' : user.uid, loginTime);
      await startSync(role);
      currentSession = role === 'teacher' ? { role } : { role, studentId: user.uid };
      enterApp('classroom');
    } catch (err) {
      console.error(err);
      stopSync();
      await signOut(auth);
      alert(/too-many-requests/.test(err?.code || '')
        ? '시도가 너무 많아요. 잠시 후 다시 해 주세요.'
        : '로그인할 수 없습니다. 아이디와 비밀번호를 확인해 주세요.');
    }
  }

  [
    ['teacher', teacherLoginForm, 'teacherIdInput', teacherPinInput],
    ['student', studentLoginForm, 'studentIdInput', studentPinInput]
  ].forEach(([role, form, idField, pw]) => {
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = pw.value;
      pw.value = '';
      await login(document.getElementById(idField).value, password, role);
    });
  });

  classNameForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nextName = (classNameInput?.value || '').trim();
    if (!nextName) return;
    className = nextName;
    syncClassNameUI();
    await saveRoomConfig();
    alert(`부서/반 이름이 '${className}'(으)로 변경되었습니다.`);
  });

  addStudentForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (currentSession?.role !== 'teacher') return;
    if (students.length >= MAX_STUDENTS) return alert(`최대 ${MAX_STUDENTS}명까지 등록할 수 있습니다.`);
    const name = newStudentName.value.trim();
    const loginId = document.getElementById('newStudentLogin').value.trim();
    const female = addStudentForm.querySelector('input[name="newStudentGender"]:checked')?.value === 'female';
    if (!name || !/^[a-z0-9]{3,20}$/i.test(loginId)) return alert('이름과 아이디(영문·숫자 3~20자)를 확인해 주세요.');
    if (students.some((s) => normName(s.name) === normName(name))) return alert('같은 이름의 학생이 이미 있어요. 이름을 조금 다르게 적어 주세요 (예: 김하늘B).');
    try {
      let user;
      let created = false;
      try {
        ({ user } = await createUserWithEmailAndPassword(signupAuth, toEmail(loginId), newStudentPin.value));
        created = true;
      } catch (err) {
        if (err.code !== 'auth/email-already-in-use') throw err;
        ({ user } = await signInWithEmailAndPassword(signupAuth, toEmail(loginId), newStudentPin.value)
          .catch(() => { throw new Error('이미 있는 아이디입니다. 비밀번호가 다르면 콘솔에서 계정을 삭제해 주세요.'); }));
        if (user.uid === auth.currentUser.uid || students.some((s) => s.id === user.uid)) {
          throw new Error('이미 사용 중인 아이디입니다.');
        }
      }
      const spawn = getSeatSpawn(students.length);
      try {
        const batch = writeBatch(db);
        batch.set(doc(studentsColRef, user.uid), {
          name,
          authVer: 1,
          gender: female ? 'female' : 'male',
          coins: 0,
          x: spawn.x,
          z: spawn.z,
          rot: 0,
          chatClearedAt: 0,
          online: false,
          lastSeen: 0,
          ownedClothes: [...BASE_OWNED_IDS],
          avatar: {
            skin: female ? 'white' : 'cream',
            hair: female ? 'long-female' : 'short-male',
            hairColor: 'black',
            outfit: '',
            shoes: '',
            wings: ''
          }
        });
        batch.set(doc(accountsColRef, user.uid), { loginId: loginId.toLowerCase() });
        await batch.commit();
      } catch (err) {
        if (created) await user.delete();
        throw err;
      }
      addStudentForm.reset();
      alert(`${name} 학생 계정이 생성되었습니다.`);
    } catch (err) {
      alert(`계정 생성 실패: ${err.message}`);
    } finally {
      await signOut(signupAuth);
    }
  });

  // 비밀번호 초기화: 새 로그인 계정(무작위 6자리 임시 비밀번호)을 만들고 학생 정보를 그대로 옮긴 뒤 옛 정보를 지운다
  async function resetStudentPassword(stu, btn) {
    if (currentSession?.role !== 'teacher') return;
    if (isNoReset(stu)) return alert(`${stu.name} 계정은 비밀번호 초기화를 할 수 없어요.`);
    const loginId = loginIdOf(stu);
    if (!loginId) return alert('먼저 이 학생의 "아이디 입력"을 눌러 로그인 아이디를 등록해 주세요.');
    const curVer = Number(stu.authVer) || 1;
    if (curVer + 1 > MAX_AUTH_VER) return alert(`이 학생은 더 이상 초기화할 수 없어요 (최대 ${MAX_AUTH_VER - 1}번).`);
    if (!confirm(`${stu.name} 학생의 비밀번호를 새 임시 비밀번호로 초기화할까요?\n코인·옷·기록은 그대로 유지됩니다.`)) return;
    btn.disabled = true;
    const oldRef = doc(studentsColRef, stu.id);
    try {
      const snap = await getDoc(oldRef);
      if (!snap.exists()) throw new Error('학생 정보를 찾을 수 없어요.');
      const { loginId: _legacyId, ...raw } = snap.data();
      const tempPassword = makeTempPassword();
      // 이전에 중간에 멈춘 초기화로 이메일이 이미 있으면 다음 버전으로 넘어간다
      let uid = '';
      let newVer = curVer + 1;
      for (; newVer <= MAX_AUTH_VER; newVer += 1) {
        try {
          ({ user: { uid } } = await createUserWithEmailAndPassword(signupAuth, toEmailV(loginId, newVer), tempPassword));
          break;
        } catch (err) {
          if (err?.code !== 'auth/email-already-in-use') throw err;
        }
      }
      if (!uid) throw new Error(`더 이상 초기화할 수 없어요 (최대 ${MAX_AUTH_VER - 1}번).`);
      // 새 문서 만들기 + 옛 문서 지우기를 한 번에 (중간에 끊겨도 학생이 둘로 나뉘지 않게)
      const batch = writeBatch(db);
      batch.set(doc(studentsColRef, uid), { ...raw, authVer: newVer, online: false, lastSeen: 0 });
      batch.set(doc(accountsColRef, uid), { loginId: loginId.toLowerCase() });
      batch.delete(oldRef);
      batch.delete(doc(accountsColRef, stu.id));
      await batch.commit();
      alert(`${stu.name} 학생의 임시 비밀번호: ${tempPassword}\n\n이 번호는 다시 볼 수 없어요. 학생에게 직접 알려 주고, 로그인 후 "비밀번호 변경"으로 바꾸도록 안내해 주세요.`);
    } catch (err) {
      console.error('비번 초기화 실패:', err);
      alert(`초기화 실패: ${err.message}`);
    } finally {
      try { await signOut(signupAuth); } catch (e) { /* ignore */ }
      btn.disabled = false;
    }
  }

  function renderTeacherPanel() {
    if (!teacherStudentList) return;
    syncClassNameUI();
    updateQuizPrizeCard();
    teacherStudentList.innerHTML = '';
    students.forEach((stu) => {
      const li = document.createElement('li');
      li.className = 'student-row';

      const info = document.createElement('div');
      info.className = 'student-meta';
      const nameEl = document.createElement('strong');
      nameEl.textContent = stu.name;
      const genderText = stu.gender === 'female' ? '여' : '남';
      info.append(nameEl, ` (${genderText}) · ${stu.coins} 코인`);

      const idLine = document.createElement('div');
      idLine.className = 'student-login-id';
      if (loginIdOf(stu)) {
        idLine.textContent = `아이디: ${loginIdOf(stu)}`;
      } else {
        idLine.textContent = '아이디: (미등록) ';
        const setIdBtn = document.createElement('button');
        setIdBtn.type = 'button';
        setIdBtn.className = 'small-btn';
        setIdBtn.textContent = '아이디 입력';
        setIdBtn.addEventListener('click', async () => {
          const v = (prompt(`${stu.name} 학생의 로그인 아이디를 입력해 주세요 (영문·숫자 3~20자)`) || '').trim().toLowerCase();
          if (!v) return;
          if (!/^[a-z0-9]{3,20}$/.test(v)) return alert('영문·숫자 3~20자로 입력해 주세요.');
          try {
            await setDoc(doc(accountsColRef, stu.id), { loginId: v });
          } catch (err) {
            alert(`저장 실패: ${err.message}`);
          }
        });
        idLine.appendChild(setIdBtn);
      }
      info.appendChild(idLine);

      if (isStudentOnline(stu)) {
        const badge = document.createElement('span');
        badge.className = 'online-pill';
        badge.textContent = '온라인';
        info.appendChild(badge);
      }

      const actions = document.createElement('div');
      actions.className = 'coin-actions';

      [-1, 1, 5, 20].forEach((amount) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'small-btn';
        btn.textContent = amount > 0 ? `+${amount}` : `${amount}`;
        btn.disabled = amount < 0 && stu.coins <= 0;
        btn.addEventListener('click', async () => {
          try {
            await updateDoc(doc(studentsColRef, stu.id), { coins: increment(amount) });
          } catch (err) {
            alert(`코인 변경 실패: ${err.message}`);
          }
        });
        actions.appendChild(btn);
      });

      const directForm = document.createElement('div');
      directForm.className = 'coin-direct-form';

      const customInput = document.createElement('input');
      customInput.type = 'number';
      customInput.min = '1';
      customInput.max = '99999';
      customInput.placeholder = '직접 입력';
      customInput.className = 'coin-direct-input';

      const addCustomBtn = document.createElement('button');
      addCustomBtn.type = 'button';
      addCustomBtn.className = 'small-btn';
      addCustomBtn.textContent = '지급';
      addCustomBtn.addEventListener('click', async () => {
        const val = Math.floor(Number(customInput.value));
        if (!Number.isFinite(val) || val <= 0) {
          alert('1 이상의 코인 숫자를 입력해 주세요.');
          return;
        }
        try {
          await updateDoc(doc(studentsColRef, stu.id), { coins: increment(val) });
          customInput.value = '';
        } catch (err) {
          alert(`코인 지급 실패: ${err.message}`);
        }
      });

      const subCustomBtn = document.createElement('button');
      subCustomBtn.type = 'button';
      subCustomBtn.className = 'small-btn';
      subCustomBtn.textContent = '차감';
      subCustomBtn.disabled = stu.coins <= 0;
      subCustomBtn.addEventListener('click', async () => {
        const val = Math.floor(Number(customInput.value));
        if (!Number.isFinite(val) || val <= 0) {
          alert('차감할 코인 숫자를 입력해 주세요.');
          return;
        }
        const deduct = Math.min(val, stu.coins);
        try {
          await updateDoc(doc(studentsColRef, stu.id), { coins: increment(-deduct) });
          customInput.value = '';
        } catch (err) {
          alert(`코인 차감 실패: ${err.message}`);
        }
      });

      directForm.append(customInput, addCustomBtn, subCustomBtn);
      actions.appendChild(directForm);

      const bdWrap = document.createElement('span');
      bdWrap.className = 'bd-wrap';
      const [bm0, bd0] = /^\d{2}-\d{2}$/.test(String(stu.birthday || '')) ? String(stu.birthday).split('-') : ['', ''];
      const mkSel = (n, label, cur) => {
        const sl = document.createElement('select');
        sl.className = 'bd-sel';
        sl.innerHTML = `<option value="">${label}</option>` + Array.from({ length: n }, (_, i) => `<option value="${String(i + 1).padStart(2, '0')}">${i + 1}</option>`).join('');
        sl.value = cur;
        return sl;
      };
      const bdM = mkSel(12, '월', bm0), bdD = mkSel(31, '일', bd0);
      const saveBd = async () => {
        const v = bdM.value && bdD.value ? `${bdM.value}-${bdD.value}` : '';
        if ((bdM.value || bdD.value) && !v) return; // 월·일 둘 다 고르면 저장
        try { await updateDoc(doc(studentsColRef, stu.id), { birthday: v }); } catch (err) { alert(`생일 저장 실패: ${err.message}`); }
      };
      bdM.addEventListener('change', saveBd); bdD.addEventListener('change', saveBd);
      const bdLabel = document.createElement('span');
      bdLabel.className = 'bd-label'; bdLabel.textContent = '생일';
      bdWrap.append(bdLabel, bdM, bdD);
      actions.appendChild(bdWrap);

      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = 'small-btn';
      muteBtn.textContent = mutedIds.has(stu.id) ? '뮤트 해제' : '뮤트';
      muteBtn.addEventListener('click', () => toggleMute(stu));
      actions.appendChild(muteBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-btn danger-btn';
      delBtn.textContent = '삭제';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`${stu.name} 학생을 삭제할까요? 코인과 성경 아이템도 함께 삭제됩니다.`)) return;
        try {
          await deleteDoc(doc(studentsColRef, stu.id));
          await deleteDoc(doc(accountsColRef, stu.id)).catch(() => {});
        } catch (err) {
          console.error('학생 삭제 실패:', err);
          alert(`삭제 실패: ${err.message}`);
        }
      });
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'small-btn';
      resetBtn.textContent = isNoReset(stu) ? '초기화 불가' : '비번 초기화';
      if (isNoReset(stu)) resetBtn.disabled = true;
      resetBtn.addEventListener('click', () => resetStudentPassword(stu, resetBtn));
      actions.append(resetBtn, delBtn);

      li.append(info, actions);
      teacherStudentList.appendChild(li);
    });
  }

  function refreshActiveView() {
    try { paintBirthdayDday(); } catch (e) { /* ignore */ }
    if (!mainApp || mainApp.classList.contains('hidden')) return;
    if (classroomView && !classroomView.classList.contains('hidden')) {
      renderClassroom();
    } else if (studioView && !studioView.classList.contains('hidden')) {
      renderStudentStudio();
    } else if (teacherView && !teacherView.classList.contains('hidden')) {
      renderTeacherPanel();
    } else if (!document.getElementById('titleView')?.classList.contains('hidden')) {
      renderTitlesTab();
    } else if (!document.getElementById('hallView')?.classList.contains('hidden')) {
      renderHall();
    }
  }

  let unsubs = [];
  function stopSync() {
    unsubs.forEach((off) => off());
    unsubs = [];
    students = [];
    messages = [];
    knownOnlineIds = new Set();
    hasLoadedInitialStudents = false;
    loginIdById = new Map();
  }

  // 예전 학생 문서에 남아 있는 loginId 를 선생님 전용 accounts 로 옮기고 학생 문서에서는 지운다 (선생님 접속 때 한 번씩)
  let migratingLoginIds = false;
  async function migrateLegacyLoginIds(docs) {
    if (migratingLoginIds) return;
    const legacy = docs.filter((d) => typeof d.data().loginId === 'string' && d.data().loginId);
    if (!legacy.length) return;
    migratingLoginIds = true;
    try {
      const batch = writeBatch(db);
      legacy.forEach((d) => {
        batch.set(doc(accountsColRef, d.id), { loginId: d.data().loginId.toLowerCase() }, { merge: true });
        batch.update(d.ref, { loginId: deleteField() });
      });
      await batch.commit();
    } catch (err) {
      console.warn('로그인 아이디 옮기기 실패:', err);
    } finally {
      migratingLoginIds = false;
    }
  }

  function startSync(role) {
    stopSync();
    return new Promise((ready, fail) => {
      if (role === 'teacher') {
        unsubs.push(onSnapshot(accountsColRef, (snap) => {
          loginIdById = new Map(snap.docs.map((d) => [d.id, String(d.data().loginId || '')]));
          try { renderTeacherPanel(); } catch (e) { /* ignore */ }
        }, (err) => console.warn('아이디 목록을 읽지 못했어요:', err?.code)));
      }
      unsubs.push(onSnapshot(classroomDocRef, (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        className = data.className || className;
        const serverTeacherCleared = typeof data.teacherChatClearedAt === 'number' ? data.teacherChatClearedAt : 0;
        teacherChatClearedAt = Math.max(serverTeacherCleared, getLocalClearedAt('teacher'));
        quizPrizeMonths = Array.isArray(data.quizPrizeMonths) ? data.quizPrizeMonths : [];
        titleHolders = (data.titleHolders && typeof data.titleHolders === 'object') ? data.titleHolders : {};
        titleHistory = (data.titleHistory && typeof data.titleHistory === 'object') ? data.titleHistory : {};
        try { renderChat(); } catch (e) {}
        todayWord = (data.todayWord && typeof data.todayWord === 'object') ? data.todayWord : null;
        if (!document.getElementById('wordView')?.classList.contains('hidden') && document.getElementById('wordViewer')) renderWordViewer();
        syncClassNameUI();
        if (hasLoadedInitialStudents) refreshActiveView();
        renderChat();
        updateQuizPrizeCard();
      }));

      unsubs.push(onSnapshot(studentsColRef, (snap) => {
        const list = [];
        snap.docs.forEach((d, idx) => {
          list.push(normalizeStudent({ id: d.id, ...d.data() }, idx));
        });
        if (role === 'teacher') migrateLegacyLoginIds(snap.docs);
        const prevById = new Map(students.map((s) => [s.id, s]));
        const mine = getLoggedInStudent();
        const next = mine && list.find((s) => s.id === mine.id);
        if (next) Object.assign(next, { x: mine.x, z: mine.z, rot: mine.rot });
        students = list.slice(0, MAX_STUDENTS);

        applyPresenceChange(prevById);
        window.__handleEmoteSignals?.();

        syncClassNameUI();

        if (currentSession?.role === 'student' && !getLoggedInStudent()) {
          stopPresenceHeartbeat();
          stopSync();
          signOut(auth);
          currentSession = null;
          previewItem = null;
          mainApp?.classList.add('hidden');
          loginScreen?.classList.remove('hidden');
        } else {
          refreshActiveView();
        }
        ready();
      }, fail));

      unsubs.push(onSnapshot(mutesColRef, (snap) => {
        mutedIds = new Set(snap.docs.map((d) => d.id));
        syncMuteUI();
        renderChat();
        if (currentSession?.role === 'teacher') { try { renderTeacherPanel(); } catch (e) {} }
      }, () => {}));
      const msgQuery = query(messagesColRef, orderBy('createdAt', 'desc'), limit(60));
      unsubs.push(onSnapshot(msgQuery, (snap) => {
        const list = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        messages = list.reverse();
        renderChat();
      }));
    });
  }

  setInterval(() => {
    if (currentSession && studioView?.classList.contains('hidden')) refreshActiveView();
  }, 60000);

  // 연결이 갑자기 끊긴 친구도 빨리 사라지도록 15초마다 접속 상태를 다시 확인
  setInterval(() => {
    if (!currentSession || !hasLoadedInitialStudents) return;
    if (applyPresenceChange(null) && studioView?.classList.contains('hidden')) refreshActiveView();
  }, 15000);

  // 다른 앱/탭으로 20초 넘게 나가 있으면 오프라인 처리, 돌아오면 다시 온라인
  let hiddenTimer = null;
  document.addEventListener('visibilitychange', () => {
    if (currentSession?.role !== 'student') return;
    const id = currentSession.studentId;
    clearTimeout(hiddenTimer);
    if (document.hidden) {
      hiddenTimer = setTimeout(() => setStudentPresence(id, false), 20000);
    } else {
      setStudentPresence(id, true);
    }
  });

  window.addEventListener('pagehide', () => {
    if (currentSession?.role === 'student') setStudentPresence(currentSession.studentId, false);
  });

  syncClassNameUI();
});

/* ===== 로그인 화면: 로그인 카드 양옆에 남·여 캐릭터 (달리기) ===== */
(function initLoginHero() {
  const wrap = document.getElementById('loginHero3d');
  const loginEl = document.getElementById('loginScreen');
  if (!wrap || !loginEl) return;
  try {
    const T = THREE_LIB;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
    wrap.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const FOV = 28, DIST = 12;
    const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 60);
    camera.position.set(0, 0, DIST);
    scene.add(new T.HemisphereLight(0xffffff, 0xb9c4ff, 1.5));
    const sun = new T.DirectionalLight(0xfff1d0, 2.2);
    sun.position.set(3, 6, 8);
    scene.add(sun);

    const actors = [];
    const layout = () => {
      const w = wrap.clientWidth || 800;
      const h = wrap.clientHeight || 500;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const worldH = 2 * Math.tan((FOV * Math.PI) / 360) * DIST;
      const pxToWorld = worldH / h;
      const flank = w >= 1000;
      const hpx = flank ? Math.max(200, Math.min(320, h * 0.38)) : Math.min(h * 0.9, 170);
      const xoff = flank ? Math.min(w / 2 - 150, 430) : Math.min(w * 0.22, 80);
      actors.forEach((a) => {
        const k = (hpx * pxToWorld) / a.height;
        a.model.scale.setScalar(a.baseScale * k);
        a.holder.position.set(0, 0, 0);
        a.model.position.y = 0;
        a.holder.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(a.model);
        a.model.position.y += -b.min.y;
        a.holder.position.x = a.side * xoff * pxToWorld;
        a.holder.position.y = flank ? -hpx * pxToWorld * 0.42 : -h * pxToWorld * 0.5 + 6 * pxToWorld;
        a.yaw = -a.side * 0.55;
      });
    };

    const mixers = [];
    const loader = new GLTFLoader();
    [{ name: 'male', side: -1 }, { name: 'female', side: 1 }].forEach(async (sp) => {
      try {
        const gltf = await loader.loadAsync(`./${sp.name}.glb?v=224`);
        const model = cloneRig(gltf.scene);
        const baseScale = model.scale.x || 1;
        const size = new T.Box3().setFromObject(model).getSize(new T.Vector3());
        model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
        attachAvatarParts(model, sp.name, sp.name === 'male'
          ? { outfit: 'outfit_default_male' }
          : { outfit: 'outfit_default_female' });
        const holder = new T.Group();
        holder.add(model);
        scene.add(holder);
        const clip = T.AnimationClip.findByName(gltf.animations, 'Walking')
          || T.AnimationClip.findByName(gltf.animations, 'Running') || gltf.animations[0];
        if (clip) {
          clip.tracks.forEach((tr) => {
            if (tr.name.endsWith('.position')) {
              const v = tr.values;
              for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
            }
          });
          const mixer = new T.AnimationMixer(model);
          mixer.clipAction(clip).play();
          mixers.push(mixer);
        }
        actors.push({ holder, model, baseScale, height: size.y || 1, side: sp.side, yaw: 0, t: Math.random() * 6 });
        layout();
        wrap.classList.add('ready');
      } catch (e) { console.warn('login hero load failed', sp.name, e); }
    });

    layout();
    window.addEventListener('resize', layout);
    if (window.ResizeObserver) new ResizeObserver(layout).observe(wrap);

    const clock = new T.Clock();
    const tick = () => {
      if (loginEl.classList.contains('hidden')) { setTimeout(tick, 600); clock.getDelta(); return; }
      const dt = Math.min(clock.getDelta(), 0.05);
      mixers.forEach((m) => m.update(dt));
      tickWingVfx();
      actors.forEach((a) => { a.t += dt; a.holder.rotation.y = a.yaw + Math.sin(a.t * 1.1) * 0.12; });
      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    };
    tick();
  } catch (e) { console.warn('login hero init failed', e); }
})();

// 배경음악: 무한 반복, 켜기/끄기와 볼륨은 이 기기에 기억한다 (브라우저 규칙상 첫 클릭 뒤에 재생이 시작된다)
(function initBgm() {
  const btn = document.getElementById('bgmToggle');
  const vol = document.getElementById('bgmVolume');
  if (!btn || !vol) return;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 */ } }
  };
  const audio = new Audio('./bgm/bgm.mp3?v=224');
  audio.loop = true;
  audio.preload = 'none'; // 로그인 화면에서 3MB 를 미리 받지 않고, 재생할 때 조금씩 받는다
  let enabled = store.get('bgmOn') !== '0';
  let volume = Number(store.get('bgmVol'));
  if (!Number.isFinite(volume) || store.get('bgmVol') === null) volume = 0.35;
  audio.volume = Math.min(1, Math.max(0, volume));
  vol.value = String(Math.round(audio.volume * 100));
  const paint = () => { btn.setAttribute('aria-pressed', enabled ? 'true' : 'false'); };
  const tryPlay = () => {
    if (!enabled || document.hidden) return;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { /* 첫 클릭 전에는 막힐 수 있다 */ });
  };
  paint();
  tryPlay();
  const unlock = () => {
    tryPlay();
    if (!audio.paused) {
      ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.removeEventListener(ev, unlock, true));
    }
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, unlock, true));
  btn.addEventListener('click', () => {
    enabled = !enabled;
    store.set('bgmOn', enabled ? '1' : '0');
    paint();
    if (enabled) tryPlay(); else audio.pause();
  });
  vol.addEventListener('input', () => {
    audio.volume = Math.min(1, Math.max(0, Number(vol.value) / 100));
    store.set('bgmVol', String(audio.volume));
    if (audio.volume > 0 && !enabled) { enabled = true; store.set('bgmOn', '1'); paint(); tryPlay(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.pause(); else tryPlay();
  });
})();

// 생일 D-day: 생일 14일 전부터 당일까지, 교회 가는 날 바로 아래에 표시 (한국 시간 기준)
function paintBirthdayDday() {
  const el = document.getElementById('birthdayDday');
  if (!el) return;
  const k = kstNow();
  const today = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate());
  const list = [];
  (students || []).forEach((st) => {
    if (!/^\d{2}-\d{2}$/.test(String(st.birthday || ''))) return;
    const [bm, bd] = st.birthday.split('-').map(Number);
    for (const dy of [0, 1]) {
      const left = Math.round((Date.UTC(k.getUTCFullYear() + dy, bm - 1, bd) - today) / 86400000);
      if (left >= 0 && left <= 14) { list.push({ name: st.name, left }); break; }
    }
  });
  list.sort((a, b) => a.left - b.left || String(a.name).localeCompare(String(b.name), 'ko'));
  const shown = list.slice(0, 1); // 가장 가까운 한 명만 띠로 보여 주고, 나머지는 '+N' 을 누르면 펼친다
  const key = JSON.stringify([list]);
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  el.classList.toggle('hidden', !list.length);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const row = (b) => `<div class="bd-dday${b.left === 0 ? ' today' : ''}"><span class="bd-name">생일 ${esc(b.name)}</span><b class="dd-num">${b.left === 0 ? '오늘!' : `D-${b.left}`}</b></div>`;
  const rest = list.slice(1);
  el.innerHTML = '<div class="bd-line">' + shown.map(row).join('')
    + (rest.length ? `<button type="button" class="bd-more" aria-label="생일 더 보기">+${rest.length}</button>` : '') + '</div>'
    + (rest.length ? `<div class="bd-pop hidden">${rest.map(row).join('')}</div>` : '');
  const mb = el.querySelector('.bd-more'), pop = el.querySelector('.bd-pop');
  if (mb && pop) mb.addEventListener('click', (e) => { e.stopPropagation(); pop.classList.toggle('hidden'); });
}
document.addEventListener('click', () => document.querySelector('#birthdayDday .bd-pop')?.classList.add('hidden'));
setInterval(paintBirthdayDday, 20000);

// 교회 가는 날(매주 일요일) D-day: 오른쪽 위에 작게 표시 (한국 시간 기준)
(function initChurchDday() {
  const el = document.getElementById('churchDday');
  if (!el) return;
  const paint = () => {
    const k = new Date(Date.now() + 9 * 3600 * 1000);
    const dow = k.getUTCDay();
    const left = (7 - dow) % 7;
    const target = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + left));
    const label = `${target.getUTCMonth() + 1}/${target.getUTCDate()}(일)`;
    el.innerHTML = left === 0
      ? '<span class="dd-name">교회 가는 날</span><b class="dd-num today">D-DAY</b>'
      : `<span class="dd-name">교회 가는 날 ${label}</span><b class="dd-num">D-${left}</b>`;
  };
  paint();
  setInterval(paint, 60000);
})();
