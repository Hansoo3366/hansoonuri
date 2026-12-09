// 공통 OG 이미지(1200×630) 생성: assets/previews/01_desk_hero.png 를 잘라 static/og-image.png 로 저장한다.
// 실행: npm run og
import sharp from 'sharp';

const src = 'assets/previews/01_desk_hero.png';
const out = 'static/og-image.png';

const meta = await sharp(src).metadata();
// 1280×720 → 모니터가 가운데 오도록 1200×630 비율(1.905)로 자른 뒤 맞춘다
const w = meta.width ?? 1280;
const h = Math.round(w / (1200 / 630));
const top = Math.max(0, Math.round(((meta.height ?? 720) - h) * 0.35));
await sharp(src)
	.extract({ left: 0, top, width: w, height: Math.min(h, (meta.height ?? 720) - top) })
	.resize(1200, 630, { fit: 'cover', position: 'centre' })
	.png({ compressionLevel: 9, palette: true, quality: 90 })
	.toFile(out);
const info = await sharp(out).metadata();
console.log(`${out}: ${info.width}×${info.height}`);
