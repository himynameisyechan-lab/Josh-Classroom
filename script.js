const STORAGE_KEY = 'tutor_classroom_avatar_3d_v1';
const CLASS_NAME_KEY = 'tutor_classroom_name_v1';
const TEACHER_PIN_KEY = 'tutor_teacher_pin_v1';

const SKIN_OPTIONS = [
  { id: 'brown', label: '브라운', color: '#8D5524' },
  { id: 'cream', label: '크림', color: '#F5E6CC' },
  { id: 'white', label: '화이트', color: '#FFE8D6' },
  { id: 'green', label: '초록', color: '#58B368' },
  { id: 'ghost-blue', label: '귀신블루', color: '#9CC5E8' }
];

const HAIR_OPTIONS = [
  { id: 'long-female', label: '여자 긴머리' },
  { id: 'short-female', label: '여자 단발머리' },
  { id: 'short-male', label: '짧은 남자머리' },
  { id: 'mid-male', label: '중간 남자머리' }
];

const CLOTHES_CATALOG = [
  { id: 'top-basic', slot: 'top', name: '기본 윗도리', color: '#4A77B5', price: 0 },
  { id: 'top-red', slot: 'top', name: '빨간 후드티', color: '#D9534F', price: 3 },
  { id: 'top-gold', slot: 'top', name: '골드 스타티', color: '#E09F3E', price: 5 },
  { id: 'top-mint', slot: 'top', name: '민트 맨투맨', color: '#3A9D8F', price: 4 },
  { id: 'bottom-basic', slot: 'bottom', name: '기본 반바지', color: '#2C3E50', price: 0 },
  { id: 'bottom-denim', slot: 'bottom', name: '청반바지', color: '#3B6998', price: 3 },
  { id: 'bottom-berry', slot: 'bottom', name: '버건디 반바지', color: '#7A2E4D', price: 4 }
];

let className = localStorage.getItem(CLASS_NAME_KEY) || '햇살영어반';
let teacherPin = localStorage.getItem(TEACHER_PIN_KEY) || '1234';
let students = loadStudents();
let currentSession = null; // null | { role: 'teacher' } | { role: 'student', studentId: string }

// DOM 참조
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

const studioStudentLabel = document.getElementById('studioStudentLabel');
const studentCoinDisplay = document.getElementById('studentCoinDisplay');
const previewStudentName = document.getElementById('previewStudentName');
const studio3dCanvasWrap = document.getElementById('studio3dCanvasWrap');
const equippedSummary = document.getElementById('equippedSummary');
const skinOptionsEl = document.getElementById('skinOptions');
const hairOptionsEl = document.getElementById('hairOptions');
const wardrobeOptionsEl = document.getElementById('wardrobeOptions');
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

// 3D 씬 관리 객체
const room3D = {
  scene: null,
  camera: null,
  renderer: null,
  boardMesh: null,
  studentMeshes: new Map(),
  initialized: false
};

const studio3D = {
  scene: null,
  camera: null,
  renderer: null,
  avatarGroup: null,
  initialized: false
};

function createDefaultStudent(id, name, coins, x, z, skin = 'cream', hair = 'short-male') {
  return {
    id,
    name,
    coins,
    pin: '0000',
    x,
    z,
    rot: 0,
    ownedClothes: ['top-basic', 'bottom-basic'],
    avatar: {
      skin,
      hair,
      top: 'top-basic',
      bottom: 'bottom-basic'
    }
  };
}

function loadStudents() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      return parsed.map((s, idx) => ({
        ...s,
        pin: typeof s.pin === 'string' ? s.pin : '0000',
        rot: typeof s.rot === 'number' ? s.rot : 0,
        ownedClothes: Array.isArray(s.ownedClothes) && s.ownedClothes.length > 0
          ? s.ownedClothes
          : ['top-basic', 'bottom-basic'],
        x: typeof s.x === 'number' ? s.x : -3 + ((idx * 2.2) % 6),
        z: typeof s.z === 'number' ? s.z : 1 + (idx % 3) * 1.4,
        avatar: {
          skin: s.avatar?.skin || 'cream',
          hair: s.avatar?.hair || 'short-male',
          top: s.avatar?.top || 'top-basic',
          bottom: s.avatar?.bottom || 'bottom-basic'
        }
      }));
    } catch {
      return [];
    }
  }
  return [
    createDefaultStudent('stu-1', '민준', 5, -1.6, 1.2, 'cream', 'short-male'),
    createDefaultStudent('stu-2', '서연', 6, 1.6, 1.6, 'white', 'long-female')
  ];
}

function persistStudents() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
}

// 장면에서 뺀 3D 객체의 GPU 메모리 해제
function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) obj.material.dispose();
  });
}

// 화면에 보일 때만 실제 크기로 맞춤 (숨겨진 탭은 크기가 0이라 건너뜀)
function resizeRenderer(state, wrap) {
  if (!state.initialized) return;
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

function getLoggedInStudent() {
  if (!currentSession || currentSession.role !== 'student') return null;
  return students.find((s) => s.id === currentSession.studentId) || null;
}

function makeChalkboardTexture(titleText) {
  const THREE = window.THREE;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2F5D50';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#E8B98A';
  ctx.lineWidth = 24;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  ctx.fillStyle = '#FAF7F0';
  ctx.font = '76px Jua, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleText, canvas.width / 2, canvas.height / 2 - 24);

  ctx.fillStyle = '#D9E8DF';
  ctx.font = '30px Jua, sans-serif';
  ctx.fillText('WELCOME TO OUR 3D CLASSROOM', canvas.width / 2, canvas.height / 2 + 54);

  const texture = new THREE.CanvasTexture(canvas);
  if (THREE.SRGBColorSpace) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  return texture;
}

function syncClassNameUI() {
  loginClassTitle.textContent = className;
  headerClassTitle.textContent = `${className} 3D 교실`;
  classNameInput.value = className;

  if (room3D.boardMesh && window.THREE) {
    if (room3D.boardMesh.material.map) {
      room3D.boardMesh.material.map.dispose();
    }
    room3D.boardMesh.material.map = makeChalkboardTexture(className);
    room3D.boardMesh.material.needsUpdate = true;
  }
}

function populateStudentLoginSelect() {
  loginStudentSelect.innerHTML = '';
  students.forEach((stu) => {
    const opt = document.createElement('option');
    opt.value = stu.id;
    opt.textContent = `${stu.name} (🪙 ${stu.coins})`;
    loginStudentSelect.appendChild(opt);
  });
}

// 귀여운 2등신 3D 캐릭터 (큰 동그란 머리 + 짧은 몸)
function buildRoblox3DCharacter(avatarData) {
  const THREE = window.THREE;
  const skinObj = SKIN_OPTIONS.find((s) => s.id === avatarData?.skin) || SKIN_OPTIONS[1];
  const topObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.top) || CLOTHES_CATALOG[0];
  const bottomObj = CLOTHES_CATALOG.find((c) => c.id === avatarData?.bottom) || CLOTHES_CATALOG[4];
  const hairId = avatarData?.hair || 'short-male';

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  const skinMat = mat(skinObj.color);
  const topMat = mat(topObj.color);
  const bottomMat = mat(bottomObj.color);
  const hairMat = mat('#3B2A25', { roughness: 0.5, side: THREE.DoubleSide });
  const shoeMat = mat('#FFFFFF');
  const eyeMat = mat('#1E1B3A', { roughness: 0.2 });
  const shineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const blushMat = new THREE.MeshBasicMaterial({ color: '#FF9BB0', transparent: true, opacity: 0.55 });

  const group = new THREE.Group();
  const add = (geo, m, x, y, z) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };

  // 다리 + 동글 신발
  [-0.17, 0.17].forEach((lx) => {
    add(new THREE.CylinderGeometry(0.12, 0.13, 0.42, 16), skinMat, lx, 0.33, 0);
    add(new THREE.SphereGeometry(0.15, 16, 12), shoeMat, lx, 0.1, 0.05).scale.set(1, 0.65, 1.35);
  });

  // 반바지 + 몸통(윗도리)
  add(new THREE.CylinderGeometry(0.37, 0.4, 0.3, 24), bottomMat, 0, 0.62, 0);
  add(new THREE.CapsuleGeometry(0.36, 0.3, 8, 20), topMat, 0, 1.0, 0);

  // 팔(소매) + 손
  [-1, 1].forEach((side) => {
    const arm = add(new THREE.CapsuleGeometry(0.11, 0.32, 6, 12), topMat, side * 0.45, 1.02, 0);
    arm.rotation.z = side * 0.35;
    add(new THREE.SphereGeometry(0.12, 16, 12), skinMat, side * 0.55, 0.76, 0);
  });

  // 큰 동그란 머리
  const headY = 1.95;
  add(new THREE.SphereGeometry(0.6, 32, 24), skinMat, 0, headY, 0);

  // 반짝이는 눈
  [-0.2, 0.2].forEach((ex) => {
    add(new THREE.SphereGeometry(0.075, 16, 12), eyeMat, ex, headY, 0.55).scale.set(1, 1.2, 0.6);
    add(new THREE.SphereGeometry(0.025, 8, 8), shineMat, ex + 0.025, headY + 0.035, 0.6);
  });

  // 볼터치
  [-0.33, 0.33].forEach((bx) => {
    add(new THREE.SphereGeometry(0.09, 16, 8), blushMat, bx, headY - 0.12, 0.47).scale.set(1, 0.6, 0.3);
  });

  // 미소
  const smile = add(new THREE.TorusGeometry(0.07, 0.018, 8, 16, Math.PI), eyeMat, 0, headY - 0.14, 0.57);
  smile.rotation.z = Math.PI;

  // 머리카락: 앞쪽을 살짝 들어 올린 반구 + 스타일별 뒷머리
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

  return group;
}

// 3D 교실 초기화
function initRoom3D() {
  if (room3D.initialized) return;

  if (!window.THREE) {
    classroom3dCanvasWrap.innerHTML = '<p style="padding:20px;">3D 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.</p>';
    return;
  }

  const THREE = window.THREE;
  const width = classroom3dCanvasWrap.clientWidth || 860;
  const height = classroom3dCanvasWrap.clientHeight || 460;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#DDEBFA');

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
  camera.position.set(0, 5.2, 10.5);
  camera.lookAt(0, 1.3, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  classroom3dCanvasWrap.innerHTML = '';
  classroom3dCanvasWrap.appendChild(renderer.domElement);

  const ambient = new THREE.HemisphereLight(0xffffff, 0xf2d9c4, 1.6);
  scene.add(ambient);

  const dirLight = new THREE.DirectionalLight(0xfff4e0, 1.6);
  dirLight.position.set(5, 10, 7);
  dirLight.castShadow = true;
  scene.add(dirLight);

  // 꿀색 나무 바닥
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(13, 0.3, 9.5),
    new THREE.MeshStandardMaterial({ color: '#E9C99B', roughness: 0.8 })
  );
  floor.position.set(0, -0.15, 0.8);
  floor.receiveShadow = true;
  scene.add(floor);

  // 동그란 민트 러그
  const rug = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 0.04, 48),
    new THREE.MeshStandardMaterial({ color: '#BFE6DA', roughness: 0.95 })
  );
  rug.position.set(0, 0.02, 1.4);
  rug.receiveShadow = true;
  scene.add(rug);

  // 복숭아빛 뒷벽 + 아래쪽 띠
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(13, 5.2, 0.3),
    new THREE.MeshStandardMaterial({ color: '#FCE4D8', roughness: 0.9 })
  );
  backWall.position.set(0, 2.45, -3.8);
  scene.add(backWall);

  const wainscot = new THREE.Mesh(
    new THREE.BoxGeometry(13, 1.0, 0.34),
    new THREE.MeshStandardMaterial({ color: '#C9B8F0', roughness: 0.85 })
  );
  wainscot.position.set(0, 0.35, -3.78);
  scene.add(wainscot);

  // 칠판
  const boardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.0, 0.14),
    new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(className), roughness: 0.6 })
  );
  boardMesh.position.set(0, 2.55, -3.58);
  scene.add(boardMesh);

  // 알록달록 가랜드
  const flagColors = ['#FF8FA3', '#FFD36E', '#8FD3C1', '#A9C7FF'];
  for (let i = 0; i < 15; i++) {
    const fx = -5.6 + i * 0.8;
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.38, 3),
      new THREE.MeshStandardMaterial({ color: flagColors[i % 4], roughness: 0.7 })
    );
    flag.rotation.x = Math.PI;
    flag.position.set(fx, 4.45 - Math.sin((i / 14) * Math.PI) * 0.25, -3.55);
    scene.add(flag);
  }

  // 동글 창문 + 창밖 구름
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  [-4.4, 4.4].forEach((wx) => {
    const winFrame = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 0.14, 40),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF' })
    );
    winFrame.rotation.x = Math.PI / 2;
    winFrame.position.set(wx, 2.6, -3.58);

    const winGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.8, 0.16, 40),
      new THREE.MeshBasicMaterial({ color: '#9FD1FF' })
    );
    winGlass.rotation.x = Math.PI / 2;
    winGlass.position.set(wx, 2.6, -3.57);
    scene.add(winFrame, winGlass);

    [[-0.2, 0, 0.22], [0.08, 0.06, 0.28], [0.34, -0.02, 0.2]].forEach(([cx, cy, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), cloudMat);
      puff.scale.z = 0.3;
      puff.position.set(wx + cx, 2.5 + cy, -3.47);
      scene.add(puff);
    });
  });

  // 동글동글 화분
  [-5.2, 5.2].forEach((px) => {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.32, 0.6, 24),
      new THREE.MeshStandardMaterial({ color: '#FF9F8A', roughness: 0.7 })
    );
    pot.position.set(px, 0.3, -2.5);
    pot.castShadow = true;
    scene.add(pot);

    [[0, 1.0, 0, 0.5], [-0.28, 0.82, 0.1, 0.32], [0.3, 0.86, 0.05, 0.34]].forEach(([lx, ly, lz, r]) => {
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(r, 20, 16),
        new THREE.MeshStandardMaterial({ color: '#6CC28E', roughness: 0.6 })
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

  function animateRoom() {
    requestAnimationFrame(animateRoom);
    if (!classroomView.classList.contains('hidden') && room3D.renderer) {
      room3D.renderer.render(room3D.scene, room3D.camera);
    }
  }
  animateRoom();
}

function renderClassroom() {
  initRoom3D();

  const loggedStudent = getLoggedInStudent();
  classroomCountBadge.textContent = `${students.length}명 출석`;
  controlTargetName.textContent = loggedStudent
    ? `${loggedStudent.name} (내 3D 아바타)`
    : '선생님 관전 모드';

  classroomDpad.classList.toggle('hidden', !loggedStudent);
  nametagOverlay.innerHTML = '';
  if (!room3D.initialized) return;

  const THREE = window.THREE;
  room3D.studentMeshes.forEach((mesh) => {
    room3D.scene.remove(mesh);
    disposeGroup(mesh);
  });
  room3D.studentMeshes.clear();

  students.forEach((stu) => {
    const charGroup = buildRoblox3DCharacter(stu.avatar);
    charGroup.position.set(stu.x || 0, 0, stu.z || 1.2);
    charGroup.rotation.y = stu.rot || 0;

    const isMine = loggedStudent && loggedStudent.id === stu.id;
    if (isMine) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.8, 40),
        new THREE.MeshBasicMaterial({ color: '#FFD36E', side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      charGroup.add(ring);
    }

    room3D.scene.add(charGroup);
    room3D.studentMeshes.set(stu.id, charGroup);

    const chip = document.createElement('span');
    chip.className = `roster-chip ${isMine ? 'active' : ''}`;
    chip.textContent = `${stu.name} · 🪙${stu.coins}`;
    nametagOverlay.appendChild(chip);
  });
}

// 방향키·화면 버튼 3D 이동
const DIR_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const DIR_ROT = { up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 };
let moveSaveTimer = null;

function moveStudent(dir) {
  if (classroomView.classList.contains('hidden')) return;
  const student = getLoggedInStudent();
  if (!student) return;

  const step = 0.35;
  if (dir === 'left') student.x = Math.max(-5.2, student.x - step);
  if (dir === 'right') student.x = Math.min(5.2, student.x + step);
  if (dir === 'up') student.z = Math.max(-1.6, student.z - step); // 화분·벽 앞에서 멈춤
  if (dir === 'down') student.z = Math.min(4.2, student.z + step);
  student.rot = DIR_ROT[dir];

  const mesh = room3D.studentMeshes.get(student.id);
  if (mesh) {
    mesh.position.x = student.x;
    mesh.position.z = student.z;
    mesh.rotation.y = student.rot;
  }

  // 키를 누르고 있을 때 매번 저장하지 않도록 잠깐 모았다가 저장
  clearTimeout(moveSaveTimer);
  moveSaveTimer = setTimeout(persistStudents, 300);
}

window.addEventListener('keydown', (e) => {
  if (!loginScreen.classList.contains('hidden')) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const dir = DIR_KEYS[e.key];
  if (!dir || !getLoggedInStudent() || classroomView.classList.contains('hidden')) return;
  e.preventDefault();
  moveStudent(dir);
});

// 터치 버튼: 누르고 있으면 계속 걸어감
let holdTimer = null;
function stopHold() {
  clearInterval(holdTimer);
  holdTimer = null;
}
classroomDpad.querySelectorAll('.dpad-btn').forEach((btn) => {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    stopHold();
    moveStudent(btn.dataset.dir);
    holdTimer = setInterval(() => moveStudent(btn.dataset.dir), 120);
  });
  btn.addEventListener('pointerleave', stopHold);
});
window.addEventListener('pointerup', stopHold);
window.addEventListener('pointercancel', stopHold);

// 꾸미기 화면 3D 프리뷰 초기화
function initStudio3D() {
  if (studio3D.initialized) return;

  if (!window.THREE) {
    studio3dCanvasWrap.innerHTML = '<p style="padding:20px;">3D 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해주세요.</p>';
    return;
  }

  const THREE = window.THREE;
  const width = studio3dCanvasWrap.clientWidth || 340;
  const height = studio3dCanvasWrap.clientHeight || 270;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F3EEFF');

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  camera.position.set(0, 1.6, 4.4);
  camera.lookAt(0, 1.3, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  studio3dCanvasWrap.innerHTML = '';
  studio3dCanvasWrap.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6dcff, 1.7));
  const light = new THREE.DirectionalLight(0xfff4e0, 1.5);
  light.position.set(3, 6, 4);
  scene.add(light);

  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.2, 0.14, 48),
    new THREE.MeshStandardMaterial({ color: '#FFD36E', roughness: 0.5 })
  );
  pad.position.y = -0.07;
  scene.add(pad);

  studio3D.scene = scene;
  studio3D.camera = camera;
  studio3D.renderer = renderer;
  studio3D.initialized = true;

  function animateStudio() {
    requestAnimationFrame(animateStudio);
    if (!studioView.classList.contains('hidden') && studio3D.renderer) {
      if (studio3D.avatarGroup) {
        studio3D.avatarGroup.rotation.y += 0.012;
      }
      studio3D.renderer.render(studio3D.scene, studio3D.camera);
    }
  }
  animateStudio();
}

function renderStudentStudio() {
  const student = getLoggedInStudent();
  if (!student) return;

  initStudio3D();

  studioStudentLabel.textContent = `로그인 학생: ${student.name}`;
  studentCoinDisplay.textContent = String(student.coins);
  previewStudentName.textContent = `${student.name}의 3D 아바타`;

  if (studio3D.initialized) {
    if (studio3D.avatarGroup) {
      studio3D.scene.remove(studio3D.avatarGroup);
      disposeGroup(studio3D.avatarGroup);
    }
    const nextGroup = buildRoblox3DCharacter(student.avatar);
    studio3D.scene.add(nextGroup);
    studio3D.avatarGroup = nextGroup;
  }

  const topObj = CLOTHES_CATALOG.find((c) => c.id === student.avatar.top) || CLOTHES_CATALOG[0];
  const bottomObj = CLOTHES_CATALOG.find((c) => c.id === student.avatar.bottom) || CLOTHES_CATALOG[4];
  equippedSummary.textContent = `착용 중: ${topObj.name} + ${bottomObj.name}`;

  skinOptionsEl.innerHTML = '';
  SKIN_OPTIONS.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip-btn ${student.avatar.skin === opt.id ? 'selected' : ''}`;
    btn.innerHTML = `<span class="swatch" style="background:${opt.color}"></span>${opt.label}`;
    btn.addEventListener('click', () => {
      student.avatar.skin = opt.id;
      persistStudents();
      saveStatusText.textContent = '자동 저장됨 ✓';
      renderStudentStudio();
    });
    skinOptionsEl.appendChild(btn);
  });

  hairOptionsEl.innerHTML = '';
  HAIR_OPTIONS.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip-btn ${student.avatar.hair === opt.id ? 'selected' : ''}`;
    btn.textContent = opt.label;
    btn.addEventListener('click', () => {
      student.avatar.hair = opt.id;
      persistStudents();
      saveStatusText.textContent = '자동 저장됨 ✓';
      renderStudentStudio();
    });
    hairOptionsEl.appendChild(btn);
  });

  wardrobeOptionsEl.innerHTML = '';
  CLOTHES_CATALOG.filter((item) => student.ownedClothes.includes(item.id)).forEach((item) => {
    const isEquipped = student.avatar[item.slot] === item.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip-btn ${isEquipped ? 'selected' : ''}`;
    btn.innerHTML = `<span class="swatch" style="background:${item.color}"></span>${item.name}`;
    btn.addEventListener('click', () => {
      student.avatar[item.slot] = item.id;
      persistStudents();
      saveStatusText.textContent = '자동 저장됨 ✓';
      renderStudentStudio();
    });
    wardrobeOptionsEl.appendChild(btn);
  });

  shopItemGrid.innerHTML = '';
  CLOTHES_CATALOG.filter((item) => item.price > 0).forEach((item) => {
    const alreadyOwned = student.ownedClothes.includes(item.id);
    const canAfford = student.coins >= item.price;

    const card = document.createElement('div');
    card.className = 'shop-item-card';
    const slotLabel = item.slot === 'top' ? '윗도리' : '반바지';
    card.innerHTML = `
      <div class="shop-item-top">
        <span class="cloth-color-box" style="background:${item.color}"></span>
        <div>
          <div class="shop-item-title">${item.name}</div>
          <div class="shop-item-meta">${slotLabel} · 🪙 ${item.price} 코인</div>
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
      buyBtn.addEventListener('click', () => {
        if (student.coins < item.price || student.ownedClothes.includes(item.id)) return;
        student.coins -= item.price;
        student.ownedClothes.push(item.id);
        student.avatar[item.slot] = item.id;
        persistStudents();
        saveStatusText.textContent = `'${item.name}' 구매 및 착용 완료!`;
        renderStudentStudio();
      });
    }

    card.appendChild(buyBtn);
    shopItemGrid.appendChild(card);
  });
}

// 로그인 & 탭 전환
teacherLoginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (teacherPinInput.value.trim() !== teacherPin) {
    alert('선생님 비밀번호가 올바르지 않습니다.');
    return;
  }
  teacherPinInput.value = '';
  currentSession = { role: 'teacher' };
  enterApp('classroom');
});

studentLoginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const stuId = loginStudentSelect.value;
  if (!stuId) {
    alert('등록된 학생이 없습니다.');
    return;
  }
  const stu = students.find((s) => s.id === stuId);
  if (!stu || studentPinInput.value.trim() !== stu.pin) {
    alert('비밀번호가 맞지 않아요. 선생님께 받은 4자리 번호를 확인해 주세요.');
    return;
  }
  studentPinInput.value = '';
  currentSession = { role: 'student', studentId: stuId };
  enterApp('classroom');
});

logoutBtn.addEventListener('click', () => {
  currentSession = null;
  mainApp.classList.add('hidden');
  loginScreen.classList.remove('hidden');
  populateStudentLoginSelect();
});

function enterApp(initialTab) {
  loginScreen.classList.add('hidden');
  mainApp.classList.remove('hidden');

  if (currentSession.role === 'teacher') {
    sessionBadge.textContent = '👩‍🏫 선생님 모드';
    studioTabBtn.classList.add('hidden');
    teacherTabBtn.classList.remove('hidden');
    switchTab(initialTab === 'studio' ? 'classroom' : initialTab);
  } else {
    const stu = getLoggedInStudent();
    sessionBadge.textContent = `🎒 ${stu?.name || ''} 학생 접속 중`;
    studioTabBtn.classList.remove('hidden');
    teacherTabBtn.classList.add('hidden');
    switchTab(initialTab === 'teacher' ? 'classroom' : initialTab);
  }
}

function switchTab(target) {
  if (target === 'teacher' && currentSession?.role !== 'teacher') return;
  if (target === 'studio' && currentSession?.role !== 'student') return;

  classroomView.classList.add('hidden');
  studioView.classList.add('hidden');
  teacherView.classList.add('hidden');

  classroomTabBtn.classList.remove('active');
  studioTabBtn.classList.remove('active');
  teacherTabBtn.classList.remove('active');

  if (target === 'classroom') {
    classroomView.classList.remove('hidden');
    classroomTabBtn.classList.add('active');
    renderClassroom();
    resizeAll3D();
  } else if (target === 'studio') {
    studioView.classList.remove('hidden');
    studioTabBtn.classList.add('active');
    saveStatusText.textContent = '';
    renderStudentStudio();
    resizeAll3D();
  } else if (target === 'teacher') {
    teacherView.classList.remove('hidden');
    teacherTabBtn.classList.add('active');
    renderTeacherPanel();
  }
}

classroomTabBtn.addEventListener('click', () => switchTab('classroom'));
studioTabBtn.addEventListener('click', () => switchTab('studio'));
teacherTabBtn.addEventListener('click', () => switchTab('teacher'));

// 선생님 관리
classNameForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const nextName = classNameInput.value.trim();
  if (!nextName) return;
  className = nextName;
  localStorage.setItem(CLASS_NAME_KEY, className);
  syncClassNameUI();
  alert(`반 이름이 '${className}'(으)로 변경되었습니다.`);
});

teacherPinForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const nextPin = newTeacherPin.value.trim();
  if (nextPin.length < 4) {
    alert('선생님 비밀번호는 4자리 이상으로 정해 주세요.');
    return;
  }
  teacherPin = nextPin;
  localStorage.setItem(TEACHER_PIN_KEY, teacherPin);
  newTeacherPin.value = '';
  alert('선생님 비밀번호가 변경되었습니다.');
});

addStudentForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = newStudentName.value.trim();
  const pin = newStudentPin.value.trim();
  if (!name) return;

  if (students.some((s) => s.name === name)) {
    alert(`'${name}' 이름이 이미 있어요. 다른 이름(예: ${name}2)으로 만들어 주세요.`);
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
    1.2 + (students.length % 3) * 0.9
  );
  newStudent.pin = pin;

  students.push(newStudent);
  persistStudents();
  populateStudentLoginSelect();

  newStudentName.value = '';
  newStudentPin.value = '';
  renderTeacherPanel();
  alert(`${name} 학생 계정과 기본 3D 아바타가 생성되었습니다. (비밀번호 ${pin})`);
});

function renderTeacherPanel() {
  teacherStudentList.innerHTML = '';
  students.forEach((stu) => {
    const li = document.createElement('li');
    li.className = 'student-row';

    // 이름은 textContent로 넣어서 특수문자가 있어도 화면이 깨지지 않게
    const info = document.createElement('div');
    info.className = 'student-meta';
    const nameEl = document.createElement('strong');
    nameEl.textContent = stu.name;
    info.append(nameEl, ` · 코인 ${stu.coins} · 비밀번호 ${stu.pin}`);

    const actions = document.createElement('div');
    actions.className = 'coin-actions';

    [-1, 1, 5].forEach((amount) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'small-btn';
      btn.textContent = amount > 0 ? `+${amount}` : `${amount}`;
      btn.disabled = amount < 0 && stu.coins <= 0;
      btn.addEventListener('click', () => {
        stu.coins = Math.max(0, stu.coins + amount);
        persistStudents();
        renderTeacherPanel();
      });
      actions.appendChild(btn);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'small-btn danger-btn';
    delBtn.textContent = '삭제';
    delBtn.addEventListener('click', () => {
      if (!confirm(`${stu.name} 학생을 삭제할까요? 코인과 옷도 함께 사라져요.`)) return;
      students = students.filter((s) => s.id !== stu.id);
      persistStudents();
      populateStudentLoginSelect();
      renderTeacherPanel();
    });
    actions.appendChild(delBtn);

    li.appendChild(info);
    li.appendChild(actions);
    teacherStudentList.appendChild(li);
  });
}

// 초기 실행
syncClassNameUI();
populateStudentLoginSelect();