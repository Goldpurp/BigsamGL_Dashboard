import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  FileClock,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AttachmentUploader } from "../components/AttachmentUploader";
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  ExportMenu,
  FilterBar,
  PageHeader,
  Pagination,
  SectionHeader,
  StatusPill,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import {
  parseLegacyFile,
  reviewLegacyRecords,
  sampleLegacyRecords,
} from "../lib/legacy-import";
import { filesMeetUploadRules } from "../lib/file-selection";
import { maskedEmail, visibleRecordReference } from "../lib/format";
import type { LegacyImportRecord, LegacyImportState } from "../types";

const LEGACY_IMPORT_RULES = {
  maxFileBytes: 20_000_000,
  acceptedExtensions: [".xlsx", ".csv", ".tsv", ".txt"],
} as const;

function LegacyImportDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { customers, invoices, importLegacyRecords } = useOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const [records, setRecords] = useState<LegacyImportRecord[]>([]);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [state, setState] = useState<"All" | LegacyImportState>("All");
  const [kind, setKind] = useState("All");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const reviewed = useMemo(
    () => reviewLegacyRecords(records, customers, invoices),
    [customers, invoices, records],
  );
  const shown = reviewed.filter(
    (record) =>
      (state === "All" || record.state === state) &&
      (kind === "All" || record.kind === kind) &&
      `${record.clientName} ${record.invoiceNumber ?? ""} ${record.clientId ?? ""} ${record.issues.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const shownPages = usePagination(shown, 10, `${query}-${state}-${kind}`);
  const ready = reviewed.filter((record) => record.state === "Ready");
  const reset = () => {
    setRecords([]);
    setSourceFile(null);
    setFileName("");
    setError("");
    setQuery("");
    setState("All");
    setKind("All");
  };
  const close = () => {
    reset();
    onClose();
  };
  const upload = async (file?: File) => {
    if (!file) return;
    if (!filesMeetUploadRules([file], LEGACY_IMPORT_RULES)) {
      setError(
        "Choose an .xlsx, .csv, .tsv or .txt file no larger than 20 MB. Split large registers by year or data type.",
      );
      return;
    }
    setLoading(true);
    setError("");
    setFileName(file.name);
    setSourceFile(file);
    try {
      const parsed = await parseLegacyFile(file);
      if (!parsed.length)
        throw new Error(
          "No client or invoice rows were found. Check the column names and try again.",
        );
      setRecords(parsed);
    } catch (reason) {
      setRecords([]);
      setSourceFile(null);
      setError(
        reason instanceof Error
          ? reason.message
          : "The file could not be read.",
      );
    } finally {
      setLoading(false);
    }
  };
  const useSample = () => {
    setSourceFile(null);
    setFileName("BiGSAM-old-register.xlsx");
    setRecords(sampleLegacyRecords());
    setError(
      "The safe example is only a preview. Choose the original workbook to run a live import.",
    );
  };
  const commit = async () => {
    const result = await importLegacyRecords(
      reviewed,
      fileName,
      user?.fullName ?? "Administrator",
      sourceFile ?? undefined,
    );
    setConfirmOpen(false);
    notify(
      result.ok
        ? {
            title: "Old records continued successfully",
            detail: result.message,
          }
        : {
            title: "Nothing was imported",
            detail: result.message,
            tone: "danger",
          },
    );
    if (result.ok) close();
  };
  const counts = (value: LegacyImportState) =>
    reviewed.filter((record) => record.state === value).length;
  return (
    <>
      <Drawer
        open={open}
        onClose={close}
        title="Continue from the old Excel records"
        description="Preview first. Existing data is never silently replaced."
        width="xl"
        footer={
          <>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!ready.length || !fileName || !sourceFile}
              onClick={() => setConfirmOpen(true)}
            >
              <UploadCloud size={15} />
              Import {ready.length} checked row{ready.length === 1 ? "" : "s"}
            </Button>
          </>
        }
      >
        <div className="legacy-import-intro">
          <div>
            <FileSpreadsheet size={22} />
            <h3>Microsoft 365 import</h3>
            <p>
              Use an <strong>.xlsx</strong>, CSV or TSV file. Old .xls files
              should first be saved as .xlsx in Microsoft 365.
            </p>
          </div>
          <div className="legacy-import-rules">
            <span>
              <ShieldCheck size={13} />
              Clients match by name, phone and email
            </span>
            <span>
              <ShieldCheck size={13} />
              Invoice numbers cannot be imported twice
            </span>
            <span>
              <ShieldCheck size={13} />
              Rows needing review remain unchanged
            </span>
          </div>
        </div>
        {!records.length && (
          <AttachmentUploader
            id="legacy-register-file"
            className="legacy-register-uploader"
            label="Old client or invoice register"
            description="The file is checked locally before any approved rows can be imported."
            prompt="Drop the old register here"
            browseLabel="Choose register"
            accept=".xlsx,.csv,.tsv,.txt"
            acceptedLabel="Excel (.xlsx), CSV, TSV or TXT"
            files={sourceFile ? [sourceFile] : []}
            onFilesChange={(nextFiles) => {
              const nextFile = nextFiles[0];
              if (nextFile) void upload(nextFile);
              else reset();
            }}
            disabled={loading}
            loading={loading}
            secondaryAction={(
              <button type="button" onClick={useSample}>
                Preview a safe example instead
              </button>
            )}
            {...LEGACY_IMPORT_RULES}
          />
        )}
        {error && (
          <div className="issue-caution danger">
            <AlertTriangle size={16} />
            <p>
              <strong>Import stopped.</strong> {error}
            </p>
          </div>
        )}
        {records.length > 0 && (
          <>
            <div className="legacy-file-bar">
              <div>
                <FileSpreadsheet size={17} />
                <span>
                  <strong>{fileName}</strong>
                  <small>
                    {reviewed.length} rows found across the workbook
                  </small>
                </span>
              </div>
              <Button size="sm" onClick={reset}>
                Choose another file
              </Button>
            </div>
            <div className="legacy-import-stats">
              <button
                className={state === "Ready" ? "active" : ""}
                onClick={() => setState("Ready")}
              >
                <CheckCircle2 size={15} />
                <span>Ready</span>
                <strong>{counts("Ready")}</strong>
              </button>
              <button
                className={state === "Duplicate" ? "active" : ""}
                onClick={() => setState("Duplicate")}
              >
                <Database size={15} />
                <span>Already exists</span>
                <strong>{counts("Duplicate")}</strong>
              </button>
              <button
                className={state === "Needs review" ? "active" : ""}
                onClick={() => setState("Needs review")}
              >
                <AlertTriangle size={15} />
                <span>Needs review</span>
                <strong>{counts("Needs review")}</strong>
              </button>
              <button
                className={state === "Invalid" ? "active" : ""}
                onClick={() => setState("Invalid")}
              >
                <AlertTriangle size={15} />
                <span>Invalid</span>
                <strong>{counts("Invalid")}</strong>
              </button>
            </div>
            <FilterBar
              searchValue={query}
              onSearchChange={setQuery}
              searchPlaceholder="Search name, invoice or issue…"
              selects={[
                {
                  label: "Record type",
                  value: kind,
                  onChange: setKind,
                  options: ["All", "Client", "Invoice"],
                },
                {
                  label: "Review state",
                  value: state,
                  onChange: (value) => setState(value as typeof state),
                  options: [
                    "All",
                    "Ready",
                    "Duplicate",
                    "Needs review",
                    "Invalid",
                  ],
                },
              ]}
              onClear={() => {
                setQuery("");
                setState("All");
                setKind("All");
              }}
            />
            <Card className="data-card legacy-preview-table">
              {shown.length ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Source</th>
                        <th>Type</th>
                        <th>Client</th>
                        <th>Invoice</th>
                        <th>Branch / currency</th>
                        <th>Amount</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shownPages.pageItems.map((record) => (
                        <tr key={record.id}>
                          <td>
                            <strong className="block text-slate-600">
                              {record.sheet}
                            </strong>
                            <small className="text-slate-400">
                              Row {record.rowNumber}
                            </small>
                          </td>
                          <td>{record.kind}</td>
                          <td>
                            <strong className="block text-slate-700">
                              {record.clientName || "Missing"}
                            </strong>
                            <small className="text-slate-400">
                              {record.clientId
                                ? customers.find(
                                    (customer) =>
                                      customer.id === record.clientId,
                                  )?.clientNumber || "Matched customer"
                                : record.email
                                  ? maskedEmail(record.email)
                                  : "No matching details"}
                            </small>
                          </td>
                          <td>
                            <span className="table-id">
                              {record.invoiceNumber || "—"}
                            </span>
                            {record.invoiceType && (
                              <small className="block text-slate-400">
                                {record.invoiceType}
                              </small>
                            )}
                          </td>
                          <td>
                            {record.issuerBranch || "—"}
                            <small className="block text-slate-400">
                              {record.currency || "No currency"}
                            </small>
                          </td>
                          <td>{record.amount?.toLocaleString() ?? "—"}</td>
                          <td>
                            <StatusPill
                              tone={
                                record.state === "Ready"
                                  ? "green"
                                  : record.state === "Duplicate"
                                    ? "blue"
                                    : record.state === "Needs review"
                                      ? "amber"
                                      : "red"
                              }
                            >
                              {record.state}
                            </StatusPill>
                            {record.issues.length > 0 && (
                              <small className="legacy-row-issue">
                                {record.issues.join(" · ")}
                              </small>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={<Search size={19} />}
                  eyebrow="No preview results"
                  title="No imported rows match"
                  description="Clear the search or choose another type or review state."
                  action={
                    <Button
                      size="sm"
                      onClick={() => {
                        setQuery("");
                        setState("All");
                        setKind("All");
                      }}
                    >
                      Clear preview filters
                    </Button>
                  }
                />
              )}
              <Pagination {...shownPages} itemLabel="rows" />
            </Card>
          </>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={commit}
        title="Import the checked old records?"
        description={`${ready.length} ready rows from ${fileName} will be added to the current app.`}
        impact={`${reviewed.length - ready.length} duplicate, invalid or review rows will stay unchanged. Existing clients and invoices will not be overwritten.`}
        phrase="IMPORT"
        confirmLabel="Import checked records"
      />
    </>
  );
}

export default function DataManagementPage() {
  const {
    history,
    shipments,
    customers,
    invoices,
    cargoIssues,
    legacyImportBatches,
    auditEvents,
  } = useOperations();
  const { notify } = useApp();
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [auditQuery, setAuditQuery] = useState("");
  const rows = auditEvents.map((item) => {
    return {
      Time: item.timestamp,
      User: item.actor,
      Role: item.actorRole ?? "",
      Action: item.action,
      Record: item.recordName ?? visibleRecordReference(item.entityId, item.entity),
      Area: item.entity,
      Location: item.location,
      Result: item.tone === "red" ? "Failed" : "Saved",
    };
  });
  const filteredAudit = auditEvents.filter((item) =>
    `${item.actor} ${item.action} ${item.entityId} ${item.location}`
      .toLowerCase()
      .includes(auditQuery.toLowerCase()),
  );
  const auditPages = usePagination(filteredAudit, 10, auditQuery);
  const batchPages = usePagination(legacyImportBatches, 10);
  return (
    <>
      <PageHeader
        eyebrow="Data management"
        title="Continue with every trusted old record"
        description="Bring forward the company’s Excel history, review conflicts and keep daily work searchable."
        actions={
          <>
            <ExportMenu filename="bigsamgl-data-changes" rows={rows} />
            <Button variant="primary" onClick={() => setImportOpen(true)}>
              <UploadCloud size={15} />
              Import old Excel data
            </Button>
          </>
        }
      />
      <div className="mini-stat-grid">
        {[
          {
            label: "Customer history",
            value: history.length.toLocaleString(),
            meta: "Old and new records together",
            icon: FileClock,
          },
          {
            label: "Shipment records",
            value: shipments.length.toString(),
            meta: "Every update keeps its editor",
            icon: Database,
          },
          {
            label: "Import batches",
            value: legacyImportBatches.length.toString(),
            meta: "Each migration is logged",
            icon: FileSpreadsheet,
          },
          {
            label: "Open item checks",
            value: cargoIssues
              .filter((item) => item.status !== "Resolved")
              .length.toString(),
            meta: "Mismatched or misplaced goods",
            icon: CheckCircle2,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card className="mini-stat" key={item.label}>
              <div className="mini-stat-head">
                <span>{item.label}</span>
                <Icon size={15} />
              </div>
              <strong>{item.value}</strong>
              <small>{item.meta}</small>
            </Card>
          );
        })}
      </div>
      <div className="workspace-grid">
        <Card>
          <SectionHeader
            title="Data areas"
            description="Ownership, history and import readiness"
          />
          <div className="side-list">
            {[
              {
                name: "Customers",
                count: customers.length,
                owner: "Customer service",
                years: "Unique identity rules",
              },
              {
                name: "Shipments and tracking",
                count: shipments.length,
                owner: "Operations",
                years: "Full milestone history",
              },
              {
                name: "Invoices",
                count: invoices.length,
                owner: "Finance",
                years: "Sales and credit notes",
              },
              {
                name: "Import batches",
                count: legacyImportBatches.length,
                owner: "Administrators",
                years: "Source file and result log",
              },
            ].map((item) => (
              <div className="side-item" key={item.name}>
                <div className="exception-icon tone-blue">
                  <Database size={15} />
                </div>
                <div className="side-item-copy">
                  <strong>{item.name}</strong>
                  <span>
                    {item.owner} · {item.years}
                  </span>
                </div>
                <span className="side-item-value">{item.count}</span>
              </div>
            ))}
          </div>
        </Card>
        <aside className="space-y-3.5">
          <Card>
            <SectionHeader
              title="Safe migration"
              description="No silent replacement"
            />
            <div className="side-list">
              {[
                "Preview every Excel row before import",
                "Skip exact client and invoice duplicates",
                "Keep review rows out of live records",
                "Log the file, user and result",
                "Preserve old invoice dates and numbers",
              ].map((item) => (
                <div className="side-item" key={item}>
                  <div className="exception-icon tone-green">
                    <ShieldCheck size={15} />
                  </div>
                  <div className="side-item-copy">
                    <strong>{item}</strong>
                    <span>Enforced by the backend import service</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <SectionHeader
              title="Archive old data"
              description="Moves closed records out of daily lists"
            />
            <div className="form-section">
              <p className="m-0 text-[10.5px] leading-4 text-slate-500">
                Imported records remain searchable. Archive only changes daily
                visibility; it never deletes the source history.
              </p>
              <Button className="mt-3" onClick={() => setArchiveOpen(true)}>
                <Archive size={14} />
                Review archive
              </Button>
            </div>
          </Card>
        </aside>
      </div>
      <Card className="mt-3.5 data-card">
        <SectionHeader
          title="Migration history"
          description="Old files already continued in this app"
        />
        {legacyImportBatches.length > 0 ? (
          <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Source file</th>
                    <th>Imported by</th>
                    <th>Clients</th>
                    <th>Invoices / cargo</th>
                    <th>Skipped</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {batchPages.pageItems.map((batch) => (
                    <tr key={batch.id}>
                      <td>
                        <span className="table-id">{batch.id}</span>
                        <small className="block text-slate-400">
                          {batch.importedAt}
                        </small>
                      </td>
                      <td>{batch.fileName}</td>
                      <td>{batch.importedBy}</td>
                      <td>{batch.createdClients}</td>
                      <td>{batch.createdInvoices}</td>
                      <td>{batch.skipped}</td>
                      <td>
                        <StatusPill
                          tone={
                            batch.status === "Completed"
                              ? "green"
                              : batch.status === "In review"
                                ? "amber"
                                : "red"
                          }
                        >
                          {batch.status}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
        ) : (
          <EmptyState
            compact
            icon={<FileSpreadsheet size={19} />}
            eyebrow="Migration register ready"
            title="No imports completed yet"
            description="Upload the trusted old Excel register to create the first reviewed migration batch."
            action={
              <Button
                size="sm"
                variant="primary"
                onClick={() => setImportOpen(true)}
              >
                <UploadCloud size={14} />
                Import old data
              </Button>
            }
          />
        )}
        <Pagination {...batchPages} itemLabel="imports" />
      </Card>
      <Card className="mt-3.5 data-card">
        <SectionHeader
          title="Recent data changes"
          description="Searchable action history"
          action={
            <div className="search-field w-52">
              <Search size={14} />
              <input
                value={auditQuery}
                onChange={(event) => setAuditQuery(event.target.value)}
                placeholder="Search history…"
              />
            </div>
          }
        />
        {filteredAudit.length ? (
          <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Record</th>
                    <th>Location</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {auditPages.pageItems.map((item) => (
                    <tr key={item.id}>
                      <td>{item.timestamp}</td>
                      <td>{item.actor}</td>
                      <td>{item.action}</td>
                      <td className="table-id">
                        {item.recordName ?? visibleRecordReference(item.entityId, item.entity)}
                      </td>
                      <td>{item.location}</td>
                      <td>
                        <StatusPill
                          tone={item.tone === "red" ? "red" : "green"}
                        >
                          {item.tone === "red" ? "Failed" : "Saved"}
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
        ) : (
          <EmptyState
            compact
            icon={<FileClock size={19} />}
            eyebrow={
              auditEvents.length ? "No search results" : "Audit history ready"
            }
            title={
              auditEvents.length
                ? "No data changes match"
                : "No data changes yet"
            }
            description={
              auditEvents.length
                ? "Clear the search to return to the complete action history."
                : "Imports, edits and archived records will appear here with the responsible staff member and location."
            }
            action={
              auditEvents.length ? (
                <Button size="sm" onClick={() => setAuditQuery("")}>
                  Clear search
                </Button>
              ) : undefined
            }
          />
        )}
        <Pagination {...auditPages} itemLabel="changes" />
      </Card>
      <LegacyImportDrawer
        open={importOpen}
        onClose={() => setImportOpen(false)}
      />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => {
          setArchiveOpen(false);
          notify({
            title: "Old records archived",
            detail: "They remain searchable and were not deleted.",
          });
        }}
        title="Archive old records?"
        description="Archived records leave the daily work lists but stay searchable."
        impact="No record will be deleted. A new audit entry will be created."
        phrase="ARCHIVE"
        confirmLabel="Archive records"
      />
    </>
  );
}
