import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  Check,
  RefreshCw,
  SwitchCamera,
  Upload,
  X,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { compressImage, formatBytes } from '../services/imageCompressionService';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (result: { dataUrl: string; thumbnailUrl: string; sizeBytes: number }) => void;
  title?: string;
  subtitle?: string;
  guideMode?: 'receipt' | 'photo';
  theme: 'dark' | 'light';
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title = 'Capture Photo',
  subtitle = 'Position the subject in frame and tap the shutter button',
  guideMode = 'receipt',
  theme: _theme,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedPreview, setCapturedPreview] = useState<{
    dataUrl: string;
    thumbnailUrl: string;
    sizeBytes: number;
    width: number;
    height: number;
  } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Direct camera streaming is not supported by your browser. Use the file or device camera picker below.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (err: unknown) {
      console.warn('Camera stream request failed:', err);
      const isDenied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      if (isDenied) {
        setCameraError('Camera permission was denied. You can enable camera access in your browser or select a photo below.');
      } else {
        setCameraError('Could not start live camera feed. You can still upload or take a photo using the device camera button below.');
      }
    }
  }, [facingMode, stopStream]);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedPreview(null);
      setCameraError(null);
      return;
    }

    void startCamera();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      stopStream();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, startCamera, stopStream, onClose]);

  if (!isOpen) return null;

  const handleTakeShutter = async () => {
    const video = videoRef.current;
    if (!video || !cameraActive) return;

    setIsProcessing(true);
    try {
      const w = video.videoWidth || 1280;
      const h = video.videoHeight || 720;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas rendering unavailable.');

      ctx.drawImage(video, 0, 0, w, h);
      const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);

      const compressed = await compressImage(rawDataUrl, {
        maxWidth: guideMode === 'receipt' ? 1200 : 1600,
        maxHeight: guideMode === 'receipt' ? 1600 : 1200,
        quality: 0.84,
      });

      setCapturedPreview(compressed);
      stopStream();
    } catch (err) {
      console.error('Failed to capture frame:', err);
      setCameraError('Failed to capture snapshot from camera.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSwitchCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleRetake = () => {
    setCapturedPreview(null);
    void startCamera();
  };

  const handleConfirm = () => {
    if (!capturedPreview) return;
    onCapture({
      dataUrl: capturedPreview.dataUrl,
      thumbnailUrl: capturedPreview.thumbnailUrl,
      sizeBytes: capturedPreview.sizeBytes,
    });
    onClose();
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setCameraError(null);
    try {
      const compressed = await compressImage(file, {
        maxWidth: guideMode === 'receipt' ? 1200 : 1600,
        maxHeight: guideMode === 'receipt' ? 1600 : 1200,
        quality: 0.84,
      });
      setCapturedPreview(compressed);
      stopStream();
    } catch (err) {
      console.error('File compression failed:', err);
      setCameraError('Unable to process the selected image file.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-stone-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-paper-200 dark:border-stone-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="camera-modal-title" className="text-sm font-bold truncate">
                {title}
              </h2>
              <p className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-paper-200/70 dark:text-stone-400 dark:hover:text-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Viewfinder / Preview Body */}
        <div className="relative flex-1 bg-black min-h-[320px] sm:min-h-[380px] max-h-[500px] flex items-center justify-center overflow-hidden">
          {capturedPreview ? (
            /* Snapshot Review State */
            <div className="relative w-full h-full flex items-center justify-center bg-stone-950">
              <img
                src={capturedPreview.dataUrl}
                alt="Captured preview"
                className="max-h-[460px] max-w-full object-contain"
              />
              <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-sm text-white px-2.5 py-1 rounded-md text-[11px] font-mono tabular-nums border border-white/10">
                {capturedPreview.width}×{capturedPreview.height} · {formatBytes(capturedPreview.sizeBytes)}
              </div>
            </div>
          ) : cameraActive ? (
            /* Live Camera Feed State */
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />

              {/* Composition Guide Box */}
              <div
                className={`pointer-events-none absolute inset-6 sm:inset-10 border border-white/40 rounded-xl transition-all ${
                  guideMode === 'receipt'
                    ? 'max-w-xs mx-auto border-dashed shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]'
                    : 'shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]'
                }`}
              >
                <div className="absolute top-2 left-2 text-[10px] uppercase font-mono tracking-wider text-white/80 bg-black/60 px-1.5 py-0.5 rounded">
                  {guideMode === 'receipt' ? 'Receipt Alignment' : 'Work Area Frame'}
                </div>
              </div>

              {/* Camera Switch Button */}
              <button
                type="button"
                onClick={handleSwitchCamera}
                title="Switch front/back camera"
                className="absolute top-3 right-3 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/20 backdrop-blur-xs transition-colors"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* Camera Unavailable / Error State */
            <div className="p-6 text-center text-stone-200 max-w-md space-y-3">
              <div className="w-12 h-12 rounded-xl bg-stone-900 border border-stone-800 flex items-center justify-center mx-auto text-amber-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                {cameraError || 'Camera stream is currently inactive.'}
              </p>
              <div className="pt-2 flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Choose Photo or Native Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-700 text-xs font-medium transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Camera</span>
                </button>
              </div>
            </div>
          )}

          {isProcessing && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center text-white text-xs font-medium gap-2 z-20">
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Optimizing image resolution…</span>
            </div>
          )}
        </div>

        {/* Action Controls Footer */}
        <div className="px-5 py-4 border-t border-paper-200 dark:border-stone-800 flex items-center justify-between gap-3 bg-paper-100/60 dark:bg-stone-950/50">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFilePicked}
            className="hidden"
          />

          {capturedPreview ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs font-medium hover:bg-paper-200/70 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>Attach Photo</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs font-medium hover:bg-paper-200/70 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" />
                <span>Upload File</span>
              </button>

              <div className="flex items-center justify-center flex-1">
                <button
                  type="button"
                  onClick={handleTakeShutter}
                  disabled={!cameraActive || isProcessing}
                  title="Take photo"
                  aria-label="Take photo"
                  className="w-14 h-14 rounded-full border-4 border-white/80 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white flex items-center justify-center shadow-lg transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Camera className="w-6 h-6" />
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
