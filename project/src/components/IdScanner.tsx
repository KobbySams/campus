import { useEffect, useRef, useState } from 'react';
import { ScanLine, Loader2, X, RotateCw, Camera } from 'lucide-react';

export interface ScannedId {
  studentId: string;
  fullName: string;
  department: string | null;
}

interface Props {
  onScanComplete: (result: ScannedId) => void;
  onCancel: () => void;
}

type FlatScan = {
  data?: string;
  rawValue?: string;
};

function parseIdPayload(raw: string): ScannedId | null {
  const value = raw.trim();
  if (!value) return null;

  const labeled = value.split(/\n|\||;/).reduce<Record<string, string>>((acc, part) => {
    const idx = part.indexOf(':');
    if (idx > 0) {
      const key = part.slice(0, idx).trim().toLowerCase();
      acc[key] = part.slice(idx + 1).trim();
    }
    return acc;
  }, {});

  const studentId = labeled['student id'] || labeled['id'] || labeled['studentid'] || '';
  const fullName = labeled['name'] || labeled['full name'] || labeled['fullname'] || '';
  const department = labeled['department'] || labeled['dept'] || null;

  if (studentId && fullName) {
    return { studentId, fullName, department: department || null };
  }

  const nameFromLines = value.split('\n').map((l) => l.trim()).filter(Boolean);
  if (nameFromLines.length >= 2) {
    return { studentId: nameFromLines[0], fullName: nameFromLines[1], department: nameFromLines[2] ?? null };
  }

  return null;
}

type Phase = 'ask' | 'starting' | 'scanning' | 'error';

export default function IdScanner({ onScanComplete, onCancel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>('ask');
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<ScannedId | null>(null);
  const detectedRef = useRef<ScannedId | null>(null);

  useEffect(() => {
    if (phase !== 'scanning') return;
    let cancelled = false;
    let rafId = 0;
    let detector: { detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string; data?: string }[]> } | null = null;

    async function start() {
      try {
        const stream = streamRef.current ?? (await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        }));
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const DetectorCtor = (window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (s: HTMLVideoElement) => Promise<{ rawValue?: string; data?: string }[]> };
        }).BarcodeDetector;

        if (!DetectorCtor) {
          setError("This browser can't scan cards. Please enter your details manually instead.");
          setPhase('error');
          return;
        }

        detector = new DetectorCtor({
          formats: ['qr_code', 'code_128', 'code_39', 'pdf417', 'data_matrix'],
        });

        const tick = async () => {
          if (cancelled || !detector || !videoRef.current) return;
          if (detectedRef.current) {
            rafId = requestAnimationFrame(() => void tick());
            return;
          }
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              const code = codes[0] as FlatScan;
              const raw = code.rawValue ?? code.data ?? '';
              const parsed = parseIdPayload(raw);
              if (parsed) {
                detectedRef.current = parsed;
                setDetected(parsed);
                return;
              }
            }
          } catch {
            // frame not ready, keep scanning
          }
          rafId = requestAnimationFrame(() => void tick());
        };
        void tick();
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        setError(
          name === 'NotAllowedError'
            ? 'Camera access was blocked. Allow it in your browser settings, or type your details instead.'
            : 'Camera access was denied. You can still sign up by typing your details.'
        );
        setPhase('error');
      }
    }

    void start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [phase]);

  async function requestCamera() {
    setPhase('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      detectedRef.current = null;
      setPhase('scanning');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      setError(
        name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings, or type your details instead.'
          : 'Camera access was denied. You can still sign up by typing your details.'
      );
      setPhase('error');
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col">
      <div className="flex items-center justify-between px-4 pt-6 pb-4">
        <h2 className="text-base font-semibold text-neutral-100">Scan Student ID</h2>
        <button
          onClick={onCancel}
          className="p-2 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors"
          aria-label="Close scanner"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {phase === 'ask' && (
        <div className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
            <Camera className="w-7 h-7 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-neutral-100 mb-1.5">Allow camera access</h3>
            <p className="text-sm text-neutral-400 leading-relaxed max-w-xs">
              CampusChat needs your camera to read the QR code or barcode on your student ID card.
              Nothing is recorded or stored — the card is read live and the image is never saved.
            </p>
          </div>
          <div className="w-full max-w-xs space-y-2.5 pt-2">
            <button
              onClick={requestCamera}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-neutral-950 rounded-xl py-2.5 text-sm font-semibold transition-colors"
            >
              Allow camera
            </button>
            <button
              onClick={onCancel}
              className="w-full bg-neutral-800 hover:bg-neutral-700 text-neutral-100 rounded-xl py-2.5 text-sm font-medium transition-colors"
            >
              No thanks, I'll type it
            </button>
          </div>
        </div>
      )}

      {phase === 'starting' && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
          <p className="text-sm text-neutral-400">Starting camera…</p>
          <p className="text-xs text-neutral-600">If your browser asks for permission, choose Allow.</p>
        </div>
      )}

      {phase === 'scanning' && !error && (
        <div className="relative flex-1 overflow-hidden">
          <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" playsInline muted />
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="relative w-64 h-40 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] overflow-hidden">
              <div className="scanline absolute left-2 right-2 h-0.5 bg-emerald-400 rounded-full" />
            </div>
          </div>
          <p className="absolute bottom-8 left-0 right-0 text-center text-xs text-neutral-300 px-8">
            Hold your student ID card steady inside the frame
          </p>
        </div>
      )}

      {phase === 'error' && (
        <div className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-4">
          <ScanLine className="w-10 h-10 text-neutral-600" />
          <p className="text-sm text-neutral-300">{error}</p>
          <button
            onClick={onCancel}
            className="bg-neutral-800 hover:bg-neutral-700 text-neutral-100 rounded-xl px-5 py-2.5 text-sm font-medium transition-colors"
          >
            Enter details manually
          </button>
        </div>
      )}

      {detected && (
        <div className="bg-neutral-900 border-t border-neutral-800 p-6 rounded-t-3xl -mt-6">
          <div className="flex items-center gap-2 mb-4">
            <RotateCw className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-neutral-100">We found your card details</h3>
          </div>
          <dl className="space-y-2.5 mb-5">
            {[
              ['Full name', detected.fullName],
              ['Student ID', detected.studentId],
              ['Department', detected.department ?? 'Not specified'],
            ].map(([label, val]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-xs text-neutral-500">{label}</dt>
                <dd className="text-sm text-neutral-200 text-right">{val}</dd>
              </div>
            ))}
          </dl>
          <div className="flex gap-3">
            <button
              onClick={() => {
                setDetected(null);
                detectedRef.current = null;
                setPhase('scanning');
              }}
              className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 rounded-xl py-2.5 text-sm font-medium transition-colors"
            >
              Scan again
            </button>
            <button
              onClick={() => onScanComplete(detected)}
              className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 rounded-xl py-2.5 text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              Confirm
            </button>
          </div>
          <p className="text-[11px] text-neutral-600 text-center mt-3">
            Check these match your card before confirming.
          </p>
        </div>
      )}

      {phase === 'scanning' && !detected && (
        <div className="absolute top-0 left-0 right-0 flex justify-center pt-20 pointer-events-none">
          <div className="flex items-center gap-2 bg-black/60 rounded-full px-4 py-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
            <span className="text-xs text-neutral-300">Looking for your card…</span>
          </div>
        </div>
      )}
    </div>
  );
}
