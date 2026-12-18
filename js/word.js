// 오늘의 말씀 (성경 보기, 말씀 보상)
import { doc, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, studentsColRef } from './firebase.js?v=246';
import { getLoggedInStudent, state } from './state.js?v=246';

// ===== 오늘의 말씀 (개역한글) =====
let bibleIndex = null;
const bibleCache = {};
let bibleAllLoaded = false;
const wordState = { pos: 0, sel: { bi: 43, c1: 3, v1: 16, c2: 3, v2: 21 }, hits: null, query: '' };
const wordEsc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));

async function bibleLoadIndex() {
  if (bibleIndex) return bibleIndex;
  const r = await fetch('./bible/index.json?v=246');
  bibleIndex = await r.json();
  return bibleIndex;
}
const BIBLE_GROUPS = [[1, 5], [6, 17], [18, 22], [23, 39], [40, 44], [45, 66]]; // 파일 수를 줄이려고 여러 권씩 묶어 둠
const bibleGroupLoading = {};
async function bibleLoadBook(bi) {
  if (bibleCache[bi]) return bibleCache[bi];
  const g = BIBLE_GROUPS.findIndex(([a, b]) => bi >= a && bi <= b) + 1;
  if (!bibleGroupLoading[g]) {
    bibleGroupLoading[g] = fetch(`./bible/g${g}.json?v=246`).then((r) => { if (!r.ok) throw new Error('본문 파일 없음'); return r.json(); })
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
  if (state.currentSession?.role === 'teacher' && wordState.tw) return { ...wordState.tw, src: 'mine' };
  const r = WORD_RECOMMEND[((today % WORD_RECOMMEND.length) + WORD_RECOMMEND.length) % WORD_RECOMMEND.length];
  return { bi: r[0], c1: r[1], v1: r[2], c2: r[3], v2: r[4], src: 'auto' };
}

export async function renderWord() {
  const body = document.getElementById('wordBody');
  const desc = document.getElementById('wordDesc');
  if (!body) return;
  const isTeacher = state.currentSession?.role === 'teacher';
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
  else if ((k === 'f' || k === 'F' || k === 'ㄹ') && state.currentSession?.role === 'teacher') { e.preventDefault(); wordToggleFull(); }
  else if (k === 'Escape') wordToggleFull(false);
});

const WORD_REWARD = 50;
async function claimWordReward() {
  const stu = getLoggedInStudent();
  if (state.currentSession?.role !== 'student' || !stu) return null;
  const day = Math.floor((Date.now() + 9 * 3600 * 1000) / 86400000); // 한국 시간 기준 날짜
  if (wordState.claim?.day === day) return wordState.claim.status;
  wordState.claim = { day, status: 'pending' };
  let status = 'fail';
  try {
    const ref = doc(studentsColRef, stu.id);
    await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data();
      if (!d) throw new Error('학생 정보를 찾을 수 없습니다.');
      wordState.quizDoneDay = Number(d.wordQuizDay || 0);
      if (d.wordDay === day) { status = 'already'; return; }
      tx.update(ref, { coins: Number(d.coins || 0) + WORD_REWARD, wordDay: day });
      status = 'got';
    });
  } catch (err) { console.error('말씀 보상 저장 실패:', err); status = 'fail'; }
  wordState.claim = status === 'fail' ? null : { day, status };
  return status;
}

export async function renderWordViewer() {
  const view = document.getElementById('wordViewer');
  if (!view) return;
  if (wordState.quiz && wordState.quiz.day === kstToday() && state.currentSession?.role === 'student') { renderWordQuiz(view); return; }
  const w = effectiveWord();
  const isTeacher = state.currentSession?.role === 'teacher';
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
  if (last && state.currentSession?.role === 'student') {
    claimWordReward().then((st) => {
      const el = document.getElementById('wordReward');
      if (!el || !st || st === 'pending') return;
      el.textContent = st === 'got' ? `${WORD_REWARD}코인을 받았어요!` : st === 'already' ? '오늘 말씀 코인은 이미 받았어요.' : '코인을 저장하지 못했어요. 다시 마지막 절을 열어 보세요.';
      if (st !== 'got' && st !== 'already') return;
      const box = document.createElement('div');
      box.className = 'wq-start';
      if (wordState.quizDoneDay === kstToday()) box.innerHTML = '<div class="word-done">오늘 말씀 퀴즈도 다 풀었어요!</div>';
      else {
        box.innerHTML = `<button type="button" class="wbtn wq-go" id="wordQuizGo">말씀 퀴즈 풀고 ${WQ_MAX}코인 더 받기</button><div class="wq-note">하루 한 번 · 틀릴 때마다 −${WQ_STEP} · 최소 ${WQ_MIN}코인</div>`;
        box.querySelector('#wordQuizGo').onclick = () => startWordQuiz(list, w);
      }
      el.after(box);
      fitWordText();
    });
  }
  fitWordText();
  const wf = document.getElementById('wordFull');
  if (wf) wf.onclick = () => wordToggleFull();
  document.getElementById('wordPrev').onclick = () => { wordState.pos -= 1; renderWordViewer(); };
  document.getElementById('wordNext').onclick = () => { wordState.pos += 1; renderWordViewer(); };
}

// ===== 말씀 빈칸 퀴즈 (말씀을 끝까지 읽은 뒤 하루 한 번, 최대 50코인) =====
const WQ_MAX = 50, WQ_STEP = 10, WQ_MIN = 20, WQ_COUNT = 3;
const kstToday = () => Math.floor((Date.now() + 9 * 3600 * 1000) / 86400000);
// 낱말 끝의 조사를 떼어 내서 빈칸에는 낱말만, 조사는 그대로 보이게 한다 (조사만 보고 답을 맞히지 못하게)
const WQ_PARTICLES = ['으로부터', '에게서', '께서는', '에게는', '에서는', '으로', '에게', '께서', '에서', '까지', '부터', '보다', '처럼', '마다', '이요', '이며', '이니', '와', '과', '을', '를', '이', '가', '은', '는', '의', '에', '도', '로', '께'];
const WQ_SKIP = new Set(['그리', '무엇보다', '어디', '아무것', '무엇', '무엇임', '것들', '것임', '날에', '들어', '자들', '제일', '사람들', '너희', '우리', '저희', '그들', '그가', '내가', '네가', '나의', '너의', '이것', '그것', '저것', '모든', '무릇', '그러므로', '그런즉', '이는', '아무', '자기', '누구', '무엇', '여기', '거기', '때', '것', '자', '중', '안', '날']);
const WQ_POOL = ['사랑', '은혜', '평강', '믿음', '소망', '기쁨', '진리', '생명', '구원', '지혜', '능력', '말씀', '영광', '찬송', '기도', '하늘', '마음', '감사', '빛', '길', '복', '용서', '위로', '목자', '나라', '열매', '천국', '세상'];
const wqShuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// 말씀 한 절에서 빈칸으로 쓸 만한 낱말들을 찾는다 (조사가 붙은 이름씨 위주)
const WQ_KEEP = ['그리스도', '여호와', '하나님', '예수', '아버지', '성령', '예루살렘', '사마리아'];
const wqBadStem = (st) => !WQ_POOL.includes(st) && WQ_KEEP.indexOf(st) < 0 && (st.length < 1 || st.length > 4 || WQ_SKIP.has(st) || (st.length === 1 && !WQ_POOL.includes(st))
  || /^(하|그러|이러|이같|그같|저러)/.test(st) || /것|[기게고며시서니지라하가까대므같든었들께에어았웠르리거끗]$/.test(st));
function wqCandidates(text) {
  const out = [];
  const parts = String(text).split(/(\s+)/);
  parts.forEach((tok, idx) => {
    if (/^\s*$/.test(tok)) return;
    const m = tok.match(/^([가-힣]+)([^가-힣]*)$/);
    if (!m) return;
    const word = m[1];
    let stem = null;
    const keep = WQ_KEEP.find((k) => word.startsWith(k) && (word === k || WQ_PARTICLES.some((p) => word.slice(k.length).startsWith(p))));
    if (keep) stem = keep;
    else if (WQ_POOL.includes(word)) stem = word;
    else {
      // 조사를 한두 번 떼어 낸다 (어깨에는 → 어깨, 아버지께로 → 아버지)
      let st = word, n = 0;
      for (let k = 0; k < 2; k += 1) {
        const p = WQ_PARTICLES.find((x) => st.endsWith(x) && st.length - x.length >= 1);
        if (!p) break;
        st = st.slice(0, st.length - p.length); n += 1;
        if (!/[에께]$/.test(st)) break;
      }
      if (n) stem = st;
    }
    if (!stem || wqBadStem(stem)) return;
    out.push({ idx, stem, rest: word.slice(stem.length) + m[2] });
  });
  return out;
}

function startWordQuiz(list, w) {
  const all = [];
  list.forEach((v, vi) => wqCandidates(v.t).forEach((c) => all.push({ ...c, vi })));
  // 같은 낱말은 한 번만, 여러 절이면 되도록 다른 절에서 고른다
  const seen = new Set();
  const picks = [];
  const order = wqShuffle(all);
  for (const pass of [0, 1]) {
    for (const c of order) {
      if (picks.length >= WQ_COUNT || seen.has(c.stem)) continue;
      if (pass === 0 && picks.some((p) => p.vi === c.vi) && list.length > 1) continue;
      seen.add(c.stem); picks.push(c);
    }
  }
  // 빈칸을 만들 낱말이 모자라면(짧은 말씀) 두 글자 이상 낱말로 채운다: 먼저 움직씨 같지 않은 것, 그래도 없으면 아무거나
  for (const loose of [false, true]) {
    if (picks.length) break;
    list.forEach((v, vi) => String(v.t).split(/(\s+)/).forEach((tok, idx) => {
      const m = tok.match(/^([가-힣]{2,4})([^가-힣]*)$/);
      if (m && picks.length < WQ_COUNT && !seen.has(m[1]) && (loose || !wqBadStem(m[1]))) { seen.add(m[1]); picks.push({ idx, stem: m[1], rest: m[2], vi }); }
    }));
  }
  if (!picks.length) return;
  picks.sort((a, b) => a.vi - b.vi || a.idx - b.idx);
  const stems = [...new Set(all.map((c) => c.stem))];
  const qs = picks.map((p) => {
    const others = wqShuffle(stems.filter((x) => x !== p.stem)).slice(0, 1);
    const pool = wqShuffle(WQ_POOL.filter((x) => x !== p.stem && !others.includes(x)));
    const wrong = [...others, ...pool].slice(0, 3);
    return { ...p, choices: wqShuffle([p.stem, ...wrong]), tried: [] };
  });
  wordState.quiz = { day: kstToday(), list, ref: wordRefLabel(w), multi: w.c1 !== w.c2, qs, at: 0, wrong: 0, status: 'play' };
  renderWordViewer();
}

const wqCoins = (q) => Math.max(WQ_MIN, WQ_MAX - WQ_STEP * q.wrong);

// 문제 화면에 보여 줄 말씀 (빈칸 자리만 바꿔서)
function wqVerseHtml(q, vi, fill) {
  const parts = String(q.list[vi].t).split(/(\s+)/);
  const blanks = q.qs.filter((x) => x.vi === vi);
  return parts.map((tok, idx) => {
    const b = blanks.find((x) => x.idx === idx);
    if (!b) return wordEsc(tok);
    const done = fill === 'all' || (fill === 'done' && q.qs.indexOf(b) < q.at);
    const cur = q.qs[q.at] === b && fill !== 'all';
    if (!done && !cur) return wordEsc(tok);
    return `<span class="wq-blank${done ? ' ok' : ''}">${done ? wordEsc(b.stem) : '&nbsp;'}</span>${wordEsc(b.rest)}`;
  }).join('');
}

const WQ_STAR = '<svg class="wq-star" viewBox="0 0 120 120" aria-hidden="true"><circle cx="18" cy="30" r="5" fill="#f28ab2"/><circle cx="102" cy="26" r="4" fill="#7cc4f2"/><circle cx="96" cy="92" r="5" fill="#8fd6a0"/><circle cx="24" cy="94" r="4" fill="#c7a4f2"/><rect x="10" y="58" width="10" height="4" rx="2" fill="#f5b73a" transform="rotate(-30 15 60)"/><rect x="100" y="58" width="10" height="4" rx="2" fill="#f28ab2" transform="rotate(30 105 60)"/><path d="M60 14l12.9 26.2 28.9 4.2-20.9 20.4 4.9 28.8L60 80.1 34.2 93.6l4.9-28.8L18.2 44.4l28.9-4.2z" fill="url(#wqg)" stroke="#c98a1c" stroke-width="3" stroke-linejoin="round"/><defs><linearGradient id="wqg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset="1" stop-color="#f5b73a"/></linearGradient></defs></svg>';

function renderWordQuiz(view) {
  const q = wordState.quiz;
  const coins = wqCoins(q);
  if (q.status === 'play') {
    const cur = q.qs[q.at];
    const v = q.list[cur.vi];
    const vlabel = v.e > v.s ? `${v.s}~${v.e}절` : `${v.s}절`;
    view.innerHTML = `
      <div class="word-card wq-card">
        <div class="wq-top"><span class="wq-step">문제 ${q.at + 1} / ${q.qs.length}</span><span class="wq-coin">${coins < WQ_MAX ? `<s>${WQ_MAX}</s> ` : ''}${coins}코인</span></div>
        <div class="wq-ask">빈칸에 들어갈 말은?</div>
        <div class="wq-ref">${wordEsc(q.ref)}${q.list.length > 1 ? ` · ${wordEsc(q.multi ? `${v.c}장 ${vlabel}` : vlabel)}` : ''}</div>
        <div class="word-tx wq-tx">${wqVerseHtml(q, cur.vi, 'done')}</div>
        <div class="wq-choices">${cur.choices.map((c) => `<button type="button" class="wq-ch${cur.tried.includes(c) ? ' no' : ''}" data-c="${wordEsc(c)}" ${cur.tried.includes(c) ? 'disabled' : ''}>${wordEsc(c)}</button>`).join('')}</div>
        <div class="wq-msg" id="wqMsg">${cur.tried.length ? `아쉬워요! 다시 골라 보세요 (−${WQ_STEP}코인)` : ''}</div>
      </div>`;
    view.querySelectorAll('.wq-ch').forEach((btn) => {
      btn.onclick = () => {
        if (q.lock) return;
        const c = btn.dataset.c;
        if (c === cur.stem) {
          q.lock = true;
          btn.classList.add('yes');
          const bl = view.querySelector('.wq-blank');
          if (bl) { bl.textContent = cur.stem; bl.classList.add('ok'); }
          setTimeout(() => {
            q.lock = false;
            q.at += 1;
            if (q.at >= q.qs.length) { q.status = 'saving'; renderWordViewer(); claimWordQuiz(); } else renderWordViewer();
          }, 800);
        } else {
          if (!cur.tried.includes(c)) { cur.tried.push(c); q.wrong += 1; }
          renderWordViewer();
        }
      };
    });
    fitWordText();
    return;
  }
  const sameVerse = q.qs.every((x) => x.vi === q.qs[0].vi);
  const wrongText = q.wrong ? `${q.qs.length}문제 중 ${q.wrong}번 틀렸어요` : '한 번도 안 틀렸어요!';
  const msg = q.status === 'saving' ? '코인을 저장하는 중…'
    : q.status === 'got' ? `${q.got}코인을 더 받았어요!`
    : q.status === 'already' ? '오늘 말씀 퀴즈 코인은 이미 받았어요.'
    : '코인을 저장하지 못했어요.';
  view.innerHTML = `
    <div class="word-card wq-card wq-end">
      ${WQ_STAR}
      <div class="wq-big">말씀 퀴즈 성공!</div>
      <div class="wq-sub">${wrongText}</div>
      ${sameVerse ? `<div class="word-tx wq-tx wq-small">${wqVerseHtml(q, q.qs[0].vi, 'all')}</div>` : `<div class="wq-chips">${q.qs.map((x) => `<span class="wq-blank ok">${wordEsc(x.stem)}</span>`).join('')}</div>`}
      <div class="wq-big wq-gold">${msg}</div>
      ${q.status === 'got' ? `<div class="wq-sub">오늘 받은 코인: 읽기 ${WORD_REWARD} + 퀴즈 ${q.got} = ${WORD_REWARD + q.got}코인</div>` : ''}
      ${q.status === 'fail' ? '<button type="button" class="wbtn" id="wqRetry">다시 저장하기</button>' : ''}
      ${q.status !== 'saving' ? '<button type="button" class="wbtn ghost wq-back" id="wqBack">말씀으로 돌아가기</button>' : ''}
    </div>`;
  const rb = document.getElementById('wqRetry');
  if (rb) rb.onclick = () => { q.status = 'saving'; renderWordViewer(); claimWordQuiz(); };
  const bb = document.getElementById('wqBack');
  if (bb) bb.onclick = () => { wordState.quiz = null; renderWordViewer(); };
  fitWordText();
}

async function claimWordQuiz() {
  const q = wordState.quiz;
  const stu = getLoggedInStudent();
  if (!q || !stu) return;
  const day = q.day;
  const reward = wqCoins(q);
  let status = 'fail';
  try {
    const ref = doc(studentsColRef, stu.id);
    await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data();
      if (!d) throw new Error('학생 정보를 찾을 수 없습니다.');
      if (d.wordQuizDay === day) { status = 'already'; return; }
      if (d.wordDay !== day) throw new Error('오늘 말씀을 먼저 끝까지 읽어야 해요.');
      tx.update(ref, { coins: Number(d.coins || 0) + reward, wordQuizDay: day });
      status = 'got';
    });
  } catch (err) { console.error('말씀 퀴즈 보상 저장 실패:', err); status = 'fail'; }
  if (wordState.quiz !== q) return;
  q.status = status;
  q.got = reward;
  if (status === 'got' || status === 'already') wordState.quizDoneDay = day;
  renderWordViewer();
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
