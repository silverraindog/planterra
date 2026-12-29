import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Diamond,
  GanttChartSquare,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  GanttItem,
  GanttItemColor,
  GanttItemKind,
  Project,
  ProjectTimeline,
  WeatherDayForecast,
  WeatherForecast,
  addDaysIso,
  createDefaultTimeline,
  diffDaysIso,
  formatUtcIsoDate,
  getTaskStatus,
  isValidIsoDate,
  parseIsoDateUtc,
  toLocalIsoDate,
} from '../types/project';

type ZoomScale = 'day' | 'week' | 'month' | 'quarter';
type KindFilter = 'all' | GanttItemKind;

interface ProjectGanttChartProps {
  project: Project;
  theme: 'dark' | 'light';
  weatherForecast?: WeatherForecast | null;
  onChangeTimeline: (timeline: ProjectTimeline) => void;
}

const HEADER_H = 54;
const GROUP_H = 34;
const ROW_H = 44;
const BOTTOM_PAD = 12;

const ZOOM_CONFIG: Record<ZoomScale, { label: string; pxPerDay: number; padBefore: number; padAfter: number; maxSpanDays: number }> = {
  day: { label: 'Day', pxPerDay: 34, padBefore: 7, padAfter: 18, maxSpanDays: 210 },
  week: { label: 'Week', pxPerDay: 14, padBefore: 14, padAfter: 35, maxSpanDays: 460 },
  month: { label: 'Month', pxPerDay: 5, padBefore: 21, padAfter: 45, maxSpanDays: 760 },
  quarter: { label: 'Quarter', pxPerDay: 2.6, padBefore: 30, padAfter: 60, maxSpanDays: 1095 },
};

const GROUPS: Array<{ kind: GanttItemKind; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { kind: 'phase', label: 'Project Phases', shortLabel: 'Phases', icon: Layers },
  { kind: 'milestone', label: 'Component Deliveries', shortLabel: 'Milestones', icon: Diamond },
  { kind: 'maintenance', label: 'Maintenance Schedules', shortLabel: 'Maintenance', icon: Wrench },
];

interface BarPaletteEntry {
  swatchClass: string;
  light: { track: string; fill: string; stroke: string; text: string };
  dark: { track: string; fill: string; stroke: string; text: string };
}

const BAR_PALETTE: Record<GanttItemColor, BarPaletteEntry> = {
  emerald: {
    swatchClass: 'bg-emerald-600 dark:bg-emerald-500',
    light: { track: '#d1fae5', fill: '#047857', stroke: '#065f46', text: '#064e3b' },
    dark: { track: '#064e3b', fill: '#10b981', stroke: '#34d399', text: '#ecfdf5' },
  },
  teal: {
    swatchClass: 'bg-teal-600 dark:bg-teal-500',
    light: { track: '#ccfbf1', fill: '#0f766e', stroke: '#115e59', text: '#134e4a' },
    dark: { track: '#134e4a', fill: '#14b8a6', stroke: '#2dd4bf', text: '#f0fdfa' },
  },
  sky: {
    swatchClass: 'bg-sky-600 dark:bg-sky-500',
    light: { track: '#e0f2fe', fill: '#0369a1', stroke: '#075985', text: '#0c4a6e' },
    dark: { track: '#0c4a6e', fill: '#0ea5e9', stroke: '#38bdf8', text: '#f0f9ff' },
  },
  amber: {
    swatchClass: 'bg-amber-600 dark:bg-amber-500',
    light: { track: '#fef3c7', fill: '#b45309', stroke: '#92400e', text: '#78350f' },
    dark: { track: '#78350f', fill: '#d97706', stroke: '#fbbf24', text: '#fffbeb' },
  },
  violet: {
    swatchClass: 'bg-violet-600 dark:bg-violet-500',
    light: { track: '#ede9fe', fill: '#6d28d9', stroke: '#5b21b6', text: '#4c1d95' },
    dark: { track: '#4c1d95', fill: '#8b5cf6', stroke: '#a78bfa', text: '#f5f3ff' },
  },
  rose: {
    swatchClass: 'bg-rose-600 dark:bg-rose-500',
    light: { track: '#ffe4e6', fill: '#be123c', stroke: '#9f1239', text: '#881337' },
    dark: { track: '#881337', fill: '#e11d48', stroke: '#fb7185', text: '#fff1f2' },
  },
  stone: {
    swatchClass: 'bg-stone-600 dark:bg-stone-500',
    light: { track: '#e7e5e4', fill: '#57534e', stroke: '#44403c', text: '#292524' },
    dark: { track: '#44403c', fill: '#78716c', stroke: '#a8a29e', text: '#f5f5f4' },
  },
};

const COLOR_OPTIONS: GanttItemColor[] = ['emerald', 'teal', 'sky', 'amber', 'violet', 'rose', 'stone'];

function formatShortDate(iso: string): string {
  const dt = parseIsoDateUtc(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatRangeDate(startIso: string, endIso: string, kind: GanttItemKind): string {
  if (kind === 'milestone' || startIso === endIso) {
    return formatShortDate(startIso);
  }
  const s = parseIsoDateUtc(startIso);
  const e = parseIsoDateUtc(endIso);
  if (s.getUTCFullYear() === e.getUTCFullYear() && s.getUTCMonth() === e.getUTCMonth()) {
    return `${s.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })} ${s.getUTCDate()}–${e.getUTCDate()}`;
  }
  return `${formatShortDate(startIso)} – ${formatShortDate(endIso)}`;
}

function formatMonthYear(dateUtc: Date): string {
  return dateUtc.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function formatMonthShort(dateUtc: Date): string {
  return dateUtc.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
}

function normalizeTimeline(project: Project): ProjectTimeline {
  const raw = project.timeline;
  if (!raw || !Array.isArray(raw.items)) {
    return createDefaultTimeline(project);
  }
  const fallbackAnchor = isValidIsoDate(raw.anchorDate) ? raw.anchorDate : toLocalIsoDate(new Date());
  const items: GanttItem[] = raw.items
    .filter((it) => it && typeof it.id === 'string' && typeof it.title === 'string')
    .map((it) => {
      const kind: GanttItemKind = it.kind === 'milestone' || it.kind === 'maintenance' ? it.kind : 'phase';
      const startDate = isValidIsoDate(it.startDate) ? it.startDate : fallbackAnchor;
      const rawEnd = isValidIsoDate(it.endDate) ? it.endDate : startDate;
      const endDate = kind === 'milestone' ? startDate : diffDaysIso(startDate, rawEnd) < 0 ? startDate : rawEnd;
      const color: GanttItemColor = it.color && BAR_PALETTE[it.color] ? it.color : kind === 'milestone' ? 'amber' : kind === 'maintenance' ? 'sky' : 'emerald';
      return {
        ...it,
        kind,
        startDate,
        endDate,
        progress: Math.min(100, Math.max(0, Math.round(Number(it.progress) || 0))),
        color,
        dependencyIds: Array.isArray(it.dependencyIds) ? it.dependencyIds.filter((d) => typeof d === 'string' && d !== it.id) : [],
      };
    });
  return { anchorDate: fallbackAnchor, items };
}

function wouldCreateCycle(items: GanttItem[], targetId: string, candidatePredId: string): boolean {
  if (targetId === candidatePredId) return true;
  const map = new Map(items.map((i) => [i.id, i.dependencyIds || []]));
  const visited = new Set<string>();
  const stack = [candidatePredId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === targetId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of map.get(cur) || []) {
      stack.push(next);
    }
  }
  return false;
}

function truncateText(text: string, maxChars: number): string {
  if (maxChars <= 2) return '';
  return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}

type VisibleRow =
  | { type: 'group'; kind: GanttItemKind; label: string; count: number; y: number; height: number }
  | { type: 'item'; item: GanttItem; y: number; height: number };

interface DragState {
  mode: 'move' | 'resize-left' | 'resize-right';
  itemId: string;
  pointerId: number;
  startClientX: number;
  originStart: string;
  originEnd: string;
  deltaDays: number;
  moved: boolean;
}

export const ProjectGanttChart: React.FC<ProjectGanttChartProps> = ({
  project,
  theme,
  weatherForecast,
  onChangeTimeline,
}) => {
  const isDark = theme === 'dark';
  const arrowMarkerId = useId();
  const arrowSelectedId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const suppressNextClickRef = useRef(false);

  const timeline = useMemo(() => normalizeTimeline(project), [project]);
  const items = timeline.items;
  const todayIso = toLocalIsoDate(new Date());

  const [zoom, setZoom] = useState<ZoomScale>('week');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [showDependencies, setShowDependencies] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<GanttItemKind, boolean>>({
    phase: false,
    milestone: false,
    maintenance: false,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Add item inline drawer state
  const [showAddForm, setShowAddForm] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftKind, setDraftKind] = useState<GanttItemKind>('phase');
  const [draftStart, setDraftStart] = useState(todayIso);
  const [draftEnd, setDraftEnd] = useState(addDaysIso(todayIso, 6));
  const [draftColor, setDraftColor] = useState<GanttItemColor>('emerald');

  const commitItems = useCallback(
    (nextItems: GanttItem[]) => {
      onChangeTimeline({ anchorDate: timeline.anchorDate, items: nextItems });
    },
    [onChangeTimeline, timeline.anchorDate]
  );

  // Build visible swimlane rows
  const visibleRows = useMemo<VisibleRow[]>(() => {
    const out: VisibleRow[] = [];
    let y = HEADER_H;
    const activeGroups = kindFilter === 'all' ? GROUPS : GROUPS.filter((g) => g.kind === kindFilter);

    for (const grp of activeGroups) {
      const groupItems = items
        .filter((it) => it.kind === grp.kind)
        .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title));

      out.push({
        type: 'group',
        kind: grp.kind,
        label: grp.label,
        count: groupItems.length,
        y,
        height: GROUP_H,
      });
      y += GROUP_H;

      if (!collapsed[grp.kind]) {
        for (const item of groupItems) {
          out.push({ type: 'item', item, y, height: ROW_H });
          y += ROW_H;
        }
      }
    }
    return out;
  }, [collapsed, items, kindFilter]);

  const totalHeight = useMemo(() => {
    const last = visibleRows[visibleRows.length - 1];
    return Math.max(HEADER_H + 140, (last ? last.y + last.height : HEADER_H) + BOTTOM_PAD);
  }, [visibleRows]);

  const zoomCfg = ZOOM_CONFIG[zoom];

  // Timeline window bounds
  const { rangeStart, rangeEnd, totalDays } = useMemo(() => {
    let minIso = todayIso;
    let maxIso = todayIso;
    for (const it of items) {
      if (it.startDate < minIso) minIso = it.startDate;
      if (it.endDate > maxIso) maxIso = it.endDate;
    }

    let start = addDaysIso(minIso, -zoomCfg.padBefore);
    let end = addDaysIso(maxIso, zoomCfg.padAfter);
    if (diffDaysIso(start, end) < 42) {
      end = addDaysIso(start, 42);
    }

    // Clamp extreme spans in tight zoom modes so SVG stays snappy
    if (diffDaysIso(start, end) > zoomCfg.maxSpanDays) {
      const anchor = selectedId
        ? items.find((i) => i.id === selectedId)?.startDate || todayIso
        : todayIso;
      const half = Math.floor(zoomCfg.maxSpanDays / 2);
      start = addDaysIso(anchor, -half);
      end = addDaysIso(start, zoomCfg.maxSpanDays);
    }

    return {
      rangeStart: start,
      rangeEnd: end,
      totalDays: Math.max(1, diffDaysIso(start, end) + 1),
    };
  }, [items, selectedId, todayIso, zoomCfg]);

  const pxPerDay = zoomCfg.pxPerDay;
  const timelineWidth = Math.max(760, Math.round(totalDays * pxPerDay));

  const dateToX = useCallback(
    (iso: string) => diffDaysIso(rangeStart, iso) * pxPerDay,
    [pxPerDay, rangeStart]
  );

  // Header ticks (top band = year/month, bottom band = day/week/month)
  const { topTicks, bottomTicks, weekendBands } = useMemo(() => {
    const top: Array<{ x: number; w: number; label: string }> = [];
    const bottom: Array<{ x: number; w: number; label: string; isMajor?: boolean }> = [];
    const weekends: Array<{ x: number; w: number }> = [];

    const startUtc = parseIsoDateUtc(rangeStart);
    const endUtc = parseIsoDateUtc(rangeEnd);

    if (zoom === 'day' || zoom === 'week') {
      // Top band: months
      let cur = new Date(Date.UTC(startUtc.getUTCFullYear(), startUtc.getUTCMonth(), 1));
      while (cur <= endUtc) {
        const next = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1));
        const segStart = cur < startUtc ? startUtc : cur;
        const segEnd = next > endUtc ? addDaysIso(rangeEnd, 1) : formatUtcIsoDate(next);
        const x = dateToX(formatUtcIsoDate(segStart));
        const x2 = dateToX(segEnd);
        top.push({ x, w: Math.max(0, x2 - x), label: formatMonthYear(cur) });
        cur = next;
      }

      if (zoom === 'day') {
        for (let d = 0; d < totalDays; d++) {
          const iso = addDaysIso(rangeStart, d);
          const dt = parseIsoDateUtc(iso);
          const dow = dt.getUTCDay();
          const x = d * pxPerDay;
          if (dow === 0 || dow === 6) weekends.push({ x, w: pxPerDay });
          const wd = dt.toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' });
          bottom.push({ x, w: pxPerDay, label: `${wd} ${dt.getUTCDate()}`, isMajor: dow === 1 });
        }
      } else {
        // Week: ticks on Mondays
        for (let d = 0; d < totalDays; d++) {
          const iso = addDaysIso(rangeStart, d);
          const dt = parseIsoDateUtc(iso);
          const dow = dt.getUTCDay();
          const x = d * pxPerDay;
          if (dow === 0 || dow === 6) weekends.push({ x, w: pxPerDay });
          if (dow === 1 || d === 0) {
            bottom.push({
              x,
              w: pxPerDay * 7,
              label: `${formatMonthShort(dt)} ${dt.getUTCDate()}`,
              isMajor: true,
            });
          }
        }
      }
    } else if (zoom === 'month') {
      // Top band: years
      let yr = startUtc.getUTCFullYear();
      const endYr = endUtc.getUTCFullYear();
      while (yr <= endYr) {
        const yStart = new Date(Date.UTC(yr, 0, 1));
        const yNext = new Date(Date.UTC(yr + 1, 0, 1));
        const segStart = yStart < startUtc ? startUtc : yStart;
        const segEnd = yNext > endUtc ? addDaysIso(rangeEnd, 1) : formatUtcIsoDate(yNext);
        const x = dateToX(formatUtcIsoDate(segStart));
        const x2 = dateToX(segEnd);
        top.push({ x, w: Math.max(0, x2 - x), label: String(yr) });
        yr += 1;
      }

      // Bottom band: months
      let cur = new Date(Date.UTC(startUtc.getUTCFullYear(), startUtc.getUTCMonth(), 1));
      while (cur <= endUtc) {
        const next = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 1));
        const x = dateToX(formatUtcIsoDate(cur < startUtc ? startUtc : cur));
        const x2 = dateToX(next > endUtc ? addDaysIso(rangeEnd, 1) : formatUtcIsoDate(next));
        bottom.push({ x, w: Math.max(0, x2 - x), label: formatMonthShort(cur), isMajor: true });
        cur = next;
      }
    } else {
      // Quarter: top band = years, bottom band = Q1..Q4
      let yr = startUtc.getUTCFullYear();
      const endYr = endUtc.getUTCFullYear();
      while (yr <= endYr) {
        const yStart = new Date(Date.UTC(yr, 0, 1));
        const yNext = new Date(Date.UTC(yr + 1, 0, 1));
        const segStart = yStart < startUtc ? startUtc : yStart;
        const segEnd = yNext > endUtc ? addDaysIso(rangeEnd, 1) : formatUtcIsoDate(yNext);
        const x = dateToX(formatUtcIsoDate(segStart));
        const x2 = dateToX(segEnd);
        top.push({ x, w: Math.max(0, x2 - x), label: String(yr) });

        for (let q = 0; q < 4; q++) {
          const qStart = new Date(Date.UTC(yr, q * 3, 1));
          const qNext = new Date(Date.UTC(yr, q * 3 + 3, 1));
          if (qNext <= startUtc || qStart > endUtc) continue;
          const qx = dateToX(formatUtcIsoDate(qStart < startUtc ? startUtc : qStart));
          const qx2 = dateToX(qNext > endUtc ? addDaysIso(rangeEnd, 1) : formatUtcIsoDate(qNext));
          bottom.push({ x: qx, w: Math.max(0, qx2 - qx), label: `Q${q + 1}`, isMajor: true });
        }
        yr += 1;
      }
    }

    return { topTicks: top, bottomTicks: bottom, weekendBands: weekends };
  }, [dateToX, pxPerDay, rangeEnd, rangeStart, totalDays, zoom]);

  const scrollToDate = useCallback(
    (iso: string, behavior: ScrollBehavior = 'smooth') => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      const targetX = dateToX(iso);
      const visibleW = Math.max(240, scroller.clientWidth - 270);
      const nextLeft = Math.max(0, targetX - visibleW * 0.25);
      scroller.scrollTo({ left: nextLeft, behavior });
    },
    [dateToX]
  );

  // Scroll to today when mounting or changing zoom scale
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => scrollToDate(todayIso, 'auto'));
    return () => window.cancelAnimationFrame(raf);
  }, [zoom, project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Compute effective dates for an item (applying active drag preview)
  const getEffectiveRange = useCallback(
    (item: GanttItem): { startDate: string; endDate: string } => {
      if (!dragState || dragState.itemId !== item.id || dragState.deltaDays === 0) {
        return { startDate: item.startDate, endDate: item.endDate };
      }
      if (dragState.mode === 'move') {
        return {
          startDate: addDaysIso(dragState.originStart, dragState.deltaDays),
          endDate: item.kind === 'milestone'
            ? addDaysIso(dragState.originStart, dragState.deltaDays)
            : addDaysIso(dragState.originEnd, dragState.deltaDays),
        };
      }
      if (dragState.mode === 'resize-left') {
        const candidate = addDaysIso(dragState.originStart, dragState.deltaDays);
        return {
          startDate: candidate > dragState.originEnd ? dragState.originEnd : candidate,
          endDate: dragState.originEnd,
        };
      }
      const candidate = addDaysIso(dragState.originEnd, dragState.deltaDays);
      return {
        startDate: dragState.originStart,
        endDate: candidate < dragState.originStart ? dragState.originStart : candidate,
      };
    },
    [dragState]
  );

  // Geometry lookup for dependency connectors
  const itemGeomMap = useMemo(() => {
    const map = new Map<string, { x1: number; x2: number; cy: number; kind: GanttItemKind }>();
    for (const row of visibleRows) {
      if (row.type !== 'item') continue;
      const { startDate, endDate } = getEffectiveRange(row.item);
      const cy = row.y + ROW_H / 2;
      if (row.item.kind === 'milestone') {
        const cx = dateToX(startDate) + pxPerDay / 2;
        map.set(row.item.id, { x1: cx - 10, x2: cx + 10, cy, kind: 'milestone' });
      } else {
        const x1 = dateToX(startDate);
        const dur = Math.max(1, diffDaysIso(startDate, endDate) + 1);
        const w = Math.max(14, dur * pxPerDay);
        map.set(row.item.id, { x1, x2: x1 + w, cy, kind: row.item.kind });
      }
    }
    return map;
  }, [dateToX, getEffectiveRange, pxPerDay, visibleRows]);

  const startDrag = (e: React.PointerEvent, item: GanttItem, mode: DragState['mode']) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(item.id);
    setConfirmDeleteId(null);
    suppressNextClickRef.current = false;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture
    }
    setDragState({
      mode,
      itemId: item.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      originStart: item.startDate,
      originEnd: item.endDate,
      deltaDays: 0,
      moved: false,
    });
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startClientX;
    const deltaDays = Math.round(dx / pxPerDay);
    const moved = dragState.moved || Math.abs(dx) >= 4 || deltaDays !== 0;
    if (deltaDays !== dragState.deltaDays || moved !== dragState.moved) {
      setDragState({ ...dragState, deltaDays, moved });
    }
  };

  const handleSvgPointerUp = () => {
    if (!dragState) return;
    if (svgRef.current?.hasPointerCapture(dragState.pointerId)) {
      try {
        svgRef.current.releasePointerCapture(dragState.pointerId);
      } catch {
        // Ignore if already released
      }
    }
    if (dragState.deltaDays !== 0) {
      const target = items.find((i) => i.id === dragState.itemId);
      if (target) {
        const nextRange = getEffectiveRange(target);
        commitItems(
          items.map((it) =>
            it.id === target.id
              ? { ...it, startDate: nextRange.startDate, endDate: nextRange.endDate }
              : it
          )
        );
      }
    }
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
        // Ignore
      }
    }
    suppressNextClickRef.current = false;
    setDragState(null);
  };

  const handleSvgBackgroundClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setSelectedId(null);
    setConfirmDeleteId(null);
  };

  const updateItem = (id: string, patch: Partial<GanttItem>) => {
    commitItems(
      items.map((it) => {
        if (it.id !== id) return it;
        const kind = patch.kind ?? it.kind;
        const startDate = patch.startDate && isValidIsoDate(patch.startDate) ? patch.startDate : it.startDate;
        let endDate = patch.endDate && isValidIsoDate(patch.endDate) ? patch.endDate : it.endDate;
        if (kind === 'milestone') {
          endDate = startDate;
        } else if (diffDaysIso(startDate, endDate) < 0) {
          endDate = startDate;
        }
        const progress =
          patch.progress !== undefined
            ? Math.min(100, Math.max(0, Math.round(patch.progress)))
            : it.progress;
        return { ...it, ...patch, kind, startDate, endDate, progress };
      })
    );
  };

  const deleteItem = (id: string) => {
    commitItems(
      items
        .filter((it) => it.id !== id)
        .map((it) =>
          it.dependencyIds?.includes(id)
            ? { ...it, dependencyIds: it.dependencyIds.filter((d) => d !== id) }
            : it
        )
    );
    if (selectedId === id) setSelectedId(null);
    setConfirmDeleteId(null);
  };

  const duplicateItem = (item: GanttItem) => {
    const copy: GanttItem = {
      ...item,
      id: `gi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${item.title} (Copy)`,
      startDate: addDaysIso(item.startDate, 3),
      endDate: item.kind === 'milestone' ? addDaysIso(item.startDate, 3) : addDaysIso(item.endDate, 3),
      linkedComponentId: undefined,
      linkedTaskId: undefined,
      dependencyIds: [],
    };
    commitItems([...items, copy]);
    setSelectedId(copy.id);
    setConfirmDeleteId(null);
  };

  const getDownstreamIds = (allItems: GanttItem[], rootId: string): Set<string> => {
    const downstream = new Set<string>();
    const queue: string[] = [rootId];
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const candidate of allItems) {
        if (
          candidate.id !== rootId &&
          !downstream.has(candidate.id) &&
          candidate.dependencyIds?.includes(current)
        ) {
          downstream.add(candidate.id);
          queue.push(candidate.id);
        }
      }
    }
    return downstream;
  };

  const shiftDownstream = (rootId: string, deltaDays: number) => {
    if (deltaDays === 0) return;
    const downstream = getDownstreamIds(items, rootId);
    const affected = new Set<string>([rootId, ...downstream]);
    commitItems(
      items.map((it) => {
        if (!affected.has(it.id)) return it;
        const startDate = addDaysIso(it.startDate, deltaDays);
        const endDate = it.kind === 'milestone' ? startDate : addDaysIso(it.endDate, deltaDays);
        return { ...it, startDate, endDate };
      })
    );
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    if (!title) return;
    const start = isValidIsoDate(draftStart) ? draftStart : todayIso;
    const end =
      draftKind === 'milestone'
        ? start
        : isValidIsoDate(draftEnd) && diffDaysIso(start, draftEnd) >= 0
          ? draftEnd
          : addDaysIso(start, 6);

    const created: GanttItem = {
      id: `gi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      kind: draftKind,
      startDate: start,
      endDate: end,
      progress: 0,
      color: draftColor,
      dependencyIds: [],
      notes: '',
    };
    commitItems([...items, created]);
    setSelectedId(created.id);
    setCollapsed((prev) => ({ ...prev, [draftKind]: false }));
    setDraftTitle('');
    setShowAddForm(false);
    window.requestAnimationFrame(() => scrollToDate(start));
  };

  const handleSyncFromProject = () => {
    const generated = createDefaultTimeline(project, { anchorDate: timeline.anchorDate });
    const existingIds = new Set(items.map((i) => i.id));
    const existingCompIds = new Set(items.map((i) => i.linkedComponentId).filter(Boolean));
    const existingTaskIds = new Set(items.map((i) => i.linkedTaskId).filter(Boolean));

    const additions: GanttItem[] = [];
    for (const cand of generated.items) {
      if (cand.linkedComponentId && existingCompIds.has(cand.linkedComponentId)) continue;
      if (cand.linkedTaskId && existingTaskIds.has(cand.linkedTaskId)) continue;
      if (cand.kind === 'phase' && existingIds.has(cand.id)) continue;
      additions.push(cand);
    }

    // Also refresh completion progress on linked tasks/components
    const compMap = new Map((project.components || []).map((c) => [c.id, c]));
    const taskMap = new Map((project.maintenanceTasks || []).map((t) => [t.id, t]));
    let syncedCount = 0;
    const refreshed = items.map((it) => {
      if (it.linkedComponentId && compMap.has(it.linkedComponentId)) {
        const comp = compMap.get(it.linkedComponentId)!;
        const nextProg = comp.isReadyOrInstalled ? 100 : 0;
        if (nextProg !== it.progress) {
          syncedCount += 1;
          return { ...it, progress: nextProg, color: comp.isReadyOrInstalled ? ('emerald' as const) : it.color };
        }
      }
      if (it.linkedTaskId && taskMap.has(it.linkedTaskId)) {
        const task = taskMap.get(it.linkedTaskId)!;
        const st = getTaskStatus(task);
        const nextProg = st === 'completed' ? 100 : st === 'in_progress' ? 50 : 0;
        if (nextProg !== it.progress) {
          syncedCount += 1;
          return { ...it, progress: nextProg };
        }
      }
      return it;
    });

    if (additions.length > 0 || syncedCount > 0) {
      commitItems([...refreshed, ...additions]);
      const parts: string[] = [];
      if (additions.length > 0) parts.push(`added ${additions.length} new`);
      if (syncedCount > 0) parts.push(`updated ${syncedCount} status`);
      setSyncNotice(`Synced (${parts.join(', ')})`);
    } else {
      setSyncNotice('Already up to date');
    }
    window.setTimeout(() => setSyncNotice(null), 3500);
  };

  const handleResetTimeline = () => {
    const fresh = createDefaultTimeline(project);
    onChangeTimeline(fresh);
    setSelectedId(null);
    setConfirmReset(false);
    setConfirmDeleteId(null);
    window.requestAnimationFrame(() => scrollToDate(todayIso));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'Escape') {
      setSelectedId(null);
      setConfirmDeleteId(null);
      setConfirmReset(false);
      return;
    }
    if (!selectedId) return;
    const selected = items.find((i) => i.id === selectedId);
    if (!selected) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const step = e.shiftKey ? 7 : 1;
      const delta = e.key === 'ArrowLeft' ? -step : step;
      updateItem(selected.id, {
        startDate: addDaysIso(selected.startDate, delta),
        endDate: selected.kind === 'milestone' ? addDaysIso(selected.startDate, delta) : addDaysIso(selected.endDate, delta),
      });
    }
  };

  // Summary metrics
  const stats = useMemo(() => {
    const phases = items.filter((i) => i.kind === 'phase');
    const milestones = items.filter((i) => i.kind === 'milestone');
    const maintenance = items.filter((i) => i.kind === 'maintenance');
    const avgPhaseProgress = phases.length
      ? Math.round(phases.reduce((sum, p) => sum + p.progress, 0) / phases.length)
      : 0;
    const completedPhases = phases.filter((p) => p.progress >= 100).length;
    const deliveredMilestones = milestones.filter((m) => m.progress >= 100).length;
    const upcomingMilestone = milestones
      .filter((m) => m.progress < 100)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];

    let spanStart = '';
    let spanEnd = '';
    let spanDays = 0;
    if (items.length > 0) {
      spanStart = items.reduce((min, i) => (i.startDate < min ? i.startDate : min), items[0].startDate);
      spanEnd = items.reduce((max, i) => (i.endDate > max ? i.endDate : max), items[0].endDate);
      spanDays = Math.max(1, diffDaysIso(spanStart, spanEnd) + 1);
    }

    return {
      phasesCount: phases.length,
      milestonesCount: milestones.length,
      maintenanceCount: maintenance.length,
      avgPhaseProgress,
      completedPhases,
      deliveredMilestones,
      upcomingMilestone,
      spanStart,
      spanEnd,
      spanDays,
    };
  }, [items]);

  const selectedItem = useMemo(
    () => (selectedId ? items.find((i) => i.id === selectedId) || null : null),
    [items, selectedId]
  );

  const todayX = dateToX(todayIso) + pxPerDay / 2;
  const showTodayLine = todayX >= -10 && todayX <= timelineWidth + 10;

  // Weather 7-day markers on timeline header when available
  const weatherOverlays = useMemo<Array<{ day: WeatherDayForecast; x: number; w: number; color: string }>>(() => {
    if (!weatherForecast?.daily?.length || zoom === 'quarter') return [];
    return weatherForecast.daily
      .filter((d) => isValidIsoDate(d.date) && d.date >= rangeStart && d.date <= rangeEnd)
      .map((day) => {
        const isFrost = day.frostRisk === 'freeze' || day.frostRisk === 'frost';
        const color = isFrost
          ? isDark ? '#38bdf8' : '#0284c7'
          : day.constructionRating === 'avoid'
            ? isDark ? '#fb7185' : '#e11d48'
            : day.constructionRating === 'caution'
              ? isDark ? '#fbbf24' : '#d97706'
              : isDark ? '#34d399' : '#059669';
        return {
          day,
          x: dateToX(day.date),
          w: Math.max(3, pxPerDay - (pxPerDay >= 10 ? 1 : 0)),
          color,
        };
      });
  }, [dateToX, isDark, pxPerDay, rangeEnd, rangeStart, weatherForecast, zoom]);

  const sheetBg = isDark ? '#1c1917' : '#ffffff';
  const headerBg = isDark ? '#221f1d' : '#f5f2eb';
  const groupBg = isDark ? '#262220' : '#f8f5ef';
  const gridLine = isDark ? '#292524' : '#ebe6dc';
  const majorLine = isDark ? '#3a3532' : '#dbd4c6';
  const weekendBg = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(28,25,23,0.03)';
  const labelMuted = isDark ? '#a8a29e' : '#57534e';
  const labelPrimary = isDark ? '#f5f5f4' : '#1c1917';
  const depStroke = isDark ? '#78716c' : '#a8a29e';
  const depSelectedStroke = isDark ? '#34d399' : '#047857';

  return (
    <section
      aria-label="Interactive Project Gantt Chart"
      className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-5 sm:p-6 shadow-sm dark:shadow-md space-y-5"
    >
      {/* Header & Primary Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <GanttChartSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>Project Timeline (Gantt)</span>
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums flex items-center gap-1.5 flex-wrap">
            <span>{stats.phasesCount} phases</span>
            <span aria-hidden="true">·</span>
            <span>{stats.milestonesCount} delivery milestones</span>
            <span aria-hidden="true">·</span>
            <span>{stats.maintenanceCount} maintenance</span>
            <span aria-hidden="true">·</span>
            <span>Drag bars to reschedule or drag edges to resize</span>
            {syncNotice && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">{syncNotice}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Kind Filter */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800"
            role="group"
            aria-label="Filter timeline categories"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'phase', label: 'Phases' },
                { id: 'milestone', label: 'Milestones' },
                { id: 'maintenance', label: 'Maintenance' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={kindFilter === opt.id}
                onClick={() => setKindFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  kindFilter === opt.id
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Zoom Scale */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg bg-paper-200/80 dark:bg-stone-950/80 border border-paper-300 dark:border-stone-800"
            role="group"
            aria-label="Timeline zoom scale"
          >
            {(['day', 'week', 'month', 'quarter'] as const).map((scale) => (
              <button
                key={scale}
                type="button"
                aria-pressed={zoom === scale}
                onClick={() => setZoom(scale)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  zoom === scale
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {ZOOM_CONFIG[scale].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollToDate(todayIso, 'smooth')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0"
            title="Jump to today"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Today</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDependencies((v) => !v)}
            aria-pressed={showDependencies}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
              showDependencies
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 border-paper-300 dark:border-stone-700'
            }`}
            title="Toggle dependency arrows"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Links</span>
          </button>

          <button
            type="button"
            onClick={handleSyncFromProject}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0"
            title="Pull newly added guide steps, components, and maintenance tasks without overwriting existing dates"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs">
              <span className="text-rose-800 dark:text-rose-200 font-medium whitespace-nowrap">Reset?</span>
              <button
                type="button"
                onClick={handleResetTimeline}
                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium whitespace-nowrap"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-1.5 py-0.5 text-stone-700 dark:text-stone-300 hover:underline whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="p-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 transition-colors shrink-0"
              title="Rebuild default schedule from project data"
              aria-label="Reset timeline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setDraftStart(todayIso);
              setDraftEnd(addDaysIso(todayIso, 6));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Inline Add Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddItem}
          className="pt-4 border-t border-paper-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end text-xs"
        >
          <div className="lg:col-span-4">
            <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Title</label>
            <input
              type="text"
              required
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={draftKind === 'milestone' ? 'e.g. Deliver: Inverter & Conduit' : 'e.g. Phase 6: Final Inspection'}
              maxLength={100}
              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Track</label>
            <select
              value={draftKind}
              onChange={(e) => {
                const next = e.target.value as GanttItemKind;
                setDraftKind(next);
                setDraftColor(next === 'milestone' ? 'amber' : next === 'maintenance' ? 'sky' : 'emerald');
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <option value="phase">Project Phase</option>
              <option value="milestone">Delivery Milestone</option>
              <option value="maintenance">Maintenance Task</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
              {draftKind === 'milestone' ? 'Target Date' : 'Start Date'}
            </label>
            <input
              type="date"
              required
              value={draftStart}
              onChange={(e) => {
                setDraftStart(e.target.value);
                if (draftEnd < e.target.value) setDraftEnd(e.target.value);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            />
          </div>
          <div className="lg:col-span-2">
            {draftKind !== 'milestone' ? (
              <>
                <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">End Date</label>
                <input
                  type="date"
                  required
                  min={draftStart}
                  value={draftEnd}
                  onChange={(e) => setDraftEnd(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </>
            ) : (
              <div className="text-[11px] text-stone-500 dark:text-stone-400 pb-2">Single-day diamond marker</div>
            )}
          </div>
          <div className="lg:col-span-2 flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-lg text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors whitespace-nowrap"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Unboxed 4-Column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-3.5 border-y border-paper-200 dark:border-stone-800">
        <div className="min-w-0">
          <span className="block text-[11px] text-stone-600 dark:text-stone-400">Schedule span</span>
          <span className="block text-sm font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100 mt-1 truncate">
            {items.length > 0 ? `${formatShortDate(stats.spanStart)} – ${formatShortDate(stats.spanEnd)}` : '—'}
          </span>
          <span className="block text-[11px] text-stone-600 dark:text-stone-400 mt-0.5 tabular-nums">
            {items.length > 0 ? `${stats.spanDays} days total` : 'No items scheduled'}
          </span>
        </div>

        <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
          <span className="block text-[11px] text-stone-600 dark:text-stone-400">Phase progress</span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {stats.avgPhaseProgress}%
            </span>
            <span className="text-[11px] tabular-nums text-stone-600 dark:text-stone-400">
              {stats.completedPhases}/{stats.phasesCount} complete
            </span>
          </div>
        </div>

        <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
          <span className="block text-[11px] text-stone-600 dark:text-stone-400">Deliveries ready</span>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-lg font-bold font-mono tabular-nums text-stone-900 dark:text-stone-100">
              {stats.deliveredMilestones}/{stats.milestonesCount}
            </span>
            <span className="text-[11px] text-stone-600 dark:text-stone-400">milestones</span>
          </div>
        </div>

        <div className="min-w-0 lg:border-l lg:border-paper-200 lg:dark:border-stone-800 lg:pl-4">
          <span className="block text-[11px] text-stone-600 dark:text-stone-400">Next delivery</span>
          {stats.upcomingMilestone ? (
            <>
              <span className="block text-sm font-semibold text-stone-900 dark:text-stone-100 mt-1 truncate">
                {stats.upcomingMilestone.title.replace(/^Deliver:\s*/i, '')}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                {formatShortDate(stats.upcomingMilestone.startDate)}
              </span>
            </>
          ) : (
            <span className="block text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-1">
              All delivered
            </span>
          )}
        </div>
      </div>

      {/* Interactive Gantt Surface */}
      {items.length === 0 ? (
        <div className="py-12 text-center space-y-3 text-xs text-stone-600 dark:text-stone-400">
          <CalendarClock className="w-7 h-7 mx-auto text-stone-500 dark:text-stone-400" />
          <p>No phases, delivery milestones, or maintenance tasks on this timeline yet.</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleResetTimeline}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors"
            >
              Generate from project
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="px-3.5 py-2 rounded-lg bg-white dark:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
            >
              Add Item
            </button>
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          aria-label="Scrollable Gantt timeline"
          className="overflow-x-auto rounded-xl border border-paper-300 dark:border-stone-800 bg-white dark:bg-stone-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <div className="flex items-start min-w-max">
            {/* Sticky Left Task Column */}
            <div className="sticky left-0 z-20 w-[230px] sm:w-[275px] shrink-0 bg-paper-50 dark:bg-stone-850 border-r border-paper-300 dark:border-stone-800">
              {/* Left Header */}
              <div className="h-[54px] box-border px-3.5 flex items-center justify-between border-b border-paper-300 dark:border-stone-800 bg-paper-100 dark:bg-stone-850 text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                <span>Task / Milestone</span>
                <span className="font-mono tabular-nums text-stone-500 dark:text-stone-400">Dates</span>
              </div>

              {/* Left Rows */}
              {visibleRows.map((row) => {
                if (row.type === 'group') {
                  const meta = GROUPS.find((g) => g.kind === row.kind)!;
                  const Icon = meta.icon;
                  const isCollapsed = collapsed[row.kind];
                  return (
                    <button
                      key={`grp-${row.kind}`}
                      type="button"
                      onClick={() => setCollapsed((prev) => ({ ...prev, [row.kind]: !prev[row.kind] }))}
                      aria-expanded={!isCollapsed}
                      className="w-full h-[34px] box-border px-3 flex items-center justify-between gap-2 border-b border-paper-200 dark:border-stone-800 bg-paper-100/75 dark:bg-stone-900/70 hover:bg-paper-200/70 dark:hover:bg-stone-800/70 text-left transition-colors"
                    >
                      <span className="flex items-center gap-1.5 min-w-0 text-[11px] font-semibold text-stone-800 dark:text-stone-200">
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                        )}
                        <Icon className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400 shrink-0" />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-stone-500 dark:text-stone-400 shrink-0">
                        {row.count}
                      </span>
                    </button>
                  );
                }

                const it = row.item;
                const isSelected = selectedId === it.id;
                const isHovered = hoveredId === it.id;
                const eff = getEffectiveRange(it);
                const swatch = BAR_PALETTE[it.color || 'emerald'].swatchClass;

                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(it.id);
                      setConfirmDeleteId(null);
                      scrollToDate(it.startDate, 'smooth');
                    }}
                    onMouseEnter={() => setHoveredId(it.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className={`w-full h-[44px] box-border px-3 flex items-center justify-between gap-2 border-b border-paper-200 dark:border-stone-800 text-left transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/50'
                        : isHovered
                          ? 'bg-paper-100 dark:bg-stone-800/50'
                          : 'bg-paper-50 dark:bg-stone-850'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`shrink-0 ${swatch} ${
                          it.kind === 'milestone' ? 'w-2 h-2 rotate-45' : 'w-2 h-2 rounded-[2px]'
                        }`}
                      />
                      <span className="truncate text-xs font-medium text-stone-900 dark:text-stone-100">
                        {it.title}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-stone-600 dark:text-stone-400 shrink-0 whitespace-nowrap">
                      {it.kind === 'milestone' ? formatShortDate(eff.startDate) : `${it.progress}%`}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right SVG Timeline Canvas */}
            <svg
              ref={svgRef}
              width={timelineWidth}
              height={totalHeight}
              viewBox={`0 0 ${timelineWidth} ${totalHeight}`}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerCancel}
              onClick={handleSvgBackgroundClick}
              role="img"
              aria-label={`Gantt chart showing ${items.length} scheduled items from ${rangeStart} to ${rangeEnd}`}
              className={`block shrink-0 select-none touch-none ${
                dragState?.mode === 'move'
                  ? 'cursor-grabbing'
                  : dragState
                    ? 'cursor-ew-resize'
                    : 'cursor-default'
              }`}
            >
              <defs>
                <marker id={arrowMarkerId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                  <path d="M 0 1 L 7 4 L 0 7 z" fill={depStroke} />
                </marker>
                <marker id={arrowSelectedId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                  <path d="M 0 1 L 7 4 L 0 7 z" fill={depSelectedStroke} />
                </marker>
              </defs>

              {/* Base sheet */}
              <rect x={0} y={0} width={timelineWidth} height={totalHeight} fill={sheetBg} />

              {/* Weekend shading */}
              {weekendBands.map((b, i) => (
                <rect key={i} x={b.x} y={HEADER_H} width={b.w} height={totalHeight - HEADER_H} fill={weekendBg} />
              ))}

              {/* Row backgrounds & horizontal rules */}
              {visibleRows.map((row) => {
                const isGroup = row.type === 'group';
                const isSelected = row.type === 'item' && selectedId === row.item.id;
                const isHovered = row.type === 'item' && hoveredId === row.item.id;
                const fill = isGroup
                  ? groupBg
                  : isSelected
                    ? isDark ? 'rgba(6, 78, 59, 0.28)' : 'rgba(209, 250, 229, 0.45)'
                    : isHovered
                      ? isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(28, 25, 23, 0.025)'
                      : 'transparent';
                return (
                  <g key={isGroup ? `bg-g-${row.kind}` : `bg-i-${row.item.id}`}>
                    {fill !== 'transparent' && (
                      <rect x={0} y={row.y} width={timelineWidth} height={row.height} fill={fill} />
                    )}
                    <line
                      x1={0}
                      y1={row.y + row.height}
                      x2={timelineWidth}
                      y2={row.y + row.height}
                      stroke={gridLine}
                      strokeWidth={1}
                    />
                  </g>
                );
              })}

              {/* Vertical gridlines */}
              {bottomTicks.map((t, i) => (
                <line
                  key={`vl-${i}`}
                  x1={t.x}
                  y1={HEADER_H}
                  x2={t.x}
                  y2={totalHeight}
                  stroke={t.isMajor ? majorLine : gridLine}
                  strokeWidth={t.isMajor ? 1 : 0.75}
                />
              ))}

              {/* Header background */}
              <rect x={0} y={0} width={timelineWidth} height={HEADER_H} fill={headerBg} />
              <line x1={0} y1={26} x2={timelineWidth} y2={26} stroke={majorLine} strokeWidth={1} />
              <line x1={0} y1={HEADER_H} x2={timelineWidth} y2={HEADER_H} stroke={majorLine} strokeWidth={1} />

              {/* Top band ticks */}
              {topTicks.map((t, i) => (
                <g key={`tt-${i}`}>
                  <line x1={t.x} y1={0} x2={t.x} y2={26} stroke={majorLine} strokeWidth={1} />
                  {t.w >= 34 && (
                    <text x={t.x + 8} y={17} fill={labelPrimary} fontSize={11} fontWeight={600}>
                      {t.label}
                    </text>
                  )}
                </g>
              ))}

              {/* Bottom band ticks */}
              {bottomTicks.map((t, i) => (
                <g key={`bt-${i}`}>
                  <line x1={t.x} y1={26} x2={t.x} y2={HEADER_H} stroke={gridLine} strokeWidth={1} />
                  {t.w >= 18 && (
                    <text
                      x={zoom === 'day' ? t.x + t.w / 2 : t.x + 6}
                      y={43}
                      textAnchor={zoom === 'day' ? 'middle' : 'start'}
                      fill={labelMuted}
                      fontSize={10}
                      className="font-mono"
                    >
                      {t.label}
                    </text>
                  )}
                </g>
              ))}

              {/* Optional 7-day weather window indicator strip along header bottom */}
              {weatherOverlays.map((ov) => (
                <rect
                  key={`wx-${ov.day.date}`}
                  x={ov.x}
                  y={HEADER_H - 4}
                  width={ov.w}
                  height={4}
                  fill={ov.color}
                  opacity={0.9}
                >
                  <title>
                    {`${formatShortDate(ov.day.date)}: ${ov.day.headline} (${Math.round(ov.day.minTempC)}°/${Math.round(ov.day.maxTempC)}°C, ${ov.day.precipProbPct}% rain)`}
                  </title>
                </rect>
              ))}

              {/* Dependency connectors */}
              {showDependencies &&
                visibleRows.map((row) => {
                  if (row.type !== 'item' || !row.item.dependencyIds?.length) return null;
                  const to = itemGeomMap.get(row.item.id);
                  if (!to) return null;
                  return row.item.dependencyIds.map((predId) => {
                    const from = itemGeomMap.get(predId);
                    if (!from) return null;
                    const highlighted = selectedId === row.item.id || selectedId === predId;
                    const startX = from.x2 + 1;
                    const endX = to.x1 - 2;
                    const gap = 10;
                    const d =
                      endX >= startX + gap
                        ? `M ${startX} ${from.cy} H ${startX + Math.min(gap, (endX - startX) / 2)} V ${to.cy} H ${endX}`
                        : `M ${startX} ${from.cy} H ${startX + gap} V ${from.cy + (to.cy >= from.cy ? ROW_H / 2 - 4 : -(ROW_H / 2 - 4))} H ${endX - gap} V ${to.cy} H ${endX}`;
                    return (
                      <path
                        key={`dep-${predId}-${row.item.id}`}
                        d={d}
                        fill="none"
                        stroke={highlighted ? depSelectedStroke : depStroke}
                        strokeWidth={highlighted ? 1.75 : 1.15}
                        opacity={selectedId && !highlighted ? 0.35 : 0.9}
                        markerEnd={`url(#${highlighted ? arrowSelectedId : arrowMarkerId})`}
                        pointerEvents="none"
                      />
                    );
                  });
                })}

              {/* Today vertical line */}
              {showTodayLine && (
                <g pointerEvents="none">
                  <line
                    x1={todayX}
                    y1={HEADER_H}
                    x2={todayX}
                    y2={totalHeight}
                    stroke={isDark ? '#34d399' : '#059669'}
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                  />
                  <rect
                    x={todayX - 20}
                    y={HEADER_H - 16}
                    width={40}
                    height={14}
                    rx={3}
                    fill={isDark ? '#059669' : '#047857'}
                  />
                  <text
                    x={todayX}
                    y={HEADER_H - 6}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={9}
                    fontWeight={600}
                  >
                    Today
                  </text>
                </g>
              )}

              {/* Bars & Milestone Diamonds */}
              {visibleRows.map((row) => {
                if (row.type !== 'item') return null;
                const item = row.item;
                const eff = getEffectiveRange(item);
                const palette = BAR_PALETTE[item.color || 'emerald'][isDark ? 'dark' : 'light'];
                const isSelected = selectedId === item.id;
                const isDragging = dragState?.itemId === item.id;
                const cy = row.y + ROW_H / 2;
                const durationDays = Math.max(1, diffDaysIso(eff.startDate, eff.endDate) + 1);
                const outlineColor = isSelected ? (isDark ? '#f5f5f4' : '#1c1917') : palette.stroke;

                if (item.kind === 'milestone') {
                  const cx = dateToX(eff.startDate) + pxPerDay / 2;
                  const r = 9;
                  return (
                    <g
                      key={`bar-${item.id}`}
                      onPointerDown={(e) => startDrag(e, item, 'move')}
                      onMouseEnter={() => setHoveredId(item.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={(e) => {
                        suppressNextClickRef.current = false;
                        e.stopPropagation();
                      }}
                      className={isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                    >
                      <title>{`${item.title} — ${formatShortDate(eff.startDate)} (${item.progress >= 100 ? 'Delivered' : 'Scheduled'})`}</title>
                      <polygon
                        points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
                        fill={item.progress >= 100 ? palette.fill : palette.track}
                        stroke={outlineColor}
                        strokeWidth={isSelected ? 2.25 : 1.75}
                        className={`pt-milestone-marker ${item.progress >= 100 ? 'pt-milestone-marker-done' : ''}`}
                      />
                      <text
                        x={cx + r + 8}
                        y={cy + 3.5}
                        fill={labelPrimary}
                        fontSize={11}
                        fontWeight={isSelected ? 600 : 500}
                        pointerEvents="none"
                      >
                        {isDragging ? formatShortDate(eff.startDate) : truncateText(item.title.replace(/^Deliver:\s*/i, ''), 28)}
                      </text>
                    </g>
                  );
                }

                const barX = dateToX(eff.startDate);
                const barW = Math.max(16, durationDays * pxPerDay);
                const barH = 24;
                const barY = cy - barH / 2;
                const fillW = Math.round((barW * item.progress) / 100);
                const innerLabel = truncateText(item.title, Math.floor((barW - 18) / 6.3));
                const showInside = barW >= 78 && innerLabel.length >= 5;

                return (
                  <g
                    key={`bar-${item.id}`}
                    onMouseEnter={() => setHoveredId(item.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={(e) => {
                      suppressNextClickRef.current = false;
                      e.stopPropagation();
                    }}
                  >
                    <title>
                      {`${item.title} — ${formatRangeDate(eff.startDate, eff.endDate, item.kind)} (${durationDays}d) · ${item.progress}%`}
                    </title>

                    {/* Track body (move handle) */}
                    <g
                      onPointerDown={(e) => startDrag(e, item, 'move')}
                      className={isDragging ? 'cursor-grabbing' : 'cursor-grab'}
                    >
                      <rect
                        x={barX}
                        y={barY}
                        width={barW}
                        height={barH}
                        rx={5}
                        fill={palette.track}
                        stroke={outlineColor}
                        strokeWidth={isSelected ? 2 : 1.25}
                      />
                      {fillW > 2 && (
                        <>
                          <rect
                            x={barX + 0.75}
                            y={barY + 0.75}
                            width={Math.max(0, fillW - 1.5)}
                            height={barH - 1.5}
                            rx={4}
                            fill={palette.fill}
                            fillOpacity={isDark ? 0.24 : 0.16}
                            pointerEvents="none"
                            className={isDragging ? undefined : 'pt-progress-svg-fill'}
                          />
                          <rect
                            x={barX + 1.5}
                            y={barY + barH - 4.5}
                            width={Math.max(0, fillW - 3)}
                            height={3.25}
                            rx={1.5}
                            fill={palette.fill}
                            pointerEvents="none"
                            className={isDragging ? undefined : 'pt-progress-svg-fill'}
                          />
                        </>
                      )}
                      {showInside ? (
                        <text
                          x={barX + 9}
                          y={cy + 2.5}
                          fill={palette.text}
                          fontSize={10.5}
                          fontWeight={600}
                          pointerEvents="none"
                        >
                          {innerLabel}
                        </text>
                      ) : (
                        <text
                          x={barX + barW + 8}
                          y={cy + 3.5}
                          fill={labelMuted}
                          fontSize={10.5}
                          pointerEvents="none"
                        >
                          {isDragging ? `${formatRangeDate(eff.startDate, eff.endDate, item.kind)} (${durationDays}d)` : `${durationDays}d`}
                        </text>
                      )}
                    </g>

                    {/* Left & Right edge resize handles */}
                    <rect
                      x={barX - 2}
                      y={barY}
                      width={7}
                      height={barH}
                      fill="transparent"
                      onPointerDown={(e) => startDrag(e, item, 'resize-left')}
                      className="cursor-ew-resize"
                    />
                    <rect
                      x={barX + barW - 5}
                      y={barY}
                      width={7}
                      height={barH}
                      fill="transparent"
                      onPointerDown={(e) => startDrag(e, item, 'resize-right')}
                      className="cursor-ew-resize"
                    />

                    {/* Live floating date callout while dragging */}
                    {isDragging && showInside && (
                      <g pointerEvents="none">
                        <rect
                          x={barX}
                          y={Math.max(HEADER_H + 2, barY - 18)}
                          width={124}
                          height={15}
                          rx={3}
                          fill={isDark ? '#0c0a09' : '#1c1917'}
                        />
                        <text
                          x={barX + 62}
                          y={Math.max(HEADER_H + 12, barY - 8)}
                          textAnchor="middle"
                          fill="#f5f5f4"
                          fontSize={9}
                          className="font-mono"
                        >
                          {`${formatRangeDate(eff.startDate, eff.endDate, item.kind)} · ${durationDays}d`}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Selected Item Inspector (below chart to preserve full timeline width) */}
      {selectedItem && (
        <div className="pt-4 border-t border-paper-200 dark:border-stone-800 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className={`shrink-0 ${BAR_PALETTE[selectedItem.color || 'emerald'].swatchClass} ${
                  selectedItem.kind === 'milestone' ? 'w-2.5 h-2.5 rotate-45' : 'w-2.5 h-2.5 rounded-[2px]'
                }`}
              />
              <h3 className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                Editing: {selectedItem.title}
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-stone-600 dark:text-stone-400">
                {selectedItem.kind === 'milestone'
                  ? 'Milestone'
                  : `${Math.max(1, diffDaysIso(selectedItem.startDate, selectedItem.endDate) + 1)} days`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => duplicateItem(selectedItem)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 transition-colors"
              >
                <Copy className="w-3 h-3" />
                <span>Duplicate</span>
              </button>
              {confirmDeleteId === selectedItem.id ? (
                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800">
                  <button
                    type="button"
                    onClick={() => deleteItem(selectedItem.id)}
                    className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-1.5 py-0.5 text-stone-700 dark:text-stone-300 hover:underline"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedItem.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/60 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close inspector"
                className="p-1 text-stone-500 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-start">
            <div className="lg:col-span-4">
              <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Title</label>
              <input
                type="text"
                value={selectedItem.title}
                onChange={(e) => updateItem(selectedItem.id, { title: e.target.value })}
                maxLength={100}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Track</label>
              <select
                value={selectedItem.kind}
                onChange={(e) => updateItem(selectedItem.id, { kind: e.target.value as GanttItemKind })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <option value="phase">Project Phase</option>
                <option value="milestone">Delivery Milestone</option>
                <option value="maintenance">Maintenance Task</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                {selectedItem.kind === 'milestone' ? 'Date' : 'Start'}
              </label>
              <input
                type="date"
                value={selectedItem.startDate}
                onChange={(e) => updateItem(selectedItem.id, { startDate: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            <div className="lg:col-span-2">
              {selectedItem.kind !== 'milestone' ? (
                <>
                  <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">End</label>
                  <input
                    type="date"
                    min={selectedItem.startDate}
                    value={selectedItem.endDate}
                    onChange={(e) => updateItem(selectedItem.id, { endDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 font-mono tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  />
                </>
              ) : (
                <div className="pt-5">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-stone-800 dark:text-stone-200">
                    <input
                      type="checkbox"
                      checked={selectedItem.progress >= 100}
                      onChange={(e) => updateItem(selectedItem.id, { progress: e.target.checked ? 100 : 0 })}
                      className="rounded border-paper-300 dark:border-stone-700 accent-emerald-600"
                    />
                    <span>Delivered / ready</span>
                  </label>
                </div>
              )}
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Color</label>
              <div className="flex items-center gap-1.5 pt-1">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Set color ${c}`}
                    aria-pressed={selectedItem.color === c}
                    onClick={() => updateItem(selectedItem.id, { color: c })}
                    className={`w-5 h-5 rounded-md ${BAR_PALETTE[c].swatchClass} transition-transform ${
                      selectedItem.color === c
                        ? 'ring-2 ring-offset-2 ring-stone-900 dark:ring-stone-100 dark:ring-offset-stone-900 scale-105'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            {selectedItem.kind !== 'milestone' && (
              <div className="lg:col-span-4">
                <div className="flex items-center justify-between text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                  <span>Progress</span>
                  <span className="font-mono tabular-nums font-semibold text-stone-900 dark:text-stone-100">
                    {selectedItem.progress}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={selectedItem.progress}
                    onChange={(e) => updateItem(selectedItem.id, { progress: Number(e.target.value) })}
                    className="flex-1 accent-emerald-600"
                  />
                  {[0, 50, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => updateItem(selectedItem.id, { progress: pct })}
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums text-stone-700 dark:text-stone-300 hover:bg-paper-200 dark:hover:bg-stone-800"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="lg:col-span-4">
              <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Depends on</label>
              <div className="flex items-center gap-1.5 flex-wrap">
                <select
                  value=""
                  aria-label="Add predecessor dependency"
                  onChange={(e) => {
                    const predId = e.target.value;
                    if (!predId) return;
                    const current = selectedItem.dependencyIds || [];
                    if (!current.includes(predId) && !wouldCreateCycle(items, selectedItem.id, predId)) {
                      updateItem(selectedItem.id, { dependencyIds: [...current, predId] });
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <option value="">Add predecessor…</option>
                  {items
                    .filter(
                      (cand) =>
                        cand.id !== selectedItem.id &&
                        !(selectedItem.dependencyIds || []).includes(cand.id) &&
                        !wouldCreateCycle(items, selectedItem.id, cand.id)
                    )
                    .map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {truncateText(cand.title, 36)}
                      </option>
                    ))}
                </select>
                {(selectedItem.dependencyIds || []).map((depId) => {
                  const pred = items.find((i) => i.id === depId);
                  if (!pred) return null;
                  return (
                    <button
                      key={depId}
                      type="button"
                      onClick={() =>
                        updateItem(selectedItem.id, {
                          dependencyIds: (selectedItem.dependencyIds || []).filter((d) => d !== depId),
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-paper-200/80 dark:bg-stone-800 text-stone-800 dark:text-stone-200 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-300 text-[11px] transition-colors"
                      title="Remove dependency"
                    >
                      <span className="truncate max-w-[140px]">{pred.title}</span>
                      <X className="w-3 h-3 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={selectedItem.kind === 'milestone' ? 'lg:col-span-8' : 'lg:col-span-4'}>
              <label className="block text-[11px] text-stone-600 dark:text-stone-400 mb-1">Notes</label>
              <input
                type="text"
                value={selectedItem.notes || ''}
                onChange={(e) => updateItem(selectedItem.id, { notes: e.target.value })}
                placeholder="Supplier notes, curing requirements, inspection checklist…"
                maxLength={300}
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              />
            </div>

            {(() => {
              const downstreamCount = getDownstreamIds(items, selectedItem.id).size;
              return (
                <div className="lg:col-span-12 flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-paper-200 dark:border-stone-800">
                  <span className="text-[11px] text-stone-600 dark:text-stone-400">
                    {downstreamCount > 0
                      ? `Shift this item and ${downstreamCount} linked dependent${downstreamCount === 1 ? '' : 's'} together:`
                      : 'Shift this item schedule (no downstream dependents yet):'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {([-7, -1, 1, 7] as const).map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => shiftDownstream(selectedItem.id, delta)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-mono tabular-nums border border-paper-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
                        title={`Shift ${downstreamCount > 0 ? `this item and ${downstreamCount} dependent(s)` : 'this item'} by ${delta > 0 ? `+${delta}` : delta} day${Math.abs(delta) === 1 ? '' : 's'}`}
                      >
                        {delta > 0 ? `+${delta}d` : `${delta}d`}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Quiet Legend Footer */}
      <div className="flex items-center justify-between gap-3 flex-wrap text-[11px] text-stone-600 dark:text-stone-400 pt-1">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-3 h-2 rounded-[2px] bg-emerald-600 dark:bg-emerald-500" />
            <span>Phase / Maintenance</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2 h-2 rotate-45 bg-amber-600 dark:bg-amber-500" />
            <span>Delivery milestone</span>
          </span>
          {weatherOverlays.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="w-3 h-1 bg-sky-600 dark:bg-sky-400" />
              <span>7-day weather strip (frost / build rating)</span>
            </span>
          )}
        </div>
        <span>Arrow keys nudge selected item by 1 day (Shift + Arrow for 1 week)</span>
      </div>
    </section>
  );
};
