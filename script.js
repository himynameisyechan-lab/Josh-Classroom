import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCeLeUZ7zUOEPd3c4EAxDIdVehNypPN9A8',
  authDomain: 'joshclassroom-edf20.firebaseapp.com',
  projectId: 'joshclassroom-edf20',
  storageBucket: 'joshclassroom-edf20.firebasestorage.app',
  messagingSenderId: '593008733745',
  appId: '1:593008733745:web:6abcd7af12c9da7a672f10',
  measurementId: 'G-85C2V7YGP5'
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const classroomDocRef = doc(db, 'classrooms', 'main');

const SKIN_OPTIONS = [
  { id: 'cream', label: '크림', color: '#F5E6CC' },
  { id: 'white', label: '화이트', color: '#FFE8D6' },
  { id: 'brown', label: '브라운', color: '#8D5524' },
  { id: 'green', label: '초록', color: '#58B368' },
  { id: 'ghost-blue', label: '블루', color: '#9CC5E8' }
];

const HAIR_OPTIONS = [
  { id: 'short-male', label: '짧은 남자머리', gender: 'male' },
  { id: 'mid-male', label: '중간 남자머리', gender: 'male' },
  { id: 'long-female', label: '여자 긴머리', gender: 'female' },
  { id: 'short-female', label: '여자 단발머리', gender: 'female' }
];

// category: 'top' | 'bottom' | 'accessory'
// slot: 'top' | 'bottom' | 'hand' | 'hat' | 'back'
const CLOTHES_CATALOG = [
  // 상의
  { id: 'top-basic', category: 'top', slot: 'top', name: '기본 윗도리', color: '#4A77B5', price: 0, icon: '👕' },
  { id: 'top-rose', category: 'top', slot: 'top', name: '로즈 윗도리', color: '#E06D84', price: 0, icon: '👚' },
  { id: 'top-red', category: 'top', slot: 'top', name: '빨간 후드티', color: '#D9534F', price: 3, icon: '🧥' },
  { id: 'top-mint', category: 'top', slot: 'top', name: '민트 맨투맨', color: '#3A9D8F', price: 4, icon: '👕' },
  { id: 'top-gold', category: 'top', slot: 'top', name: '골드 스타티', color: '#E09F3E', price: 5, icon: '⭐' },
  { id: 'top-lavender', category: 'top', slot: 'top', name: '라벤더 니트', color: '#8B7EC8', price: 6, icon: '🧶' },
  { id: 'top-stripe', category: 'top', slot: 'top', name: '마린 스트라이프 티', color: '#2563EB', price: 7, icon: '🌊' },
  { id: 'top-royal', category: 'top', slot: 'top', name: '로열 블랙자켓', color: '#27272A', price: 9, icon: '🕴️' },

  // 하의
  { id: 'bottom-basic', category: 'bottom', slot: 'bottom', name: '기본 반바지', color: '#2C3E50', price: 0, icon: '🩳' },
  { id: 'bottom-denim', category: 'bottom', slot: 'bottom', name: '청반바지', color: '#3B6998', price: 3, icon: '👖' },
  { id: 'bottom-berry', category: 'bottom', slot: 'bottom', name: '버건디 반바지', color: '#7A2E4D', price: 4, icon: '🩳' },
  { id: 'bottom-khaki', category: 'bottom', slot: 'bottom', name: '카키 카고바지', color: '#6B705C', price: 5, icon: '🩳' },
  { id: 'bottom-skirt', category: 'bottom', slot: 'bottom', name: '플리츠 스커트', color: '#EC4899', price: 7, icon: '👗' },
  { id: 'bottom-jogger', category: 'bottom', slot: 'bottom', name: '스포티 조거팬츠', color: '#4B5563', price: 8, icon: '🏃' },

  // 악세사리 - 모자/머리띠
  { id: 'hat-cap', category: 'accessory', slot: 'hat', name: '네이비 캡모자', color: '#1E3A8A', price: 5, icon: '🧢' },
  { id: 'hat-beanie', category: 'accessory', slot: 'hat', name: '포근 니트 비니', color: '#DC2626', price: 6, icon: '🧶' },
  { id: 'hat-bunny', category: 'accessory', slot: 'hat', name: '토끼 귀 머리띠', color: '#F9A8D4', price: 8, icon: '🐰' },
  { id: 'hat-bear', category: 'accessory', slot: 'hat', name: '곰돌이 머리띠', color: '#92400E', price: 8, icon: '🐻' },
  { id: 'hat-crown', category: 'accessory', slot: 'hat', name: '황금 미니 왕관', color: '#FBBF24', price: 18, icon: '👑', legendary: true },

  // 악세사리 - 무기 (손)
  { id: 'hand-bat', category: 'accessory', slot: 'hand', name: '나무 야구방망이', color: '#C68B59', price: 6, icon: '⚾' },
  { id: 'hand-carrot', category: 'accessory', slot: 'hand', name: '당근 해머', color: '#F97316', price: 8, icon: '🥕' },
  { id: 'hand-sword', category: 'accessory', slot: 'hand', name: '용사의 목검', color: '#94A3B8', price: 9, icon: '🗡️' },
  { id: 'hand-wand', category: 'accessory', slot: 'hand', name: '별빛 요정완드', color: '#F472B6', price: 10, icon: '🪄' },
  { id: 'hand-paladin', category: 'accessory', slot: 'hand', name: '성기사의 빛의 검', color: '#38BDF8', price: 25, icon: '⚔️', legendary: true },
  { id: 'hand-trident', category: 'accessory', slot: 'hand', name: '심해의 황금 삼지창', color: '#10B981', price: 32, icon: '🔱', legendary: true },
  { id: 'hand-mjolnir', category: 'accessory', slot: 'hand', name: '천둥신의 번개 망치', color: '#60A5FA', price: 40, icon: '🔨', legendary: true },
  { id: 'hand-dragonsword', category: 'accessory', slot: 'hand', name: '드래곤 불꽃 대검', color: '#EF4444', price: 55, icon: '🔥', legendary: true },

  // 악세사리 - 망토 & 화려한 날개 (등)
  { id: 'back-cape-red', category: 'accessory', slot: 'back', name: '히어로 빨간 망토', color: '#DC2626', price: 12, icon: '🦸' },
  { id: 'back-wing-fairy', category: 'accessory', slot: 'back', name: '신비한 요정 나비날개', color: '#C084FC', price: 28, icon: '🦋', legendary: true },
  { id: 'back-wing-angel', category: 'accessory', slot: 'back', name: '순백의 천사 날개', color: '#F8FAFC', price: 35, icon: '🪽', legendary: true },
  { id: 'back-wing-dragon', category: 'accessory', slot: 'back', name: '어둠의 드래곤 날개', color: '#6D28D9', price: 45, icon: '🦇', legendary: true },
  { id: 'back-cape-glow', category: 'accessory', slot: 'back', name: '빛나는 황금 망토', color: '#FDE047', price: 50, icon: '✨', legendary: true },
  { id: 'back-wing-galaxy', category: 'accessory', slot: 'back', name: '은하수 별빛 날개', color: '#312E81', price: 65, icon: '🌌', legendary: true },
  { id: 'back-wing-phoenix', category: 'accessory', slot: 'back', name: '전설의 불사조 날개', color: '#FB7185', price: 80, icon: '🔥', legendary: true },
  { id: 'back-wing-thunder', category: 'accessory', slot: 'back', name: '뇌신의 번개 날개', color: '#0284C7', price: 95, icon: '⚡', legendary: true }
];

const SLOT_LABELS = {
  top: '상의',
  bottom: '하의',
  hand: '무기 / 손',
  hat: '머리 악세사리',
  back: '날개 / 망토'
};

const ITEM_CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'top', label: '상의' },
  { id: 'bottom', label: '하의' },
  { id: 'accessory', label: '무기 & 악세사리' }
];

function createDefaultStudent(id, name, coins, x, z, gender = 'male', skin = null, hair = null) {
  const isFemale = gender === 'female';
  const defaultHair = hair || (isFemale ? 'long-female' : 'short-male');
  const defaultSkin = skin || (isFemale ? 'white' : 'cream');
  const defaultTop = isFemale ? 'top-rose' : 'top-basic';

  return {
    id,
    name,
    gender: isFemale ? 'female' : 'male',
    coins,
    pin: '0000',
    x,
    z,
    rot: 0,
    ownedClothes: ['top-basic', 'top-rose', 'bottom-basic'],
    avatar: {
      skin: defaultSkin,
      hair: defaultHair,
      top: defaultTop,
      bottom: 'bottom-basic',
      hand: '',
      hat: '',
      back: ''
    }
  };
}

function normalizeStudents(rawList) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return [
      createDefaultStudent('stu-1', '민준', 5, -1.6, 1.2, 'male', 'cream', 'short-male'),
      createDefaultStudent('stu-2', '서연', 6, 1.6, 1.6, 'female', 'white', 'long-female')
    ];
  }

  return rawList.map((s, idx) => {
    const hairId = s.avatar?.hair || 'short-male';
    const inferredGender = s.gender || (hairId.includes('female') ? 'female' : 'male');
    const baseOwned = Array.isArray(s.ownedClothes) && s.ownedClothes.length > 0
      ? s.ownedClothes
      : ['top-basic', 'top-rose', 'bottom-basic'];

    return {
      ...s,
      gender: inferredGender,
      pin: typeof s.pin === 'string' && s.pin.trim() ? s.pin.trim() : '0000',
      rot: typeof s.rot === 'number' ? s.rot : 0,
      ownedClothes: Array.from(new Set([...baseOwned, 'top-basic', 'top-rose', 'bottom-basic'])),
      x: typeof s.x === 'number' ? s.x : -3 + ((idx * 2.2) % 6),
      z: typeof s.z === 'number' ? s.z : 1 + (idx % 3) * 1.4,
      avatar: {
        skin: s.avatar?.skin || 'cream',
        hair: hairId,
        top: s.avatar?.top || (inferredGender === 'female' ? 'top-rose' : 'top-basic'),
        bottom: s.avatar?.bottom || 'bottom-basic',
        hand: s.avatar?.hand || '',
        hat: s.avatar?.hat || '',
        back: s.avatar?.back || ''
      }
    };
  });
}

let className = '햇살영어반';
let teacherPin = '1234';
let students = normalizeStudents(null);
let messages = [];
let currentSession = null;
let isApplyingRemote = false;
let currentWardrobeCategory = 'all';
let currentShopCategory = 'all';

async function saveToFirestore() {
  if (isApplyingRemote) return;
  try {
    await setDoc(classroomDocRef, {
      className,
      teacherPin,
      students,
      messages,
      updatedAt: Date.now()
    }, { merge: true });
  } catch (err) {
    console.error('Firestore 저장 실패:', err);
    alert(`저장 실패: ${err.message}`);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const loginScreen = document.getElementById('loginScreen');
  const mainApp = document.getElementById('mainApp');
  const loginClassTitle = document.getElementById('loginClassTitle');
  const teacherLoginForm = document.getElementById('teacherLoginForm');
  const teacherPinInput = document.getElementById('teacherPinInput');
  const studentLoginForm = document.getElementById('studentLoginForm');
  const loginStudentSelect = document.getElementById('loginStudentSelect');
  const studentPinInput = document.getElementById('studentPinInput');

  const sessionBadge = document.getElementById('sessionBadge');
  const headerClassTitle = document.getElementById('headerClassTitle');
  const classroomTabBtn = document.getElementById('classroomTabBtn');
  const studioTabBtn = document.getElementById('studioTabBtn');
  const teacherTabBtn = document.getElementById('teacherTabBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  const classroomView = document.getElementById('classroomView');
  const studioView = document.getElementById('studioView');
  const teacherView = document.getElementById('teacherView');

  const controlTargetName = document.getElementById('controlTargetName');
  const classroomCountBadge = document.getElementById('classroomCountBadge');
  const classroom3dCanvasWrap = document.getElementById('classroom3dCanvasWrap');
  const nametagOverlay = document.getElementById('nametagOverlay');
  const classroomDpad = document.getElementById('classroomDpad');

  const chatMessageList = document.getElementById('chatMessageList');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const chatSendBtn = document.getElementById('chatSendBtn');
  const clearChatBtn = document.getElementById('clearChatBtn');

  const studioStudentLabel = document.getElementById('studioStudentLabel');
  const studentCoinDisplay = document.getElementById('studentCoinDisplay');
  const previewStudentName = document.getElementById('previewStudentName');
  const studio3dCanvasWrap = document.getElementById('studio3dCanvasWrap');
  const equippedSummary = document.getElementById('equippedSummary');
  const skinOptionsEl = document.getElementById('skinOptions');
  const hairOptionsEl = document.getElementById('hairOptions');
  const wardrobeOptionsEl = document.getElementById('wardrobeOptions');
  const shopCategoryTabs = document.getElementById('shopCategoryTabs');
  const shopItemGrid = document.getElementById('shopItemGrid');
  const saveStatusText = document.getElementById('saveStatusText');

  const classNameForm = document.getElementById('classNameForm');
  const classNameInput = document.getElementById('classNameInput');
  const addStudentForm = document.getElementById('addStudentForm');
  const newStudentName = document.getElementById('newStudentName');
  const teacherStudentList = document.getElementById('teacherStudentList');
  const newStudentPin = document.getElementById('newStudentPin');
  const teacherPinForm = document.getElementById('teacherPinForm');
  const newTeacherPin = document.getElementById('newTeacherPin');

  const room3D = {
    scene: null,
    camera: null,
    renderer: null,
    boardMesh: null,
    studentMeshes: new Map(),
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

  function formatChatTime(ts) {
    const d = new Date(ts || Date.now());
    return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }

  function renderChat() {
    if (!chatMessageList) return;
    const isTeacher = currentSession?.role === 'teacher';
    if (clearChatBtn) clearChatBtn.classList.toggle('hidden', !isTeacher);

    chatMessageList.innerHTML = '';
    if (messages.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'chat-item';
      empty.style.color = 'var(--text-muted)';
      empty.textContent = '아직 올라온 메시지가 없습니다.';
      chatMessageList.appendChild(empty);
      return;
    }

    messages.forEach((msg) => {
      const row = document.createElement('div');
      row.className = 'chat-item';

      const sender = document.createElement('span');
      sender.className = 'chat-sender';
      sender.textContent = `${msg.sender}:`;

      const text = document.createElement('span');
      text.textContent = msg.text;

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
    const text = (chatInput?.value || '').trim();
    if (!text) return;

    const senderName = currentSession.role === 'teacher'
      ? '선생님'
      : (getLoggedInStudent()?.name || '학생');

    messages = [
      ...messages.slice(-79),
      {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: senderName,
        text: text.slice(0, 120),
        createdAt: Date.now()
      }
    ];

    if (chatInput) chatInput.value = '';
    renderChat();
    await saveToFirestore();
  }

  if (chatForm) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sendChatMessage();
      return false;
    });
  }

  if (chatSendBtn) {
    chatSendBtn.addEventListener('click', (e) => {
      e.preventDefault();
      sendChatMessage();
    });
  }

  if (chatInput) {
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        sendChatMessage();
      }
    });
  }

  if (clearChatBtn) {
    clearChatBtn.addEventListener('click', async () => {
      if (currentSession?.role !== 'teacher') return;
      if (!confirm('교실 채팅 내역을 모두 비울까요?')) return;
      messages = [];
      renderChat();
      await saveToFirestore();
    });
  }

  function disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
  }

  // 통합 이펙트 애니메이션: 불꽃 상승, 별빛 반짝임, 번개 스파크, 날개 퍼덕임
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
      } else if (fx.type === 'spark') {
        const burst = Math.sin(timeSec * fx.speed + fx.phase);
        const visible = burst > 0.15;
        fx.mesh.visible = visible;
        if (visible) {
          fx.mesh.position.x = fx.baseX + Math.cos(timeSec * 22 + fx.phase) * 0.06;
          fx.mesh.position.y = fx.baseY + Math.sin(timeSec * 25 + fx.phase) * 0.08;
          fx.mesh.rotation.z = (fx.baseRotZ || 0) + burst * 0.45;
          fx.mesh.scale.setScalar(0.7 + burst * 0.6);
        }
      } else if (fx.type === 'wingFlap') {
        fx.mesh.rotation.y = fx.baseRotY + Math.sin(timeSec * fx.speed + fx.phase) * fx.amp;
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

  function makeChalkboardTexture(titleText) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#23292E';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#52525B';
    ctx.lineWidth = 18;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 66px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 26px "Noto Sans KR", sans-serif';
    ctx.fillText('OUR 3D CLASSROOM STUDIO', canvas.width / 2, canvas.height / 2 + 52);

    const texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }
    return texture;
  }

  function syncClassNameUI() {
    if (loginClassTitle) loginClassTitle.textContent = className;
    if (headerClassTitle) headerClassTitle.textContent = `${className} 3D 교실`;
    if (classNameInput && document.activeElement !== classNameInput) {
      classNameInput.value = className;
    }

    if (room3D.boardMesh && window.THREE) {
      if (room3D.boardMesh.material.map) {
        room3D.boardMesh.material.map.dispose();
      }
      room3D.boardMesh.material.map = makeChalkboardTexture(className);
      room3D.boardMesh.material.needsUpdate = true;
    }
  }

  function populateStudentLoginSelect() {
    if (!loginStudentSelect) return;
    const prevId = loginStudentSelect.value;
    loginStudentSelect.innerHTML = '';
    students.forEach((stu) => {
      const opt = document.createElement('option');
      opt.value = stu.id;
      const genderText = stu.gender === 'female' ? '여' : '남';
      opt.textContent = `${stu.name} (${genderText}) · ${stu.coins} 코인`;
      loginStudentSelect.appendChild(opt);
    });
    if (prevId && students.some((s) => s.id === prevId)) {
      loginStudentSelect.value = prevId;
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

  function buildRoblox3DCharacter(avatarData, outEffects = null) {
    const THREE = window.THREE;
    if (!THREE) return null;

    const skinObj = SKIN_OPTIONS.find((s) => s.id === avatarData?.skin) || SKIN_OPTIONS[0];
    const topObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.top) || CLOTHES_CATALOG[0];
    const bottomObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.bottom) || CLOTHES_CATALOG.find((c) => c.id === 'bottom-basic');
    const hairId = avatarData?.hair || 'short-male';
    const handId = avatarData?.hand || '';
    const hatId = avatarData?.hat || '';
    const backId = avatarData?.back || '';

    const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
    const skinMat = mat(skinObj.color);
    const topMat = mat(topObj.color);
    const bottomMat = mat(bottomObj.color);
    const hairMat = mat('#27272A', { roughness: 0.5, side: THREE.DoubleSide });
    const shoeMat = mat('#FFFFFF');
    const eyeMat = mat('#18181B', { roughness: 0.25 });
    const shineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const blushMat = new THREE.MeshBasicMaterial({ color: '#FF9BB0', transparent: true, opacity: 0.5 });

    const group = new THREE.Group();
    const add = (geo, m, x, y, z) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      group.add(mesh);
      return mesh;
    };

    [-0.17, 0.17].forEach((lx) => {
      add(new THREE.CylinderGeometry(0.12, 0.13, 0.42, 16), skinMat, lx, 0.33, 0);
      add(new THREE.SphereGeometry(0.15, 16, 12), shoeMat, lx, 0.1, 0.05).scale.set(1, 0.65, 1.35);
    });

    add(new THREE.CylinderGeometry(0.37, 0.4, 0.3, 24), bottomMat, 0, 0.62, 0);
    add(new THREE.CapsuleGeometry(0.36, 0.3, 8, 20), topMat, 0, 1.0, 0);

    [-1, 1].forEach((side) => {
      const arm = add(new THREE.CapsuleGeometry(0.11, 0.32, 6, 12), topMat, side * 0.45, 1.02, 0);
      arm.rotation.z = side * 0.35;
      add(new THREE.SphereGeometry(0.12, 16, 12), skinMat, side * 0.55, 0.76, 0);
    });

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

    // 1. 머리 악세사리 (hat)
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

    // 2. 손 악세사리 & 무기 (hand)
    if (handId) {
      const handGroup = new THREE.Group();
      handGroup.position.set(-0.6, 0.78, 0.15);
      handGroup.rotation.x = 0.55;
      handGroup.rotation.z = -0.18;

      if (handId === 'hand-bat') {
        const bat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.04, 0.95, 16),
          mat('#C68B59', { roughness: 0.5 })
        );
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
        // 성기사의 빛의 검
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
        // 심해의 황금 삼지창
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
        // 천둥신의 번개 망치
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
        // 드래곤 불꽃 대검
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

    // 3. 등 악세사리: 망토 & 화려한 날개 (back)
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
      // 신비한 요정 나비날개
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
      // 어둠의 드래곤 날개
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
      // 은하수 별빛 날개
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
      // 전설의 불사조 날개
      const wingMat = new THREE.MeshStandardMaterial({
        color: '#FF5722',
        emissive: '#FF3D00',
        emissiveIntensity: 0.95,
        roughness: 0.2
      });

      [-1, 1].forEach((side, sideIdx) => {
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
      // 뇌신의 번개 날개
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

          for (let i = 0; i < 4; i++) {
            const spark = new THREE.Mesh(
              new THREE.BoxGeometry(0.05, 0.24, 0.05),
              new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#38BDF8' })
            );
            const bx = side * (0.38 + i * 0.16);
            const by = 0.94 + (i % 3) * 0.16;
            const rotZ = side * (0.4 + i * 0.25);
            spark.position.set(bx, by, -0.43);
            spark.rotation.z = rotZ;
            group.add(spark);

            outEffects.push({
              type: 'spark',
              mesh: spark,
              baseX: bx,
              baseY: by,
              baseRotZ: rotZ,
              speed: 14 + i * 3,
              phase: sideIdx * 2.2 + i * 1.4
            });
          }
        }
      });
    }

    return group;
  }

  function initRoom3D() {
    if (room3D.initialized || !classroom3dCanvasWrap) return;

    if (!window.THREE) {
      classroom3dCanvasWrap.innerHTML = '<p style="padding:20px;">3D 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.</p>';
      return;
    }

    try {
      const THREE = window.THREE;
      const width = classroom3dCanvasWrap.clientWidth || 860;
      const height = classroom3dCanvasWrap.clientHeight || 460;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EAECEF');

      const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
      camera.position.set(0, 5.2, 10.5);
      camera.lookAt(0, 1.3, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      classroom3dCanvasWrap.innerHTML = '';
      classroom3dCanvasWrap.appendChild(renderer.domElement);

      scene.add(new THREE.HemisphereLight(0xffffff, 0xe5e7eb, 1.65));
      const dirLight = new THREE.DirectionalLight(0xfffaf0, 1.5);
      dirLight.position.set(5, 10, 7);
      dirLight.castShadow = true;
      scene.add(dirLight);

      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(13, 0.3, 9.5),
        new THREE.MeshStandardMaterial({ color: '#DFC7A7', roughness: 0.82 })
      );
      floor.position.set(0, -0.15, 0.8);
      floor.receiveShadow = true;
      scene.add(floor);

      const rug = new THREE.Mesh(
        new THREE.CylinderGeometry(2.8, 2.8, 0.04, 48),
        new THREE.MeshStandardMaterial({ color: '#D4D8DD', roughness: 0.95 })
      );
      rug.position.set(0, 0.02, 1.4);
      rug.receiveShadow = true;
      scene.add(rug);

      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(13, 5.2, 0.3),
        new THREE.MeshStandardMaterial({ color: '#F5F5F4', roughness: 0.9 })
      );
      backWall.position.set(0, 2.45, -3.8);
      scene.add(backWall);

      const wainscot = new THREE.Mesh(
        new THREE.BoxGeometry(13, 1.0, 0.34),
        new THREE.MeshStandardMaterial({ color: '#E7E5E4', roughness: 0.85 })
      );
      wainscot.position.set(0, 0.35, -3.78);
      scene.add(wainscot);

      const boardMesh = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 2.0, 0.14),
        new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(className), roughness: 0.6 })
      );
      boardMesh.position.set(0, 2.55, -3.58);
      scene.add(boardMesh);

      [-4.4, 4.4].forEach((wx) => {
        const winFrame = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 1.9, 0.14),
          new THREE.MeshStandardMaterial({ color: '#FFFFFF' })
        );
        winFrame.position.set(wx, 2.6, -3.58);

        const winGlass = new THREE.Mesh(
          new THREE.BoxGeometry(1.62, 1.62, 0.16),
          new THREE.MeshBasicMaterial({ color: '#DCEAF7' })
        );
        winGlass.position.set(wx, 2.6, -3.57);
        scene.add(winFrame, winGlass);
      });

      [-5.2, 5.2].forEach((px) => {
        const pot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.32, 0.6, 24),
          new THREE.MeshStandardMaterial({ color: '#A8A29E', roughness: 0.75 })
        );
        pot.position.set(px, 0.3, -2.5);
        pot.castShadow = true;
        scene.add(pot);

        [[0, 1.0, 0, 0.5], [-0.28, 0.82, 0.1, 0.32], [0.3, 0.86, 0.05, 0.34]].forEach(([lx, ly, lz, r]) => {
          const leaf = new THREE.Mesh(
            new THREE.SphereGeometry(r, 20, 16),
            new THREE.MeshStandardMaterial({ color: '#5F8D78', roughness: 0.65 })
          );
          leaf.position.set(px + lx, ly, -2.5 + lz);
          leaf.castShadow = true;
          scene.add(leaf);
        });
      });

      room3D.scene = scene;
      room3D.camera = camera;
      room3D.renderer = renderer;
      room3D.boardMesh = boardMesh;
      room3D.initialized = true;

      const startTime = performance.now();
      function animateRoom(now) {
        requestAnimationFrame(animateRoom);
        if (classroomView && !classroomView.classList.contains('hidden') && room3D.renderer) {
          const sec = ((now || performance.now()) - startTime) * 0.001;
          animateAvatarEffects(room3D.effects, sec);
          room3D.renderer.render(room3D.scene, room3D.camera);
        }
      }
      requestAnimationFrame(animateRoom);
    } catch (err) {
      console.error('3D 교실 초기화 오류:', err);
    }
  }

  function renderClassroom() {
    initRoom3D();
    renderChat();

    const loggedStudent = getLoggedInStudent();
    if (classroomCountBadge) classroomCountBadge.textContent = `${students.length}명 출석`;
    if (controlTargetName) {
      controlTargetName.textContent = loggedStudent
        ? `${loggedStudent.name} (내 3D 아바타)`
        : '선생님 관전 모드';
    }
    if (classroomDpad) classroomDpad.classList.toggle('hidden', !loggedStudent);
    if (nametagOverlay) nametagOverlay.innerHTML = '';

    students.forEach((stu) => {
      const isMine = loggedStudent && loggedStudent.id === stu.id;
      if (nametagOverlay) {
        const chip = document.createElement('span');
        chip.className = `roster-chip ${isMine ? 'active' : ''}`;
        chip.textContent = `${stu.name} · ${stu.coins} 코인`;
        nametagOverlay.appendChild(chip);
      }
    });

    if (!room3D.initialized || !window.THREE) return;
    const THREE = window.THREE;

    room3D.studentMeshes.forEach((mesh) => {
      room3D.scene.remove(mesh);
      disposeGroup(mesh);
    });
    room3D.studentMeshes.clear();
    room3D.effects = [];

    students.forEach((stu) => {
      const charGroup = buildRoblox3DCharacter(stu.avatar, room3D.effects);
      if (!charGroup) return;
      charGroup.position.set(stu.x || 0, 0, stu.z || 1.2);
      charGroup.rotation.y = stu.rot || 0;

      const isMine = loggedStudent && loggedStudent.id === stu.id;
      if (isMine) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.62, 0.8, 40),
          new THREE.MeshBasicMaterial({ color: '#141416', side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        charGroup.add(ring);
      }

      room3D.scene.add(charGroup);
      room3D.studentMeshes.set(stu.id, charGroup);
    });
  }

  const DIR_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const DIR_ROT = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
  let moveSaveTimer = null;

  function moveStudent(dir) {
    if (!classroomView || classroomView.classList.contains('hidden')) return;
    const student = getLoggedInStudent();
    if (!student) return;

    const step = 0.35;
    if (dir === 'left') student.x = Math.max(-5.2, student.x - step);
    if (dir === 'right') student.x = Math.min(5.2, student.x + step);
    if (dir === 'up') student.z = Math.max(-1.6, student.z - step);
    if (dir === 'down') student.z = Math.min(4.2, student.z + step);
    student.rot = DIR_ROT[dir];

    const mesh = room3D.studentMeshes.get(student.id);
    if (mesh) {
      mesh.position.x = student.x;
      mesh.position.z = student.z;
      mesh.rotation.y = student.rot;
    }

    clearTimeout(moveSaveTimer);
    moveSaveTimer = setTimeout(saveToFirestore, 350);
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
        holdTimer = setInterval(() => moveStudent(btn.dataset.dir), 120);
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
      const width = studio3dCanvasWrap.clientWidth || 340;
      const height = studio3dCanvasWrap.clientHeight || 320;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#F5F5F4');

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 1.65, 4.7);
      camera.lookAt(0, 1.35, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      studio3dCanvasWrap.innerHTML = '';
      studio3dCanvasWrap.appendChild(renderer.domElement);

      scene.add(new THREE.HemisphereLight(0xffffff, 0xe5e7eb, 1.7));
      const light = new THREE.DirectionalLight(0xfffaf0, 1.5);
      light.position.set(3, 6, 4);
      scene.add(light);

      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.2, 0.14, 48),
        new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.5 })
      );
      pad.position.y = -0.07;
      scene.add(pad);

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

    const genderLabel = student.gender === 'female' ? '여' : '남';
    if (studioStudentLabel) studioStudentLabel.textContent = `${student.name} (${genderLabel})`;
    if (studentCoinDisplay) studentCoinDisplay.textContent = `${student.coins} 코인`;
    if (previewStudentName) previewStudentName.textContent = `${student.name}의 3D 아바타`;

    studio3D.effects = [];
    if (studio3D.initialized) {
      if (studio3D.avatarGroup) {
        studio3D.scene.remove(studio3D.avatarGroup);
        disposeGroup(studio3D.avatarGroup);
      }
      const nextGroup = buildRoblox3DCharacter(student.avatar, studio3D.effects);
      if (nextGroup) {
        studio3D.scene.add(nextGroup);
        studio3D.avatarGroup = nextGroup;
      }
    }

    const equippedNames = ['top', 'bottom', 'hat', 'hand', 'back']
      .map((slot) => CLOTHES_CATALOG.find((c) => c.id === student.avatar[slot])?.name)
      .filter(Boolean);
    if (equippedSummary) {
      equippedSummary.textContent = `착용 중: ${equippedNames.join(' · ') || '기본 의상'}`;
    }

    if (hairOptionsEl) {
      hairOptionsEl.innerHTML = '';
      HAIR_OPTIONS.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `chip-btn ${student.avatar.hair === opt.id ? 'selected' : ''}`;
        btn.textContent = opt.label;
        btn.addEventListener('click', async () => {
          student.avatar.hair = opt.id;
          student.gender = opt.gender;
          renderStudentStudio();
          if (saveStatusText) saveStatusText.textContent = '저장 중...';
          await saveToFirestore();
          if (saveStatusText) saveStatusText.textContent = '저장되었습니다';
        });
        hairOptionsEl.appendChild(btn);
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
          student.avatar.skin = opt.id;
          renderStudentStudio();
          if (saveStatusText) saveStatusText.textContent = '저장 중...';
          await saveToFirestore();
          if (saveStatusText) saveStatusText.textContent = '저장되었습니다';
        });
        skinOptionsEl.appendChild(btn);
      });
    }

    // 내 옷장 카테고리 탭 + 보유 아이템 목록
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

      if (currentWardrobeCategory === 'all' || currentWardrobeCategory === 'accessory') {
        ['hat', 'hand', 'back'].forEach((slot) => {
          if (student.avatar[slot]) {
            const unequipBtn = document.createElement('button');
            unequipBtn.type = 'button';
            unequipBtn.className = 'chip-btn';
            unequipBtn.textContent = `✕ ${SLOT_LABELS[slot]} 벗기`;
            unequipBtn.addEventListener('click', async () => {
              student.avatar[slot] = '';
              renderStudentStudio();
              if (saveStatusText) saveStatusText.textContent = '저장 중...';
              await saveToFirestore();
              if (saveStatusText) saveStatusText.textContent = '해제되었습니다';
            });
            itemRow.appendChild(unequipBtn);
          }
        });
      }

      const ownedFiltered = CLOTHES_CATALOG.filter((item) => {
        if (!student.ownedClothes.includes(item.id)) return false;
        if (currentWardrobeCategory === 'all') return true;
        return item.category === currentWardrobeCategory;
      });

      if (ownedFiltered.length === 0) {
        const emptyMsg = document.createElement('span');
        emptyMsg.style.fontSize = '13px';
        emptyMsg.style.color = 'var(--text-muted)';
        emptyMsg.textContent = '이 카테고리에 보유한 아이템이 아직 없습니다.';
        itemRow.appendChild(emptyMsg);
      } else {
        ownedFiltered.forEach((item) => {
          const isEquipped = student.avatar[item.slot] === item.id;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `chip-btn ${isEquipped ? 'selected' : ''}`;
          btn.innerHTML = `<span class="swatch" style="background:${item.color}"></span>${item.icon || ''} ${item.name}`;
          btn.addEventListener('click', async () => {
            if (isEquipped && ['hat', 'hand', 'back'].includes(item.slot)) {
              student.avatar[item.slot] = '';
            } else {
              student.avatar[item.slot] = item.id;
            }
            renderStudentStudio();
            if (saveStatusText) saveStatusText.textContent = '저장 중...';
            await saveToFirestore();
            if (saveStatusText) saveStatusText.textContent = '저장되었습니다';
          });
          itemRow.appendChild(btn);
        });
      }

      wrap.appendChild(itemRow);
      wardrobeOptionsEl.appendChild(wrap);
    }

    // 코인 상점 카테고리 탭 + 목록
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
        if (item.price <= 0) return false;
        if (currentShopCategory === 'all') return true;
        return item.category === currentShopCategory;
      });

      filteredItems.forEach((item) => {
        const alreadyOwned = student.ownedClothes.includes(item.id);
        const canAfford = student.coins >= item.price;

        const card = document.createElement('div');
        card.className = `shop-item-card ${item.legendary ? 'legendary' : ''}`;
        const slotLabel = SLOT_LABELS[item.slot] || '악세사리';
        card.innerHTML = `
          <div class="shop-item-top">
            <span class="cloth-color-box" style="background:${item.color}">${item.icon || ''}</span>
            <div>
              <div class="shop-item-title">${item.name}</div>
              <div class="shop-item-meta">${slotLabel} · ${item.price} 코인</div>
            </div>
          </div>
        `;

        const buyBtn = document.createElement('button');
        buyBtn.type = 'button';
        if (alreadyOwned) {
          buyBtn.className = 'buy-btn owned';
          buyBtn.textContent = '보유 중';
          buyBtn.disabled = true;
        } else {
          buyBtn.className = 'buy-btn';
          buyBtn.textContent = canAfford ? `구매하기 (${item.price} 코인)` : `코인 부족 (${item.price} 필요)`;
          buyBtn.disabled = !canAfford;
          buyBtn.addEventListener('click', async () => {
            if (student.coins < item.price || student.ownedClothes.includes(item.id)) return;
            student.coins -= item.price;
            student.ownedClothes.push(item.id);
            student.avatar[item.slot] = item.id;
            renderStudentStudio();
            if (saveStatusText) saveStatusText.textContent = '저장 중...';
            await saveToFirestore();
            if (saveStatusText) saveStatusText.textContent = `'${item.name}' 구매 및 착용 완료`;
          });
        }

        card.appendChild(buyBtn);
        shopItemGrid.appendChild(card);
      });
    }
  }

  function enterApp(initialTab) {
    if (loginScreen) loginScreen.classList.add('hidden');
    if (mainApp) mainApp.classList.remove('hidden');

    if (currentSession.role === 'teacher') {
      if (sessionBadge) sessionBadge.textContent = 'TEACHER MODE';
      if (studioTabBtn) studioTabBtn.classList.add('hidden');
      if (teacherTabBtn) teacherTabBtn.classList.remove('hidden');
      switchTab(initialTab === 'studio' ? 'classroom' : initialTab);
    } else {
      const stu = getLoggedInStudent();
      if (sessionBadge) sessionBadge.textContent = `STUDENT · ${stu?.name || ''}`;
      if (studioTabBtn) studioTabBtn.classList.remove('hidden');
      if (teacherTabBtn) teacherTabBtn.classList.add('hidden');
      switchTab(initialTab === 'teacher' ? 'classroom' : initialTab);
    }
  }

  function switchTab(target) {
    if (target === 'teacher' && currentSession?.role !== 'teacher') return;
    if (target === 'studio' && currentSession?.role !== 'student') return;

    if (classroomView) classroomView.classList.add('hidden');
    if (studioView) studioView.classList.add('hidden');
    if (teacherView) teacherView.classList.add('hidden');

    if (classroomTabBtn) classroomTabBtn.classList.remove('active');
    if (studioTabBtn) studioTabBtn.classList.remove('active');
    if (teacherTabBtn) teacherTabBtn.classList.remove('active');

    if (target === 'classroom') {
      if (classroomView) classroomView.classList.remove('hidden');
      if (classroomTabBtn) classroomTabBtn.classList.add('active');
      renderClassroom();
      resizeAll3D();
    } else if (target === 'studio') {
      if (studioView) studioView.classList.remove('hidden');
      if (studioTabBtn) studioTabBtn.classList.add('active');
      if (saveStatusText) saveStatusText.textContent = '';
      renderStudentStudio();
      resizeAll3D();
    } else if (target === 'teacher') {
      if (teacherView) teacherView.classList.remove('hidden');
      if (teacherTabBtn) teacherTabBtn.classList.add('active');
      renderTeacherPanel();
    }
  }

  if (classroomTabBtn) classroomTabBtn.addEventListener('click', () => switchTab('classroom'));
  if (studioTabBtn) studioTabBtn.addEventListener('click', () => switchTab('studio'));
  if (teacherTabBtn) teacherTabBtn.addEventListener('click', () => switchTab('teacher'));

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      currentSession = null;
      messages = [];
      renderChat();

      if (mainApp) mainApp.classList.add('hidden');
      if (loginScreen) loginScreen.classList.remove('hidden');
      populateStudentLoginSelect();

      await saveToFirestore();
    });
  }

  if (teacherLoginForm) {
    teacherLoginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const inputPin = (teacherPinInput?.value || '').trim();
      if (inputPin !== teacherPin) {
        alert(`선생님 비밀번호가 올바르지 않습니다. (현재 설정: ${teacherPin})`);
        return;
      }
      if (teacherPinInput) teacherPinInput.value = '';
      currentSession = { role: 'teacher' };
      enterApp('classroom');
    });
  }

  if (studentLoginForm) {
    studentLoginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const stuId = loginStudentSelect?.value || students[0]?.id;
      if (!stuId) {
        alert('등록된 학생이 없습니다.');
        return;
      }
      const stu = students.find((s) => s.id === stuId);
      const inputPin = (studentPinInput?.value || '').trim();
      if (!stu || inputPin !== stu.pin) {
        alert(`비밀번호가 맞지 않습니다. (기본 비밀번호: ${stu?.pin || '0000'})`);
        return;
      }
      if (studentPinInput) studentPinInput.value = '';
      currentSession = { role: 'student', studentId: stuId };
      enterApp('classroom');
    });
  }

  if (classNameForm) {
    classNameForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nextName = (classNameInput?.value || '').trim();
      if (!nextName) return;
      className = nextName;
      syncClassNameUI();
      await saveToFirestore();
      alert(`반 이름이 '${className}'(으)로 변경되었습니다.`);
    });
  }

  if (teacherPinForm) {
    teacherPinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nextPin = (newTeacherPin?.value || '').trim();
      if (nextPin.length < 4) {
        alert('선생님 비밀번호는 4자리 이상으로 정해 주세요.');
        return;
      }
      teacherPin = nextPin;
      if (newTeacherPin) newTeacherPin.value = '';
      await saveToFirestore();
      alert('선생님 비밀번호가 변경되었습니다.');
    });
  }

  if (addStudentForm) {
    addStudentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (newStudentName?.value || '').trim();
      const pin = (newStudentPin?.value || '').trim();
      const selectedGender = addStudentForm.querySelector('input[name="newStudentGender"]:checked')?.value || 'male';

      if (!name) return;

      if (students.some((s) => s.name === name)) {
        alert(`'${name}' 이름이 이미 있습니다. 다른 이름으로 만들어 주세요.`);
        return;
      }
      if (!/^\d{4}$/.test(pin)) {
        alert('학생 비밀번호는 숫자 4자리로 입력해 주세요.');
        return;
      }

      const newStudent = createDefaultStudent(
        `stu-${Date.now()}`,
        name,
        0,
        -2.5 + ((students.length * 1.4) % 5),
        1.2 + (students.length % 3) * 0.9,
        selectedGender
      );
      newStudent.pin = pin;

      students.push(newStudent);
      populateStudentLoginSelect();

      if (newStudentName) newStudentName.value = '';
      if (newStudentPin) newStudentPin.value = '';
      const maleRadio = addStudentForm.querySelector('input[name="newStudentGender"][value="male"]');
      if (maleRadio) maleRadio.checked = true;

      renderTeacherPanel();
      await saveToFirestore();
      const genderText = selectedGender === 'female' ? '여자' : '남자';
      alert(`${name} (${genderText}) 학생 계정과 기본 3D 아바타가 생성되었습니다.`);
    });
  }

  function renderTeacherPanel() {
    if (!teacherStudentList) return;
    teacherStudentList.innerHTML = '';
    students.forEach((stu) => {
      const li = document.createElement('li');
      li.className = 'student-row';

      const info = document.createElement('div');
      info.className = 'student-meta';
      const nameEl = document.createElement('strong');
      nameEl.textContent = stu.name;
      const genderText = stu.gender === 'female' ? '여' : '남';
      info.append(nameEl, ` (${genderText}) · ${stu.coins} 코인 · PIN ${stu.pin}`);

      const actions = document.createElement('div');
      actions.className = 'coin-actions';

      [-1, 1, 5, 20].forEach((amount) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'small-btn';
        btn.textContent = amount > 0 ? `+${amount}` : `${amount}`;
        btn.disabled = amount < 0 && stu.coins <= 0;
        btn.addEventListener('click', async () => {
          stu.coins = Math.max(0, stu.coins + amount);
          renderTeacherPanel();
          await saveToFirestore();
        });
        actions.appendChild(btn);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'small-btn danger-btn';
      delBtn.textContent = '삭제';
      delBtn.addEventListener('click', async () => {
        if (!confirm(`${stu.name} 학생을 삭제할까요? 코인과 옷도 함께 삭제됩니다.`)) return;
        students = students.filter((s) => s.id !== stu.id);
        populateStudentLoginSelect();
        renderTeacherPanel();
        await saveToFirestore();
      });
      actions.appendChild(delBtn);

      li.append(info, actions);
      teacherStudentList.appendChild(li);
    });
  }

  function applyRemoteData(data) {
    if (!data) return;
    isApplyingRemote = true;
    className = data.className || className;
    teacherPin = data.teacherPin || teacherPin;
    students = normalizeStudents(data.students);
    messages = Array.isArray(data.messages) ? data.messages.slice(-80) : [];

    syncClassNameUI();
    populateStudentLoginSelect();
    renderChat();

    if (currentSession?.role === 'student' && !getLoggedInStudent()) {
      currentSession = null;
      if (mainApp) mainApp.classList.add('hidden');
      if (loginScreen) loginScreen.classList.remove('hidden');
    } else if (mainApp && !mainApp.classList.contains('hidden')) {
      if (classroomView && !classroomView.classList.contains('hidden')) {
        renderClassroom();
      } else if (studioView && !studioView.classList.contains('hidden')) {
        renderStudentStudio();
      } else if (teacherView && !teacherView.classList.contains('hidden')) {
        renderTeacherPanel();
      }
    }
    isApplyingRemote = false;
  }

  async function startSync() {
    try {
      const snap = await getDoc(classroomDocRef);
      if (snap.exists()) {
        applyRemoteData(snap.data());
      } else {
        await saveToFirestore();
      }

      onSnapshot(classroomDocRef, (docSnap) => {
        if (docSnap.exists()) {
          applyRemoteData(docSnap.data());
        }
      });
    } catch (err) {
      console.error('Firestore 연결 오류:', err);
    }
  }

  syncClassNameUI();
  populateStudentLoginSelect();
  renderChat();
  startSync();
});