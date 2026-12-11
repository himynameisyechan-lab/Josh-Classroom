const STORAGE_KEY = 'tutor_classroom_avatar_3d_v1';
const CLASS_NAME_KEY = 'tutor_classroom_name_v1';
const TEACHER_PIN_KEY = 'tutor_teacher_pin_v1';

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

const CLOTHES_CATALOG = [
  { id: 'top-basic', slot: 'top', name: '기본 윗도리', color: '#4A77B5', price: 0 },
  { id: 'top-rose', slot: 'top', name: '로즈 윗도리', color: '#E06D84', price: 0 },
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
let currentSession