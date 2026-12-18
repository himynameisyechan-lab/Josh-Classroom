// 로그인 화면 캐릭터, 배경음악, 생일·교회 가는 날 D-day
import * as THREE_LIB from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { state } from './state.js?v=242';
import { attachAvatarParts, kstNow, tickWingVfx } from './avatar3d.js?v=242';

/* ===== 로그인 화면: 로그인 카드 양옆에 남·여 캐릭터 (달리기) ===== */
(function initLoginHero() {
  const wrap = document.getElementById('loginHero3d');
  const loginEl = document.getElementById('loginScreen');
  if (!wrap || !loginEl) return;
  try {
    const T = THREE_LIB;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
    wrap.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const FOV = 28, DIST = 12;
    const camera = new T.PerspectiveCamera(FOV, 1, 0.1, 60);
    camera.position.set(0, 0, DIST);
    scene.add(new T.HemisphereLight(0xffffff, 0xb9c4ff, 1.5));
    const sun = new T.DirectionalLight(0xfff1d0, 2.2);
    sun.position.set(3, 6, 8);
    scene.add(sun);

    const actors = [];
    const layout = () => {
      const w = wrap.clientWidth || 800;
      const h = wrap.clientHeight || 500;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const worldH = 2 * Math.tan((FOV * Math.PI) / 360) * DIST;
      const pxToWorld = worldH / h;
      const flank = w >= 1000;
      const hpx = flank ? Math.max(200, Math.min(320, h * 0.38)) : Math.min(h * 0.9, 170);
      const xoff = flank ? Math.min(w / 2 - 150, 430) : Math.min(w * 0.22, 80);
      actors.forEach((a) => {
        const k = (hpx * pxToWorld) / a.height;
        a.model.scale.setScalar(a.baseScale * k);
        a.holder.position.set(0, 0, 0);
        a.model.position.y = 0;
        a.holder.updateMatrixWorld(true);
        const b = new T.Box3().setFromObject(a.model);
        a.model.position.y += -b.min.y;
        a.holder.position.x = a.side * xoff * pxToWorld;
        a.holder.position.y = flank ? -hpx * pxToWorld * 0.42 : -h * pxToWorld * 0.5 + 6 * pxToWorld;
        a.yaw = -a.side * 0.55;
      });
    };

    const mixers = [];
    const loader = new GLTFLoader();
    [{ name: 'male', side: -1 }, { name: 'female', side: 1 }].forEach(async (sp) => {
      try {
        const gltf = await loader.loadAsync(`./${sp.name}.glb?v=242`);
        const model = cloneRig(gltf.scene);
        const baseScale = model.scale.x || 1;
        const size = new T.Box3().setFromObject(model).getSize(new T.Vector3());
        model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
        attachAvatarParts(model, sp.name, sp.name === 'male'
          ? { outfit: 'outfit_default_male' }
          : { outfit: 'outfit_default_female' });
        const holder = new T.Group();
        holder.add(model);
        scene.add(holder);
        const clip = T.AnimationClip.findByName(gltf.animations, 'Walking')
          || T.AnimationClip.findByName(gltf.animations, 'Running') || gltf.animations[0];
        if (clip) {
          clip.tracks.forEach((tr) => {
            if (tr.name.endsWith('.position')) {
              const v = tr.values;
              for (let i = 3; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
            }
          });
          const mixer = new T.AnimationMixer(model);
          mixer.clipAction(clip).play();
          mixers.push(mixer);
        }
        actors.push({ holder, model, baseScale, height: size.y || 1, side: sp.side, yaw: 0, t: Math.random() * 6 });
        layout();
        wrap.classList.add('ready');
      } catch (e) { console.warn('login hero load failed', sp.name, e); }
    });

    layout();
    window.addEventListener('resize', layout);
    if (window.ResizeObserver) new ResizeObserver(layout).observe(wrap);

    const clock = new T.Clock();
    const tick = () => {
      if (loginEl.classList.contains('hidden')) { setTimeout(tick, 600); clock.getDelta(); return; }
      const dt = Math.min(clock.getDelta(), 0.05);
      mixers.forEach((m) => m.update(dt));
      tickWingVfx();
      actors.forEach((a) => { a.t += dt; a.holder.rotation.y = a.yaw + Math.sin(a.t * 1.1) * 0.12; });
      renderer.render(scene, camera);
      requestAnimationFrame(tick);
    };
    tick();
  } catch (e) { console.warn('login hero init failed', e); }
})();

// 배경음악: 무한 반복, 켜기/끄기와 볼륨은 이 기기에 기억한다 (브라우저 규칙상 첫 클릭 뒤에 재생이 시작된다)
(function initBgm() {
  const btn = document.getElementById('bgmToggle');
  const vol = document.getElementById('bgmVolume');
  if (!btn || !vol) return;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 */ } }
  };
  let party = null, partyOn = false; // 하치와·우사·모몽 세트 효과 노래
  const audio = new Audio('./bgm/bgm.mp3?v=242');
  audio.loop = true;
  audio.preload = 'none'; // 로그인 화면에서 3MB 를 미리 받지 않고, 재생할 때 조금씩 받는다
  let enabled = store.get('bgmOn') !== '0';
  let volume = Number(store.get('bgmVol'));
  if (!Number.isFinite(volume) || store.get('bgmVol') === null) volume = 0.35;
  audio.volume = Math.min(1, Math.max(0, volume));
  vol.value = String(Math.round(audio.volume * 100));
  // 앱 안에서는 떠 있는 음악 버튼 대신 톱니바퀴(설정) 메뉴 안의 '배경음악' 줄을 쓴다
  const mBtn = document.getElementById('menuBgmToggle');
  const mState = document.getElementById('menuBgmState');
  const mVol = document.getElementById('menuBgmVol');
  if (mVol) mVol.value = vol.value;
  const paint = () => {
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    mBtn?.setAttribute('aria-checked', enabled ? 'true' : 'false');
    if (mState) mState.textContent = enabled ? '켜짐' : '꺼짐';
  };
  document.querySelector('.settings-music')?.addEventListener('click', (e) => e.stopPropagation()); // 메뉴가 닫히지 않게
  mVol?.addEventListener('input', () => { vol.value = mVol.value; vol.dispatchEvent(new Event('input')); });
  const tryPlay = () => {
    if (!enabled || document.hidden || partyOn) return;
    const p = audio.play();
    if (p && p.catch) p.catch(() => { /* 첫 클릭 전에는 막힐 수 있다 */ });
  };
  paint();
  tryPlay();
  const unlock = () => {
    tryPlay();
    if (!audio.paused) {
      ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.removeEventListener(ev, unlock, true));
    }
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, unlock, true));
  const toggle = () => {
    enabled = !enabled;
    store.set('bgmOn', enabled ? '1' : '0');
    paint();
    if (enabled) { if (partyOn) playParty(); else tryPlay(); } else { audio.pause(); party?.pause(); }
  };
  btn.addEventListener('click', toggle);
  mBtn?.addEventListener('click', toggle);
  vol.addEventListener('input', () => {
    audio.volume = Math.min(1, Math.max(0, Number(vol.value) / 100));
    if (party) party.volume = audio.volume;
    store.set('bgmVol', String(audio.volume));
    if (audio.volume > 0 && !enabled) { enabled = true; store.set('bgmOn', '1'); paint(); tryPlay(); }
    if (mVol && mVol.value !== vol.value) mVol.value = vol.value;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { audio.pause(); party?.pause(); } else if (partyOn) playParty(); else tryPlay();
  });
  // 하치와·우사·모몽 세트 효과: 배경음악 대신 파티 노래 (배경음악을 꺼 두었으면 노래도 틀지 않는다)
  const playParty = () => {
    if (!enabled || document.hidden) return;
    if (!party) { party = new Audio('./bgm/party.mp3?v=242'); party.loop = true; }
    party.volume = audio.volume;
    audio.pause();
    const p = party.play();
    if (p && p.catch) p.catch(() => { /* 노래 파일이 없거나 아직 재생이 막힘 */ });
  };
  window.__dtPartyMusic = (on) => {
    partyOn = on;
    if (on) playParty();
    else { party?.pause(); tryPlay(); }
  };
})();

// 생일 D-day: 생일 14일 전부터 당일까지, 교회 가는 날 바로 아래에 표시 (한국 시간 기준)
export function paintBirthdayDday() {
  const el = document.getElementById('birthdayDday');
  if (!el) return;
  const k = kstNow();
  const today = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate());
  const list = [];
  (state.students || []).forEach((st) => {
    if (!/^\d{2}-\d{2}$/.test(String(st.birthday || ''))) return;
    const [bm, bd] = st.birthday.split('-').map(Number);
    for (const dy of [0, 1]) {
      const left = Math.round((Date.UTC(k.getUTCFullYear() + dy, bm - 1, bd) - today) / 86400000);
      if (left >= 0 && left <= 14) { list.push({ name: st.name, left }); break; }
    }
  });
  list.sort((a, b) => a.left - b.left || String(a.name).localeCompare(String(b.name), 'ko'));
  const shown = list.slice(0, 1); // 가장 가까운 한 명만 띠로 보여 주고, 나머지는 '+N' 을 누르면 펼친다
  const key = JSON.stringify([list]);
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  el.classList.toggle('hidden', !list.length);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const row = (b) => `<div class="bd-dday${b.left === 0 ? ' today' : ''}"><span class="bd-name">생일 ${esc(b.name)}</span><b class="dd-num">${b.left === 0 ? '오늘!' : `D-${b.left}`}</b></div>`;
  const rest = list.slice(1);
  el.innerHTML = '<div class="bd-line">' + shown.map(row).join('')
    + (rest.length ? `<button type="button" class="bd-more" aria-label="생일 더 보기">+${rest.length}</button>` : '') + '</div>'
    + (rest.length ? `<div class="bd-pop hidden">${rest.map(row).join('')}</div>` : '');
  const mb = el.querySelector('.bd-more'), pop = el.querySelector('.bd-pop');
  if (mb && pop) mb.addEventListener('click', (e) => { e.stopPropagation(); pop.classList.toggle('hidden'); });
}
document.addEventListener('click', () => document.querySelector('#birthdayDday .bd-pop')?.classList.add('hidden'));
setInterval(paintBirthdayDday, 20000);

// 교회 가는 날(매주 일요일) D-day: 오른쪽 위에 작게 표시 (한국 시간 기준)
(function initChurchDday() {
  const el = document.getElementById('churchDday');
  if (!el) return;
  const paint = () => {
    const k = new Date(Date.now() + 9 * 3600 * 1000);
    const dow = k.getUTCDay();
    const left = (7 - dow) % 7;
    const target = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + left));
    const label = `${target.getUTCMonth() + 1}/${target.getUTCDate()}(일)`;
    el.innerHTML = left === 0
      ? '<span class="dd-name">교회 가는 날</span><b class="dd-num today">D-DAY</b>'
      : `<span class="dd-name">교회 가는 날 ${label}</span><b class="dd-num">D-${left}</b>`;
  };
  paint();
  setInterval(paint, 60000);
})();
