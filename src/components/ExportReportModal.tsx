import React, { useState } from 'react';
import { Project } from '../types/project';
import {
  X,
  FileText,
  Download,
  Copy,
  Check,
  Printer,
  Sparkles,
  Layers,
  Settings,
  Eye,
  FileDown
} from 'lucide-react';
import {
  generateMarkdownReport,
  downloadMarkdownReport,
  downloadPdfReport,
  ExportOptions,
  defaultExportOptions
} from '../services/reportExportService';

interface ExportReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
}

export const ExportReportModal: React.FC<ExportReportModalProps> = ({
  isOpen,
  onClose,
  project,
}) => {
  const [format, setFormat] = useState<'pdf' | 'markdown'>('pdf');
  const [options, setOptions] = useState<ExportOptions>(defaultExportOptions);
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [activeView, setActiveView] = useState<'preview' | 'raw'>('preview');

  if (!isOpen) return null;

  const markdownContent = generateMarkdownReport(project, options);

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(markdownContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      if (format === 'pdf') {
        await downloadPdfReport(project, options);
      } else {
        downloadMarkdownReport(project, options);
      }
    } catch (err: any) {
      alert(`Export error: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const toggleOption = (key: keyof ExportOptions) => {
    setOptions(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-4xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/30">
              <FileDown className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">Export Project Blueprint Report</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  {format.toUpperCase()} Ready
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Professionally formatted architectural report with summary, guides, materials, and seasonal schedules
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-paper-200 dark:hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Controls & Live Preview */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Top Options Strip: Format & Section Filters */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Format Selector */}
            <div className="p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-2.5">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                Select Output Format
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('pdf')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    format === 'pdf'
                      ? 'bg-rose-50 dark:bg-rose-950/80 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  PDF Document
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('markdown')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    format === 'markdown'
                      ? 'bg-sky-50 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800 shadow-xs'
                      : 'bg-white dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 border border-paper-300 dark:border-stone-750'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Markdown (.md)
                </button>
              </div>
            </div>

            {/* Included Sections Checkboxes */}
            <div className="md:col-span-2 p-4 bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 space-y-2.5">
              <span className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                <Settings className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Customize Report Sections
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  { key: 'includeSummary', label: 'Executive Summary' },
                  { key: 'includeGuide', label: 'Construction Guide' },
                  { key: 'includeComponents', label: 'Components & Flora' },
                  { key: 'includeMaterials', label: 'Materials & Budget' },
                  { key: 'includeMaintenance', label: 'Seasonal Tasks' },
                  { key: 'includeCitations', label: 'Research Citations' },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-paper-200/70 dark:hover:bg-stone-800 cursor-pointer text-stone-700 dark:text-stone-300 text-[11px]"
                  >
                    <input
                      type="checkbox"
                      checked={options[item.key as keyof ExportOptions]}
                      onChange={() => toggleOption(item.key as keyof ExportOptions)}
                      className="rounded border-stone-400 dark:border-stone-700 bg-white dark:bg-stone-800 text-emerald-600 dark:text-emerald-500 accent-emerald-600 focus:ring-0"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Live Report Preview Container */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-semibold text-stone-800 dark:text-stone-300">
                <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Live Document Preview</span>
              </div>
              <div className="flex items-center gap-1 bg-paper-200 dark:bg-stone-800 p-0.5 rounded-lg border border-paper-300 dark:border-stone-750 text-[11px]">
                <button
                  type="button"
                  onClick={() => setActiveView('preview')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    activeView === 'preview'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white font-medium shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  Formatted
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('raw')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    activeView === 'raw'
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white font-medium shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                  }`}
                >
                  Raw Markdown
                </button>
              </div>
            </div>

            {/* Document Preview Box */}
            <div className="bg-white dark:bg-stone-950 border border-paper-300 dark:border-stone-800 rounded-xl p-5 max-h-[380px] overflow-y-auto font-sans shadow-inner">
              {activeView === 'raw' ? (
                <pre className="font-mono text-xs text-stone-800 dark:text-stone-300 whitespace-pre-wrap leading-relaxed">
                  {markdownContent}
                </pre>
              ) : (
                <div className="space-y-4 text-xs text-stone-700 dark:text-stone-300">
                  {/* Header Banner */}
                  <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-xl flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-400 font-bold block">
                        PLANTERRA ARCHITECTURAL REPORT
                      </span>
                      <h1 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-0.5">{project.name}</h1>
                      <div className="text-[11px] text-stone-600 dark:text-stone-400 mt-1 flex flex-wrap gap-2">
                        <span>Domain: {project.category}</span>
                        <span>• Location: {project.location}</span>
                        <span>• Scale: {project.dimensions}</span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-white dark:bg-stone-800 text-[10px] font-mono text-stone-700 dark:text-stone-300 border border-paper-300 dark:border-stone-700 shrink-0">
                      {project.hemisphere} Hemisphere
                    </span>
                  </div>

                  {options.includeSummary && (
                    <div className="space-y-1">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        1. Executive Summary &amp; Design Philosophy
                      </h3>
                      <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed whitespace-pre-line">
                        {project.summary}
                      </p>
                    </div>
                  )}

                  {options.includeGuide && project.constructionGuide?.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        2. Phased Execution &amp; Construction Guide
                      </h3>
                      <div className="space-y-1 pl-2">
                        {project.constructionGuide.map((step, idx) => (
                          <div key={idx} className="text-[11px] text-stone-700 dark:text-stone-300">
                            <span className="font-bold text-stone-900 dark:text-stone-400 mr-1.5">Phase {idx + 1}:</span>
                            {step}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {options.includeMaterials && project.materials?.length > 0 && (
                    <div className="space-y-1.5">
                      <h3 className="font-bold text-xs border-b border-paper-300 dark:border-stone-800 pb-1 text-emerald-800 dark:text-emerald-400">
                        3. Bill of Materials ({project.materials.length} items)
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px] font-mono divide-y divide-paper-300 dark:divide-stone-800 tabular-nums">
                          <thead>
                            <tr className="text-stone-600 dark:text-stone-400">
                              <th className="py-1">Item</th>
                              <th className="py-1">Category</th>
                              <th className="py-1">Qty</th>
                              <th className="py-1 text-right">Est. Cost</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-paper-200 dark:divide-stone-800/60 text-stone-800 dark:text-stone-300">
                            {project.materials.slice(0, 6).map((m) => (
                              <tr key={m.id}>
                                <td className="py-1">{m.item}</td>
                                <td className="py-1 text-stone-600 dark:text-stone-400">{m.category}</td>
                                <td className="py-1 text-stone-600 dark:text-stone-400">{m.quantity}</td>
                                <td className="py-1 text-right text-amber-700 dark:text-amber-400 font-bold">${m.estimatedCost}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-paper-300 dark:border-stone-800 bg-paper-100/80 dark:bg-stone-850/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied to Clipboard' : 'Copy Markdown'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-750 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-xl text-xs font-medium transition-colors"
            >
              <Printer className="w-3.5 h-3.5 text-stone-600 dark:text-stone-400" />
              <span>Print / System Dialog</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={isExporting}
              className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs px-5 py-2.5 rounded-xl shadow-md shadow-emerald-600/20 dark:shadow-emerald-950/50 transition-all hover:scale-[1.01] disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'Generating Document...' : `Download ${format.toUpperCase()} Report`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
