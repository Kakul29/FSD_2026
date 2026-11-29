import { BarcodeDetector as ZXingBarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
// Bundle the ZXing-C++ WebAssembly binary with the app instead of fetching it from a CDN at runtime
import zxingWasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? zxingWasmUrl : prefix + path),
  },
});

// Retail product barcodes
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const;

interface Detector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string; format: string }>>;
}

let detectorPromise: Promise<{ detector: Detector; engine: 'native' | 'zxing' }> | null = null;

/**
 * Chrome's built-in BarcodeDetector (Android, macOS, ChromeOS) is fastest where it exists.
 * Everywhere else (incl. Chrome on Windows) use ZXing-C++ compiled to WebAssembly, which reads
 * blurry / low-resolution 1-D barcodes far better than JavaScript decoders.
 */
export function getBarcodeDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const Native = (globalThis as any).BarcodeDetector;
      if (Native?.getSupportedFormats) {
        try {
          const supported: string[] = await Native.getSupportedFormats();
          if (supported.includes('ean_13')) {
            return { detector: new Native({ formats: FORMATS.filter((f) => supported.includes(f)) }) as Detector, engine: 'native' as const };
          }
        } catch {
          // fall through to ZXing
        }
      }
      return { detector: new ZXingBarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector, engine: 'zxing' as const };
    })();
  }
  return detectorPromise;
}

/** Validate the GS1 check digit of EAN-8 / UPC-A / EAN-13 / GTIN-14 codes */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code)) return false;
  if (![8, 12, 13, 14].includes(code.length)) return code.length >= 6 && code.length <= 14; // UPC-E / short codes
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

async function detectIn(source: ImageBitmapSource): Promise<string | null> {
  const { detector } = await getBarcodeDetector();
  const results = await detector.detect(source);
  for (const r of results) {
    const code = r.rawValue?.trim();
    if (code && isValidGtin(code)) return code;
  }
  return null;
}

/**
 * Scan one video frame: the full frame first, then an enlarged centre crop
 * (helps when the barcode is small because it's held far enough back to be in focus).
 */
export async function scanVideoFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement, attempt: number): Promise<string | null> {
  if (video.readyState < 2 || !video.videoWidth) return null;
  if (attempt % 2 === 0) return detectIn(video);

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const cw = Math.round(vw * 0.6);
  const ch = Math.round(vh * 0.6);
  const scale = Math.min(2, 1600 / cw);
  canvas.width = Math.round(cw * scale);
  canvas.height = Math.round(ch * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
  return detectIn(canvas);
}

/** Scan a photo file; retries on a downscaled copy (very large phone photos can defeat the detector) */
export async function scanImageFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const direct = await detectIn(bitmap);
    if (direct) return direct;
    for (const maxSide of [2000, 1200]) {
      const scale = maxSide / Math.max(bitmap.width, bitmap.height);
      if (scale >= 1) continue;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const code = await detectIn(canvas);
      if (code) return code;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
