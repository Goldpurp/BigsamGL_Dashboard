import { AppSelect } from "../components/AppSelect";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlert,
  Mail,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AttachmentUploader } from "../components/AttachmentUploader";
import { OfficialEmailPreview } from "../components/OfficialEmailPreview";
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  PageHeader,
  Pagination,
  SectionHeader,
  StatusPill,
} from "../components/ui";
import { useOperations } from "../context/OperationsContext";
import { useBusinessOperations } from "../context/BusinessOperationsContext";
import { useApp } from "../context/AppContext";
import { usePagination } from "../hooks/usePagination";
import { apiClient } from "../lib/api-client";
import { filesMeetUploadRules } from "../lib/file-selection";
import { maskedEmail } from "../lib/format";
import type { Manifest } from "../types";

type Purpose = "General" | "Operational" | "Marketing";

interface Campaign {
  id: string;
  campaignNumber: string;
  name: string;
  subject: string;
  purpose: Purpose;
  status: string;
  scheduledFor?: string | null;
  totalRecipients: number;
  sentRecipients: number;
  failedRecipients: number;
  skippedRecipients: number;
  createdAt: string;
  completedAt?: string | null;
}

interface Paged<T> {
  items: T[];
  total?: number;
}

interface Audience {
  allClients: boolean;
  allContacts: boolean;
  allSuppliers: boolean;
  allActiveStaff: boolean;
  customerIds: string[];
  contactIds: string[];
  supplierIds: string[];
  staffUserIds: string[];
  contactTypes: string[];
  excludeEmails: string[];
  manifestIds: string[];
}

interface AudiencePreview {
  totalUniqueRecipients: number;
  eligibleRecipients: number;
  skippedRecipients: number;
  duplicatesRemoved: number;
  sampleTruncated: boolean;
  sample: Array<{
    sourceType: string;
    sourceId: string;
    name: string;
    email: string;
    eligible: boolean;
    skipReason?: string | null;
  }>;
}

interface TemplatePreview {
  htmlBody: string;
  textBody: string;
  previewRecipientName: string;
  manifests: Array<{
    id: string;
    manifestNumber: string;
    method: string;
    route: string;
    manifestDate: string;
    expectedArrivalDate?: string | null;
    carrierReference?: string | null;
  }>;
  shipmentReferences: string[];
}

interface RecipientOption {
  key: string;
  kind: "customer" | "supplier" | "contact" | "staff";
  id: string;
  name: string;
  email: string;
}

interface ManifestRecipient {
  key: string;
  name: string;
  email: string;
  invoiceNumbers: string[];
}

const emptyAudience: Audience = {
  allClients: false,
  allContacts: false,
  allSuppliers: false,
  allActiveStaff: false,
  customerIds: [],
  contactIds: [],
  supplierIds: [],
  staffUserIds: [],
  contactTypes: [],
  excludeEmails: [],
  manifestIds: [],
};

const COMMUNICATION_ATTACHMENT_RULES = {
  multiple: true,
  maxFiles: 10,
  maxFileBytes: 20_000_000,
  maxTotalBytes: 25_000_000,
  acceptedMimeTypes: [
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "application/pdf",
  ],
} as const;

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function manifestLabel(manifest: Manifest) {
  const date = new Date(`${manifest.manifestDate}T12:00:00`).toLocaleDateString(
    undefined,
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    },
  );
  return `${date} · ${manifest.manifestNumber} · ${manifest.mode} · ${manifest.portOfLoading} → ${manifest.portOfDischarge}`;
}

export default function CommunicationsPage() {
  const { customers, staffMembers, manifests } = useOperations();
  const { suppliers, partnerContacts } = useBusinessOperations();
  const { notify, branch } = useApp();
  const queryClient = useQueryClient();
  const [composeOpen, setComposeOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [purpose, setPurpose] = useState<Purpose>("Operational");
  const [audience, setAudience] = useState<Audience>(emptyAudience);
  const [files, setFiles] = useState<File[]>([]);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [preview, setPreview] = useState<AudiencePreview | null>(null);
  const [templatePreview, setTemplatePreview] =
    useState<TemplatePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);

  const campaignQuery = useQuery({
    queryKey: ["email-broadcasts", branch],
    queryFn: () =>
      apiClient.request<Paged<Campaign>>(
        "/api/communications/broadcasts?page=1&pageSize=100&includeTotal=true",
      ),
    staleTime: 15_000,
  });
  const campaigns = campaignQuery.data?.items ?? [];
  const campaignPages = usePagination(campaigns, 10);

  const recipients = useMemo<RecipientOption[]>(
    () => [
      ...customers
        .filter((item) => item.email)
        .map((item) => ({
          key: `customer:${item.id}`,
          kind: "customer" as const,
          id: item.id,
          name: item.name,
          email: item.email,
        })),
      ...suppliers
        .filter((item) => item.email)
        .map((item) => ({
          key: `supplier:${item.id}`,
          kind: "supplier" as const,
          id: item.id,
          name: item.name,
          email: item.email,
        })),
      ...partnerContacts
        .filter((item) => item.email)
        .map((item) => ({
          key: `contact:${item.id}`,
          kind: "contact" as const,
          id: item.id,
          name: item.name,
          email: item.email,
        })),
      ...staffMembers
        .filter((item) => item.email && item.apiUserId)
        .map((item) => ({
          key: `staff:${item.apiUserId}`,
          kind: "staff" as const,
          id: item.apiUserId!,
          name: item.name,
          email: item.email,
        })),
    ],
    [customers, partnerContacts, staffMembers, suppliers],
  );

  const availableManifests = useMemo(
    () =>
      [...manifests].sort(
        (left, right) =>
          right.manifestDate.localeCompare(left.manifestDate) ||
          right.manifestNumber.localeCompare(left.manifestNumber),
      ),
    [manifests],
  );
  const selectedManifest = manifests.find((item) =>
    audience.manifestIds.includes(item.id),
  );
  const manifestRecipients = useMemo<ManifestRecipient[]>(() => {
    if (!selectedManifest) return [];
    const unique = new Map<string, ManifestRecipient>();
    selectedManifest.lineItems.forEach((line, index) => {
      const email = line.clientEmail?.trim() ?? "";
      const normalized = email.toLowerCase();
      const key =
        normalized || `missing:${line.clientName.toLowerCase()}:${index}`;
      const invoice =
        line.invoiceNumber || line.shipmentNumber || line.trackingNumber;
      const existing = unique.get(key);
      if (existing) {
        if (invoice && !existing.invoiceNumbers.includes(invoice))
          existing.invoiceNumbers.push(invoice);
      } else {
        unique.set(key, {
          key,
          name: line.clientName,
          email,
          invoiceNumbers: invoice ? [invoice] : [],
        });
      }
    });
    return [...unique.values()];
  }, [selectedManifest]);

  const shownRecipients = recipients
    .filter((item) =>
      `${item.name} ${item.email} ${item.kind}`
        .toLowerCase()
        .includes(recipientQuery.toLowerCase()),
    )
    .slice(0, 50);
  const selectedKeys = new Set([
    ...audience.customerIds.map((id) => `customer:${id}`),
    ...audience.supplierIds.map((id) => `supplier:${id}`),
    ...audience.contactIds.map((id) => `contact:${id}`),
    ...audience.staffUserIds.map((id) => `staff:${id}`),
  ]);
  const allGroupSelected =
    audience.allClients ||
    audience.allContacts ||
    audience.allSuppliers ||
    audience.allActiveStaff;
  const hasAudience =
    allGroupSelected ||
    selectedKeys.size > 0 ||
    audience.manifestIds.length > 0;
  const validFiles = filesMeetUploadRules(
    files,
    COMMUNICATION_ATTACHMENT_RULES,
  );
  const valid =
    name.trim().length >= 3 &&
    subject.trim().length >= 3 &&
    body.trim().length >= 10 &&
    hasAudience &&
    validFiles;

  const reset = () => {
    setName("");
    setSubject("");
    setBody("");
    setReplyTo("");
    setPurpose("Operational");
    setAudience(emptyAudience);
    setFiles([]);
    setRecipientQuery("");
    setPreview(null);
    setTemplatePreview(null);
  };

  const close = () => {
    if (!busy) {
      setComposeOpen(false);
      setConfirmOpen(false);
      reset();
    }
  };

  const setAll = (
    key: keyof Pick<
      Audience,
      "allClients" | "allContacts" | "allSuppliers" | "allActiveStaff"
    >,
    value: boolean,
  ) => setAudience((current) => ({ ...current, [key]: value }));

  const toggleRecipient = (option: RecipientOption) => {
    const field =
      option.kind === "customer"
        ? "customerIds"
        : option.kind === "supplier"
          ? "supplierIds"
          : option.kind === "contact"
            ? "contactIds"
            : "staffUserIds";
    setAudience((current) => {
      const values = current[field];
      return {
        ...current,
        [field]: values.includes(option.id)
          ? values.filter((id) => id !== option.id)
          : [...values, option.id],
      };
    });
    setTemplatePreview(null);
  };

  const chooseManifest = (manifestId: string) => {
    const manifest = manifests.find((item) => item.id === manifestId);
    setAudience((current) => ({
      ...current,
      manifestIds: manifestId ? [manifestId] : [],
      excludeEmails: [],
    }));
    if (manifest) {
      if (!name.trim()) setName(`${manifest.manifestNumber} client update`);
      if (!subject.trim()) setSubject(`Update for ${manifest.manifestNumber}`);
      setPurpose("Operational");
    }
    setPreview(null);
    setTemplatePreview(null);
  };

  const toggleManifestEmail = (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;
    setAudience((current) => ({
      ...current,
      excludeEmails: current.excludeEmails.includes(normalized)
        ? current.excludeEmails.filter((value) => value !== normalized)
        : [...current.excludeEmails, normalized],
    }));
    setTemplatePreview(null);
  };

  const requestTemplatePreview = async (showNotice = true) => {
    if (!hasAudience || subject.trim().length < 3 || body.trim().length < 10) {
      if (showNotice)
        notify({
          title: "Complete the email first",
          detail:
            "Choose a manifest or recipients, then add a subject and message before previewing.",
          tone: "warning",
        });
      return null;
    }
    setPreviewBusy(true);
    try {
      const result = await apiClient.request<TemplatePreview>(
        "/api/communications/broadcasts/template/preview",
        {
          method: "POST",
          body: JSON.stringify({
            subject: subject.trim(),
            body: body.trim(),
            purpose,
            audience,
          }),
        },
      );
      setTemplatePreview(result);
      return result;
    } catch (error) {
      if (showNotice)
        notify({
          title: "Email preview could not be rendered",
          detail:
            error instanceof Error
              ? error.message
              : "Check the selected audience and try again.",
          tone: "warning",
        });
      return null;
    } finally {
      setPreviewBusy(false);
    }
  };

  const review = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const [audienceResult, emailResult] = await Promise.all([
        apiClient.request<AudiencePreview>(
          "/api/communications/broadcasts/audience/preview",
          {
            method: "POST",
            body: JSON.stringify({ purpose, audience }),
          },
        ),
        apiClient.request<TemplatePreview>(
          "/api/communications/broadcasts/template/preview",
          {
            method: "POST",
            body: JSON.stringify({
              subject: subject.trim(),
              body: body.trim(),
              purpose,
              audience,
            }),
          },
        ),
      ]);
      setPreview(audienceResult);
      setTemplatePreview(emailResult);
      setConfirmOpen(true);
    } catch (error) {
      notify({
        title: "Broadcast could not be checked",
        detail: error instanceof Error ? error.message : "Please try again.",
        tone: "warning",
      });
    } finally {
      setBusy(false);
    }
  };

  const createCampaign = async (queue: boolean) => {
    setBusy(true);
    try {
      const campaign = await apiClient.request<Campaign>(
        "/api/communications/broadcasts",
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            subject: subject.trim(),
            body: body.trim(),
            replyTo: replyTo.trim() || null,
            purpose,
            audience,
          }),
        },
      );
      for (const file of files) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await apiClient.request(
          `/api/communications/broadcasts/${campaign.id}/attachments`,
          {
            method: "POST",
            body: JSON.stringify({
              fileName: file.name,
              contentType: file.type,
              sizeBytes: file.size,
              contentBase64: toBase64(bytes),
            }),
          },
        );
      }
      if (queue) {
        await apiClient.request(
          `/api/communications/broadcasts/${campaign.id}/queue`,
          {
            method: "POST",
            body: JSON.stringify({ scheduledFor: null }),
          },
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["email-broadcasts"] });
      notify({
        title: queue
          ? "Official email broadcast queued"
          : "Broadcast draft saved",
        detail: `${campaign.campaignNumber} · ${preview?.eligibleRecipients ?? 0} eligible recipients.`,
      });
      close();
    } catch (error) {
      notify({
        title: "Broadcast was not completed",
        detail:
          error instanceof Error
            ? error.message
            : "The draft remains available for review.",
        tone: "warning",
      });
    } finally {
      setBusy(false);
      setConfirmOpen(false);
    }
  };

  const retry = async (id: string) => {
    setBusy(true);
    try {
      await apiClient.request(
        `/api/communications/broadcasts/${id}/retry-failed`,
        {
          method: "POST",
          body: JSON.stringify({}),
        },
      );
      await queryClient.invalidateQueries({ queryKey: ["email-broadcasts"] });
      notify({
        title: "Failed deliveries queued again",
        detail: "Only failed recipients will be retried.",
      });
    } catch (error) {
      notify({
        title: "Retry was not queued",
        detail: error instanceof Error ? error.message : "Please try again.",
        tone: "warning",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Communications"
        title="Official email broadcasts"
        description="Message every client on a manifest, selected contacts, suppliers or staff through one controlled company channel."
        actions={
          <>
            <Button
              disabled={campaignQuery.isFetching}
              onClick={() => void campaignQuery.refetch()}
            >
              <RefreshCw size={15} />
              Refresh
            </Button>
            <Button variant="primary" onClick={() => setComposeOpen(true)}>
              <Plus size={15} />
              Create broadcast
            </Button>
          </>
        }
      />
      <div className="finance-control-strip">
        <ShieldCheck size={17} />
        <div>
          <strong>Private, separate and fully recorded delivery</strong>
          <span>
            Manifest clients are resolved by the backend. Duplicate addresses,
            consent, exclusions, attachments and Brevo delivery results remain
            auditable.
          </span>
        </div>
      </div>
      <div className="mini-stat-grid">
        {[
          {
            label: "Campaigns",
            value: String(campaignQuery.data?.total ?? campaigns.length),
            meta: "Draft and sent history",
            icon: Mail,
          },
          {
            label: "Sent recipients",
            value: String(
              campaigns.reduce((sum, item) => sum + item.sentRecipients, 0),
            ),
            meta: "Recorded deliveries",
            icon: Send,
          },
          {
            label: "Failed deliveries",
            value: String(
              campaigns.reduce((sum, item) => sum + item.failedRecipients, 0),
            ),
            meta: "Can be retried safely",
            icon: CircleAlert,
          },
          {
            label: "Dated manifests",
            value: String(manifests.length),
            meta: "Available client groups",
            icon: PackageCheck,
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
      <Card className="data-card communications-register">
        <SectionHeader
          title="Broadcast history"
          description="Permanent recipient counts and delivery state"
        />
        {campaigns.length ? (
          <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Purpose</th>
                    <th>Recipients</th>
                    <th>Delivery</th>
                    <th>Created</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {campaignPages.pageItems.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="table-id">{item.campaignNumber}</span>
                        <strong className="block text-slate-700">
                          {item.name}
                        </strong>
                        <small>{item.subject}</small>
                      </td>
                      <td>{item.purpose}</td>
                      <td>
                        {item.totalRecipients}
                        <small className="block text-slate-400">
                          {item.skippedRecipients} skipped
                        </small>
                      </td>
                      <td>
                        <strong>{item.sentRecipients} sent</strong>
                        <small className="block text-slate-400">
                          {item.failedRecipients} failed
                        </small>
                      </td>
                      <td>{new Date(item.createdAt).toLocaleString()}</td>
                      <td>
                        <StatusPill
                          tone={
                            item.status === "Sent"
                              ? "green"
                              : item.status === "PartiallyFailed"
                                ? "red"
                                : item.status === "Draft"
                                  ? "slate"
                                  : "amber"
                          }
                        >
                          {item.status}
                        </StatusPill>
                      </td>
                      <td>
                        {item.failedRecipients > 0 && (
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => void retry(item.id)}
                          >
                            Retry failed
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
        ) : (
          <EmptyState
            icon={<Mail size={21} />}
            eyebrow="Communications ready"
            title="No broadcasts yet"
            description="Select a manifest and send its clients the first official company update."
            action={
              <Button variant="primary" onClick={() => setComposeOpen(true)}>
                <Plus size={14} />
                Create first broadcast
              </Button>
            }
          />
        )}
        <Pagination {...campaignPages} itemLabel="campaigns" />
      </Card>

      <Drawer
        open={composeOpen}
        onClose={close}
        title="Create official email"
        description="Choose recipients, write the update and review the client email before sending"
        width="xl"
        footer={
          <>
            <Button disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button
              disabled={!valid || busy}
              onClick={() => void createCampaign(false)}
            >
              Save draft
            </Button>
            <Button
              variant="primary"
              disabled={!valid || busy}
              onClick={() => void review()}
            >
              <Send size={15} />
              Review and send
            </Button>
          </>
        }
      >
        <div className="email-compose-guide" aria-label="Email creation steps">
          <div
            className={selectedManifest || selectedKeys.size ? "is-ready" : ""}
          >
            <span>
              <PackageCheck size={16} />
            </span>
            <div>
              <strong>1. Choose recipients</strong>
              <small>Select a manifest or another saved audience.</small>
            </div>
          </div>
          <div className={subject.trim() && body.trim() ? "is-ready" : ""}>
            <span>
              <Mail size={16} />
            </span>
            <div>
              <strong>2. Write the update</strong>
              <small>
                Add a clear subject and the message clients should read.
              </small>
            </div>
          </div>
          <div className={valid ? "is-ready" : ""}>
            <span>
              <Send size={16} />
            </span>
            <div>
              <strong>3. Review and send</strong>
              <small>
                Check the client preview before the final confirmation.
              </small>
            </div>
          </div>
        </div>
        <div className="email-compose-layout">
          <div className="email-compose-fields">
            <div className="form-section manifest-email-audience">
              <SectionHeader
                title="Clients on a manifest"
                description="One email per unique client address; every linked shipment reference stays private"
              />
              <label className="field-label mt-3" htmlFor="broadcast-manifest">
                Dated manifest
              </label>
              <AppSelect
                id="broadcast-manifest"
                className="field-select"
                value={selectedManifest?.id ?? ""}
                onChange={(event) => chooseManifest(event.target.value)}
              >
                <option value="">
                  Choose a manifest, or use another audience below
                </option>
                {availableManifests.map((manifest) => (
                  <option key={manifest.id} value={manifest.id}>
                    {manifestLabel(manifest)} · {manifest.lineItems.length}{" "}
                    shipment{manifest.lineItems.length === 1 ? "" : "s"}
                  </option>
                ))}
              </AppSelect>
              {selectedManifest && (
                <div className="manifest-email-summary">
                  <div>
                    <span>Manifest</span>
                    <strong>{selectedManifest.manifestNumber}</strong>
                  </div>
                  <div>
                    <span>Route</span>
                    <strong>
                      {selectedManifest.portOfLoading} →{" "}
                      {selectedManifest.portOfDischarge}
                    </strong>
                  </div>
                  <div>
                    <span>Coverage</span>
                    <strong>
                      {manifestRecipients.filter((item) => item.email).length}{" "}
                      email recipients
                    </strong>
                  </div>
                </div>
              )}
              {selectedManifest &&
                (manifestRecipients.length ? (
                  <div className="manifest-email-recipient-list">
                    {manifestRecipients.map((recipient) => {
                      const excluded = recipient.email
                        ? audience.excludeEmails.includes(
                            recipient.email.toLowerCase(),
                          )
                        : true;
                      return (
                        <label
                          className={excluded ? "is-excluded" : ""}
                          key={recipient.key}
                        >
                          <input
                            type="checkbox"
                            checked={!excluded}
                            disabled={!recipient.email}
                            onChange={() =>
                              toggleManifestEmail(recipient.email)
                            }
                          />
                          <div>
                            <strong>{recipient.name}</strong>
                            <span>
                              {recipient.email
                                ? maskedEmail(recipient.email)
                                : "No email saved"}
                            </span>
                          </div>
                          <small>
                            {recipient.invoiceNumbers.join(" · ") ||
                              "Shipment reference pending"}
                          </small>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={<PackageCheck size={18} />}
                    eyebrow="Manifest selected"
                    title="No shipment clients attached"
                    description="Attach customer shipments before sending a manifest email."
                  />
                ))}
            </div>

            <div className="form-section">
              <SectionHeader
                title="Official message"
                description="This wording is personalized and placed inside the company template"
              />
              <div className="form-grid mt-3">
                <div>
                  <label className="field-label" htmlFor="campaign-name">
                    Internal campaign name
                  </label>
                  <input
                    id="campaign-name"
                    className="field-input"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="August air manifest update"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="campaign-purpose">
                    Purpose
                  </label>
                  <AppSelect
                    id="campaign-purpose"
                    className="field-select"
                    value={purpose}
                    onChange={(event) => {
                      setPurpose(event.target.value as Purpose);
                      setTemplatePreview(null);
                    }}
                  >
                    <option>Operational</option>
                    <option>General</option>
                    <option>Marketing</option>
                  </AppSelect>
                </div>
                <div className="form-grid-full">
                  <label className="field-label" htmlFor="campaign-subject">
                    Email subject
                  </label>
                  <input
                    id="campaign-subject"
                    className="field-input"
                    value={subject}
                    onChange={(event) => {
                      setSubject(event.target.value);
                      setTemplatePreview(null);
                    }}
                    maxLength={250}
                    placeholder="Important update about your shipment"
                  />
                </div>
                <div className="form-grid-full">
                  <label className="field-label" htmlFor="campaign-body">
                    Message
                  </label>
                  <textarea
                    id="campaign-body"
                    className="field-textarea min-h-40"
                    value={body}
                    onChange={(event) => {
                      setBody(event.target.value);
                      setTemplatePreview(null);
                    }}
                    maxLength={20_000}
                    placeholder="Write the official update. The greeting, manifest details, shipment references and company signature are added automatically."
                  />
                </div>
                <div className="form-grid-full">
                  <label className="field-label" htmlFor="reply-to">
                    Reply-to email
                  </label>
                  <input
                    id="reply-to"
                    className="field-input"
                    type="email"
                    value={replyTo}
                    onChange={(event) => setReplyTo(event.target.value)}
                    placeholder="Uses the verified company reply address when blank"
                  />
                </div>
              </div>
            </div>

            <details className="form-section email-other-audiences">
              <summary>Other audiences and individual recipients</summary>
              <div className="mt-4">
                <SectionHeader
                  title="Audience groups"
                  description="Use these for company-wide messages not tied to one manifest"
                />
                <div className="grid gap-2 sm:grid-cols-2 mt-3">
                  {[
                    ["allClients", "All clients"],
                    ["allContacts", "All other contacts"],
                    ["allSuppliers", "All suppliers"],
                    ["allActiveStaff", "All active staff"],
                  ].map(([key, label]) => (
                    <label className="email-audience-check" key={key}>
                      <input
                        type="checkbox"
                        checked={audience[key as keyof Audience] as boolean}
                        onChange={(event) =>
                          setAll(
                            key as keyof Pick<
                              Audience,
                              | "allClients"
                              | "allContacts"
                              | "allSuppliers"
                              | "allActiveStaff"
                            >,
                            event.target.checked,
                          )
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="mt-5">
                <SectionHeader
                  title="Individual recipients"
                  description={`${selectedKeys.size} specifically selected`}
                />
                <div className="search-field my-3">
                  <Search size={14} />
                  <input
                    value={recipientQuery}
                    onChange={(event) => setRecipientQuery(event.target.value)}
                    placeholder="Search name, email or contact type…"
                  />
                </div>
                {shownRecipients.length ? (
                  <div className="email-individual-list">
                    {shownRecipients.map((item) => (
                      <label key={item.key}>
                        <input
                          type="checkbox"
                          checked={selectedKeys.has(item.key)}
                          onChange={() => toggleRecipient(item)}
                        />
                        <div>
                          <strong>{item.name}</strong>
                          <span>
                            {item.kind} · {maskedEmail(item.email)}
                          </span>
                        </div>
                      </label>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    compact
                    icon={<Users size={18} />}
                    eyebrow={
                      recipients.length
                        ? "No search results"
                        : "Contact list ready"
                    }
                    title={
                      recipients.length
                        ? "No recipients match"
                        : "No email recipients yet"
                    }
                    description={
                      recipients.length
                        ? "Try a different name, email or contact type."
                        : "Add email addresses before selecting individuals."
                    }
                  />
                )}
              </div>
            </details>

            <div className="form-section">
              <AttachmentUploader
                id="campaign-attachments"
                label="Picture and PDF attachments"
                description="Add supporting documents without leaving the email composer"
                prompt="Drop pictures or PDFs here"
                browseLabel="Browse files"
                accept="image/png,image/jpeg,image/gif,image/webp,application/pdf"
                acceptedLabel="PNG, JPG, GIF, WebP or PDF"
                files={files}
                onFilesChange={setFiles}
                {...COMMUNICATION_ATTACHMENT_RULES}
              />
            </div>
          </div>

          <OfficialEmailPreview
            html={templatePreview?.htmlBody}
            subject={subject}
            body={body}
            recipientName={
              templatePreview?.previewRecipientName ??
              manifestRecipients.find((item) => item.email)?.name
            }
            manifest={selectedManifest}
            loading={previewBusy}
            onRefresh={() => void requestTemplatePreview()}
          />
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void createCampaign(true)}
        title="Queue this official email broadcast?"
        description={`${preview?.eligibleRecipients ?? 0} eligible recipient${preview?.eligibleRecipients === 1 ? "" : "s"} will receive “${subject}” as separate company emails.`}
        impact={`${preview?.skippedRecipients ?? 0} recipients will be skipped and ${preview?.duplicatesRemoved ?? 0} duplicate email addresses were removed. Once sending starts, delivered emails cannot be recalled.`}
        confirmLabel="Queue broadcast"
        phrase="SEND"
      />
    </>
  );
}
