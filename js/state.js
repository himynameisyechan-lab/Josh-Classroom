// 여러 파일이 함께 읽고 바꾸는 앱 상태 (로그인 정보, 학생 목록 등)
import { setDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { MAX_STUDENTS, ONLINE_TIMEOUT_MS, classroomDocRef } from './firebase.js?v=241';
import { getLocalClearedAt } from './data.js?v=241';

export const state = {
  loginIdById: new Map(),
  mutedIds: new Set(),
  titleHolders: {},
  titleHistory: {},
  className: '정릉제일교회 유치아동부',
  teacherChatClearedAt: getLocalClearedAt('teacher'),
  students: [],
  messages: [],
  currentSession: null,
  currentStudioMode: 'wardrobe',
  currentWardrobeCategory: 'all',
  currentShopCategory: 'all',
  previewItem: null,
  heartbeatTimer: null,
  knownOnlineIds: new Set(),
  hasLoadedInitialStudents: false,
  todayWord: null, // 선생님이 정한 오늘의 말씀 { bi(1~66), c1, v1, c2, v2 }
};

// 지금 로그인한 학생 (선생님이면 null). 말씀 보상처럼 화면 코드 밖에서도 쓰므로 맨 위에 둔다
export function getLoggedInStudent() {
  if (!state.currentSession || state.currentSession.role !== 'student') return null;
  return state.students.find((s) => s.id === state.currentSession.studentId) || null;
}

export function isStudentOnline(stu, now = Date.now()) {
  if (!stu) return false;
  if (state.currentSession?.role === 'student' && state.currentSession.studentId === stu.id) {
    return true;
  }
  return Boolean(stu.online) && (now - (stu.lastSeen || 0)) < ONLINE_TIMEOUT_MS;
}

export function getOnlineStudents() {
  const now = Date.now();
  return state.students.filter((s) => isStudentOnline(s, now));
}

export async function saveRoomConfig() {
  try {
    await setDoc(classroomDocRef, {
      className: state.className,
      maxStudents: MAX_STUDENTS,
      updatedAt: Date.now()
    }, { merge: true });
  } catch (err) {
    console.error('반 설정 저장 실패:', err);
    alert(`저장 실패: ${err.message}`);
  }
}
