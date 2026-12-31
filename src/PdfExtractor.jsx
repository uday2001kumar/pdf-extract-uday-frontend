import { useRef, useState } from "react";

const API = "http://127.0.0.1:8004/api/pdf";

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
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragSample, setDragSample] = useState(false);
  const [dragBatch, setDragBatch] = useState(false);

  const sampleInputRef = useRef(null);
  const batchInputRef = useRef(null);

  function addField(customKey) {
    const key = (typeof customKey === "string" ? customKey : name).trim();
    const val = typeof customKey === "string" ? "" : example.trim();
    if (!key) return;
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

  async function run(task) {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const extract = () =>
    run(async () => {
      setResult(null);
      const form = new FormData();
      if (samplePdf) form.append("sample_pdf", samplePdf);
      files.forEach((f) => form.append("files", f));
      form.append("fields", JSON.stringify(fields));
      const res = await post("extract/", { headers, body: form });
      setResult(await res.json());
    });

  const download = (kind) =>
    run(async () => {
      const res = await post(`export/${kind}/`, {
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ columns: result.columns, rows: result.rows }),
      });
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `details.${kind}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

  const learnedItems = (result?.template_info || []).filter(
    (item) => item.pattern || item.layout || item.matched_in_sample === false
  );

  const step1Done = Boolean(samplePdf);
  const step2Done = fields.length > 0;
  const step3Done = files.length > 0;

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
                Add a key name and optional sample value (e.g. <strong>Chassis No</strong> → <strong>MD9EHSBHJ26873995</strong>).
              </p>
            </div>
          </div>
          {fields.length > 0 && (
            <span className="badge badge-blue">{fields.length} field{fields.length === 1 ? "" : "s"}</span>
          )}
        </div>

        <div className="field-form-grid">
          <div className="field">
            <label htmlFor="field-name-input">Field name (Key)</label>
            <input
              id="field-name-input"
              className="input"
              type="text"
              value={name}
              aria-label="Field name"
              placeholder="e.g. Chassis No"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addField()}
            />
          </div>
          <div className="field">
            <label htmlFor="field-sample-input">Sample value (optional)</label>
            <input
              id="field-sample-input"
              className="input"
              type="text"
              value={example}
              aria-label="Sample value"
              placeholder="e.g. MD9EHSBHJ26873995"
              onChange={(e) => setExample(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addField()}
            />
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ height: 42 }}
            onClick={() => addField()}
            disabled={!name.trim()}
          >
            <PlusIcon />
            Add field
          </button>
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
                onClick={() => addField(q)}
              >
                + {q}
              </button>
            );
          })}
        </div>

        {fields.length > 0 && (
          <div className="chip-list">
            {fields.map((f) => (
              <span key={f.name} className="field-chip">
                <span>{f.name}</span>
                {f.example && (
                  <>
                    <span className="field-chip-arrow">→</span>
                    <span className="field-chip-val" title={f.example}>{f.example}</span>
                  </>
                )}
                <button
                  type="button"
                  className="chip-x"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => { setFields(fields.filter((x) => x.name !== f.name)); setResult(null); }}
                >
                  ×
                </button>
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
          <span className="badge badge-blue">Max 400 PDFs / ZIP</span>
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
          <p className="dropzone-sub">Supports .pdf and .zip • Up to 400 PDFs per ZIP</p>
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

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}
      </section>

      {/* Results */}
      {result && (
        <section className="card">
          <div className="card-head">
            <div>
              <h2>Extracted details</h2>
              <p className="card-sub">
                Review the extracted table below and export in your preferred format.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="badge badge-green">{result.rows.length} row{result.rows.length === 1 ? "" : "s"}</span>
              <span className="badge">{result.columns.length} cols</span>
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
                {result.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((value, i) => (
                      <td key={i}>
                        {value ? value : <span className="cell-empty">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="export-bar">
            <span className="action-hint">Download your extracted data:</span>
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
