import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Calendar,
  Check,
  Download,
  Eye,
  Filter,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Project, ProjectWorkPhoto, parseIsoDateUtc, toLocalIsoDate } from '../types/project';
import { CameraCaptureModal } from './CameraCaptureModal';
import { ReceiptViewerModal } from './ReceiptViewerModal';
import { compressImage, formatBytes } from '../services/imageCompressionService';
import { OllamaConfig, analyzeWorkPhotoWithOllama } from '../services/ollamaService';
import { ToastTone } from './FeedbackUI';

interface WorkPhotosGalleryProps {
  project: Project;
  theme: 'dark' | 'light';
  onUpdateWorkPhotos: (photos: ProjectWorkPhoto[]) => void;
  ollamaConfig?: OllamaConfig;
  onOpenOllamaSettings?: () => void;
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

const DEFAULT_STAGES = [
  'Site Prep & Demolition',
  'Foundation & Footings',
  'Framing & Structure',
  'Roofing & Enclosure',
  'Plumbing & Drainage',
  'Electrical & Solar',
  'Insulation & Drywall',
  'Finishes & Painting',
  'Landscaping & Grounds',
  'Inspection & Handover',
  'Maintenance & Repairs',
  'Other',
];

function formatDisplayDate(iso: string): string {
  try {
    const dt = parseIsoDateUtc(iso);
    return dt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return iso;
  }
}

export const WorkPhotosGallery: React.FC<WorkPhotosGalleryProps> = ({
  project,
  theme,
  onUpdateWorkPhotos,
  ollamaConfig,
  onOpenOllamaSettings,
  onNotify,
}) => {
  const photos = project.workPhotos || [];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Filter & Search State
  const [selectedStage, setSelectedStage] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [includeExpensePhotos, setIncludeExpensePhotos] = useState<boolean>(true);

  // Camera modal state
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  // Viewer lightbox modal state
  const [activeViewerPhoto, setActiveViewerPhoto] = useState<ProjectWorkPhoto | null>(null);

  // Edit / Add photo metadata modal state
  const [editingPhoto, setEditingPhoto] = useState<ProjectWorkPhoto | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCaption, setEditCaption] = useState('');
  const [editStage, setEditStage] = useState('');
  const [editDate, setEditDate] = useState('');

  // Delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Upload & Vision AI status indicator
  const [isProcessingUpload, setIsProcessingUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [analyzingPhotoId, setAnalyzingPhotoId] = useState<string | null>(null);

  // Synthesize expense work photos into the view if user requested
  const allMergedPhotos = useMemo(() => {
    const list: ProjectWorkPhoto[] = [...photos];

    if (includeExpensePhotos && project.expenses) {
      for (const exp of project.expenses) {
        if (exp.workPhotoUrl) {
          // Avoid duplicate IDs if already present
          const syntheticId = `exp-work-${exp.id}`;
          if (!list.some((p) => p.id === syntheticId || p.imageUrl === exp.workPhotoUrl)) {
            list.push({
              id: syntheticId,
              title: `${exp.title} (Material / Delivery)`,
              caption: exp.vendor ? `Purchased from ${exp.vendor}` : exp.notes,
              date: exp.date,
              imageUrl: exp.workPhotoUrl,
              thumbnailUrl: exp.workPhotoThumbUrl || exp.workPhotoUrl,
              stageOrPhase: exp.category || 'Materials',
              expenseId: exp.id,
              source: 'upload',
            });
          }
        }
      }
    }

    return list;
  }, [photos, includeExpensePhotos, project.expenses]);

  // Filtered & sorted photos
  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMergedPhotos
      .filter((photo) => {
        if (selectedStage !== 'all' && (photo.stageOrPhase || 'Other') !== selectedStage) {
          return false;
        }
        if (q) {
          const matchTitle = photo.title.toLowerCase().includes(q);
          const matchCaption = (photo.caption || '').toLowerCase().includes(q);
          const matchStage = (photo.stageOrPhase || '').toLowerCase().includes(q);
          if (!matchTitle && !matchCaption && !matchStage) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortOrder === 'oldest') {
          return a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || '');
        }
        return b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [allMergedPhotos, selectedStage, searchQuery, sortOrder]);

  // Stage list for filtering
  const availableStages = useMemo(() => {
    const set = new Set<string>();
    for (const p of allMergedPhotos) {
      if (p.stageOrPhase?.trim()) set.add(p.stageOrPhase.trim());
    }
    return Array.from(set).sort();
  }, [allMergedPhotos]);

  // Handle multiple file upload
  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsProcessingUpload(true);
    setUploadError(null);

    try {
      const newItems: ProjectWorkPhoto[] = [];
      const today = toLocalIsoDate();

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file.type.startsWith('image/')) continue;

        const compressed = await compressImage(file, {
          maxWidth: 1400,
          maxHeight: 1400,
          quality: 0.82,
          generateThumbnail: true,
          thumbMaxWidth: 280,
          thumbMaxHeight: 280,
        });

        // Strip file extension for default title
        const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ');
        const cleanTitle = baseName.charAt(0).toUpperCase() + baseName.slice(1);

        newItems.push({
          id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: cleanTitle.slice(0, 100) || 'Work in Progress',
          date: today,
          imageUrl: compressed.dataUrl,
          thumbnailUrl: compressed.thumbnailUrl,
          stageOrPhase: DEFAULT_STAGES[2], // 'Framing & Structure' default
          source: 'upload',
          sizeBytes: compressed.sizeBytes,
          createdAt: new Date().toISOString(),
        });
      }

      if (newItems.length > 0) {
        onUpdateWorkPhotos([...newItems, ...photos]);
      }
    } catch (err) {
      console.error('Failed to process photos:', err);
      setUploadError('Failed to process one or more images. Please check format and try again.');
    } finally {
      setIsProcessingUpload(false);
    }
  };

  // Handle camera capture
  const handleCameraCapture = (result: {
    dataUrl: string;
    thumbnailUrl: string;
    sizeBytes: number;
  }) => {
    const newPhoto: ProjectWorkPhoto = {
      id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: `Site Photo ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      date: toLocalIsoDate(),
      imageUrl: result.dataUrl,
      thumbnailUrl: result.thumbnailUrl,
      stageOrPhase: DEFAULT_STAGES[2],
      source: 'camera',
      sizeBytes: result.sizeBytes,
      createdAt: new Date().toISOString(),
    };

    onUpdateWorkPhotos([newPhoto, ...photos]);
    setIsCameraOpen(false);
  };

  // Open edit modal
  const openEditModal = (photo: ProjectWorkPhoto) => {
    setEditingPhoto(photo);
    setEditTitle(photo.title);
    setEditCaption(photo.caption || '');
    setEditStage(photo.stageOrPhase || DEFAULT_STAGES[0]);
    setEditDate(photo.date);
  };

  const handleAnalyzePhotoVision = async (photo: ProjectWorkPhoto, fillModalOnly = false) => {
    if (!ollamaConfig?.endpoint || !ollamaConfig?.selectedModel) {
      onNotify?.('Configure Local Ollama endpoint & a vision model in Settings to describe site photos.', 'info', 'Ollama Vision');
      onOpenOllamaSettings?.();
      return;
    }
    setAnalyzingPhotoId(photo.id);
    setUploadError(null);
    try {
      const result = await analyzeWorkPhotoWithOllama({
        endpoint: ollamaConfig.endpoint,
        model: ollamaConfig.selectedModel,
        imageDataUrl: photo.imageUrl,
        projectName: project.name,
        availableStages: DEFAULT_STAGES,
      });
      if (fillModalOnly) {
        if (result.title) setEditTitle(result.title);
        if (result.stageOrPhase) setEditStage(result.stageOrPhase);
        if (result.caption) setEditCaption(result.caption);
      } else {
        const updated = photos.map((p) =>
          p.id === photo.id
            ? {
                ...p,
                title: result.title || p.title,
                stageOrPhase: result.stageOrPhase || p.stageOrPhase,
                caption: result.caption || p.caption,
              }
            : p
        );
        onUpdateWorkPhotos(updated);
      }
      onNotify?.('Updated work photo title, stage, and caption from Ollama Vision.', 'success', 'Photo Described');
    } catch (err: any) {
      setUploadError(err?.message || 'Ollama Vision could not analyze this photo. Check that your model supports images.');
    } finally {
      setAnalyzingPhotoId(null);
    }
  };

  // Save edit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhoto) return;

    // Check if this is an expense photo
    if (editingPhoto.id.startsWith('exp-work-')) {
      // Just close modal since it's driven by expenses
      setEditingPhoto(null);
      return;
    }

    const updated = photos.map((p) => {
      if (p.id === editingPhoto.id) {
        return {
          ...p,
          title: editTitle.trim() || 'Work Photo',
          caption: editCaption.trim() || undefined,
          stageOrPhase: editStage,
          date: editDate || p.date,
        };
      }
      return p;
    });

    onUpdateWorkPhotos(updated);
    setEditingPhoto(null);
  };

  // Delete photo
  const handleDeletePhoto = (photoId: string) => {
    if (photoId.startsWith('exp-work-')) {
      // Synthetic photo linked to expense
      setConfirmDeleteId(null);
      return;
    }
    const next = photos.filter((p) => p.id !== photoId);
    onUpdateWorkPhotos(next);
    setConfirmDeleteId(null);
    if (activeViewerPhoto?.id === photoId) {
      setActiveViewerPhoto(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION HEADER & PRIMARY ACTIONS */}
      <section
        aria-label="Work in Progress Documentation Header"
        className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Work-in-Progress Photos & Documentation</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5">
              Document site progress, material deliveries, and milestones. Images are compressed and stored locally in your project database.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessingUpload}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-700 transition-colors disabled:opacity-50 shadow-xs"
            >
              <Upload className="w-3.5 h-3.5 text-stone-500" />
              <span>{isProcessingUpload ? 'Optimizing…' : 'Upload Photos'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Take Photo</span>
            </button>
          </div>
        </div>

        {uploadError && (
          <div
            role="alert"
            className="rounded-lg px-3 py-2 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between"
          >
            <span>{uploadError}</span>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="p-1 hover:text-rose-950"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* STATS & QUICK FILTER BAR */}
        <div className="pt-3 border-t border-paper-200 dark:border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          {/* Search & Stage Filter */}
          <div className="flex items-center gap-2 flex-wrap flex-1">
            <div className="relative min-w-[160px] max-w-xs flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search photos & captions…"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter by project stage"
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <option value="all">All stages ({allMergedPhotos.length})</option>
              {availableStages.map((stage) => {
                const count = allMergedPhotos.filter((p) => p.stageOrPhase === stage).length;
                return (
                  <option key={stage} value={stage}>
                    {stage} ({count})
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Sort photos"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>

          {/* Toggle expense photos */}
          <label className="inline-flex items-center gap-2 text-[11px] text-stone-600 dark:text-stone-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeExpensePhotos}
              onChange={(e) => setIncludeExpensePhotos(e.target.checked)}
              className="accent-emerald-600 rounded"
            />
            <span>Include expense receipts & proofs</span>
          </label>
        </div>
      </section>

      {/* PHOTO GRID GALLERY */}
      {filteredPhotos.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredPhotos.map((photo) => {
            const isSynthetic = photo.id.startsWith('exp-work-');
            const isConfirmingDelete = confirmDeleteId === photo.id;

            return (
              <div
                key={photo.id}
                className="group relative bg-paper-50 dark:bg-stone-850/90 border border-paper-300 dark:border-stone-800 rounded-xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
              >
                {/* Image Container with Hover Overlay */}
                <div className="relative aspect-4/3 bg-paper-200 dark:bg-stone-900 overflow-hidden cursor-pointer">
                  <img
                    src={photo.thumbnailUrl || photo.imageUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    onClick={() => setActiveViewerPhoto(photo)}
                  />

                  {/* Gradient & Quick Controls on Hover */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2.5 pointer-events-none">
                    <div className="flex items-center justify-between gap-2 pointer-events-auto">
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-xs">
                        {photo.source === 'camera' ? 'Camera' : isSynthetic ? 'Expense Proof' : 'Upload'}
                      </span>

                      <div className="flex items-center gap-1">
                        {!isSynthetic && (
                          <button
                            type="button"
                            disabled={analyzingPhotoId === photo.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleAnalyzePhotoVision(photo, false);
                            }}
                            className="p-1 rounded-md bg-white/85 hover:bg-amber-400 text-amber-700 hover:text-stone-950 transition-colors disabled:opacity-50"
                            title="Describe & tag with Ollama Vision"
                          >
                            <Sparkles className={`w-3.5 h-3.5 ${analyzingPhotoId === photo.id ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                        {!isSynthetic && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(photo);
                            }}
                            className="p-1 rounded-md bg-white/80 hover:bg-white text-stone-800 transition-colors"
                            title="Edit details"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isSynthetic && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(photo.id);
                            }}
                            className="p-1 rounded-md bg-white/80 hover:bg-rose-600 hover:text-white text-stone-800 transition-colors"
                            title="Delete photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="pointer-events-auto">
                      <button
                        type="button"
                        onClick={() => setActiveViewerPhoto(photo)}
                        className="w-full py-1.5 rounded-lg bg-white/90 hover:bg-white text-stone-900 text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View High-Res</span>
                      </button>
                    </div>
                  </div>

                  {/* Stage Badge on Top Left */}
                  {photo.stageOrPhase && (
                    <div className="absolute top-2 left-2 pointer-events-none">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-paper-100/90 dark:bg-stone-900/90 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 shadow-xs backdrop-blur-xs">
                        {photo.stageOrPhase}
                      </span>
                    </div>
                  )}
                </div>

                {/* Details Footer */}
                <div className="p-3.5 flex-1 flex flex-col justify-between space-y-1.5 text-xs">
                  <div>
                    <h3 className="font-semibold text-stone-900 dark:text-stone-100 line-clamp-1" title={photo.title}>
                      {photo.title}
                    </h3>
                    {photo.caption && (
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 line-clamp-2 leading-relaxed" title={photo.caption}>
                        {photo.caption}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-paper-200 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-stone-400" />
                      <span>{formatDisplayDate(photo.date)}</span>
                    </span>
                    {photo.sizeBytes && (
                      <span>{formatBytes(photo.sizeBytes)}</span>
                    )}
                  </div>

                  {/* Inline Delete Confirmation */}
                  {isConfirmingDelete && (
                    <div className="pt-2 border-t border-rose-200 dark:border-rose-900/50 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-rose-700 dark:text-rose-400">Delete photo?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeletePhoto(photo.id)}
                          className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-500 text-white"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-0.5 text-[11px] text-stone-600 dark:text-stone-400 hover:text-stone-900"
                        >
                          No
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center mx-auto text-emerald-700 dark:text-emerald-400">
            <Camera className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {allMergedPhotos.length === 0 ? 'No Work Photos Uploaded Yet' : 'No Photos Match Your Filter'}
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {allMergedPhotos.length === 0
                ? 'Capture photos of construction work in progress or upload images from your mobile or desktop to build an audit trail of your project.'
                : 'Try clearing your search query or choosing another construction stage.'}
            </p>
          </div>
          {allMergedPhotos.length === 0 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-700 transition-colors shadow-xs"
              >
                <Upload className="w-4 h-4 text-stone-500" />
                <span>Upload Photos</span>
              </button>
              <button
                type="button"
                onClick={() => setIsCameraOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs"
              >
                <Camera className="w-4 h-4" />
                <span>Take Photo</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Hidden Multi-file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/heic,image/gif"
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Camera Capture Modal */}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        guideMode="photo"
        title="Capture Work-in-Progress Photo"
        subtitle="Point at completed construction work, delivered materials, or site status"
        theme={theme}
        onCapture={handleCameraCapture}
      />

      {/* Lightbox / Zoom Viewer Modal */}
      <ReceiptViewerModal
        isOpen={Boolean(activeViewerPhoto)}
        onClose={() => setActiveViewerPhoto(null)}
        imageUrl={activeViewerPhoto?.imageUrl}
        title={activeViewerPhoto?.title || 'Work Photo'}
        subtitle={
          activeViewerPhoto
            ? `${formatDisplayDate(activeViewerPhoto.date)} · ${activeViewerPhoto.stageOrPhase || 'Construction'}`
            : undefined
        }
        metaBadge={activeViewerPhoto?.source === 'camera' ? 'Camera Capture' : 'Uploaded Photo'}
        downloadFilename={`work-photo-${activeViewerPhoto?.id || 'photo'}.jpg`}
        onDelete={
          activeViewerPhoto && !activeViewerPhoto.id.startsWith('exp-work-')
            ? () => handleDeletePhoto(activeViewerPhoto.id)
            : undefined
        }
      />

      {/* Edit Metadata Modal */}
      {editingPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-paper-200 dark:border-stone-800 gap-2">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Edit Photo Details</span>
              </h3>
              <div className="flex items-center gap-1.5">
                {!editingPhoto.id.startsWith('exp-work-') && (
                  <button
                    type="button"
                    disabled={analyzingPhotoId === editingPhoto.id}
                    onClick={() => void handleAnalyzePhotoVision(editingPhoto, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300 transition-colors disabled:opacity-50"
                  >
                    <Sparkles className={`w-3 h-3 ${analyzingPhotoId === editingPhoto.id ? 'animate-spin' : ''}`} />
                    <span>{analyzingPhotoId === editingPhoto.id ? 'Analyzing…' : 'Auto-Describe (Vision)'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingPhoto(null)}
                  className="p-1 text-stone-400 hover:text-stone-800 dark:hover:text-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Photo title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Project stage / phase
                </label>
                <select
                  value={editStage}
                  onChange={(e) => setEditStage(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  {DEFAULT_STAGES.map((stg) => (
                    <option key={stg} value={stg}>
                      {stg}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Date taken
                </label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  Notes / Caption
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  placeholder="e.g. Completed exterior wall studs inspected before insulation"
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-paper-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => setEditingPhoto(null)}
                  className="px-3 py-1.5 rounded-lg text-stone-600 dark:text-stone-400 hover:text-stone-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
