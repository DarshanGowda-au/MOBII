import { motion } from "framer-motion";
import { Copy, FileText, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import Papa from "papaparse";
import React, { useCallback, useMemo, useRef, useState } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";

/** --- Backend helpers --- */
const API_BASE = (import.meta as any)?.env?.VITE_API_BASE ?? "http://127.0.0.1:8000";

async function saveMetadata(payload: {
  file_name: string;
  total_rows: number;
  total_columns: number;
  columns: Array<{ source_column: string; type?: string; description?: string; sample?: any[] }>;
  payload?: Record<string, any>;
}) {
  const res = await fetch(`${API_BASE}/api/metadata`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Save failed: ${res.status} ${text}`);
  }
  return res.json();
}

/** CSV Upload → Preview → Configure (3-step wizard) */
export default function CsvPreviewWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [totalRows, setTotalRows] = useState<number>(0);

  /** unified sample size: drives Preview table, Configure samples, and JSON */
  const [previewCount, setPreviewCount] = useState<number>(5);

  const [error, setError] = useState<string | null>(null);
  const [parsing, setParsing] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // steps: 0=Upload, 1=Preview, 2=Configure
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const goTo = (s: 0 | 1 | 2) => setStep(s);

  type ColumnType = "String" | "Numeric" | "Date/Time" | "Categorical" | "Boolean" | "Identifier" | "Free Text";
  type ConfigRow = { id: string; sourceColumn?: string; type?: ColumnType; description?: string };
  const [config, setConfig] = useState<ConfigRow[]>([]);
  const [generatedJson, setGeneratedJson] = useState<string>("");
  const [jsonOpen, setJsonOpen] = useState<boolean>(false);
  const [downloadUrl, setDownloadUrl] = useState<string>("");
  const [configWarning, setConfigWarning] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const selectedCount = useMemo(() => config.filter((r) => !!r.sourceColumn).length, [config]);

  const onSelectFile = useCallback(
    (f: File) => {
      setError(null);
      if (!f.name.toLowerCase().endsWith(".csv")) { setError("Please upload a .csv file."); return; }
      if (f.size > 50 * 1024 * 1024) { setError("File too large (max 50MB)."); return; }

      setParsing(true);
      Papa.parse(f, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: true,
        worker: true,
        complete: (results) => {
          const data = results.data as any[];
          let hdrs: string[] | null = null;
          if (results.meta?.fields?.length) {
            hdrs = results.meta.fields as string[];
          } else if (data.length) {
            const s = new Set<string>();
            for (const row of data.slice(0, 50)) Object.keys(row || {}).forEach((k) => s.add(k));
            hdrs = Array.from(s);
          }
          setHeaders(hdrs || []);
          setRows(data);
          setTotalRows(data.length);
          setFile(f);
          setParsing(false);

          // reset config and advance
          setConfig([]);
          setGeneratedJson("");
          setJsonOpen(false);
          try { if (downloadUrl) URL.revokeObjectURL(downloadUrl); } catch {}
          setDownloadUrl("");
          setStep(1);
        },
        error: (err) => { setParsing(false); setError(`Failed to parse CSV: ${err.message}`); },
      });
    },
    [downloadUrl]
  );

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
    const f = e.dataTransfer.files?.[0]; if (f) onSelectFile(f);
  }, [onSelectFile]);

  const openPicker = () => inputRef.current?.click();

  const reset = () => {
    setFile(null); setHeaders(null); setRows([]); setTotalRows(0);
    setError(null); setPreviewCount(5); setConfig([]);
    setGeneratedJson(""); setJsonOpen(false);
    try { if (downloadUrl) URL.revokeObjectURL(downloadUrl); } catch {}
    setDownloadUrl(""); setStep(0);
    if (inputRef.current) inputRef.current.value = "";
  };

  const previewRows = useMemo(() => rows.slice(0, previewCount), [rows, previewCount]);

  /** sample helper now defaults to the currently selected previewCount */
  const columnSample = useCallback((col: string, n = previewCount) => {
    const out: any[] = [];
    for (let i = 0; i < rows.length && out.length < n; i++) out.push(rows[i]?.[col]);
    return out;
  }, [rows, previewCount]);

  // configurator helpers
  const addConfigRow = () => {
    const id = (globalThis as any)?.crypto?.randomUUID ? (globalThis as any).crypto.randomUUID() : `${Date.now()}_${Math.random()}`;
    setConfig((prev) => [...prev, { id }]);
  };
  const removeConfigRow = (id: string) => setConfig((prev) => prev.filter((r) => r.id !== id));
  const updateRow = (id: string, patch: Partial<ConfigRow>) =>
    setConfig((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  /** Generate JSON preview AND save to backend */
  const generateJson = async () => {
    const selected = config.filter((r) => !!r.sourceColumn);
    if (selected.length === 0) {
      setConfigWarning("Select at least one dataset column before generating JSON.");
      setJsonOpen(false); setGeneratedJson(""); return;
    }
    setConfigWarning("");

    const meta = selected.map((r) => ({
      source_column: r.sourceColumn ?? "",
      type: r.type ?? "",
      description: r.description?.trim?.() ?? "",
      /** sample length follows previewCount */
      sample: r.sourceColumn ? columnSample(r.sourceColumn, previewCount) : [],
    }));

    // Show preview JSON
    const previewPayload = JSON.stringify({ columns: meta }, null, 2);
    setGeneratedJson(previewPayload);
    setJsonOpen(true);
    try { if (downloadUrl) URL.revokeObjectURL(downloadUrl); } catch {}
    const blob = new Blob([previewPayload], { type: "application/json" });
    setDownloadUrl(URL.createObjectURL(blob));

    // Save to backend
    if (!headers) return;
    const fileName = file?.name || "dataset.csv";

    const saveBody = {
      file_name: fileName,
      total_rows: rows.length,
      total_columns: headers.length,
      columns: meta,
      payload: {}, // optional extra payload for later
    };

    try {
      setSaving(true);
      await saveMetadata(saveBody);
      setError(null);
    } catch (e: any) {
      setError(e?.message || "Failed to save column metadata.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-neutral-50">
      <div className="mx-auto max-w-6xl p-6 md:p-10">
        <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="text-2xl md:text-3xl font-semibold tracking-tight">
          Data Prep
        </motion.h1>
        <p className="mt-1 text-sm text-muted-foreground max-w-prose">Upload a CSV, preview it, and configure column metadata.</p>

        {/* Stepper */}
        <div className="mt-4 mb-2 flex items-center gap-3 text-sm">
          <StepDot active={step===0} label="Upload" onClick={() => goTo(0)} />
          <span>›</span>
          <StepDot active={step===1} label="Preview" onClick={() => headers && goTo(1)} disabled={!headers} />
          <span>›</span>
          <StepDot active={step===2} label="Configure" onClick={() => headers && goTo(2)} disabled={!headers} />
        </div>

        <div className="mt-4 grid gap-6">
          {/* Upload */}
          {step === 0 && (
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle>Upload CSV</CardTitle>
                <CardDescription>Drag & drop or choose a .csv (max 50MB). After parsing you'll go to Preview.</CardDescription>
              </CardHeader>
              <CardContent>
                <InfoBanner title="Tips">
                  <li>CSV should have a header row with column names.</li>
                  <li>We only read in the browser. Your data never leaves your device.</li>
                  <li>Max size 50MB.</li>
                </InfoBanner>

                <div
                  onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }}
                  onDrop={onDrop}
                  className={cn(
                    "mt-4 border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center text-center",
                    "bg-white hover:bg-neutral-50 transition-colors",
                    error ? "border-destructive" : "border-muted"
                  )}
                >
                  <Upload className="h-10 w-10 mb-2" />
                  <p className="text-sm">Drag & drop your CSV here</p>
                  <p className="text-xs text-muted-foreground">or</p>
                  <div className="mt-3">
                    <Input ref={inputRef} type="file" accept=".csv,text/csv" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) onSelectFile(f); }} />
                    <Button onClick={openPicker} variant="secondary" size="sm">Choose file</Button>
                  </div>

                  {parsing && (<div className="mt-3 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Parsing...</div>)}
                  {error && (<p className="mt-3 text-sm text-destructive">{error}</p>)}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Preview */}
          {step === 1 && headers && headers.length > 0 && (
            <Card className="shadow-sm">
              <CardHeader className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <CardTitle>Preview</CardTitle>
                  <CardDescription>Showing all columns and the first {previewRows.length} of {totalRows} rows.</CardDescription>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Preview</span>
                    <Select value={String(previewCount)} onValueChange={(v) => setPreviewCount(Number(v))}>
                      <SelectTrigger className="w-[110px] h-8"><SelectValue placeholder="Rows" /></SelectTrigger>
                      <SelectContent>
                        {[5,6,7,8,9,10].map((n) => (<SelectItem key={n} value={String(n)}>{n} rows</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => goTo(0)}>Back</Button>
                    <Button onClick={() => goTo(2)}>Next: Configure</Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-neutral-50 sticky top-0 z-10">
                      <tr>{headers.map((h) => (<th key={h} className="px-3 py-2 text-left font-semibold border-b whitespace-nowrap">{h}</th>))}</tr>
                    </thead>
                    <tbody>
                      {previewRows.length === 0 ? (
                        <tr><td className="px-3 py-3 text-muted-foreground" colSpan={headers.length}>No data.</td></tr>
                      ) : (
                        previewRows.map((row, i) => (
                          <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-neutral-50/40"}>
                            {headers.map((h) => (<td key={h} className="px-3 py-2 border-b align-top">{previewCell(row?.[h])}</td>))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Configure */}
          {step === 2 && headers && headers.length > 0 && (
            <Card className="shadow-sm">
              <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <CardTitle>Configure Columns</CardTitle>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" onClick={() => goTo(1)}>Back</Button>
                  <Button onClick={addConfigRow} size="sm"><Plus className="h-4 w-4 mr-1" />Add Column</Button>
                  <Button onClick={generateJson} variant="secondary" size="sm"
                          disabled={selectedCount===0 || saving}
                          title={selectedCount===0 ? "Select a dataset column first" : undefined}>
                    <FileText className="h-4 w-4 mr-1" />
                    {saving ? "Saving…" : "Generate JSON & Save"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {configWarning && <p className="mb-3 text-sm text-destructive">{configWarning}</p>}
                {error && <p className="mb-3 text-sm text-destructive">{error}</p>}

                {config.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    No configured columns yet. Click <span className="font-medium">Add Column</span> to begin.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border">
                    <table className="w-full text-sm">
                      <thead className="bg-neutral-50">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold border-b">Dataset column</th>
                          {/* reflect chosen previewCount */}
                          <th className="px-3 py-2 text-left font-semibold border-b">Sample (first {previewCount})</th>
                          <th className="px-3 py-2 text-left font-semibold border-b">Type</th>
                          <th className="px-3 py-2 text-left font-semibold border-b">Description</th>
                          <th className="px-3 py-2 text-left font-semibold border-b w-10"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {config.map((r) => (
                          <tr key={r.id} className="align-top">
                            <td className="px-3 py-2 border-b min-w-[220px]">
                              <Select value={r.sourceColumn || ""} onValueChange={(v) => updateRow(r.id, { sourceColumn: v })}>
                                <SelectTrigger className="h-8"><SelectValue placeholder="Choose column" /></SelectTrigger>
                                <SelectContent>
                                  {headers.map((h) => (<SelectItem key={h} value={h}>{h}</SelectItem>))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-3 py-2 border-b min-w-[280px]">
                              {r.sourceColumn ? (
                                <ul className="list-disc pl-4 space-y-1">
                                  {columnSample(r.sourceColumn, previewCount).map((v, i) => (<li key={i}>{formatCell(v)}</li>))}
                                </ul>
                              ) : (
                                <span className="text-muted-foreground">Select a column to preview</span>
                              )}
                            </td>
                            <td className="px-3 py-2 border-b min-w-[180px]">
                              <Select value={r.type || ""} onValueChange={(v) => updateRow(r.id, { type: v as any })}>
                                <SelectTrigger className="h-8"><SelectValue placeholder="Type" /></SelectTrigger>
                                <SelectContent>
                                  {["String","Numeric","Date/Time","Categorical","Boolean","Identifier","Free Text"].map((t) => (
                                    <SelectItem key={t} value={t}>{t}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="px-3 py-2 border-b min-w-[260px]">
                              <Input value={r.description || ""} onChange={(e) => updateRow(r.id, { description: e.target.value })}
                                     placeholder="Optional context" className="h-8" />
                            </td>
                            <td className="px-3 py-2 border-b text-right">
                              <Button variant="ghost" size="icon" onClick={() => removeConfigRow(r.id)} title="Remove">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {generatedJson && jsonOpen && (
                  <div className="mt-4 rounded-xl border bg-neutral-50 p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-sm font-medium">Column metadata JSON</div>
                      <div className="flex gap-2">
                        <a href={downloadUrl || undefined}
                           download={(file?.name?.replace(/\.csv$/i, "") || "columns") + "_metadata.json"}>
                          <Button size="sm">Download JSON</Button>
                        </a>
                        <Button size="sm" variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(generatedJson); } catch {} }}>
                          <Copy className="h-4 w-4 mr-1" />Copy
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setJsonOpen(false)}><X className="h-4 w-4 mr-1" />Hide</Button>
                      </div>
                    </div>
                    <pre className="text-xs overflow-auto max-h-64 whitespace-pre-wrap">{generatedJson}</pre>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {step !== 0 && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={reset}>Start over</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* small helpers */
function AppHeader({ file, totalRows, step, onReset }: { file: File | null; totalRows: number; step: 0|1|2; onReset: () => void }) {
  return (
    <header className="sticky top-0 z-30 bg-white/80 backdrop-blur border-b">
      <div className="mx-auto max-w-6xl px-6 md:px-10 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-black text-white grid place-items-center font-bold">CSV</div>
          <div>
            <div className="text-sm font-semibold leading-tight">Data Prep Wizard</div>
            <div className="text-xs text-muted-foreground leading-tight">
              {step === 0 ? "Upload" : step === 1 ? "Preview" : "Configure"}
              {file ? ` • ${file.name} • ${totalRows} rows` : ""}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {file && <Button variant="outline" size="sm" onClick={onReset}>Reset</Button>}
        </div>
      </div>
    </header>
  );
}
function InfoBanner({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-neutral-50 p-3">
      <div className="text-xs font-medium mb-1">{title}</div>
      <ul className="text-xs text-muted-foreground list-disc pl-5 space-y-1">{children}</ul>
    </div>
  );
}
function StepDot({ active, label, onClick, disabled }: { active: boolean; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      className={cn(
        "inline-flex items-center gap-2 px-3 py-1 rounded-full border",
        active ? "bg-black text-white border-black" : "bg-white text-black border-neutral-300",
        disabled && "opacity-50 cursor-not-allowed"
      )}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: active ? "white" : "black" }} />
      {label}
    </button>
  );
}
function truncateWords(text: string, maxWords = 20) {
  const words = String(text).split(/\s+/);
  if (words.length <= maxWords) return String(text);
  return words.slice(0, maxWords).join(" ") + "…";
}
function previewCell(value: unknown) {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>;
  if (typeof value === "object") return <code className="text-xs">{truncateWords(JSON.stringify(value), 20)}</code>;
  return truncateWords(String(value), 20);
}
function formatCell(value: unknown) {
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>;
  if (typeof value === "object") return <code className="text-xs">{JSON.stringify(value)}</code>;
  return String(value);
}

/** utils exported for tests */
export function sampleColumnPure(rows: Array<Record<string, any>>, col: string, n = 5) {
  const out: any[] = []; for (let i = 0; i < rows.length && out.length < n; i++) out.push(rows[i]?.[col]); return out;
}
export function buildColumnMetadata(
  config: Array<{ sourceColumn?: string; type?: string; description?: string }>,
  rows: Array<Record<string, any>>,
  sampleSize = 5, // <- you can pass previewCount here in tests
) {
  return {
    columns: config.filter((r) => !!r.sourceColumn).map((r) => ({
      source_column: r.sourceColumn ?? null,
      type: r.type ?? null,
      description: r.description ?? "",
      sample: r.sourceColumn ? sampleColumnPure(rows, r.sourceColumn, sampleSize) : [],
    })),
  };
}
