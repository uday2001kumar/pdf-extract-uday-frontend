import { useMemo, useRef, useState } from "react";
import { API_BASE } from "./auth";
import { analyzeRows } from "./validation";

const API = `${API_BASE}/pdf`;

const QUICK_FIELDS = [
  "Chassis No",
  "Regn No",
  "Date of Regn.",
  "Regn. Validity",
  "Engine/Motor No",
  "Owner Name",
  "Fuel",
  "Address",
];

function formatBytes(bytes) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${rem}s`;
}

function getExportBaseName(fileList) {
  if (!fileList || !fileList.length) return "details";
  const zipFile = fileList.find((f) => f.name.toLowerCase().endsWith(".zip"));
  const chosen = zipFile || (fileList.length === 1 ? fileList[0] : null);
  if (!chosen) return "details";
  const stem = chosen.name.replace(/\.[^.]+$/, "").trim();
  const safe = stem.replace(/[^A-Za-z0-9._ \-()]+/g, "_").replace(/^[ .]+|[ .]+$/g, "");
  return safe || "details";
}

function UploadIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function PdfExtractor({ headers = {}, onUnauthorized }) {
  const [samplePdf, setSamplePdf] = useState(null);
  const [files, setFiles] = useState([]);
  const [fields, setFields] = useState([]);
  const [name, setName] = useState("");
  const [example, setExample] = useState("");
  const [editingIndex, setEditingIndex] = useState(null);
  const [result, setResult] = useState(null);
  const [exportBase, setExportBase] = useState("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragSample, setDragSample] = useState(false);
  const [dragBatch, setDragBatch] = useState(false);

  // Progress bar state for streaming extraction
  const [progress, setProgress] = useState(null);
  const abortRef = useRef(null);

  // Inline table editing & filter state
  const [rowFilter, setRowFilter] = useState("all"); // "all" | "issues" | "duplicates"
  const [editingCell, setEditingCell] = useState(null); // { row, col }
  const [cellDraft, setCellDraft] = useState("");

  const sampleInputRef = useRef(null);
  const batchInputRef = useRef(null);
  const fieldNameInputRef = useRef(null);

  function addOrUpdateField(customKey) {
    const key = (typeof customKey === "string" ? customKey : name).trim();
    const val = typeof customKey === "string" ? "" : example.trim();
    if (!key) return;

    if (typeof customKey !== "string" && editingIndex !== null) {
      const duplicateIdx = fields.findIndex((f, i) => i !== editingIndex && f.name === key);
      setFields((prev) => {
        if (duplicateIdx !== -1) {
          return prev
            .map((f, i) => (i === duplicateIdx ? { name: key, example: val } : f))
            .filter((_, i) => i !== editingIndex);
        }
        return prev.map((f, i) => (i === editingIndex ? { name: key, example: val } : f));
      });
      setEditingIndex(null);
      setName("");
      setExample("");
      setResult(null);
      return;
    }

    if (!fields.some((f) => f.name === key)) {
      setFields([...fields, { name: key, example: val }]);
    } else if (typeof customKey !== "string") {
      setFields(fields.map((f) => (f.name === key ? { name: key, example: val } : f)));
    }
    setResult(null);
    if (typeof customKey !== "string") {
      setName("");
      setExample("");
    }
  }

  function startEditField(index) {
    const target = fields[index];
    if (!target) return;
    setEditingIndex(index);
    setName(target.name);
    setExample(target.example || "");
    setTimeout(() => fieldNameInputRef.current?.focus(), 0);
  }

  function cancelEditField() {
    setEditingIndex(null);
    setName("");
    setExample("");
  }

  function removeField(index) {
    setFields((prev) => prev.filter((_, i) => i !== index));
    if (editingIndex === index) {
      cancelEditField();
    } else if (editingIndex !== null && index < editingIndex) {
      setEditingIndex(editingIndex - 1);
    }
    setResult(null);
  }

  function clearSample() {
    setSamplePdf(null);
    setResult(null);
    if (sampleInputRef.current) sampleInputRef.current.value = "";
  }

  function handleSampleSelect(file) {
    if (!file) return;
    setSamplePdf(file);
    setResult(null);
  }

  function handleBatchSelect(fileList) {
    const incoming = [...fileList];
    if (!incoming.length) return;
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`));
      const next = [...prev];
      incoming.forEach((f) => {
        const k = `${f.name}:${f.size}`;
        if (!seen.has(k)) next.push(f);
      });
      return next;
    });
    setResult(null);
    if (batchInputRef.current) batchInputRef.current.value = "";
  }

  function removeBatchFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setResult(null);
  }

  async function post(path, options) {
    const res = await fetch(`${API}/${path}`, { method: "POST", ...options });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const message = body.error || body.detail || `Request failed (${res.status})`;
      if (res.status === 401) {
        onUnauthorized?.(message);
      }
      throw new Error(message);
    }
    return res;
  }

  function cancelExtraction() {
    abortRef.current?.abort();
  }

  async function extract() {
    setBusy(true);
    setError("");
    setResult(null);
    setRowFilter("all");
    setEditingCell(null);
    if (editingIndex !== null) cancelEditField();

    const baseName = getExportBaseName(files);
    const form = new FormData();
    if (samplePdf) form.append("sample_pdf", samplePdf);
    files.forEach((f) => form.append("files", f));
    form.append("fields", JSON.stringify(fields));

    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = Date.now();

    setProgress({ done: 0, total: 0, current: "Preparing PDFs…", startedAt, etaSeconds: null, elapsedSeconds: 0 });

    try {
      const res = await post("extract-stream/", {
        headers,
        body: form,
        signal: controller.signal,
      });

      if (!res.body) {
        const data = await res.json();
        setExportBase(baseName);
        setResult(data);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let columns = [];
      let rows = [];
      let errors = [];
      let templateInfo = [];

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const ev = JSON.parse(trimmed);

          if (ev.type === "start") {
            columns = ev.columns || [];
            templateInfo = ev.template_info || [];
            errors = ev.errors || [];
            setExportBase(baseName);
            setProgress({
              done: 0,
              total: ev.total || 0,
              current: "Starting extraction…",
              startedAt,
              elapsedSeconds: (Date.now() - startedAt) / 1000,
              etaSeconds: null,
            });
          } else if (ev.type === "progress") {
            if (ev.row) rows.push(ev.row);
            if (ev.error) errors.push(ev.error);
            const elapsed = (Date.now() - startedAt) / 1000;
            const rate = ev.done > 0 ? elapsed / ev.done : 0;
            const remaining = Math.max(0, (ev.total || 0) - (ev.done || 0));
            setProgress({
              done: ev.done,
              total: ev.total,
              current: ev.current || "",
              startedAt,
              elapsedSeconds: elapsed,
              etaSeconds: ev.done > 0 ? rate * remaining : null,
            });
          } else if (ev.type === "complete") {
            columns = ev.columns || columns;
            rows = ev.rows || rows;
            errors = ev.errors || errors;
            templateInfo = ev.template_info || templateInfo;
            setResult({
              columns,
              rows,
              errors,
              template_info: templateInfo,
            });
          }
        }
      }
    } catch (e) {
      if (e.name === "AbortError") {
        setError("Extraction cancelled.");
      } else {
        setError(e.message);
      }
    } finally {
      abortRef.current = null;
      setProgress(null);
      setBusy(false);
    }
  }

  async function download(kind) {
    if (!result) return;
    setBusy(true);
    setError("");
    try {
      const baseName = exportBase || getExportBaseName(files);
      const res = await post(`export/${kind}/`, {
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          columns: result.columns,
          rows: result.rows,
          filename: baseName,
        }),
      });
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `${baseName}.${kind}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function beginCellEdit(rIdx, cIdx, currentValue) {
    if (cIdx === 0) return;
    setEditingCell({ row: rIdx, col: cIdx });
    setCellDraft(String(currentValue ?? ""));
  }

  function saveCellEdit() {
    if (!editingCell || !result) return;
    const { row, col } = editingCell;
    const nextVal = cellDraft.trim();
    setResult((prev) => {
      if (!prev) return prev;
      const nextRows = prev.rows.map((r, ri) =>
        ri === row ? r.map((v, ci) => (ci === col ? nextVal : v)) : r
      );
      return { ...prev, rows: nextRows };
    });
    setEditingCell(null);
    setCellDraft("");
  }

  function cancelCellEdit() {
    setEditingCell(null);
    setCellDraft("");
  }

  const analysis = useMemo(() => {
    if (!result) return null;
    return analyzeRows(result.columns, result.rows, result.template_info);
  }, [result]);

  const visibleRows = useMemo(() => {
    if (!result || !analysis) return [];
    return result.rows
      .map((row, index) => ({ row, index, flags: analysis.rowFlags[index] }))
      .filter(({ flags }) => {
        if (rowFilter === "issues") return flags.hasMissing || flags.hasInvalid;
        if (rowFilter === "duplicates") return flags.hasDuplicate;
        return true;
      });
  }, [result, analysis, rowFilter]);

  const learnedItems = (result?.template_info || []).filter(
    (item) => item.pattern || item.layout || item.matched_in_sample === false
  );

  const step1Done = Boolean(samplePdf);
  const step2Done = fields.length > 0;
  const step3Done = files.length > 0;

  const progressPercent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  return (
    <main className="workspace">
      <div className="hero">
        <div>
          <h1>Extract details from your PDFs</h1>
          <p>Define your fields once with an optional sample PDF, then process an entire batch or ZIP.</p>
        </div>

        <div className="stepper" aria-label="Progress">
          <span className={`step-pill${step1Done ? " done" : " active"}`}>
            <span className="step-dot">{step1Done ? <CheckIcon /> : "1"}</span>
            Sample
          </span>
          <span className={`step-pill${step2Done ? " done" : step1Done ? " active" : ""}`}>
            <span className="step-dot">{step2Done ? <CheckIcon /> : "2"}</span>
            Fields
          </span>
          <span className={`step-pill${step3Done ? " done" : step2Done ? " active" : ""}`}>
            <span className="step-dot">{step3Done ? <CheckIcon /> : "3"}</span>
            Extract
          </span>
        </div>
      </div>

      {/* Step 1: Sample PDF */}
      <section className="card">
        <div className="card-head">
          <div className="card-title-row">
            <span className={`step-badge${step1Done ? " done" : ""}`}>
              {step1Done ? <CheckIcon /> : "1"}
            </span>
            <div>
              <h2>Sample PDF</h2>
              <p className="card-sub">
                Upload one example PDF so the extractor learns exact positions and applies them to your whole ZIP.
              </p>
            </div>
          </div>
          <span className="badge">Optional</span>
        </div>

        <input
          ref={sampleInputRef}
          type="file"
          accept=".pdf"
          aria-label="Upload sample PDF"
          style={{ display: "none" }}
          onChange={(e) => handleSampleSelect(e.target.files?.[0] || null)}
        />

        {!samplePdf ? (
          <div
            className={`dropzone${dragSample ? " drag" : ""}`}
            role="button"
            tabIndex={0}
            onClick={() => sampleInputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && sampleInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragSample(true); }}
            onDragLeave={() => setDragSample(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragSample(false);
              handleSampleSelect(e.dataTransfer.files?.[0] || null);
            }}
          >
            <div className="dropzone-icon"><UploadIcon /></div>
            <p className="dropzone-title">
              Drop a sample PDF here, or <span>browse</span>
            </p>
            <p className="dropzone-sub">Single .pdf file • Used to learn layout coordinates</p>
          </div>
        ) : (
          <div className="file-list" style={{ marginTop: 0 }}>
            <div className="file-item">
              <div className="file-item-left">
                <div className="file-icon"><FileIcon /></div>
                <div style={{ minWidth: 0 }}>
                  <div className="file-name">{samplePdf.name}</div>
                  <div className="file-size">{formatBytes(samplePdf.size)} • Reference template</div>
                </div>
              </div>
              <button type="button" className="btn btn-danger-ghost btn-sm" onClick={clearSample}>
                Remove
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Step 2: Fields */}
      <section className="card">
        <div className="card-head">
          <div className="card-title-row">
            <span className={`step-badge${step2Done ? " done" : ""}`}>
              {step2Done ? <CheckIcon /> : "2"}
            </span>
            <div>
              <h2>Fields to extract</h2>
              <p className="card-sub">
                Add a key name and optional sample value (e.g. <strong>Chassis No</strong> → <strong>MD9EHSBHJ26873995</strong>). Click the edit icon on any chip to update it.
              </p>
            </div>
          </div>
          {fields.length > 0 && (
            <span className="badge badge-blue">{fields.length} field{fields.length === 1 ? "" : "s"}</span>
          )}
        </div>

        <div className="field-form-grid">
          <div className="field">
            <label htmlFor="field-name-input">
              {editingIndex !== null ? "Edit field name (Key)" : "Field name (Key)"}
            </label>
            <input
              ref={fieldNameInputRef}
              id="field-name-input"
              className="input"
              type="text"
              value={name}
              aria-label="Field name"
              placeholder="e.g. Chassis No"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addOrUpdateField();
                if (e.key === "Escape" && editingIndex !== null) cancelEditField();
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="field-sample-input">
              {editingIndex !== null ? "Edit sample value (optional)" : "Sample value (optional)"}
            </label>
            <input
              id="field-sample-input"
              className="input"
              type="text"
              value={example}
              aria-label="Sample value"
              placeholder="e.g. MD9EHSBHJ26873995"
              onChange={(e) => setExample(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addOrUpdateField();
                if (e.key === "Escape" && editingIndex !== null) cancelEditField();
              }}
            />
          </div>
          <div className="field-form-actions">
            <button
              type="button"
              className="btn btn-primary"
              style={{ height: 42 }}
              onClick={() => addOrUpdateField()}
              disabled={!name.trim()}
            >
              {editingIndex !== null ? (
                "Update field"
              ) : (
                <>
                  <PlusIcon />
                  Add field
                </>
              )}
            </button>
            {editingIndex !== null && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ height: 42 }}
                onClick={cancelEditField}
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        <div className="quick-add">
          <span className="quick-label">Quick add (RC):</span>
          {QUICK_FIELDS.map((q) => {
            const exists = fields.some((f) => f.name === q);
            return (
              <button
                key={q}
                type="button"
                className="quick-chip"
                disabled={exists}
                onClick={() => addOrUpdateField(q)}
              >
                + {q}
              </button>
            );
          })}
        </div>

        {fields.length > 0 && (
          <div className="chip-list">
            {fields.map((f, idx) => (
              <span
                key={`${f.name}-${idx}`}
                className={`field-chip${editingIndex === idx ? " editing" : ""}`}
              >
                <span>{f.name}</span>
                {f.example && (
                  <>
                    <span className="field-chip-arrow">→</span>
                    <span className="field-chip-val" title={f.example}>{f.example}</span>
                  </>
                )}
                <span className="chip-actions">
                  <button
                    type="button"
                    className="chip-edit"
                    title={`Edit ${f.name}`}
                    aria-label={`Edit ${f.name}`}
                    onClick={() => startEditField(idx)}
                  >
                    <EditIcon />
                  </button>
                  <button
                    type="button"
                    className="chip-x"
                    title={`Remove ${f.name}`}
                    aria-label={`Remove ${f.name}`}
                    onClick={() => removeField(idx)}
                  >
                    ×
                  </button>
                </span>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Step 3: Batch upload & extract */}
      <section className="card">
        <div className="card-head">
          <div className="card-title-row">
            <span className={`step-badge${step3Done ? " done" : ""}`}>
              {step3Done ? <CheckIcon /> : "3"}
            </span>
            <div>
              <h2>Upload PDFs or a ZIP</h2>
              <p className="card-sub">
                Drop one or more PDFs, or a ZIP archive containing matching documents.
              </p>
            </div>
          </div>
        </div>

        <input
          ref={batchInputRef}
          type="file"
          accept=".pdf,.zip"
          multiple
          aria-label="Upload PDFs or a ZIP"
          style={{ display: "none" }}
          onChange={(e) => handleBatchSelect(e.target.files)}
        />

        <div
          className={`dropzone${dragBatch ? " drag" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => batchInputRef.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && batchInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragBatch(true); }}
          onDragLeave={() => setDragBatch(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragBatch(false);
            handleBatchSelect(e.dataTransfer.files);
          }}
        >
          <div className="dropzone-icon"><UploadIcon /></div>
          <p className="dropzone-title">
            Drop PDFs or a ZIP here, or <span>browse files</span>
          </p>
          <p className="dropzone-sub">Supports .pdf and .zip files</p>
        </div>

        {files.length > 0 && (
          <div className="file-list">
            {files.map((f, idx) => (
              <div key={`${f.name}-${idx}`} className="file-item">
                <div className="file-item-left">
                  <div className="file-icon"><FileIcon /></div>
                  <div style={{ minWidth: 0 }}>
                    <div className="file-name">{f.name}</div>
                    <div className="file-size">{formatBytes(f.size)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger-ghost btn-sm"
                  onClick={() => removeBatchFile(idx)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="action-bar">
          <span className="action-hint">
            {!fields.length
              ? "Add at least one field in Step 2."
              : !files.length
                ? "Upload at least one PDF or ZIP file."
                : `Ready to extract ${fields.length} field(s) from ${files.length} upload(s).`}
          </span>

          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={extract}
            disabled={busy || !files.length || !fields.length}
          >
            {busy ? (
              <>
                <span className="spinner" />
                Extracting…
              </>
            ) : (
              <>
                <SparkIcon />
                Show details
              </>
            )}
          </button>
        </div>

        {progress && (
          <div className="progress-card" role="status" aria-live="polite">
            <div className="progress-top">
              <span className="progress-title">
                {progress.total > 0
                  ? `Processed ${progress.done} / ${progress.total} PDFs`
                  : "Preparing files…"}
              </span>
              <span className="progress-stats">
                {progress.total > 0 ? `${progressPercent}%` : ""}
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${progress.total > 0 ? progressPercent : 10}%` }}
              />
            </div>
            <div className="progress-foot">
              <span className="progress-file" title={progress.current}>
                {progress.current || "Working…"}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span>
                  Elapsed: {formatDuration(progress.elapsedSeconds)}
                  {progress.etaSeconds !== null ? ` • ETA: ~${formatDuration(progress.etaSeconds)}` : ""}
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={cancelExtraction}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}
      </section>

      {/* Results */}
      {result && analysis && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Extracted details</h2>
              <p className="card-sub">
                Click any cell to edit it before downloading. Highlights update live as you fix values.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="badge badge-green">
                {analysis.counts.total} row{analysis.counts.total === 1 ? "" : "s"}
              </span>
              {analysis.counts.missingCells > 0 && (
                <span className="badge badge-warn">
                  {analysis.counts.missingCells} missing
                </span>
              )}
              {analysis.counts.invalidCells > 0 && (
                <span className="badge badge-warn">
                  {analysis.counts.invalidCells} invalid
                </span>
              )}
              {analysis.counts.duplicateCells > 0 && (
                <span className="badge badge-danger">
                  {analysis.counts.duplicateCells} duplicate{analysis.counts.duplicateCells === 1 ? "" : "s"}
                </span>
              )}
            </div>
          </div>

          {learnedItems.length > 0 && (
            <div className="learned-grid">
              {learnedItems.map((item) => {
                const parts = [];
                if (item.layout) parts.push(`Position: ${item.layout}`);
                if (item.pattern) parts.push(`Format: ${item.pattern}`);
                const missed = item.matched_in_sample === false;
                return (
                  <div key={item.field} className={`learned-item${missed ? " warn" : ""}`}>
                    <div className="learned-item-title">{item.field}</div>
                    <div className="learned-item-meta">
                      {missed
                        ? `Sample not found in PDF${item.pattern ? ` • ${item.pattern}` : ""}`
                        : parts.join(" • ")}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {result.errors.length > 0 && (
            <div className="alert alert-error" style={{ marginBottom: 14, flexDirection: "column", gap: 4 }}>
              {result.errors.map((e) => (
                <div key={e}>{e}</div>
              ))}
            </div>
          )}

          <div className="filter-bar">
            <div className="filter-tabs" role="tablist" aria-label="Filter rows">
              <button
                type="button"
                role="tab"
                aria-selected={rowFilter === "all"}
                className={`filter-tab${rowFilter === "all" ? " active" : ""}`}
                onClick={() => setRowFilter("all")}
              >
                All rows ({analysis.counts.total})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rowFilter === "issues"}
                className={`filter-tab${rowFilter === "issues" ? " active" : ""}`}
                onClick={() => setRowFilter("issues")}
              >
                Only missing / invalid ({analysis.counts.missingOrInvalidRows})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rowFilter === "duplicates"}
                className={`filter-tab${rowFilter === "duplicates" ? " active" : ""}`}
                onClick={() => setRowFilter("duplicates")}
              >
                Duplicates ({analysis.counts.duplicateRows})
              </button>
            </div>
            <span className="action-hint">Click any value cell to edit inline</span>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {result.columns.map((c, i) => (
                    <th key={i}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={result.columns.length}
                      style={{ textAlign: "center", padding: "24px", color: "#64748b" }}
                    >
                      No rows match this filter.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map(({ row, index: rIdx }) => (
                    <tr key={rIdx}>
                      {row.map((value, cIdx) => {
                        const isEditing =
                          editingCell?.row === rIdx && editingCell?.col === cIdx;
                        const issues = analysis.cellIssues[`${rIdx}:${cIdx}`] || [];
                        const hasDup = issues.some((i) => i.kind === "duplicate");
                        const hasInvalid = issues.some((i) => i.kind === "invalid");
                        const hasMissing = issues.some((i) => i.kind === "missing");

                        const cellClass = [
                          cIdx > 0 ? "cell-editable" : "",
                          hasDup
                            ? "cell-duplicate"
                            : hasInvalid
                              ? "cell-invalid"
                              : hasMissing
                                ? "cell-missing"
                                : "",
                        ]
                          .filter(Boolean)
                          .join(" ");

                        const tooltip = issues.map((i) => i.message).join(" • ") || (cIdx > 0 ? "Click to edit" : "");

                        return (
                          <td
                            key={cIdx}
                            className={cellClass}
                            title={tooltip}
                            onClick={() => {
                              if (!isEditing && cIdx > 0) beginCellEdit(rIdx, cIdx, value);
                            }}
                          >
                            {isEditing ? (
                              <input
                                className="cell-input"
                                type="text"
                                autoFocus
                                value={cellDraft}
                                onChange={(e) => setCellDraft(e.target.value)}
                                onBlur={saveCellEdit}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveCellEdit();
                                  if (e.key === "Escape") cancelCellEdit();
                                }}
                              />
                            ) : (
                              <span className="cell-inner">
                                <span>{value ? value : <span className="cell-empty">—</span>}</span>
                                {hasDup && <span className="cell-tag cell-tag-dup">Dup</span>}
                                {!hasDup && hasInvalid && (
                                  <span className="cell-tag cell-tag-invalid">Check</span>
                                )}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="export-bar">
            <span className="action-hint">
              Download as <strong>{exportBase}.pdf</strong> / <strong>.csv</strong> / <strong>.xlsx</strong>
              {rowFilter !== "all" ? ` (exports all ${analysis.counts.total} rows)` : ""}
            </span>
            <div className="export-group">
              <button type="button" className="btn btn-pdf btn-sm" disabled={busy} onClick={() => download("pdf")}>
                <DownloadIcon />
                Download PDF
              </button>
              <button type="button" className="btn btn-csv btn-sm" disabled={busy} onClick={() => download("csv")}>
                <DownloadIcon />
                Download CSV
              </button>
              <button type="button" className="btn btn-xlsx btn-sm" disabled={busy} onClick={() => download("xlsx")}>
                <DownloadIcon />
                Download Excel
              </button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
