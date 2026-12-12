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
  onSnapshot,
  runTransaction,
  increment
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

import {
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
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
const ONLINE_TIMEOUT_MS = 300000;
const HEARTBEAT_INTERVAL_MS = 120000;

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = initializeAuth(app, { persistence: inMemoryPersistence });
const signupAuth = initializeAuth(initializeApp(firebaseConfig, 'signup'), { persistence: inMemoryPersistence });
const toEmail = (id) => `${id.trim().toLowerCase()}@church.example`;
const classroomDocRef = doc(db, 'classrooms', 'main');
const studentsColRef = collection(db, 'classrooms', 'main', 'students');
const messagesColRef = collection(db, 'classrooms', 'main', 'messages');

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
  { id: 'brown', label: '브라운', color: '#9C6130' },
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
  { id: 'short-male', label: '짧은 남자머리', gender: 'male' },
  { id: 'mid-male', label: '중간 남자머리', gender: 'male' },
  { id: 'long-female', label: '여자 긴머리', gender: 'female' },
  { id: 'short-female', label: '여자 단발머리', gender: 'female' }
];

const VALID_HAIR_IDS = new Set(HAIR_OPTIONS.map((h) => h.id));

const CLOTHES_CATALOG = [
  // 상의
  { id: 'top-basic', category: 'top', slot: 'top', name: '기본 두루마기', color: '#4A77B5', pattern: 'cross', price: 0 },
  { id: 'top-rose', category: 'top', slot: 'top', name: '로즈 튜닉', color: '#E06D84', pattern: 'heart', price: 0 },
  { id: 'top-red', category: 'top', slot: 'top', name: '사랑의 붉은 겉옷', color: '#D9534F', pattern: 'trim', price: 3 },
  { id: 'top-mint', category: 'top', slot: 'top', name: '푸른 초장 조끼', color: '#3A9D8F', pattern: 'vest', price: 4 },
  { id: 'top-gold', category: 'top', slot: 'top', name: '별빛 찬양 티셔츠', color: '#E09F3E', pattern: 'star', price: 5 },
  { id: 'top-lavender', category: 'top', slot: 'top', name: '평안의 라벤더 로브', color: '#8B7EC8', pattern: 'stripeV', price: 6 },
  { id: 'top-stripe', category: 'top', slot: 'top', name: '갈릴리 바다 튜닉', color: '#2563EB', pattern: 'stripe', price: 7 },
  { id: 'top-royal', category: 'top', slot: 'top', name: '의의 흉배 갑옷', color: '#27272A', pattern: 'armor', price: 9 },
  { id: 'top-seraph-200', category: 'top', slot: 'top', name: '스랍의 불꽃 예복', color: '#F59E0B', pattern: 'armor', price: 200, legendary: true, auraEffect: 'flame' },

  // 하의
  { id: 'bottom-basic', category: 'bottom', slot: 'bottom', name: '기본 바지', color: '#2C3E50', pattern: 'pocket', price: 0 },
  { id: 'bottom-denim', category: 'bottom', slot: 'bottom', name: '광야 데님 바지', color: '#3B6998', pattern: 'stitch', price: 3 },
  { id: 'bottom-berry', category: 'bottom', slot: 'bottom', name: '석류빛 바지', color: '#7A2E4D', pattern: 'pocket', price: 4 },
  { id: 'bottom-khaki', category: 'bottom', slot: 'bottom', name: '시내산 카고 바지', color: '#6B705C', pattern: 'cargo', price: 5 },
  { id: 'bottom-skirt', category: 'bottom', slot: 'bottom', name: '은혜 플리츠 스커트', color: '#EC4899', pattern: 'pleat', price: 7 },
  { id: 'bottom-jogger', category: 'bottom', slot: 'bottom', name: '믿음의 경주 팬츠', color: '#4B5563', pattern: 'sideLine', price: 8 },
  { id: 'bottom-celestial-200', category: 'bottom', slot: 'bottom', name: '천국 별빛 하의', color: '#312E81', pattern: 'sideLine', price: 200, legendary: true, auraEffect: 'sparkle' },

  // 한벌옷 (드레스 3종)
  { id: 'dress-pure', category: 'dress', slot: 'dress', name: '순백 예배 드레스', color: '#FFFFFF', price: 12 },
  { id: 'dress-sky', category: 'dress', slot: 'dress', name: '하늘빛 찬양 드레스', color: '#7DD3FC', price: 18 },
  { id: 'dress-royal-200', category: 'dress', slot: 'dress', name: '영광의 황금 드레스', color: '#FDE047', price: 200, legendary: true, auraEffect: 'royalAura' },

  // 신발 / 목걸이 / 팔찌·시계
  { id: 'shoes-basic', category: 'fashion', slot: 'shoes', name: '기본 운동화', color: '#FFFFFF', price: 0 },
  { id: 'shoes-red', category: 'fashion', slot: 'shoes', name: '열정의 레드 스니커즈', color: '#DC2626', price: 6 },
  { id: 'shoes-gold', category: 'fashion', slot: 'shoes', name: '영광의 골드 부츠', color: '#F59E0B', price: 16, legendary: true },
  { id: 'shoes-wing', category: 'fashion', slot: 'shoes', name: '날개 슈즈', color: '#E0F2FE', price: 24, legendary: true },

  { id: 'neck-cross', category: 'fashion', slot: 'neck', name: '은혜 십자가 목걸이', color: '#FBBF24', price: 7 },
  { id: 'neck-pearl', category: 'fashion', slot: 'neck', name: '순결 진주 목걸이', color: '#F8FAFC', price: 10 },
  { id: 'neck-star', category: 'fashion', slot: 'neck', name: '새벽별 메달 목걸이', color: '#38BDF8', price: 18, legendary: true },

  { id: 'wrist-band', category: 'fashion', slot: 'wrist', name: '믿음 팔찌', color: '#10B981', price: 5 },
  { id: 'wrist-watch', category: 'fashion', slot: 'wrist', name: '시간관리 시계', color: '#1E293B', price: 9 },
  { id: 'wrist-gold', category: 'fashion', slot: 'wrist', name: '왕의 황금 시계', color: '#FACC15', price: 20, legendary: true },

  // 성물 & 악세사리
  { id: 'hat-cap', category: 'accessory', slot: 'hat', name: '순례자 캡', color: '#1E3A8A', price: 5 },
  { id: 'hat-beanie', category: 'accessory', slot: 'hat', name: '헐몬산 니트 비니', color: '#DC2626', price: 6 },
  { id: 'hat-bunny', category: 'accessory', slot: 'hat', name: '어린양 귀 머리띠', color: '#F9A8D4', price: 8 },
  { id: 'hat-bear', category: 'accessory', slot: 'hat', name: '사자 갈기 머리띠', color: '#92400E', price: 8 },
  { id: 'hat-crown', category: 'accessory', slot: 'hat', name: '생명의 금 면류관', color: '#FBBF24', price: 18, legendary: true },

  { id: 'hand-bat', category: 'accessory', slot: 'hand', name: '목자의 지팡이', color: '#C68B59', price: 6 },
  { id: 'hand-carrot', category: 'accessory', slot: 'hand', name: '만나 횃불', color: '#F97316', price: 8 },
  { id: 'hand-sword', category: 'accessory', slot: 'hand', name: '말씀의 목검', color: '#94A3B8', price: 9 },
  { id: 'hand-wand', category: 'accessory', slot: 'hand', name: '새벽별 지팡이', color: '#F472B6', price: 10 },
  { id: 'hand-paladin', category: 'accessory', slot: 'hand', name: '구원의 빛의 검', color: '#38BDF8', price: 25, legendary: true },
  { id: 'hand-trident', category: 'accessory', slot: 'hand', name: '생수의 삼지창', color: '#10B981', price: 32, legendary: true },
  { id: 'hand-mjolnir', category: 'accessory', slot: 'hand', name: '반석을 치는 망치', color: '#60A5FA', price: 40, legendary: true },
  { id: 'hand-dragonsword', category: 'accessory', slot: 'hand', name: '불기둥 대검', color: '#EF4444', price: 55, legendary: true },

  { id: 'back-cape-red', category: 'accessory', slot: 'back', name: '다윗의 붉은 망토', color: '#DC2626', price: 12 },
  { id: 'back-wing-fairy', category: 'accessory', slot: 'back', name: '에덴의 빛나비 날개', color: '#C084FC', price: 28, legendary: true },
  { id: 'back-wing-angel', category: 'accessory', slot: 'back', name: '스랍의 순백 날개', color: '#F8FAFC', price: 35, legendary: true },
  { id: 'back-wing-dragon', category: 'accessory', slot: 'back', name: '시온의 수호 날개', color: '#6D28D9', price: 45, legendary: true },
  { id: 'back-cape-glow', category: 'accessory', slot: 'back', name: '영광의 황금 망토', color: '#FDE047', price: 50, legendary: true },
  { id: 'back-wing-galaxy', category: 'accessory', slot: 'back', name: '창공의 별빛 날개', color: '#312E81', price: 65, legendary: true },
  { id: 'back-wing-phoenix', category: 'accessory', slot: 'back', name: '부활의 불꽃 날개', color: '#FB7185', price: 80, legendary: true },
  { id: 'back-wing-thunder', category: 'accessory', slot: 'back', name: '시내산 천둥 날개', color: '#0284C7', price: 95, legendary: true },

  // 탈것
  { id: 'mount-kickboard', category: 'mount', slot: 'mount', name: '성실 킥보드', color: '#0EA5E9', price: 20 },
  { id: 'mount-skateboard', category: 'mount', slot: 'mount', name: '빛의 스케이트보드', color: '#F97316', price: 25 },
  { id: 'mount-lamb', category: 'mount', slot: 'mount', name: '온유한 어린양', color: '#FFFBEB', price: 25 },
  { id: 'mount-donkey', category: 'mount', slot: 'mount', name: '시온의 흰 나귀', color: '#F8FAFC', price: 30 },
  { id: 'mount-cloud', category: 'mount', slot: 'mount', name: '시내산 영광의 구름', color: '#E0F2FE', price: 500, legendary: true },
  { id: 'mount-chariot', category: 'mount', slot: 'mount', name: '엘리야의 불말과 불수레', color: '#F59E0B', price: 500, legendary: true },
  { id: 'mount-throne', category: 'mount', slot: 'mount', name: '새 예루살렘 천사 보좌', color: '#FACC15', price: 1000, legendary: true },

  // 시즌 한정 슬롯
  { id: 'season-coming-1', category: 'accessory', slot: 'hat', name: '시즌 한정 머리', color: '#CBD5E1', price: 999, comingSoon: true },
  { id: 'season-coming-2', category: 'accessory', slot: 'hand', name: '시즌 한정 손', color: '#CBD5E1', price: 999, comingSoon: true },
  { id: 'season-coming-3', category: 'accessory', slot: 'back', name: '시즌 한정 날개', color: '#CBD5E1', price: 999, comingSoon: true },
  { id: 'season-coming-4', category: 'dress', slot: 'dress', name: '시즌 한정 드레스', color: '#CBD5E1', price: 999, comingSoon: true }
];

const SLOT_LABELS = {
  top: '상의',
  bottom: '하의',
  dress: '드레스',
  shoes: '신발',
  neck: '목걸이',
  wrist: '팔찌/시계',
  hand: '손 / 성물',
  hat: '머리 악세사리',
  back: '날개 / 망토',
  mount: '탈것'
};

const ITEM_CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'dress', label: '드레스' },
  { id: 'top', label: '상의' },
  { id: 'bottom', label: '하의' },
  { id: 'fashion', label: '신발·목걸이·시계' },
  { id: 'accessory', label: '성물 & 악세사리' },
  { id: 'mount', label: '탈것' }
];

const BASE_OWNED_IDS = ['top-basic', 'top-rose', 'bottom-basic', 'shoes-basic'];

// ========================
// 2D 일러스트 레이어 합성 엔진
// (assets/parts/*.png 파일이 있으면 자동 오버레이, 없으면 벡터 일러스트 폴백)
// ========================
function renderItemThumbnailHTML(item) {
  const c = item.color || '#60A5FA';
  const stroke = '#0F172A';
  let fallbackSvg = '';

  if (item.slot === 'top' || item.slot === 'dress') {
    const isDress = item.slot === 'dress';
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M22 14 L32 19 L42 14 L52 22 L47 31 L42 28 L42 ${isDress ? '54' : '48'} L22 ${isDress ? '54' : '48'} L22 28 L17 31 L12 22 Z"
              fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
        ${isDress ? '<path d="M22 36 H42" stroke="#FBBF24" stroke-width="2.5"/>' : ''}
        ${item.pattern === 'cross' ? '<path d="M32 25v14M27 30h10" stroke="#FFF" stroke-width="2.5" stroke-linecap="round"/>' : ''}
        ${item.pattern === 'heart' ? '<circle cx="32" cy="32" r="4.5" fill="#FFF1F2"/>' : ''}
        ${item.pattern === 'star' ? '<circle cx="32" cy="32" r="5" fill="#FEF08A"/>' : ''}
        ${item.pattern === 'armor' ? '<rect x="27" y="24" width="10" height="15" rx="2" fill="none" stroke="#FACC15" stroke-width="2"/>' : ''}
      </svg>
    `;
  } else if (item.slot === 'bottom') {
    const isSkirt = item.pattern === 'pleat';
    fallbackSvg = isSkirt ? `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <polygon points="20,18 44,18 52,48 12,48" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>
    ` : `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M20 16 H44 L47 50 H35 L32 32 L29 50 H17 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>
    `;
  } else if (item.slot === 'shoes') {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M16 28 H32 L38 36 H50 A5 5 0 0 1 55 41 V46 H14 V32 A4 4 0 0 1 18 28 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>
    `;
  } else if (item.slot === 'neck') {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M18 16 Q32 42 46 16" fill="none" stroke="#FBBF24" stroke-width="3" stroke-linecap="round"/>
        <circle cx="32" cy="39" r="7" fill="${c}" stroke="${stroke}" stroke-width="2"/>
      </svg>
    `;
  } else if (item.slot === 'wrist') {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="25" y="12" width="14" height="40" rx="4" fill="${c}" stroke="${stroke}" stroke-width="2.2"/>
        <rect x="21" y="22" width="22" height="20" rx="5" fill="#FBBF24" stroke="${stroke}" stroke-width="2.2"/>
      </svg>
    `;
  } else if (item.slot === 'hat') {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M16 38 A16 16 0 0 1 48 38 Z" fill="${c}" stroke="${stroke}" stroke-width="2.5"/>
        <rect x="12" y="37" width="42" height="6" rx="3" fill="${c}" stroke="${stroke}" stroke-width="2.2"/>
      </svg>
    `;
  } else if (item.slot === 'hand') {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <line x1="20" y1="48" x2="44" y2="16" stroke="${c}" stroke-width="6" stroke-linecap="round"/>
        <circle cx="44" cy="16" r="6" fill="#FEF08A" stroke="${stroke}" stroke-width="2"/>
      </svg>
    `;
  } else if (item.slot === 'back') {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M30 32 C16 14 8 22 14 38 C18 46 26 42 30 36 Z" fill="${c}" stroke="${stroke}" stroke-width="2.2"/>
        <path d="M34 32 C48 14 56 22 50 38 C46 46 38 42 34 36 Z" fill="${c}" stroke="${stroke}" stroke-width="2.2"/>
      </svg>
    `;
  } else {
    fallbackSvg = `
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <ellipse cx="32" cy="34" rx="20" ry="12" fill="${c}" stroke="${stroke}" stroke-width="2.5"/>
        <circle cx="22" cy="46" r="4" fill="#334155"/>
        <circle cx="42" cy="46" r="4" fill="#334155"/>
      </svg>
    `;
  }

  return `
    ${fallbackSvg}
    <img src="./assets/parts/${item.id}.png" alt="" onerror="this.remove()" />
  `;
}

function build2DAvatarHTML(avatarData) {
  const skinObj = SKIN_OPTIONS.find((s) => s.id === avatarData?.skin) || SKIN_OPTIONS[0];
  const hairColorObj = HAIR_COLOR_OPTIONS.find((c) => c.id === avatarData?.hairColor) || HAIR_COLOR_OPTIONS[0];
  const topObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.top && !c.comingSoon) || CLOTHES_CATALOG[0];
  const bottomObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.bottom && !c.comingSoon)
    || CLOTHES_CATALOG.find((c) => c.id === 'bottom-basic');
  const dressObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.dress && !c.comingSoon) || null;
  const shoesObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.shoes && !c.comingSoon)
    || CLOTHES_CATALOG.find((c) => c.id === 'shoes-basic');

  const neckId = avatarData?.neck || '';
  const wristId = avatarData?.wrist || '';
  const hairId = avatarData?.hair || 'short-male';
  const handId = avatarData?.hand || '';
  const hatId = avatarData?.hat || '';
  const backId = avatarData?.back || '';
  const mountId = avatarData?.mount || '';

  const backItem = CLOTHES_CATALOG.find((c) => c.id === backId);
  const handItem = CLOTHES_CATALOG.find((c) => c.id === handId);
  const neckItem = CLOTHES_CATALOG.find((c) => c.id === neckId);
  const wristItem = CLOTHES_CATALOG.find((c) => c.id === wristId);

  const hasLegendary200 =
    (dressObj && dressObj.price >= 200) ||
    (topObj && topObj.price >= 200) ||
    (bottomObj && bottomObj.price >= 200);
  const isFlameAura = topObj?.auraEffect === 'flame';

  const riderOffsetY = mountId ? -16 : 0;
  const line = '#2B1B12';

  // 1. 뒤 레이어: 날개 / 망토 & 뒷머리
  let backLayer = '';
  if (backId === 'back-cape-red' || backId === 'back-cape-glow') {
    const capeFill = backId === 'back-cape-glow' ? '#FDE047' : '#DC2626';
    backLayer += `<polygon points="74,108 126,108 142,188 58,188" fill="${capeFill}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>`;
  } else if (backId) {
    const wc = backItem?.color || '#F8FAFC';
    const isDragon = backId === 'back-wing-dragon' || backId === 'back-wing-phoenix';
    backLayer += isDragon
      ? `<path d="M78 118 L24 88 L36 122 L22 142 L56 146 L78 138 Z" fill="${wc}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>
         <path d="M122 118 L176 88 L164 122 L178 142 L144 146 L122 138 Z" fill="${wc}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>`
      : `<path d="M78 116 C34 80 18 112 36 138 C46 152 66 146 78 138 Z" fill="${wc}" stroke="${line}" stroke-width="3"/>
         <path d="M122 116 C166 80 182 112 164 138 C154 152 134 146 122 138 Z" fill="${wc}" stroke="${line}" stroke-width="3"/>`;
  }

  if (hairId === 'long-female') {
    backLayer += `<path d="M62 66 C56 105 56 132 64 142 H136 C144 132 144 105 138 66 Z" fill="${hairColorObj.color}" stroke="${line}" stroke-width="3"/>`;
  } else if (hairId === 'short-female') {
    backLayer += `<path d="M62 66 C58 92 60 110 66 116 H134 C140 110 142 92 138 66 Z" fill="${hairColorObj.color}" stroke="${line}" stroke-width="3"/>`;
  }

  // 2. 다리 & 신발
  const isSkirt = !dressObj && bottomObj.pattern === 'pleat';
  let legsLayer = `
    <rect x="81" y="156" width="14" height="34" rx="6" fill="${skinObj.color}" stroke="${line}" stroke-width="2.8"/>
    <rect x="105" y="156" width="14" height="34" rx="6" fill="${skinObj.color}" stroke="${line}" stroke-width="2.8"/>
    <rect x="76" y="184" width="22" height="13" rx="6" fill="${shoesObj.color}" stroke="${line}" stroke-width="2.8"/>
    <rect x="102" y="184" width="22" height="13" rx="6" fill="${shoesObj.color}" stroke="${line}" stroke-width="2.8"/>
  `;
  if (shoesObj.id === 'shoes-wing') {
    legsLayer += `
      <polygon points="76,188 64,182 70,192" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
      <polygon points="124,188 136,182 130,192" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
    `;
  }

  // 3. 의상 (드레스 vs 상하의)
  let outfitLayer = '';
  const sleeveColor = dressObj ? dressObj.color : topObj.color;
  if (dressObj) {
    outfitLayer += `
      <path d="M74 108 H126 L138 176 H62 Z" fill="${dressObj.color}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>
      <rect x="74" y="138" width="52" height="7" rx="3" fill="#FBBF24"/>
    `;
  } else {
    if (isSkirt) {
      outfitLayer += `<polygon points="75,142 125,142 134,170 66,170" fill="${bottomObj.color}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>`;
    } else {
      outfitLayer += `
        <path d="M76 142 H124 L126 172 H103 L100 156 L97 172 H74 Z" fill="${bottomObj.color}" stroke="${line}" stroke-width="3" stroke-linejoin="round"/>
      `;
    }
    outfitLayer += `<rect x="74" y="106" width="52" height="42" rx="12" fill="${topObj.color}" stroke="${line}" stroke-width="3"/>`;
    if (topObj.pattern === 'cross') {
      outfitLayer += `<path d="M100 115v22M92 123h16" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>`;
    } else if (topObj.pattern === 'heart') {
      outfitLayer += `<circle cx="100" cy="126" r="6" fill="#FFF1F2"/>`;
    } else if (topObj.pattern === 'star') {
      outfitLayer += `<polygon points="100,116 103,123 110,123 104,128 106,135 100,130 94,135 96,128 90,123 97,123" fill="#FEF08A"/>`;
    } else if (topObj.pattern === 'armor') {
      outfitLayer += `<rect x="82" y="112" width="36" height="30" rx="6" fill="none" stroke="#FACC15" stroke-width="2.5"/>`;
    } else if (topObj.pattern === 'vest') {
      outfitLayer += `<rect x="95" y="107" width="10" height="40" fill="rgba(255,255,255,0.28)"/>`;
    }
  }

  // 4. 팔, 손, 팔찌/시계, 목걸이
  let armsLayer = `
    <rect x="58" y="109" width="15" height="32" rx="7.5" transform="rotate(14 65 112)" fill="${sleeveColor}" stroke="${line}" stroke-width="2.8"/>
    <circle cx="59" cy="143" r="7.5" fill="${skinObj.color}" stroke="${line}" stroke-width="2.5"/>
    <rect x="127" y="109" width="15" height="32" rx="7.5" transform="rotate(-14 135 112)" fill="${sleeveColor}" stroke="${line}" stroke-width="2.8"/>
    <circle cx="141" cy="143" r="7.5" fill="${skinObj.color}" stroke="${line}" stroke-width="2.5"/>
  `;

  if (wristId) {
    armsLayer += `<rect x="132" y="132" width="15" height="6" rx="2" transform="rotate(-14 139 135)" fill="${wristItem?.color || '#FBBF24'}" stroke="${line}" stroke-width="1.8"/>`;
  }

  if (neckId) {
    armsLayer += `
      <path d="M84 107 Q100 124 116 107" fill="none" stroke="#FBBF24" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="100" cy="119" r="4.5" fill="${neckItem?.color || '#FBBF24'}" stroke="${line}" stroke-width="1.6"/>
    `;
  }

  // 5. 얼굴 & 앞머리
  let headLayer = `
    <circle cx="100" cy="72" r="36" fill="${skinObj.color}" stroke="${line}" stroke-width="3"/>
    <ellipse cx="83" cy="80" rx="5.5" ry="3.2" fill="#FF8FA3" opacity="0.55"/>
    <ellipse cx="117" cy="80" rx="5.5" ry="3.2" fill="#FF8FA3" opacity="0.55"/>
    <ellipse cx="88" cy="72" rx="4" ry="5" fill="#2B1B12"/>
    <circle cx="89.5" cy="70" r="1.5" fill="#FFFFFF"/>
    <ellipse cx="112" cy="72" rx="4" ry="5" fill="#2B1B12"/>
    <circle cx="113.5" cy="70" r="1.5" fill="#FFFFFF"/>
    <path d="M94 82 Q100 88 106 82" fill="none" stroke="#2B1B12" stroke-width="2.6" stroke-linecap="round"/>
  `;

  if (hairId === 'mid-male') {
    headLayer += `<path d="M64 68 C64 38 136 38 136 68 C126 54 114 62 104 54 C92 64 78 54 64 68 Z" fill="${hairColorObj.color}" stroke="${line}" stroke-width="2.8" stroke-linejoin="round"/>`;
  } else if (hairId === 'long-female' || hairId === 'short-female') {
    headLayer += `<path d="M64 70 C64 36 136 36 136 70 C128 52 112 52 100 58 C88 52 72 52 64 70 Z" fill="${hairColorObj.color}" stroke="${line}" stroke-width="2.8" stroke-linejoin="round"/>`;
  } else {
    headLayer += `
      <path d="M64 66 C66 36 134 36 136 66 C122 50 78 50 64 66 Z" fill="${hairColorObj.color}" stroke="${line}" stroke-width="2.8" stroke-linejoin="round"/>
      <polygon points="95,37 100,26 106,37" fill="${hairColorObj.color}" stroke="${line}" stroke-width="2.2"/>
    `;
  }

  // 6. 머리 악세사리
  let hatLayer = '';
  if (hatId === 'hat-cap') {
    hatLayer = `
      <path d="M66 54 A34 26 0 0 1 134 54 Z" fill="#1E3A8A" stroke="${line}" stroke-width="2.8"/>
      <rect x="64" y="51" width="76" height="8" rx="4" fill="#2563EB" stroke="${line}" stroke-width="2.5"/>
    `;
  } else if (hatId === 'hat-beanie') {
    hatLayer = `
      <path d="M65 55 A35 28 0 0 1 135 55 Z" fill="#DC2626" stroke="${line}" stroke-width="2.8"/>
      <circle cx="100" cy="24" r="8" fill="#FEF2F2" stroke="${line}" stroke-width="2.5"/>
    `;
  } else if (hatId === 'hat-bunny') {
    hatLayer = `
      <rect x="80" y="12" width="11" height="30" rx="5.5" transform="rotate(-10 85 38)" fill="#F9A8D4" stroke="${line}" stroke-width="2.5"/>
      <rect x="109" y="12" width="11" height="30" rx="5.5" transform="rotate(10 115 38)" fill="#F9A8D4" stroke="${line}" stroke-width="2.5"/>
    `;
  } else if (hatId === 'hat-bear') {
    hatLayer = `
      <circle cx="74" cy="40" r="11" fill="#92400E" stroke="${line}" stroke-width="2.5"/>
      <circle cx="74" cy="40" r="5.5" fill="#FDE68A"/>
      <circle cx="126" cy="40" r="11" fill="#92400E" stroke="${line}" stroke-width="2.5"/>
      <circle cx="126" cy="40" r="5.5" fill="#FDE68A"/>
    `;
  } else if (hatId === 'hat-crown') {
    hatLayer = `
      <polygon points="76,42 80,20 91,32 100,17 109,32 120,20 124,42" fill="#FBBF24" stroke="${line}" stroke-width="2.6" stroke-linejoin="round"/>
    `;
  }

  // 7. 손 성물
  let handLayer = '';
  if (handId) {
    const hc = handItem?.color || '#C68B59';
    if (handId === 'hand-sword' || handId === 'hand-paladin' || handId === 'hand-dragonsword') {
      handLayer = `
        <g transform="translate(52,142) rotate(-28)">
          <rect x="-4" y="-52" width="8" height="44" rx="2" fill="${hc}" stroke="${line}" stroke-width="2.2"/>
          <rect x="-12" y="-10" width="24" height="6" rx="2" fill="#FBBF24" stroke="${line}" stroke-width="2"/>
          <rect x="-3" y="-4" width="6" height="14" rx="2" fill="#78350F" stroke="${line}" stroke-width="2"/>
        </g>
      `;
    } else if (handId === 'hand-trident') {
      handLayer = `
        <g transform="translate(52,142) rotate(-20)">
          <line x1="0" y1="12" x2="0" y2="-54" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M-10 -44 V-56 M0 -44 V-62 M10 -44 V-56 M-10 -44 H10" fill="none" stroke="#10B981" stroke-width="3.5" stroke-linecap="round"/>
        </g>
      `;
    } else if (handId === 'hand-mjolnir') {
      handLayer = `
        <g transform="translate(52,142) rotate(-25)">
          <line x1="0" y1="10" x2="0" y2="-36" stroke="#78350F" stroke-width="5" stroke-linecap="round"/>
          <rect x="-16" y="-52" width="32" height="18" rx="4" fill="#60A5FA" stroke="${line}" stroke-width="2.4"/>
        </g>
      `;
    } else {
      handLayer = `
        <g transform="translate(54,142) rotate(-22)">
          <line x1="0" y1="12" x2="0" y2="-48" stroke="${hc}" stroke-width="5" stroke-linecap="round"/>
          ${handId === 'hand-wand' || handId === 'hand-carrot' ? `<circle cx="0" cy="-50" r="8" fill="${hc}" stroke="${line}" stroke-width="2"/>` : ''}
        </g>
      `;
    }
  }

  // 8. 탈것 레이어 (하단)
  let mountLayer = '';
  if (mountId === 'mount-kickboard' || mountId === 'mount-skateboard') {
    const mc = mountId === 'mount-kickboard' ? '#0EA5E9' : '#F97316';
    mountLayer = `
      <rect x="52" y="182" width="96" height="9" rx="4.5" fill="${mc}" stroke="${line}" stroke-width="2.5"/>
      <circle cx="66" cy="195" r="7" fill="#334155" stroke="${line}" stroke-width="2"/>
      <circle cx="134" cy="195" r="7" fill="#334155" stroke="${line}" stroke-width="2"/>
      ${mountId === 'mount-kickboard' ? `<line x1="134" y1="182" x2="138" y2="128" stroke="#CBD5E1" stroke-width="4" stroke-linecap="round"/>` : ''}
    `;
  } else if (mountId === 'mount-lamb' || mountId === 'mount-donkey') {
    const bodyFill = mountId === 'mount-lamb' ? '#FFFBEB' : '#F1F5F9';
    mountLayer = `
      <rect x="68" y="184" width="10" height="22" rx="4" fill="${bodyFill}" stroke="${line}" stroke-width="2.4"/>
      <rect x="120" y="184" width="10" height="22" rx="4" fill="${bodyFill}" stroke="${line}" stroke-width="2.4"/>
      <ellipse cx="100" cy="172" rx="42" ry="20" fill="${bodyFill}" stroke="${line}" stroke-width="2.8"/>
      <circle cx="138" cy="154" r="15" fill="${bodyFill}" stroke="${line}" stroke-width="2.8"/>
      <circle cx="143" cy="151" r="2.5" fill="#2B1B12"/>
    `;
  } else if (mountId === 'mount-cloud') {
    mountLayer = `
      <ellipse cx="100" cy="186" rx="58" ry="18" fill="#E0F2FE" stroke="#38BDF8" stroke-width="2.5"/>
      <circle cx="72" cy="180" r="16" fill="#FFFFFF"/>
      <circle cx="100" cy="176" r="20" fill="#FFFFFF"/>
      <circle cx="128" cy="180" r="16" fill="#FFFFFF"/>
    `;
  } else if (mountId === 'mount-chariot') {
    mountLayer = `
      <rect x="46" y="164" width="108" height="26" rx="8" fill="#F59E0B" stroke="${line}" stroke-width="2.8"/>
      <circle cx="72" cy="192" r="14" fill="none" stroke="#FDE047" stroke-width="4"/>
      <circle cx="128" cy="192" r="14" fill="none" stroke="#FDE047" stroke-width="4"/>
      <polygon class="fx-flame" points="42,176 30,162 48,168" fill="#FF5722"/>
    `;
  } else if (mountId === 'mount-throne') {
    mountLayer = `
      <ellipse cx="100" cy="192" rx="64" ry="14" fill="#FACC15" stroke="#B45309" stroke-width="2.5"/>
      <circle cx="100" cy="120" r="66" fill="none" stroke="#FEF08A" stroke-width="3" stroke-dasharray="8 6" opacity="0.7"/>
    `;
  }

  // 9. 200코인 이상 전설 오라 이펙트
  let auraLayer = '';
  if (hasLegendary200) {
    const auraColor = isFlameAura ? '#FB923C' : '#38BDF8';
    auraLayer = `
      <ellipse class="fx-aura-ring" cx="100" cy="198" rx="54" ry="12" fill="none" stroke="${auraColor}" stroke-width="3.5"/>
      ${isFlameAura
        ? `<polygon class="fx-flame" points="54,148 48,128 62,140" fill="#FF9100"/>
           <polygon class="fx-flame" points="146,148 152,128 138,140" fill="#FF3D00"/>`
        : `<circle cx="48" cy="116" r="4" fill="#FEF08A"/>
           <circle cx="152" cy="108" r="4" fill="#7DD3FC"/>`
      }
    `;
  }

  // 장착된 파츠별 투명 PNG 이미지 오버레이 (assets/parts/*.png)
  const equippedPngIds = [
    backId,
    mountId,
    `head-${hairId}-${hairColorObj.id}`,
    dressObj?.id,
    !dressObj ? bottomObj?.id : '',
    !dressObj ? topObj?.id : '',
    shoesObj?.id,
    neckId,
    wristId,
    hatId,
    handId
  ].filter(Boolean);

  const pngOverlays = equippedPngIds
    .map((partId) => `<img class="part-img-layer" src="./assets/parts/${partId}.png" alt="" onerror="this.remove()" />`)
    .join('');

  return `
    <div class="avatar-composite">
      <svg class="avatar-base-svg" viewBox="0 0 200 220" aria-hidden="true">
        ${auraLayer}
        <g transform="translate(0, ${riderOffsetY})">
          ${backLayer}
          ${legsLayer}
          ${outfitLayer}
          ${armsLayer}
          ${headLayer}
          ${hatLayer}
          ${handLayer}
        </g>
        ${mountLayer}
      </svg>
      ${pngOverlays}
    </div>
  `;
}

function getSeatSpawn(index) {
  const cols = 7;
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { x: -7.2 + col * 2.4, z: -1.0 + row * 2.1, rot: 0 };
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
      top: raw.avatar?.top || (inferredGender === 'female' ? 'top-rose' : 'top-basic'),
      bottom: raw.avatar?.bottom || 'bottom-basic',
      dress: raw.avatar?.dress || '',
      shoes: raw.avatar?.shoes || 'shoes-basic',
      neck: raw.avatar?.neck || '',
      wrist: raw.avatar?.wrist || '',
      hand: raw.avatar?.hand || '',
      hat: raw.avatar?.hat || '',
      back: raw.avatar?.back || '',
      mount: raw.avatar?.mount || ''
    }
  };
}

let className = '정릉제일교회 유치아동부';
let teacherChatClearedAt = getLocalClearedAt('teacher');
let students = [];
let messages = [];
let currentSession = null;
let currentStudioMode = 'wardrobe';
let currentWardrobeCategory = 'all';
let currentShopCategory = 'all';
let previewItem = null;
let heartbeatTimer = null;
let knownOnlineIds = new Set();
let hasLoadedInitialStudents = false;
const avatarPrevCoords = new Map();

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
  const shopTabBtn = document.getElementById('shopTabBtn');
  const teacherTabBtn = document.getElementById('teacherTabBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  const classroomView = document.getElementById('classroomView');
  const studioView = document.getElementById('studioView');
  const teacherView = document.getElementById('teacherView');

  const controlTargetName = document.getElementById('controlTargetName');
  const classroomCountBadge = document.getElementById('classroomCountBadge');
  const chapelBannerSign = document.getElementById('chapelBannerSign');
  const classroomAvatarLayer = document.getElementById('classroomAvatarLayer');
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
  const studio2dStage = document.getElementById('studio2dStage');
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
  function showShalomToast(nickname) {
    if (!shalomToast || !nickname) return;
    shalomToast.textContent = `샬롬, ${nickname}님 환영합니다`;
    shalomToast.classList.remove('hidden');
    clearTimeout(shalomTimer);
    shalomTimer = setTimeout(() => {
      shalomToast.classList.add('hidden');
    }, 2200);
  }

  function getLoggedInStudent() {
    if (!currentSession || currentSession.role !== 'student') return null;
    return students.find((s) => s.id === currentSession.studentId) || null;
  }

  function getEffectiveAvatar(student) {
    if (!student) return null;
    const base = { ...student.avatar };
    if (previewItem && !previewItem.comingSoon && previewItem.slot) {
      base[previewItem.slot] = previewItem.id;
      if (previewItem.slot === 'dress') {
        base.top = '';
        base.bottom = '';
      } else if (previewItem.slot === 'top' || previewItem.slot === 'bottom') {
        base.dress = '';
      }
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

      const text = document.createElement('span');
      text.textContent = filterBadWords(msg.text);

      const time = document.createElement('span');
      time.className = 'chat-time';
      time.textContent = formatChatTime(msg.createdAt);

      row.append(sender, text, time);
      chatMessageList.appendChild(row);
    });

    chatMessageList.scrollTop = chatMessageList.scrollHeight;
  }

  async function sendChatMessage() {
    if (!currentSession) return;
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

  function syncClassNameUI() {
    if (loginClassTitle) loginClassTitle.textContent = className;
    if (headerClassTitle) headerClassTitle.textContent = `${className} 공간`;
    if (chapelBannerSign) chapelBannerSign.textContent = className;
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
      loginCapacityNotice.textContent = `현재 ${countText} · 최대 ${MAX_STUDENTS}명 동시 접속`;
    }
    if (teacherQuotaText) {
      teacherQuotaText.textContent = `(${students.length} / ${MAX_STUDENTS}명)`;
    }
    if (addStudentSubmitBtn) {
      const isFull = students.length >= MAX_STUDENTS;
      addStudentSubmitBtn.disabled = isFull;
      addStudentSubmitBtn.textContent = isFull ? `정원 초과 (${MAX_STUDENTS}명)` : '학생 추가';
    }
  }

  // ========================
  // 2D 예배당 렌더링
  // ========================
  function worldToStagePercent(x, z) {
    const nx = Math.max(0, Math.min(1, (x + 10.8) / 21.6));
    const nz = Math.max(0, Math.min(1, (z + 3.2) / 12.7));
    return {
      leftPct: 7 + nx * 86,
      topPct: 48 + nz * 47,
      zIndex: Math.round(10 + nz * 100)
    };
  }

  function renderClassroom() {
    renderChat();

    const onlineStudents = getOnlineStudents();
    const loggedStudent = getLoggedInStudent();

    if (classroomCountBadge) {
      classroomCountBadge.textContent = `${onlineStudents.length}명 온라인`;
    }
    if (controlTargetName) {
      controlTargetName.textContent = loggedStudent
        ? `${loggedStudent.name} (내 아바타)`
        : '교사 관전 모드';
    }
    if (classroomDpad) classroomDpad.classList.toggle('hidden', !loggedStudent);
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
          chip.textContent = `${stu.name} · ${stu.coins} 코인`;
          nametagOverlay.appendChild(chip);
        }
      });
    }

    if (!classroomAvatarLayer) return;

    const activeIds = new Set(onlineStudents.map((s) => s.id));
    Array.from(classroomAvatarLayer.children).forEach((el) => {
      if (!activeIds.has(el.dataset.studentId)) {
        el.remove();
        avatarPrevCoords.delete(el.dataset.studentId);
      }
    });

    onlineStudents.forEach((stu) => {
      const isMine = Boolean(loggedStudent && loggedStudent.id === stu.id);
      const sig = `${JSON.stringify(stu.avatar)}|${isMine ? '1' : '0'}|${stu.name}`;
      let entity = classroomAvatarLayer.querySelector(`[data-student-id="${stu.id}"]`);

      if (!entity) {
        entity = document.createElement('div');
        entity.className = `avatar-2d-entity ${isMine ? 'mine' : ''}`;
        entity.dataset.studentId = stu.id;
        classroomAvatarLayer.appendChild(entity);
      }

      if (entity.dataset.sig !== sig) {
        entity.dataset.sig = sig;
        entity.className = `avatar-2d-entity ${isMine ? 'mine' : ''}`;
        entity.innerHTML = `
          <div class="avatar-2d-nametag">${stu.name}</div>
          <div class="avatar-2d-figure">${build2DAvatarHTML(stu.avatar)}</div>
          <div class="avatar-2d-shadow"></div>
        `;
      }

      const prev = avatarPrevCoords.get(stu.id);
      const curX = stu.x ?? 0;
      const curZ = stu.z ?? 1.2;
      const facingLeft = stu.rot === -Math.PI / 2 || (prev && curX < prev.x - 0.01);
      entity.classList.toggle('facing-left', Boolean(facingLeft));

      if (prev && (Math.abs(curX - prev.x) > 0.01 || Math.abs(curZ - prev.z) > 0.01)) {
        entity.classList.add('walking');
        clearTimeout(entity._walkTimer);
        entity._walkTimer = setTimeout(() => entity.classList.remove('walking'), 260);
      }
      avatarPrevCoords.set(stu.id, { x: curX, z: curZ });

      const pos = worldToStagePercent(curX, curZ);
      entity.style.left = `${pos.leftPct}%`;
      entity.style.top = `${pos.topPct}%`;
      entity.style.zIndex = String(pos.zIndex);
    });
  }

  const DIR_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const DIR_ROT = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
  let moveSaveTimer = null;

  function moveStudent(dir) {
    if (!classroomView || classroomView.classList.contains('hidden')) return;
    const student = getLoggedInStudent();
    if (!student) return;

    const step = 0.42;
    if (dir === 'left') student.x = Math.max(-10.8, student.x - step);
    if (dir === 'right') student.x = Math.min(10.8, student.x + step);
    if (dir === 'up') student.z = Math.max(-3.2, student.z - step);
    if (dir === 'down') student.z = Math.min(9.5, student.z + step);
    student.rot = DIR_ROT[dir];

    renderClassroom();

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
    moveStudent(dir);
  });

  let holdTimer = null;
  function stopHold() {
    clearInterval(holdTimer);
    holdTimer = null;
  }
  if (classroomDpad) {
    classroomDpad.querySelectorAll('.dpad-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        stopHold();
        moveStudent(btn.dataset.dir);
        holdTimer = setInterval(() => moveStudent(btn.dataset.dir), 110);
      });
      btn.addEventListener('pointerleave', stopHold);
    });
  }
  window.addEventListener('pointerup', stopHold);
  window.addEventListener('pointercancel', stopHold);

  // ========================
  // 내 옷장 & 달란트 상점 렌더링
  // ========================
  function renderStudentStudio() {
    const student = getLoggedInStudent();
    if (!student) return;

    const isShopMode = currentStudioMode === 'shop';
    if (studioPanelTitle) {
      studioPanelTitle.textContent = isShopMode
        ? '달란트 상점 (TALENT STORE)'
        : '내 옷장 & 아바타 꾸미기';
    }
    wardrobeSectionGroup?.classList.toggle('hidden', isShopMode);
    shopSectionGroup?.classList.toggle('hidden', !isShopMode);

    const activeAvatar = getEffectiveAvatar(student);
    const genderLabel = student.gender === 'female' ? '여' : '남';
    if (studioStudentLabel) studioStudentLabel.textContent = `${student.name} (${genderLabel})`;
    if (studentCoinDisplay) studentCoinDisplay.textContent = `${student.coins} 코인`;
    if (previewStudentName) previewStudentName.textContent = `${student.name}의 2D 아바타`;

    if (previewBanner && previewBannerText) {
      if (previewItem && !previewItem.comingSoon) {
        previewBanner.classList.remove('hidden');
        previewBannerText.textContent = `미리보기 중: ${previewItem.name} (${previewItem.price} 코인)`;
      } else {
        previewBanner.classList.add('hidden');
      }
    }

    if (studio2dStage) {
      studio2dStage.innerHTML = build2DAvatarHTML(activeAvatar);
    }

    const equippedNames = ['dress', 'top', 'bottom', 'shoes', 'neck', 'wrist', 'hat', 'hand', 'back', 'mount']
      .map((slot) => {
        const id = activeAvatar[slot];
        if (!id) return null;
        if (activeAvatar.dress && (slot === 'top' || slot === 'bottom')) return null;
        const found = CLOTHES_CATALOG.find((c) => c.id === id && !c.comingSoon);
        if (!found) return null;
        return previewItem?.id === found.id ? `${found.name} (미리보기)` : found.name;
      })
      .filter(Boolean);
    if (equippedSummary) {
      equippedSummary.textContent = `착용 중: ${equippedNames.join(' · ') || '기본 의상'}`;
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
        ITEM_CATEGORIES.forEach((cat) => {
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

        const itemRow = document.createElement('div');
        itemRow.className = 'chip-group';

        const removableSlots = ['dress', 'neck', 'wrist', 'hat', 'hand', 'back', 'mount'];
        removableSlots.forEach((slot) => {
          if (student.avatar[slot] && (currentWardrobeCategory === 'all' || itemSlotMatchesCategory(slot, currentWardrobeCategory))) {
            const unequipBtn = document.createElement('button');
            unequipBtn.type = 'button';
            unequipBtn.className = 'chip-btn';
            unequipBtn.textContent = `✕ ${SLOT_LABELS[slot]} 벗기`;
            unequipBtn.addEventListener('click', async () => {
              previewItem = null;
              student.avatar[slot] = '';
              renderStudentStudio();
              if (saveStatusText) saveStatusText.textContent = '저장 중...';
              await saveStudentDoc(student);
              if (saveStatusText) saveStatusText.textContent = '해제되었습니다';
            });
            itemRow.appendChild(unequipBtn);
          }
        });

        const ownedFiltered = CLOTHES_CATALOG.filter((item) => {
          if (item.comingSoon) return false;
          if (!student.ownedClothes.includes(item.id)) return false;
          if (currentWardrobeCategory === 'all') return true;
          return item.category === currentWardrobeCategory;
        });

        if (ownedFiltered.length === 0) {
          const emptyMsg = document.createElement('span');
          emptyMsg.style.fontSize = '13px';
          emptyMsg.style.color = 'var(--text-muted)';
          emptyMsg.textContent = '이 카테고리에 보유한 아이템이 아직 없습니다. 달란트 상점에서 구매해 보세요.';
          itemRow.appendChild(emptyMsg);
        } else {
          ownedFiltered.forEach((item) => {
            const isEquipped = student.avatar[item.slot] === item.id;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `chip-btn ${isEquipped ? 'selected' : ''}`;
            btn.innerHTML = `<span class="swatch" style="background:${item.color}"></span>${item.name}`;
            btn.addEventListener('click', async () => {
              previewItem = null;
              if (isEquipped && removableSlots.includes(item.slot)) {
                student.avatar[item.slot] = '';
              } else {
                student.avatar[item.slot] = item.id;
                if (item.slot === 'dress') {
                  student.avatar.top = '';
                  student.avatar.bottom = '';
                } else if (item.slot === 'top' || item.slot === 'bottom') {
                  student.avatar.dress = '';
                }
              }
              renderStudentStudio();
              if (saveStatusText) saveStatusText.textContent = '저장 중...';
              await saveStudentDoc(student);
              if (saveStatusText) saveStatusText.textContent = '저장되었습니다';
            });
            itemRow.appendChild(btn);
          });
        }

        wrap.appendChild(itemRow);
        wardrobeOptionsEl.appendChild(wrap);
      }
    }

    if (isShopMode) {
      if (shopCategoryTabs) {
        shopCategoryTabs.innerHTML = '';
        ITEM_CATEGORIES.forEach((cat) => {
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
          if (!item.comingSoon && item.price <= 0) return false;
          if (currentShopCategory === 'all') return true;
          return item.category === currentShopCategory;
        });

        filteredItems.forEach((item) => {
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
          card.className = `shop-item-card ${item.legendary ? 'legendary' : ''} ${isPreviewing ? 'previewing' : ''}`;
          const slotLabel = SLOT_LABELS[item.slot] || '악세사리';
          const effectTag = item.price >= 200 ? ' · 특별이펙트' : '';
          card.innerHTML = `
            <div class="shop-item-top">
              <span class="cloth-art-box">${renderItemThumbnailHTML(item)}</span>
              <div>
                <div class="shop-item-title">${item.name}</div>
                <div class="shop-item-meta">${item.price} 코인 · ${slotLabel}${effectTag}${isPreviewing ? ' · 미리보기' : ''}</div>
              </div>
            </div>
          `;

          card.addEventListener('click', async (e) => {
            if (e.target.closest('button')) return;
            if (alreadyOwned) {
              previewItem = null;
              student.avatar[item.slot] = item.id;
              if (item.slot === 'dress') {
                student.avatar.top = '';
                student.avatar.bottom = '';
              } else if (item.slot === 'top' || item.slot === 'bottom') {
                student.avatar.dress = '';
              }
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
            buyBtn.textContent = canAfford ? `구매하기 (${item.price} 코인)` : `코인 부족 (${item.price} 필요)`;
            buyBtn.disabled = !canAfford;
            buyBtn.addEventListener('click', async (e) => {
              e.stopPropagation();
              buyBtn.disabled = true;
              try {
                const ref = doc(studentsColRef, student.id);
                await runTransaction(db, async (tx) => {
                  const d = (await tx.get(ref)).data();
                  if (!d || d.coins < item.price || d.ownedClothes.includes(item.id)) {
                    throw new Error('구매할 수 없습니다.');
                  }
                  const avatar = { ...d.avatar, [item.slot]: item.id };
                  if (item.slot === 'dress') {
                    avatar.top = '';
                    avatar.bottom = '';
                  } else if (item.slot === 'top' || item.slot === 'bottom') {
                    avatar.dress = '';
                  }
                  tx.update(ref, {
                    coins: d.coins - item.price,
                    ownedClothes: [...d.ownedClothes, item.id],
                    avatar
                  });
                });
                previewItem = null;
                if (saveStatusText) saveStatusText.textContent = `'${item.name}' 구매 및 착용 완료`;
              } catch (err) {
                alert(`구매 실패: ${err.message}`);
                buyBtn.disabled = false;
              }
            });
          }

          card.appendChild(buyBtn);
          shopItemGrid.appendChild(card);
        });
      }
    }
  }

  function itemSlotMatchesCategory(slot, catId) {
    if (catId === 'dress') return slot === 'dress';
    if (catId === 'top') return slot === 'top';
    if (catId === 'bottom') return slot === 'bottom';
    if (catId === 'fashion') return ['shoes', 'neck', 'wrist'].includes(slot);
    if (catId === 'mount') return slot === 'mount';
    if (catId === 'accessory') return ['hat', 'hand', 'back'].includes(slot);
    return false;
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
      teacherTabBtn?.classList.remove('hidden');
      syncClassNameUI();
      switchTab(initialTab === 'wardrobe' || initialTab === 'shop' ? 'classroom' : initialTab);
    } else {
      const stu = getLoggedInStudent();
      if (sessionBadge) sessionBadge.textContent = `STUDENT · ${stu?.name || ''}`;
      wardrobeTabBtn?.classList.remove('hidden');
      shopTabBtn?.classList.remove('hidden');
      teacherTabBtn?.classList.add('hidden');
      syncClassNameUI();
      startPresenceHeartbeat(currentSession.studentId);
      if (stu?.name) showShalomToast(stu.name);
      switchTab(initialTab === 'teacher' ? 'classroom' : initialTab);
    }
  }

  function switchTab(target) {
    if (target === 'teacher' && currentSession?.role !== 'teacher') return;
    if ((target === 'wardrobe' || target === 'shop') && currentSession?.role !== 'student') return;
    if (target !== 'shop') {
      previewItem = null;
    }

    classroomView?.classList.add('hidden');
    studioView?.classList.add('hidden');
    teacherView?.classList.add('hidden');

    classroomTabBtn?.classList.remove('active');
    wardrobeTabBtn?.classList.remove('active');
    shopTabBtn?.classList.remove('active');
    teacherTabBtn?.classList.remove('active');

    if (target === 'classroom') {
      classroomView?.classList.remove('hidden');
      classroomTabBtn?.classList.add('active');
      renderClassroom();
    } else if (target === 'wardrobe' || target === 'shop') {
      currentStudioMode = target;
      studioView?.classList.remove('hidden');
      if (target === 'wardrobe') wardrobeTabBtn?.classList.add('active');
      if (target === 'shop') shopTabBtn?.classList.add('active');
      if (saveStatusText) saveStatusText.textContent = '';
      renderStudentStudio();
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

  logoutBtn?.addEventListener('click', async () => {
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
    mainApp?.classList.add('hidden');
    loginScreen?.classList.remove('hidden');
  });

  async function login(id, password, role) {
    try {
      const { user } = await signInWithEmailAndPassword(auth, toEmail(id), password);
      const ref = role === 'teacher' ? doc(db, 'teachers', user.uid) : doc(studentsColRef, user.uid);
      if (!(await getDoc(ref)).exists()) throw new Error('권한 없음');
      await startSync();
      currentSession = role === 'teacher' ? { role } : { role, studentId: user.uid };
      enterApp('classroom');
    } catch (err) {
      console.error(err);
      stopSync();
      await signOut(auth);
      alert('로그인할 수 없습니다. 아이디와 비밀번호를 확인해 주세요.');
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
        await setDoc(doc(studentsColRef, user.uid), {
          name,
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
            top: female ? 'top-rose' : 'top-basic',
            bottom: 'bottom-basic',
            dress: '',
            shoes: 'shoes-basic',
            neck: '',
            wrist: '',
            hand: '',
            hat: '',
            back: '',
            mount: ''
          }
        });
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

  function renderTeacherPanel() {
    if (!teacherStudentList) return;
    syncClassNameUI();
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

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-btn danger-btn';
      delBtn.textContent = '삭제';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`${stu.name} 학생을 삭제할까요? 코인과 성경 아이템도 함께 삭제됩니다.`)) return;
        try {
          await deleteDoc(doc(studentsColRef, stu.id));
        } catch (err) {
          console.error('학생 삭제 실패:', err);
          alert(`삭제 실패: ${err.message}`);
        }
      });
      actions.appendChild(delBtn);

      li.append(info, actions);
      teacherStudentList.appendChild(li);
    });
  }

  function refreshActiveView() {
    if (!mainApp || mainApp.classList.contains('hidden')) return;
    if (classroomView && !classroomView.classList.contains('hidden')) {
      renderClassroom();
    } else if (studioView && !studioView.classList.contains('hidden')) {
      renderStudentStudio();
    } else if (teacherView && !teacherView.classList.contains('hidden')) {
      renderTeacherPanel();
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
    avatarPrevCoords.clear();
  }

  function startSync() {
    stopSync();
    return new Promise((ready, fail) => {
      unsubs.push(onSnapshot(classroomDocRef, (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        className = data.className || className;
        const serverTeacherCleared = typeof data.teacherChatClearedAt === 'number' ? data.teacherChatClearedAt : 0;
        teacherChatClearedAt = Math.max(serverTeacherCleared, getLocalClearedAt('teacher'));
        syncClassNameUI();
        renderChat();
      }));

      unsubs.push(onSnapshot(studentsColRef, (snap) => {
        const list = [];
        snap.docs.forEach((d, idx) => {
          list.push(normalizeStudent({ id: d.id, ...d.data() }, idx));
        });
        const mine = getLoggedInStudent();
        const next = mine && list.find((s) => s.id === mine.id);
        if (next) Object.assign(next, { x: mine.x, z: mine.z, rot: mine.rot });
        students = list.slice(0, MAX_STUDENTS);

        const now = Date.now();
        const nextOnlineIds = new Set();
        let newlyJoinedName = null;

        students.forEach((stu) => {
          if (isStudentOnline(stu, now)) {
            nextOnlineIds.add(stu.id);
            if (hasLoadedInitialStudents && !knownOnlineIds.has(stu.id)) {
              newlyJoinedName = stu.name;
            }
          }
        });
        knownOnlineIds = nextOnlineIds;
        hasLoadedInitialStudents = true;

        if (newlyJoinedName && currentSession && classroomView && !classroomView.classList.contains('hidden')) {
          showShalomToast(newlyJoinedName);
        }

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

  window.addEventListener('pagehide', () => {
    if (currentSession?.role === 'student') setStudentPresence(currentSession.studentId, false);
  });

  syncClassNameUI();
});