// Firebase 연결과 설정값, 데이터베이스 경로
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, collection } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { initializeAuth, inMemoryPersistence } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { state } from './state.js?v=245';

const firebaseConfig = {
  apiKey: 'AIzaSyCeLeUZ7zUOEPd3c4EAxDIdVehNypPN9A8',
  authDomain: 'joshclassroom-edf20.firebaseapp.com',
  projectId: 'joshclassroom-edf20',
  storageBucket: 'joshclassroom-edf20.firebasestorage.app',
  messagingSenderId: '593008733745',
  appId: '1:593008733745:web:6abcd7af12c9da7a672f10',
  measurementId: 'G-85C2V7YGP5'
};

export const MAX_STUDENTS = 30;
export const QUIZ_COUNTED_ROUNDS = 3; // 하루에 순위 점수로 인정되는 퀴즈 판 수
export const ONLINE_TIMEOUT_MS = 90000;
export const HEARTBEAT_INTERVAL_MS = 30000;

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = initializeAuth(app, { persistence: inMemoryPersistence });
export const signupAuth = initializeAuth(initializeApp(firebaseConfig, 'signup'), { persistence: inMemoryPersistence });
export const toEmail = (id) => `${id.trim().toLowerCase()}@church.example`;
// 비밀번호 초기화를 하면 새 로그인 계정(아이디.r2, .r3 …)으로 옮겨 가므로 버전별 이메일을 만든다
export const MAX_AUTH_VER = 5;
export const toEmailV = (id, ver) => (ver > 1 ? `${id.trim().toLowerCase()}.r${ver}@church.example` : toEmail(id));
// 비밀번호 초기화 때마다 새로 만드는 6자리 임시 비밀번호 (고정값을 쓰면 아이디만 알아도 로그인할 수 있음)
export const makeTempPassword = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, '0');
};
// 비밀번호 초기화를 막아 둘 학생 이름
export const normName = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const NO_RESET_NAMES = ['GM조시', 'GM사라'].map(normName);
export const isNoReset = (stu) => NO_RESET_NAMES.includes(normName(stu?.name));
export const classroomDocRef = doc(db, 'classrooms', 'main');
export const studentsColRef = collection(db, 'classrooms', 'main', 'students');
export const messagesColRef = collection(db, 'classrooms', 'main', 'messages');
export const mutesColRef = collection(db, 'classrooms', 'main', 'mutes');
// 로그인 아이디는 선생님만 읽을 수 있는 곳에 따로 둔다 (학생 문서는 반 친구 모두가 읽을 수 있음)
export const accountsColRef = collection(db, 'classrooms', 'main', 'accounts');
export const loginIdOf = (stu) => (stu && (state.loginIdById.get(stu.id) || stu.loginId)) || '';
