// 욕설 필터, 옷·아이템 목록과 가격 같은 고정 데이터
const PROFANITY_PATTERNS = [
  /시[발빨팔]/gi,
  /씨[발빨팔바]/gi,
  /ㅅㅂ/g,
  /ㅆㅂ/g,
  /병[신쉰]/gi,
  /ㅂㅅ/g,
  /개새끼/gi,
  /새끼/gi,
  /존나/gi,
  /ㅈㄴ/g,
  /지랄/gi,
  /ㅈㄹ/g,
  /미친[놈년]/gi,
  /꺼져/gi,
  /닥쳐/gi,
  /뒤져/gi,
  /죽어라/gi,
  /바보/gi,
  /멍청이/gi,
  /찐따/gi,
  /fuck/gi,
  /shit/gi,
  /bitch/gi,
  /asshole/gi
];

export function filterBadWords(rawText) {
  let clean = String(rawText || '');
  PROFANITY_PATTERNS.forEach((regex) => {
    clean = clean.replace(regex, (match) => '*'.repeat(match.length));
  });
  return clean;
}

export function getLocalClearedAt(userKey) {
  try {
    return Number(localStorage.getItem(`chat_cleared_${userKey}`) || 0);
  } catch {
    return 0;
  }
}

export function setLocalClearedAt(userKey, ts) {
  try {
    localStorage.setItem(`chat_cleared_${userKey}`, String(ts));
  } catch {
    // 무시
  }
}

export const SKIN_OPTIONS = [
  { id: 'cream', label: '크림', color: '#F5E6CC' },
  { id: 'white', label: '화이트', color: '#FFE8D6' },
  { id: 'brown', label: '브라운', color: '#8D5524' },
  { id: 'green', label: '초록', color: '#58B368' },
  { id: 'ghost-blue', label: '블루', color: '#9CC5E8' }
];

export const HAIR_COLOR_OPTIONS = [
  { id: 'black', label: '검정색', color: '#27272A' },
  { id: 'brown', label: '갈색', color: '#6B3E26' },
  { id: 'gold', label: '금색', color: '#EAB308' },
  { id: 'wine', label: '레드와인', color: '#7F1D1D' }
];

export const HAIR_OPTIONS = [
  { id: 'short-male', label: '남자 캐릭터', gender: 'male' },
  { id: 'long-female', label: '여자 캐릭터', gender: 'female' }
];

export const VALID_HAIR_IDS = new Set(['short-male', 'mid-male', 'long-female', 'short-female']);

const COIN_IMG = './coin.webp?v=246';
export const coinImg = (size = '') => `<img class="coin-ico ${size}" src="${COIN_IMG}" alt="" draggable="false" />`;
// 종류별 일괄 가격 (코인). hat / mount 는 아이템이 생길 때까지 칸만 예약.
const ITEM_PRICE_OVERRIDE = { wings_small: 1500, outfit_default_male: 0, outfit_default_female: 0 };
const ITEM_PRICING = { outfit: 200, hair: 800, shoes: 100, wings: 3000, hat: 600, mount: 8000, skin: 1000 };
export const CATEGORY_SLOT = { outfit: 'outfit', hair: 'hairStyle', shoes: 'shoes', wings: 'wings', skin: 'charSkin' };
// 캐릭터 스킨: 몸 전체를 바꾸는 시즌 한정 캐릭터. 고유 동작 이름은 GLB 안의 애니메이션 이름
// dance / jump 버튼에 연결되는 고유 동작. 배열이면 순서대로 이어서 재생 (web: 거미줄 표시)
export const SKIN_MODELS = {
  skin_kpopstar: { file: 'items/skin_kpopstar.glb', gender: 'female', dance: 'All_Night_Dance', jump: 'Gentlemans_Bow', scale: 2.9, icons: ['stage', 'bow'], danceLabel: '댄스', jumpLabel: '무대인사' },
  // webFx: 바닥 거미줄·구르기 자국 / thunder: 도끼 번개·땅 칠 때 하늘 번개
  skin_spiderhero: { file: 'items/skin_spiderhero.glb', gender: 'male', dance: ['Spider_Shoot', 'Spider_Hang', 'Spider_Drop'], jump: ['Spin_Jump', 'Roll_Dodge'], web: true, webFx: true, scale: 2.9, icons: ['web', 'spin'], danceLabel: '거미줄 타기', jumpLabel: '스핀 점프·구르기' },
  // magic: 동작할 때 양손에 초록 마법진·손 빛, 오른손에서 은은한 에너지파
  skin_doctorevil: { file: 'items/skin_doctorevil.glb', gender: 'male', dance: 'mage_soell_cast_3', jump: 'mage_soell_cast_6', magic: true, scale: 2.9, icons: ['magic', 'beam'], danceLabel: '마법 시전', jumpLabel: '에너지파' },
  skin_thunderhero: { file: 'items/skin_thunderhero.glb', gender: 'male', dance: 'Axe_Spin_Attack', jump: 'Thunder_Smash', thunder: true, scale: 2.9, icons: ['axe', 'bolt'], danceLabel: '도끼 회전 공격', jumpLabel: '천둥 내려찍기' },
  // float: 뼈대 없는 스킨 — 둥둥 떠다니고, 버튼 동작은 코드로 (빙글빙글 / 통통 점프). glasses: 세트 효과 선글라스 위치(눈 높이 비율, 폭 나눔값, 앞쪽 비율)
  skin_hachiwa: { file: 'items/skin_hachiwa.glb', gender: 'female', float: true, height: 2.5, scale: 2.15, glasses: { y: 0.58, w: 2.1, z: 1.08 }, icons: ['spin', 'jump'], danceLabel: '빙글빙글', jumpLabel: '통통 점프' },
  skin_usa: { file: 'items/skin_usa.glb', gender: 'female', float: true, height: 3.2, scale: 2.7, glasses: { y: 0.56, w: 1.6, z: 0.95 }, icons: ['spin', 'jump'], danceLabel: '빙글빙글', jumpLabel: '통통 점프' },
  skin_momong: { file: 'items/skin_momong.glb', gender: 'female', float: true, height: 2.8, scale: 2.4, glasses: { y: 0.6, w: 2.0, z: 0.95, x: -0.1 }, icons: ['spin', 'jump'], danceLabel: '빙글빙글', jumpLabel: '통통 점프' }
};

// mask: [minY, maxY] — 이 높이 안에 있는 '속옷 부분'만 숨김 (팔·다리·손은 항상 보임)
export const CLOTHES_CATALOG = [
  { id: 'outfit_hoodie', category: 'outfit', name: '요나의 후디', gender: 'all', mask: [0.25, 0.76] },
  { id: 'outfit_windbreaker', category: 'outfit', name: '엘리야의 바람막이', gender: 'all', mask: [0.25, 0.76] },
  { id: 'outfit_cargo', category: 'outfit', name: '느헤미야의 작업복', gender: 'male', mask: [0.15, 0.76], legs: [0.045, 0.55], arms: { lo: 0.09, xmax: 0.315, ymin: 0.38, ymax: 0.80 } },
  { id: 'outfit_suit', category: 'outfit', name: '솔로몬의 수트', gender: 'male', mask: [0.15, 0.76], legs: [0.10, 0.55], arms: { lo: 0.17, xmax: 0.315, ymin: 0.38, ymax: 0.77 } },
  { id: 'outfit_tennis', category: 'outfit', name: '미리암의 원피스', gender: 'female', mask: [0.40, 0.76], belly: { x: 0.14, y0: 0.50, y1: 0.66, all: false } },
  { id: 'outfit_esther', category: 'outfit', name: '에스더 드레스', gender: 'female', mask: [0.30, 0.76], belly: { x: 0.19, y0: 0.36, y1: 0.64, all: true }, arms: { lo: 0.09, xmax: 0.22, ymin: 0.38, ymax: 0.80 } },
  { id: 'outfit_default_male', category: 'outfit', name: '기본 옷', gender: 'male', mask: [0.15, 0.76], isDefault: true, arms: { lo: 0.13, xmax: 0.245, ymin: 0.38, ymax: 0.74 } },
  { id: 'outfit_default_female', category: 'outfit', name: '기본 옷', gender: 'female', mask: [0.15, 0.76], isDefault: true, arms: { lo: 0.25, xmax: 0.34, ymin: 0.38, ymax: 0.53 } },
  { id: 'shoes_sneakers', category: 'shoes', name: '복음의 신 스니커즈', gender: 'all', foot: { top: 0.20, ramp: 0.10 } },
  { id: 'shoes_boots', category: 'shoes', name: '여호수아의 부츠', gender: 'male', foot: { top: 0.34, ramp: 0.20 } },
  { id: 'shoes_platform', category: 'shoes', name: '룻의 플랫폼 슈즈', gender: 'female', foot: { top: 0.22, ramp: 0.05, fs: 0.99, lift: 0.06 } },
  { id: 'wings_small', category: 'wings', name: '가브리엘의 날개', gender: 'all' },
  { id: 'wings_archangel', category: 'wings', name: '미가엘의 날개', gender: 'all' },
  { id: 'skin_kpopstar', category: 'skin', name: '케이팝스타', gender: 'female', limited: true, season: '1-2월' },
  { id: 'skin_spiderhero', category: 'skin', name: '스파이더 히어로', gender: 'male', limited: true, season: '1-2월' },
  { id: 'skin_doctorevil', category: 'skin', name: '닥터이블', gender: 'male', limited: true, season: '1-2월' },
  { id: 'skin_thunderhero', category: 'skin', name: '천둥 히어로', gender: 'male', limited: true, season: '1-2월' },
  { id: 'skin_hachiwa', category: 'skin', name: '하치와', gender: 'female', limited: true, season: '1-2월', set: '하치와·우사·모몽 세트 효과' },
  { id: 'skin_usa', category: 'skin', name: '우사', gender: 'female', limited: true, season: '1-2월', set: '하치와·우사·모몽 세트 효과' },
  { id: 'skin_momong', category: 'skin', name: '모몽', gender: 'female', limited: true, season: '1-2월', set: '하치와·우사·모몽 세트 효과' }
].map((it) => ({ ...it, slot: CATEGORY_SLOT[it.category], price: ITEM_PRICE_OVERRIDE[it.id] ?? ITEM_PRICING[it.category] }));

export const SLOT_LABELS = {
  outfit: '한벌옷',
  hairStyle: '헤어스타일',
  shoes: '신발',
  wings: '날개/망토',
  charSkin: '캐릭터 스킨'
};

export const ITEM_CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'outfit', label: '한벌옷' },
  { id: 'shoes', label: '신발' },
  { id: 'wings', label: '날개' },
  { id: 'skin', label: '스킨' }
];

export const BASE_OWNED_IDS = [];
export const itemFitsGender = (item, gender) => !item.gender || item.gender === 'all' || item.gender === gender;
export const AVATAR_SLOTS = ['outfit', 'shoes', 'wings', 'charSkin'];
