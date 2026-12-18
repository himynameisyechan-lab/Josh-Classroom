// Firestore 보안 규칙 테스트: 로컬 에뮬레이터에서만 돌고 실제 서버는 건드리지 않는다.
// 실행: cd tests && npm install && npm test
// 다른 규칙 파일을 시험하려면: RULES=경로 npm test
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc, addDoc, writeBatch, deleteField } from 'firebase/firestore';

const rulesPath = process.env.RULES || fileURLToPath(new URL('../firestore.rules', import.meta.url));
let env;

const kstDay = () => Math.floor((Date.now() + 9 * 3600e3) / 86400e3);
const monthKey = () => { const t = new Date(Date.now() + 9 * 3600e3); return String(t.getUTCFullYear() * 100 + t.getUTCMonth() + 1); };
const S = 'classrooms/main/students';
const avatar = { skin: 'cream', hair: 'short-male', hairColor: 'black', outfit: '', shoes: '', wings: '', charSkin: '' };
const student = (name, extra = {}) => ({ name, coins: 500, x: 0, z: 0, rot: 0, online: false, lastSeen: 0, chatClearedAt: 0, ownedClothes: [], avatar, ...extra });

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dreamtree', firestore: { rules: readFileSync(rulesPath, 'utf8') } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'teachers/T'), { ok: true });
    await setDoc(doc(db, 'classrooms/main'), { className: 'test' });
    await setDoc(doc(db, `${S}/A`), student('하늘'));
    await setDoc(doc(db, `${S}/B`), student('바다'));
    await setDoc(doc(db, `${S}/GM`), student('GM조시'));
    await setDoc(doc(db, 'classrooms/main/accounts/B'), { loginId: 'bada01' });
    await setDoc(doc(db, 'classrooms/main/mutes/B'), { by: 'teacher', at: 1 });
  });
});
const as = (uid) => env.authenticatedContext(uid).firestore();

// ---- 문제 1: 로그인 아이디 ----
test('학생은 다른 학생의 로그인 아이디(accounts)를 읽을 수 없다', async () => {
  await assertFails(getDoc(doc(as('A'), 'classrooms/main/accounts/B')));
  await assertFails(getDocs(collection(as('A'), 'classrooms/main/accounts')));
});
test('선생님은 로그인 아이디를 읽고 쓸 수 있다', async () => {
  await assertSucceeds(getDocs(collection(as('T'), 'classrooms/main/accounts')));
  await assertSucceeds(setDoc(doc(as('T'), 'classrooms/main/accounts/A'), { loginId: 'haneul' }));
});
test('학생은 자기 문서에 loginId 를 써 넣을 수 없다', async () => {
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { loginId: 'x' }));
});

// ---- 문제 2: 채팅 시각 ----
const msg = (createdAt) => ({ sender: '하늘', senderId: 'A', role: 'student', text: '안녕', createdAt });
test('지금 시각 채팅은 보낼 수 있다', async () => {
  await assertSucceeds(addDoc(collection(as('A'), 'classrooms/main/messages'), msg(Date.now())));
});
test('먼 미래 시각 채팅은 막힌다', async () => {
  await assertFails(addDoc(collection(as('A'), 'classrooms/main/messages'), msg(Date.now() + 365 * 86400e3)));
});

// ---- 위치·아바타 값 검사 ----
test('정상 위치 이동은 된다', async () => {
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { x: 3.5, z: -2, rot: 1.2, online: true, lastSeen: Date.now() }));
});
test('위치에 글자나 엄청 큰 값은 막힌다', async () => {
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { x: 'abc' }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { z: 1e12 }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { online: 'yes' }));
});
test('정상 머리·피부 변경은 된다', async () => {
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { avatar: { ...avatar, hair: 'long-female', hairColor: 'brown' } }));
});
test('아바타에 이상한 키나 아주 긴 값은 막힌다', async () => {
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { avatar: { ...avatar, junk: 'x' } }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { avatar: { ...avatar, hair: 'x'.repeat(5000) } }));
});

// ---- 선물 ----
function giftBatch(db, { pay = true, receive = true } = {}) {
  const day = kstDay();
  const mk = monthKey();
  const b = writeBatch(db);
  b.set(doc(db, `classrooms/main/gifts/${day}_A_B`), { from: 'A', to: 'B', amount: 50, day, month: mk, createdAt: Date.now() });
  if (pay) b.update(doc(db, `${S}/A`), { coins: 450, giftTotals: { [mk]: 50 }, lastGiftTo: 'B', giftDay: day, giftCount: 1 });
  if (receive) b.update(doc(db, `${S}/B`), { coins: 550 });
  return b.commit();
}
test('정상 선물(기록+내 코인 -50+친구 +50)은 된다', async () => {
  await assertSucceeds(giftBatch(as('A')));
});
test('코인을 안 내고 선물 기록만 만드는 것은 막힌다', async () => {
  await assertFails(giftBatch(as('A'), { pay: false, receive: false }));
});

// ---- 뮤트 ----
test('GM 은 다른 학생을 뮤트하고 자기가 건 뮤트를 풀 수 있다', async () => {
  await assertSucceeds(setDoc(doc(as('GM'), 'classrooms/main/mutes/A'), { by: 'GM', at: Date.now() }));
  await assertSucceeds(deleteDoc(doc(as('GM'), 'classrooms/main/mutes/A')));
});
test('GM 은 선생님이 건 뮤트를 풀 수 없다', async () => {
  await assertFails(deleteDoc(doc(as('GM'), 'classrooms/main/mutes/B')));
});
test('GM 은 자기 뮤트를 스스로 풀 수 없다', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'classrooms/main/mutes/GM'), { by: 'teacher', at: 1 }));
  await assertFails(deleteDoc(doc(as('GM'), 'classrooms/main/mutes/GM')));
});
test('GM 은 뮤트 기록에 선생님인 척(by: teacher) 할 수 없다', async () => {
  await assertFails(setDoc(doc(as('GM'), 'classrooms/main/mutes/A'), { by: 'teacher', at: Date.now() }));
});

// ---- 기존 기능이 그대로 되는지 ----
test('상점 구매는 그대로 된다', async () => {
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { coins: 300, ownedClothes: ['outfit_hoodie'], avatar: { ...avatar, outfit: 'outfit_hoodie' } }));
});
test('시즌 스킨 닥터이블은 1000코인에 사서 입을 수 있다', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${S}/A`), { coins: 1200 }));
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { coins: 200, ownedClothes: ['skin_doctorevil'], avatar: { ...avatar, charSkin: 'skin_doctorevil' } }));
});
test('닥터이블을 싸게(코인을 덜 내고) 사는 것은 막힌다', async () => {
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 400, ownedClothes: ['skin_doctorevil'] }));
});
test('말씀 보상은 그대로 된다', async () => {
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { coins: 550, wordDay: kstDay() }));
});
test('말씀 퀴즈: 말씀을 읽은 날 40코인 받기는 된다', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${S}/A`), { coins: 500, wordDay: kstDay() }));
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { coins: 540, wordQuizDay: kstDay() }));
});
test('말씀 퀴즈: 하루 두 번은 안 된다', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${S}/A`), { coins: 500, wordDay: kstDay(), wordQuizDay: kstDay() }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 550, wordQuizDay: kstDay() }));
});
test('말씀 퀴즈: 50코인보다 많이, 또는 20·30·40·50 이 아닌 코인은 안 된다', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${S}/A`), { coins: 500, wordDay: kstDay() }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 560, wordQuizDay: kstDay() }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 515, wordQuizDay: kstDay() }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 510, wordQuizDay: kstDay() }));
});
test('말씀 퀴즈: 말씀을 안 읽은 날에는 안 된다', async () => {
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), `${S}/A`), { coins: 500, wordDay: kstDay() - 1 }));
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 550, wordQuizDay: kstDay() }));
});
test('학생은 자기 코인을 마음대로 늘릴 수 없다', async () => {
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { coins: 99999 }));
});
test('학생은 자기 이름을 바꿀 수 없다 (GM 사칭 방지)', async () => {
  await assertFails(updateDoc(doc(as('A'), `${S}/A`), { name: 'GM조시' }));
});
test('선생님은 학생을 만들고 지울 수 있다', async () => {
  await assertSucceeds(setDoc(doc(as('T'), `${S}/C`), student('구름')));
  await assertSucceeds(deleteDoc(doc(as('T'), `${S}/C`)));
});
test('선생님은 예전 loginId 를 accounts 로 옮기고 학생 문서에서 지울 수 있다', async () => {
  const db = as('T');
  const b = writeBatch(db);
  b.set(doc(db, 'classrooms/main/accounts/A'), { loginId: 'haneul' }, { merge: true });
  b.update(doc(db, `${S}/A`), { loginId: deleteField() });
  await assertSucceeds(b.commit());
});

// ---- 퀴즈 보상: 앱이 보내는 값 그대로 (한 판 5문제, 정답당 20코인, 하루 100코인, 순위는 하루 3판) ----
async function readAdmin(uid) {
  let d;
  await env.withSecurityRulesDisabled(async (ctx) => { d = (await getDoc(doc(ctx.firestore(), `${S}/${uid}`))).data(); });
  return d;
}
async function quizRound(db, uid, correct) {
  const day = kstDay();
  const mk = monthKey();
  const ref = doc(db, `${S}/${uid}`);
  const d = await readAdmin(uid);
  const earned = d.gameDay === day ? Number(d.gameEarned || 0) : 0;
  const granted = Math.max(0, Math.min(correct * 20, 100 - earned));
  const rounds = d.quizDay === day ? Number(d.quizRounds || 0) : 0;
  const patch = {};
  if (rounds < 3) {
    const scores = { ...(d.quizScores || {}) };
    scores[mk] = Number(scores[mk] || 0) + correct;
    Object.assign(patch, { quizScores: scores, quizDay: day, quizRounds: rounds + 1 });
  }
  if (granted > 0) Object.assign(patch, { coins: d.coins + granted, gameDay: day, gameEarned: earned + granted });
  if (!Object.keys(patch).length) return { granted, skipped: true };
  await updateDoc(ref, patch);
  return { granted };
}
test('퀴즈: 첫 판 3문제 정답이면 60코인', async () => {
  await assertSucceeds(quizRound(as('A'), 'A', 3));
  const d = await readAdmin('A');
  if (d.coins !== 560) throw new Error(`coins ${d.coins}`);
});
test('퀴즈: 하루 여러 판 → 100코인까지 받고, 그 뒤엔 점수만', async () => {
  await assertSucceeds(quizRound(as('A'), 'A', 3)); // +60
  await assertSucceeds(quizRound(as('A'), 'A', 5)); // +40 (하루 100 채움)
  await assertSucceeds(quizRound(as('A'), 'A', 5)); // 코인 0, 점수만 (3판째)
  const d = await readAdmin('A');
  if (d.coins !== 600 || d.gameEarned !== 100 || d.quizRounds !== 3) throw new Error(JSON.stringify(d));
});
test('퀴즈: 4판째부터는 코인도 점수도 안 바뀜 (보낼 것이 없음)', async () => {
  for (let i = 0; i < 3; i += 1) await quizRound(as('A'), 'A', 5);
  const r = await quizRound(as('A'), 'A', 5);
  if (!r.skipped) throw new Error('4판째에 무언가 썼음');
});
test('선생님 코인 지급·차감은 된다', async () => {
  const { increment } = await import('firebase/firestore');
  await assertSucceeds(updateDoc(doc(as('T'), `${S}/A`), { coins: increment(100) }));
  await assertSucceeds(updateDoc(doc(as('T'), `${S}/A`), { coins: increment(-30) }));
});
test('하루 첫 접속 기록은 된다', async () => {
  const mk = monthKey();
  await assertSucceeds(updateDoc(doc(as('A'), `${S}/A`), { lastLoginDay: kstDay(), loginCounts: { [mk]: 1 } }));
});
