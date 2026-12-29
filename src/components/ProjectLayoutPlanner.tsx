import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Copy,
  Diamond,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  Hash,
  Image as ImageIcon,
  LayoutGrid,
  Maximize2,
  Minus,
  MousePointerClick,
  Plus,
  Ruler,
  Search,
  Square,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { compressImage } from '../services/imageCompressionService';
import {
  LAYOUT_MAX_COLS,
  LAYOUT_MAX_ROWS,
  LAYOUT_MIN_COLS,
  LAYOUT_MIN_ROWS,
  LayoutMarker,
  LayoutUnit,
  MarkerColor,
  MarkerShape,
  Project,
  ProjectComponent,
  ProjectLayout,
  createDefaultLayout,
} from '../types/project';

interface ProjectLayoutPlannerProps {
  project: Project;
  theme: 'dark' | 'light';
  onChangeLayout: (layout: ProjectLayout) => void;
  onAddComponentClick?: () => void;
}

const CELL_PX = 40;
const PAD_RIGHT = 18;
const PAD_BOTTOM = 18;

const UNIT_OPTIONS: Array<{ value: LayoutUnit; label: string; areaLabel: string }> = [
  { value: 'ft', label: 'ft', areaLabel: 'sq ft' },
  { value: 'm', label: 'm', areaLabel: 'm²' },
  { value: 'in', label: 'in', areaLabel: 'sq in' },
  { value: 'cm', label: 'cm', areaLabel: 'cm²' },
  { value: 'units', label: 'units', areaLabel: 'sq units' },
];

const GRID_PRESETS: Array<{ label: string; cols: number; rows: number; cellSize: number; unit: LayoutUnit }> = [
  { label: 'Compact (8 × 6 ft)', cols: 8, rows: 6, cellSize: 1, unit: 'ft' },
  { label: 'Standard (12 × 8 ft)', cols: 12, rows: 8, cellSize: 1, unit: 'ft' },
  { label: 'Workshop (20 × 14 ft)', cols: 20, rows: 14, cellSize: 1, unit: 'ft' },
  { label: 'Square (16 × 16 ft)', cols: 16, rows: 16, cellSize: 1, unit: 'ft' },
  { label: 'Metric Bed (10 × 6 m)', cols: 10, rows: 6, cellSize: 1, unit: 'm' },
  { label: 'Large Yard (24 × 16 ft)', cols: 24, rows: 16, cellSize: 2, unit: 'ft' },
];

interface MarkerPaletteEntry {
  key: MarkerColor;
  label: string;
  swatchClass: string;
  light: { fill: string; stroke: string; text: string; subtext: string };
  dark: { fill: string; stroke: string; text: string; subtext: string };
}

const MARKER_PALETTE: Record<MarkerColor, MarkerPaletteEntry> = {
  emerald: {
    key: 'emerald',
    label: 'Emerald',
    swatchClass: 'bg-emerald-600 dark:bg-emerald-500',
    light: { fill: '#d1fae5', stroke: '#059669', text: '#064e3b', subtext: '#047857' },
    dark: { fill: '#064e3b', stroke: '#34d399', text: '#ecfdf5', subtext: '#a7f3d0' },
  },
  amber: {
    key: 'amber',
    label: 'Amber',
    swatchClass: 'bg-amber-600 dark:bg-amber-400',
    light: { fill: '#fef3c7', stroke: '#d97706', text: '#78350f', subtext: '#92400e' },
    dark: { fill: '#451a03', stroke: '#fbbf24', text: '#fffbeb', subtext: '#fde68a' },
  },
  sky: {
    key: 'sky',
    label: 'Sky',
    swatchClass: 'bg-sky-600 dark:bg-sky-400',
    light: { fill: '#e0f2fe', stroke: '#0284c7', text: '#0c4a6e', subtext: '#0369a1' },
    dark: { fill: '#0c4a6e', stroke: '#38bdf8', text: '#f0f9ff', subtext: '#bae6fd' },
  },
  teal: {
    key: 'teal',
    label: 'Teal',
    swatchClass: 'bg-teal-600 dark:bg-teal-400',
    light: { fill: '#ccfbf1', stroke: '#0d9488', text: '#134e4a', subtext: '#0f766e' },
    dark: { fill: '#134e4a', stroke: '#2dd4bf', text: '#f0fdfa', subtext: '#99f6e4' },
  },
  rose: {
    key: 'rose',
    label: 'Rose',
    swatchClass: 'bg-rose-600 dark:bg-rose-400',
    light: { fill: '#ffe4e6', stroke: '#e11d48', text: '#881337', subtext: '#be123c' },
    dark: { fill: '#4c0519', stroke: '#fb7185', text: '#fff1f2', subtext: '#fecdd3' },
  },
  violet: {
    key: 'violet',
    label: 'Violet',
    swatchClass: 'bg-violet-600 dark:bg-violet-400',
    light: { fill: '#ede9fe', stroke: '#7c3aed', text: '#4c1d95', subtext: '#6d28d9' },
    dark: { fill: '#2e1065', stroke: '#a78bfa', text: '#f5f3ff', subtext: '#ddd6fe' },
  },
  stone: {
    key: 'stone',
    label: 'Stone',
    swatchClass: 'bg-stone-600 dark:bg-stone-400',
    light: { fill: '#e7e5e4', stroke: '#57534e', text: '#1c1917', subtext: '#44403c' },
    dark: { fill: '#292524', stroke: '#a8a29e', text: '#f5f5f4', subtext: '#d6d3d1' },
  },
};

const COLOR_LIST: MarkerColor[] = ['emerald', 'amber', 'sky', 'teal', 'rose', 'violet', 'stone'];

function colorForCategory(category: string): MarkerColor {
  const key = (category || '').toLowerCase();
  if (key.includes('struct') || key.includes('timber') || key.includes('wood') || key.includes('frame')) return 'amber';
  if (key.includes('elect') || key.includes('solar') || key.includes('power') || key.includes('light')) return 'sky';
  if (key.includes('aqua') || key.includes('water') || key.includes('pond') || key.includes('plumb')) return 'teal';
  if (key.includes('bio') || key.includes('veg') || key.includes('plant') || key.includes('flora') || key.includes('crop') || key.includes('garden')) return 'emerald';
  if (key.includes('hard') || key.includes('tool') || key.includes('mech')) return 'stone';
  if (key.includes('safe') || key.includes('heat') || key.includes('fire') || key.includes('access')) return 'rose';
  if (key.includes('zone') || key.includes('path')) return 'violet';
  return 'emerald';
}

function defaultSizeForComponent(comp: ProjectComponent, cols: number, rows: number): { width: number; height: number; shape: MarkerShape } {
  const text = `${comp.name} ${comp.type}`.toLowerCase();
  if (text.includes('post') || text.includes('column') || text.includes('pier') || text.includes('anchor') || text.includes('valve') || text.includes('sensor')) {
    return { width: 1, height: 1, shape: 'circle' };
  }
  if (text.includes('solar') || text.includes('array') || text.includes('panel') || text.includes('bed') || text.includes('bench') || text.includes('pond')) {
    return { width: Math.min(4, Math.max(2, Math.floor(cols / 4))), height: Math.min(2, Math.max(1, Math.floor(rows / 6))), shape: 'square' };
  }
  if (text.includes('battery') || text.includes('inverter') || text.includes('tank') || text.includes('reservoir') || text.includes('pump')) {
    return { width: Math.min(2, cols), height: Math.min(2, rows), shape: 'square' };
  }
  return { width: Math.min(2, cols), height: 1, shape: 'square' };
}

function shortenComponentLabel(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length <= 20) return trimmed;
  const words = trimmed.split(/\s+/);
  let out = '';
  for (const w of words) {
    if ((out ? `${out} ${w}` : w).length <= 20) {
      out = out ? `${out} ${w}` : w;
    } else {
      break;
    }
  }
  return out || trimmed.slice(0, 18);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatNum(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
}

function normalizeLayout(raw: ProjectLayout | undefined, dimensions?: string): ProjectLayout {
  if (!raw) return createDefaultLayout(dimensions);
  const cols = clamp(Math.round(raw.cols || 12), LAYOUT_MIN_COLS, LAYOUT_MAX_COLS);
  const rows = clamp(Math.round(raw.rows || 8), LAYOUT_MIN_ROWS, LAYOUT_MAX_ROWS);
  const cellSize = raw.cellSize > 0 && Number.isFinite(raw.cellSize) ? raw.cellSize : 1;
  const unit: LayoutUnit = UNIT_OPTIONS.some((u) => u.value === raw.unit) ? raw.unit : 'ft';
  const markers = (raw.markers || []).map((m) => {
    const width = clamp(Math.round(m.width || 1), 1, cols);
    const height = clamp(Math.round(m.height || 1), 1, rows);
    const x = clamp(Math.round(m.x || 0), 0, cols - width);
    const y = clamp(Math.round(m.y || 0), 0, rows - height);
    const color: MarkerColor = m.color && m.color in MARKER_PALETTE ? m.color : colorForCategory(m.category);
    const shape: MarkerShape = m.shape === 'circle' || m.shape === 'diamond' || m.shape === 'square' ? m.shape : 'square';
    return { ...m, x, y, width, height, color, shape };
  });
  const cleanBlueprintUrl =
    typeof raw.blueprintUrl === 'string' && /^(https?:\/\/|data:image\/)/i.test(raw.blueprintUrl.trim())
      ? raw.blueprintUrl.trim()
      : undefined;
  const cleanBlueprintOpacity =
    typeof raw.blueprintOpacity === 'number' && Number.isFinite(raw.blueprintOpacity)
      ? clamp(raw.blueprintOpacity, 0.08, 0.95)
      : 0.45;
  const cleanBlueprintFit: 'contain' | 'cover' = raw.blueprintFit === 'cover' ? 'cover' : 'contain';
  return {
    cols,
    rows,
    cellSize,
    unit,
    showLabels: raw.showLabels !== false,
    showCoordinates: raw.showCoordinates !== false,
    ...(cleanBlueprintUrl ? { blueprintUrl: cleanBlueprintUrl } : {}),
    blueprintOpacity: cleanBlueprintOpacity,
    blueprintFit: cleanBlueprintFit,
    markers,
  };
}

function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function findOpenSpot(
  width: number,
  height: number,
  markers: LayoutMarker[],
  cols: number,
  rows: number,
  preferred?: { x: number; y: number }
): { x: number; y: number } {
  const w = clamp(width, 1, cols);
  const h = clamp(height, 1, rows);
  if (preferred) {
    const px = clamp(preferred.x, 0, cols - w);
    const py = clamp(preferred.y, 0, rows - h);
    if (!markers.some((m) => rectsOverlap(m, { x: px, y: py, width: w, height: h }))) {
      return { x: px, y: py };
    }
  }
  for (let y = 0; y <= rows - h; y++) {
    for (let x = 0; x <= cols - w; x++) {
      if (!markers.some((m) => rectsOverlap(m, { x, y, width: w, height: h }))) {
        return { x, y };
      }
    }
  }
  return { x: preferred ? clamp(preferred.x, 0, cols - w) : 0, y: preferred ? clamp(preferred.y, 0, rows - h) : 0 };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLabelLines(label: string, maxChars: number, maxLines: number): string[] {
  const clean = label.trim();
  if (!clean || maxChars < 2) return clean ? [clean.slice(0, 2).toUpperCase()] : [];
  if (clean.length <= maxChars) return [clean];
  if (maxLines <= 1) return [`${clean.slice(0, Math.max(1, maxChars - 1))}…`];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (!current) {
      lines.push(`${word.slice(0, Math.max(1, maxChars - 1))}…`);
      if (lines.length === maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        lines.push(rest.length <= maxChars ? rest : `${rest.slice(0, Math.max(1, maxChars - 1))}…`);
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

type ArmedItem =
  | { kind: 'component'; component: ProjectComponent; width: number; height: number; shape: MarkerShape; color: MarkerColor }
  | { kind: 'custom'; label: string; category: string; width: number; height: number; shape: MarkerShape; color: MarkerColor };

type DragState =
  | {
      mode: 'move';
      markerId: string;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      originX: number;
      originY: number;
      grabOffsetCol: number;
      grabOffsetRow: number;
      currentX: number;
      currentY: number;
      moved: boolean;
    }
  | {
      mode: 'resize';
      markerId: string;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      originW: number;
      originH: number;
      currentW: number;
      currentH: number;
      moved: boolean;
    };

export const ProjectLayoutPlanner: React.FC<ProjectLayoutPlannerProps> = ({
  project,
  theme,
  onChangeLayout,
  onAddComponentClick,
}) => {
  const uid = useId().replace(/:/g, '');
  const minorPatternId = `minor-grid-${uid}`;
  const majorPatternId = `major-grid-${uid}`;
  const shadowFilterId = `drag-shadow-${uid}`;

  const isDark = theme === 'dark';
  const components = project.components || project.plants || [];
  const layout = useMemo(() => normalizeLayout(project.layout, project.dimensions), [project.layout, project.dimensions]);
  const { cols, rows, cellSize, unit, showLabels, showCoordinates, markers } = layout;

  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [armedItem, setArmedItem] = useState<ArmedItem | null>(null);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [htmlDragPayload, setHtmlDragPayload] = useState<ArmedItem | null>(null);
  const [zoom, setZoom] = useState<number>(() => (cols > 18 ? 0.9 : 1));
  const [confirmClear, setConfirmClear] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customDraft, setCustomDraft] = useState<{
    label: string;
    width: number;
    height: number;
    shape: MarkerShape;
    color: MarkerColor;
  }>({
    label: '',
    width: 2,
    height: 1,
    shape: 'square',
    color: 'violet',
  });

  const canvasViewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const blueprintFileInputRef = useRef<HTMLInputElement | null>(null);

  const [showBlueprintControls, setShowBlueprintControls] = useState(false);
  const [showBlueprint, setShowBlueprint] = useState(true);
  const [blueprintUrlInput, setBlueprintUrlInput] = useState('');
  const [blueprintError, setBlueprintError] = useState<string | null>(null);

  // Clear selection if selected marker no longer exists
  useEffect(() => {
    if (selectedMarkerId && !markers.some((m) => m.id === selectedMarkerId)) {
      setSelectedMarkerId(null);
    }
  }, [markers, selectedMarkerId]);

  const rulerLeft = showCoordinates ? 34 : 14;
  const rulerTop = showCoordinates ? 26 : 14;
  const gridW = cols * CELL_PX;
  const gridH = rows * CELL_PX;
  const svgW = rulerLeft + gridW + PAD_RIGHT;
  const svgH = rulerTop + gridH + PAD_BOTTOM;
  const majorEvery = unit === 'm' || unit === 'cm' || unit === 'units' ? 5 : 4;
  const unitMeta = UNIT_OPTIONS.find((u) => u.value === unit) || UNIT_OPTIONS[0];
  const totalWidthReal = cols * cellSize;
  const totalHeightReal = rows * cellSize;
  const totalAreaReal = totalWidthReal * totalHeightReal;

  const commitLayout = useCallback(
    (next: ProjectLayout) => {
      onChangeLayout(normalizeLayout(next, project.dimensions));
    },
    [onChangeLayout, project.dimensions]
  );

  const updateGridSettings = useCallback(
    (patch: Partial<Omit<ProjectLayout, 'markers'>>) => {
      const nextCols = clamp(Math.round(patch.cols ?? cols), LAYOUT_MIN_COLS, LAYOUT_MAX_COLS);
      const nextRows = clamp(Math.round(patch.rows ?? rows), LAYOUT_MIN_ROWS, LAYOUT_MAX_ROWS);
      const nextCellSize = patch.cellSize !== undefined ? (patch.cellSize > 0 ? patch.cellSize : 1) : cellSize;
      const nextUnit = patch.unit ?? unit;
      const clampedMarkers = markers.map((m) => {
        const w = clamp(m.width, 1, nextCols);
        const h = clamp(m.height, 1, nextRows);
        return {
          ...m,
          width: w,
          height: h,
          x: clamp(m.x, 0, nextCols - w),
          y: clamp(m.y, 0, nextRows - h),
        };
      });
      commitLayout({
        ...layout,
        ...patch,
        cols: nextCols,
        rows: nextRows,
        cellSize: nextCellSize,
        unit: nextUnit,
        markers: clampedMarkers,
      });
    },
    [cellSize, cols, commitLayout, layout, markers, rows, unit]
  );

  const clientToCell = useCallback(
    (clientX: number, clientY: number, shouldClamp = false): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const svgX = ((clientX - rect.left) / rect.width) * svgW;
      const svgY = ((clientY - rect.top) / rect.height) * svgH;
      const col = Math.floor((svgX - rulerLeft) / CELL_PX);
      const row = Math.floor((svgY - rulerTop) / CELL_PX);
      if (shouldClamp) {
        return { x: clamp(col, 0, cols - 1), y: clamp(row, 0, rows - 1) };
      }
      if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
      return { x: col, y: row };
    },
    [cols, rows, rulerLeft, rulerTop, svgH, svgW]
  );

  const placeItem = useCallback(
    (item: ArmedItem, targetCell?: { x: number; y: number }) => {
      const w = clamp(item.width, 1, cols);
      const h = clamp(item.height, 1, rows);
      const pos = targetCell
        ? { x: clamp(targetCell.x, 0, cols - w), y: clamp(targetCell.y, 0, rows - h) }
        : findOpenSpot(w, h, markers, cols, rows);

      const newMarker: LayoutMarker =
        item.kind === 'component'
          ? {
              id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              componentId: item.component.id,
              label: shortenComponentLabel(item.component.name),
              category: item.component.type || 'component',
              x: pos.x,
              y: pos.y,
              width: w,
              height: h,
              shape: item.shape,
              color: item.color,
              notes: item.component.specifications || '',
            }
          : {
              id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              label: item.label.trim() || 'Marker',
              category: item.category || 'custom',
              x: pos.x,
              y: pos.y,
              width: w,
              height: h,
              shape: item.shape,
              color: item.color,
            };

      commitLayout({ ...layout, markers: [...markers, newMarker] });
      setSelectedMarkerId(newMarker.id);
    },
    [cols, commitLayout, layout, markers, rows]
  );

  const updateMarker = useCallback(
    (markerId: string, patch: Partial<LayoutMarker>) => {
      const nextMarkers = markers.map((m) => {
        if (m.id !== markerId) return m;
        const w = clamp(Math.round(patch.width ?? m.width), 1, cols);
        const h = clamp(Math.round(patch.height ?? m.height), 1, rows);
        const x = clamp(Math.round(patch.x ?? m.x), 0, cols - w);
        const y = clamp(Math.round(patch.y ?? m.y), 0, rows - h);
        return { ...m, ...patch, x, y, width: w, height: h };
      });
      commitLayout({ ...layout, markers: nextMarkers });
    },
    [cols, commitLayout, layout, markers, rows]
  );

  const removeMarker = useCallback(
    (markerId: string) => {
      commitLayout({ ...layout, markers: markers.filter((m) => m.id !== markerId) });
      if (selectedMarkerId === markerId) setSelectedMarkerId(null);
    },
    [commitLayout, layout, markers, selectedMarkerId]
  );

  const duplicateMarker = useCallback(
    (marker: LayoutMarker) => {
      const spot = findOpenSpot(marker.width, marker.height, markers, cols, rows, {
        x: marker.x + 1,
        y: marker.y + 1,
      });
      const copy: LayoutMarker = {
        ...marker,
        id: `lm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x: spot.x,
        y: spot.y,
      };
      commitLayout({ ...layout, markers: [...markers, copy] });
      setSelectedMarkerId(copy.id);
    },
    [cols, commitLayout, layout, markers, rows]
  );

  const handleAutoArrange = () => {
    const placed: LayoutMarker[] = [];
    const sourceMarkers: LayoutMarker[] =
      markers.length > 0
        ? [...markers].sort((a, b) => b.width * b.height - a.width * a.height)
        : components.map((comp, idx) => {
            const sizing = defaultSizeForComponent(comp, cols, rows);
            return {
              id: `lm-auto-${Date.now()}-${idx}`,
              componentId: comp.id,
              label: shortenComponentLabel(comp.name),
              category: comp.type || 'component',
              x: 0,
              y: 0,
              width: sizing.width,
              height: sizing.height,
              shape: sizing.shape,
              color: colorForCategory(comp.type),
              notes: comp.specifications || '',
            };
          });

    for (const m of sourceMarkers) {
      const w = clamp(m.width, 1, cols);
      const h = clamp(m.height, 1, rows);
      // Try with a 1-cell breathing margin first when canvas has room
      let spot = findOpenSpot(w, h, placed.map((p) => ({ ...p, x: Math.max(0, p.x - 1), y: Math.max(0, p.y - 1), width: p.width + 2, height: p.height + 2 })), cols, rows, { x: 1, y: 1 });
      const paddedOverlaps = placed.some((p) => rectsOverlap(p, { x: spot.x, y: spot.y, width: w, height: h }));
      if (paddedOverlaps) {
        spot = findOpenSpot(w, h, placed, cols, rows);
      }
      placed.push({ ...m, x: spot.x, y: spot.y, width: w, height: h });
    }
    commitLayout({ ...layout, markers: placed });
    setArmedItem(null);
    setConfirmClear(false);
  };

  const handleClearGrid = () => {
    commitLayout({ ...layout, markers: [] });
    setSelectedMarkerId(null);
    setConfirmClear(false);
  };

  const handleFitZoom = useCallback(() => {
    const viewport = canvasViewportRef.current;
    if (!viewport) return;
    const availW = Math.max(240, viewport.clientWidth - 28);
    const nextZoom = clamp(Math.floor((availW / svgW) * 20) / 20, 0.45, 1.5);
    setZoom(nextZoom);
  }, [svgW]);

  const handleBlueprintUpload = async (file: File | undefined) => {
    if (!file) return;
    setBlueprintError(null);
    try {
      const compressed = await compressImage(file, {
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
        generateThumbnail: false,
      });
      setShowBlueprint(true);
      updateGridSettings({
        blueprintUrl: compressed.dataUrl,
        blueprintOpacity: layout.blueprintOpacity ?? 0.45,
        blueprintFit: layout.blueprintFit ?? 'contain',
      });
    } catch {
      setBlueprintError('Could not process that image file. Try PNG, JPG, or WebP.');
    }
  };

  const handleApplyBlueprintUrl = () => {
    const trimmed = blueprintUrlInput.trim();
    if (!trimmed) return;
    if (!/^(https?:\/\/|data:image\/)/i.test(trimmed)) {
      setBlueprintError('Enter a valid https://, http://, or data:image/ URL.');
      return;
    }
    setBlueprintError(null);
    setShowBlueprint(true);
    updateGridSettings({
      blueprintUrl: trimmed,
      blueprintOpacity: layout.blueprintOpacity ?? 0.45,
      blueprintFit: layout.blueprintFit ?? 'contain',
    });
    setBlueprintUrlInput('');
  };

  const handleExportSvg = () => {
    const bg = isDark ? '#1c1917' : '#ffffff';
    const marginBg = isDark ? '#221f1d' : '#f5f2eb';
    const minorStroke = isDark ? '#292524' : '#ebe6dc';
    const majorStroke = isDark ? '#44403c' : '#d6cfc2';
    const borderStroke = isDark ? '#57534e' : '#a8a29e';
    const labelColor = isDark ? '#a8a29e' : '#57534e';
    const titleColor = isDark ? '#f5f5f4' : '#1c1917';
    const headerH = 44;
    const footerH = 26;
    const outH = svgH + headerH + footerH;

    const lines: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${outH}" viewBox="0 0 ${svgW} ${outH}">`,
      `<rect width="${svgW}" height="${outH}" fill="${marginBg}" />`,
      `<text x="16" y="21" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="${titleColor}">${escapeXml(project.name)}</text>`,
      `<text x="16" y="36" font-family="ui-monospace, SFMono-Regular, monospace" font-size="10" fill="${labelColor}">${formatNum(totalWidthReal)} × ${formatNum(totalHeightReal)} ${unitMeta.label} (${formatNum(totalAreaReal)} ${unitMeta.areaLabel}) · 1 cell = ${formatNum(cellSize)} ${unitMeta.label} · ${markers.length} markers</text>`,
      `<g transform="translate(0, ${headerH})">`,
      `<rect x="${rulerLeft}" y="${rulerTop}" width="${gridW}" height="${gridH}" fill="${bg}" stroke="${borderStroke}" stroke-width="1" />`,
    ];

    if (showBlueprint && layout.blueprintUrl) {
      const preserve = layout.blueprintFit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet';
      const bpOpacity = layout.blueprintOpacity ?? 0.45;
      lines.push(
        `<image href="${escapeXml(layout.blueprintUrl)}" x="${rulerLeft}" y="${rulerTop}" width="${gridW}" height="${gridH}" preserveAspectRatio="${preserve}" opacity="${bpOpacity}" />`
      );
    }

    for (let c = 1; c < cols; c++) {
      const x = rulerLeft + c * CELL_PX;
      const isMajor = c % majorEvery === 0;
      lines.push(`<line x1="${x}" y1="${rulerTop}" x2="${x}" y2="${rulerTop + gridH}" stroke="${isMajor ? majorStroke : minorStroke}" stroke-width="${isMajor ? 1 : 0.75}" />`);
    }
    for (let r = 1; r < rows; r++) {
      const y = rulerTop + r * CELL_PX;
      const isMajor = r % majorEvery === 0;
      lines.push(`<line x1="${rulerLeft}" y1="${y}" x2="${rulerLeft + gridW}" y2="${y}" stroke="${isMajor ? majorStroke : minorStroke}" stroke-width="${isMajor ? 1 : 0.75}" />`);
    }

    if (showCoordinates) {
      for (let c = 0; c < cols; c++) {
        const cx = rulerLeft + c * CELL_PX + CELL_PX / 2;
        lines.push(`<text x="${cx}" y="${rulerTop - 8}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9" fill="${labelColor}">${c + 1}</text>`);
      }
      for (let r = 0; r < rows; r++) {
        const cy = rulerTop + r * CELL_PX + CELL_PX / 2 + 3;
        lines.push(`<text x="${rulerLeft - 8}" y="${cy}" text-anchor="end" font-family="ui-monospace, monospace" font-size="9" fill="${labelColor}">${r + 1}</text>`);
      }
    }

    for (const m of markers) {
      const palette = MARKER_PALETTE[m.color || 'emerald'][isDark ? 'dark' : 'light'];
      const mx = rulerLeft + m.x * CELL_PX;
      const my = rulerTop + m.y * CELL_PX;
      const mw = m.width * CELL_PX;
      const mh = m.height * CELL_PX;
      if (m.shape === 'circle') {
        lines.push(`<ellipse cx="${mx + mw / 2}" cy="${my + mh / 2}" rx="${mw / 2 - 2}" ry="${mh / 2 - 2}" fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="1.5" />`);
      } else if (m.shape === 'diamond') {
        lines.push(`<polygon points="${mx + mw / 2},${my + 2} ${mx + mw - 2},${my + mh / 2} ${mx + mw / 2},${my + mh - 2} ${mx + 2},${my + mh / 2}" fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="1.5" />`);
      } else {
        lines.push(`<rect x="${mx + 2}" y="${my + 2}" width="${mw - 4}" height="${mh - 4}" rx="5" fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="1.5" />`);
      }
      if (showLabels) {
        const maxChars = Math.max(3, Math.floor((mw - 10) / 6.2));
        const maxLines = mh >= 72 ? 3 : mh >= 48 ? 2 : 1;
        const textLines = wrapLabelLines(m.label, maxChars, maxLines);
        const startY = my + mh / 2 - ((textLines.length - 1) * 12) / 2 + 3;
        textLines.forEach((line, idx) => {
          lines.push(`<text x="${mx + mw / 2}" y="${startY + idx * 12}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${mw <= 44 ? 9 : 11}" font-weight="600" fill="${palette.text}">${escapeXml(line)}</text>`);
        });
      }
    }

    lines.push('</g>');
    // Footer Scale Bar
    const scaleCells = Math.min(majorEvery, cols);
    const scalePx = scaleCells * CELL_PX;
    const footerY = headerH + svgH + 4;
    lines.push(`<g transform="translate(16, ${footerY})">`);
    lines.push(`<line x1="0" y1="10" x2="${scalePx}" y2="10" stroke="${borderStroke}" stroke-width="2" />`);
    lines.push(`<line x1="0" y1="6" x2="0" y2="14" stroke="${borderStroke}" stroke-width="2" />`);
    lines.push(`<line x1="${scalePx}" y1="6" x2="${scalePx}" y2="14" stroke="${borderStroke}" stroke-width="2" />`);
    lines.push(`<text x="${scalePx + 8}" y="13" font-family="ui-monospace, monospace" font-size="9" fill="${labelColor}">Scale bar: ${formatNum(scaleCells * cellSize)} ${unitMeta.label} (${scaleCells} cells)${layout.blueprintUrl && showBlueprint ? ' · Blueprint Underlay Included' : ''}</text>`);
    lines.push('</g></svg>');

    const blob = new Blob([lines.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase()}_layout.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Pointer handlers on SVG
  const handleStartMove = (e: React.PointerEvent, marker: LayoutMarker) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const cell = clientToCell(e.clientX, e.clientY, true);
    if (!cell) return;
    setSelectedMarkerId(marker.id);
    setArmedItem(null);
    suppressNextClickRef.current = false;
    canvasViewportRef.current?.focus({ preventScroll: true });
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
    setDragState({
      mode: 'move',
      markerId: marker.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: marker.x,
      originY: marker.y,
      grabOffsetCol: clamp(cell.x - marker.x, 0, marker.width - 1),
      grabOffsetRow: clamp(cell.y - marker.y, 0, marker.height - 1),
      currentX: marker.x,
      currentY: marker.y,
      moved: false,
    });
  };

  const handleStartResize = (e: React.PointerEvent, marker: LayoutMarker) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedMarkerId(marker.id);
    setArmedItem(null);
    suppressNextClickRef.current = false;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
    setDragState({
      mode: 'resize',
      markerId: marker.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originW: marker.width,
      originH: marker.height,
      currentW: marker.width,
      currentH: marker.height,
      moved: false,
    });
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragState) {
      const marker = markers.find((m) => m.id === dragState.markerId);
      if (!marker) return;
      const dist = Math.hypot(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY);
      const cell = clientToCell(e.clientX, e.clientY, true);
      if (!cell) return;
      setHoverCell(cell);

      if (dragState.mode === 'move') {
        const nextX = clamp(cell.x - dragState.grabOffsetCol, 0, cols - marker.width);
        const nextY = clamp(cell.y - dragState.grabOffsetRow, 0, rows - marker.height);
        if (nextX !== dragState.currentX || nextY !== dragState.currentY || (!dragState.moved && dist >= 4)) {
          setDragState({
            ...dragState,
            currentX: nextX,
            currentY: nextY,
            moved: dragState.moved || dist >= 4 || nextX !== dragState.originX || nextY !== dragState.originY,
          });
        }
      } else {
        const nextW = clamp(cell.x - marker.x + 1, 1, cols - marker.x);
        const nextH = clamp(cell.y - marker.y + 1, 1, rows - marker.y);
        if (nextW !== dragState.currentW || nextH !== dragState.currentH || (!dragState.moved && dist >= 4)) {
          setDragState({
            ...dragState,
            currentW: nextW,
            currentH: nextH,
            moved: dragState.moved || dist >= 4 || nextW !== dragState.originW || nextH !== dragState.originH,
          });
        }
      }
      return;
    }

    setHoverCell(clientToCell(e.clientX, e.clientY, false));
  };

  const handleSvgPointerUp = () => {
    if (!dragState) return;
    if (svgRef.current?.hasPointerCapture(dragState.pointerId)) {
      try {
        svgRef.current.releasePointerCapture(dragState.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
    if (dragState.mode === 'move') {
      if (dragState.currentX !== dragState.originX || dragState.currentY !== dragState.originY) {
        updateMarker(dragState.markerId, { x: dragState.currentX, y: dragState.currentY });
      }
    } else if (dragState.currentW !== dragState.originW || dragState.currentH !== dragState.originH) {
      updateMarker(dragState.markerId, { width: dragState.currentW, height: dragState.currentH });
    }
    // Because pointer capture is held on <svg>, browsers dispatch the trailing
    // click event to <svg> even for a stationary click on a marker.
    suppressNextClickRef.current = true;
    window.setTimeout(() => {
      suppressNextClickRef.current = false;
    }, 0);
    setDragState(null);
  };

  const handleSvgPointerCancel = () => {
    if (!dragState) return;
    if (svgRef.current?.hasPointerCapture(dragState.pointerId)) {
      try {
        svgRef.current.releasePointerCapture(dragState.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
    suppressNextClickRef.current = false;
    setDragState(null);
  };

  const handleSvgBackgroundClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    const cell = clientToCell(e.clientX, e.clientY, false);
    if (armedItem && cell) {
      placeItem(armedItem, cell);
      return;
    }
    setSelectedMarkerId(null);
  };

  // HTML5 drag-from-palette onto SVG
  const handlePaletteDragStart = (e: React.DragEvent, item: ArmedItem) => {
    setHtmlDragPayload(item);
    setArmedItem(null);
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('text/plain', item.kind === 'component' ? item.component.name : item.label);
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    if (!htmlDragPayload) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const cell = clientToCell(e.clientX, e.clientY, true);
    setHoverCell(cell);
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    if (!htmlDragPayload) return;
    e.preventDefault();
    const cell = clientToCell(e.clientX, e.clientY, true);
    if (cell) {
      placeItem(htmlDragPayload, cell);
    }
    setHtmlDragPayload(null);
  };

  // Keyboard navigation when canvas has focus
  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Escape') {
      setSelectedMarkerId(null);
      setArmedItem(null);
      setConfirmClear(false);
      return;
    }
    if (!selectedMarkerId) return;
    const marker = markers.find((m) => m.id === selectedMarkerId);
    if (!marker) return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeMarker(marker.id);
      return;
    }

    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -1;
    else if (e.key === 'ArrowRight') dx = 1;
    else if (e.key === 'ArrowUp') dy = -1;
    else if (e.key === 'ArrowDown') dy = 1;
    else return;

    e.preventDefault();
    if (e.shiftKey) {
      updateMarker(marker.id, {
        width: clamp(marker.width + dx, 1, cols - marker.x),
        height: clamp(marker.height + dy, 1, rows - marker.y),
      });
    } else {
      updateMarker(marker.id, {
        x: clamp(marker.x + dx, 0, cols - marker.width),
        y: clamp(marker.y + dy, 0, rows - marker.height),
      });
    }
  };

  const markerCountByComponent = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of markers) {
      if (m.componentId) {
        map.set(m.componentId, (map.get(m.componentId) || 0) + 1);
      }
    }
    return map;
  }, [markers]);

  const filteredComponents = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return components;
    return components.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.type || '').toLowerCase().includes(q)
    );
  }, [components, paletteQuery]);

  const selectedMarker = useMemo(
    () => markers.find((m) => m.id === selectedMarkerId) || null,
    [markers, selectedMarkerId]
  );

  // Render selected / dragged marker last so it stays on top
  const orderedMarkers = useMemo(() => {
    const activeId = dragState?.markerId || selectedMarkerId;
    if (!activeId) return markers;
    const rest = markers.filter((m) => m.id !== activeId);
    const active = markers.find((m) => m.id === activeId);
    return active ? [...rest, active] : markers;
  }, [dragState?.markerId, markers, selectedMarkerId]);

  const activePreviewItem = htmlDragPayload || armedItem;

  const handleCreateCustomMarker = (e: React.FormEvent, mode: 'place' | 'arm') => {
    e.preventDefault();
    const label = customDraft.label.trim();
    if (!label) return;
    const item: ArmedItem = {
      kind: 'custom',
      label,
      category: 'custom',
      width: clamp(customDraft.width, 1, cols),
      height: clamp(customDraft.height, 1, rows),
      shape: customDraft.shape,
      color: customDraft.color,
    };
    if (mode === 'place') {
      placeItem(item);
      setCustomDraft({ ...customDraft, label: '' });
      setShowCustomForm(false);
    } else {
      setArmedItem(item);
      setShowCustomForm(false);
    }
  };

  return (
    <section
      aria-label="Project Layout Planner"
      className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl shadow-sm dark:shadow-md overflow-hidden"
    >
      {/* Top Header & Grid Settings Toolbar */}
      <div className="p-4 sm:p-5 border-b border-paper-300 dark:border-stone-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Grid2x2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Project Layout Planner</span>
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
              {formatNum(totalWidthReal)} × {formatNum(totalHeightReal)} {unitMeta.label}
              <span aria-hidden="true" className="mx-1.5">·</span>
              {formatNum(totalAreaReal)} {unitMeta.areaLabel}
              <span aria-hidden="true" className="mx-1.5">·</span>
              {markers.length} {markers.length === 1 ? 'marker' : 'markers'} placed
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleAutoArrange}
              disabled={markers.length === 0 && components.length === 0}
              title="Arrange components neatly across the grid without overlap"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>{markers.length === 0 ? 'Place all components' : 'Auto-arrange'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportSvg}
              title="Download layout plan as an SVG drawing"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
              <span>Export SVG</span>
            </button>

            {markers.length > 0 &&
              (confirmClear ? (
                <div className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-0.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-xs">
                  <span className="text-rose-800 dark:text-rose-200 font-medium whitespace-nowrap">Clear all?</span>
                  <button
                    type="button"
                    onClick={handleClearGrid}
                    className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium whitespace-nowrap"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-1 rounded text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-800 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              ))}
          </div>
        </div>

        {/* Grid Controls Row */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-3 border-t border-paper-200 dark:border-stone-800/80 text-xs">
          <div className="flex items-center gap-1.5">
            <label htmlFor={`preset-${uid}`} className="text-stone-600 dark:text-stone-400 whitespace-nowrap">
              Preset
            </label>
            <select
              id={`preset-${uid}`}
              value=""
              onChange={(e) => {
                const preset = GRID_PRESETS[Number(e.target.value)];
                if (preset) {
                  updateGridSettings({
                    cols: preset.cols,
                    rows: preset.rows,
                    cellSize: preset.cellSize,
                    unit: preset.unit,
                  });
                }
              }}
              className="px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs focus:outline-none focus:border-emerald-500"
            >
              <option value="" disabled>
                Choose size…
              </option>
              {GRID_PRESETS.map((p, idx) => (
                <option key={p.label} value={idx}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor={`cols-${uid}`} className="text-stone-600 dark:text-stone-400">
              Cols
            </label>
            <input
              id={`cols-${uid}`}
              type="number"
              min={LAYOUT_MIN_COLS}
              max={LAYOUT_MAX_COLS}
              value={cols}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1) updateGridSettings({ cols: v });
              }}
              className="w-14 px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums text-xs focus:outline-none focus:border-emerald-500"
            />
            <span className="text-stone-500" aria-hidden="true">×</span>
            <label htmlFor={`rows-${uid}`} className="text-stone-600 dark:text-stone-400">
              Rows
            </label>
            <input
              id={`rows-${uid}`}
              type="number"
              min={LAYOUT_MIN_ROWS}
              max={LAYOUT_MAX_ROWS}
              value={rows}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1) updateGridSettings({ rows: v });
              }}
              className="w-14 px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums text-xs focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor={`scale-${uid}`} className="text-stone-600 dark:text-stone-400 whitespace-nowrap">
              Cell scale
            </label>
            <input
              id={`scale-${uid}`}
              type="number"
              min={0.5}
              max={100}
              step={0.5}
              value={cellSize}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0) updateGridSettings({ cellSize: v });
              }}
              className="w-16 px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums text-xs focus:outline-none focus:border-emerald-500"
            />
            <select
              aria-label="Measurement unit"
              value={unit}
              onChange={(e) => updateGridSettings({ unit: e.target.value as LayoutUnit })}
              className="px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs focus:outline-none focus:border-emerald-500"
            >
              {UNIT_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => updateGridSettings({ showLabels: !showLabels })}
              aria-pressed={showLabels}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                showLabels
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {showLabels ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>Labels</span>
            </button>
            <button
              type="button"
              onClick={() => updateGridSettings({ showCoordinates: !showCoordinates })}
              aria-pressed={showCoordinates}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                showCoordinates
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              <Hash className="w-3 h-3" />
              <span>Rulers</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBlueprintControls((v) => !v)}
              aria-expanded={showBlueprintControls}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                showBlueprintControls || layout.blueprintUrl
                  ? 'bg-sky-50 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                  : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              <ImageIcon className="w-3 h-3" />
              <span>Blueprint{layout.blueprintUrl ? ' ●' : ''}</span>
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 ml-auto">
            <button
              type="button"
              onClick={() => setZoom((z) => clamp(Math.round((z - 0.15) * 20) / 20, 0.45, 2))}
              aria-label="Zoom out"
              title="Zoom out"
              className="p-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700 transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-11 text-center font-mono tabular-nums text-[11px] text-stone-700 dark:text-stone-300">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clamp(Math.round((z + 0.15) * 20) / 20, 0.45, 2))}
              aria-label="Zoom in"
              title="Zoom in"
              className="p-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700 transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitZoom}
              title="Fit grid to view width"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700 text-[11px] font-medium transition-colors whitespace-nowrap"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Fit</span>
            </button>
          </div>
        </div>

        {/* Blueprint / Floorplan Underlay Drawer */}
        {showBlueprintControls && (
          <div className="pt-3 border-t border-paper-200 dark:border-stone-800/80 flex flex-wrap items-center gap-2.5 text-xs">
            <input
              ref={blueprintFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleBlueprintUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => blueprintFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-medium"
            >
              <Upload className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>{layout.blueprintUrl ? 'Replace Floorplan Image' : 'Upload Blueprint / Site Photo'}</span>
            </button>

            <div className="flex items-center gap-1.5 flex-1 min-w-[200px] max-w-sm">
              <input
                type="url"
                value={blueprintUrlInput}
                onChange={(e) => setBlueprintUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyBlueprintUrl();
                  }
                }}
                placeholder="Or paste image URL (https://...)"
                className="flex-1 px-2.5 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={handleApplyBlueprintUrl}
                className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-medium text-xs"
              >
                Load
              </button>
            </div>

            {layout.blueprintUrl && (
              <>
                <div className="flex items-center gap-1.5">
                  <label htmlFor={`bp-op-${uid}`} className="text-[11px] text-stone-600 dark:text-stone-400">
                    Opacity
                  </label>
                  <input
                    id={`bp-op-${uid}`}
                    type="range"
                    min={10}
                    max={90}
                    step={5}
                    value={Math.round((layout.blueprintOpacity ?? 0.45) * 100)}
                    onChange={(e) => updateGridSettings({ blueprintOpacity: Number(e.target.value) / 100 })}
                    className="w-20 accent-sky-600"
                  />
                  <span className="font-mono text-[11px] w-8 text-stone-700 dark:text-stone-300">
                    {Math.round((layout.blueprintOpacity ?? 0.45) * 100)}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateGridSettings({ blueprintFit: layout.blueprintFit === 'cover' ? 'contain' : 'cover' })
                  }
                  className="px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-[11px] text-stone-700 dark:text-stone-300"
                >
                  Fit: {layout.blueprintFit === 'cover' ? 'Cover' : 'Contain'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowBlueprint((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-[11px] text-stone-700 dark:text-stone-300"
                >
                  {showBlueprint ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>{showBlueprint ? 'Visible' : 'Hidden'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateGridSettings({ blueprintUrl: undefined })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <X className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </>
            )}

            {blueprintError && (
              <span className="text-[11px] text-rose-700 dark:text-rose-400 w-full">{blueprintError}</span>
            )}
          </div>
        )}
      </div>

      {/* Main Split: Palette / Inspector Sidebar + Drafting Grid */}
      <div className="flex flex-col lg:flex-row">
        {/* Left Sidebar */}
        <aside className="lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-paper-300 dark:border-stone-800 bg-paper-100/55 dark:bg-stone-900/50 flex flex-col">
          {/* Component Palette */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                Components ({components.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>{showCustomForm ? 'Close form' : 'Custom marker'}</span>
              </button>
            </div>

            {showCustomForm && (
              <form
                onSubmit={(e) => handleCreateCustomMarker(e, 'place')}
                className="pb-3 mb-1 border-b border-paper-300 dark:border-stone-800 space-y-2.5 text-xs"
              >
                <div>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                    Label
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Doorway, Pathway, Workbench"
                    value={customDraft.label}
                    onChange={(e) => setCustomDraft({ ...customDraft, label: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 text-xs focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                      Width (cells)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={cols}
                      value={customDraft.width}
                      onChange={(e) => setCustomDraft({ ...customDraft, width: clamp(Number(e.target.value) || 1, 1, cols) })}
                      className="w-full px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                      Height (cells)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={rows}
                      value={customDraft.height}
                      onChange={(e) => setCustomDraft({ ...customDraft, height: clamp(Number(e.target.value) || 1, 1, rows) })}
                      className="w-full px-2 py-1 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Custom marker shape">
                    {(
                      [
                        { id: 'square', icon: Square, label: 'Square' },
                        { id: 'circle', icon: Circle, label: 'Circle' },
                        { id: 'diamond', icon: Diamond, label: 'Diamond' },
                      ] as const
                    ).map(({ id, icon: Icon, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCustomDraft({ ...customDraft, shape: id })}
                        aria-label={label}
                        title={label}
                        className={`p-1.5 rounded border transition-colors ${
                          customDraft.shape === id
                            ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {COLOR_LIST.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Color ${MARKER_PALETTE[c].label}`}
                        title={MARKER_PALETTE[c].label}
                        onClick={() => setCustomDraft({ ...customDraft, color: c })}
                        className={`w-4 h-4 rounded-sm ${MARKER_PALETTE[c].swatchClass} ${
                          customDraft.color === c ? 'ring-2 ring-offset-1 ring-stone-900 dark:ring-stone-100 dark:ring-offset-stone-900' : 'opacity-75 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="submit"
                    className="flex-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs transition-colors"
                  >
                    Add marker
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleCreateCustomMarker(e, 'arm')}
                    className="px-2.5 py-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    Click to place
                  </button>
                </div>
              </form>
            )}

            {components.length > 5 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                  placeholder="Filter components…"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-xs text-stone-900 dark:text-stone-100 placeholder-stone-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
            )}

            {filteredComponents.length === 0 ? (
              <div className="py-5 text-center space-y-2">
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {components.length === 0
                    ? 'No inventory components yet. Add one or create a custom marker.'
                    : 'No components match that filter.'}
                </p>
                {components.length === 0 && onAddComponentClick && (
                  <button
                    type="button"
                    onClick={onAddComponentClick}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add component</span>
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-paper-200 dark:divide-stone-800/80 max-h-64 lg:max-h-72 overflow-y-auto -mx-1 px-1">
                {filteredComponents.map((comp) => {
                  const color = colorForCategory(comp.type);
                  const sizing = defaultSizeForComponent(comp, cols, rows);
                  const count = markerCountByComponent.get(comp.id) || 0;
                  const isArmed = armedItem?.kind === 'component' && armedItem.component.id === comp.id;
                  const itemPayload: ArmedItem = {
                    kind: 'component',
                    component: comp,
                    width: sizing.width,
                    height: sizing.height,
                    shape: sizing.shape,
                    color,
                  };

                  return (
                    <li key={comp.id} className="py-1.5 first:pt-0">
                      <div
                        draggable
                        onDragStart={(e) => handlePaletteDragStart(e, itemPayload)}
                        onDragEnd={() => setHtmlDragPayload(null)}
                        className={`flex items-start justify-between gap-2 px-2 py-1.5 rounded-lg transition-colors cursor-grab active:cursor-grabbing ${
                          isArmed
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 ring-1 ring-emerald-500/60'
                            : 'hover:bg-paper-200/70 dark:hover:bg-stone-800/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setArmedItem(isArmed ? null : itemPayload)}
                          className="flex items-start gap-2 text-left min-w-0 flex-1"
                          title={isArmed ? 'Click to cancel placement' : 'Click to arm placement, or drag onto grid'}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-2.5 h-2.5 rounded-[2px] mt-1 shrink-0 ${MARKER_PALETTE[color].swatchClass}`}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-medium text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">
                              {comp.name}
                            </span>
                            <span className="block text-[11px] text-stone-600 dark:text-stone-400 capitalize mt-0.5 tabular-nums">
                              {comp.type || 'component'}
                              {count > 0 && (
                                <>
                                  <span aria-hidden="true" className="mx-1">·</span>
                                  <span className="normal-case font-mono">{count} placed</span>
                                </>
                              )}
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => placeItem(itemPayload)}
                          title="Place in first open spot"
                          aria-label={`Place ${comp.name} on grid`}
                          className="p-1 rounded-md text-stone-600 dark:text-stone-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-white dark:hover:bg-stone-700 transition-colors shrink-0 mt-0.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Selected Marker Inspector */}
          <div className="p-4 border-t border-paper-300 dark:border-stone-800 mt-auto space-y-3">
            {selectedMarker ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100">
                    Selected marker
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedMarkerId(null)}
                    aria-label="Deselect marker"
                    className="p-0.5 rounded text-stone-500 hover:text-stone-900 dark:hover:text-stone-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <label htmlFor={`mlabel-${uid}`} className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                      Label
                    </label>
                    <input
                      id={`mlabel-${uid}`}
                      type="text"
                      value={selectedMarker.label}
                      onChange={(e) => updateMarker(selectedMarker.id, { label: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Position */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Column</span>
                      <div className="flex items-center">
                        <button
                          type="button"
                          aria-label="Move left"
                          onClick={() => updateMarker(selectedMarker.id, { x: selectedMarker.x - 1 })}
                          className="p-1 rounded-l-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="flex-1 text-center py-0.5 border-y border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono tabular-nums text-stone-900 dark:text-stone-100">
                          {selectedMarker.x + 1}
                        </span>
                        <button
                          type="button"
                          aria-label="Move right"
                          onClick={() => updateMarker(selectedMarker.id, { x: selectedMarker.x + 1 })}
                          className="p-1 rounded-r-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <span className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Row</span>
                      <div className="flex items-center">
                        <button
                          type="button"
                          aria-label="Move up"
                          onClick={() => updateMarker(selectedMarker.id, { y: selectedMarker.y - 1 })}
                          className="p-1 rounded-l-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="flex-1 text-center py-0.5 border-y border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono tabular-nums text-stone-900 dark:text-stone-100">
                          {selectedMarker.y + 1}
                        </span>
                        <button
                          type="button"
                          aria-label="Move down"
                          onClick={() => updateMarker(selectedMarker.id, { y: selectedMarker.y + 1 })}
                          className="p-1 rounded-r-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Size */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1 tabular-nums">
                        Width ({formatNum(selectedMarker.width * cellSize)} {unitMeta.label})
                      </span>
                      <div className="flex items-center">
                        <button
                          type="button"
                          aria-label="Decrease width"
                          onClick={() => updateMarker(selectedMarker.id, { width: selectedMarker.width - 1 })}
                          className="p-1 rounded-l-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="flex-1 text-center py-0.5 border-y border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono tabular-nums text-stone-900 dark:text-stone-100">
                          {selectedMarker.width}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase width"
                          onClick={() => updateMarker(selectedMarker.id, { width: selectedMarker.width + 1 })}
                          className="p-1 rounded-r-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <span className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1 tabular-nums">
                        Height ({formatNum(selectedMarker.height * cellSize)} {unitMeta.label})
                      </span>
                      <div className="flex items-center">
                        <button
                          type="button"
                          aria-label="Decrease height"
                          onClick={() => updateMarker(selectedMarker.id, { height: selectedMarker.height - 1 })}
                          className="p-1 rounded-l-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="flex-1 text-center py-0.5 border-y border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono tabular-nums text-stone-900 dark:text-stone-100">
                          {selectedMarker.height}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase height"
                          onClick={() => updateMarker(selectedMarker.id, { height: selectedMarker.height + 1 })}
                          className="p-1 rounded-r-md border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-700"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Shape & Color */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1" role="radiogroup" aria-label="Marker shape">
                      {(
                        [
                          { id: 'square', icon: Square, label: 'Square' },
                          { id: 'circle', icon: Circle, label: 'Circle' },
                          { id: 'diamond', icon: Diamond, label: 'Diamond' },
                        ] as const
                      ).map(({ id, icon: Icon, label }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => updateMarker(selectedMarker.id, { shape: id })}
                          aria-label={label}
                          title={label}
                          className={`p-1.5 rounded border transition-colors ${
                            selectedMarker.shape === id
                              ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                              : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      {COLOR_LIST.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Color ${MARKER_PALETTE[c].label}`}
                          title={MARKER_PALETTE[c].label}
                          onClick={() => updateMarker(selectedMarker.id, { color: c })}
                          className={`w-4 h-4 rounded-sm ${MARKER_PALETTE[c].swatchClass} ${
                            selectedMarker.color === c ? 'ring-2 ring-offset-1 ring-stone-900 dark:ring-stone-100 dark:ring-offset-stone-900' : 'opacity-75 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`mnotes-${uid}`} className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                      Notes
                    </label>
                    <input
                      id={`mnotes-${uid}`}
                      type="text"
                      placeholder="Clearance, elevation, wiring…"
                      value={selectedMarker.notes || ''}
                      onChange={(e) => updateMarker(selectedMarker.id, { notes: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder-stone-500 text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => duplicateMarker(selectedMarker)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-700 text-xs font-medium transition-colors"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMarker(selectedMarker.id)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs font-medium transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-1.5 text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                <p className="font-semibold text-stone-800 dark:text-stone-200">Quick controls</p>
                <p>Drag a component onto the grid, or click one to arm and click a cell to place it.</p>
                <p>Select a marker to drag it, pull its corner handle to resize, or nudge with arrow keys (Shift + arrow to resize).</p>
              </div>
            )}
          </div>
        </aside>

        {/* Drafting Canvas Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Armed placement hint banner (only when active) */}
          {armedItem && (
            <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900/70 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200 min-w-0">
                <MousePointerClick className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span className="truncate">
                  Click any cell to place{' '}
                  <strong className="font-semibold">
                    {armedItem.kind === 'component' ? armedItem.component.name : armedItem.label}
                  </strong>{' '}
                  ({armedItem.width}×{armedItem.height})
                </span>
              </span>
              <button
                type="button"
                onClick={() => setArmedItem(null)}
                className="text-emerald-800 dark:text-emerald-300 hover:underline font-medium whitespace-nowrap shrink-0"
              >
                Done
              </button>
            </div>
          )}

          {/* Scrollable Grid Viewport */}
          <div
            ref={canvasViewportRef}
            tabIndex={0}
            onKeyDown={handleCanvasKeyDown}
            onDragOver={handleCanvasDragOver}
            onDragLeave={() => setHoverCell(null)}
            onDrop={handleCanvasDrop}
            aria-label="Interactive layout grid canvas"
            className="flex-1 overflow-auto bg-paper-200/45 dark:bg-stone-950/70 p-3 sm:p-4 min-h-[380px] max-h-[640px] flex items-start justify-start focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500"
          >
            <svg
              ref={svgRef}
              width={Math.round(svgW * zoom)}
              height={Math.round(svgH * zoom)}
              viewBox={`0 0 ${svgW} ${svgH}`}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerCancel}
              onPointerLeave={() => {
                if (!dragState) setHoverCell(null);
              }}
              onClick={handleSvgBackgroundClick}
              className={`block shrink-0 select-none touch-none ${
                armedItem ? 'cursor-crosshair' : dragState?.mode === 'move' ? 'cursor-grabbing' : dragState?.mode === 'resize' ? 'cursor-nwse-resize' : 'cursor-default'
              }`}
              role="img"
              aria-label={`${cols} by ${rows} grid showing ${markers.length} placed markers`}
            >
              <defs>
                <pattern id={minorPatternId} width={CELL_PX} height={CELL_PX} patternUnits="userSpaceOnUse" x={rulerLeft} y={rulerTop}>
                  <path
                    d={`M ${CELL_PX} 0 L 0 0 0 ${CELL_PX}`}
                    fill="none"
                    stroke={isDark ? '#2c2825' : '#ebe6dc'}
                    strokeWidth="0.9"
                  />
                </pattern>
                <pattern
                  id={majorPatternId}
                  width={CELL_PX * majorEvery}
                  height={CELL_PX * majorEvery}
                  patternUnits="userSpaceOnUse"
                  x={rulerLeft}
                  y={rulerTop}
                >
                  <path
                    d={`M ${CELL_PX * majorEvery} 0 L 0 0 0 ${CELL_PX * majorEvery}`}
                    fill="none"
                    stroke={isDark ? '#44403c' : '#cfc7b8'}
                    strokeWidth="1.15"
                  />
                </pattern>
                <filter id={shadowFilterId} x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity={isDark ? 0.45 : 0.18} />
                </filter>
              </defs>

              {/* Drafting sheet surface */}
              <rect
                x={rulerLeft}
                y={rulerTop}
                width={gridW}
                height={gridH}
                fill={isDark ? '#1c1917' : '#ffffff'}
              />
              {showBlueprint && layout.blueprintUrl && (
                <image
                  href={layout.blueprintUrl}
                  x={rulerLeft}
                  y={rulerTop}
                  width={gridW}
                  height={gridH}
                  preserveAspectRatio={layout.blueprintFit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
                  opacity={layout.blueprintOpacity ?? 0.45}
                  className="pointer-events-none"
                />
              )}
              <rect x={rulerLeft} y={rulerTop} width={gridW} height={gridH} fill={`url(#${minorPatternId})`} />
              <rect x={rulerLeft} y={rulerTop} width={gridW} height={gridH} fill={`url(#${majorPatternId})`} />
              <rect
                x={rulerLeft}
                y={rulerTop}
                width={gridW}
                height={gridH}
                fill="none"
                stroke={isDark ? '#57534e' : '#a8a29e'}
                strokeWidth="1.25"
              />

              {/* Subtle North orientation tick in top-left ruler intersection */}
              {showCoordinates && (
                <g transform={`translate(${rulerLeft / 2}, ${rulerTop / 2 + 1})`} aria-hidden="true">
                  <polygon
                    points="0,-7 3,-1 -3,-1"
                    fill={isDark ? '#78716c' : '#78716c'}
                  />
                  <text
                    x="0"
                    y="7"
                    textAnchor="middle"
                    className="fill-stone-500 font-mono text-[8px] font-semibold"
                  >
                    N
                  </text>
                </g>
              )}

              {/* Column & Row Rulers */}
              {showCoordinates && (
                <g aria-hidden="true">
                  {Array.from({ length: cols }, (_, c) => {
                    const isHover = hoverCell?.x === c;
                    return (
                      <text
                        key={`col-${c}`}
                        x={rulerLeft + c * CELL_PX + CELL_PX / 2}
                        y={rulerTop - 8}
                        textAnchor="middle"
                        className={`font-mono text-[10px] ${
                          isHover ? 'fill-emerald-700 dark:fill-emerald-400 font-bold' : 'fill-stone-500'
                        }`}
                      >
                        {c + 1}
                      </text>
                    );
                  })}
                  {Array.from({ length: rows }, (_, r) => {
                    const isHover = hoverCell?.y === r;
                    return (
                      <text
                        key={`row-${r}`}
                        x={rulerLeft - 8}
                        y={rulerTop + r * CELL_PX + CELL_PX / 2 + 3.5}
                        textAnchor="end"
                        className={`font-mono text-[10px] ${
                          isHover ? 'fill-emerald-700 dark:fill-emerald-400 font-bold' : 'fill-stone-500'
                        }`}
                      >
                        {r + 1}
                      </text>
                    );
                  })}
                </g>
              )}

              {/* Subtle hover cell crosshair highlight */}
              {hoverCell && !dragState && !activePreviewItem && (
                <rect
                  x={rulerLeft + hoverCell.x * CELL_PX}
                  y={rulerTop + hoverCell.y * CELL_PX}
                  width={CELL_PX}
                  height={CELL_PX}
                  fill={isDark ? 'rgba(255,255,255,0.03)' : 'rgba(28,25,23,0.03)'}
                  pointerEvents="none"
                />
              )}

              {/* Placement ghost preview (armed click-to-place or drag from sidebar) */}
              {hoverCell && activePreviewItem && (
                (() => {
                  const pw = clamp(activePreviewItem.width, 1, cols);
                  const ph = clamp(activePreviewItem.height, 1, rows);
                  const px = clamp(hoverCell.x, 0, cols - pw);
                  const py = clamp(hoverCell.y, 0, rows - ph);
                  const palette = MARKER_PALETTE[activePreviewItem.color][isDark ? 'dark' : 'light'];
                  return (
                    <rect
                      x={rulerLeft + px * CELL_PX + 2}
                      y={rulerTop + py * CELL_PX + 2}
                      width={pw * CELL_PX - 4}
                      height={ph * CELL_PX - 4}
                      rx={activePreviewItem.shape === 'circle' ? Math.min(pw, ph) * CELL_PX : 6}
                      fill={palette.fill}
                      fillOpacity={0.55}
                      stroke={palette.stroke}
                      strokeWidth="1.75"
                      strokeDasharray="5 3"
                      pointerEvents="none"
                    />
                  );
                })()
              )}

              {/* Ghost origin outline while dragging or resizing */}
              {dragState && (
                (() => {
                  const m = markers.find((item) => item.id === dragState.markerId);
                  if (!m) return null;
                  return (
                    <rect
                      x={rulerLeft + m.x * CELL_PX + 2}
                      y={rulerTop + m.y * CELL_PX + 2}
                      width={m.width * CELL_PX - 4}
                      height={m.height * CELL_PX - 4}
                      rx={6}
                      fill="none"
                      stroke={isDark ? '#78716c' : '#a8a29e'}
                      strokeWidth="1.25"
                      strokeDasharray="4 3"
                      pointerEvents="none"
                    />
                  );
                })()
              )}

              {/* Placed Markers */}
              {orderedMarkers.map((marker) => {
                const isDraggingThis = dragState?.markerId === marker.id;
                const drawX = isDraggingThis && dragState.mode === 'move' ? dragState.currentX : marker.x;
                const drawY = isDraggingThis && dragState.mode === 'move' ? dragState.currentY : marker.y;
                const drawW = isDraggingThis && dragState.mode === 'resize' ? dragState.currentW : marker.width;
                const drawH = isDraggingThis && dragState.mode === 'resize' ? dragState.currentH : marker.height;
                const mx = rulerLeft + drawX * CELL_PX;
                const my = rulerTop + drawY * CELL_PX;
                const mw = drawW * CELL_PX;
                const mh = drawH * CELL_PX;
                const isSelected = selectedMarkerId === marker.id;
                const palette = MARKER_PALETTE[marker.color || 'emerald'][isDark ? 'dark' : 'light'];
                const strokeColor = isSelected ? (isDark ? '#f5f5f4' : '#1c1917') : palette.stroke;
                const strokeWidth = isSelected ? 2.25 : 1.5;

                const maxChars = Math.max(3, Math.floor((mw - (marker.shape === 'diamond' ? 20 : 12)) / (mw <= 44 ? 5.6 : 6.4)));
                const showDimSub = showLabels && drawW >= 2 && drawH >= 2;
                const maxLines = mh >= 96 ? 3 : mh >= 56 ? 2 : 1;
                const textLines = showLabels ? wrapLabelLines(marker.label, maxChars, maxLines) : [];
                const lineHeight = mw <= 44 ? 10 : 12;
                const totalTextH = textLines.length * lineHeight + (showDimSub ? 12 : 0);
                const firstLineY = my + mh / 2 - totalTextH / 2 + (mw <= 44 ? 8 : 9.5);

                return (
                  <g
                    key={marker.id}
                    onPointerDown={(e) => handleStartMove(e, marker)}
                    onClick={(e) => {
                      suppressNextClickRef.current = false;
                      e.stopPropagation();
                    }}
                    filter={isDraggingThis ? `url(#${shadowFilterId})` : undefined}
                    className={isDraggingThis ? 'cursor-grabbing' : 'cursor-grab'}
                  >
                    <title>
                      {`${marker.label} — Col ${marker.x + 1}, Row ${marker.y + 1} (${formatNum(marker.width * cellSize)} × ${formatNum(marker.height * cellSize)} ${unitMeta.label})${marker.notes ? ` · ${marker.notes}` : ''}`}
                    </title>

                    {marker.shape === 'circle' ? (
                      <ellipse
                        cx={mx + mw / 2}
                        cy={my + mh / 2}
                        rx={mw / 2 - 2.5}
                        ry={mh / 2 - 2.5}
                        fill={palette.fill}
                        fillOpacity={isDraggingThis ? 0.92 : 0.88}
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                      />
                    ) : marker.shape === 'diamond' ? (
                      <polygon
                        points={`${mx + mw / 2},${my + 2.5} ${mx + mw - 2.5},${my + mh / 2} ${mx + mw / 2},${my + mh - 2.5} ${mx + 2.5},${my + mh / 2}`}
                        fill={palette.fill}
                        fillOpacity={isDraggingThis ? 0.92 : 0.88}
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                      />
                    ) : (
                      <rect
                        x={mx + 2.5}
                        y={my + 2.5}
                        width={mw - 5}
                        height={mh - 5}
                        rx={6}
                        fill={palette.fill}
                        fillOpacity={isDraggingThis ? 0.92 : 0.88}
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                      />
                    )}

                    {/* Inner subtle dashed selection outline for clarity when overlapping */}
                    {isSelected && (
                      <rect
                        x={mx + 0.5}
                        y={my + 0.5}
                        width={mw - 1}
                        height={mh - 1}
                        rx={7}
                        fill="none"
                        stroke={palette.stroke}
                        strokeWidth="1"
                        strokeDasharray="3 2"
                        pointerEvents="none"
                      />
                    )}

                    {showLabels &&
                      textLines.map((line, idx) => (
                        <text
                          key={idx}
                          x={mx + mw / 2}
                          y={firstLineY + idx * lineHeight}
                          textAnchor="middle"
                          fill={palette.text}
                          fontSize={mw <= 44 ? 9 : 11}
                          fontWeight={600}
                          pointerEvents="none"
                        >
                          {line}
                        </text>
                      ))}

                    {showDimSub && (
                      <text
                        x={mx + mw / 2}
                        y={firstLineY + textLines.length * lineHeight + 2}
                        textAnchor="middle"
                        fill={palette.subtext}
                        fontSize={9.5}
                        className="font-mono"
                        pointerEvents="none"
                      >
                        {`${formatNum(drawW * cellSize)}×${formatNum(drawH * cellSize)} ${unitMeta.label}`}
                      </text>
                    )}

                    {/* Bottom-right resize handle on selected marker */}
                    {isSelected && (
                      <g
                        onPointerDown={(e) => handleStartResize(e, marker)}
                        onClick={(e) => {
                          suppressNextClickRef.current = false;
                          e.stopPropagation();
                        }}
                        className="cursor-nwse-resize"
                      >
                        <rect
                          x={mx + mw - 12}
                          y={my + mh - 12}
                          width={11}
                          height={11}
                          rx={2.5}
                          fill={isDark ? '#1c1917' : '#ffffff'}
                          stroke={isDark ? '#f5f5f4' : '#1c1917'}
                          strokeWidth="1.5"
                        />
                        <line
                          x1={mx + mw - 9}
                          y1={my + mh - 4}
                          x2={mx + mw - 4}
                          y2={my + mh - 9}
                          stroke={isDark ? '#d6d3d1' : '#57534e'}
                          strokeWidth="1.1"
                          pointerEvents="none"
                        />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Empty canvas prompt */}
              {markers.length === 0 && !activePreviewItem && (
                <text
                  x={rulerLeft + gridW / 2}
                  y={rulerTop + gridH / 2}
                  textAnchor="middle"
                  className="fill-stone-500 text-xs"
                  pointerEvents="none"
                >
                  Drag a component from the left or click Place all components
                </text>
              )}
            </svg>
          </div>

          {/* Quiet Status / Coordinate Readout Footer */}
          <div className="px-4 py-2 border-t border-paper-300 dark:border-stone-800 bg-paper-50 dark:bg-stone-900/60 flex items-center justify-between gap-3 text-[11px] text-stone-600 dark:text-stone-400 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Ruler className="w-3 h-3 text-stone-500" />
              <span>1 cell = {formatNum(cellSize)} × {formatNum(cellSize)} {unitMeta.label}</span>
              <span aria-hidden="true">·</span>
              <span>Major lines every {majorEvery} cells</span>
            </span>
            <span className="font-mono tabular-nums">
              {hoverCell
                ? `Col ${hoverCell.x + 1}, Row ${hoverCell.y + 1} (${formatNum(hoverCell.x * cellSize)}–${formatNum((hoverCell.x + 1) * cellSize)} ${unitMeta.label}, ${formatNum(hoverCell.y * cellSize)}–${formatNum((hoverCell.y + 1) * cellSize)} ${unitMeta.label})`
                : 'Changes save automatically to SQLite'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
