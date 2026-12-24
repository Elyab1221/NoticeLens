import { mkdir, copyFile, cp, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { gunzipSync } from 'node:zlib'
const out = 'public/engine/'
await mkdir(out, { recursive: true })
const copy = (from, to) => copyFile('node_modules/' + from, out + to)
await Promise.all([
  copy('pdfjs-dist/build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'),
  copy('pdfjs-dist/LICENSE', 'pdf-LICENSE.txt'),
  copy('tesseract.js/LICENSE.md', 'ocr-LICENSE.txt'),
  copy('tesseract.js-core/LICENSE', 'core-LICENSE.txt'),
  copy('@fontsource/fraunces/LICENSE', 'fraunces-LICENSE.txt'),
  copy('@fontsource-variable/inter/LICENSE', 'inter-LICENSE.txt'),
  copy('@fontsource-variable/noto-sans-ethiopic/LICENSE', 'noto-ethiopic-LICENSE.txt'),
  copy('tesseract.js/dist/worker.min.js', 'ocr.js'),
  ...['', '-simd', '-relaxedsimd']
    .map((s) => 'tesseract-core' + s + '-lstm.wasm.js')
    .map((f) => copy('tesseract.js-core/' + f, f)),
  ...['eng', 'amh'].map(async (l) =>
    writeFile(
      out + l + '.traineddata',
      gunzipSync(
        await readFile(
          'node_modules/@tesseract.js-data/' + l + '/4.0.0_best_int/' + l + '.traineddata.gz',
        ),
      ),
    ),
  ),
  ...['wasm', 'standard_fonts', 'cmaps'].map((f) =>
    cp('node_modules/pdfjs-dist/' + f, out + f, { recursive: true }),
  ),
])
const mark = await readFile('public/mark.svg', 'utf8')
for (const s of [180, 192, 512]) {
  const svg =
    '<svg width="' +
    s +
    '" height="' +
    s +
    '" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#faf9f2"/>' +
    mark.replace('<svg ', '<svg x="12" y="12" width="40" height="40" ') +
    '</svg>'
  await sharp(Buffer.from(svg))
    .png()
    .toFile('public/' + (s === 180 ? 'apple-touch-icon' : 'icon-' + s) + '.png')
}
// Reserve the static worker path before Next collects public files.
await writeFile(
  'public/sw.js',
  '/* Development build. Offline shell is generated in production. */',
)
