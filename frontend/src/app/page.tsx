"use client";

import { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import {
  ArrowRight,
  BadgeCheck,
  BrainCircuit,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Moon,
  Sparkles,
  UploadCloud,
  X,
  XCircle,
} from "lucide-react";
import { importCsv } from "@/lib/api";
import type { CRMRecord, ImportResponse, PreviewRow, SkippedRecord } from "@/types/crm";

const sampleCsv = `created_at,name,email,country_code,mobile_without_country_code,company,city,state,country,lead_owner,crm_status,crm_note,data_source,possession_time,description
2026-05-13 14:20:48,John Doe,john.doe@example.com,+91,9876543210,GrowEasy,Mumbai,Maharashtra,India,test@gmail.com,GOOD_LEAD_FOLLOW_UP,Client is asking to reschedule demo,,,
2026-05-13 14:25:30,Sarah Johnson,sarah.johnson@example.com,+91,9876543211,Tech Solutions,Bangalore,Karnataka,India,test@gmail.com,DID_NOT_CONNECT,"Person was busy, will try again next week",,,`;

const crmColumns: Array<keyof CRMRecord> = [
  "created_at",
  "name",
  "email",
  "country_code",
  "mobile_without_country_code",
  "company",
  "city",
  "state",
  "country",
  "lead_owner",
  "crm_status",
  "crm_note",
  "data_source",
  "possession_time",
  "description",
];

function downloadSample() {
  const blob = new Blob([sampleCsv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "groweasy-sample-template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function normalizeRows(rows: PreviewRow[]) {
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key.trim() || "Unnamed column", String(value ?? "").trim()]))
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone: "green" | "blue" | "orange";
}) {
  return (
    <div className={`stat-card ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PreviewTable({ rows }: { rows: PreviewRow[] }) {
  const columns = useMemo(() => Array.from(new Set(rows.flatMap((row) => Object.keys(row)))), [rows]);
  if (!rows.length) return null;

  return (
    <div className="table-shell">
      <table>
        <thead>
          <tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, 100).map((row, index) => (
            <tr key={index}>
              {columns.map((column) => (
                <td key={column}>{row[column] || "-"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CRMTable({ records }: { records: CRMRecord[] }) {
  if (!records.length) return <p className="empty-state">No parsed records yet.</p>;

  return (
    <div className="table-shell result-table">
      <table>
        <thead>
          <tr>
            {crmColumns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.source_row_index}>
              {crmColumns.map((column) => (
                <td key={column}>
                  {column === "crm_status" && record[column] ? (
                    <span className="status-pill">{record[column]}</span>
                  ) : (
                    record[column] || "-"
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SkippedTable({ skipped }: { skipped: SkippedRecord[] }) {
  if (!skipped.length) return <p className="empty-state success">Great! No records were skipped.</p>;

  return (
    <div className="table-shell skipped-table">
      <table>
        <thead>
          <tr>
            <th>Row</th>
            <th>Reason</th>
            <th>Raw Data</th>
          </tr>
        </thead>
        <tbody>
          {skipped.map((item) => (
            <tr key={item.source_row_index}>
              <td>{item.source_row_index}</td>
              <td>{item.reason}</td>
              <td>{JSON.stringify(item.raw)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Home() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [activeResultTab, setActiveResultTab] = useState<"success" | "skipped">("success");

  const handleFile = (selectedFile: File) => {
    setError("");
    setResult(null);
    if (!selectedFile.name.toLowerCase().endsWith(".csv")) {
      setError("Please upload a valid CSV file.");
      return;
    }

    Papa.parse<PreviewRow>(selectedFile, {
      header: true,
      skipEmptyLines: true,
      complete: (parsed) => {
        if (parsed.errors.length) {
          setError(parsed.errors[0].message);
          return;
        }
        const rows = normalizeRows(parsed.data);
        setFile(selectedFile);
        setPreviewRows(rows);
        setShowPreviewModal(true);
      },
      error: (parseError) => setError(parseError.message),
    });
  };

  const resetUpload = () => {
    setFile(null);
    setPreviewRows([]);
    setResult(null);
    setError("");
    setShowPreviewModal(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const confirmImport = async () => {
    if (!file) return;
    setIsImporting(true);
    setError("");
    try {
      const data = await importCsv(file);
      setResult(data);
      setActiveResultTab("success");
      setShowPreviewModal(false);
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Something went wrong.");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">G</div>
          <div>
            <strong>GrowEasy</strong>
            <span>AI Import Center</span>
          </div>
        </div>
        <nav>
          <a className="active">Lead Sources</a>
        </nav>
        <div className="sidebar-card">
          <Moon size={18} />
          <span>Dark mode ready UI</span>
        </div>
      </aside>

      <section className="content">
        <header className="hero">
          <div>
            <p className="eyebrow">
              <Sparkles size={16} /> AI-powered CSV importer
            </p>
            <h1>Turn any messy lead CSV into GrowEasy CRM records.</h1>
            <p className="subtext">
              Upload, preview, confirm, and let AI map unknown columns into clean CRM fields with skipped-row reporting.
            </p>
          </div>
          <div className="hero-badge">
            <BrainCircuit />
            <span>Batch AI extraction</span>
          </div>
        </header>

        <section className="workflow-grid">
          <div className="panel upload-panel">
            <div className="section-heading">
              <div>
                <span>Step 1</span>
                <h2>Upload CSV</h2>
              </div>
              <button className="ghost-button" onClick={downloadSample}>
                <Download size={16} /> Sample
              </button>
            </div>

            <div
              className={`drop-zone ${isDragging ? "dragging" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                const selectedFile = event.dataTransfer.files?.[0];
                if (selectedFile) handleFile(selectedFile);
              }}
              onClick={() => inputRef.current?.click()}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                hidden
                onChange={(event) => {
                  const selectedFile = event.target.files?.[0];
                  if (selectedFile) handleFile(selectedFile);
                }}
              />
              <div className="upload-icon">
                <UploadCloud size={34} />
              </div>
              <h3>{file ? file.name : "Drop your CSV file here"}</h3>
              <p>{file ? `${previewRows.length} rows detected` : "or click to browse from your computer"}</p>
              <span className="file-chip">Supported: .csv files</span>
            </div>

            {error ? <div className="error-box">{error}</div> : null}

            <div className="step-list">
              <div className={previewRows.length ? "done" : ""}>
                <FileSpreadsheet size={18} /> CSV parsed locally
              </div>
              <div className={result ? "done" : ""}>
                <Database size={18} /> Saved to SQLite import history
              </div>
              <div className={result ? "done" : ""}>
                <BadgeCheck size={18} /> CRM-ready JSON returned
              </div>
            </div>
          </div>

          <div className="panel confirm-panel">
            <div className="section-heading">
              <div>
                <span>Step 2</span>
                <h2>Preview & Confirm</h2>
              </div>
            </div>
            <p className="muted">
              AI processing starts only after confirmation. This keeps the upload experience transparent and cost-aware.
            </p>
            <button className="primary-button" disabled={!file || isImporting} onClick={confirmImport}>
              {isImporting ? (
                <>
                  <Loader2 className="spin" size={18} /> Processing with AI
                </>
              ) : (
                <>
                  Confirm Import <ArrowRight size={18} />
                </>
              )}
            </button>
            {isImporting ? (
              <div className="progress-card">
                <span />
                <p>Mapping columns, validating contacts, and preparing CRM records...</p>
              </div>
            ) : null}
          </div>
        </section>

        {previewRows.length ? (
          <section className="panel">
            <div className="section-heading">
              <div>
                <span>Raw CSV Preview</span>
                <h2>{previewRows.length} uploaded rows</h2>
              </div>
              <span className="table-note">Showing first 100 rows</span>
            </div>
            <PreviewTable rows={previewRows} />
          </section>
        ) : null}

        {result ? (
          <section className="panel result-panel">
            <div className="section-heading">
              <div>
                <span>Step 4</span>
                <h2>Parsed CRM Result</h2>
              </div>
              <span className="import-id">Import #{result.import_id}</span>
            </div>

            <div className="stats-grid">
              <StatCard label="Total rows" value={result.total_rows} tone="blue" />
              <StatCard label="Imported" value={result.total_imported} tone="green" />
              <StatCard label="Skipped" value={result.total_skipped} tone="orange" />
            </div>

            <div className="tabs">
              <button className={activeResultTab === "success" ? "active" : ""} onClick={() => setActiveResultTab("success")}>
                <CheckCircle2 size={16} /> Successfully Parsed
              </button>
              <button className={activeResultTab === "skipped" ? "active" : ""} onClick={() => setActiveResultTab("skipped")}>
                <XCircle size={16} /> Skipped Records
              </button>
            </div>

            {activeResultTab === "success" ? <CRMTable records={result.records} /> : <SkippedTable skipped={result.skipped} />}
          </section>
        ) : null}
      </section>

      {file && previewRows.length && showPreviewModal ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Import leads preview">
          <div className="import-modal">
            <div className="modal-header">
              <div>
                <h2>Import Leads via CSV</h2>
                <p>Review your file first, then start AI mapping into GrowEasy CRM fields.</p>
              </div>
              <span className="modal-ai-badge">
                <BrainCircuit size={15} /> AI Preview
              </span>
              <button className="icon-button" onClick={() => setShowPreviewModal(false)} aria-label="Close preview">
                <X size={20} />
              </button>
            </div>

            <div className="file-preview-card">
              <div className="csv-file-icon">
                <FileSpreadsheet size={22} />
              </div>
              <div>
                <strong>{file.name}</strong>
                <span>{(file.size / 1024).toFixed(2)} KB • {previewRows.length} rows detected</span>
              </div>
              <div className="file-health">
                <CheckCircle2 size={16} /> Ready to import
              </div>
              <button className="icon-button subtle" onClick={resetUpload} aria-label="Remove file">
                <X size={18} />
              </button>
            </div>

            <PreviewTable rows={previewRows} />

            {error ? <div className="error-box">{error}</div> : null}

            <div className="modal-actions">
              <button className="secondary-button" disabled={isImporting} onClick={resetUpload}>
                Cancel
              </button>
              <button className="modal-upload-button" disabled={isImporting} onClick={confirmImport}>
                {isImporting ? (
                  <>
                    <Loader2 className="spin" size={18} /> Processing...
                  </>
                ) : (
                  "Start AI Import"
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
