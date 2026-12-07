import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { AlertTriangle, Check, Copy, Download, Upload } from 'lucide-react';
import {
  convertBundleClient,
  fetchPlatforms,
  SAMPLE_INSTRUCTIONS,
  SAMPLE_UA_YAML,
} from '../lib/api';
import type { ConvertOutput, PlatformInfo } from '@kdesk/core';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

export function ConvertPage() {
  const [uaYaml, setUaYaml] = useState(SAMPLE_UA_YAML);
  const [instructions, setInstructions] = useState(SAMPLE_INSTRUCTIONS);
  const [target, setTarget] = useState('claude-code');
  const [platforms, setPlatforms] = useState<PlatformInfo[]>([]);
  const [result, setResult] = useState<ConvertOutput | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchPlatforms().then(setPlatforms);
  }, []);

  useEffect(() => {
    convertBundleClient({ uaYaml, instructions, target }).then((res) => {
      if (res.ok && res.output) {
        setResult(res.output);
        setErrors([]);
        setSelectedFileIdx(0);
      } else {
        setResult(null);
        setErrors(res.errors ?? ['Conversion failed']);
      }
    });
  }, [uaYaml, instructions, target]);

  const activeFile = result?.files[selectedFileIdx] ?? result?.files[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard?.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleDownloadZip = async () => {
    if (!result) return;
    const zip = new JSZip();
    for (const f of result.files) {
      zip.file(f.path, f.content);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kdesk-${target}-bundle.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList) return;
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      if (file.name.endsWith('.yaml') || file.name.endsWith('.yml')) {
        setUaYaml(text);
      } else if (file.name.endsWith('.md')) {
        setInstructions(text);
      }
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Convert Playground</h1>
          <p className="mt-1 text-sm text-[#111111]/70">
            Paste or upload UA files, pick a target platform, inspect lossy warnings, and export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/15 bg-white px-3.5 py-2 text-xs font-semibold hover:border-[#4B4FBF]">
            <Upload className="h-3.5 w-3.5 text-[#4B4FBF]" />
            <span>Upload ua.yaml / .md</span>
            <input
              type="file"
              accept=".yaml,.yml,.md"
              multiple
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <select
            aria-label="Target platform"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="h-9 rounded-xl border border-black/15 bg-white px-3 text-sm font-medium"
          >
            {platforms
              .filter((p) => p.implemented)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.status})
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Side-by-side input & preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Inputs */}
        <Card className="space-y-4">
          <div>
            <label htmlFor="ua-yaml-input" className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
              ua.yaml
            </label>
            <textarea
              id="ua-yaml-input"
              rows={13}
              value={uaYaml}
              onChange={(e) => setUaYaml(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs focus:border-[#4B4FBF] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="instructions-input" className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
              instructions.md
            </label>
            <textarea
              id="instructions-input"
              rows={8}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-black/15 bg-[#FAFAFC] p-3 font-mono text-xs focus:border-[#4B4FBF] focus:outline-none"
            />
          </div>
        </Card>

        {/* Right: Output Preview */}
        <Card className="flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#2E2F8F]">
                  Converted Output
                </span>
                {result && <Badge variant="indigo">{result.platform}</Badge>}
              </div>

              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={handleCopy} disabled={!activeFile}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
                <Button size="sm" onClick={handleDownloadZip} disabled={!result}>
                  <Download className="h-3.5 w-3.5" />
                  Download ZIP
                </Button>
              </div>
            </div>

            {errors.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                {errors.map((err, i) => (
                  <div key={i}>{err}</div>
                ))}
              </div>
            )}

            {result && (
              <>
                <div className="flex flex-wrap gap-2">
                  {result.files.map((f, idx) => (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => setSelectedFileIdx(idx)}
                      className={`rounded-lg px-2.5 py-1 font-mono text-xs ${
                        idx === selectedFileIdx
                          ? 'bg-[#4B4FBF] text-white'
                          : 'bg-[#DEDCF0]/60 text-[#111111]'
                      }`}
                    >
                      {f.path}
                    </button>
                  ))}
                </div>

                <pre className="max-h-[340px] overflow-auto rounded-xl bg-[#111111] p-4 font-mono text-xs leading-relaxed text-[#FAFAFC]">
                  {activeFile?.content}
                </pre>
              </>
            )}
          </div>

          {/* Lossy Warnings */}
          {result && result.lossyWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-[#FFF3B0] p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#111111]">
                <AlertTriangle className="h-4 w-4" />
                Lossy Warnings ({result.lossyWarnings.length})
              </div>
              <ul className="mt-2 space-y-1 text-xs text-[#111111]/85" role="list">
                {result.lossyWarnings.map((w, idx) => (
                  <li key={idx}>
                    <span className="font-mono font-semibold">{w.feature}:</span> {w.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
