import React, { useState, useEffect } from 'react';
import {
  X,
  Cpu,
  Code2,
  ExternalLink,
  Check,
  Copy,
  Play,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { fetchRigStatus, callMCPMethod } from '../services/geminiService';
import {
  DEFAULT_OLLAMA_ENDPOINT,
  OllamaConfig,
  OllamaModelInfo,
  normalizeOllamaEndpoint,
  promptOllamaModel,
  queryOllamaModels,
} from '../services/ollamaService';
import { RigProviderStatus } from '../types/project';

interface RigModalProps {
  isOpen: boolean;
  onClose: () => void;
  ollamaConfig?: OllamaConfig;
  onUpdateOllamaConfig?: (next: OllamaConfig) => void;
  ollamaModels?: OllamaModelInfo[];
  onOllamaModelsLoaded?: (models: OllamaModelInfo[]) => void;
  onOpenOllamaSettings?: () => void;
}

export const RigModal: React.FC<RigModalProps> = ({
  isOpen,
  onClose,
  ollamaConfig = { endpoint: '', selectedModel: '' },
  onUpdateOllamaConfig,
  ollamaModels = [],
  onOllamaModelsLoaded,
  onOpenOllamaSettings,
}) => {
  const [status, setStatus] = useState<RigProviderStatus | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>('gemini');
  const [testPrompt, setTestPrompt] = useState<string>('Explain optimal material tolerances and weatherproofing steps for outdoor timber.');
  const [testResult, setTestResult] = useState<any>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isQueryingOllama, setIsQueryingOllama] = useState(false);
  const [ollamaError, setOllamaError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchRigStatus().then(setStatus).catch(console.warn);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const rustCodeSnippet = `// Mirrors src-tauri/src/rig_agent.rs (rig-core 0.47)
use anyhow::{anyhow, Result};
use rig_core::completion::CompletionRequest;
use rig_core::providers::gemini::Gemini;

pub async fn prompt_gemini(preamble: &str, user_prompt: &str) -> Result<String> {
    let model_name = "gemini-2.5-flash";

    // 1. Initialize provider from GEMINI_API_KEY via rig-core reqwest transport
    let client = match std::env::var("GEMINI_API_KEY") {
        Ok(key) if !key.trim().is_empty() => Gemini::new(key.as_str()),
        _ => Gemini::from_env()?,
    };

    // 2. Build completion request directly (no AgentBuilder in rig-core 0.47)
    let mut request = CompletionRequest::new("${testPrompt.replace(/"/g, '\\"')}");
    if !preamble.trim().is_empty() {
        request = request.preamble(preamble);
    }

    // 3. Start Send + 'static future & drop local handles before awaiting
    let model = client.completion(model_name);
    let call = model.call(request);
    drop(model);
    drop(client);

    let response = call.await.map_err(|err| anyhow!("{err}"))?;
    Ok(response.text())
}`;

  const activeOllamaEndpoint = ollamaConfig.endpoint || DEFAULT_OLLAMA_ENDPOINT;

  const handleQueryOllama = async () => {
    const normalized = normalizeOllamaEndpoint(activeOllamaEndpoint);
    if (!normalized) {
      setOllamaError('Configure a valid Ollama endpoint in Settings first.');
      return;
    }
    setIsQueryingOllama(true);
    setOllamaError(null);
    try {
      const result = await queryOllamaModels(normalized);
      onOllamaModelsLoaded?.(result.models);
      const endpointChanged = result.endpoint !== ollamaConfig.endpoint;
      const shouldUpdateSelected =
        result.models.length > 0 && !result.models.some((m) => m.name === ollamaConfig.selectedModel);
      if (!ollamaConfig.endpoint || endpointChanged || shouldUpdateSelected) {
        onUpdateOllamaConfig?.({
          endpoint: result.endpoint,
          selectedModel: shouldUpdateSelected
            ? result.models[0]?.name || ''
            : result.models.length === 0
              ? ''
              : ollamaConfig.selectedModel,
        });
      }
      if (result.models.length === 0) {
        setOllamaError('Connected to Ollama, but no models are installed yet.');
      }
    } catch (err: unknown) {
      setOllamaError(err instanceof Error ? err.message : 'Unable to query Ollama models.');
    } finally {
      setIsQueryingOllama(false);
    }
  };

  const handleTestAgent = async () => {
    setIsRunning(true);
    setTestResult(null);
    try {
      if (selectedProvider === 'ollama') {
        const result = await promptOllamaModel(
          activeOllamaEndpoint,
          ollamaConfig.selectedModel || ollamaModels[0]?.name || '',
          testPrompt,
          'You are the PlanTerra engineering assistant. Reply concisely with practical engineering guidance.',
        );
        setTestResult({
          content: [{ type: 'text', text: result.text }],
          providerInfo: {
            provider: 'ollama',
            endpoint: activeOllamaEndpoint,
            model: result.model,
            ...(typeof result.totalDurationMs === 'number' ? { durationMs: result.totalDurationMs } : {}),
          },
        });
        return;
      }
      const res = await callMCPMethod('tools/call', {
        name: 'rig_provider_agent',
        arguments: {
          prompt: testPrompt,
          provider: selectedProvider,
        },
      });
      setTestResult(res);
    } catch (err: unknown) {
      setTestResult({ error: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(rustCodeSnippet);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl bg-paper-50 dark:bg-stone-900 border border-paper-300 dark:border-stone-750 rounded-2xl shadow-2xl text-stone-900 dark:text-stone-100 overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4 border-b border-paper-300 dark:border-stone-800 flex items-center justify-between bg-paper-100/80 dark:bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 flex items-center justify-center border border-amber-200 dark:border-amber-500/30">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">Rig.rs AI Provider Framework</h2>
                <a
                  href="https://rig.rs/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 hover:text-amber-900 dark:hover:text-amber-200 transition-colors"
                >
                  <span>https://rig.rs</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                Modular, ergonomic LLM application &amp; agent framework in Rust (rig-core 0.47)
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

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Key Advantages */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800">
              <span className="text-amber-800 dark:text-amber-400 font-bold block mb-1">Unified Provider API</span>
              <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                Switch between Gemini, Anthropic, OpenAI, or Ollama without changing agent prompt logic or tool signatures.
              </p>
            </div>
            <div className="p-3 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800">
              <span className="text-emerald-800 dark:text-emerald-400 font-bold block mb-1">Type-Safe Tools</span>
              <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                Rig's <code className="text-stone-800 dark:text-stone-300">Tool</code> trait parses JSON schemas directly into strongly typed Rust structs.
              </p>
            </div>
            <div className="p-3 bg-paper-100/80 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800">
              <span className="text-cyan-800 dark:text-cyan-400 font-bold block mb-1">Local &amp; Offline Ready</span>
              <p className="text-stone-600 dark:text-stone-400 text-[11px]">
                Supports local Ollama daemons for 100% offline desktop runs in Tauri without cloud API keys.
              </p>
            </div>
          </div>

          {/* Supported Rig Providers */}
          <div className="space-y-2">
            <h3 className="font-bold text-stone-900 dark:text-stone-200">Supported Rig.rs Providers</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(status?.supportedProviders || [
                { id: 'gemini', name: 'Google Gemini', models: ['gemini-2.5-flash', 'gemini-2.5-pro'], description: 'Primary active provider via rig::providers::gemini reading GEMINI_API_KEY.' },
                { id: 'anthropic', name: 'Anthropic Claude', models: ['claude-3-7-sonnet'], description: 'Rig Anthropic provider for deep reasoning and code synthesis.' },
                { id: 'openai', name: 'OpenAI', models: ['gpt-4o', 'gpt-4o-mini'], description: 'Rig OpenAI provider with tool call handling.' },
                { id: 'ollama', name: 'Ollama (Local Offline)', models: ['llama3.3', 'qwen2.5-coder'], description: 'Desktop-native offline inference with zero latency over localhost:11434.' },
              ]).map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedProvider(p.id)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all ${
                    selectedProvider === p.id
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600/80 text-amber-900 dark:text-amber-200'
                      : 'bg-white dark:bg-stone-850/80 border-paper-300 dark:border-stone-800 text-stone-800 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs">{p.name}</span>
                    {selectedProvider === p.id && (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-300">
                        Selected
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed mb-2">
                    {p.id === 'ollama' && ollamaConfig.endpoint
                      ? `Endpoint: ${ollamaConfig.endpoint}`
                      : p.description}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(p.id === 'ollama' && ollamaModels.length > 0
                      ? ollamaModels.slice(0, 6).map((m) => m.name)
                      : p.models
                    ).map((m) => (
                      <span key={m} className="px-1.5 py-0.5 rounded bg-paper-100 dark:bg-stone-900 text-[10px] font-mono text-stone-700 dark:text-stone-400 border border-paper-300 dark:border-stone-800">
                        {m}
                      </span>
                    ))}
                    {p.id === 'ollama' && ollamaModels.length > 6 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono text-stone-500 dark:text-stone-400">
                        +{ollamaModels.length - 6} more
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Test Rig Agent Pipeline */}
          <div className="bg-paper-100/70 dark:bg-stone-850 rounded-xl border border-paper-300 dark:border-stone-800 p-4 space-y-3">
            <h3 className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              Test Rig Agent Pipeline ({selectedProvider})
            </h3>
            {selectedProvider === 'ollama' && (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <select
                  aria-label="Ollama model"
                  value={ollamaConfig.selectedModel}
                  onChange={(e) =>
                    onUpdateOllamaConfig?.({
                      endpoint: activeOllamaEndpoint,
                      selectedModel: e.target.value,
                    })
                  }
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg font-mono text-xs bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600"
                >
                  {ollamaModels.length === 0 ? (
                    <option value={ollamaConfig.selectedModel || ''}>
                      {ollamaConfig.selectedModel || 'Query Ollama to load models…'}
                    </option>
                  ) : (
                    ollamaModels.map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => void handleQueryOllama()}
                  disabled={isQueryingOllama}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-paper-200 dark:bg-stone-900 dark:hover:bg-stone-800 border border-paper-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 font-medium disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isQueryingOllama ? 'animate-spin' : ''}`} />
                  <span>{isQueryingOllama ? 'Querying…' : 'Query Models'}</span>
                </button>
                {onOpenOllamaSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenOllamaSettings();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-amber-800 dark:text-amber-300 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 font-medium"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Endpoint</span>
                  </button>
                )}
              </div>
            )}
            {selectedProvider === 'ollama' && ollamaError && (
              <p role="alert" className="text-[11px] text-amber-800 dark:text-amber-300">
                {ollamaError}
              </p>
            )}
            <textarea
              rows={2}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="w-full font-mono text-xs p-2.5 bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-700 rounded-lg text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-600 dark:focus:border-amber-500"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleTestAgent}
                disabled={isRunning}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-500 hover:bg-amber-400 dark:bg-amber-600 dark:hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors disabled:opacity-50"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isRunning ? 'Running…' : selectedProvider === 'ollama' ? 'Test via Ollama' : 'Test via Rig.rs'}</span>
              </button>
            </div>

            {testResult && (
              <div className="mt-2 pt-2 border-t border-paper-300 dark:border-stone-800">
                <span className="text-[10px] font-mono text-stone-600 dark:text-stone-400 block mb-1">Execution Output:</span>
                <pre className="p-3 bg-paper-200/80 dark:bg-black/60 rounded-lg font-mono text-[11px] text-amber-900 dark:text-amber-300 overflow-x-auto border border-paper-300 dark:border-stone-800">
                  {JSON.stringify(testResult, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Rust Rig Code */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-stone-900 dark:text-stone-200 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Rust Code in src-tauri/src/rig_agent.rs
              </span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="p-3.5 bg-paper-200/80 dark:bg-black/70 rounded-xl font-mono text-[11px] text-stone-800 dark:text-amber-300 overflow-x-auto max-h-56 border border-paper-300 dark:border-stone-800">
              {rustCodeSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
