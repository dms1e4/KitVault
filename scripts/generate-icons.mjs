import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('frontend/public/icons');
fs.mkdirSync(outDir, { recursive: true });

const shirt = `
  <path d="M170 158 L232 126 Q256 142 280 126 L342 158 L374 218 L324 242 L310 220 V372 Q256 394 202 372 V220 L188 242 L138 218 Z"
        fill="#f5f1e6"/>
  <path d="M232 126 Q256 150 280 126" fill="none" stroke="#0a3a28" stroke-width="9" stroke-linecap="round"/>
  <path d="M188 242 L170 218 M324 242 L342 218" stroke="#0a3a28" stroke-opacity=".22" stroke-width="6" fill="none"/>
  <text x="256" y="316" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="104" fill="#0a3a28" letter-spacing="-6">K</text>
  <circle cx="360" cy="152" r="20" fill="#57d6a0"/>
`;

const baseSvg = (scale = 1) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0d4430"/>
      <stop offset="1" stop-color="#072b1d"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="196" fill="none" stroke="#ffffff" stroke-opacity=".08" stroke-width="2"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${shirt}</g>
</svg>`;

const faviconSvg = baseSvg(1);

fs.writeFileSync(path.join(outDir, 'icon.svg'), faviconSvg);
fs.writeFileSync('frontend/public/favicon.svg', faviconSvg);

for (const size of [192, 512]) {
  await sharp(Buffer.from(baseSvg(1)))
    .resize(size, size)
    .png()
    .toFile(path.join(outDir, `icon-${size}.png`));
}
await sharp(Buffer.from(baseSvg(0.74)))
  .resize(512, 512)
  .png()
  .toFile(path.join(outDir, 'maskable-512.png'));
await sharp(Buffer.from(baseSvg(1)))
  .resize(180, 180)
  .png()
  .toFile(path.join(outDir, 'apple-touch-icon.png'));
await sharp(Buffer.from(baseSvg(1)))
  .resize(32, 32)
  .png()
  .toFile('frontend/public/favicon.png');

console.log('Icone KitVault generate in frontend/public/icons');
