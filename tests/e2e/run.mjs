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
import { PNG } from 'pngjs';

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

// 테스트에서 캐릭터 동작을 원하는 순간에 멈춰 볼 수 있게 rig 를 꺼내 둔다 (실제 저장소 파일은 바꾸지 않음)
function patchForTest(src) {
  return src.replace('    group.userData.rig = rig;\n', '    group.userData.rig = rig; (window.__testRigs ||= []).push(rig);\n')
    .replace('if (on !== party.on) { party.on = on;', 'window.__testParty = on; if (on !== party.on) { party.on = on;')
    .replace('studio3D.avatarGroup.rotation.y = studioDrag.yaw;', 'studio3D.avatarGroup.rotation.y = studioDrag.yaw; window.__testStudioYaw = studioDrag.yaw;')
    .replace('wordState.quiz = { day: kstToday(),', 'wordState.quiz = window.__testWQ = { day: kstToday(),');
}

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
  if (ext === '.js') body = Buffer.from(patchForTest(patchForEmulator(body.toString('utf8'))));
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

// 글씨 잘 보이는지 검사: axe 대비 검사 + 13px 미만 글씨 모으기 (실패로 치지 않고 out/text-audit.json 에 기록)
const AXE = await readFile(path.join(NM, 'axe-core', 'axe.min.js'), 'utf8');
const textAudit = {};
async function auditText(page, name) {
  await page.addScriptTag({ content: AXE });
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['color-contrast'], resultTypes: ['violations', 'incomplete'] });
    const pick = (list) => list.flatMap((v) => v.nodes.map((n) => ({ sel: n.target.join(' '), text: (document.querySelector(n.target[0])?.innerText || '').trim().slice(0, 40), why: (n.any[0]?.data && `${n.any[0].data.contrastRatio}:1 (필요 ${n.any[0].data.expectedContrastRatio}) ${n.any[0].data.fgColor} on ${n.any[0].data.bgColor} ${n.any[0].data.fontSize}`) || n.any[0]?.message?.slice(0, 80) })));
    const small = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walk.nextNode()) {
      const t = walk.currentNode; const el = t.parentElement;
      if (!t.textContent.trim() || seen.has(el)) continue;
      const cs = getComputedStyle(el); const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0 || cs.visibility === 'hidden' || el.closest('.hidden')) continue;
      seen.add(el);
      const fs = parseFloat(cs.fontSize);
      if (fs < 13) small.push({ text: t.textContent.trim().slice(0, 40), px: fs, cls: (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.'), color: cs.color });
    }
    const unsure = r.incomplete.flatMap((v) => v.nodes.map((n) => n.target.join(' ')));
    return { contrast: pick(r.violations), unsureSel: unsure, small };
  });
  // axe 가 판단 못 한 글씨(그라데이션·그림 위): 글씨를 잠깐 투명하게 하고 뒤 배경을 찍어서 직접 대비를 잰다
  const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  res.measured = [];
  for (const sel of res.unsureSel) {
    const info = await page.evaluate((q) => {
      const el = document.querySelector(q); if (!el) return null;
      const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (b.width < 2 || b.height < 2 || b.bottom < 0 || b.top > innerHeight) return null;
      const m = cs.color.match(/[\d.]+/g).map(Number);
      el.dataset.auditColor = el.style.color; el.dataset.auditShadow = el.style.textShadow;
      el.style.setProperty('color', 'transparent', 'important'); el.style.setProperty('text-shadow', 'none', 'important');
      el.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
      return { x: Math.max(0, b.left), y: Math.max(0, b.top), w: Math.min(b.width, innerWidth - b.left), h: Math.min(b.height, innerHeight - b.top), fg: m, px: parseFloat(cs.fontSize), bold: Number(cs.fontWeight) >= 700, text: (el.innerText || '').trim().slice(0, 40), shadow: cs.textShadow !== 'none' };
    }, sel);
    if (!info || info.w < 2 || info.h < 2) continue;
    const buf = await page.screenshot({ clip: { x: info.x, y: info.y, width: info.w, height: info.h }, animations: 'disabled' }).catch(() => null);
    await page.evaluate((q) => { const el = document.querySelector(q); if (!el) return; el.style.removeProperty('color'); el.style.removeProperty('text-shadow'); el.style.removeProperty('-webkit-text-fill-color'); }, sel);
    if (!buf) continue;
    const png = PNG.sync.read(buf);
    const ls = [];
    for (let i = 0; i < png.data.length; i += 4) ls.push(lum(png.data[i], png.data[i + 1], png.data[i + 2]));
    ls.sort((a, b) => a - b);
    const fgL = lum(info.fg[0], info.fg[1], info.fg[2]);
    // 배경에서 글씨와 가장 비슷한 쪽 10% 지점 (최악에 가까운 경우)
    const bgL = fgL > ls[Math.floor(ls.length / 2)] ? ls[Math.floor(ls.length * 0.9)] : ls[Math.floor(ls.length * 0.1)];
    const need = info.px >= 24 || (info.px >= 18.66 && info.bold) ? 3 : 4.5;
    const cr = Math.round(ratio(fgL, bgL) * 100) / 100;
    if (cr < need) res.measured.push({ sel, text: info.text, ratio: cr, need, px: info.px, shadow: info.shadow });
  }
  delete res.unsureSel;
  textAudit[name] = res;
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
  await auditText(page, 'login');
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
  await auditText(page, 'teacher');

  step('비밀번호 초기화');
  await page.locator('#teacherStudentList button', { hasText: '비번 초기화' }).first().click();
  await page.waitForFunction(() => true);
  for (let i = 0; i < 40 && !/임시 비밀번호: \d{6}/.test(lastDialog); i += 1) await page.waitForTimeout(250);
  const temp = (lastDialog.match(/임시 비밀번호: (\d{6})/) || [])[1];
  if (!temp) throw new Error(`임시 비밀번호 안내가 없음: ${lastDialog}`);
  await page.waitForFunction((id) => document.querySelector('#teacherStudentList')?.textContent.includes(`아이디: ${id}`), STUDENT.id, { timeout: 20000 });

  step('로그아웃');
  await page.click('#settingsBtn');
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
  await auditText(page, 'classroom');

  step('예배당 입구 문으로 나가서 하늘 섬 → 다시 들어오기');
  await page.evaluate(() => document.activeElement?.blur?.());
  // 문 가운데(x≈0)로 먼저 옮긴 뒤 아래(문 쪽)로 걷는다
  const sx = await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/js/state.js'));
    window.__e2eState = await import(url);
    return window.__e2eState.getLoggedInStudent()?.x ?? 0;
  });
  if (Math.abs(sx) > 1.5) {
    const key = sx < 0 ? 'ArrowRight' : 'ArrowLeft';
    await page.keyboard.down(key);
    await page.waitForFunction(() => Math.abs(window.__e2eState.getLoggedInStudent()?.x ?? 0) < 1.5, null, { timeout: 20000, polling: 50 });
    await page.keyboard.up(key);
  }
  await page.keyboard.down('ArrowDown');
  await page.waitForSelector('#doorGoBtn:not(.hidden)', { timeout: 30000 }).catch(() => {});
  await page.keyboard.up('ArrowDown');
  if (await page.$('.island-fade')) throw new Error('버튼을 누르기 전에 이동함');
  if (!(await page.$('#doorGoBtn:not(.hidden)'))) throw new Error('예배당 문 앞에서 이동 버튼이 안 나옴');
  await shot('04a-door-button');
  await page.click('#doorGoBtn');
  await page.waitForFunction(() => !document.querySelector('.island-fade.show'), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await shot('04b-island');
  if (!((await page.evaluate(() => window.__e2eState.getLoggedInStudent()?.x ?? 0)) > 150)) throw new Error('하늘 섬으로 옮겨지지 않음');
  await page.keyboard.down('ArrowUp');
  await page.waitForSelector('#doorGoBtn:not(.hidden)', { timeout: 20000 }).catch(() => {});
  await page.keyboard.up('ArrowUp');
  if (!(await page.$('#doorGoBtn:not(.hidden)'))) throw new Error('섬 교회 문 앞에서 이동 버튼이 안 나옴');
  await page.click('#doorGoBtn');
  await page.waitForSelector('.island-fade.show', { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.island-fade.show'), null, { timeout: 20000 });
  await page.waitForTimeout(1000);
  await shot('04c-back-in-chapel');
  if (!((await page.evaluate(() => window.__e2eState.getLoggedInStudent()?.x ?? 0)) < 150)) throw new Error('예배당으로 돌아오지 못함');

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
    if (w <= 820) {
      // 가장 빡빡한 경우: 코인 99억 + 교회 D-day + 생일 D-day(+2) 가 함께 있어도
      // 위쪽 메뉴끼리 겹치지 않고, 화면 밖으로 나가지 않고, 로고가 줄어들지 않는지
      const res = await page.evaluate(() => {
        const t = document.getElementById('headerCoinText'); const old = t.textContent;
        const logo = document.querySelector('.topbar .header-logo'); const logoW0 = logo.getBoundingClientRect().width;
        t.textContent = new Intl.NumberFormat('ko-KR', { notation: 'compact', maximumFractionDigits: 1 }).format(9999999999) + ' 코인';
        const bd = document.getElementById('birthdayDday'); const bdOld = [bd.className, bd.innerHTML];
        bd.classList.remove('hidden');
        bd.innerHTML = '<div class="bd-line"><div class="bd-dday"><span class="bd-name">생일 하늘별님</span><b class="dd-num">D-4</b></div><button type="button" class="bd-more">+2</button></div>';
        const els = ['.topbar .brand-block', '#headerCoinBadge', '#churchDday', '#birthdayDday', '#settingsBtn'].map((q) => [q, document.querySelector(q)]).filter(([, e]) => e && e.getBoundingClientRect().width > 0);
        const boxes = els.map(([q, e]) => [q, e.getBoundingClientRect()]);
        const overlaps = [];
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const [qa, a] = boxes[i], [qb, b] = boxes[j];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${qa} x ${qb}`);
        }
        const outside = boxes.filter(([, b]) => b.left < -1 || b.right > innerWidth + 1).map(([q]) => q);
        const logoW1 = logo.getBoundingClientRect().width;
        document.getElementById('settingsBtn').click();
        const m = document.getElementById('settingsMenu').getBoundingClientRect();
        if (m.width === 0 || m.left < 0 || m.right > innerWidth + 1) outside.push('#settingsMenu');
        if (document.getElementById('changePwBtn').getBoundingClientRect().width === 0) outside.push('비밀번호 변경 없음');
        const r = { coinText: t.textContent, overlaps, outside, logoShrunk: logoW1 < logoW0 - 1, restore: { oldCoin: old, bd: bdOld }, logoH: Math.round(logo.getBoundingClientRect().height), headerH: Math.round(document.querySelector('.topbar').getBoundingClientRect().height) };
        return r;
      });
      log.layout[`${w}x${h}`].worst = res;
      await shot(`layout-${w}x${h}-worst`);
      await page.evaluate((st) => {
        document.getElementById('headerCoinText').textContent = st.oldCoin;
        const bd = document.getElementById('birthdayDday'); bd.className = st.bd[0]; bd.innerHTML = st.bd[1];
        document.body.click();
      }, res.restore);
      delete res.restore;
      if (res.overlaps.length || res.outside.length || res.logoShrunk) {
        throw new Error(`위쪽 메뉴가 겹침 (${w}x${h}): ${JSON.stringify(res)}`);
      }
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(500);

  step('설정 메뉴의 배경음악');
  await page.click('#settingsBtn');
  const bgm = await page.evaluate(() => {
    const before = document.getElementById('menuBgmState').textContent;
    document.getElementById('menuBgmToggle').click();
    const after = document.getElementById('menuBgmState').textContent;
    const r = {
      before, after,
      menuOpen: !document.getElementById('settingsMenu').classList.contains('hidden'),
      floatingHidden: getComputedStyle(document.getElementById('bgmControl')).display === 'none',
    };
    document.getElementById('menuBgmToggle').click();
    return r;
  });
  await shot('settings-menu');
  await page.keyboard.press('Escape');
  log.bgmMenu = bgm;
  if (bgm.before === bgm.after || !bgm.menuOpen || !bgm.floatingHidden) throw new Error(`설정 메뉴 배경음악 이상: ${JSON.stringify(bgm)}`);

  step('채팅');
  await page.fill('#chatInput', '안녕하세요');
  await page.press('#chatInput', 'Enter');
  await page.waitForFunction(() => document.querySelector('#chatMessageList')?.textContent.includes('안녕하세요'), null, { timeout: 10000 });

  step('시즌 스킨 동작 효과 (닥터이블·스파이더 히어로·천둥 히어로)');
  {
    const base = `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/classrooms/main/students`;
    const H = { 'content-type': 'application/json', authorization: 'Bearer owner' };
    const list = await (await fetch(base, { headers: H })).json();
    const me = list.documents.find((d) => d.fields?.name?.stringValue === STUDENT.name);
    const hair0 = me.fields?.avatar?.mapValue?.fields?.hair?.stringValue || 'short-male';
    // 여자 전용 스킨은 머리 모양이 여자여야 입혀진다
    const setSkin = (id, hair = hair0) => fetch(`${me.name.replace(/^projects\/.*?documents\//, `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/`)}?updateMask.fieldPaths=avatar.charSkin&updateMask.fieldPaths=avatar.hair&updateMask.fieldPaths=gender&updateMask.fieldPaths=ownedClothes`, {
      method: 'PATCH', headers: H,
      body: JSON.stringify({ fields: { gender: { stringValue: hair.includes('female') ? 'female' : 'male' }, avatar: { mapValue: { fields: { charSkin: { stringValue: id }, hair: { stringValue: hair } } } }, ownedClothes: { arrayValue: { values: id ? [{ stringValue: id }] : [] } } } })
    }).then((x) => { if (!x.ok) throw new Error(`스킨 입히기 실패: ${x.status}`); });
    // 동작을 원하는 단계·시각에 멈추고 찍는다 (느린 테스트 컴퓨터에서도 정확하게)
    const seekShot = async (name, stage, time) => {
      for (let guard = 0; guard < 10; guard += 1) {
        const st = await page.evaluate(([stg, tm]) => {
          const r = (window.__testRigs || []).filter((x) => x.emote).pop();
          if (!r) return 'none';
          r.emote.timeScale = 1;
          if (r.stage < stg) { r.emote.time = r.emote.getClip().duration - 0.001; return 'next'; }
          r.emote.time = tm; r.emote.timeScale = 0; return 'ok';
        }, [stage, time]);
        if (st === 'none') throw new Error(`${name}: 동작이 재생되지 않음`);
        if (st === 'ok') break;
        await page.waitForTimeout(800);
      }
      await page.waitForTimeout(3000); // 효과가 서서히 나타날 시간
      await page.screenshot({ path: path.join(OUT, `skin-${name}.png`), clip: { x: 440, y: 110, width: 400, height: 300 } });
    };
    // [스킨, 춤 버튼 이름, [버튼, [단계, 시각]...]]
    const plans = [
      ['skin_doctorevil', '마법 시전', [['danceBtn', [0, 1.6]], ['jumpBtn', [0, 1.2]]]],
      ['skin_spiderhero', '거미줄 타기', [['danceBtn', [0, 1.2], [1, 1.0], [2, 1.0]], ['jumpBtn', [0, 1.0], [1, 0.6]]]],
      ['skin_thunderhero', '도끼 회전 공격', [['danceBtn', [0, 0.6], [0, 1.2]], ['jumpBtn', [0, 1.3]]]]
    ];
    for (const [id, label, acts] of plans) {
      await setSkin(id);
      await page.waitForFunction((l) => document.getElementById('danceBtn')?.title === l, label, { timeout: 20000 });
      await page.waitForTimeout(5000); // 모델 불러오기
      for (const [btn, ...points] of acts) {
        await page.click(`#${btn}`);
        await page.waitForTimeout(500);
        for (const [stage, time] of points) await seekShot(`${id}-${btn}-${stage}-${time}`, stage, time);
        await page.evaluate(() => { const r = (window.__testRigs || []).filter((x) => x.emote).pop(); if (r) { r.emote.timeScale = 1; r.endEmote(); } });
        await page.waitForTimeout(1000);
      }
    }
    // 뼈대 없는 스킨 (하치와·우사·모몽): 둥둥 + 버튼 동작은 실제 시간으로 움직이므로 누르고 바로 찍는다
    for (const id of ['skin_usa', 'skin_momong', 'skin_hachiwa']) {
      await setSkin(id, 'long-female');
      await page.waitForFunction(() => document.getElementById('danceBtn')?.title === '빙글빙글', null, { timeout: 20000 });
      await page.waitForTimeout(5000);
      await page.screenshot({ path: path.join(OUT, `skin-${id}-float.png`), clip: { x: 440, y: 110, width: 400, height: 300 } });
      await page.click('#jumpBtn');
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `skin-${id}-jump.png`), clip: { x: 440, y: 110, width: 400, height: 300 } });
      await page.waitForTimeout(1500);
    }
    // 세트 효과: 우사·모몽 친구 둘을 내 옆에 접속시킨다 → 원·디스코볼·선글라스
    const mine = await (await fetch(me.name.replace(/^projects\/.*?documents\//, `http://${FS_HOST}/v1/projects/${PROJECT}/databases/(default)/documents/`), { headers: H })).json();
    const mx = Number(mine.fields?.x?.doubleValue ?? mine.fields?.x?.integerValue ?? 0), mz = Number(mine.fields?.z?.doubleValue ?? mine.fields?.z?.integerValue ?? 0);
    const friend = (uid, name, skin, dx, on) => fetch(`${base}/${uid}`, {
      method: 'PATCH', headers: H,
      body: JSON.stringify({ fields: {
        name: { stringValue: name }, gender: { stringValue: 'female' }, coins: { integerValue: '0' }, x: { doubleValue: mx + dx }, z: { doubleValue: mz }, rot: { doubleValue: 0 },
        online: { booleanValue: on }, lastSeen: { integerValue: String(on ? Date.now() : 0) }, chatClearedAt: { integerValue: '0' },
        ownedClothes: { arrayValue: { values: [{ stringValue: skin }] } },
        avatar: { mapValue: { fields: { skin: { stringValue: 'cream' }, hair: { stringValue: 'long-female' }, hairColor: { stringValue: 'black' }, outfit: { stringValue: '' }, shoes: { stringValue: '' }, wings: { stringValue: '' }, charSkin: { stringValue: skin } } } }
      } })
    }).then((x) => { if (!x.ok) throw new Error(`친구 만들기 실패: ${x.status}`); });
    await friend('partyUsa', '우사친구', 'skin_usa', -3.2, true);
    await friend('partyMomong', '모몽친구', 'skin_momong', 3.2, true);
    await page.waitForFunction(() => window.__testParty === true, null, { timeout: 40000 });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: path.join(OUT, 'skin-party.png') });
    log.party = await page.evaluate(() => window.__testParty);
    await friend('partyUsa', '우사친구', 'skin_usa', -3.2, false);
    await friend('partyMomong', '모몽친구', 'skin_momong', 3.2, false);
    await page.waitForFunction(() => window.__testParty === false, null, { timeout: 40000 });
    await setSkin('');
    await page.waitForFunction(() => document.getElementById('danceBtn')?.title === '춤', null, { timeout: 20000 });

    // 칭호: 이달의 칭호(금) / 이번주 칭호(파랑) 친구가 접속하면 문구와 날개가 펼쳐지고, 칭호 띠가 돈다
    step('칭호 접속 효과 (문구·날개·칭호 띠)');
    const classDoc = base.replace(/\/students$/, '');
    const setHolders = (fields) => fetch(`${classDoc}?updateMask.fieldPaths=titleHolders`, { method: 'PATCH', headers: H,
      body: JSON.stringify({ fields: { titleHolders: { mapValue: { fields } } } }) }).then((x) => { if (!x.ok) throw new Error(`칭호 저장 실패: ${x.status}`); });
    await setHolders({ quiz: { stringValue: 'titleGold' }, kind: { stringValue: 'titleBlue' } });
    await page.waitForTimeout(2500);
    await friend('titleGold', '금칭호', '', -2.6, true);
    await page.waitForFunction(() => document.getElementById('titleJoinBanner')?.classList.contains('show'), null, { timeout: 40000 });
    log.titleBannerGold = await page.evaluate(() => document.getElementById('titleJoinBanner').textContent);
    await page.waitForTimeout(900);
    await shot('title-join-gold');
    await page.waitForTimeout(5000);
    await friend('titleBlue', '파랑칭호', '', 2.6, true);
    await page.waitForFunction(() => /파랑칭호/.test(document.getElementById('titleJoinBanner')?.textContent || '') && document.getElementById('titleJoinBanner').classList.contains('show'), null, { timeout: 40000 });
    log.titleBannerBlue = await page.evaluate(() => document.getElementById('titleJoinBanner').className + ' ' + document.getElementById('titleJoinBanner').textContent);
    await page.waitForTimeout(900);
    await shot('title-join-blue');
    for (let i = 0; i < 3; i++) { await page.waitForTimeout(1700); await shot(`title-band-${i}`); }
    await friend('titleGold', '금칭호', '', -2.6, false);
    await friend('titleBlue', '파랑칭호', '', 2.6, false);
    await setHolders({});
  }

  for (const [btn, name] of [['wardrobeTabBtn', '05-wardrobe'], ['shopTabBtn', '06-shop'], ['quizTabBtn', '07-quiz'], ['friendsTabBtn', '08-friends'],
    ['hallTabBtn', '09-hall'], ['titleTabBtn', '10-titles'], ['wordTabBtn', '11-word']]) {
    step(`탭 ${btn}`);
    await page.click(`#${btn}`);
    await page.waitForTimeout(btn === 'wardrobeTabBtn' || btn === 'shopTabBtn' ? 4000 : 1500);
    await shot(name);
    await auditText(page, name);
    // 옷장: 캐릭터를 끌어서 돌리면 그 자리에 멈추고, 되돌리기 버튼을 누르면 정면으로 돌아와야 한다
    if (btn === 'wardrobeTabBtn') {
      const cv = await page.locator('#studio3dCanvasWrap canvas').boundingBox();
      const y0 = await page.evaluate(() => window.__testStudioYaw);
      await page.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2);
      await page.mouse.down();
      await page.mouse.move(cv.x + cv.width / 2 + 80, cv.y + cv.height / 2, { steps: 8 });
      await page.mouse.up();
      const y1 = await page.evaluate(() => window.__testStudioYaw);
      await page.waitForTimeout(1500);
      const y2 = await page.evaluate(() => window.__testStudioYaw);
      await shot('05b-wardrobe-dragged');
      await page.click('#studio3dCanvasWrap .studio-reset-btn');
      await page.waitForFunction(() => window.__testStudioYaw === 0, null, { timeout: 20000 });
      log.studioDrag = { y0, y1, y2 };
      if (!(y0 === 0 && y1 > 0.5 && Math.abs(y2 - y1) < 1e-6)) throw new Error('옷장 돌리기 이상: ' + JSON.stringify(log.studioDrag));
    }
    // 오늘의 말씀: 끝까지 읽은 뒤 빈칸 퀴즈 (한 번 틀리고 다 맞히면 40코인)
    if (btn === 'wordTabBtn') {
      for (let i = 0; i < 40 && await page.locator('#wordNext:not([disabled])').count(); i++) { await page.click('#wordNext'); await page.waitForTimeout(200); }
      await page.waitForSelector('#wordQuizGo', { timeout: 20000 });
      await shot('11b-word-quiz-start');
      await page.click('#wordQuizGo');
      let first = true;
      for (let i = 0; i < 10; i++) {
        const q = await page.evaluate(() => { const w = window.__testWQ; return w && w.status === 'play' ? { stem: w.qs[w.at].stem, at: w.at } : null; });
        if (!q) break;
        if (first) {
          await page.locator('.wq-ch').filter({ hasNotText: q.stem }).first().click();
          await page.waitForTimeout(400);
          await shot('11c-word-quiz-wrong');
          first = false;
        }
        await page.locator('.wq-ch').filter({ hasText: new RegExp(`^${q.stem}$`) }).click();
        await page.waitForFunction((at) => window.__testWQ.at > at || window.__testWQ.status !== 'play', q.at, { timeout: 10000 });
      }
      await page.waitForFunction(() => ['got', 'already', 'fail'].includes(window.__testWQ?.status), null, { timeout: 20000 });
      log.wordQuiz = await page.evaluate(() => ({ status: window.__testWQ.status, got: window.__testWQ.got, n: window.__testWQ.qs.length, wrong: window.__testWQ.wrong }));
      await shot('11d-word-quiz-done');
      if (log.wordQuiz.status !== 'got' || log.wordQuiz.got !== 40) throw new Error('말씀 퀴즈 이상: ' + JSON.stringify(log.wordQuiz));
    }
    // 색 조합 비교용: PALETTE_DIR 에 있는 css 를 하나씩 입혀서 찍어 본다 (평소 테스트에는 영향 없음)
    if (process.env.PALETTE_DIR && (btn === 'wardrobeTabBtn' || btn === 'shopTabBtn')) {
      const { readdir, readFile } = await import('node:fs/promises');
      for (const f of (await readdir(process.env.PALETTE_DIR)).filter((x) => x.endsWith('.css')).sort()) {
        const css = await readFile(path.join(process.env.PALETTE_DIR, f), 'utf8');
        await page.evaluate((css) => {
          let st = document.getElementById('palTry'); if (!st) { st = document.createElement('style'); st.id = 'palTry'; document.head.appendChild(st); }
          st.textContent = css;
          // '보유 중' 버튼 모습도 보이게 앞의 4개를 보유 상태로 바꿔 둔다
          document.querySelectorAll('#shopSectionGroup .buy-btn').forEach((b, i) => { if (i < 4) { b.classList.add('owned'); b.disabled = false; b.textContent = '보유 중 (클릭 시 착용)'; } });
        }, css);
        await page.waitForTimeout(300);
        await shot(`pal-${f.replace('.css', '')}-${name}`);
      }
      await page.evaluate(() => document.getElementById('palTry')?.remove());
    }
  }
  await page.click('#classroomTabBtn');
  await page.waitForTimeout(1500);

  await browser.close();
  server.close();
  log.totalBytes = Object.values(log.bytes).reduce((a, b) => a + b, 0);
  await writeFile(path.join(OUT, 'report.json'), JSON.stringify(log, null, 2));
  await writeFile(path.join(OUT, 'text-audit.json'), JSON.stringify(textAudit, null, 2));
  const bad = log.pageErrors.length;
  console.log(`\n페이지 에러 ${bad}개, 콘솔 에러 ${log.consoleErrors.length}개, 실패 요청 ${log.failed.length}개, 받은 용량 ${(log.totalBytes / 1048576).toFixed(1)}MB`);
  if (bad) { console.log(log.pageErrors.join('\n---\n')); process.exitCode = 1; }
}

main().catch(async (e) => {
  console.error('실패:', e);
  await writeFile(path.join(OUT, 'report.json'), JSON.stringify({ error: String(e), ...log }, null, 2)).catch(() => {});
  process.exit(1);
});
