import React, { useState, useEffect } from 'react';
import {
  X,
  Cpu,
  Code2,
  ExternalLink,
  Check,
  Copy,
  Play,
  Layers,
  Sparkles,
  Server
} from 'lucide-react';
import { fetchRigStatus, callMCPMethod } from '../services/geminiService';
import { RigProviderStatus } from '../types/project';

interface RigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RigModal: React.FC<RigModalProps> = ({ isOpen, onClose }) => {
  const [status, setStatus] = useState<RigProviderStatus | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>('gemini');
  const [testPrompt, setTestPrompt] = useState<string>('Explain optimal material tolerances and weatherproofing steps for outdoor timber.');
  const [testResult, setTestResult] = useState<any>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchRigStatus().then(setStatus).catch(console.warn);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const rustCodeSnippet = `// Using Rig (https://rig.rs/) in Rust for AI Providers
use rig::providers::gemini::{self, Gemini};
use rig::prelude::*;
use anyhow::Result;

#[tokio::main]
async fn main() -> Result<()> {
    // 1. Initialize provider from environment (GEMINI_API_KEY)
    let client = Gemini::from_env()?;

    // 2. Select completion model with zero-cost abstractions
    let model = client.completion("gemini-2.5-flash");

    // 3. Build type-safe agent with MCP tools
    let agent = AgentBuilder::new(model)
        .preamble("You are a technical project and engineering architect.")
        .build();

    // 4. Prompt agent
    let response = agent.prompt("${testPrompt.replace(/"/g, '\\"')}").await?;
    println!("Response: {}", response);

    Ok(())
}`;

  const handleTestAgent = async () => {
    setIsRunning(true);
    setTestResult(null);
    try {
      const res = await callMCPMethod('tools/call', {
        name: 'rig_provider_agent',
        arguments: {
          prompt: testPrompt,
          provider: selectedProvider,
        },
      });
      setTestResult(res);
    } catch (err: any) {
      setTestResult({ error: err.message });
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
      <div
        className="w-full max-w-3xl bg-stone-900 border border-stone-750 rounded-2xl shadow-2xl text-stone-100 overflow-hidden my-8"
        style={{ backgroundColor: '#1c1917' }}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-800 flex items-center justify-between bg-stone-850/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-stone-100">Rig.rs AI Provider Framework</h2>
                <a
                  href="https://rig.rs/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-800 hover:text-amber-200 transition-colors"
                >
                  <span>https://rig.rs</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <p className="text-xs text-stone-400">
                Modular, ergonomic LLM application & agent framework in Rust (rig-core 0.47)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-200 hover:bg-stone-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Key Advantages */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-stone-850 rounded-xl border border-stone-800">
              <span className="text-amber-400 font-bold block mb-1">Unified Provider API</span>
              <p className="text-stone-400 text-[11px]">
                Switch between Gemini, Anthropic, OpenAI, or Ollama without changing agent prompt logic or tool signatures.
              </p>
            </div>
            <div className="p-3 bg-stone-850 rounded-xl border border-stone-800">
              <span className="text-emerald-400 font-bold block mb-1">Type-Safe Tools</span>
              <p className="text-stone-400 text-[11px]">
                Rig's <code className="text-stone-300">Tool</code> trait parses JSON schemas directly into strongly typed Rust structs.
              </p>
            </div>
            <div className="p-3 bg-stone-850 rounded-xl border border-stone-800">
              <span className="text-cyan-400 font-bold block mb-1">Local & Offline Ready</span>
              <p className="text-stone-400 text-[11px]">
                Supports local Ollama daemons for 100% offline desktop runs in Tauri without cloud API keys.
              </p>
            </div>
          </div>

          {/* Supported Rig Providers */}
          <div className="space-y-2">
            <h3 className="font-bold text-stone-200">Supported Rig.rs Providers</h3>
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
                      ? 'bg-amber-950/40 border-amber-600/80 text-amber-200'
                      : 'bg-stone-850/80 border-stone-800 text-stone-300 hover:border-stone-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-xs">{p.name}</span>
                    {selectedProvider === p.id && (
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-amber-900 text-amber-300">
                        Selected
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-400 leading-relaxed mb-2">{p.description}</p>
                  <div className="flex flex-wrap gap-1">
                    {p.models.map((m) => (
                      <span key={m} className="px-1.5 py-0.5 rounded bg-stone-900 text-[10px] font-mono text-stone-400 border border-stone-800">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Test Rig Agent Pipeline */}
          <div className="bg-stone-850 rounded-xl border border-stone-800 p-4 space-y-3">
            <h3 className="font-bold text-stone-200 flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-amber-400" />
              Test Rig Agent Pipeline ({selectedProvider})
            </h3>
            <textarea
              rows={2}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="w-full font-mono text-xs p-2.5 bg-stone-900 border border-stone-700 rounded-lg text-stone-100 focus:outline-none focus:border-amber-500"
            />
            <div className="flex justify-end">
              <button
                onClick={handleTestAgent}
                disabled={isRunning}
                className="flex items-center gap-1.5 px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold rounded-lg text-xs transition-colors disabled:opacity-50"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isRunning ? 'Running Rig Pipeline...' : 'Test via Rig.rs'}</span>
              </button>
            </div>

            {testResult && (
              <div className="mt-2 pt-2 border-t border-stone-800">
                <span className="text-[10px] font-mono text-stone-400 block mb-1">Execution Output:</span>
                <pre className="p-3 bg-black/60 rounded-lg font-mono text-[11px] text-amber-300 overflow-x-auto border border-stone-800">
                  {JSON.stringify(testResult, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Rust Rig Code */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-stone-200 flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-amber-400" />
                Rust Code in src-tauri/src/rig_agent.rs
              </span>
              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300"
              >
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>
            <pre className="p-3.5 bg-black/70 rounded-xl font-mono text-[11px] text-amber-300 overflow-x-auto max-h-56 border border-stone-800">
              {rustCodeSnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
