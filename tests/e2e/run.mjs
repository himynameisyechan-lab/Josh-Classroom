// 드림트리 앱을 실제 Firebase 대신 로컬 에뮬레이터에 붙여서 브라우저로 끝까지 돌려 보는 테스트.
// 실행: cd tests/e2e && npm install && npm test   (Java 와 Playwright Chromium 이 필요)
// - 선생님 로그인 → 학생 추가 → 비밀번호 초기화(임시 번호) → 학생 로그인 → 각 탭 열기 → 채팅
// - 화면 캡처와 콘솔 에러, 내려받은 파일 크기를 out/ 에 남긴다
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Playwright 는 이 패키지에 넣지 않고 컴퓨터에 설치된 것을 쓴다
const { chromium } = createRequire(import.meta.url)('playwright');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const NM = path.join(HERE, 'node_modules');
const OUT = path.join(HERE, 'out');
const PORT = 5173;
const PROJECT = 'demo-dreamtree';
const FS_HOST = '127.0.0.1:8080';
const AUTH_HOST = '127.0.0.1:9099';
const TEACHER = { id: 'teacher', pw: 'teacher123' };
const STUDENT = { name: '하늘', id: 'haneul', pw: '123456' };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';

// 앱 코드에 에뮬레이터 연결을 끼워 넣는다 (실제 저장소 파일은 바꾸지 않음)
function patchForEmulator(src) {
  if (!src.includes("initializeAuth(initializeApp(firebaseConfig, 'signup')")) return src;
  src = src.replace(/projectId: '[^']+'/, `projectId: '${PROJECT}'`);
  src = `import { connectFirestoreEmulator as __cfe } from '${FB}firebase-firestore.js';\nimport { connectAuthEmulator as __cae } from '${FB}firebase-auth.js';\n` + src;
  return src.replace(/^(\s*)(export )?const signupAuth = .*$/m, (line, ind) =>
    `${line}\n${ind}__cfe(db, '127.0.0.1', 8080); __cae(auth, 'http://${AUTH_HOST}', { disableWarnings: true }); __cae(signupAuth, 'http://${AUTH_HOST}', { disableWarnings: true });`);
}

const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  let body = await readFile(file);
  const ext = path.extname(file);
  if (ext === '.js') body = Buffer.from(patchForEmulator(body.toString('utf8')));
  res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream' });
  res.end(body);
});

async function seed() {
  const r = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `${TEACHER.id}@church.example`, password: TEACHER.pw, returnSecureToken: true })
  });
  const { localId } = await r.json();
  const put = (p, fields) => fetch(`http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/${p}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, body: JSON.stringify({ fields })
  }).then((x) => { if (!x.ok) throw new Error(`seed ${p}: ${x.status}`); });
  await put(`teachers/${localId}`, { ok: { booleanValue: true } });
  await put('classrooms/main', { className: { stringValue: '테스트반' } });
}

const log = { consoleErrors: [], pageErrors: [], failed: [], dialogs: [], steps: [], bytes: {} };
const step = (s) => { log.steps.push(s); console.log('▶', s); };

async function main() {
  await mkdir(OUT, { recursive: true });
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  await seed();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.host === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) {
      return route.fulfill({ path: path.join(NM, 'firebase', path.basename(u.pathname)), contentType: 'text/javascript' });
    }
    if (u.host === 'unpkg.com' && u.pathname.startsWith('/three@0.160.0/')) {
      return route.fulfill({ path: path.join(NM, 'three', u.pathname.replace('/three@0.160.0/', '')), contentType: 'text/javascript' });
    }
    // 계절 그림이 없을 때 기본 그림으로 바뀌는지 보려고 하나를 일부러 없는 것처럼 만든다
    if (u.hostname === '127.0.0.1' && u.pathname === '/winter-lantern1.webp') return route.fulfill({ status: 404, body: '' });
    if (u.hostname === '127.0.0.1') return route.continue();
    return route.fulfill({ status: 200, body: '', contentType: u.pathname.endsWith('.css') || u.host.includes('font') ? 'text/css' : 'text/plain' });
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => log.pageErrors.push(String(e?.stack || e)));
  page.on('requestfailed', (r) => { if (!/channel\?.*ERR_ABORTED|ERR_ABORTED/.test(`${r.url()} ${r.failure()?.errorText}`) || !r.url().includes('/channel?')) log.failed.push(`${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (r.status() >= 400) log.failed.push(`${r.url()} HTTP ${r.status()}`);
    if (u.port !== String(PORT)) return;
    try { log.bytes[u.pathname] = (await r.body()).length; } catch { /* ignore */ }
  });
  let lastDialog = '';
  page.on('dialog', async (d) => { lastDialog = d.message(); log.dialogs.push(`${d.type()}: ${d.message()}`); await d.accept(); });
  const shot = (n) => page.screenshot({ path: path.join(OUT, `${n}.png`) });
  const visible = (sel, timeout = 30000) => page.waitForSelector(sel, { state: 'visible', timeout });

  step('로그인 화면');
  await page.goto(`http://127.0.0.1:${PORT}/`);
  await visible('#loginScreen');
  await page.waitForTimeout(1500);
  await shot('01-login');
  const fallback = await page.$$eval('img[data-ti="lantern1"]', (ims) => ims.map((im) => ({ src: im.src, nw: im.dataset.nw })));
  if (!fallback.length || fallback.some((f) => f.src.includes('winter-') || f.nw !== '1')) throw new Error(`계절 그림 대체 실패: ${JSON.stringify(fallback)}`);

  step('선생님 로그인');
  await page.click('#selectTeacherRoleBtn');
  await page.fill('#teacherIdInput', TEACHER.id);
  await page.fill('#teacherPinInput', TEACHER.pw);
  await page.press('#teacherPinInput', 'Enter');
  await visible('#mainApp');
  await page.waitForTimeout(4000);
  await shot('02-teacher-classroom');
  // 선생님 전체화면 모드에서 3D 화면이 화면 전체를 채우는지
  const fs = await page.evaluate(async () => {
    document.body.classList.add('fs-room'); window.dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 300));
    const c = document.querySelector('#classroom3dCanvasWrap').getBoundingClientRect();
    document.body.classList.remove('fs-room'); window.dispatchEvent(new Event('resize'));
    return { w: Math.round(c.width), h: Math.round(c.height), top: Math.round(c.top), vw: innerWidth, vh: innerHeight };
  });
  if (fs.w !== fs.vw || fs.h !== fs.vh || fs.top !== 0) throw new Error(`전체화면 크기 이상: ${JSON.stringify(fs)}`);

  step('학생 추가');
  await page.click('#teacherTabBtn');
  await visible('#addStudentForm');
  await page.fill('#newStudentName', STUDENT.name);
  await page.fill('#newStudentLogin', STUDENT.id);
  await page.fill('#newStudentPin', STUDENT.pw);
  await page.click('#addStudentSubmitBtn');
  await page.waitForFunction((id) => document.querySelector('#teacherStudentList')?.textContent.includes(`아이디: ${id}`), STUDENT.id, { timeout: 20000 });
  await shot('03-teacher-panel');

  step('비밀번호 초기화');
  await page.locator('#teacherStudentList button', { hasText: '비번 초기화' }).first().click();
  await page.waitForFunction(() => true);
  for (let i = 0; i < 40 && !/임시 비밀번호: \d{6}/.test(lastDialog); i += 1) await page.waitForTimeout(250);
  const temp = (lastDialog.match(/임시 비밀번호: (\d{6})/) || [])[1];
  if (!temp) throw new Error(`임시 비밀번호 안내가 없음: ${lastDialog}`);
  await page.waitForFunction((id) => document.querySelector('#teacherStudentList')?.textContent.includes(`아이디: ${id}`), STUDENT.id, { timeout: 20000 });

  step('로그아웃');
  await page.click('#logoutBtn');
  await visible('#loginScreen');

  step('학생 로그인 (임시 비밀번호)');
  await page.click('#selectStudentRoleBtn');
  await page.fill('#studentIdInput', STUDENT.id);
  await page.fill('#studentPinInput', temp);
  const t0 = Date.now();
  await page.press('#studentPinInput', 'Enter');
  await visible('#mainApp');
  await page.waitForSelector('#classroom3dCanvasWrap canvas', { timeout: 30000 });
  await page.waitForTimeout(6000);
  log.studentReadyMs = Date.now() - t0;
  await shot('04-student-classroom');

  step('화면 크기별 3D 교실 위치');
  log.layout = {};
  for (const [w, h] of [[1280, 800], [1366, 768], [1920, 1080], [1024, 768], [820, 1180], [390, 844], [360, 740]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(700);
    log.layout[`${w}x${h}`] = await page.evaluate(() => {
      const c = document.querySelector('#classroom3dCanvasWrap').getBoundingClientRect();
      const top = document.querySelector('.topbar').getBoundingClientRect();
      return { headerH: Math.round(top.height), canvasTop: Math.round(c.top), canvasH: Math.round(c.height), visibleH: Math.round(Math.max(0, Math.min(innerHeight, c.bottom) - Math.max(0, c.top))), viewportH: innerHeight };
    });
    await shot(`layout-${w}x${h}`);
    if (w <= 390) {
      // 코인이 4자리일 때도 위쪽 줄이 넘치지 않는지
      const over = await page.evaluate(() => {
        const t = document.getElementById('headerCoinText'); const old = t.textContent; t.textContent = '12500 코인';
        const bar = document.querySelector('.topbar'); const r = [...bar.querySelectorAll('.topbar-left, .topbar-right')].map((e) => e.getBoundingClientRect());
        const res = { overflow: r.some((b) => b.right > innerWidth + 1), coinLines: Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight || 16)) };
        t.textContent = old; return res;
      });
      log.layout[`${w}x${h}`].bigCoin = over;
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(500);

  step('채팅');
  await page.fill('#chatInput', '안녕하세요');
  await page.press('#chatInput', 'Enter');
  await page.waitForFunction(() => document.querySelector('#chatMessageList')?.textContent.includes('안녕하세요'), null, { timeout: 10000 });

  for (const [btn, name] of [['wardrobeTabBtn', '05-wardrobe'], ['shopTabBtn', '06-shop'], ['quizTabBtn', '07-quiz'], ['friendsTabBtn', '08-friends'],
    ['hallTabBtn', '09-hall'], ['titleTabBtn', '10-titles'], ['wordTabBtn', '11-word']]) {
    step(`탭 ${btn}`);
    await page.click(`#${btn}`);
    await page.waitForTimeout(btn === 'wardrobeTabBtn' || btn === 'shopTabBtn' ? 4000 : 1500);
    await shot(name);
  }
  await page.click('#classroomTabBtn');
  await page.waitForTimeout(1500);

  await browser.close();
  server.close();
  log.totalBytes = Object.values(log.bytes).reduce((a, b) => a + b, 0);
  await writeFile(path.join(OUT, 'report.json'), JSON.stringify(log, null, 2));
  const bad = log.pageErrors.length;
  console.log(`\n페이지 에러 ${bad}개, 콘솔 에러 ${log.consoleErrors.length}개, 실패 요청 ${log.failed.length}개, 받은 용량 ${(log.totalBytes / 1048576).toFixed(1)}MB`);
  if (bad) { console.log(log.pageErrors.join('\n---\n')); process.exitCode = 1; }
}

main().catch(async (e) => {
  console.error('실패:', e);
  await writeFile(path.join(OUT, 'report.json'), JSON.stringify({ error: String(e), ...log }, null, 2)).catch(() => {});
  process.exit(1);
});
