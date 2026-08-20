import { AppSelect } from "../components/AppSelect";
import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CircleAlert,
  ContactRound,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Tag,
  UserRound,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  ExportMenu,
  FilterBar,
  PageHeader,
  PaginationDock,
  ReadOnlyValue,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useBusinessOperations } from "../context/BusinessOperationsContext";
import { useOperations } from "../context/OperationsContext";
import { usePagination } from "../hooks/usePagination";
import {
  ReferralSelector,
  referralSelectionComplete,
  type ReferralAnswer,
} from "../components/ReferralSelector";
import { branchNames } from "../lib/branch-scope";
import {
  normaliseEmail,
  normaliseNameIdentity,
  normalisePhone,
} from "../lib/client-matching";
import { money } from "../lib/format";
import type {
  BranchId,
  BusinessContact,
  ContactType,
  Currency,
  Supplier,
} from "../types";

type ContactSection = "clients" | "suppliers" | "directors";

function contactBranchName(branch: BranchId): BusinessContact["branch"] {
  return branch === "all" ? "Manchester" : branchNames[branch];
}

function fallbackReference(type: ContactType, id: string) {
  const prefix =
    type === "Director" ? "DIR" : type === "Supplier" ? "SUP" : "CON";
  return `BGL-${prefix}-${id
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 8)
    .toUpperCase()}`;
}

interface ContactRow {
  id: string;
  reference: string;
  type: ContactType;
  name: string;
  organisation: string;
  phone: string;
  email: string;
  branch: string;
  registered?: string;
  lastActivity: string;
  note?: string;
  clientNumber?: string;
  shipments?: number;
  totalSpend?: number;
  referralCount?: number;
  currency?: Currency;
  category?: Supplier["category"];
  status?: Supplier["status"];
}

function contactInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "BG"
  );
}

function exactContactMatch(
  name: string,
  email: string,
  phone: string,
  contacts: ContactRow[],
  excludeId?: string,
) {
  const nameKey = normaliseNameIdentity(name);
  const emailKey = normaliseEmail(email);
  const phoneKey = normalisePhone(phone);
  return contacts.find(
    (item) =>
      item.id !== excludeId &&
      ((nameKey && normaliseNameIdentity(item.name) === nameKey) ||
        (emailKey && normaliseEmail(item.email) === emailKey) ||
        (phoneKey && normalisePhone(item.phone) === phoneKey)),
  );
}

function ContactDetails({
  contact,
  canEdit,
  onEdit,
  onClose,
}: {
  contact: ContactRow | null;
  canEdit: boolean;
  onEdit: (contact: ContactRow) => void;
  onClose: () => void;
}) {
  if (!contact) return null;
  const isClient = contact.type === "Client";
  const isDirector = contact.type === "Director";
  const spend = money(contact.totalSpend ?? 0, contact.currency ?? "GBP", true);
  return (
    <Drawer
      open
      onClose={onClose}
      title={contact.name}
      description={`${contact.type} · ${contact.reference}`}
      width="lg"
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          {!isClient && canEdit && (
            <Button variant="primary" onClick={() => onEdit(contact)}>
              <Pencil size={15} />
              Edit {contact.type.toLowerCase()}
            </Button>
          )}
        </>
      }
    >
      <div
        className={`contact-detail-shell ${isDirector ? "director-profile-shell" : ""}`}
      >
        <section
          className={`contact-detail-hero ${isDirector ? "director-profile-hero" : ""}`}
        >
          <Avatar className="contact-detail-avatar" initials={contactInitials(contact.name)} name={contact.name} size="xl" tone="green"/>
          <div className="contact-detail-hero-copy">
            <div className="contact-detail-badges">
              <span className="contact-type-pill">{contact.type}</span>
              <span className="contact-hub-pill">
                <MapPin size={13} />
                {contact.branch}
              </span>
            </div>
            <h3>{contact.name}</h3>
            <p>
              {isClient
                ? "Saved client contact for this hub."
                : contact.organisation}
            </p>
            <strong className="contact-public-reference">
              {contact.reference}
            </strong>
          </div>
        </section>
        {isClient && (
          <div className="contact-detail-stats">
            <div className="contact-stat-card">
              <span>Shipments</span>
              <strong>{contact.shipments ?? 0}</strong>
            </div>
            <div className="contact-stat-card">
              <span>Total spend</span>
              <strong>{spend}</strong>
            </div>
            <div className="contact-stat-card">
              <span>Referrals</span>
              <strong>{contact.referralCount ?? 0}</strong>
            </div>
          </div>
        )}
        <div className="contact-quick-grid">
          <div className="contact-info-card">
            <span className="contact-info-icon">
              <Phone size={17} />
            </span>
            <div>
              <small>Phone number</small>
              <strong>{contact.phone || "Not supplied"}</strong>
            </div>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon">
              <Mail size={17} />
            </span>
            <div>
              <small>Email</small>
              <strong>{contact.email || "Not supplied"}</strong>
            </div>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon">
              <CalendarDays size={17} />
            </span>
            <div>
              <small>{isClient ? "Added date" : "Last activity"}</small>
              <strong>
                {isClient ? contact.registered : contact.lastActivity}
              </strong>
            </div>
          </div>
          <div className="contact-info-card">
            <span className="contact-info-icon">
              <BadgeCheck size={17} />
            </span>
            <div>
              <small>{isClient ? "Customer number" : "Public reference"}</small>
              <strong>
                {isClient
                  ? contact.clientNumber || "Client profile"
                  : contact.reference}
              </strong>
            </div>
          </div>
        </div>
        {contact.note && (
          <div className="record-note">
            <strong>Contact note</strong>
            <p>{contact.note}</p>
          </div>
        )}
        <div className="contact-safe-note">
          <ShieldCheck size={17} />
          <div>
            <strong>
              {isDirector
                ? "Leadership contact protection"
                : "Clean contact record"}
            </strong>
            <p>
              {isDirector
                ? "This profile keeps the working contact and company position visible without exposing identity files, banking information or internal database IDs."
                : isClient
                  ? "Shipment, invoice and credit information stay in their own sections."
                  : "Purchases and payments stay in Purchases and Finance; this page is the supplier directory."}
            </p>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

function NewContactDrawer({
  open,
  section,
  existing,
  onOpenExisting,
  onClose,
}: {
  open: boolean;
  section: ContactSection;
  existing: ContactRow[];
  onOpenExisting: (contact: ContactRow) => void;
  onClose: () => void;
}) {
  const { createContact, createSupplier } = useBusinessOperations();
  const { createCustomer, customers } = useOperations();
  const { user } = useAuth();
  const { notify, branch: appBranch, canSwitchBranch } = useApp();
  const [name, setName] = useState("");
  const [organisation, setOrganisation] = useState(
    section === "directors" ? "BiGSAM Global Logistics" : "",
  );
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [branch, setBranch] = useState<BusinessContact["branch"]>(
    contactBranchName(appBranch),
  );
  const [note, setNote] = useState("");
  const [referralAnswer, setReferralAnswer] = useState<ReferralAnswer>("");
  const [referredByClientId, setReferredByClientId] = useState("");
  const isClient = section === "clients";
  const isSupplier = section === "suppliers";
  const assignedClientHub =
    appBranch === "all" ? null : contactBranchName(appBranch);
  const title = isClient
    ? "Add a client contact"
    : isSupplier
      ? "Add a supplier"
      : "Add a director";
  const duplicate = useMemo(
    () => exactContactMatch(name, email, phone, existing),
    [email, existing, name, phone],
  );

  useEffect(() => {
    if (open && appBranch !== "all") setBranch(contactBranchName(appBranch));
  }, [appBranch, open]);

  const clear = () => {
    setName("");
    setOrganisation(section === "directors" ? "BiGSAM Global Logistics" : "");
    setPhone("");
    setEmail("");
    setBranch(contactBranchName(appBranch));
    setNote("");
    setReferralAnswer("");
    setReferredByClientId("");
  };
  const close = () => {
    clear();
    onClose();
  };
  const valid = Boolean(
    name.trim() &&
      phone.trim().length >= 7 &&
      (!email.trim() || email.includes("@")) &&
      (!isClient || assignedClientHub) &&
      (!isClient || referralSelectionComplete(referralAnswer, referredByClientId)) &&
      (isClient || isSupplier || organisation.trim()) &&
      !duplicate,
  );
  const save = async () => {
    if (!valid) return;
    const saveBranch = isClient ? assignedClientHub : branch;
    if (!saveBranch) return;
    if (isClient) {
      const currency: Currency =
        saveBranch === "Lagos"
          ? "NGN"
          : saveBranch === "Guangzhou"
            ? "USD"
            : "GBP";
      const result = await createCustomer({
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        branch: saveBranch,
        currency,
        manager: user?.fullName ?? "Contacts team",
        referredByClientId:
          referralAnswer === "yes" ? referredByClientId : undefined,
      });
      notify({
        title: result.ok ? "Client contact added" : "Existing client found",
        detail: result.ok
          ? `${name.trim()} was added to the ${saveBranch} hub contact list.`
          : "Open the existing client instead of creating a duplicate.",
        tone: result.ok ? "success" : "warning",
      });
      if (result.ok) close();
      return;
    }
    if (isSupplier) {
      const currency: Currency =
        branch === "Lagos" ? "NGN" : branch === "Guangzhou" ? "USD" : "GBP";
      const result = await createSupplier({
        name: name.trim(),
        contactName: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        branch,
        category: "Other",
        currency,
        actor: user?.fullName ?? "Contacts team",
      });
      notify({
        title: result.ok ? "Supplier added" : "Supplier not added",
        detail: result.message,
        tone: result.ok ? "success" : "warning",
      });
      if (result.ok) close();
      return;
    }
    const result = await createContact({
      type: "Director",
      name: name.trim(),
      organisation: organisation.trim(),
      phone: phone.trim(),
      email: email.trim(),
      branch,
      note: note.trim() || undefined,
      actor: user?.fullName ?? "Contacts team",
    });
    notify({
      title: result.ok ? "Director added" : "Director not added",
      detail: result.message,
      tone: result.ok ? "success" : "warning",
    });
    if (result.ok) close();
  };

  return (
    <Drawer
      open={open}
      onClose={close}
      title={title}
      description="Exact matching names, emails or phone numbers open the existing record instead of creating another."
      width="lg"
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            <Plus size={15} />
            Check and save
          </Button>
        </>
      }
    >
      <div className="form-section">
        <div className="form-grid">
          <div className={isSupplier || isClient ? "form-grid-full" : ""}>
            <label className="field-label" htmlFor="new-contact-name">
              {isSupplier ? "Supplier or service provider name" : "Full name"}{" "}
              <span className="field-required">*</span>
            </label>
            <input
              id="new-contact-name"
              className="field-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </div>
          {!isClient && !isSupplier && (
            <div>
              <label className="field-label" htmlFor="new-contact-organisation">
                Company or organisation
              </label>
              <input
                id="new-contact-organisation"
                className="field-input"
                value={organisation}
                onChange={(event) => setOrganisation(event.target.value)}
              />
            </div>
          )}
          <div>
            <label className="field-label" htmlFor="new-contact-phone">
              Phone number <span className="field-required">*</span>
            </label>
            <input
              id="new-contact-phone"
              className="field-input"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="field-label" htmlFor="new-contact-email">
              Email
            </label>
            <input
              id="new-contact-email"
              type="email"
              className="field-input"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {isClient && (
            <ReferralSelector
              id="new-contact-referrer"
              answer={referralAnswer}
              referredByClientId={referredByClientId}
              candidates={customers}
              onAnswerChange={setReferralAnswer}
              onReferrerChange={setReferredByClientId}
            />
          )}
          {!isClient && (
            <div>
              <label className="field-label" htmlFor="new-contact-branch">
                Hub
              </label>
              <AppSelect
                id="new-contact-branch"
                className="field-select"
                value={branch}
                disabled={!canSwitchBranch || appBranch !== "all"}
                onChange={(event) =>
                  setBranch(event.target.value as BusinessContact["branch"])
                }
              >
                <option>Manchester</option>
                <option>Lagos</option>
                <option>Guangzhou</option>
              </AppSelect>
            </div>
          )}
          {isSupplier && (
            <div>
              <label className="field-label">Directory type</label>
              <ReadOnlyValue value="Supplier / service provider" />
            </div>
          )}
          {!isClient && !isSupplier && (
            <div className="form-grid-full">
              <label className="field-label" htmlFor="new-contact-note">
                Working note
              </label>
              <textarea
                id="new-contact-note"
                className="field-textarea"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Only information needed to work with this contact."
              />
            </div>
          )}
        </div>
        {duplicate && (
          <div className="match-panel exact mt-4">
            <div className="match-panel-head">
              <CircleAlert size={17} />
              <div>
                <strong>This contact already exists</strong>
                <span>
                  {duplicate.name} · {duplicate.reference}. Use the saved
                  record; it cannot be added as new.
                </span>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => {
                close();
                onOpenExisting(duplicate);
              }}
            >
              Open existing record
            </Button>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function EditPartnerDrawer({
  contact,
  onClose,
}: {
  contact: ContactRow | null;
  onClose: () => void;
}) {
  const { updateContact, updateSupplier } = useBusinessOperations();
  const { user } = useAuth();
  const { notify } = useApp();
  const [name, setName] = useState("");
  const [organisation, setOrganisation] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [branch, setBranch] = useState<BusinessContact["branch"]>("Manchester");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!contact) return;
    setName(contact.name);
    setOrganisation(contact.organisation);
    setPhone(contact.phone);
    setEmail(contact.email);
    setBranch(contact.branch as BusinessContact["branch"]);
    setNote(contact.note ?? "");
    setConfirm(false);
  }, [contact]);
  if (!contact || contact.type === "Client") return null;
  const changes = [
    name.trim() !== contact.name && "name",
    organisation.trim() !== contact.organisation && "organisation",
    phone.trim() !== contact.phone && "phone",
    email.trim().toLowerCase() !== contact.email.toLowerCase() && "email",
    branch !== contact.branch && "hub",
    note.trim() !== (contact.note ?? "") && "working note",
  ].filter(Boolean) as string[];
  const valid =
    name.trim().length >= 2 &&
    phone.trim().length >= 7 &&
    (!email.trim() || email.includes("@")) &&
    changes.length > 0;
  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const currency: Currency =
      branch === "Lagos" ? "NGN" : branch === "Guangzhou" ? "USD" : "GBP";
    const actor = user?.fullName ?? "Contacts team";
    const result =
      contact.type === "Director"
        ? await updateContact(contact.id, {
            type: "Director",
            name: name.trim(),
            organisation: organisation.trim(),
            phone: phone.trim(),
            email: email.trim().toLowerCase(),
            branch,
            note: note.trim() || undefined,
            actor,
          })
        : await updateSupplier(
            contact.id,
            {
              name: name.trim(),
              contactName: name.trim(),
              phone: phone.trim(),
              email: email.trim().toLowerCase(),
              branch,
              category: contact.category ?? "Other",
              currency,
              actor,
            },
            contact.status !== "On hold",
          );
    setSaving(false);
    setConfirm(false);
    notify({
      title: result.ok ? `${contact.type} updated` : "Changes not saved",
      detail: result.ok
        ? `${contact.reference} · changed ${changes.join(", ")}.`
        : result.message,
      tone: result.ok ? "success" : "warning",
    });
    if (result.ok) onClose();
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={`Edit ${contact.type.toLowerCase()}`}
        description={`${contact.reference} · changed fields are reviewed before saving`}
        width="lg"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!valid || saving}
              onClick={() => setConfirm(true)}
            >
              <Pencil size={15} />
              Review changes
            </Button>
          </>
        }
      >
        <div className="form-section">
          <div className="form-grid">
            <div
              className={contact.type === "Supplier" ? "form-grid-full" : ""}
            >
              <label className="field-label" htmlFor="edit-contact-name">
                {contact.type === "Supplier"
                  ? "Supplier or service provider name"
                  : "Full name"}{" "}
                <span className="field-required">*</span>
              </label>
              <input
                id="edit-contact-name"
                className="field-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            {contact.type === "Director" && (
              <div>
                <label
                  className="field-label"
                  htmlFor="edit-contact-organisation"
                >
                  Company or organisation
                </label>
                <input
                  id="edit-contact-organisation"
                  className="field-input"
                  value={organisation}
                  onChange={(event) => setOrganisation(event.target.value)}
                />
              </div>
            )}
            <div>
              <label className="field-label" htmlFor="edit-contact-phone">
                Phone number <span className="field-required">*</span>
              </label>
              <input
                id="edit-contact-phone"
                className="field-input"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="edit-contact-email">
                Email
              </label>
              <input
                id="edit-contact-email"
                type="email"
                className="field-input"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="edit-contact-branch">
                Hub
              </label>
              <AppSelect
                id="edit-contact-branch"
                className="field-select"
                value={branch}
                onChange={(event) =>
                  setBranch(event.target.value as BusinessContact["branch"])
                }
              >
                <option>Manchester</option>
                <option>Lagos</option>
                <option>Guangzhou</option>
              </AppSelect>
            </div>
            {contact.type === "Supplier" && (
              <div>
                <label className="field-label">Directory type</label>
                <ReadOnlyValue value="Supplier / service provider" />
              </div>
            )}
            {contact.type === "Director" && (
              <div className="form-grid-full">
                <label className="field-label" htmlFor="edit-contact-note">
                  Working note
                </label>
                <textarea
                  id="edit-contact-note"
                  className="field-textarea"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
            )}
          </div>
          <div className="contact-change-summary">
            <ShieldCheck size={16} />
            <div>
              <strong>
                {changes.length
                  ? `${changes.length} field${changes.length === 1 ? "" : "s"} changed`
                  : "No changes yet"}
              </strong>
              <span>
                {changes.length
                  ? changes.join(" · ")
                  : "Update a field to enable review."}
              </span>
            </div>
          </div>
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={save}
        title={`Save changes to ${contact.name}?`}
        description="The updated values replace the current contact record and the API keeps the staff change in audit history."
        impact={`${contact.reference} · ${changes.join(", ")}`}
        phrase="SAVE"
        confirmLabel="Save confirmed changes"
      />
    </>
  );
}

export default function ContactsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { contactId } = useParams();
  const raw = location.pathname.split("/")[2] || "clients";
  const section = (
    ["clients", "suppliers", "directors"].includes(raw) ? raw : "clients"
  ) as ContactSection;
  const { customers } = useOperations();
  const { suppliers, partnerContacts } = useBusinessOperations();
  const { hasPermission } = useAuth();
  const { branch: appBranch, canSwitchBranch } = useApp();
  const [query, setQuery] = useState("");
  const [branch, setBranch] = useState("All");
  const [newOpen, setNewOpen] = useState(false);
  const [editing, setEditing] = useState<ContactRow | null>(null);
  const [directorVisibleCount, setDirectorVisibleCount] = useState(12);
  const directorLoadMoreRef = useRef<HTMLDivElement | null>(null);

  const clientRows: ContactRow[] = customers.map((item) => ({
    id: item.id,
    reference: item.clientNumber || fallbackReference("Client", item.id),
    type: "Client",
    name: item.name,
    organisation: "",
    phone: item.phone,
    email: item.email,
    branch: item.branch,
    registered: item.joined,
    lastActivity: item.lastPatronage,
    clientNumber: item.clientNumber,
    shipments: item.shipments,
    totalSpend: item.totalSpend,
    referralCount: item.referralCount,
    currency: item.currency,
  }));
  const supplierRows: ContactRow[] = suppliers.map((item) => ({
    id: item.id,
    reference: item.reference || fallbackReference("Supplier", item.id),
    type: "Supplier",
    name: item.name,
    organisation: item.name,
    phone: item.phone,
    email: item.email,
    branch: item.branch,
    lastActivity: item.lastOrder,
    category: item.category,
    status: item.status,
  }));
  const directorRows: ContactRow[] = partnerContacts
    .filter((item) => item.type === "Director")
    .map((item) => ({
      ...item,
      reference: item.publicReference || fallbackReference("Director", item.id),
    }));
  const allRows = [...clientRows, ...supplierRows, ...directorRows];
  const source =
    section === "clients"
      ? clientRows
      : section === "suppliers"
        ? supplierRows
        : directorRows;
  const visible = source.filter(
    (item) =>
      `${item.reference} ${item.name} ${item.organisation} ${item.phone} ${item.email}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (branch === "All" ||
        item.branch === branch ||
        item.branch === "All branches"),
  );
  const selected =
    allRows.find(
      (item) => item.id === contactId || item.reference === contactId,
    ) ?? null;
  const rows =
    section === "clients"
      ? visible.map((item) => ({
          CustomerNumber: item.reference,
          Name: item.name,
          PhoneNumber: item.phone,
          Email: item.email,
          AddedDate: item.registered ?? "",
        }))
      : visible.map((item) => ({
          Reference: item.reference,
          Group: item.type,
          Name: item.name,
          Organisation: item.organisation,
          Phone: item.phone,
          Email: item.email,
          Hub: item.branch,
          LastActivity: item.lastActivity,
        }));
  const pages = usePagination(visible, 10, `${section}-${query}-${branch}`);
  const visibleDirectors =
    section === "directors" ? visible.slice(0, directorVisibleCount) : [];
  const title =
    section === "clients"
      ? "Clients"
      : section === "suppliers"
        ? "Suppliers"
        : "Directors";
  const canEdit = hasPermission("contacts:manage");
  const openContact = (item: ContactRow) =>
    navigate(`/contacts/${section}/${item.reference}`);
  const contactStats = [
    {
      label: "Clients",
      value: String(clientRows.length),
      meta: "Names, phones and emails",
      icon: Users,
    },
    {
      label: "Suppliers",
      value: String(supplierRows.length),
      meta: "Business service directory",
      icon: Building2,
    },
    ...(hasPermission("governance:view")
      ? [
          {
            label: "Directors",
            value: String(directorRows.length),
            meta: "Leadership profiles",
            icon: ContactRound,
          },
        ]
      : []),
  ];

  useEffect(() => {
    setDirectorVisibleCount(12);
  }, [branch, query, section]);

  useEffect(() => {
    if (section !== "directors" || directorVisibleCount >= visible.length)
      return;
    const target = directorLoadMoreRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting)
          setDirectorVisibleCount((current) =>
            Math.min(current + 12, visible.length),
          );
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [directorVisibleCount, section, visible.length]);

  return (
    <>
      <PageHeader
        eyebrow="Contacts"
        title={
          section === "directors"
            ? "Company directors"
            : section === "suppliers"
              ? "Supplier and service directory"
              : "Client contacts"
        }
        description={
          section === "directors"
            ? "Clear leadership profiles with public references and protected edits."
            : section === "suppliers"
              ? "Business contacts stay here; purchase transactions and payments stay in Purchases."
              : "Each hub keeps its own client names, phone numbers, email when supplied and added date."
        }
        actions={
          <>
            <ExportMenu filename={`contacts-${section}`} rows={rows} />
            {canEdit && (
              <Button variant="primary" onClick={() => setNewOpen(true)}>
                <Plus size={15} />
                Add{" "}
                {section === "directors"
                  ? "director"
                  : section === "suppliers"
                    ? "supplier"
                    : "contact"}
              </Button>
            )}
          </>
        }
      />
      <div className="mini-stat-grid">
        {contactStats.map((item) => {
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
      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder={`Search ${title.toLowerCase()} by name, phone or email…`}
        selects={
          canSwitchBranch && appBranch === "all"
            ? [
                {
                  label: "Hub",
                  value: branch,
                  onChange: setBranch,
                  options: ["All", "Manchester", "Lagos", "Guangzhou"],
                },
              ]
            : []
        }
        onClear={() => {
          setQuery("");
          setBranch("All");
        }}
      />
      {visible.length ? (
        section === "directors" ? (
          <>
            <div className="director-card-grid">
              {visibleDirectors.map((item) => (
                <Card key={item.id} className="director-profile-card">
                  <div className="director-card-top">
                    <Avatar className="contact-detail-avatar" initials={contactInitials(item.name)} name={item.name} size="lg" tone="green"/>
                    <span className="contact-hub-pill">
                      <MapPin size={12} />
                      {item.branch}
                    </span>
                  </div>
                  <div>
                    <small>{item.reference}</small>
                    <h3>{item.name}</h3>
                    <p>{item.organisation}</p>
                  </div>
                  <div className="director-card-contact">
                    <span>
                      <Phone size={13} />
                      {item.phone || "Not supplied"}
                    </span>
                    <span>
                      <Mail size={13} />
                      {item.email || "Not supplied"}
                    </span>
                  </div>
                  {canEdit && (
                    <div className="director-card-actions">
                      <Button size="sm" onClick={() => setEditing(item)}>
                        <Pencil size={13} />
                        Edit
                      </Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
            <div
              ref={directorLoadMoreRef}
              className="director-infinite-status"
              aria-live="polite"
            >
              {directorVisibleCount < visible.length ? (
                <>
                  <span className="director-loading-dot" />
                  Loading more directors…
                </>
              ) : (
                `All ${visible.length} director${visible.length === 1 ? "" : "s"} shown`
              )}
            </div>
          </>
        ) : section === "suppliers" ? (
          <div className="supplier-directory-grid">
            {pages.pageItems.map((item) => (
              <Card className="supplier-directory-card" key={item.id}>
                <div className="supplier-directory-head">
                  <span className="supplier-company-icon">
                    <BriefcaseBusiness size={18} />
                  </span>
                  <div>
                    <small>{item.reference}</small>
                    <h3>{item.name}</h3>
                  </div>
                  <span
                    className={`supplier-status ${item.status === "Active" ? "active" : ""}`}
                  >
                    {item.status}
                  </span>
                </div>
                <div className="supplier-service">
                  <Tag size={13} />
                  Supplier / service provider
                </div>
                <div className="supplier-contact-lines">
                  <span>
                    <Phone size={14} />
                    {item.phone || "Not supplied"}
                  </span>
                  <span>
                    <Mail size={14} />
                    {item.email || "Not supplied"}
                  </span>
                  <span>
                    <MapPin size={14} />
                    {item.branch}
                  </span>
                </div>
                <div className="supplier-directory-actions">
                  <Button size="sm" onClick={() => openContact(item)}>
                    View
                  </Button>
                  {canEdit && (
                    <Button size="sm" onClick={() => setEditing(item)}>
                      <Pencil size={13} />
                      Edit
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="data-card contact-client-table">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Phone number</th>
                    <th>Email</th>
                    <th>Added date</th>
                  </tr>
                </thead>
                <tbody>
                  {pages.pageItems.map((item) => (
                    <tr key={item.id} onClick={() => openContact(item)}>
                      <td>
                        <div className="entity-cell">
                          <Avatar
                            initials={contactInitials(item.name)}
                            size="sm"
                            tone="blue"
                          />
                          <div>
                            <strong>{item.name}</strong>
                            <span>{item.reference}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span>
                            <Phone size={12} />
                            <strong>{item.phone || "Not supplied"}</strong>
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="contact-lines">
                          <span>
                            <Mail size={12} />
                            <small>{item.email || "No email supplied"}</small>
                          </span>
                        </div>
                      </td>
                      <td>{item.registered}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card>
          <EmptyState
            icon={
              section === "suppliers" ? (
                <Building2 size={20} />
              ) : section === "directors" ? (
                <UserRound size={20} />
              ) : (
                <ContactRound size={20} />
              )
            }
            eyebrow={`${title} directory ready`}
            title={`No ${title.toLowerCase()} match`}
            description="Clear the filters or add the first record."
            action={
              canEdit ? (
                <Button variant="primary" onClick={() => setNewOpen(true)}>
                  <Plus size={14} />
                  Add {title.slice(0, -1).toLowerCase()}
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}
      {section !== "directors" && (
        <PaginationDock
          page={pages.page}
          pageSize={pages.pageSize}
          total={visible.length}
          onPageChange={pages.setPage}
          onPageSizeChange={pages.setPageSize}
          noun={title.toLowerCase()}
        />
      )}
      <ContactDetails
        contact={selected}
        canEdit={canEdit}
        onEdit={(item) => {
          navigate(`/contacts/${section}`);
          setEditing(item);
        }}
        onClose={() => navigate(`/contacts/${section}`)}
      />
      <NewContactDrawer
        open={newOpen}
        section={section}
        existing={source}
        onOpenExisting={(item) => openContact(item)}
        onClose={() => setNewOpen(false)}
      />
      <EditPartnerDrawer contact={editing} onClose={() => setEditing(null)} />
    </>
  );
}
