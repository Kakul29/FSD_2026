import React, { useEffect, useRef, useState } from 'react';
import { X, Camera, RefreshCw, AlertCircle, Barcode, ArrowRight, ImageUp, PackagePlus, Loader2, Lightbulb } from 'lucide-react';
import { getBarcodeDetector, scanImageFile, scanVideoFrame } from '../lib/barcodeScanner';

interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (barcode: string) => void;
  onAddProduct: (barcode?: string) => void;
}

// Real barcodes that exist on Open Food Facts, for trying the app without a product in hand
const SAMPLE_BARCODES = [
  { barcode: '8901491503020', name: "India's Magic Masala Chips", brand: "Lay's" },
  { barcode: '8901063012868', name: 'Milk Bikis Biscuits', brand: 'Britannia' },
  { barcode: '8901063093522', name: 'Good Day Cashew Cookies', brand: 'Britannia' },
  { barcode: '3017620422003', name: 'Nutella Hazelnut Spread', brand: 'Ferrero' },
  { barcode: '5449000000996', name: 'Coca-Cola Original Taste', brand: 'Coca-Cola' },
];

const HINT_AFTER_MS = 7000;
const FRAME_INTERVAL_MS = 90;

export const ScannerModal: React.FC<ScannerModalProps> = ({ isOpen, onClose, onScanSuccess, onAddProduct }) => {
  const [manualBarcode, setManualBarcode] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [isDecodingPhoto, setIsDecodingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraIndex, setCameraIndex] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const runIdRef = useRef(0); // bumping this cancels the running scan loop
  const handledRef = useRef(false);
  const hintTimerRef = useRef<number | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = () => {
    runIdRef.current++;
    window.clearTimeout(hintTimerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsScanning(false);
    setShowHint(false);
  };

  const finish = (code: string) => {
    if (handledRef.current) return;
    handledRef.current = true;
    stopCamera();
    if (navigator.vibrate) navigator.vibrate(80);
    onScanSuccess(code);
  };

  const scanLoop = async (runId: number) => {
    if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
    let attempt = 0;
    while (runIdRef.current === runId) {
      const started = performance.now();
      try {
        const code = videoRef.current ? await scanVideoFrame(videoRef.current, canvasRef.current, attempt++) : null;
        if (code && runIdRef.current === runId) return finish(code);
      } catch (err) {
        console.warn('[Scanner] frame decode error', err);
      }
      const wait = Math.max(0, FRAME_INTERVAL_MS - (performance.now() - started));
      await new Promise((r) => setTimeout(r, wait));
    }
  };

  const startCamera = async (deviceId?: string) => {
    stopCamera();
    const runId = runIdRef.current;
    setCameraError(null);
    setIsStarting(true);
    try {
      // Load the decoder in parallel with the camera permission prompt
      const detectorReady = getBarcodeDetector();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (runIdRef.current !== runId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      // Continuous autofocus where the camera supports it (phones, some webcams)
      track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] }).catch(() => {});

      const settings = track.getSettings();
      // Mirror front-facing / laptop webcams so moving the pack left moves it left on screen
      setMirrored(settings.facingMode !== 'environment');

      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      const { engine } = await detectorReady;
      console.info(`[Scanner] ${settings.width}x${settings.height} camera, decoder: ${engine}`);

      setIsScanning(true);
      hintTimerRef.current = window.setTimeout(() => setShowHint(true), HINT_AFTER_MS);
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => setCameras(devices.filter((d) => d.kind === 'videoinput')))
        .catch(() => {});
      scanLoop(runId);
    } catch (err: any) {
      const name = err?.name || '';
      setCameraError(
        name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in your browser settings (camera icon in the address bar), or use "Scan from photo" below.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'No camera was found on this device. Use "Scan from photo" or type the barcode below.'
          : name === 'NotReadableError'
          ? 'The camera is being used by another app (e.g. Zoom, Teams or the Camera app). Close it and try again.'
          : 'Could not start the camera. Use "Scan from photo" or type the barcode below.'
      );
    } finally {
      setIsStarting(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    handledRef.current = false;
    setPhotoError(null);
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live camera scanning needs a secure (https) connection. Open the app via its https link or on localhost — or use "Scan from photo" below, which works everywhere.'
      );
      return;
    }
    startCamera();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const switchCamera = async () => {
    if (cameras.length <= 1) return;
    const currentId = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
    const current = cameraIndex ?? Math.max(0, cameras.findIndex((c) => c.deviceId === currentId));
    const next = (current + 1) % cameras.length;
    setCameraIndex(next);
    await startCamera(cameras[next].deviceId);
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    setIsDecodingPhoto(true);
    stopCamera();
    try {
      const code = await scanImageFile(file);
      if (code) return finish(code);
      setPhotoError('No barcode found in that photo. Take a sharp, well-lit close-up where the barcode fills most of the frame, and try again.');
    } catch {
      setPhotoError('That file could not be read as an image. Try a JPEG or PNG photo.');
    } finally {
      setIsDecodingPhoto(false);
    }
    if (!handledRef.current && window.isSecureContext) startCamera();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualBarcode.replace(/\s+/g, '');
    if (code) finish(code);
  };

  const close = () => {
    stopCamera();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-xs">
      <div className="relative w-full max-w-xl bg-[#FBF9F5] rounded-2xl border border-stone-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-white">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-800" />
            <h2 className="font-display font-bold text-lg text-stone-900">Scan Product Barcode</h2>
          </div>
          <button onClick={close} className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5">
          {/* Camera viewport */}
          <div className="relative rounded-xl overflow-hidden bg-stone-900 aspect-4/3 border border-stone-300">
            <video
              ref={videoRef}
              muted
              playsInline
              className="absolute inset-0 w-full h-full object-cover"
              style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
            />

            {isScanning && (
              <>
                {/* Guide frame — decoding uses the whole picture, this just shows where to aim */}
                <div className="absolute inset-x-[12%] top-[28%] bottom-[28%] rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.25)] pointer-events-none">
                  <div className="absolute left-2 right-2 top-1/2 h-0.5 bg-emerald-400/90 animate-pulse" />
                </div>
                <p className="absolute top-2 left-0 right-0 text-center text-[11px] text-white/90 pointer-events-none drop-shadow">
                  Hold the barcode 20–30 cm from the camera so it's sharp
                </p>
              </>
            )}

            {isScanning && showHint && (
              <div className="absolute bottom-2 left-2 right-2 p-2.5 rounded-lg bg-stone-900/85 text-white text-[11px] space-y-1 pointer-events-none">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-300" /> Not picking it up yet?
                </p>
                <p>• Move the pack further back until the bars look crisp (laptop cameras can't focus up close)</p>
                <p>• Tilt it slightly to avoid glare on shiny packets, and use good light</p>
                <p>• Or take a close-up photo with your phone and use "Scan from photo"</p>
              </div>
            )}

            {isScanning && cameras.length > 1 && (
              <button
                onClick={switchCamera}
                className="absolute top-3 right-3 bg-stone-900/75 hover:bg-stone-900 text-white p-2 rounded-full backdrop-blur-xs transition-colors z-10"
                title="Switch camera"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            {(cameraError || isDecodingPhoto || isStarting) && (
              <div className="absolute inset-0 bg-stone-900/90 text-stone-100 flex flex-col items-center justify-center p-6 text-center space-y-2">
                {isDecodingPhoto || isStarting ? (
                  <>
                    <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
                    <p className="text-sm font-medium">{isDecodingPhoto ? 'Reading barcode from photo…' : 'Starting camera…'}</p>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-8 h-8 text-amber-400 mb-1" />
                    <p className="text-sm font-medium">{cameraError}</p>
                    {window.isSecureContext && (
                      <button onClick={() => startCamera()} className="mt-2 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold">
                        Try again
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Scan from photo */}
          <div className="space-y-1.5">
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhoto} />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isDecodingPhoto}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-sm font-semibold text-stone-800 transition-colors disabled:opacity-50"
            >
              <ImageUp className="w-4 h-4 text-emerald-800" />
              Scan from photo
            </button>
            {photoError && <p className="text-xs text-rose-700">{photoError}</p>}
          </div>

          {/* Manual entry */}
          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="block text-xs font-semibold text-stone-700 tracking-wide uppercase">Or type the barcode digits</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualBarcode}
                  onChange={(e) => setManualBarcode(e.target.value)}
                  placeholder="e.g. 8901491503020"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 text-stone-900 placeholder:text-stone-400"
                />
              </div>
              <button
                type="submit"
                disabled={!manualBarcode.trim()}
                className="px-4 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Look Up</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          {/* Add product */}
          <button
            onClick={() => {
              stopCamera();
              onAddProduct(manualBarcode.replace(/\s+/g, '') || undefined);
            }}
            className="w-full flex items-center justify-between gap-3 p-3 rounded-lg border border-dashed border-emerald-700/40 bg-emerald-50/50 hover:bg-emerald-50 text-left transition-colors"
          >
            <span className="flex items-center gap-2 text-xs text-emerald-950">
              <PackagePlus className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>
                <span className="font-semibold">Product not in the app?</span> Add it and we'll find its ingredients and score it.
              </span>
            </span>
            <ArrowRight className="w-4 h-4 text-emerald-800 shrink-0" />
          </button>

          {/* Samples */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span className="font-semibold text-stone-700 uppercase tracking-wide">Try a real product</span>
              <span>Live data from Open Food Facts</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SAMPLE_BARCODES.map((item) => (
                <button
                  key={item.barcode}
                  onClick={() => finish(item.barcode)}
                  className="p-2.5 rounded-lg border border-stone-200 bg-white hover:border-emerald-600 hover:bg-emerald-50/40 text-left transition-all group"
                >
                  <p className="text-xs font-semibold text-stone-900 group-hover:text-emerald-900 line-clamp-1">{item.name}</p>
                  <div className="flex items-center justify-between mt-1 text-[11px] text-stone-500">
                    <span>{item.brand}</span>
                    <span className="font-mono text-stone-400 tabular-nums">{item.barcode}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
