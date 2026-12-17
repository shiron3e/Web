import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ['az'],
  outputFileTracingIncludes: {
    '/api/workspace': ['./node_modules/az/dicts/**/*'],
    '/api/reader/*': [
      './node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
      './node_modules/pdfjs-dist/{cmaps,standard_fonts,iccs,wasm}/*',
      './node_modules/tesseract.js/dist/worker.min.js*',
      './node_modules/tesseract.js-core/tesseract-core-*lstm.wasm.js',
    ],
  },
};

export default nextConfig;
