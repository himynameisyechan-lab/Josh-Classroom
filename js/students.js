// 학생 문서 저장과 접속 상태(온라인 표시, 위치) 보내기
import { doc, updateDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { HEARTBEAT_INTERVAL_MS, studentsColRef } from './firebase.js?v=250';
import { state } from './state.js?v=250';

export async function saveStudentDoc(stu) {
  if (!stu?.id) return;
  try {
    await updateDoc(doc(studentsColRef, stu.id), { avatar: stu.avatar });
  } catch (err) {
    console.error('학생 데이터 저장 실패:', err);
    alert(`학생 저장 실패: ${err.message}`);
  }
}

export async function setStudentPresence(studentId, isOnline) {
  if (!studentId) return;
  const target = state.students.find((s) => s.id === studentId);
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

export function startPresenceHeartbeat(studentId) {
  stopPresenceHeartbeat();
  setStudentPresence(studentId, true);
  state.heartbeatTimer = setInterval(() => {
    if (state.currentSession?.role === 'student' && state.currentSession.studentId === studentId) {
      setStudentPresence(studentId, true);
    }
  }, HEARTBEAT_INTERVAL_MS);
}

export function stopPresenceHeartbeat() {
  if (state.heartbeatTimer) {
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
  }
}

export async function patchStudentTransform(stu) {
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
