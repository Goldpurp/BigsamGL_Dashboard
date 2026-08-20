import { AppSelect } from "../components/AppSelect";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  Link2,
  MapPin,
  Plane,
  RefreshCw,
  Route,
  ShieldCheck,
  Ship,
  UsersRound,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  EmptyState,
  ExportMenu,
  FilterBar,
  PageHeader,
  Pagination,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import { userFacingError } from "../lib/api-client";
import {
  listCarrierTrackingOptions,
  listManifestTracking,
  type CarrierTrackingOption,
  type ManifestTrackingConnection,
} from "../lib/manifest-tracking";

type TrackingFilter = "All" | "Needs setup" | "At warehouse" | "On the move" | "Arrived" | "Delivered" | "Needs attention";

const formatDate = (value?: string | null) => {
  if (!value) return "Not confirmed";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const connectionState = (
  connection?: ManifestTrackingConnection,
): Exclude<TrackingFilter, "All"> => {
  if (!connection) return "Needs setup";
  if (connection.status === "Delayed") return "Needs attention";
  if (connection.status === "InTransit") return "On the move";
  if (connection.status === "Arrived") return "Arrived";
  if (connection.status === "Delivered") return "Delivered";
  if (connection.status === "Connected") return "At warehouse";
  return "Needs setup";
};

const stateClass = (state: Exclude<TrackingFilter, "All">) => {
  if (state === "Needs attention") return "is-attention";
  if (state === "Needs setup") return "is-pending";
  return "is-ready";
};

const readableTrackingStatus = (
  value?: ManifestTrackingConnection["status"],
) => {
  if (!value) return "Not connected";
  return value.replace(/([a-z])([A-Z])/g, "$1 $2");
};

export default function OperationsTrackingPage() {
  const { manifests, refreshOperations } = useOperations();
  const { notify } = useApp();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("All");
  const [state, setState] = useState<TrackingFilter>("All");
  const [selectedProvider, setSelectedProvider] = useState("MSC");
  const [connections, setConnections] = useState<ManifestTrackingConnection[]>(
    [],
  );
  const [carriers, setCarriers] = useState<CarrierTrackingOption[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const [trackingResult, carrierResult] = await Promise.allSettled([
      listManifestTracking(),
      listCarrierTrackingOptions(),
    ]);
    if (trackingResult.status === "fulfilled") {
      setConnections(trackingResult.value);
    } else if (!silent) {
      setConnections([]);
    }
    if (carrierResult.status === "fulfilled") {
      const directory = carrierResult.value;
      setCarriers(directory);
      setSelectedProvider((current) =>
        directory.some((item) => item.provider === current)
          ? current
          : (directory[0]?.provider ?? "OTHER"),
      );
    } else if (!silent) {
      setCarriers([]);
    }
    const failures = [
      trackingResult.status === "rejected"
        ? `Manifest movements: ${userFacingError(trackingResult.reason)}`
        : "",
      carrierResult.status === "rejected"
        ? `Carrier links: ${userFacingError(carrierResult.reason)}`
        : "",
    ].filter(Boolean);
    if (failures.length && !silent) {
      notify({
        title:
          trackingResult.status === "rejected"
            ? "Tracking records could not be loaded"
            : "Carrier links could not be loaded",
        detail: `${failures.join(" ")} The available part of the tracking workspace is still shown.`,
        tone: "danger",
      });
    }
    if (!silent) setLoading(false);
    await refreshOperations();
  }, [notify, refreshOperations]);

  useEffect(() => {
    void load();
    const interval = globalThis.setInterval(() => void load(true), 30_000);
    return () => globalThis.clearInterval(interval);
  }, [load]);

  const connectionsByManifest = useMemo(
    () =>
      new Map(
        connections.map((connection) => [connection.manifestId, connection]),
      ),
    [connections],
  );
  const selectedCarrier = carriers.find(
    (item) => item.provider === selectedProvider,
  );
  const allRows = useMemo(
    () =>
      manifests.map((manifest) => {
        const connection = connectionsByManifest.get(manifest.id);
        const provider =
          connection?.shippingCompanyName ?? manifest.containerName ?? "";
        return {
          manifest,
          connection,
          provider,
          state: connectionState(connection),
        };
      }),
    [connectionsByManifest, manifests],
  );
  const rows = useMemo(
    () =>
      allRows.filter(
        ({ manifest, connection, provider, state: rowState }) =>
          (mode === "All" || manifest.mode === mode) &&
          (state === "All" || rowState === state) &&
          `${manifest.manifestNumber} ${manifest.lineItems.map((line) => line.invoiceNumber).join(" ")} ${manifest.containerNumber ?? ""} ${manifest.airwayBillNumber} ${manifest.portOfLoading} ${manifest.portOfDischarge} ${provider} ${connection?.externalReference ?? ""} ${connection?.status ?? ""} ${connection?.lastKnownPlace ?? ""}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [allRows, mode, query, state],
  );
  const pages = usePagination(rows, 10, `${query}-${mode}-${state}`);
  const connectedCount = allRows.filter((item) => item.connection).length;
  const publishedCount = allRows.filter(
    (item) => item.connection?.lastKnownPlace,
  ).length;
  const attentionCount = allRows.filter(
    (item) => item.state === "Needs attention",
  ).length;
  const exportRows = rows.map(({ manifest, connection, provider }) => ({
    Manifest: manifest.manifestNumber,
    Invoices: manifest.lineItems
      .map((line) => line.invoiceNumber)
      .filter(Boolean)
      .join(", "),
    Method: manifest.mode,
    Route: `${manifest.portOfLoading} → ${manifest.portOfDischarge}`,
    ShippingCompany: provider || "Not connected",
    CarrierReference: connection?.externalReference ?? "",
    Status: connection?.status ?? "Not connected",
    PublishedLocation: connection?.lastKnownPlace ?? "",
    ExpectedDate:
      connection?.estimatedAt ?? manifest.clearedDate ?? "To be confirmed",
  }));

  return (
    <>
      <PageHeader
        eyebrow="Operations · Tracking"
        title="Track every manifest. Publish one clear journey."
        description="Carrier details stay inside BiGSAM. Customers see only the checked movements published against their invoice number."
        actions={
          <>
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw size={13} />
              Refresh
            </Button>
            <ExportMenu filename="manifest-tracking" rows={exportRows} />
          </>
        }
      />

      <section className="tracking-command-hero">
        <div className="tracking-command-copy">
          <span className="tracking-command-kicker">
            <ShieldCheck size={13} />
            Controlled customer updates
          </span>
          <h2>One staff check updates every linked customer.</h2>
          <p>
            Choose a manifest, confirm its movement on the carrier website, then
            publish the same approved update to all invoices inside that
            manifest.
          </p>
          <div className="tracking-command-flow" aria-label="Tracking workflow">
            <div>
              <span>1</span>
              <strong>Choose manifest</strong>
              <small>Air and Sea stay separate</small>
            </div>
            <i aria-hidden="true" />
            <div>
              <span>2</span>
              <strong>Check carrier</strong>
              <small>Reference remains private</small>
            </div>
            <i aria-hidden="true" />
            <div>
              <span>3</span>
              <strong>Publish update</strong>
              <small>Customers track by invoice</small>
            </div>
          </div>
        </div>
        <div className="tracking-carrier-launcher">
          <div className="tracking-carrier-launcher-head">
            <div className="tracking-carrier-icon">
              <ExternalLink size={18} />
            </div>
            <div>
              <span>Carrier check</span>
              <strong>Open an official tracking page</strong>
            </div>
          </div>
          <p>
            Use the carrier only to verify the movement. Return here to write
            the BiGSAM customer update.
          </p>
          <div className="tracking-carrier-launcher-form">
            <AppSelect
              aria-label="Carrier tracking website"
              value={selectedProvider}
              onChange={(event) => setSelectedProvider(event.target.value)}
            >
              {carriers
                .filter((item) => item.trackingPageUrl)
                .map((item) => (
                  <option value={item.provider} key={item.provider}>
                    {item.name}
                  </option>
                ))}
            </AppSelect>
            {selectedCarrier?.trackingPageUrl ? (
              <a
                className="button button-primary button-md"
                href={selectedCarrier.trackingPageUrl}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={14} />
                Open {selectedCarrier.name}
              </a>
            ) : (
              <Button disabled>Loading carriers…</Button>
            )}
          </div>
          <small>
            <ShieldCheck size={12} />
            No carrier reference is shown on the customer website.
          </small>
        </div>
      </section>

      <div className="tracking-summary-grid">
        {[
          {
            label: "Route manifests",
            value: manifests.length,
            detail: "Available in this hub",
            icon: Route,
            tone: "slate",
          },
          {
            label: "Carrier connected",
            value: connectedCount,
            detail: "Ready for staff checks",
            icon: Link2,
            tone: "green",
          },
          {
            label: "Published journeys",
            value: publishedCount,
            detail: "Visible by invoice number",
            icon: CheckCircle2,
            tone: "blue",
          },
          {
            label: "Needs attention",
            value: attentionCount,
            detail: "Delay or issue to review",
            icon: CircleAlert,
            tone: "red",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card
              className={`tracking-summary-card tone-${item.tone}`}
              key={item.label}
            >
              <div>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
                <small>{item.detail}</small>
              </div>
              <Icon size={18} />
            </Card>
          );
        })}
      </div>

      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search manifest, invoice, route, carrier or location…"
        selects={[
          {
            label: "Method",
            value: mode,
            onChange: setMode,
            options: ["All", "Air", "Sea"],
          },
          {
            label: "Tracking state",
            value: state,
            onChange: (value) => setState(value as TrackingFilter),
            options: ["All", "Needs setup", "At warehouse", "On the move", "Arrived", "Delivered", "Needs attention"],
          },
        ]}
        onClear={() => {
          setQuery("");
          setMode("All");
          setState("All");
        }}
      />

      {rows.length ? (
        <div className="tracking-manifest-results">
          <div className="tracking-results-head">
            <div>
              <strong>Manifest tracking</strong>
              <span>
                {rows.length} result{rows.length === 1 ? "" : "s"} in the
                current hub view
              </span>
            </div>
            <small>
              Carrier data is private · customer updates are published by BiGSAM
            </small>
          </div>
          <div className="tracking-manifest-list">
            {pages.pageItems.map(
              ({ manifest, connection, provider, state: rowState }) => {
                const ModeIcon = manifest.mode === "Air" ? Plane : Ship;
                return (
                  <Link
                    className="tracking-manifest-card"
                    to={`/operations/shipments/${manifest.manifestNumber}`}
                    key={manifest.id}
                  >
                    <div
                      className={`tracking-manifest-mode mode-${manifest.mode.toLowerCase()}`}
                    >
                      <ModeIcon size={19} />
                      <span>{manifest.mode}</span>
                    </div>
                    <div className="tracking-manifest-identity">
                      <div>
                        <span>{manifest.manifestNumber}</span>
                        <strong>
                          {manifest.portOfLoading} <ArrowRight size={13} />{" "}
                          {manifest.portOfDischarge}
                        </strong>
                      </div>
                      <small>
                        {formatDate(manifest.manifestDate)} ·{" "}
                        {manifest.lineItems.length} linked invoice
                        {manifest.lineItems.length === 1 ? "" : "s"}
                      </small>
                    </div>
                    <div className="tracking-manifest-facts">
                      <div>
                        <UsersRound size={14} />
                        <span>Customers</span>
                        <strong>
                          {manifest.lineItems.length} shipment
                          {manifest.lineItems.length === 1 ? "" : "s"}
                        </strong>
                      </div>
                      <div>
                        <Link2 size={14} />
                        <span>Carrier check</span>
                        <strong>{provider || "Not connected"}</strong>
                        <small>
                          {connection?.externalReference ||
                            "Reference required"}
                        </small>
                      </div>
                      <div>
                        <MapPin size={14} />
                        <span>Customer update</span>
                        <strong>
                          {connection?.lastKnownPlace || "Not published yet"}
                        </strong>
                        <small>
                          {connection
                            ? `Status: ${readableTrackingStatus(connection.status)}`
                            : "Connect a carrier first"}
                        </small>
                      </div>
                      <div>
                        <CheckCircle2 size={14} />
                        <span>Expected arrival</span>
                        <strong>
                          {formatDate(
                            connection?.estimatedAt ?? manifest.clearedDate,
                          )}
                        </strong>
                      </div>
                    </div>
                    <div className="tracking-manifest-action">
                      <span
                        className={`tracking-state-text ${stateClass(rowState)}`}
                      >
                        {rowState}
                      </span>
                      <span>
                        Open tracking <ArrowRight size={13} />
                      </span>
                    </div>
                  </Link>
                );
              },
            )}
          </div>
          <Pagination
            page={pages.page}
            pageSize={pages.pageSize}
            total={rows.length}
            onPageChange={pages.setPage}
            onPageSizeChange={pages.setPageSize}
            noun="tracked manifests"
          />
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={<Ship size={21} />}
            eyebrow={loading ? "Loading tracking" : "Tracking workspace ready"}
            title={
              loading
                ? "Loading manifest tracking…"
                : manifests.length
                  ? "No manifests match"
                  : "No manifests ready for tracking"
            }
            description={
              loading
                ? "Loading the carrier directory and BiGSAM movement history."
                : manifests.length
                  ? "Clear the filters or choose another tracking state."
                  : "Create an Air or Sea manifest to begin its customer journey."
            }
            action={
              !loading ? (
                <Link
                  className="button button-primary button-sm"
                  to="/operations/manifests"
                >
                  Open manifests
                </Link>
              ) : undefined
            }
          />
        </Card>
      )}
      {!rows.length && (
        <Pagination
          page={pages.page}
          pageSize={pages.pageSize}
          total={0}
          onPageChange={pages.setPage}
          onPageSizeChange={pages.setPageSize}
          noun="tracked manifests"
        />
      )}
    </>
  );
}
