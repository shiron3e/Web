import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Only serve the decoder assets from our locked npm packages. Documents are
// read in the browser; this route never accepts files or document URLs.
const assets: [RegExp, string][] = [
  [/^pdf\.worker\.min\.mjs$/, 'pdfjs-dist/legacy/build'],
  [/^worker\.min\.js(?:\.LICENSE\.txt)?$/, 'tesseract.js/dist'],
  [/^tesseract-core-(?:(?:relaxedsimd|simd)-)?lstm\.wasm\.js$/, 'tesseract.js-core'],
  [/^[\w-]+\.bcmap$/, 'pdfjs-dist/cmaps'],
  [/^[\w-]+\.(?:pfb|ttf)$/, 'pdfjs-dist/standard_fonts'],
  [/^[\w-]+\.icc$/, 'pdfjs-dist/iccs'],
  [/^(?:jbig2|openjpeg|qcms_bg)(?:\.wasm|_nowasm_fallback\.js)$/, 'pdfjs-dist/wasm'],
];

export async function GET(_request: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params;
  const folder = assets.find(([name]) => name.test(file))?.[1];
  if (!folder) return new Response(null, { status: 404 });
  const type = file.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(file) ? 'text/javascript' : 'application/octet-stream';
  try {
    const data = await readFile(join(process.cwd(), 'node_modules', folder, file));
    return new Response(new Uint8Array(data), { headers: {
      'Content-Type': type, 'Cache-Control': 'public, max-age=3600, must-revalidate',
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
    } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
