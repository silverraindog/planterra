import { MarkerColor, Project, ProjectLayout, isBudgetEnabled, normalizeBudgetConfig } from '../types/project';
import { ReportCurrencyContext } from './reportExportService';
import { formatMoney } from './currencyService';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MARKER_HEX: Record<MarkerColor, { fill: string; stroke: string; text: string }> = {
  emerald: { fill: '#d1fae5', stroke: '#059669', text: '#065f46' },
  amber: { fill: '#fef3c7', stroke: '#d97706', text: '#92400e' },
  sky: { fill: '#e0f2fe', stroke: '#0284c7', text: '#075985' },
  teal: { fill: '#ccfbf1', stroke: '#0d9488', text: '#115e59' },
  rose: { fill: '#ffe4e6', stroke: '#e11d48', text: '#9f1239' },
  violet: { fill: '#ede9fe', stroke: '#7c3aed', text: '#5b21b6' },
  stone: { fill: '#e7e5e4', stroke: '#57534e', text: '#292524' },
};

export function renderLayoutBlueprintSvg(layout: ProjectLayout): string {
  const cellPx = 36;
  const pad = 28;
  const cols = Math.max(4, Math.min(32, layout.cols || 12));
  const rows = Math.max(4, Math.min(24, layout.rows || 8));
  const gridW = cols * cellPx;
  const gridH = rows * cellPx;
  const svgW = gridW + pad * 2;
  const svgH = gridH + pad * 2;

  const lines: string[] = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" style="max-width:740px;height:auto;border:1px solid #d6d3d1;border-radius:8px;background:#fafaf9;">`,
  );

  // Grid cells
  for (let c = 0; c <= cols; c++) {
    const x = pad + c * cellPx;
    const major = c % 4 === 0;
    lines.push(
      `<line x1="${x}" y1="${pad}" x2="${x}" y2="${pad + gridH}" stroke="${major ? '#a8a29e' : '#e7e5e4'}" stroke-width="${major ? 1 : 0.75}" />`,
    );
    if (c < cols && (c % 2 === 0 || cols <= 12)) {
      lines.push(
        `<text x="${x + cellPx / 2}" y="${pad - 8}" text-anchor="middle" font-size="9" font-family="ui-monospace,monospace" fill="#57534e">${c * layout.cellSize}${escapeHtml(layout.unit)}</text>`,
      );
    }
  }
  for (let r = 0; r <= rows; r++) {
    const y = pad + r * cellPx;
    const major = r % 4 === 0;
    lines.push(
      `<line x1="${pad}" y1="${y}" x2="${pad + gridW}" y2="${y}" stroke="${major ? '#a8a29e' : '#e7e5e4'}" stroke-width="${major ? 1 : 0.75}" />`,
    );
    if (r < rows && (r % 2 === 0 || rows <= 10)) {
      lines.push(
        `<text x="${pad - 6}" y="${y + cellPx / 2 + 3}" text-anchor="end" font-size="9" font-family="ui-monospace,monospace" fill="#57534e">${r * layout.cellSize}</text>`,
      );
    }
  }

  lines.push(
    `<rect x="${pad}" y="${pad}" width="${gridW}" height="${gridH}" fill="none" stroke="#57534e" stroke-width="1.25" />`,
  );

  for (const m of layout.markers || []) {
    const colors = MARKER_HEX[m.color || 'emerald'] || MARKER_HEX.emerald;
    const x = pad + m.x * cellPx;
    const y = pad + m.y * cellPx;
    const w = Math.max(1, m.width) * cellPx;
    const h = Math.max(1, m.height) * cellPx;
    const cx = x + w / 2;
    const cy = y + h / 2;

    if (m.shape === 'circle') {
      lines.push(
        `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2 - 2}" ry="${h / 2 - 2}" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="1.5" />`,
      );
    } else if (m.shape === 'diamond') {
      lines.push(
        `<polygon points="${cx},${y + 2} ${x + w - 2},${cy} ${cx},${y + h - 2} ${x + 2},${cy}" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="1.5" />`,
      );
    } else {
      lines.push(
        `<rect x="${x + 2}" y="${y + 2}" width="${Math.max(4, w - 4)}" height="${Math.max(4, h - 4)}" rx="4" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="1.5" />`,
      );
    }

    const label = escapeHtml((m.label || 'Item').slice(0, 18));
    lines.push(
      `<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="10" font-weight="600" font-family="system-ui,sans-serif" fill="${colors.text}">${label}</text>`,
    );
  }

  lines.push('</svg>');
  return lines.join('\n');
}

export function generateFieldPacketHtml(project: Project, currencyCtx?: ReportCurrencyContext): string {
  const cfg = normalizeBudgetConfig(project.budgetConfig);
  const currency = currencyCtx?.displayCurrency || cfg.displayCurrency;
  const rate = currencyCtx?.exchangeRate || 1;
  const locale = currencyCtx?.locale;
  const fmt = (amount: number) => formatMoney((Number(amount) || 0) * rate, currency, { locale });

  const trackCosts = isBudgetEnabled(project);
  const totalEst = (project.materials || []).reduce((sum, m) => sum + (Number(m.estimatedCost) || 0), 0);
  const hasLayout = Boolean(project.layout && (project.layout.markers?.length || 0) > 0);
  const timelineItems = project.timeline?.items || [];

  const bomRows = (project.materials || [])
    .map(
      (m) => `
      <tr>
        <td class="check">${m.purchased ? '&#9745;' : '&#9744;'}</td>
        <td><strong>${escapeHtml(m.item)}</strong>${m.supplierOrSource ? `<div class="muted">${escapeHtml(m.supplierOrSource)}</div>` : ''}</td>
        <td>${escapeHtml(m.category)}</td>
        <td class="mono">${escapeHtml(m.quantity)}</td>
        ${trackCosts ? `<td class="mono right">${escapeHtml(fmt(m.estimatedCost))}</td>` : ''}
      </tr>`,
    )
    .join('');

  const scheduleRows = timelineItems.length > 0
    ? timelineItems
        .map(
          (item) => `
          <tr>
            <td><strong>${escapeHtml(item.title)}</strong></td>
            <td>${escapeHtml(item.kind)}</td>
            <td class="mono">${escapeHtml(item.startDate)}</td>
            <td class="mono">${escapeHtml(item.endDate)}</td>
            <td class="mono right">${Math.round(Number(item.progress) || 0)}%</td>
          </tr>`,
        )
        .join('')
    : (project.constructionGuide || [])
        .map(
          (step, idx) => `
          <tr>
            <td class="mono">Phase ${idx + 1}</td>
            <td colspan="4">${escapeHtml(step)}</td>
          </tr>`,
        )
        .join('');

  const riskRows = (project.risks || [])
    .map(
      (r) => `
      <tr>
        <td><span class="badge">${escapeHtml(r.severity)}</span></td>
        <td><strong>${escapeHtml(r.title)}</strong>${r.description ? `<div class="muted">${escapeHtml(r.description)}</div>` : ''}</td>
        <td>${escapeHtml(r.mitigation || '—')}</td>
      </tr>`,
    )
    .join('');

  const taskRows = (project.maintenanceTasks || [])
    .map(
      (t) => `
      <tr>
        <td class="check">${t.completed ? '&#9745;' : '&#9744;'}</td>
        <td><strong>${escapeHtml(t.title)}</strong>${t.instructions ? `<div class="muted">${escapeHtml(t.instructions)}</div>` : ''}</td>
        <td>${escapeHtml(t.season)}</td>
        <td>${escapeHtml(t.frequency)}</td>
        <td>${escapeHtml(t.priority)}</td>
      </tr>`,
    )
    .join('');

  const generatedDate = new Date().toLocaleDateString();

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(project.name)} — Field Packet</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color: #1c1917;
      margin: 0;
      padding: 28px;
      line-height: 1.45;
      background: #ffffff;
    }
    header {
      border-bottom: 2px solid #047857;
      padding-bottom: 14px;
      margin-bottom: 22px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
    }
    h1 { font-size: 22px; margin: 0 0 4px 0; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; color: #065f46; border-bottom: 1px solid #d6d3d1; padding-bottom: 4px; margin: 22px 0 10px 0; }
    .meta { font-size: 12px; color: #57534e; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #d6d3d1; border-radius: 6px; padding: 8px 10px; background: #fafaf9; }
    .kpi .label { font-size: 10px; text-transform: uppercase; color: #78716c; }
    .kpi .val { font-size: 14px; font-weight: 700; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e7e5e4; vertical-align: top; }
    th { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #57534e; background: #f5f5f4; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .right { text-align: right; }
    .check { width: 28px; text-align: center; font-size: 14px; }
    .muted { font-size: 11px; color: #57534e; margin-top: 2px; }
    .badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; border: 1px solid #d6d3d1; }
    .layout-wrap { margin-top: 8px; }
    section { break-inside: avoid; }
    @media print {
      body { padding: 12px; }
      @page { margin: 14mm; }
    }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(project.name)} — Field Packet</h1>
      <div class="meta">${escapeHtml(project.category)} · ${escapeHtml(project.location)} (${escapeHtml(project.hemisphere)} Hemisphere) · ${escapeHtml(project.dimensions)}</div>
    </div>
    <div class="meta mono">Prepared ${escapeHtml(generatedDate)}</div>
  </header>

  <div class="kpi-grid">
    <div class="kpi"><div class="label">Climate / Zone</div><div class="val">${escapeHtml(project.hardinessZoneOrClimate || 'Standard')}</div></div>
    <div class="kpi"><div class="label">BOM Items</div><div class="val">${(project.materials || []).length}</div></div>
    ${
      trackCosts
        ? `<div class="kpi"><div class="label">Est. Materials</div><div class="val mono">${escapeHtml(fmt(totalEst))}</div></div>`
        : `<div class="kpi"><div class="label">Components</div><div class="val">${(project.components || project.plants || []).length}</div></div>`
    }
    <div class="kpi"><div class="label">Tasks / Risks</div><div class="val">${(project.maintenanceTasks || []).length} / ${(project.risks || []).length}</div></div>
  </div>

  ${project.summary ? `<section><h2>Executive Summary</h2><p style="font-size:12px;margin:0;">${escapeHtml(project.summary)}</p></section>` : ''}

  ${
    hasLayout && project.layout
      ? `<section><h2>Site / Layout Blueprint (${project.layout.cols * project.layout.cellSize} × ${project.layout.rows * project.layout.cellSize} ${escapeHtml(project.layout.unit)})</h2><div class="layout-wrap">${renderLayoutBlueprintSvg(project.layout)}</div></section>`
      : ''
  }

  <section>
    <h2>Build Schedule &amp; Phases</h2>
    ${
      scheduleRows
        ? `<table><thead><tr><th>Item</th><th>Type</th><th>Start</th><th>End</th><th class="right">Progress</th></tr></thead><tbody>${scheduleRows}</tbody></table>`
        : '<p class="muted">No schedule phases recorded yet.</p>'
    }
  </section>

  <section>
    <h2>Bill of Materials Checklist</h2>
    ${
      bomRows
        ? `<table><thead><tr><th class="check">Done</th><th>Material &amp; Supplier</th><th>Category</th><th>Qty</th>${trackCosts ? '<th class="right">Estimate</th>' : ''}</tr></thead><tbody>${bomRows}</tbody></table>`
        : '<p class="muted">No materials listed yet.</p>'
    }
  </section>

  ${
    riskRows
      ? `<section><h2>Risks &amp; Safety Mitigations</h2><table><thead><tr><th>Severity</th><th>Risk</th><th>Mitigation</th></tr></thead><tbody>${riskRows}</tbody></table></section>`
      : ''
  }

  ${
    taskRows
      ? `<section><h2>Seasonal Maintenance Checklist</h2><table><thead><tr><th class="check">Done</th><th>Task</th><th>Season</th><th>Frequency</th><th>Priority</th></tr></thead><tbody>${taskRows}</tbody></table></section>`
      : ''
  }
</body>
</html>`;
}

export function downloadFieldPacketHtml(project: Project, currencyCtx?: ReportCurrencyContext): void {
  const html = generateFieldPacketHtml(project, currencyCtx);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
  a.href = url;
  a.download = `${safeName}-field-packet.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printFieldPacket(project: Project, currencyCtx?: ReportCurrencyContext): void {
  const html = generateFieldPacketHtml(project, currencyCtx);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.srcdoc = html;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 2000);
    }
  };
  document.body.appendChild(iframe);
}
