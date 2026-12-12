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
  { id: 'short-male', label: '짧은 남자머리', gender: 'male' },
  { id: 'mid-male', label: '중간 남자머리', gender: 'male' },
  { id: 'long-female', label: '여자 긴머리', gender: 'female' },
  { id: 'short-female', label: '여자 단발머리', gender: 'female' }
];

const VALID_HAIR_IDS = new Set(HAIR_OPTIONS.map((h) => h.id));

const CLOTHES_CATALOG = [
  // 상의
  { id: 'top-basic', category: 'top', slot: 'top', name: '기본 두루마기', color: '#4A77B5', pattern: 'cross', price: 0, icon: '👕' },
  { id: 'top-rose', category: 'top', slot: 'top', name: '로즈 튜닉', color: '#E06D84', pattern: 'heart', price: 0, icon: '👚' },
  { id: 'top-red', category: 'top', slot: 'top', name: '사랑의 붉은 겉옷', color: '#D9534F', pattern: 'trim', price: 3, icon: '🧥' },
  { id: 'top-mint', category: 'top', slot: 'top', name: '푸른 초장 조끼', color: '#3A9D8F', pattern: 'vest', price: 4, icon: '🌿' },
  { id: 'top-gold', category: 'top', slot: 'top', name: '별빛 찬양 티셔츠', color: '#E09F3E', pattern: 'star', price: 5, icon: '⭐' },
  { id: 'top-lavender', category: 'top', slot: 'top', name: '평안의 라벤더 로브', color: '#8B7EC8', pattern: 'stripeV', price: 6, icon: '🕊️' },
  { id: 'top-stripe', category: 'top', slot: 'top', name: '갈릴리 바다 튜닉', color: '#2563EB', pattern: 'stripe', price: 7, icon: '🌊' },
  { id: 'top-royal', category: 'top', slot: 'top', name: '의의 흉배 갑옷', color: '#27272A', pattern: 'armor', price: 9, icon: '🛡️' },
  { id: 'top-seraph-200', category: 'top', slot: 'top', name: '스랍의 불꽃 예복', color: '#F59E0B', pattern: 'armor', price: 200, icon: '🔥', legendary: true, auraEffect: 'flame' },

  // 하의
  { id: 'bottom-basic', category: 'bottom', slot: 'bottom', name: '기본 바지', color: '#2C3E50', pattern: 'pocket', price: 0, icon: '🩳' },
  { id: 'bottom-denim', category: 'bottom', slot: 'bottom', name: '광야 데님 바지', color: '#3B6998', pattern: 'stitch', price: 3, icon: '👖' },
  { id: 'bottom-berry', category: 'bottom', slot: 'bottom', name: '석류빛 바지', color: '#7A2E4D', pattern: 'pocket', price: 4, icon: '🩳' },
  { id: 'bottom-khaki', category: 'bottom', slot: 'bottom', name: '시내산 카고 바지', color: '#6B705C', pattern: 'cargo', price: 5, icon: '🩳' },
  { id: 'bottom-skirt', category: 'bottom', slot: 'bottom', name: '은혜 플리츠 스커트', color: '#EC4899', pattern: 'pleat', price: 7, icon: '👗' },
  { id: 'bottom-jogger', category: 'bottom', slot: 'bottom', name: '믿음의 경주 팬츠', color: '#4B5563', pattern: 'sideLine', price: 8, icon: '🏃' },
  { id: 'bottom-celestial-200', category: 'bottom', slot: 'bottom', name: '천국 별빛 하의', color: '#312E81', pattern: 'sideLine', price: 200, icon: '✨', legendary: true, auraEffect: 'sparkle' },

  // 한벌옷 (드레스 3종)
  { id: 'dress-pure', category: 'dress', slot: 'dress', name: '순백 예배 드레스', color: '#FFFFFF', price: 12, icon: '🤍' },
  { id: 'dress-sky', category: 'dress', slot: 'dress', name: '하늘빛 찬양 드레스', color: '#7DD3FC', price: 18, icon: '🩵' },
  { id: 'dress-royal-200', category: 'dress', slot: 'dress', name: '영광의 황금 드레스', color: '#FDE047', price: 200, icon: '👑', legendary: true, auraEffect: 'royalAura' },

  // 신발 / 목걸이 / 팔찌·시계
  { id: 'shoes-basic', category: 'fashion', slot: 'shoes', name: '기본 운동화', color: '#FFFFFF', price: 0, icon: '👟' },
  { id: 'shoes-red', category: 'fashion', slot: 'shoes', name: '열정의 레드 스니커즈', color: '#DC2626', price: 6, icon: '👞' },
  { id: 'shoes-gold', category: 'fashion', slot: 'shoes', name: '영광의 골드 부츠', color: '#F59E0B', price: 16, icon: '🥾', legendary: true },
  { id: 'shoes-wing', category: 'fashion', slot: 'shoes', name: '날개 슈즈', color: '#E0F2FE', price: 24, icon: '🪽', legendary: true },

  { id: 'neck-cross', category: 'fashion', slot: 'neck', name: '은혜 십자가 목걸이', color: '#FBBF24', price: 7, icon: '✝️' },
  { id: 'neck-pearl', category: 'fashion', slot: 'neck', name: '순결 진주 목걸이', color: '#F8FAFC', price: 10, icon: '📿' },
  { id: 'neck-star', category: 'fashion', slot: 'neck', name: '새벽별 메달 목걸이', color: '#38BDF8', price: 18, icon: '💎', legendary: true },

  { id: 'wrist-band', category: 'fashion', slot: 'wrist', name: '믿음 팔찌', color: '#10B981', price: 5, icon: '📿' },
  { id: 'wrist-watch', category: 'fashion', slot: 'wrist', name: '시간관리 시계', color: '#1E293B', price: 9, icon: '⌚' },
  { id: 'wrist-gold', category: 'fashion', slot: 'wrist', name: '왕의 황금 시계', color: '#FACC15', price: 20, icon: '👑', legendary: true },

  // 성물 & 악세사리
  { id: 'hat-cap', category: 'accessory', slot: 'hat', name: '순례자 캡', color: '#1E3A8A', price: 5, icon: '🧢' },
  { id: 'hat-beanie', category: 'accessory', slot: 'hat', name: '헐몬산 니트 비니', color: '#DC2626', price: 6, icon: '🧶' },
  { id: 'hat-bunny', category: 'accessory', slot: 'hat', name: '어린양 귀 머리띠', color: '#F9A8D4', price: 8, icon: '🐑' },
  { id: 'hat-bear', category: 'accessory', slot: 'hat', name: '사자 갈기 머리띠', color: '#92400E', price: 8, icon: '🦁' },
  { id: 'hat-crown', category: 'accessory', slot: 'hat', name: '생명의 금 면류관', color: '#FBBF24', price: 18, icon: '👑', legendary: true },

  { id: 'hand-bat', category: 'accessory', slot: 'hand', name: '목자의 지팡이', color: '#C68B59', price: 6, icon: '🪵' },
  { id: 'hand-carrot', category: 'accessory', slot: 'hand', name: '만나 횃불', color: '#F97316', price: 8, icon: '🔥' },
  { id: 'hand-sword', category: 'accessory', slot: 'hand', name: '말씀의 목검', color: '#94A3B8', price: 9, icon: '🗡️' },
  { id: 'hand-wand', category: 'accessory', slot: 'hand', name: '새벽별 지팡이', color: '#F472B6', price: 10, icon: '✨' },
  { id: 'hand-paladin', category: 'accessory', slot: 'hand', name: '구원의 빛의 검', color: '#38BDF8', price: 25, icon: '⚔️', legendary: true },
  { id: 'hand-trident', category: 'accessory', slot: 'hand', name: '생수의 삼지창', color: '#10B981', price: 32, icon: '🔱', legendary: true },
  { id: 'hand-mjolnir', category: 'accessory', slot: 'hand', name: '반석을 치는 망치', color: '#60A5FA', price: 40, icon: '🔨', legendary: true },
  { id: 'hand-dragonsword', category: 'accessory', slot: 'hand', name: '불기둥 대검', color: '#EF4444', price: 55, icon: '🔥', legendary: true },

  { id: 'back-cape-red', category: 'accessory', slot: 'back', name: '다윗의 붉은 망토', color: '#DC2626', price: 12, icon: '🦸' },
  { id: 'back-wing-fairy', category: 'accessory', slot: 'back', name: '에덴의 빛나비 날개', color: '#C084FC', price: 28, icon: '🦋', legendary: true },
  { id: 'back-wing-angel', category: 'accessory', slot: 'back', name: '스랍의 순백 날개', color: '#F8FAFC', price: 35, icon: '🪽', legendary: true },
  { id: 'back-wing-dragon', category: 'accessory', slot: 'back', name: '시온의 수호 날개', color: '#6D28D9', price: 45, icon: '🦇', legendary: true },
  { id: 'back-cape-glow', category: 'accessory', slot: 'back', name: '영광의 황금 망토', color: '#FDE047', price: 50, icon: '✨', legendary: true },
  { id: 'back-wing-galaxy', category: 'accessory', slot: 'back', name: '창공의 별빛 날개', color: '#312E81', price: 65, icon: '🌌', legendary: true },
  { id: 'back-wing-phoenix', category: 'accessory', slot: 'back', name: '부활의 불꽃 날개', color: '#FB7185', price: 80, icon: '🔥', legendary: true },
  { id: 'back-wing-thunder', category: 'accessory', slot: 'back', name: '시내산 천둥 날개', color: '#0284C7', price: 95, icon: '⚡', legendary: true },

  // 탈것
  { id: 'mount-kickboard', category: 'mount', slot: 'mount', name: '성실 킥보드', color: '#0EA5E9', price: 20, icon: '🛴' },
  { id: 'mount-skateboard', category: 'mount', slot: 'mount', name: '빛의 스케이트보드', color: '#F97316', price: 25, icon: '🛹' },
  { id: 'mount-lamb', category: 'mount', slot: 'mount', name: '온유한 어린양', color: '#FFFBEB', price: 25, icon: '🐑' },
  { id: 'mount-donkey', category: 'mount', slot: 'mount', name: '시온의 흰 나귀', color: '#F8FAFC', price: 30, icon: '🫏' },
  { id: 'mount-cloud', category: 'mount', slot: 'mount', name: '시내산 영광의 구름', color: '#E0F2FE', price: 500, icon: '☁️', legendary: true },
  { id: 'mount-chariot', category: 'mount', slot: 'mount', name: '엘리야의 불말과 불수레', color: '#F59E0B', price: 500, icon: '🔥', legendary: true },
  { id: 'mount-throne', category: 'mount', slot: 'mount', name: '새 예루살렘 천사 보좌', color: '#FACC15', price: 1000, icon: '👑', legendary: true },

  // 시즌 한정 슬롯
  { id: 'season-coming-1', category: 'accessory', slot: 'hat', name: '시즌 한정 머리', color: '#CBD5E1', price: 999, icon: '🔒', comingSoon: true },
  { id: 'season-coming-2', category: 'accessory', slot: 'hand', name: '시즌 한정 손', color: '#CBD5E1', price: 999, icon: '🔒', comingSoon: true },
  { id: 'season-coming-3', category: 'accessory', slot: 'back', name: '시즌 한정 날개', color: '#CBD5E1', price: 999, icon: '🔒', comingSoon: true },
  { id: 'season-coming-4', category: 'dress', slot: 'dress', name: '시즌 한정 드레스', color: '#CBD5E1', price: 999, icon: '🔒', comingSoon: true }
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
let currentStudioMode = 'wardrobe'; // 'wardrobe' | 'shop'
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

  // 로그인 화면 역할 전환 스위치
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
    shalomToast.textContent = `👋 샬롬 ${nickname}!`;
    shalomToast.classList.remove('hidden');
    clearTimeout(shalomTimer);
    shalomTimer = setTimeout(() => {
      shalomToast.classList.add('hidden');
    }, 2000);
  }

  const room3D = {
    scene: null,
    camera: null,
    renderer: null,
    boardMesh: null,
    studentEntries: new Map(),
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

  function disposeGroup(group) {
    group.traverse((obj) => {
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
    effects.forEach((fx) => {
      if (fx.type === 'flame') {
        const cycle = (timeSec * fx.speed + fx.phase) % 1;
        const rise = cycle * (fx.riseHeight || 0.36);
        const flicker = 0.75 + 0.35 * Math.sin(timeSec * 18 + fx.phase * 2.1);
        const scaleXZ = (1 - cycle * 0.55) * flicker;
        const scaleY = (0.85 + cycle * 0.85) * flicker;

        fx.mesh.position.x = fx.baseX + Math.sin(timeSec * 13 + fx.phase) * 0.045;
        fx.mesh.position.y = fx.baseY + rise;
        fx.mesh.position.z = fx.baseZ + Math.cos(timeSec * 11 + fx.phase) * 0.03;
        fx.mesh.rotation.z = (fx.baseRotZ || 0) + Math.sin(timeSec * 16 + fx.phase) * 0.25;
        fx.mesh.scale.set(scaleXZ, scaleY, scaleXZ);
        if (fx.mesh.material) {
          fx.mesh.material.opacity = Math.max(0.1, (1 - cycle) * 0.96);
        }
      } else if (fx.type === 'star') {
        const pulse = 0.65 + 0.5 * Math.sin(timeSec * fx.speed + fx.phase);
        fx.mesh.position.y = fx.baseY + Math.sin(timeSec * 2.6 + fx.phase) * 0.08;
        fx.mesh.rotation.y = timeSec * 2.5 + fx.phase;
        fx.mesh.rotation.z = timeSec * 1.8;
        fx.mesh.scale.setScalar(pulse);
        if (fx.mesh.material) {
          fx.mesh.material.opacity = 0.45 + 0.55 * Math.abs(Math.sin(timeSec * fx.speed + fx.phase));
        }
      } else if (fx.type === 'wingFlap') {
        fx.mesh.rotation.y = fx.baseRotY + Math.sin(timeSec * fx.speed + fx.phase) * fx.amp;
      } else if (fx.type === 'floatBob') {
        fx.mesh.position.y = fx.baseY + Math.sin(timeSec * fx.speed + fx.phase) * fx.amp;
      } else if (fx.type === 'spinRing') {
        fx.mesh.rotation.z = timeSec * fx.speed + fx.phase;
      }
    });
  }

  function resizeRenderer(state, wrap) {
    if (!state.initialized || !wrap) return;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (!w || !h) return;
    state.camera.aspect = w / h;
    state.camera.updateProjectionMatrix();
    state.renderer.setSize(w, h);
  }

  function resizeAll3D() {
    resizeRenderer(room3D, classroom3dCanvasWrap);
    resizeRenderer(studio3D, studio3dCanvasWrap);
  }
  window.addEventListener('resize', resizeAll3D);

  function makeChurchBannerTexture(titleText) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#84CC16';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = '#1E293B';
    ctx.font = '700 58px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = '#65A30D';
    ctx.font = '600 26px "Noto Sans KR", sans-serif';
    ctx.fillText('3D SUNDAY SCHOOL · WELCOME', canvas.width / 2, canvas.height / 2 + 52);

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

    if (pattern === 'stripe') {
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      for (let y = 24; y < 512; y += 64) {
        ctx.fillRect(0, y, 512, 20);
      }
    } else if (pattern === 'stripeV') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let x = 20; x < 512; x += 56) {
        ctx.fillRect(x, 0, 14, 512);
      }
    } else if (pattern === 'trim') {
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(0, 36, 512, 18);
      ctx.fillRect(0, 458, 512, 18);
    } else if (pattern === 'vest') {
      ctx.fillStyle = 'rgba(20, 83, 45, 0.35)';
      ctx.fillRect(0, 0, 150, 512);
      ctx.fillRect(362, 0, 150, 512);
      ctx.fillStyle = '#FDE047';
      [150, 250, 350].forEach((by) => {
        ctx.beginPath();
        ctx.arc(256, by, 10, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (pattern === 'armor') {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 14;
      ctx.strokeRect(26, 26, 460, 460);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(244, 130, 24, 150);
      ctx.fillRect(196, 178, 120, 24);
    } else if (pattern === 'cross') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(242, 140, 28, 130);
      ctx.fillRect(206, 176, 100, 28);
    } else if (pattern === 'heart') {
      ctx.fillStyle = '#FFF1F2';
      ctx.beginPath();
      ctx.arc(232, 195, 28, 0, Math.PI * 2);
      ctx.arc(280, 195, 28, 0, Math.PI * 2);
      ctx.lineTo(256, 255);
      ctx.closePath();
      ctx.fill();
    } else if (pattern === 'star') {
      ctx.fillStyle = '#FEF08A';
      const cx = 256;
      const cy = 205;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 52 : 22;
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

  function makeNameSprite(labelText, isMine) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = isMine ? 'rgba(37, 99, 235, 0.94)' : 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = isMine ? '#93C5FD' : '#64748B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 52, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 128, 37);

    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(0, 3.05, 0);
    sprite.scale.set(1.75, 0.49, 1);
    sprite.userData = { ownsTexture: true };
    return sprite;
  }

  function syncClassNameUI() {
    if (loginClassTitle) loginClassTitle.textContent = className;
    if (headerClassTitle) headerClassTitle.textContent = `${className} 3D 공간`;
    if (classNameInput && document.activeElement !== classNameInput) {
      classNameInput.value = className;
    }

    const loggedStu = getLoggedInStudent();
    if (headerCoinBadge) {
      if (loggedStu) {
        headerCoinBadge.classList.remove('hidden');
        headerCoinBadge.textContent = `🪙 ${loggedStu.coins} 코인`;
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
      { color: '#FFF176', geo: () => new THREE.ConeGeometry(0.1, 0.26, 10) },
      { color: '#FF9100', geo: () => new THREE.ConeGeometry(0.13, 0.3, 10) },
      { color: '#FF3D00', geo: () => new THREE.ConeGeometry(0.12, 0.24, 10) },
      { color: '#FFEA00', geo: () => new THREE.SphereGeometry(0.08, 10, 8) }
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
          riseHeight: a.rise || 0.34,
          speed: 1.9 + (idx % 4) * 0.32,
          phase: idx * 1.15
        });
      }
    });
  }

  function addOutfit200Effect(group, item, outEffects) {
    const THREE = window.THREE;
    if (!item || item.price < 200 || !Array.isArray(outEffects)) return;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.78, 32),
      new THREE.MeshBasicMaterial({
        color: item.auraEffect === 'sparkle' ? '#7DD3FC' : '#FDE047',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);
    outEffects.push({ type: 'spinRing', mesh: ring, speed: 1.4, phase: 0 });

    if (item.auraEffect === 'flame') {
      addFlameParticles(group, outEffects, [
        { x: -0.45, y: 1.05, z: 0.1, rise: 0.25 },
        { x: 0.45, y: 1.05, z: 0.1, rise: 0.25 },
        { x: 0, y: 1.32, z: -0.25, rise: 0.28 }
      ]);
    } else {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const sx = Math.cos(ang) * 0.72;
        const sy = 0.75 + (i % 3) * 0.35;
        const sz = Math.sin(ang) * 0.72;
        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.08, 0),
          new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? '#FEF08A' : '#38BDF8',
            transparent: true,
            opacity: 0.9
          })
        );
        star.position.set(sx, sy, sz);
        group.add(star);
        outEffects.push({ type: 'star', mesh: star, baseY: sy, speed: 4.2 + i * 0.4, phase: i * 1.1 });
      }
    }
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

    if (mountId === 'mount-chariot') {
      const goldMat = mat('#F59E0B', { metalness: 0.75, roughness: 0.2 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 1.45), goldMat);
      base.position.set(0, 0.35, -0.15);
      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.65, 0.12), goldMat);
      frontWall.position.set(0, 0.72, 0.52);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 1.35), goldMat);
      sideL.position.set(-0.58, 0.68, -0.1);
      const sideR = sideL.clone();
      sideR.position.set(0.58, 0.68, -0.1);
      group.add(base, frontWall, sideL, sideR);

      [-0.68, 0.68].forEach((wx) => {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 12, 24), goldMat);
        wheel.rotation.y = Math.PI / 2;
        wheel.position.set(wx, 0.42, -0.15);
        group.add(wheel);
      });

      const horseBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.55, 8, 14), mat('#FFFFFF'));
      horseBody.rotation.x = Math.PI / 2;
      horseBody.position.set(0, 0.58, 1.35);
      const horseHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.28), mat('#FFFFFF'));
      horseHead.position.set(0, 0.92, 1.68);
      group.add(horseBody, horseHead);

      addFlameParticles(group, outEffects, [
        { x: -0.55, y: 0.65, z: -0.7, rise: 0.45 },
        { x: 0.55, y: 0.65, z: -0.7, rise: 0.45 },
        { x: 0, y: 0.75, z: 1.35, rise: 0.42 },
        { x: -0.3, y: 0.4, z: -0.5, rise: 0.35 },
        { x: 0.3, y: 0.4, z: -0.5, rise: 0.35 }
      ]);
      if (Array.isArray(outEffects)) {
        outEffects.push({ type: 'floatBob', mesh: group, baseY: 0, speed: 3.2, amp: 0.08, phase: 0.5 });
      }
      return { group, riderY: 0.48 };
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

  // 모서리를 둥글린 상자
  function RoundedBox(w, h, d) {
    const T = window.THREE;
    const geo = new T.BoxGeometry(w, h, d, 6, 6, 6);
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const r = Math.min(w, h, d) * 0.3;
    const lim = new T.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    const min = lim.clone().negate();
    const v = new T.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      const inner = v.clone().clamp(min, lim);
      const n = v.sub(inner).normalize();
      nor.setXYZ(k, n.x, n.y, n.z);
      inner.addScaledVector(n, r);
      pos.setXYZ(k, inner.x, inner.y, inner.z);
    }
    return geo;
  }

  // 아이템을 3D로 한 번 찍어 작은 그림으로 사용
  const thumbs = new Map();
  let thumbRenderer = null;
  function itemThumb(item) {
    if (thumbs.has(item.id)) return thumbs.get(item.id);
    let html = item.icon || '';
    try {
      const T = window.THREE;
      if (!thumbRenderer) {
        thumbRenderer = new T.WebGLRenderer({ antialias: true, alpha: true });
        thumbRenderer.setSize(128, 128);
      }
      const scene = new T.Scene();
      scene.add(new T.HemisphereLight(0xffffff, 0x8899aa, 2.4));
      const avatar = { skin: 'cream', hair: 'short-male', hairColor: 'brown', top: 'top-basic', bottom: 'bottom-basic', shoes: 'shoes-basic', [item.slot]: item.id };
      if (item.slot === 'dress') { avatar.top = ''; avatar.bottom = ''; }
      const group = buildRoblox3DCharacter(avatar, []);
      scene.add(group);
      const [y, dist] = { hat: [2.25, 2.6], neck: [1.65, 2.2], wrist: [1.15, 3], shoes: [0.25, 2.2], top: [1.35, 3], bottom: [0.65, 2.8], hand: [1.3, 4], back: [1.35, 5], dress: [1.1, 4.6] }[item.slot] || [1.2, 7];
      group.rotation.y = item.slot === 'back' ? Math.PI - 0.4 : 0.35;
      const camera = new T.PerspectiveCamera(35, 1, 0.1, 50);
      camera.position.set(0, y + dist * 0.15, dist);
      camera.lookAt(0, y, 0);
      thumbRenderer.render(scene, camera);
      html = `<img class="item-thumb" alt="" src="${thumbRenderer.domElement.toDataURL()}">`;
      disposeGroup(group);
    } catch (err) {
      console.warn('아이템 그림 생성 실패:', err);
    }
    thumbs.set(item.id, html);
    return html;
  }

  function renderPopular() {
    const panel = document.getElementById('popularPanel');
    const list = document.getElementById('popularList');
    const me = getLoggedInStudent();
    if (!panel || !list) return;
    panel.classList.toggle('hidden', !me);
    if (!me) return;
    const picks = ['hand-bat', 'dress-pure', 'back-cape-red', 'hat-crown', 'mount-donkey', 'hat-bunny']
      .filter((id) => !me.ownedClothes.includes(id)).slice(0, 3);
    list.innerHTML = '';
    picks.forEach((id) => {
      const item = CLOTHES_CATALOG.find((x) => x.id === id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'popular-item';
      btn.innerHTML = `${itemThumb(item)}<span><b>${item.name}</b><em>🪙 ${item.price} 코인</em></span>`;
      btn.addEventListener('click', () => {
        document.getElementById('shopTabBtn').click();
        previewItem = item;
        renderStudentStudio();
      });
      list.appendChild(btn);
    });
  }

  function buildRoblox3DCharacter(avatarData, outEffects = null) {
    const THREE = { ...window.THREE, BoxGeometry: RoundedBox };
    if (!THREE) return null;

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

    const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
    const skinMat = mat(skinObj.color);

    const topTex = makeClothesTexture(topObj.color, topObj.pattern);
    const topMat = topTex
      ? new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.6 })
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
    [-0.17, 0.17].forEach((lx) => {
      add(new THREE.CylinderGeometry(0.12, 0.13, 0.42, 16), skinMat, lx, 0.33, 0);
      add(new THREE.SphereGeometry(0.15, 16, 12), shoeMat, lx, 0.1, 0.05).scale.set(1, 0.65, 1.35);
      if (shoesObj.id === 'shoes-wing') {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.03), mat('#E0F2FE', { emissive: '#38BDF8', emissiveIntensity: 0.6 }));
        wing.position.set(lx > 0 ? lx + 0.16 : lx - 0.16, 0.14, 0.02);
        group.add(wing);
      }
    });

    // 상의 / 드레스 / 하의
    if (dressObj) {
      const dressMat = mat(dressObj.color, {
        roughness: dressObj.legendary ? 0.25 : 0.55,
        metalness: dressObj.legendary ? 0.35 : 0.05,
        emissive: dressObj.legendary ? '#F59E0B' : '#000000',
        emissiveIntensity: dressObj.legendary ? 0.25 : 0,
        side: THREE.DoubleSide
      });
      add(new THREE.CapsuleGeometry(0.35, 0.24, 8, 20), dressMat, 0, 1.02, 0);
      const skirtFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.62, 0.56, 28, 1, true), dressMat);
      skirtFlare.position.set(0, 0.52, 0);
      skirtFlare.castShadow = true;
      group.add(skirtFlare);

      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 10, 24), mat('#FBBF24'));
      sash.rotation.x = Math.PI / 2;
      sash.position.set(0, 0.78, 0);
      group.add(sash);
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

    const sleeveMat = dressObj ? mat(dressObj.color, { roughness: 0.55 }) : topMat;

    [-1, 1].forEach((side) => {
      const arm = add(new THREE.CapsuleGeometry(0.11, 0.32, 6, 12), sleeveMat, side * 0.45, 1.02, 0);
      arm.rotation.z = side * 0.35;
      add(new THREE.SphereGeometry(0.12, 16, 12), skinMat, side * 0.55, 0.76, 0);

      if (wristId && side === 1) {
        const wItem = CLOTHES_CATALOG.find((c) => c.id === wristId);
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.115, 0.025, 10, 20),
          mat(wItem?.color || '#1E293B', { roughness: 0.3 })
        );
        band.rotation.x = Math.PI / 2;
        band.position.set(side * 0.53, 0.84, 0.02);
        group.add(band);

        if (wristId === 'wrist-watch' || wristId === 'wrist-gold') {
          const dial = new THREE.Mesh(
            new THREE.BoxGeometry(0.09, 0.03, 0.09),
            mat(wristId === 'wrist-gold' ? '#FEF08A' : '#38BDF8', { emissive: wristId === 'wrist-gold' ? '#F59E0B' : '#0284C7', emissiveIntensity: 0.4 })
          );
          dial.position.set(side * 0.54, 0.85, 0.12);
          group.add(dial);
        }
      }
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

    // 얼굴
    const headY = 1.95;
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

    // 기본 헤어스타일 4종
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

    // 머리 악세사리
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
      const goldMat = mat('#FBBF24', { roughness: 0.25, metalness: 0.6, emissive: '#78350F', emissiveIntensity: 0.25 });
      add(new THREE.CylinderGeometry(0.28, 0.24, 0.2, 16), goldMat, 0, headY + 0.72, 0);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        add(new THREE.ConeGeometry(0.06, 0.14, 8), goldMat, Math.cos(angle) * 0.24, headY + 0.86, Math.sin(angle) * 0.24);
      }
    }

    // 손 / 성물
    if (handId) {
      const handGroup = new THREE.Group();
      handGroup.position.set(-0.6, 0.78, 0.15);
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
          new THREE.OctahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({ color: '#F472B6', emissive: '#EC4899', emissiveIntensity: 0.65, roughness: 0.2 })
        );
        star.position.y = 0.8;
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
        const goldMat = mat('#FBBF24', { metalness: 0.7, roughness: 0.2 });
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.3, 12), mat('#1E3A8A'));
        grip.position.y = 0.08;
        const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), goldMat);
        pommel.position.y = -0.08;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.1), goldMat);
        guard.position.y = 0.25;
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.075, 0),
          new THREE.MeshStandardMaterial({ color: '#38BDF8', emissive: '#0284C7', emissiveIntensity: 0.9 })
        );
        gem.position.set(0, 0.25, 0.05);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 1.05, 0.035),
          new THREE.MeshStandardMaterial({ color: '#E0F2FE', emissive: '#38BDF8', emissiveIntensity: 0.85, roughness: 0.15 })
        );
        blade.position.y = 0.8;
        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(0.095, 0.22, 4),
          new THREE.MeshStandardMaterial({ color: '#E0F2FE', emissive: '#38BDF8', emissiveIntensity: 0.85 })
        );
        tip.rotation.y = Math.PI / 4;
        tip.position.y = 1.43;
        handGroup.add(grip, pommel, guard, gem, blade, tip);
      } else if (handId === 'hand-trident') {
        const goldMat = mat('#F59E0B', { metalness: 0.75, roughness: 0.2 });
        const aquaGlow = new THREE.MeshStandardMaterial({ color: '#6EE7B7', emissive: '#10B981', emissiveIntensity: 0.9 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 12), goldMat);
        shaft.position.y = 0.45;
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.07), goldMat);
        cross.position.y = 1.04;
        const centerProng = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.44, 8), aquaGlow);
        centerProng.position.y = 1.28;
        const leftProng = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.34, 8), aquaGlow);
        leftProng.position.set(-0.18, 1.22, 0);
        const rightProng = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.34, 8), aquaGlow);
        rightProng.position.set(0.18, 1.22, 0);
        handGroup.add(shaft, cross, centerProng, leftProng, rightProng);
      } else if (handId === 'hand-mjolnir') {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.85, 12), mat('#78350F'));
        handle.position.y = 0.32;
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.48, 0.3, 0.32),
          mat('#475569', { metalness: 0.65, roughness: 0.25 })
        );
        head.position.y = 0.82;
        const core = new THREE.Mesh(
          new THREE.BoxGeometry(0.51, 0.1, 0.35),
          new THREE.MeshStandardMaterial({ color: '#93C5FD', emissive: '#3B82F6', emissiveIntensity: 1.0 })
        );
        core.position.y = 0.82;
        handGroup.add(handle, head, core);
      } else if (handId === 'hand-dragonsword') {
        const darkMetal = mat('#18181B', { metalness: 0.6, roughness: 0.3 });
        const magmaMat = new THREE.MeshStandardMaterial({
          color: '#FB923C',
          emissive: '#EA580C',
          emissiveIntensity: 0.95,
          roughness: 0.2
        });
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.32, 12), darkMetal);
        grip.position.y = 0.08;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.12), mat('#DC2626', { metalness: 0.5 }));
        guard.position.y = 0.26;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.15, 0.045), darkMetal);
        blade.position.y = 0.86;
        const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.055), magmaMat);
        coreStrip.position.y = 0.86;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.28, 4), magmaMat);
        tip.rotation.y = Math.PI / 4;
        tip.position.y = 1.56;
        handGroup.add(grip, guard, blade, coreStrip, tip);

        addFlameParticles(handGroup, outEffects, [
          { x: -0.1, y: 0.6, z: 0.04, rise: 0.25 },
          { x: 0.1, y: 0.9, z: -0.04, rise: 0.28 },
          { x: 0, y: 1.25, z: 0.03, rise: 0.3 }
        ]);
      }

      group.add(handGroup);
    }

    // 날개 / 망토
    if (backId === 'back-cape-red' || backId === 'back-cape-glow') {
      const isGlow = backId === 'back-cape-glow';
      const capeMat = isGlow
        ? new THREE.MeshStandardMaterial({
            color: '#FDE047',
            emissive: '#F59E0B',
            emissiveIntensity: 0.75,
            roughness: 0.25,
            side: THREE.DoubleSide
          })
        : mat('#DC2626', { roughness: 0.65, side: THREE.DoubleSide });

      const cape = add(new THREE.BoxGeometry(0.76, 0.96, 0.05), capeMat, 0, 0.84, -0.37);
      cape.rotation.x = 0.22;

      if (isGlow) {
        const aura = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.95, 32),
          new THREE.MeshBasicMaterial({ color: '#FEF08A', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
        );
        aura.position.set(0, 0.95, -0.44);
        group.add(aura);
      }
    } else if (backId === 'back-wing-angel') {
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#E0F2FE',
        emissiveIntensity: 0.35,
        roughness: 0.4
      });
      [-1, 1].forEach((side, idx) => {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(side * 0.22, 1.1, -0.35);
        wingPivot.rotation.y = -side * 0.22;

        const upper = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.06), wingMat);
        upper.position.set(side * 0.34, 0.08, 0);
        upper.rotation.z = side * 0.4;

        const lower = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.2, 0.05), wingMat);
        lower.position.set(side * 0.25, -0.16, 0);
        lower.rotation.z = side * 0.14;

        wingPivot.add(upper, lower);
        group.add(wingPivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: wingPivot,
            baseRotY: wingPivot.rotation.y,
            speed: 3.2,
            amp: 0.14,
            phase: idx * 0.4
          });
        }
      });
    } else if (backId === 'back-wing-fairy') {
      const upperMat = new THREE.MeshStandardMaterial({
        color: '#E879F9',
        emissive: '#A855F7',
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.85,
        roughness: 0.2
      });
      const lowerMat = new THREE.MeshStandardMaterial({
        color: '#F472B6',
        emissive: '#EC4899',
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.85,
        roughness: 0.2
      });

      [-1, 1].forEach((side, idx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.18, 1.08, -0.35);
        pivot.rotation.y = -side * 0.28;

        const topWing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.04, 20), upperMat);
        topWing.rotation.x = Math.PI / 2;
        topWing.scale.set(1.25, 1, 0.85);
        topWing.position.set(side * 0.44, 0.22, 0);
        topWing.rotation.z = side * 0.35;

        const botWing = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.04, 20), lowerMat);
        botWing.rotation.x = Math.PI / 2;
        botWing.position.set(side * 0.34, -0.2, 0);
        botWing.rotation.z = -side * 0.25;

        pivot.add(topWing, botWing);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 5.5,
            amp: 0.22,
            phase: idx * 0.25
          });
        }
      });
    } else if (backId === 'back-wing-dragon') {
      const boneMat = mat('#1E1B4B', { roughness: 0.35, metalness: 0.3 });
      const membraneMat = new THREE.MeshStandardMaterial({
        color: '#6D28D9',
        emissive: '#4C1D95',
        emissiveIntensity: 0.65,
        roughness: 0.35
      });

      [-1, 1].forEach((side, idx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 1.12, -0.36);
        pivot.rotation.y = -side * 0.24;

        const topBone = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.09, 0.07), boneMat);
        topBone.position.set(side * 0.45, 0.24, 0);
        topBone.rotation.z = side * 0.48;

        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 8), mat('#E2E8F0'));
        claw.position.set(side * 0.85, 0.46, 0);
        claw.rotation.z = -side * 0.5;

        const web1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.04), membraneMat);
        web1.position.set(side * 0.42, 0.05, 0);
        web1.rotation.z = side * 0.32;

        const web2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.28, 0.04), membraneMat);
        web2.position.set(side * 0.3, -0.2, 0);
        web2.rotation.z = side * 0.1;

        pivot.add(topBone, claw, web1, web2);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 2.8,
            amp: 0.16,
            phase: idx * 0.3
          });
        }
      });
    } else if (backId === 'back-wing-galaxy') {
      const cosmicOuter = new THREE.MeshStandardMaterial({
        color: '#312E81',
        emissive: '#4F46E5',
        emissiveIntensity: 0.75,
        roughness: 0.25
      });
      const cosmicInner = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        emissive: '#0284C7',
        emissiveIntensity: 0.85,
        roughness: 0.2
      });

      [-1, 1].forEach((side, sideIdx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 1.12, -0.36);
        pivot.rotation.y = -side * 0.25;

        const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.3, 0.06), cosmicOuter);
        w1.position.set(side * 0.44, 0.18, 0);
        w1.rotation.z = side * 0.46;

        const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.22, 0.065), cosmicInner);
        w2.position.set(side * 0.36, -0.04, 0.01);
        w2.rotation.z = side * 0.26;

        const w3 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.05), cosmicOuter);
        w3.position.set(side * 0.26, -0.24, 0);
        w3.rotation.z = side * 0.06;

        pivot.add(w1, w2, w3);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 3.0,
            amp: 0.15,
            phase: sideIdx * 0.35
          });

          for (let i = 0; i < 4; i++) {
            const starMesh = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.085, 0),
              new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#7DD3FC', transparent: true, opacity: 0.9 })
            );
            const sx = side * (0.35 + i * 0.16);
            const sy = 0.92 + (i % 3) * 0.18;
            const sz = -0.44;
            starMesh.position.set(sx, sy, sz);
            group.add(starMesh);

            outEffects.push({
              type: 'star',
              mesh: starMesh,
              baseY: sy,
              speed: 4.5 + i * 0.7,
              phase: sideIdx * 1.9 + i * 1.3
            });
          }
        }
      });
    } else if (backId === 'back-wing-phoenix') {
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#FF5722',
        emissive: '#FF3D00',
        emissiveIntensity: 0.95,
        roughness: 0.2
      });

      [-1, 1].forEach((side) => {
        const upper = add(new THREE.BoxGeometry(0.76, 0.3, 0.06), wingMat, side * 0.52, 1.16, -0.36);
        upper.rotation.z = side * 0.44;
        upper.rotation.y = -side * 0.25;

        const lower = add(new THREE.BoxGeometry(0.54, 0.22, 0.05), wingMat, side * 0.42, 0.92, -0.36);
        lower.rotation.z = side * 0.16;
        lower.rotation.y = -side * 0.25;

        const anchors = [];
        for (let i = 0; i < 6; i++) {
          anchors.push({
            x: side * (0.28 + i * 0.13),
            y: 0.94 + (i % 3) * 0.14,
            z: -0.43 - (i % 2) * 0.03,
            rotZ: -side * (0.12 + (i % 3) * 0.08),
            rise: 0.38
          });
        }
        addFlameParticles(group, outEffects, anchors);
      });
    } else if (backId === 'back-wing-thunder') {
      const boltMat = new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        emissive: '#0284C7',
        emissiveIntensity: 1.0,
        roughness: 0.15
      });
      const goldTrim = mat('#FACC15', { metalness: 0.7, roughness: 0.2 });

      [-1, 1].forEach((side, sideIdx) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.2, 1.14, -0.36);
        pivot.rotation.y = -side * 0.24;

        const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldTrim);
        core.position.set(side * 0.14, 0.04, 0);

        const blade1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.05, 4), boltMat);
        blade1.position.set(side * 0.56, 0.32, 0);
        blade1.rotation.z = -side * 1.05;

        const blade2 = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.85, 4), boltMat);
        blade2.position.set(side * 0.5, 0.04, 0);
        blade2.rotation.z = -side * 1.32;

        const blade3 = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.68, 4), boltMat);
        blade3.position.set(side * 0.4, -0.22, 0);
        blade3.rotation.z = -side * 1.55;

        pivot.add(core, blade1, blade2, blade3);
        group.add(pivot);

        if (Array.isArray(outEffects)) {
          outEffects.push({
            type: 'wingFlap',
            mesh: pivot,
            baseRotY: pivot.rotation.y,
            speed: 4.2,
            amp: 0.14,
            phase: sideIdx * 0.3
          });
        }
      });
    }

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
      const height = classroom3dCanvasWrap.clientHeight || 520;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#E2E8F0');

      const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 140);
      camera.position.set(0, 8.6, 17.5);
      camera.lookAt(0, 1.3, 1.5);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      classroom3dCanvasWrap.innerHTML = '';
      classroom3dCanvasWrap.appendChild(renderer.domElement);

      scene.add(new THREE.HemisphereLight(0xffffff, 0xe5e7eb, 1.7));
      const dirLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
      dirLight.position.set(8, 14, 10);
      dirLight.castShadow = true;
      scene.add(dirLight);

      const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
      const box = (w, hh, d, m, x, y, z, shadow = true) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m);
        mesh.position.set(x, y, z);
        mesh.castShadow = shadow;
        mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
      };
      const canvasTex = (w, hh, draw) => {
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = hh;
        draw(cv.getContext('2d'));
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
      scene.background = new THREE.Color('#1b2438');
      Object.assign(dirLight.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
      dirLight.shadow.camera.updateProjectionMatrix();
      dirLight.shadow.mapSize.set(2048, 2048);
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      scene.children.find((o) => o.isHemisphereLight).intensity = 1.25;

      const planks = canvasTex(512, 512, (g) => {
        for (let i = 0; i < 16; i++) {
          g.fillStyle = ['#c9965f', '#bd8a55', '#d2a26b'][i % 3];
          g.fillRect(i * 32, 0, 31, 512);
          g.fillStyle = '#8a6038';
          g.fillRect(i * 32, (i * 137) % 512, 31, 3);
        }
      });
      const wood = M('#8b5a33'), darkWood = M('#5f3b22'), wall = M('#efe2c6');
      box(25, 0.3, 18, M('#ffffff', { map: planks }), 0, -0.15, 2.5, false);
      box(3, 0.02, 14, M('#8f2d3b'), 0, 0.01, 3.6, false);
      box(25, 7.4, 0.3, wall, 0, 3.55, -6.2, false);
      [-12.4, 12.4].forEach((x) => {
        box(0.3, 7.4, 18, wall, x, 3.55, 2.5, false);
        box(0.36, 1.3, 18, wood, x * 0.995, 0.65, 2.5, false);
      });
      box(25, 1.3, 0.36, wood, 0, 0.65, -6.18, false);
      [-12, -3.3, 3.3, 12].forEach((x) => box(0.45, 7.4, 0.45, darkWood, x, 3.7, -5.95));
      box(25, 0.4, 0.5, darkWood, 0, 6.9, -5.9);

      const glass = canvasTex(256, 384, (g) => {
        g.beginPath();
        g.moveTo(8, 376); g.lineTo(8, 130); g.quadraticCurveTo(16, 20, 128, 6);
        g.quadraticCurveTo(240, 20, 248, 130); g.lineTo(248, 376); g.closePath();
        g.save(); g.clip();
        const colors = ['#f6c453', '#e8697a', '#5fb3e8', '#7ed3a0', '#a98be0', '#ffe8a3'];
        for (let y = 0; y < 12; y++) {
          for (let x = 0; x < 6; x++) {
            g.fillStyle = colors[(x * 2 + y * 5) % 6];
            g.fillRect(x * 44, y * 34, 44, 34);
            g.strokeStyle = '#4a3424'; g.lineWidth = 4;
            g.strokeRect(x * 44, y * 34, 44, 34);
          }
        }
        g.restore(); g.lineWidth = 14; g.strokeStyle = '#5f3b22'; g.stroke();
      });
      const glassMat = new THREE.MeshBasicMaterial({ map: glass, transparent: true });
      const windowAt = (w, hh, x, y, z, ry = 0) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), glassMat);
        m.position.set(x, y, z); m.rotation.y = ry;
        scene.add(m);
      };
      windowAt(4.4, 5.4, 0, 3.9, -6.02);
      [-3.5, 1.5, 6.5].forEach((z) => {
        windowAt(2, 3.6, -12.2, 3.5, z, Math.PI / 2);
        windowAt(2, 3.6, 12.2, 3.5, z, -Math.PI / 2);
      });

      // 강단, 십자가, 강대상
      box(9, 0.25, 2.4, wood, 0, 0.12, -4.9);
      box(0.2, 1.5, 0.14, darkWood, 0, 4.9, -5.9);
      box(0.95, 0.2, 0.14, darkWood, 0, 5.15, -5.9);
      box(1.3, 1.2, 0.7, wood, 0, 0.85, -4.6);
      box(1.5, 0.14, 0.85, darkWood, 0, 1.5, -4.6);
      const gold = M('#f4c453', { metalness: 0.4, roughness: 0.4 });
      box(0.12, 0.6, 0.04, gold, 0, 0.9, -4.23);
      box(0.4, 0.11, 0.04, gold, 0, 1.0, -4.23);

      const boardMesh = box(5.0, 1.75, 0.14, M('#ffffff', { map: makeChurchBannerTexture(className) }), -7.6, 3.6, -5.95);

      // 피아노
      const black = M('#16161a', { roughness: 0.25 });
      box(2.6, 1.3, 1.0, black, 7.6, 0.95, -4.9);
      box(2.4, 0.12, 0.45, black, 7.6, 1.0, -4.2);
      box(2.2, 0.05, 0.3, M('#ffffff'), 7.6, 1.09, -4.18);

      // 화분
      [-4.8, 4.8].forEach((x) => {
        box(0.5, 0.55, 0.5, M('#e8e2d6'), x, 0.52, -4.8);
        for (let i = 0; i < 5; i++) {
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), M('#3f8f55'));
          leaf.position.set(x + Math.sin(i * 2.4) * 0.22, 1.05 + i * 0.13, -4.8 + Math.cos(i * 2.4) * 0.18);
          leaf.castShadow = true;
          scene.add(leaf);
        }
      });

      // 긴 의자 (양옆, 가운데는 통로)
      [-7, 7].forEach((x) => [0.4, 2.7, 5.0, 7.3].forEach((z) => {
        box(5.6, 0.14, 0.7, wood, x, 0.55, z);
        box(5.6, 0.75, 0.12, wood, x, 0.98, z + 0.36);
        [-2.85, 2.85].forEach((dx) => box(0.14, 1.3, 0.85, darkWood, x + dx, 0.65, z + 0.05));
      }));

      // 선생님 캐릭터
      const teacher = buildRoblox3DCharacter({
        skin: 'cream', hair: 'short-female', hairColor: 'brown', top: 'top-lavender',
        bottom: 'bottom-basic', shoes: 'shoes-basic'
      }, []);
      teacher.position.set(2.6, 0.25, -4.4);
      const tag = makeNameSprite('선생님', false);
      if (tag) teacher.add(tag);
      scene.add(teacher);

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
          const lerpAlpha = Math.min(1, dt * 16);

          room3D.studentEntries.forEach((entry) => {
            entry.group.position.x += (entry.targetX - entry.group.position.x) * lerpAlpha;
            entry.group.position.z += (entry.targetZ - entry.group.position.z) * lerpAlpha;
            entry.group.rotation.y += (entry.targetRot - entry.group.rotation.y) * lerpAlpha;
          });

          animateAvatarEffects(room3D.effects, sec);
          room3D.renderer.render(room3D.scene, room3D.camera);
        }
      }
      requestAnimationFrame(animateRoom);
    } catch (err) {
      console.error('3D 교회실 초기화 오류:', err);
    }
  }

  function renderClassroom() {
    initRoom3D();
    renderChat();
    renderPopular();

    const onlineStudents = getOnlineStudents();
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
      const nextSig = `${JSON.stringify(stu.avatar)}|${isMine ? '1' : '0'}|${stu.name}`;
      let entry = room3D.studentEntries.get(stu.id);

      if (!entry || entry.signature !== nextSig) {
        if (entry) {
          room3D.scene.remove(entry.group);
          disposeGroup(entry.group);
        }
        const entryEffects = [];
        const charGroup = buildRoblox3DCharacter(stu.avatar, entryEffects);
        if (!charGroup) return;
        charGroup.userData.effects = entryEffects;

        const sprite = makeNameSprite(stu.name, isMine);
        if (sprite) charGroup.add(sprite);

        if (isMine) {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(0.62, 0.8, 40),
            new THREE.MeshBasicMaterial({ color: '#2563EB', side: THREE.DoubleSide })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.03;
          charGroup.add(ring);
        }

        const startX = stu.x ?? 0;
        const startZ = stu.z ?? 1.2;
        const startRot = stu.rot ?? 0;
        charGroup.position.set(startX, 0, startZ);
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

  function moveStudent(dir) {
    if (!classroomView || classroomView.classList.contains('hidden')) return;
    const student = getLoggedInStudent();
    if (!student) return;

    const step = 0.35;
    if (dir === 'left') student.x = Math.max(-10.8, student.x - step);
    if (dir === 'right') student.x = Math.min(10.8, student.x + step);
    if (dir === 'up') student.z = Math.max(-3.2, student.z - step);
    if (dir === 'down') student.z = Math.min(9.5, student.z + step);
    student.rot = DIR_ROT[dir];

    const entry = room3D.studentEntries.get(student.id);
    if (entry) {
      entry.targetX = student.x;
      entry.targetZ = student.z;
      entry.targetRot = student.rot;
      entry.group.position.x = student.x;
      entry.group.position.z = student.z;
      entry.group.rotation.y = student.rot;
    }

    clearTimeout(moveSaveTimer);
    moveSaveTimer = setTimeout(() => patchStudentTransform(student), 1000);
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

  function initStudio3D() {
    if (studio3D.initialized || !studio3dCanvasWrap || !window.THREE) return;

    try {
      const THREE = window.THREE;
      const width = studio3DCanvasWrap.clientWidth || 330;
      const height = studio3DCanvasWrap.clientHeight || 330;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#1E293B');

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 1.75, 5.4);
      camera.lookAt(0, 1.35, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      studio3dCanvasWrap.innerHTML = '';
      studio3dCanvasWrap.appendChild(renderer.domElement);

      scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.8));
      const light = new THREE.DirectionalLight(0xfffaf0, 1.6);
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
          studio3D.renderer.render(studio3D.scene, studio3D.camera);
        }
      }
      requestAnimationFrame(animateStudio);
    } catch (err) {
      console.error('3D 스튜디오 초기화 오류:', err);
    }
  }

  function renderStudentStudio() {
    const student = getLoggedInStudent();
    if (!student) return;

    initStudio3D();

    const isShopMode = currentStudioMode === 'shop';
    if (studioPanelTitle) {
      studioPanelTitle.textContent = isShopMode
        ? '🛍️ 달란트 상점 (TALENT STORE)'
        : '👕 내 옷장 & 아바타 꾸미기';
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
      const nextGroup = buildRoblox3DCharacter(activeAvatar, studio3D.effects);
      if (nextGroup) {
        studio3D.scene.add(nextGroup);
        studio3D.avatarGroup = nextGroup;
      }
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

    // 옷장 모드 렌더링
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
          emptyMsg.textContent = '이 카테고리에 보유한 아이템이 아직 없습니다. 달란트 상점에서 구매해 보세요!';
          itemRow.appendChild(emptyMsg);
        } else {
          ownedFiltered.forEach((item) => {
            const isEquipped = student.avatar[item.slot] === item.id;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `chip-btn ${isEquipped ? 'selected' : ''}`;
            btn.innerHTML = `${itemThumb(item)} ${item.name}`;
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

    // 상점 모드 렌더링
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
          const effectTag = item.price >= 200 ? ' · ✨특별이펙트' : '';
          card.innerHTML = `
            <div class="shop-item-top">
              <span class="cloth-color-box" style="background:${item.color}">${itemThumb(item)}</span>
              <div>
                <div class="shop-item-title">${item.name}</div>
                <div class="shop-item-meta">🪙 ${item.price} 코인 · ${slotLabel}${effectTag}${isPreviewing ? ' · 미리보기 중' : ''}</div>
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
                if (saveStatusText) saveStatusText.textContent = `'${item.name}' 구매 및 착용 완료!`;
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
      resizeAll3D();
    } else if (target === 'wardrobe' || target === 'shop') {
      currentStudioMode = target;
      studioView?.classList.remove('hidden');
      if (target === 'wardrobe') wardrobeTabBtn?.classList.add('active');
      if (target === 'shop') shopTabBtn?.classList.add('active');
      if (saveStatusText) saveStatusText.textContent = '';
      renderStudentStudio();
      resizeAll3D();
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
      const statusText = isStudentOnline(stu) ? ' · 🟢 온라인' : '';
      info.append(nameEl, ` (${genderText}) · 🪙 ${stu.coins} 코인${statusText}`);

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