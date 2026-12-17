// 3D 모델(glb) 용량 줄이기: 모양(정점) 데이터는 그대로 두고 그림(텍스처)만 WebP 로 바꾸고 최대 1024px 로 줄인다.
// avatar_mask.json 이 남녀 몸의 삼각형 번호를 쓰기 때문에 정점 순서를 바꾸는 압축(meshopt, draco, quantize)은 쓰지 않는다.
// 실행: cd tools && npm install && npm run optimize-models            (이미 WebP 인 그림은 건너뜀)
//       npm run optimize-models -- ../pony.glb ../items/wings_small.glb (일부 파일만)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { textureCompress, resample, prune } from '@gltf-transform/functions';
import sharp from 'sharp';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAX_SIZE = 1024;
const QUALITY = 85;

const all = [
  ...readdirSync(ROOT).filter((f) => f.endsWith('.glb')).map((f) => path.join(ROOT, f)),
  ...readdirSync(path.join(ROOT, 'items')).filter((f) => f.endsWith('.glb')).map((f) => path.join(ROOT, 'items', f))
];
const files = process.argv.length > 2 ? process.argv.slice(2).map((f) => path.resolve(f)) : all;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

let before = 0;
let after = 0;
for (const file of files) {
  const size0 = statSync(file).size;
  const doc = await io.read(file);
  const textures = doc.getRoot().listTextures();
  if (!textures.some((t) => t.getMimeType() !== 'image/webp')) { console.log(`건너뜀 ${path.relative(ROOT, file)}`); continue; }
  await doc.transform(
    // 키프레임이 일정하게 이어지는 부분만 줄인다 (움직임은 같음)
    resample({ tolerance: 1e-4 }),
    // 4x4 같은 아주 작은 그림은 그대로 둔다
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: QUALITY, resize: [MAX_SIZE, MAX_SIZE], pattern: /.*/, slots: /.*/ }),
    prune({ keepAttributes: true, keepIndices: true, keepLeaves: true, keepSolidTextures: true })
  );
  await io.write(file, doc);
  const size1 = statSync(file).size;
  before += size0;
  after += size1;
  console.log(`${path.relative(ROOT, file).padEnd(34)} ${Math.round(size0 / 1024)}k → ${Math.round(size1 / 1024)}k`);
}
console.log(`합계 ${(before / 1048576).toFixed(1)}MB → ${(after / 1048576).toFixed(1)}MB`);
