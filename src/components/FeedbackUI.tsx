import React, { useEffect } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  tone: ToastTone;
  durationMs?: number;
}

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const TOAST_STYLES: Record<ToastTone, { container: string; icon: React.ReactNode }> = {
  success: {
    container: 'bg-paper-50 dark:bg-stone-900 border-emerald-300 dark:border-emerald-700/80 text-stone-900 dark:text-stone-100',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />,
  },
  error: {
    container: 'bg-paper-50 dark:bg-stone-900 border-rose-300 dark:border-rose-700/80 text-stone-900 dark:text-stone-100',
    icon: <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />,
  },
  warning: {
    container: 'bg-paper-50 dark:bg-stone-900 border-amber-300 dark:border-amber-700/80 text-stone-900 dark:text-stone-100',
    icon: <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />,
  },
  info: {
    container: 'bg-paper-50 dark:bg-stone-900 border-sky-300 dark:border-sky-700/80 text-stone-900 dark:text-stone-100',
    icon: <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />,
  },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-4 right-4 z-[80] flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-xl border shadow-lg dark:shadow-2xl backdrop-blur-sm text-xs transition-all ${style.container}`}
          >
            {style.icon}
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="font-bold text-stone-900 dark:text-stone-100 leading-tight mb-0.5">
                  {toast.title}
                </p>
              )}
              <p className="text-stone-700 dark:text-stone-300 leading-relaxed break-words">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded-md text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'default',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isDanger = tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-stone-950/50 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-md bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-2xl shadow-2xl overflow-hidden text-stone-900 dark:text-stone-100">
        <div className="px-5 py-4 border-b border-paper-300 dark:border-stone-800 flex items-start gap-3 bg-paper-100/70 dark:bg-stone-850/60">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
              isDanger
                ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                : 'bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
            }`}
          >
            {isDanger ? <AlertTriangle className="w-4.5 h-4.5" /> : <Info className="w-4.5 h-4.5" />}
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 id="confirm-dialog-title" className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {title}
            </h3>
            <p id="confirm-dialog-message" className="text-xs text-stone-600 dark:text-stone-400 mt-1 leading-relaxed">
              {message}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="p-1 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 rounded-lg hover:bg-paper-200 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-3.5 flex items-center justify-end gap-2 bg-paper-50 dark:bg-stone-900">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-800 hover:bg-paper-200/70 dark:hover:bg-stone-750 border border-paper-300 dark:border-stone-700 transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            autoFocus
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm transition-colors ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/20'
                : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
