import React, { useEffect, useState } from 'react';
import {
  Download,
  Receipt,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../services/imageCompressionService';

interface ReceiptViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl?: string | null;
  title: string;
  subtitle?: string;
  metaBadge?: string;
  onDelete?: () => void;
  downloadFilename?: string;
}

export const ReceiptViewerModal: React.FC<ReceiptViewerModalProps> = ({
  isOpen,
  onClose,
  imageUrl,
  title,
  subtitle,
  metaBadge,
  onDelete,
  downloadFilename = 'receipt-documentation.jpg',
}) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setZoom(1);
      setRotation(0);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !imageUrl) return null;

  const handleZoomIn = () => setZoom((z) => Math.min(3, z + 0.25));
  const handleZoomOut = () => setZoom((z) => Math.max(0.5, z - 0.25));
  const handleRotate = () => setRotation((r) => (r + 90) % 360);
  const handleReset = () => {
    setZoom(1);
    setRotation(0);
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = downloadFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const estimatedBytes = Math.round(((imageUrl.length - imageUrl.indexOf(',')) * 3) / 4);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-stone-950/90 backdrop-blur-sm text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-white/10 bg-black/40">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate text-stone-100">{title}</h2>
            <p className="text-[11px] text-stone-400 truncate flex items-center gap-2">
              {subtitle && <span>{subtitle}</span>}
              {metaBadge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{metaBadge}</span>
                </>
              )}
              {estimatedBytes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatBytes(estimatedBytes)}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Viewport Control Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom in"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-200 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom out"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-200 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRotate}
            title="Rotate 90 degrees"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-200 transition-colors"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset view"
            className="hidden sm:inline-flex p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-200 transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download image"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete();
                onClose();
              }}
              title="Remove attachment"
              className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-stone-300 hover:text-white transition-colors ml-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        className="flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center cursor-grab active:cursor-grabbing"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          style={{
            transform: `scale(${zoom}) rotate(${rotation}deg)`,
            transition: 'transform 0.15s ease-out',
          }}
          className="max-h-[85vh] max-w-full flex items-center justify-center shadow-2xl rounded-lg overflow-hidden bg-stone-900 border border-white/10"
        >
          <img
            src={imageUrl}
            alt={title}
            className="max-h-[82vh] max-w-full object-contain"
          />
        </div>
      </div>

      {/* Zoom Scale Pill / Hint Footer */}
      <div className="py-2 px-4 text-center text-[11px] text-stone-400 border-t border-white/10 bg-black/40 flex items-center justify-between">
        <span>Click outside or press Escape to close</span>
        <span className="font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
      </div>
    </div>
  );
};
