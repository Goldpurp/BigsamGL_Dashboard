import { AppSelect } from "../components/AppSelect";
import {
  Boxes,
  CheckCircle2,
  CircleAlert,
  Download,
  Eye,
  FileStack,
  LockKeyhole,
  PackagePlus,
  Pencil,
  Plane,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  Ship,
  Truck,
  Trash2,
  UserRoundSearch,
  WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { AddressAutocomplete } from "../components/AddressAutocomplete";
import {
  ReferralSelector,
  referralSelectionComplete,
  type ReferralAnswer,
} from "../components/ReferralSelector";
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
  Pagination,
  ReadOnlyValue,
  RecordActionsMenu,
  StatusPill,
} from "../components/ui";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { usePagination } from "../hooks/usePagination";
import {
  useOperations,
  type ClientDuplicateReview,
} from "../context/OperationsContext";
import {
  loadAllPaged,
  mapCustomerShipment,
  type CustomerShipmentApi,
} from "../context/LiveOperationsContext";
import type { ServiceRouteOption } from "../data/service-routes";
import { apiClient } from "../lib/api-client";
import { createUuid } from "../lib/uuid";
import {
  findClientMatches,
  formatPersonName,
  normaliseName,
} from "../lib/client-matching";
import { money } from "../lib/format";
import { newestSalesFirst } from "../lib/sales-history";
import {
  freightModeFilterOptions,
  freightModeFromShipment,
  matchesFreightMode,
  type FreightModeFilter,
} from "../lib/freight-mode";
import { downloadInvoiceDocumentPdf } from "../lib/invoice-pdf-download";
import { quotationShipmentPrefill } from "../lib/quotation-shipment-handoff";
import {
  destinationHubLabel,
  suggestedDestinationState,
} from "../lib/shipment-destination";
import {
  matchesShipmentStage,
  shipmentIsOnClosedManifest,
  shipmentStageFilterFromParameter,
  shipmentStageFilterOptions,
  shipmentStageParameter,
  type ShipmentStageFilter,
} from "../lib/shipment-stage";
import {
  airPackageWeights,
  invoicePaymentDraft,
  paymentPosition,
} from "../lib/commercial-rules";
import {
  seaShipmentChargeBasis,
  servicePriceMatchesRoute,
  shipmentLineDiscountIsValid,
  shipmentLineGross,
  shipmentLineNet,
} from "../lib/shipment-pricing";
import {
  countryCodeFromText,
  countryNameFromCode,
  groupServiceRoutesByCountry,
  serviceRouteBookingKey,
  serviceRouteCountryLabel,
  shipmentMatchesManifest,
} from "../lib/manifest-corridor";
import type {
  BranchId,
  Currency,
  CustomerShipment,
  CustomerShipmentPaymentStatus,
  CustomerShipmentStatus,
  Invoice,
  Manifest,
  PaymentMethod,
  Quotation,
  ServicePriceItem,
  SeaCargoSize,
  ShipmentPricingMethod,
} from "../types";

const branchHubs: Record<
  Exclude<BranchId, "all">,
  {
    hub: string;
    city: string;
    country: string;
    branch: string;
    currency: Currency;
  }
> = {
  manchester: {
    hub: "Manchester Hub",
    city: "Manchester",
    country: "United Kingdom",
    branch: "Manchester",
    currency: "GBP",
  },
  lagos: {
    hub: "Lagos Hub",
    city: "Lagos",
    country: "Nigeria",
    branch: "Lagos",
    currency: "NGN",
  },
  guangzhou: {
    hub: "Guangzhou Hub",
    city: "Guangzhou",
    country: "China",
    branch: "Guangzhou",
    currency: "USD",
  },
};

function profileBranchId(value?: string): Exclude<BranchId, "all"> | null {
  const branch = value?.toLowerCase() ?? "";
  if (branch.includes("manchester")) return "manchester";
  if (branch.includes("lagos")) return "lagos";
  if (branch.includes("guangzhou")) return "guangzhou";
  return null;
}

const paymentOptions: Array<"All" | CustomerShipmentPaymentStatus> = [
  "All",
  "Paid",
  "Partial",
  "Unpaid",
];
const paymentMethodOptions: PaymentMethod[] = ["Bank transfer", "Card", "Cash"];

function dateInputValue(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  const isoDate = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoDate) return isoDate[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type ShipmentMode = "Air" | "Sea";
type AirPackageDraft = {
  id: string;
  description: string;
  quantity: string;
  actualWeightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  discountAmount: string;
};

type ExtraChargeDraft = {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
  discountAmount: string;
};

function newExtraCharge(description = "", unitPrice = ""): ExtraChargeDraft {
  return {
    id: createUuid(),
    description,
    quantity: "1",
    unitPrice,
    discountAmount: "0",
  };
}

function newAirPackage(_index: number): AirPackageDraft {
  return {
    id: createUuid(),
    description: "Box",
    quantity: "1",
    actualWeightKg: "",
    lengthCm: "",
    widthCm: "",
    heightCm: "",
    discountAmount: "0",
  };
}

function airPackageWeight(item: AirPackageDraft) {
  const quantity = Math.max(0, Math.trunc(Number(item.quantity) || 0));
  const actualWeightKg = Number(item.actualWeightKg) || 0;
  const lengthCm = Number(item.lengthCm) || 0;
  const widthCm = Number(item.widthCm) || 0;
  const heightCm = Number(item.heightCm) || 0;
  const weights = airPackageWeights({
    quantity,
    actualWeightKg,
    lengthCm,
    widthCm,
    heightCm,
  });
  return {
    id: item.id,
    description: item.description.trim(),
    quantity: weights.quantity,
    actualWeightKg: weights.actualWeightKg,
    lengthCm,
    widthCm,
    heightCm,
    volumetricWeightKg: weights.volumetricWeightKg,
    chargeableWeightKg: weights.chargeableWeightKg,
    discountAmount: Number(item.discountAmount) || 0,
  };
}

type SeaEntryDraft = {
  id: string;
  size: SeaCargoSize;
  quantity: string;
  amount: string;
  description: string;
  cataloguePriceId?: string;
  discountAmount: string;
};

const seaCargoSizes: SeaCargoSize[] = [
  "Extra small",
  "Small",
  "Medium",
  "Large",
  "Extra large",
  "Other",
];

function seaCargoOptionLabel(size: SeaCargoSize) {
  return size === "Other"
    ? "Other item (machine, pallet, equipment…)"
    : `${size} box`;
}

function seaCargoEntrySummary(
  size: SeaCargoSize,
  quantity: number,
  description?: string,
) {
  const itemLabel = size === "Other" ? "Other item" : `${size} box`;
  const detail = description?.trim() ?? "";
  const repeatsItemLabel =
    detail.localeCompare(itemLabel, undefined, {
      sensitivity: "accent",
    }) === 0;
  return `${quantity} × ${itemLabel}${detail && !repeatsItemLabel ? ` — ${detail}` : ""}`;
}

function seaEntryDescriptionValid(
  entry: Pick<SeaEntryDraft, "size" | "description">,
) {
  const description = entry.description.trim();
  return (
    description.length <= 120 &&
    (entry.size !== "Other" || description.length >= 2)
  );
}

function newSeaEntry(): SeaEntryDraft {
  return {
    id: createUuid(),
    size: "Medium",
    quantity: "1",
    amount: "",
    description: "",
    discountAmount: "0",
  };
}

function catalogueSeaSize(item: ServicePriceItem): SeaCargoSize | null {
  const value = `${item.code} ${item.name}`.toLowerCase();
  if (/extra[\s-]*small|\bx[\s-]*small\b|\bxs\b/.test(value))
    return "Extra small";
  if (/extra[\s-]*large|\bx[\s-]*large\b|\bxl\b/.test(value))
    return "Extra large";
  if (/\bsmall\b/.test(value)) return "Small";
  if (/\bmedium\b/.test(value)) return "Medium";
  if (/\blarge\b/.test(value)) return "Large";
  return null;
}

function duplicateFieldLabel(value: string) {
  const labels: Record<string, string> = {
    FullName: "same name",
    SimilarFullName: "similar name",
    Email: "same email",
    SimilarEmail: "similar email",
    Phone: "same phone number",
    SimilarPhone: "similar phone number",
    InvoiceNumber: "same invoice number",
  };
  return (
    labels[value] ?? value.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()
  );
}

interface ManagedShippingEstimate {
  serviceCode: string;
  currency: Currency;
  actualWeightKg: number;
  volumetricWeightKg?: number | null;
  volumeCbm?: number | null;
  billableQuantity: number;
  billableUnit: string;
  estimatedTotal: number;
  lines: Array<{
    code: string;
    description: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    discountAmount: number;
    amount: number;
  }>;
}

interface ManagedShippingService {
  id: string;
  code: string;
  area: string;
  zone: string;
  countries: string[];
  currency: Currency;
  schedule?: string;
  deliveryTime?: string;
  items: ServicePriceItem[];
}

interface ClientSearchApiRecord {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  clientNumber?: string | null;
}

interface ClientSearchApiPage {
  items: ClientSearchApiRecord[];
}

interface CustomerNameSuggestion {
  id: string;
  clientNumber?: string;
  name: string;
  initials: string;
  email: string;
  phone: string;
}

function destinationAreaLabel(route: ManagedShippingService) {
  return destinationHubLabel(route.zone);
}

function paymentTone(status: CustomerShipmentPaymentStatus) {
  return status === "Paid" ? "green" : status === "Partial" ? "amber" : "red";
}

function movementTone(status: CustomerShipmentStatus) {
  if (status === "Delivered" || status === "Arrived") return "green";
  if (status === "Cancelled") return "red";
  if (status === "On the way") return "blue";
  if (status === "Ready to send") return "violet";
  return "slate";
}

function paymentLeft(shipment: CustomerShipment) {
  return paymentPosition(
    shipment.amount,
    shipment.amountPaid,
    shipment.creditApplied ?? 0,
  ).balance;
}

function airShipmentWeightBreakdown(shipment: CustomerShipment) {
  const packages = shipment.airPackages ?? [];
  const actualWeightKg = packages.length
    ? packages.reduce((sum, item) => sum + item.actualWeightKg, 0)
    : (shipment.actualWeightKg ?? 0);
  const recordedVolumetricWeightKg = packages.reduce(
    (sum, item) => sum + Math.max(0, item.volumetricWeightKg),
    0,
  );
  const chargedWeightKg = packages.length
    ? packages.reduce((sum, item) => sum + item.chargeableWeightKg, 0)
    : (shipment.chargeableWeightKg ?? actualWeightKg);
  const volumetricPackages = packages.filter(
    (item) =>
      item.volumetricWeightKg > item.actualWeightKg ||
      item.chargeableWeightKg > item.actualWeightKg,
  ).length;
  const actualPackages = packages.length - volumetricPackages;
  const usesVolumetric =
    volumetricPackages > 0 ||
    (!packages.length && chargedWeightKg > actualWeightKg);
  const usesActual =
    actualPackages > 0 || (!packages.length && !usesVolumetric);
  const mixed = usesActual && usesVolumetric;
  const volumetricWeightKg =
    recordedVolumetricWeightKg > 0
      ? recordedVolumetricWeightKg
      : usesVolumetric
        ? chargedWeightKg
        : undefined;

  return {
    actualWeightKg,
    volumetricWeightKg,
    chargedWeightKg,
    basis: mixed
      ? "Mixed · actual and volumetric"
      : usesVolumetric
        ? "Volumetric weight"
        : "Actual weight",
    mixDetail: mixed
      ? `${actualPackages} package ${actualPackages === 1 ? "entry" : "entries"} by actual weight · ${volumetricPackages} by volumetric weight`
      : undefined,
  };
}

function shipmentChargeSummary(shipment: CustomerShipment) {
  if (shipment.service === "Sea freight") {
    const basis = seaShipmentChargeBasis(shipment);
    if (basis === "Box sizes") {
      const boxes = (shipment.seaEntries ?? [])
        .filter(
          (item) =>
            item.chargeType === "BoxSize" ||
            (!item.chargeType && item.size !== "Other"),
        )
        .map((item) => `${item.quantity} ${item.size.toLowerCase()}`);
      return (
        boxes.join(" · ") ||
        shipment.boxes
          ?.map((item) => `${item.quantity} ${item.size.toLowerCase()}`)
          .join(" · ") ||
        "box-size pricing"
      );
    }
    if (basis === "Items") return "item pricing";
    if (basis === "Box sizes and items")
      return "mixed box-size and item pricing";
  }
  if (shipment.service === "Air freight") {
    const weights = airShipmentWeightBreakdown(shipment);
    const basis = weights.basis.startsWith("Mixed")
      ? "mixed actual/volumetric"
      : weights.basis.toLowerCase();
    return `${weights.chargedWeightKg.toLocaleString()} kg · ${basis}`;
  }
  if (shipment.chargeableWeightKg != null)
    return `${shipment.chargeableWeightKg.toLocaleString()} kg charged weight`;
  return shipment.weight;
}

function ServiceIcon({
  service,
  size = 16,
}: {
  service: CustomerShipment["service"];
  size?: number;
}) {
  const Icon =
    service === "Air freight"
      ? Plane
      : service === "Sea freight"
        ? Ship
        : Truck;
  return <Icon size={size} />;
}

function RequiredMark() {
  return (
    <span className="field-required" aria-label="required">
      *
    </span>
  );
}

function shipmentMode(shipment: CustomerShipment): ShipmentMode {
  return shipment.service === "Sea freight" ? "Sea" : "Air";
}

function manifestsForShipment(
  manifests: Manifest[],
  shipment: CustomerShipment,
  serviceRoutes: ServiceRouteOption[],
) {
  return manifests.filter((manifest) =>
    shipmentMatchesManifest(shipment, manifest, serviceRoutes),
  );
}

function manifestOptionLabel(manifest: Manifest) {
  const date = new Date(`${manifest.manifestDate}T12:00:00`);
  const dateLabel = Number.isNaN(date.getTime())
    ? manifest.manifestDate
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
  const transportReference =
    manifest.mode === "Air"
      ? manifest.airwayBillNumber
      : manifest.containerNumber;
  return `${dateLabel} · ${manifest.manifestNumber} · ${transportReference || `${manifest.mode === "Air" ? "Air Waybill" : "container"} pending`} · ${manifest.lineItems.length} shipment${manifest.lineItems.length === 1 ? "" : "s"}`;
}

function manifestDisplayReference(manifest: Manifest) {
  return manifest.manifestNumber;
}

function manifestDateLabel(manifest?: Manifest) {
  if (!manifest?.manifestDate) return "Awaiting manifest assignment";
  const date = new Date(`${manifest.manifestDate}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? manifest.manifestDate
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
}

function shipmentEntrySummary(shipment: CustomerShipment) {
  const rows =
    shipment.service === "Air freight"
      ? (shipment.airPackages ?? []).map(
          (item) => `${item.quantity} × ${item.description?.trim() || "Box"}`,
        )
      : (shipment.seaEntries ?? []).map((item) =>
          seaCargoEntrySummary(item.size, item.quantity, item.description),
        );
  return rows.length
    ? rows.join(", ")
    : shipment.description || "Shipment entries";
}

function PaymentAmounts({
  shipment,
  compact = false,
}: {
  shipment: CustomerShipment;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "shipment-money compact" : "shipment-money"}>
      <span>
        <small>To pay</small>
        <strong>{money(shipment.amount, shipment.currency)}</strong>
      </span>
      {(shipment.creditApplied ?? 0) > 0 && (
        <span className="money-credit">
          <small>Credit used</small>
          <strong>
            {money(shipment.creditApplied ?? 0, shipment.currency)}
          </strong>
        </span>
      )}
      <span>
        <small>Money paid</small>
        <strong>{money(shipment.amountPaid, shipment.currency)}</strong>
      </span>
      <span className={paymentLeft(shipment) > 0 ? "money-left" : ""}>
        <small>Left</small>
        <strong>{money(paymentLeft(shipment), shipment.currency)}</strong>
      </span>
    </div>
  );
}

function ShipmentDrawer({
  shipment,
  manifest,
  onClose,
  onEdit,
}: {
  shipment: CustomerShipment | null;
  manifest?: Manifest;
  onClose: () => void;
  onEdit: (shipment: CustomerShipment) => void;
}) {
  const { user } = useAuth();
  if (!shipment) return null;
  const canEditDeparted = user?.role === "MD" || user?.role === "Manager";
  const editable = ["New", "At hub", "Ready to send"].includes(shipment.status) || canEditDeparted;
  const airWeights =
    shipment.service === "Air freight"
      ? airShipmentWeightBreakdown(shipment)
      : null;
  const chargeBasis =
    airWeights?.basis ??
    (shipment.service === "Sea freight"
      ? seaShipmentChargeBasis(shipment)
      : (shipment.pricingMethod ?? "Not recorded"));
  return (
    <Drawer
      open
      onClose={onClose}
      title={shipment.id}
      description={`Invoice and shipment · ${shipment.invoiceNumber || shipment.id}`}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Link
            className="button button-secondary button-md"
            to={`/sales/invoices?invoice=${shipment.invoiceNumber || shipment.id}`}
          >
            Open invoice
          </Link>
          {manifest && (
            <Link
              className="button button-secondary button-md"
              to={`/operations/manifests/${manifest.manifestNumber}`}
            >
              <FileStack size={15} />
              Open manifest
            </Link>
          )}
          <Button
            variant="primary"
            disabled={!editable}
            onClick={() => onEdit(shipment)}
          >
            <Pencil size={15} />
            {editable ? 'Edit shipment' : 'Booking locked after departure'}
          </Button>
        </>
      }
      width="lg"
    >
      <div className="shipment-drawer-hero">
        <div className="shipment-service-icon">
          <ServiceIcon service={shipment.service} size={22} />
        </div>
        <div>
          <span>Customer shipment</span>
          <h3>{shipment.customer}</h3>
          <p>
            {shipment.route} · {shipment.service.replace(" freight", "")}
          </p>
        </div>
        <StatusPill tone={movementTone(shipment.status)}>
          {shipment.status}
        </StatusPill>
      </div>

      <div
        className={`shipment-payment-panel ${shipment.paymentStatus.toLowerCase().replace(" ", "-")}`}
      >
        <div className="shipment-payment-title">
          <div>
            <span>Payment</span>
            <strong>{shipment.paymentStatus}</strong>
          </div>
          <StatusPill tone={paymentTone(shipment.paymentStatus)}>
            {shipment.paymentStatus}
          </StatusPill>
        </div>
        <PaymentAmounts shipment={shipment} />
        {shipment.paymentStatus === "Partial" && (
          <p>
            {money(paymentLeft(shipment), shipment.currency)} is still left to
            pay.
          </p>
        )}
        {shipment.paymentStatus === "Unpaid" && (
          <p>No payment has been recorded for this invoice.</p>
        )}
      </div>

      <div className="detail-list">
        <div className="detail-row">
          <span>Customer phone</span>
          <strong>{shipment.customerPhone ?? "Not recorded"}</strong>
        </div>
        <div className="detail-row">
          <span>Invoice / shipment identifier</span>
          <strong>{shipment.invoiceNumber || shipment.id}</strong>
        </div>
        {shipment.customerEmail && (
          <div className="detail-row">
            <span>Customer email</span>
            <strong>{shipment.customerEmail}</strong>
          </div>
        )}
        <div className="detail-row">
          <span>Receiver</span>
          <strong>{shipment.receiver?.name ?? "Not recorded"}</strong>
        </div>
        <div className="detail-row">
          <span>Contents</span>
          <strong>{shipment.contents || "Not supplied"}</strong>
        </div>
        <div className="detail-row">
          <span>Item type</span>
          <strong>{shipment.goodsType ?? "Not recorded"}</strong>
        </div>
        <div className="detail-row">
          <span>Pieces</span>
          <strong>{shipment.pieces.toLocaleString()}</strong>
        </div>
        <div className="detail-row">
          <span>Charged by</span>
          <strong>{chargeBasis}</strong>
        </div>
        {airWeights && (
          <div className="detail-row">
            <span>Actual weight</span>
            <strong>{airWeights.actualWeightKg.toLocaleString()} kg</strong>
          </div>
        )}
        {airWeights?.volumetricWeightKg != null && (
          <div className="detail-row">
            <span>Volumetric weight</span>
            <strong>{airWeights.volumetricWeightKg.toLocaleString()} kg</strong>
          </div>
        )}
        {airWeights && (
          <div className="detail-row">
            <span>Charged weight</span>
            <strong>{airWeights.chargedWeightKg.toLocaleString()} kg</strong>
          </div>
        )}
        {airWeights?.mixDetail && (
          <div className="detail-row">
            <span>Weight selection</span>
            <strong>{airWeights.mixDetail}</strong>
          </div>
        )}
        {shipment.boxes?.length && !shipment.seaEntries?.length ? (
          <div className="detail-row">
            <span>Box sizes</span>
            <strong>
              {shipment.boxes
                .map((item) => `${item.quantity} ${item.size.toLowerCase()}`)
                .join(" · ")}
            </strong>
          </div>
        ) : null}
        {shipment.discountAmount && shipment.discountAmount > 0 ? (
          <div className="detail-row">
            <span>Discount applied</span>
            <strong>{money(shipment.discountAmount, shipment.currency)}</strong>
          </div>
        ) : null}
        <div className="detail-row">
          <span>Customer handover</span>
          <strong>{shipment.handoverMethod ?? "Not recorded"}</strong>
        </div>
        <div className="detail-row">
          <span>Destination state / country</span>
          <strong>{shipment.city ?? "Not recorded"}</strong>
        </div>
        {shipment.deliveryCity && (
          <div className="detail-row">
            <span>Delivery city</span>
            <strong>{shipment.deliveryCity}</strong>
          </div>
        )}
        {shipment.deliveryAddress && (
          <div className="detail-row">
            <span>Final delivery address</span>
            <strong>{shipment.deliveryAddress}</strong>
          </div>
        )}
        {shipment.onwardCarrierName && (
          <div className="detail-row">
            <span>Onward delivery provider</span>
            <strong>
              {shipment.onwardCarrierName}
              {shipment.onwardTrackingReference
                ? ` · ${shipment.onwardTrackingReference}`
                : ""}
            </strong>
          </div>
        )}
        <div className="detail-row">
          <span>
            {shipment.service === "Sea freight"
              ? "Box size or item · Description"
              : "Shipment entries"}
          </span>
          <strong>{shipmentEntrySummary(shipment)}</strong>
        </div>
        <div className="detail-row">
          <span>Shipment created</span>
          <strong>{shipment.createdAt}</strong>
        </div>
        <div className="detail-row">
          <span>Manifest date</span>
          <strong>{manifestDateLabel(manifest)}</strong>
        </div>
        <div className="detail-row">
          <span>From hub</span>
          <strong>{shipment.originHub ?? `${shipment.branch} Hub`}</strong>
        </div>
        <div className="detail-row">
          <span>Manifest</span>
          <strong>
            {manifest ? manifestDisplayReference(manifest) : "Not attached yet"}
          </strong>
        </div>
        <div className="detail-row">
          <span>Payment method</span>
          <strong>{shipment.paymentMethod ?? "Not recorded"}</strong>
        </div>
        {(shipment.creditApplied ?? 0) > 0 && (
          <div className="detail-row">
            <span>Customer credit used</span>
            <strong>
              {money(shipment.creditApplied ?? 0, shipment.currency)} ·{" "}
              {shipment.creditNoteIds?.join(", ")}
            </strong>
          </div>
        )}
        <div className="detail-row">
          <span>Last updated</span>
          <strong>{shipment.lastUpdate}</strong>
        </div>
      </div>
    </Drawer>
  );
}

function ShipmentEditDrawer({
  shipment,
  manifests,
  onClose,
}: {
  shipment: CustomerShipment | null;
  manifests: Manifest[];
  onClose: () => void;
}) {
  const {
    updateCustomerShipment,
    recordPayment,
    servicePriceItems,
    serviceRoutes,
    invoices,
  } = useOperations();
  const { notify } = useApp();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const invoiceEditMode = searchParams.get("source") === "invoice";
  const protectedShipment = Boolean(shipment && ["On the way", "Arrived", "Delivered"].includes(shipment.status));
  const canEditProtectedShipment = user?.role === "MD" || user?.role === "Manager";
  const linkedInvoice = shipment
    ? invoices.find(
        (item) => item.id === (shipment.invoiceNumber ?? shipment.id),
      )
    : undefined;
  const isAirShipment = shipment?.service === "Air freight";
  const initialCity = shipment?.city?.split(",")[0]?.trim() ?? "";
  const initialCountry =
    shipment?.destinationCountry ??
    shipment?.city?.split(",").slice(1).join(",").trim() ??
    "";
  const [receiverName, setReceiverName] = useState(
    shipment?.receiver?.name ?? "",
  );
  const [destinationCity, setDestinationCity] = useState(initialCity);
  const [destinationCountry, setDestinationCountry] = useState(initialCountry);
  const [deliveryAddress, setDeliveryAddress] = useState(
    shipment?.deliveryAddress ?? "",
  );
  const [deliveryCity, setDeliveryCity] = useState(
    shipment?.deliveryCity ?? "",
  );
  const [onwardCarrierName, setOnwardCarrierName] = useState(
    shipment?.onwardCarrierName ?? "",
  );
  const [onwardTrackingReference, setOnwardTrackingReference] = useState(
    shipment?.onwardTrackingReference ?? "",
  );
  const [handoverMethod, setHandoverMethod] = useState<"Pickup" | "Delivery">(
    shipment?.handoverMethod ?? "Pickup",
  );
  const [goodsType, setGoodsType] = useState<
    "Fragile" | "Non-fragile" | "Mixed"
  >(shipment?.goodsType ?? "Non-fragile");
  const [contents, setContents] = useState(shipment?.contents ?? "");
  const [pieces, setPieces] = useState(shipment ? String(shipment.pieces) : "");
  const [airPackages, setAirPackages] = useState<AirPackageDraft[]>(() =>
    (shipment?.airPackages ?? []).map((item) => ({
      id: item.id,
      description: item.description,
      quantity: String(item.quantity),
      actualWeightKg: String(item.actualWeightKg / Math.max(item.quantity, 1)),
      lengthCm: String(item.lengthCm),
      widthCm: String(item.widthCm),
      heightCm: String(item.heightCm),
      discountAmount: String(item.discountAmount ?? 0),
    })),
  );
  const [seaEntries, setSeaEntries] = useState<SeaEntryDraft[]>(() =>
    (shipment?.seaEntries ?? []).map((item) => ({
      id: item.id,
      size: item.size,
      quantity: String(item.quantity),
      amount: String(item.amount),
      description: item.description ?? "",
      cataloguePriceId: item.cataloguePriceId,
      discountAmount: String(item.discountAmount ?? 0),
    })),
  );
  const [extraCharges, setExtraCharges] = useState<ExtraChargeDraft[]>(() =>
    (shipment?.extraCharges ?? []).map((item) => ({
      id: item.id,
      description: item.description,
      quantity: String(item.quantity),
      unitPrice: String(item.unitPrice),
      discountAmount: String(item.discountAmount ?? 0),
    })),
  );
  const [discountAmount, setDiscountAmount] = useState(
    shipment?.discountAmount == null ? "0" : String(shipment.discountAmount),
  );
  const [invoiceDueDate, setInvoiceDueDate] = useState(
    dateInputValue(
      shipment?.invoiceDueDate ?? linkedInvoice?.dueDate ?? linkedInvoice?.due,
    ),
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    shipment?.paymentMethod ?? linkedInvoice?.paymentMethod ?? "Bank transfer",
  );
  const [manifestId, setManifestId] = useState(shipment?.manifestId ?? "");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [receiptMethod, setReceiptMethod] = useState<PaymentMethod>(
    shipment?.paymentMethod ?? linkedInvoice?.paymentMethod ?? "Bank transfer",
  );
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentConfirm, setPaymentConfirm] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);

  useEffect(() => {
    const restoredDueDate = dateInputValue(
      shipment?.invoiceDueDate ?? linkedInvoice?.dueDate ?? linkedInvoice?.due,
    );
    if (restoredDueDate) {
      setInvoiceDueDate((current) => current || restoredDueDate);
    }
  }, [linkedInvoice?.due, linkedInvoice?.dueDate, shipment?.invoiceDueDate]);

  const hasPostedSettlement =
    (shipment?.amountPaid ?? 0) > 0 || (shipment?.creditApplied ?? 0) > 0;
  const canCorrectPricing = Boolean(shipment?.serviceCode);
  const calculatedAirPackages = airPackages.map(airPackageWeight);
  const derivedDescription =
    shipment?.service === "Air freight"
      ? calculatedAirPackages
          .map(
            (item) => `${item.quantity} × ${item.description.trim() || "Box"}`,
          )
          .join(", ")
      : seaEntries
          .map((item) =>
            seaCargoEntrySummary(
              item.size,
              Math.max(0, Math.trunc(Number(item.quantity) || 0)),
              item.description,
            ),
          )
          .join(", ");
  const calculatedPieces =
    shipment?.service !== "Sea freight"
      ? calculatedAirPackages.reduce((sum, item) => sum + item.quantity, 0)
      : seaEntries.reduce(
          (sum, item) =>
            sum + Math.max(0, Math.trunc(Number(item.quantity) || 0)),
          0,
        );
  const effectivePieces =
    canCorrectPricing &&
    ((shipment?.service === "Air freight" && airPackages.length > 0) ||
      (shipment?.service === "Sea freight" && seaEntries.length > 0))
      ? calculatedPieces
      : Number(pieces);
  const initialPricingSnapshot = JSON.stringify({
    air: (shipment?.airPackages ?? []).map((item) => ({
      description: item.description,
      quantity: item.quantity,
      actualWeightKg: item.actualWeightKg,
      lengthCm: item.lengthCm,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      discountAmount: item.discountAmount ?? 0,
    })),
    sea: (shipment?.seaEntries ?? []).map((item) => ({
      size: item.size,
      quantity: item.quantity,
      amount: item.amount,
      description: item.description ?? "",
      cataloguePriceId: item.cataloguePriceId,
      discountAmount: item.discountAmount ?? 0,
    })),
    extras: (shipment?.extraCharges ?? []).map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount ?? 0,
    })),
    discount: shipment?.discountAmount ?? 0,
  });
  const currentPricingSnapshot = JSON.stringify({
    air: calculatedAirPackages.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      actualWeightKg: item.actualWeightKg,
      lengthCm: item.lengthCm,
      widthCm: item.widthCm,
      heightCm: item.heightCm,
      discountAmount: item.discountAmount,
    })),
    sea: seaEntries.map((item) => ({
      size: item.size,
      quantity: Math.max(0, Math.trunc(Number(item.quantity) || 0)),
      amount: Number(item.amount) || 0,
      description: item.description,
      cataloguePriceId: item.cataloguePriceId,
      discountAmount: Number(item.discountAmount) || 0,
    })),
    extras: extraCharges.map((item) => ({
      description: item.description,
      quantity: Math.max(0, Math.trunc(Number(item.quantity) || 0)),
      unitPrice: Number(item.unitPrice) || 0,
      discountAmount: Number(item.discountAmount) || 0,
    })),
    discount: Number(discountAmount) || 0,
  });
  const pricingChanged = initialPricingSnapshot !== currentPricingSnapshot;
  const originalInvoiceDueDate = dateInputValue(
    shipment?.invoiceDueDate ?? linkedInvoice?.dueDate ?? linkedInvoice?.due,
  );
  const changedSections = [
    receiverName.trim() !== (shipment?.receiver?.name ?? "").trim() &&
      "Receiver",
    destinationCity.trim() !== initialCity && "Destination state / province",
    destinationCountry.trim() !== initialCountry && "Destination country",
    deliveryCity.trim() !== (shipment?.deliveryCity ?? "").trim() &&
      "Delivery city",
    deliveryAddress.trim() !== (shipment?.deliveryAddress ?? "").trim() &&
      "Delivery address",
    onwardCarrierName.trim() !== (shipment?.onwardCarrierName ?? "").trim() &&
      "Delivery provider",
    onwardTrackingReference.trim() !==
      (shipment?.onwardTrackingReference ?? "").trim() && "Provider reference",
    handoverMethod !== (shipment?.handoverMethod ?? "Pickup") &&
      "Customer handover",
    goodsType !== (shipment?.goodsType ?? "Non-fragile") && "Handling",
    contents.trim() !== (shipment?.contents ?? "").trim() && "Contents",
    pricingChanged && "Invoice items and pricing",
    invoiceDueDate !== originalInvoiceDueDate && "Invoice due date",
    paymentMethod !==
      (shipment?.paymentMethod ??
        linkedInvoice?.paymentMethod ??
        "Bank transfer") && "Payment method",
    manifestId !== (shipment?.manifestId ?? "") && "Manifest assignment",
  ].filter(Boolean) as string[];
  const paymentInvoiceId =
    linkedInvoice?.id ?? shipment?.invoiceNumber ?? shipment?.id ?? "";
  const paymentBalance =
    linkedInvoice?.balance ??
    Math.max(
      0,
      (shipment?.amount ?? 0) -
        (shipment?.amountPaid ?? 0) -
        (shipment?.creditApplied ?? 0),
    );
  const displayedInvoiceTotal = linkedInvoice?.amount ?? shipment?.amount ?? 0;
  const displayedInvoiceCredit =
    linkedInvoice?.creditApplied ?? shipment?.creditApplied ?? 0;
  const displayedAmountPaid = Math.max(
    0,
    displayedInvoiceTotal - paymentBalance - displayedInvoiceCredit,
  );
  const displayedPaymentPosition = paymentPosition(
    displayedInvoiceTotal,
    displayedAmountPaid,
    displayedInvoiceCredit,
  );
  const paymentDraft = invoicePaymentDraft(paymentBalance, paymentAmount);
  const canRecordInvoicePayment = invoiceEditMode && paymentBalance > 0;
  const paymentBlockedByEdits = changedSections.length > 0;
  const managedAirRate =
    shipment?.service === "Air freight"
      ? (servicePriceItems.find(
          (item) =>
            item.status === "Active" &&
            item.method === "Air" &&
            item.group?.toLowerCase() === "base rate" &&
            (!shipment.serviceCode ||
              item.serviceCode === shipment.serviceCode) &&
            (item.branch === shipment.branch || item.branch === "All branches"),
        )?.price ??
        shipment.appliedBasePrice ??
        0)
      : 0;
  const rowDiscountsValid =
    calculatedAirPackages.every(
      (item) =>
        item.discountAmount >= 0 &&
        item.discountAmount <= item.chargeableWeightKg * managedAirRate,
    ) &&
    seaEntries.every((item) => {
      const gross = (Number(item.quantity) || 0) * (Number(item.amount) || 0);
      const discount = Number(item.discountAmount) || 0;
      return discount >= 0 && discount <= gross;
    }) &&
    extraCharges.every((item) => {
      const gross =
        (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
      const discount = Number(item.discountAmount) || 0;
      return discount >= 0 && discount <= gross;
    });
  const pricingRowsValid =
    !pricingChanged ||
    (canCorrectPricing &&
      (shipment?.service === "Air freight"
        ? calculatedAirPackages.length > 0 &&
          calculatedAirPackages.every(
            (item) =>
              item.quantity > 0 &&
              item.actualWeightKg > 0 &&
              item.lengthCm > 0 &&
              item.widthCm > 0 &&
              item.heightCm > 0,
          )
        : seaEntries.length > 0 &&
          seaEntries.every(
            (item) =>
              Number(item.quantity) > 0 &&
              Number(item.amount) > 0 &&
              seaEntryDescriptionValid(item),
          )) &&
      extraCharges.every(
        (item) =>
          item.description.trim().length > 0 &&
          Number(item.quantity) > 0 &&
          Number(item.unitPrice) > 0,
      ) &&
      Number(discountAmount) >= 0 &&
      rowDiscountsValid);
  const compatibleManifests = shipment
    ? manifestsForShipment(manifests, shipment, serviceRoutes)
    : [];
  const selectedManifest = manifests.find(
    (manifest) => manifest.id === manifestId,
  );
  const missing = [
    !receiverName.trim() && "Receiver name",
    !destinationCity.trim() && "Destination state or province",
    !destinationCountry.trim() && "Destination country",
    (!Number.isInteger(effectivePieces) || effectivePieces <= 0) &&
      "A valid number of items",
    !pricingRowsValid && "Complete every changed package and charge row",
    handoverMethod === "Delivery" &&
      !deliveryAddress.trim() &&
      "Delivery address",
    !invoiceDueDate && "Invoice due date",
    changedSections.length === 0 && "Make at least one change",
    reason.trim().length < 8 && "A clear edit reason (at least 8 characters)",
    protectedShipment && !canEditProtectedShipment && "Only the MD or Manager can edit a departed shipment",
  ].filter(Boolean) as string[];
  const valid = Boolean(shipment) && missing.length === 0;

  const save = async () => {
    if (!shipment || !valid) return;
    const result = await updateCustomerShipment(shipment.id, {
      receiverName,
      destinationCountry,
      destinationCity,
      deliveryAddress,
      deliveryCity,
      onwardCarrierName,
      onwardTrackingReference,
      handoverMethod,
      goodsType,
      description:
        derivedDescription || shipment.description || "Shipment entries",
      contents,
      pieces: effectivePieces,
      confirmation: protectedShipment ? "CONFIRM EDIT" : undefined,
      pricing:
        pricingChanged && canCorrectPricing
          ? {
              method:
                shipment.pricingMethod ??
                (shipment.service === "Air freight"
                  ? "Weight"
                  : "Box sizes and items"),
              serviceCode: shipment.serviceCode,
              discountAmount: Number(discountAmount) || 0,
              airPackages:
                shipment.service === "Air freight"
                  ? calculatedAirPackages
                  : undefined,
              seaEntries:
                shipment.service === "Sea freight"
                  ? seaEntries.map((item) => ({
                      id: item.id,
                      size: item.size,
                      quantity: Math.trunc(Number(item.quantity)),
                      amount: Number(item.amount),
                      description: item.description || undefined,
                      cataloguePriceId: item.cataloguePriceId,
                      discountAmount: Number(item.discountAmount) || 0,
                    }))
                  : undefined,
              extraCharges: extraCharges.map((item) => ({
                id: item.id,
                description: item.description.trim(),
                quantity: Math.trunc(Number(item.quantity)),
                unitPrice: Number(item.unitPrice),
                discountAmount: Number(item.discountAmount) || 0,
              })),
              appliedPriceReason:
                shipment.service === "Air freight"
                  ? shipment.appliedPriceReason || reason
                  : undefined,
              actualWeightKg:
                shipment.service === "Air freight"
                  ? calculatedAirPackages.reduce(
                      (sum, item) => sum + item.actualWeightKg,
                      0,
                    )
                  : undefined,
              chargeableWeightKg:
                shipment.service === "Air freight"
                  ? calculatedAirPackages.reduce(
                      (sum, item) => sum + item.chargeableWeightKg,
                      0,
                    )
                  : undefined,
            }
          : undefined,
      invoiceDueDate,
      paymentMethod,
      manifestId: manifestId || undefined,
      reason,
      actor: user?.fullName ?? "Operations staff",
    });
    setConfirm(false);
    notify({
      title: result.ok ? "Shipment updated" : "Shipment was not updated",
      detail: result.message,
      tone: result.ok ? "success" : "danger",
    });
    if (result.ok) onClose();
  };

  const savePayment = async () => {
    if (!paymentDraft.valid || !paymentInvoiceId || paymentBlockedByEdits)
      return;
    setPaymentBusy(true);
    const result = await recordPayment({
      invoiceId: paymentInvoiceId,
      amount: paymentDraft.amount,
      paymentMethod: receiptMethod,
      reference: paymentReference.trim(),
      actor: user?.fullName ?? "Sales staff",
    });
    setPaymentBusy(false);
    setPaymentConfirm(false);
    notify({
      title: result.ok ? "Payment and receipt saved" : "Payment was not saved",
      detail: result.message,
      tone: result.ok ? "success" : "danger",
    });
    if (result.ok) {
      setPaymentAmount("");
      setPaymentReference("");
    }
  };

  const updateAirEntry = (
    id: string,
    field: keyof AirPackageDraft,
    value: string,
  ) =>
    setAirPackages((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  const updateSeaEntry = (
    id: string,
    field: keyof SeaEntryDraft,
    value: string,
  ) =>
    setSeaEntries((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  const updateExtraCharge = (
    id: string,
    field: keyof ExtraChargeDraft,
    value: string,
  ) =>
    setExtraCharges((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  const enteredRowsGross =
    shipment?.service === "Air freight"
      ? calculatedAirPackages.reduce(
          (sum, item) =>
            sum + shipmentLineGross(item.chargeableWeightKg, managedAirRate),
          0,
        )
      : seaEntries.reduce(
          (sum, item) =>
            sum +
            shipmentLineGross(
              Number(item.quantity) || 0,
              Number(item.amount) || 0,
            ),
          0,
        );
  const enteredExtraGross = extraCharges.reduce(
    (sum, item) =>
      sum +
      shipmentLineGross(
        Number(item.quantity) || 0,
        Number(item.unitPrice) || 0,
      ),
    0,
  );
  const enteredItemDiscount =
    calculatedAirPackages.reduce(
      (sum, item) => sum + (item.discountAmount || 0),
      0,
    ) +
    seaEntries.reduce(
      (sum, item) => sum + (Number(item.discountAmount) || 0),
      0,
    ) +
    extraCharges.reduce(
      (sum, item) => sum + (Number(item.discountAmount) || 0),
      0,
    );
  const enteredRowsSubtotal =
    shipment?.service === "Air freight"
      ? calculatedAirPackages.reduce(
          (sum, item) =>
            sum +
            shipmentLineNet(
              item.chargeableWeightKg,
              managedAirRate,
              item.discountAmount,
            ),
          0,
        )
      : seaEntries.reduce(
          (sum, item) =>
            sum +
            shipmentLineNet(
              Number(item.quantity) || 0,
              Number(item.amount) || 0,
              Number(item.discountAmount) || 0,
            ),
          0,
        );
  const enteredExtraTotal = extraCharges.reduce(
    (sum, item) =>
      sum +
      shipmentLineNet(
        Number(item.quantity) || 0,
        Number(item.unitPrice) || 0,
        Number(item.discountAmount) || 0,
      ),
    0,
  );
  const enteredSubtotalAfterDiscount = Math.max(
    0,
    enteredRowsSubtotal + enteredExtraTotal - (Number(discountAmount) || 0),
  );
  const originalRowsSubtotal =
    shipment?.service === "Air freight"
      ? (shipment.airPackages ?? []).reduce(
          (sum, item) =>
            sum +
            item.chargeableWeightKg * managedAirRate -
            (item.discountAmount ?? 0),
          0,
        )
      : (shipment?.seaEntries ?? []).reduce(
          (sum, item) =>
            sum + item.quantity * item.amount - (item.discountAmount ?? 0),
          0,
        );
  const originalExtraTotal = (shipment?.extraCharges ?? []).reduce(
    (sum, item) =>
      sum + item.quantity * item.unitPrice - (item.discountAmount ?? 0),
    0,
  );
  const originalEditableSubtotal = Math.max(
    0,
    originalRowsSubtotal + originalExtraTotal - (shipment?.discountAmount ?? 0),
  );
  const correctedInvoiceEstimate = Math.max(
    0,
    (shipment?.amount ?? 0) +
      enteredSubtotalAfterDiscount -
      originalEditableSubtotal,
  );
  const preservedSettlement =
    (shipment?.amountPaid ?? 0) + (shipment?.creditApplied ?? 0);
  const correctedBalanceEstimate = Math.max(
    0,
    correctedInvoiceEstimate - preservedSettlement,
  );
  const correctedOverpaymentEstimate = Math.max(
    0,
    preservedSettlement - correctedInvoiceEstimate,
  );

  if (!shipment) return null;
  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={`${invoiceEditMode ? "Edit invoice and shipment" : "Edit shipment"} · ${shipment.id}`}
        description={`${shipment.customer} · ${shipmentMode(shipment)} · every saved entry is restored below`}
        width="xl"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!valid}
              onClick={() => setConfirm(true)}
            >
              <Pencil size={15} />
              Review and save
            </Button>
          </>
        }
      >
        <div className="shipment-drawer-hero">
          <div className="shipment-service-icon">
            <ServiceIcon service={shipment.service} size={22} />
          </div>
          <div>
            <span>Customer shipment</span>
            <h3>{shipment.customer}</h3>
            <p>
              {shipment.id} · {shipment.clientNumber || "Customer profile"}
            </p>
          </div>
          <StatusPill tone={movementTone(shipment.status)}>
            {shipment.status}
          </StatusPill>
        </div>

        <div className="form-section">
          <div className="shipment-section-heading">
            <div>
              <h3 className="shipment-form-title">Shipment details</h3>
              <p className="shipment-form-help">
                Change the customer-facing details while keeping the protected
                invoice number unchanged.
              </p>
            </div>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label className="field-label" htmlFor="edit-shipment-receiver">
                Receiver name <RequiredMark />
              </label>
              <input
                id="edit-shipment-receiver"
                className="field-input"
                value={receiverName}
                onChange={(event) => setReceiverName(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="edit-shipment-goods">
                Handling <RequiredMark />
              </label>
              <AppSelect
                id="edit-shipment-goods"
                className="field-select"
                value={goodsType}
                onChange={(event) =>
                  setGoodsType(event.target.value as typeof goodsType)
                }
              >
                <option>Non-fragile</option>
                <option>Fragile</option>
                <option>Mixed</option>
              </AppSelect>
            </div>
            <div>
              <label className="field-label" htmlFor="edit-shipment-city">
                Destination state / province <RequiredMark />
              </label>
              <input
                id="edit-shipment-city"
                className="field-input"
                value={destinationCity}
                onChange={(event) => setDestinationCity(event.target.value)}
                placeholder="For example, Lagos, Greater Manchester or Ontario"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="edit-shipment-country">
                Destination country <RequiredMark />
              </label>
              <input
                id="edit-shipment-country"
                className="field-input"
                value={destinationCountry}
                onChange={(event) => setDestinationCountry(event.target.value)}
                placeholder="Nigeria, NG, Canada…"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="edit-shipment-handover">
                Customer handover <RequiredMark />
              </label>
              <AppSelect
                id="edit-shipment-handover"
                className="field-select"
                value={handoverMethod}
                onChange={(event) =>
                  setHandoverMethod(event.target.value as typeof handoverMethod)
                }
              >
                <option>Pickup</option>
                <option>Delivery</option>
              </AppSelect>
            </div>
            <div>
              <label className="field-label" htmlFor="edit-shipment-pieces">
                Number of items <RequiredMark />
              </label>
              <input
                id="edit-shipment-pieces"
                className="field-input"
                type="number"
                min="1"
                step="1"
                value={pieces}
                onChange={(event) => setPieces(event.target.value)}
              />
            </div>
            {handoverMethod === "Delivery" && (
              <div className="shipment-delivery-location form-grid-full">
                <div>
                  <label
                    className="field-label"
                    htmlFor="edit-shipment-delivery-city"
                  >
                    City <span className="field-optional">Optional</span>
                  </label>
                  <input
                    id="edit-shipment-delivery-city"
                    className="field-input"
                    value={deliveryCity}
                    onChange={(event) => setDeliveryCity(event.target.value)}
                    placeholder="For example, Ikeja"
                  />
                  <small className="field-help">
                    Add the city only when it helps make the final address more
                    precise.
                  </small>
                </div>
                <AddressAutocomplete
                  id="edit-shipment-address"
                  label="Final delivery address"
                  value={deliveryAddress}
                  onChange={setDeliveryAddress}
                  onCityChange={setDeliveryCity}
                  countryCodes={[countryCodeFromText(destinationCountry)]}
                  required
                />
              </div>
            )}
            {handoverMethod === "Delivery" && (
              <>
                <div>
                  <label
                    className="field-label"
                    htmlFor="edit-shipment-carrier"
                  >
                    Onward delivery provider
                  </label>
                  <input
                    id="edit-shipment-carrier"
                    className="field-input"
                    value={onwardCarrierName}
                    onChange={(event) =>
                      setOnwardCarrierName(event.target.value)
                    }
                    placeholder="DHL or another provider"
                  />
                </div>
                <div>
                  <label
                    className="field-label"
                    htmlFor="edit-shipment-carrier-reference"
                  >
                    Provider tracking reference
                  </label>
                  <input
                    id="edit-shipment-carrier-reference"
                    className="field-input"
                    value={onwardTrackingReference}
                    onChange={(event) =>
                      setOnwardTrackingReference(
                        event.target.value.toUpperCase(),
                      )
                    }
                  />
                </div>
              </>
            )}
            <div className="form-grid-full">
              <label className="field-label" htmlFor="edit-shipment-contents">
                Contents
              </label>
              <textarea
                id="edit-shipment-contents"
                className="field-textarea"
                value={contents}
                onChange={(event) => setContents(event.target.value)}
                placeholder="List the packed items when supplied"
              />
            </div>
          </div>
        </div>

        <div className="form-section mt-4">
          <div className="shipment-section-heading">
            <div>
              <h3 className="shipment-form-title">Invoice settings</h3>
              <p className="shipment-form-help">
                The protected invoice identity stays unchanged. Update its due
                date and preferred payment method with the shipment in one
                confirmed save.
              </p>
            </div>
            <StatusPill tone={paymentTone(displayedPaymentPosition.status)}>
              {displayedPaymentPosition.status}
            </StatusPill>
          </div>
          <div className="invoice-number-rule mt-4">
            <LockKeyhole size={17} />
            <div>
              <strong>Protected invoice identity</strong>
              <span>
                {shipment.id} · {shipment.customer} · {shipment.branch} ·{" "}
                {shipment.currency}
              </span>
            </div>
          </div>
          <div className="form-grid mt-4">
            <div>
              <label
                className="field-label"
                htmlFor="edit-shipment-invoice-due"
              >
                Invoice due date <RequiredMark />
              </label>
              <input
                id="edit-shipment-invoice-due"
                type="date"
                className="field-input"
                value={invoiceDueDate}
                onChange={(event) => setInvoiceDueDate(event.target.value)}
                required
              />
            </div>
            <div>
              <label
                className="field-label"
                htmlFor="edit-shipment-payment-method"
              >
                Payment method <RequiredMark />
              </label>
              <AppSelect
                id="edit-shipment-payment-method"
                className="field-select"
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(event.target.value as PaymentMethod)
                }
              >
                {paymentMethodOptions.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div
              className={`form-grid-full shipment-payment-preview ${displayedPaymentPosition.status.toLowerCase()}`}
            >
              <span>
                Invoice total{" "}
                <strong>
                  {money(displayedPaymentPosition.total, shipment.currency)}
                </strong>
              </span>
              <span>
                Paid to date{" "}
                <strong>
                  {money(displayedPaymentPosition.received, shipment.currency)}
                </strong>
              </span>
              <span>
                Balance{" "}
                <strong>
                  {money(displayedPaymentPosition.balance, shipment.currency)}
                </strong>
              </span>
            </div>
          </div>
          {canRecordInvoicePayment ? (
            <div className="invoice-editor-payment mt-4">
              <div className="invoice-editor-payment-head">
                <div>
                  <ReceiptText size={17} />
                  <span>
                    <strong>Record money received</strong>
                    <small>
                      A numbered receipt will be created and linked to{" "}
                      {paymentInvoiceId}.
                    </small>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentAmount(String(paymentBalance))}
                >
                  Use full balance
                </button>
              </div>
              <div className="invoice-editor-payment-grid">
                <div>
                  <label
                    className="field-label"
                    htmlFor="edit-invoice-payment-amount"
                  >
                    Amount received · {shipment.currency} <RequiredMark />
                  </label>
                  <input
                    id="edit-invoice-payment-amount"
                    className="field-input"
                    type="number"
                    min="0.01"
                    max={paymentBalance}
                    step="0.01"
                    value={paymentAmount}
                    onChange={(event) => setPaymentAmount(event.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label
                    className="field-label"
                    htmlFor="edit-invoice-receipt-method"
                  >
                    Payment method <RequiredMark />
                  </label>
                  <AppSelect
                    id="edit-invoice-receipt-method"
                    className="field-select"
                    value={receiptMethod}
                    onChange={(event) =>
                      setReceiptMethod(event.target.value as PaymentMethod)
                    }
                  >
                    {paymentMethodOptions.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </AppSelect>
                </div>
                <div>
                  <label
                    className="field-label"
                    htmlFor="edit-invoice-payment-reference"
                  >
                    Payment reference
                  </label>
                  <input
                    id="edit-invoice-payment-reference"
                    className="field-input"
                    value={paymentReference}
                    onChange={(event) =>
                      setPaymentReference(event.target.value)
                    }
                    placeholder="Generated automatically when left blank"
                  />
                </div>
              </div>
              <div className="invoice-editor-payment-foot" aria-live="polite">
                <span>
                  Outstanding now
                  <strong>{money(paymentBalance, shipment.currency)}</strong>
                </span>
                <span>
                  Balance after payment
                  <strong>
                    {money(paymentDraft.remaining, shipment.currency)}
                  </strong>
                </span>
                <Button
                  variant="primary"
                  disabled={
                    !paymentDraft.valid || paymentBlockedByEdits || paymentBusy
                  }
                  onClick={() => setPaymentConfirm(true)}
                >
                  <ReceiptText size={15} />
                  {paymentBusy ? "Saving payment…" : "Review payment"}
                </Button>
              </div>
              {!paymentDraft.valid && paymentAmount && (
                <small className="invoice-editor-payment-error" role="alert">
                  {paymentDraft.error}
                </small>
              )}
              {paymentBlockedByEdits && (
                <small className="invoice-editor-payment-warning" role="status">
                  Save or undo the invoice changes above before recording money,
                  so the receipt uses the correct final balance.
                </small>
              )}
            </div>
          ) : invoiceEditMode ? (
            <div className="invoice-editor-paid mt-4">
              <CheckCircle2 size={17} />
              <div>
                <strong>This invoice is fully paid</strong>
                <span>
                  No further payment is required. Existing receipts remain
                  available from the invoice.
                </span>
              </div>
            </div>
          ) : null}
          <div className="issue-caution mt-4">
            <ShieldCheck size={16} />
            <p>
              <strong>Payments stay protected.</strong> Recording money creates
              a numbered receipt. Correcting an existing receipt still uses the
              receipt history so earlier financial records are never
              overwritten.
            </p>
          </div>
        </div>

        <div className="form-section mt-4 shipment-edit-pricing">
          <div className="shipment-section-heading">
            <div>
              <h3 className="shipment-form-title">
                Original package and charge entries
              </h3>
              <p className="shipment-form-help">
                Every Air package, Sea entry and manually added fee is restored
                exactly from the saved shipment.
              </p>
            </div>
            <StatusPill tone={canCorrectPricing ? "green" : "amber"}>
              {canCorrectPricing
                ? "Editable with confirmation"
                : "Managed price unavailable"}
            </StatusPill>
          </div>
          {hasPostedSettlement && canCorrectPricing && (
            <div className="shipment-financial-correction mt-4">
              <ShieldCheck size={17} />
              <div>
                <strong>Paid invoice correction</strong>
                <span>
                  Every item remains editable. Existing receipts, payments and
                  credits stay unchanged; the invoice balance and manifest
                  totals are recalculated after confirmation.
                </span>
              </div>
            </div>
          )}
          {!canCorrectPricing && (
            <div className="shipment-pricing-lock mt-4">
              <CircleAlert size={17} />
              <div>
                <strong>
                  This imported shipment has no managed service code.
                </strong>
                <span>
                  Assign it to a managed service before replacing its financial
                  rows. All non-financial shipment details remain editable.
                </span>
              </div>
            </div>
          )}

          {shipment.service === "Air freight" && (
            <div className="air-package-builder mt-4">
              <div className="air-package-builder-head">
                <div>
                  <strong>Air packages</strong>
                  <span>
                    Actual, volumetric and charged weights are recalculated
                    package by package.
                  </span>
                </div>
                <Button
                  disabled={!canCorrectPricing || airPackages.length >= 100}
                  onClick={() =>
                    setAirPackages((current) => [
                      ...current,
                      newAirPackage(current.length),
                    ])
                  }
                >
                  <Plus size={15} />
                  Add Air package
                </Button>
              </div>
              <div className="air-package-list">
                {airPackages.map((item, index) => {
                  const calculated = airPackageWeight(item);
                  const usesVolumetric =
                    calculated.volumetricWeightKg > calculated.actualWeightKg;
                  const saved = shipment.airPackages?.find(
                    (entry) => entry.id === item.id,
                  );
                  const rowChanged =
                    !saved ||
                    saved.description !== calculated.description ||
                    saved.quantity !== calculated.quantity ||
                    saved.actualWeightKg !== calculated.actualWeightKg ||
                    saved.lengthCm !== calculated.lengthCm ||
                    saved.widthCm !== calculated.widthCm ||
                    saved.heightCm !== calculated.heightCm ||
                    (saved.discountAmount ?? 0) !== calculated.discountAmount;
                  return (
                    <div
                      className={`air-package-row ${rowChanged ? "shipment-entry-changed" : ""}`}
                      key={item.id}
                    >
                      <div className="air-package-index">
                        <span>{index + 1}</span>
                        <strong>Package</strong>
                        {rowChanged && <em>Edited</em>}
                      </div>
                      <div className="air-package-fields">
                        <div className="air-package-description">
                          <label
                            className="field-label"
                            htmlFor={`edit-air-description-${item.id}`}
                          >
                            Description
                          </label>
                          <input
                            id={`edit-air-description-${item.id}`}
                            className="field-input"
                            value={item.description}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "description",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-air-quantity-${item.id}`}
                          >
                            Quantity
                          </label>
                          <input
                            id={`edit-air-quantity-${item.id}`}
                            className="field-input"
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "quantity",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-air-actual-${item.id}`}
                          >
                            Actual kg each
                          </label>
                          <input
                            id={`edit-air-actual-${item.id}`}
                            className="field-input"
                            type="number"
                            min=".01"
                            step=".01"
                            value={item.actualWeightKg}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "actualWeightKg",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-air-length-${item.id}`}
                          >
                            Length cm
                          </label>
                          <input
                            id={`edit-air-length-${item.id}`}
                            className="field-input"
                            type="number"
                            min=".01"
                            step=".01"
                            value={item.lengthCm}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "lengthCm",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-air-width-${item.id}`}
                          >
                            Width cm
                          </label>
                          <input
                            id={`edit-air-width-${item.id}`}
                            className="field-input"
                            type="number"
                            min=".01"
                            step=".01"
                            value={item.widthCm}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "widthCm",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-air-height-${item.id}`}
                          >
                            Height cm
                          </label>
                          <input
                            id={`edit-air-height-${item.id}`}
                            className="field-input"
                            type="number"
                            min=".01"
                            step=".01"
                            value={item.heightCm}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "heightCm",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-air-discount-${item.id}`}
                          >
                            Discount · {shipment.currency}
                          </label>
                          <input
                            id={`edit-air-discount-${item.id}`}
                            className="field-input"
                            type="number"
                            min="0"
                            max={shipmentLineGross(
                              calculated.chargeableWeightKg,
                              managedAirRate,
                            )}
                            step=".01"
                            value={item.discountAmount}
                            onChange={(event) =>
                              updateAirEntry(
                                item.id,
                                "discountAmount",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                      </div>
                      <div
                        className={`air-package-result ${usesVolumetric ? "volumetric" : "actual"}`}
                      >
                        <span>
                          Actual{" "}
                          <strong>
                            {calculated.actualWeightKg.toFixed(0)} kg
                          </strong>
                        </span>
                        <span>
                          Volumetric{" "}
                          <strong>
                            {calculated.volumetricWeightKg.toFixed(0)} kg
                          </strong>
                        </span>
                        <span>
                          Charged{" "}
                          <strong>
                            {calculated.chargeableWeightKg.toFixed(0)} kg
                          </strong>
                        </span>
                        <span>
                          After discount{" "}
                          <strong>
                            {money(
                              shipmentLineNet(
                                calculated.chargeableWeightKg,
                                managedAirRate,
                                calculated.discountAmount,
                              ),
                              shipment.currency,
                            )}
                          </strong>
                        </span>
                        <small>
                          {usesVolumetric
                            ? "Volumetric is higher"
                            : "Actual is higher"}
                        </small>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove package ${index + 1}`}
                        disabled={
                          !canCorrectPricing || airPackages.length === 1
                        }
                        onClick={() =>
                          setAirPackages((current) =>
                            current.filter((entry) => entry.id !== item.id),
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
              <div
                className="shipment-quantity-readout mt-4"
                aria-live="polite"
              >
                <span>Total charged weight</span>
                <strong>
                  {calculatedAirPackages
                    .reduce((sum, item) => sum + item.chargeableWeightKg, 0)
                    .toLocaleString()}{" "}
                  kg
                </strong>
                <small>
                  The published route rate and managed fees are checked when
                  this correction is saved.
                </small>
              </div>
            </div>
          )}

          {shipment.service === "Sea freight" && (
            <div className="air-package-builder sea-entry-builder mt-4">
              <div className="air-package-builder-head">
                <div>
                  <strong>Sea boxes and items</strong>
                  <span>
                    Each saved size, quantity, description and unit amount is
                    restored as its own row.
                  </span>
                </div>
                <Button
                  disabled={!canCorrectPricing || seaEntries.length >= 100}
                  onClick={() =>
                    setSeaEntries((current) => [...current, newSeaEntry()])
                  }
                >
                  <Plus size={15} />
                  Add Sea entry
                </Button>
              </div>
              <div className="air-package-list">
                {seaEntries.map((entry, index) => {
                  const saved = shipment.seaEntries?.find(
                    (item) => item.id === entry.id,
                  );
                  const rowChanged =
                    !saved ||
                    saved.size !== entry.size ||
                    saved.quantity !== Math.trunc(Number(entry.quantity)) ||
                    saved.amount !== Number(entry.amount) ||
                    (saved.description ?? "") !== entry.description ||
                    (saved.discountAmount ?? 0) !==
                      (Number(entry.discountAmount) || 0);
                  return (
                    <div
                      className={`air-package-row sea-entry-row ${rowChanged ? "shipment-entry-changed" : ""}`}
                      key={entry.id}
                    >
                      <div className="air-package-index">
                        <span>{index + 1}</span>
                        <strong>Entry</strong>
                        {rowChanged && <em>Edited</em>}
                      </div>
                      <div className="air-package-fields sea-entry-fields">
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-sea-size-${entry.id}`}
                          >
                            Box size or item
                          </label>
                          <AppSelect
                            id={`edit-sea-size-${entry.id}`}
                            className="field-select"
                            value={entry.size}
                            onChange={(event) =>
                              updateSeaEntry(
                                entry.id,
                                "size",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          >
                            {seaCargoSizes.map((size) => (
                              <option key={size} value={size}>
                                {seaCargoOptionLabel(size)}
                              </option>
                            ))}
                          </AppSelect>
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-sea-quantity-${entry.id}`}
                          >
                            Quantity
                          </label>
                          <input
                            id={`edit-sea-quantity-${entry.id}`}
                            className="field-input"
                            type="number"
                            min="1"
                            step="1"
                            value={entry.quantity}
                            onChange={(event) =>
                              updateSeaEntry(
                                entry.id,
                                "quantity",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-sea-amount-${entry.id}`}
                          >
                            Amount · {shipment.currency}
                          </label>
                          <input
                            id={`edit-sea-amount-${entry.id}`}
                            className="field-input"
                            type="number"
                            min=".01"
                            step=".01"
                            value={entry.amount}
                            onChange={(event) =>
                              updateSeaEntry(
                                entry.id,
                                "amount",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div>
                          <label
                            className="field-label"
                            htmlFor={`edit-sea-discount-${entry.id}`}
                          >
                            Discount · {shipment.currency}
                          </label>
                          <input
                            id={`edit-sea-discount-${entry.id}`}
                            className="field-input"
                            type="number"
                            min="0"
                            max={shipmentLineGross(
                              Number(entry.quantity) || 0,
                              Number(entry.amount) || 0,
                            )}
                            step=".01"
                            value={entry.discountAmount}
                            onChange={(event) =>
                              updateSeaEntry(
                                entry.id,
                                "discountAmount",
                                event.target.value,
                              )
                            }
                            disabled={!canCorrectPricing}
                          />
                        </div>
                        <div className="air-package-description">
                          <label
                            className="field-label"
                            htmlFor={`edit-sea-description-${entry.id}`}
                          >
                            Description{" "}
                            {entry.size === "Other" && <RequiredMark />}
                          </label>
                          <input
                            id={`edit-sea-description-${entry.id}`}
                            className="field-input"
                            maxLength={120}
                            value={entry.description}
                            onChange={(event) =>
                              updateSeaEntry(
                                entry.id,
                                "description",
                                event.target.value,
                              )
                            }
                            placeholder={
                              entry.size === "Other"
                                ? "Machine, pallet, furniture or other item"
                                : "Item details"
                            }
                            required={entry.size === "Other"}
                            disabled={!canCorrectPricing}
                          />
                        </div>
                      </div>
                      <div className="air-package-result actual">
                        <span>
                          Gross{" "}
                          <strong>
                            {money(
                              shipmentLineGross(
                                Number(entry.quantity) || 0,
                                Number(entry.amount) || 0,
                              ),
                              shipment.currency,
                            )}
                          </strong>
                        </span>
                        <span>
                          Discount{" "}
                          <strong>
                            {money(
                              Number(entry.discountAmount) || 0,
                              shipment.currency,
                            )}
                          </strong>
                        </span>
                        <span>
                          After discount{" "}
                          <strong>
                            {money(
                              shipmentLineNet(
                                Number(entry.quantity) || 0,
                                Number(entry.amount) || 0,
                                Number(entry.discountAmount) || 0,
                              ),
                              shipment.currency,
                            )}
                          </strong>
                        </span>
                        <small>
                          {entry.size === "Other"
                            ? "Custom Sea item"
                            : `${entry.size} box`}
                        </small>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove Sea entry ${index + 1}`}
                        disabled={!canCorrectPricing || seaEntries.length === 1}
                        onClick={() =>
                          setSeaEntries((current) =>
                            current.filter((item) => item.id !== entry.id),
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="shipment-extra-charge-builder mt-4">
            <div className="air-package-builder-head">
              <div>
                <strong>
                  {isAirShipment
                    ? "Manually added charges"
                    : "Packaging and additional charges"}
                </strong>
                <span>
                  {isAirShipment
                    ? "Battery, NAFDAC, pickup and any custom approved fee remain clearly separate from package entries."
                    : "Packaging cartons, barrels, Amazon bags, wrapping and any other approved fee remain separate from Sea cargo entries."}
                </span>
              </div>
              <Button
                disabled={!canCorrectPricing || extraCharges.length >= 50}
                onClick={() =>
                  setExtraCharges((current) => [...current, newExtraCharge()])
                }
              >
                <Plus size={15} />
                Add charge
              </Button>
            </div>
            {extraCharges.length ? (
              <div className="shipment-extra-charge-list">
                {extraCharges.map((charge, index) => {
                  const saved = shipment.extraCharges?.find(
                    (item) => item.id === charge.id,
                  );
                  const rowChanged =
                    !saved ||
                    saved.description !== charge.description ||
                    saved.quantity !== Math.trunc(Number(charge.quantity)) ||
                    saved.unitPrice !== Number(charge.unitPrice) ||
                    (saved.discountAmount ?? 0) !==
                      (Number(charge.discountAmount) || 0);
                  return (
                    <div
                      className={`shipment-extra-charge-row ${rowChanged ? "shipment-entry-changed" : ""}`}
                      key={charge.id}
                    >
                      <span>{index + 1}</span>
                      <label>
                        <small>Charge name</small>
                        <input
                          aria-label={`Extra charge ${index + 1} description`}
                          className="field-input"
                          value={charge.description}
                          onChange={(event) =>
                            updateExtraCharge(
                              charge.id,
                              "description",
                              event.target.value,
                            )
                          }
                          disabled={!canCorrectPricing}
                        />
                      </label>
                      <label>
                        <small>Quantity</small>
                        <input
                          aria-label={`Extra charge ${index + 1} quantity`}
                          className="field-input"
                          type="number"
                          min="1"
                          step="1"
                          value={charge.quantity}
                          onChange={(event) =>
                            updateExtraCharge(
                              charge.id,
                              "quantity",
                              event.target.value,
                            )
                          }
                          disabled={!canCorrectPricing}
                        />
                      </label>
                      <label>
                        <small>Unit price · {shipment.currency}</small>
                        <input
                          aria-label={`Extra charge ${index + 1} unit price`}
                          className="field-input"
                          type="number"
                          min=".01"
                          step=".01"
                          value={charge.unitPrice}
                          onChange={(event) =>
                            updateExtraCharge(
                              charge.id,
                              "unitPrice",
                              event.target.value,
                            )
                          }
                          disabled={!canCorrectPricing}
                        />
                      </label>
                      <label>
                        <small>Discount · {shipment.currency}</small>
                        <input
                          aria-label={`Extra charge ${index + 1} discount`}
                          className="field-input"
                          type="number"
                          min="0"
                          max={shipmentLineGross(
                            Number(charge.quantity) || 0,
                            Number(charge.unitPrice) || 0,
                          )}
                          step=".01"
                          value={charge.discountAmount}
                          onChange={(event) =>
                            updateExtraCharge(
                              charge.id,
                              "discountAmount",
                              event.target.value,
                            )
                          }
                          disabled={!canCorrectPricing}
                        />
                      </label>
                      <output aria-label={`Extra charge ${index + 1} total`}>
                        {money(
                          shipmentLineNet(
                            Number(charge.quantity) || 0,
                            Number(charge.unitPrice) || 0,
                            Number(charge.discountAmount) || 0,
                          ),
                          shipment.currency,
                        )}
                      </output>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove extra charge ${index + 1}`}
                        disabled={!canCorrectPricing}
                        onClick={() =>
                          setExtraCharges((current) =>
                            current.filter((item) => item.id !== charge.id),
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="shipment-extra-charge-empty">
                No manual extra charge was saved for this shipment.
              </p>
            )}
          </div>

          <div className="shipment-edit-charge-summary">
            <div>
              <span>Rows before discounts</span>
              <strong>
                {money(enteredRowsGross + enteredExtraGross, shipment.currency)}
              </strong>
              <small>Every package, item and charge row</small>
            </div>
            <div>
              <span>Item discounts</span>
              <strong>{money(enteredItemDiscount, shipment.currency)}</strong>
              <small>The discounts entered on individual rows</small>
            </div>
            <div>
              <span>Final discount</span>
              <input
                aria-label="Final shipment discount"
                className="field-input"
                type="number"
                min="0"
                step=".01"
                value={discountAmount}
                onChange={(event) => setDiscountAmount(event.target.value)}
                disabled={!canCorrectPricing}
              />
              <small>Deducted once after all row discounts</small>
            </div>
            <div className="shipment-edit-charge-summary-total">
              <span>Entered subtotal</span>
              <strong>
                {money(enteredSubtotalAfterDiscount, shipment.currency)}
              </strong>
              <small>
                {isAirShipment
                  ? "Managed Air fees are checked on save"
                  : "Sea cargo and packaging charges are checked on save"}
              </small>
            </div>
          </div>
          {pricingChanged && canCorrectPricing && (
            <div className="shipment-pricing-change-note">
              <CircleAlert size={16} />
              <span>
                The {isAirShipment ? "package or charge" : "Sea box or item"}{" "}
                entries changed. Saving replaces the invoice rows while
                preserving every receipt, payment and credit in the audit
                history.
              </span>
            </div>
          )}
          <div
            className={`shipment-change-review ${changedSections.length ? "has-changes" : ""}`}
            aria-live="polite"
          >
            <div>
              <strong>Changes in this edit</strong>
              <span>
                {changedSections.length
                  ? `${changedSections.length} section${changedSections.length === 1 ? "" : "s"} changed`
                  : "Nothing has been changed yet"}
              </span>
            </div>
            {changedSections.length > 0 && (
              <div className="shipment-change-chips">
                {changedSections.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            )}
            {pricingChanged && (
              <div className="shipment-correction-totals">
                <span>
                  Current invoice{" "}
                  <strong>{money(shipment.amount, shipment.currency)}</strong>
                </span>
                <span>
                  Corrected estimate{" "}
                  <strong>
                    {money(correctedInvoiceEstimate, shipment.currency)}
                  </strong>
                </span>
                <span>
                  Payments and credits preserved{" "}
                  <strong>
                    {money(preservedSettlement, shipment.currency)}
                  </strong>
                </span>
                <span>
                  {correctedOverpaymentEstimate > 0
                    ? "Overpayment after correction"
                    : "Estimated balance"}{" "}
                  <strong>
                    {money(
                      correctedOverpaymentEstimate > 0
                        ? correctedOverpaymentEstimate
                        : correctedBalanceEstimate,
                      shipment.currency,
                    )}
                  </strong>
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="form-section mt-4">
          <h3 className="shipment-form-title">Manifest assignment</h3>
          <p className="shipment-form-help">
            Choose a matching {shipmentMode(shipment)} manifest, move this
            shipment to another one, or remove it for later assignment.
          </p>
          <div className="form-grid mt-4">
            <div className="form-grid-full">
              <label className="field-label" htmlFor="edit-shipment-manifest">
                Manifest
              </label>
              <AppSelect
                id="edit-shipment-manifest"
                className="field-select"
                value={manifestId}
                onChange={(event) => setManifestId(event.target.value)}
              >
                <option value="">Not attached yet</option>
                {compatibleManifests.map((manifest) => (
                  <option value={manifest.id} key={manifest.id}>
                    {manifestOptionLabel(manifest)}
                  </option>
                ))}
              </AppSelect>
              <small className="field-help">
                {compatibleManifests.length
                  ? `${compatibleManifests.length} matching manifest${compatibleManifests.length === 1 ? "" : "s"} available.`
                  : "Create a matching manifest first, then return to attach this shipment."}
              </small>
            </div>
            <div className="form-grid-full">
              <label className="field-label" htmlFor="edit-shipment-reason">
                Reason for this change <RequiredMark />
              </label>
              <textarea
                id="edit-shipment-reason"
                className="field-textarea"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="At least 8 characters for the activity log"
              />
            </div>
          </div>
          {missing.length > 0 ? (
            <div className="shipment-validation-panel mt-4" role="status">
              <CircleAlert size={18} />
              <div>
                <strong>Complete these before saving</strong>
                <ul>
                  {missing.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="shipment-validation-ready mt-4" role="status">
              <CheckCircle2 size={18} />
              <div>
                <strong>Ready for the final check</strong>
                <span>
                  {selectedManifest
                    ? `This shipment will be attached to ${selectedManifest.manifestNumber}.`
                    : "This shipment will stay available for a future manifest."}
                </span>
              </div>
            </div>
          )}
        </div>
      </Drawer>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={save}
        title={
          protectedShipment
            ? "Confirm this protected shipment edit?"
            : invoiceEditMode
            ? "Save these invoice and shipment changes?"
            : "Save these shipment changes?"
        }
        description={protectedShipment ? "This shipment has already departed. Only an authorised correction can change its business details; its official journey history remains intact." : "The invoice due date, payment method and customer-facing shipment details will be updated together. A changed manifest selection will move or remove this shipment from its current manifest."}
        impact={`${shipment.id} · ${changedSections.join(", ")} · ${pricingChanged ? `${money(shipment.amount, shipment.currency)} → approximately ${money(correctedInvoiceEstimate, shipment.currency)} · ` : ""}${money(preservedSettlement, shipment.currency)} in payments/credits preserved · ${reason}`}
        phrase={protectedShipment ? "CONFIRM EDIT" : "UPDATE"}
        confirmLabel={
          invoiceEditMode ? "Save invoice changes" : "Save shipment"
        }
      />
      <ConfirmDialog
        open={paymentConfirm}
        onClose={() => setPaymentConfirm(false)}
        onConfirm={savePayment}
        title="Record this invoice payment?"
        description={`This creates the next numbered receipt for ${paymentInvoiceId} and updates its paid amount and outstanding balance.`}
        impact={`${money(paymentDraft.amount, shipment.currency)} via ${receiptMethod} · balance ${money(paymentBalance, shipment.currency)} → ${money(paymentDraft.remaining, shipment.currency)} · ${paymentReference.trim() || "secure system reference"}`}
        phrase="RECEIVE"
        confirmLabel={paymentBusy ? "Recording payment…" : "Record payment"}
      />
    </>
  );
}

function NewShipmentDrawer({
  open,
  onClose,
  sourceQuotation,
}: {
  open: boolean;
  onClose: () => void;
  sourceQuotation?: Quotation | null;
}) {
  const {
    customers,
    invoices,
    manifests,
    nextInvoiceId,
    createCustomerShipment,
    servicePriceItems,
    serviceRoutes,
  } = useOperations();
  const { notify, branch: workingBranch } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const sourceCustomer = customers.find(
    (item) => item.id === sourceQuotation?.customerId,
  );
  const sourceServiceRoute = serviceRoutes.find(
    (item) =>
      item.id === sourceQuotation?.serviceRouteId ||
      item.label.trim().toLowerCase() ===
        sourceQuotation?.route.trim().toLowerCase() ||
      serviceRouteCountryLabel(item).toLowerCase() ===
        sourceQuotation?.route.trim().toLowerCase(),
  );
  const sourceMode: ShipmentMode | "" =
    sourceQuotation?.mode ??
    sourceServiceRoute?.mode ??
    (sourceQuotation?.route.toLowerCase().includes("sea")
      ? "Sea"
      : sourceQuotation?.route.toLowerCase().includes("air")
        ? "Air"
        : "");
  const sourceRoutePrices = servicePriceItems
    .filter(
      (item) =>
        item.status === "Active" &&
        item.isPublic !== false &&
        (!sourceMode || item.method === sourceMode) &&
        (item.serviceRouteId === sourceServiceRoute?.id ||
          item.route === sourceServiceRoute?.label),
    )
    .sort(
      (first, second) => (first.displayOrder ?? 0) - (second.displayOrder ?? 0),
    );
  const quotationPrefill = quotationShipmentPrefill(
    sourceQuotation && sourceMode
      ? { ...sourceQuotation, mode: sourceMode }
      : sourceQuotation,
    sourceRoutePrices,
  );
  const sourceServiceCode =
    sourceRoutePrices[0]?.serviceCode?.trim() ||
    sourceRoutePrices[0]?.code ||
    sourceServiceRoute?.id ||
    "";
  const [customerId, setCustomerId] = useState(sourceCustomer?.id ?? "");
  const [customerName, setCustomerName] = useState(
    sourceCustomer?.name ?? sourceQuotation?.customerName ?? "",
  );
  const [customerPhone, setCustomerPhone] = useState(
    sourceCustomer?.phone ?? "",
  );
  const [customerEmail, setCustomerEmail] = useState(
    sourceCustomer?.email ?? "",
  );
  const [referralAnswer, setReferralAnswer] = useState<ReferralAnswer>("");
  const [referredByClientId, setReferredByClientId] = useState("");
  const [serverNameSuggestions, setServerNameSuggestions] = useState<
    CustomerNameSuggestion[]
  >([]);
  useEffect(() => {
    const query = customerName.trim();
    if (customerId || query.length < 2) {
      setServerNameSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void apiClient
        .request<ClientSearchApiPage>(
          `/api/clients?search=${encodeURIComponent(query)}&page=1&pageSize=8&includeTotal=false`,
          { signal: controller.signal },
        )
        .then((page) => {
          setServerNameSuggestions(
            page.items.map((customer) => ({
              id: customer.id,
              clientNumber: customer.clientNumber ?? undefined,
              name: customer.name,
              initials: customer.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
                .toUpperCase(),
              email: customer.email ?? "",
              phone: customer.phone,
            })),
          );
        })
        .catch((error: unknown) => {
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            setServerNameSuggestions([]);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [customerId, customerName]);
  const [receiverName, setReceiverName] = useState("");
  const [serverDuplicateReview, setServerDuplicateReview] =
    useState<ClientDuplicateReview | null>(null);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [shipmentMode, setShipmentMode] = useState<ShipmentMode | "">(
    sourceMode,
  );
  const [routeCorridorKey, setRouteCorridorKey] = useState(
    sourceServiceRoute ? serviceRouteBookingKey(sourceServiceRoute) : "",
  );
  const [serviceRouteId, setServiceRouteId] = useState(
    sourceServiceRoute?.id ?? "",
  );
  const [destinationCountry, setDestinationCountry] = useState(
    sourceQuotation?.destinationCountry ??
      sourceServiceRoute?.destinationCountry ??
      "",
  );
  const [pricingMethod, setPricingMethod] = useState<ShipmentPricingMethod>(
    sourceMode === "Sea" ? "Box sizes and items" : "Weight",
  );
  const [contents, setContents] = useState(sourceQuotation?.contents ?? "");
  const [goodsType, setGoodsType] = useState<
    "Fragile" | "Non-fragile" | "Mixed"
  >(sourceQuotation?.goodsType ?? "Non-fragile");
  const [airPackages, setAirPackages] = useState<AirPackageDraft[]>(() =>
    quotationPrefill.airPackages.length
      ? quotationPrefill.airPackages
      : [newAirPackage(1)],
  );
  const [seaEntries, setSeaEntries] = useState<SeaEntryDraft[]>(() =>
    quotationPrefill.seaEntries.length
      ? quotationPrefill.seaEntries
      : [newSeaEntry()],
  );
  const [extraCharges, setExtraCharges] = useState<ExtraChargeDraft[]>(
    () => quotationPrefill.extraCharges,
  );
  const [catalogueAppliedPrices, setCatalogueAppliedPrices] = useState<
    Record<string, string>
  >(() => quotationPrefill.catalogueAppliedPrices);
  const [catalogueDiscounts, setCatalogueDiscounts] = useState<
    Record<string, string>
  >(() => quotationPrefill.catalogueDiscounts);
  const [appliedPriceReason, setAppliedPriceReason] = useState(
    quotationPrefill.hasAppliedPrice && sourceQuotation
      ? `Accepted quotation ${sourceQuotation.id}`
      : "",
  );
  const [catalogueQuantities, setCatalogueQuantities] = useState<
    Record<string, string>
  >(() => quotationPrefill.catalogueQuantities);
  const [estimate, setEstimate] = useState<ManagedShippingEstimate | null>(
    () =>
      sourceQuotation && sourceServiceCode
        ? {
            serviceCode: sourceServiceCode,
            currency: sourceQuotation.currency,
            actualWeightKg:
              quotationPrefill.billableUnit === "kg"
                ? quotationPrefill.billableQuantity
                : 0,
            billableQuantity: quotationPrefill.billableQuantity,
            billableUnit: quotationPrefill.billableUnit,
            estimatedTotal: quotationPrefill.subtotalAfterItemDiscounts,
            lines: quotationPrefill.estimateLines,
          }
        : null,
  );
  const [estimateError, setEstimateError] = useState("");
  const [estimating, setEstimating] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(
    String(sourceQuotation?.discountAmount ?? ""),
  );
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("Bank transfer");
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [invoiceDueDate, setInvoiceDueDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [handoverMethod, setHandoverMethod] = useState<"Pickup" | "Delivery">(
    "Pickup",
  );
  const [city, setCity] = useState(
    suggestedDestinationState(sourceServiceRoute?.destinationCity ?? ""),
  );
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [onwardCarrierName, setOnwardCarrierName] = useState("");
  const [onwardTrackingReference, setOnwardTrackingReference] = useState("");
  const [manifestId, setManifestId] = useState("");
  const [createdNumber, setCreatedNumber] = useState("");
  const [saving, setSaving] = useState(false);

  const invoiceNumber = nextInvoiceId;
  const assignedBranch = profileBranchId(user?.branch);
  const originBranchId =
    sourceServiceRoute?.origin ??
    (sourceQuotation ? profileBranchId(sourceQuotation.branch) : null) ??
    (workingBranch !== "all" ? workingBranch : assignedBranch);
  const originHub = originBranchId ? branchHubs[originBranchId] : null;
  const routeCorridors = useMemo(() => {
    if (!originHub || !shipmentMode) return [];
    return groupServiceRoutesByCountry(
      serviceRoutes.filter(
        (item) => item.origin === originBranchId && item.mode === shipmentMode,
      ),
    );
  }, [originBranchId, originHub, serviceRoutes, shipmentMode]);
  const selectedCorridor = routeCorridors.find(
    (item) => item.key === routeCorridorKey,
  );
  const availableRoutes = useMemo<ManagedShippingService[]>(() => {
    if (!originHub || !shipmentMode) return [];
    const routeOptions = serviceRoutes.filter(
      (item) => item.origin === originBranchId && item.mode === shipmentMode,
    );
    return routeOptions
      .map((routeOption) => {
        const items = servicePriceItems
          .filter(
            (item) =>
              item.status === "Active" &&
              item.isPublic !== false &&
              item.method === shipmentMode &&
              (item.branch === originHub.branch ||
                item.branch === "All branches") &&
              servicePriceMatchesRoute(item, routeOption),
          )
          .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
        const first = items[0];
        return {
          id: routeOption.id,
          code: first?.serviceCode?.trim() || first?.code || routeOption.id,
          area: serviceRouteCountryLabel(routeOption),
          zone:
            first?.destinationZone ||
            routeOption.destinationCity ||
            routeOption.destinationCountry,
          countries: [
            ...new Set(
              items.flatMap((item) =>
                (item.destinationCountryCodes || "")
                  .split(",")
                  .map((value) => value.trim().toUpperCase())
                  .filter(Boolean),
              ),
            ),
          ].length
            ? [
                ...new Set(
                  items.flatMap((item) =>
                    (item.destinationCountryCodes || "")
                      .split(",")
                      .map((value) => value.trim().toUpperCase())
                      .filter(Boolean),
                  ),
                ),
              ]
            : [routeOption.destinationCountry],
          currency: first?.currency ?? routeOption.currency,
          schedule: first?.schedule,
          deliveryTime: first?.deliveryTime ?? routeOption.timing,
          items,
        };
      })
      .sort((a, b) => a.area.localeCompare(b.area));
  }, [
    originBranchId,
    originHub,
    servicePriceItems,
    serviceRoutes,
    shipmentMode,
  ]);
  const locationServices = availableRoutes.filter((item) =>
    selectedCorridor?.routes.some((route) => route.id === item.id),
  );
  const selectedServiceRoute = locationServices.find(
    (item) => item.id === serviceRouteId,
  );
  const selectedServiceRouteOption = serviceRoutes.find(
    (item) => item.id === serviceRouteId,
  );
  const operationalDestination = countryCodeFromText(
    selectedServiceRouteOption?.manifestDestinationUsesFinalCountry
      ? destinationCountry
      : (selectedServiceRouteOption?.manifestDestinationCountry ??
          selectedServiceRouteOption?.destinationCountry ??
          ""),
  );
  const onwardDelivery = Boolean(
    destinationCountry &&
      operationalDestination &&
      countryCodeFromText(destinationCountry) !== operationalDestination,
  );
  useEffect(() => {
    if (onwardDelivery) {
      setHandoverMethod("Delivery");
      setOnwardCarrierName((current) => current || "DHL");
    }
  }, [onwardDelivery]);
  const compatibleCreateManifests = useMemo(() => {
    if (!shipmentMode || !originHub || !serviceRouteId) return [];
    const originCountry = countryCodeFromText(originHub.country);
    const destination = countryCodeFromText(
      selectedServiceRouteOption?.manifestDestinationUsesFinalCountry
        ? destinationCountry
        : (selectedServiceRouteOption?.manifestDestinationCountry ??
            selectedServiceRouteOption?.destinationCountry ??
            selectedServiceRoute?.countries[0] ??
            selectedServiceRoute?.zone),
    );
    return manifests
      .filter((manifest) => {
        if (manifest.mode !== shipmentMode) return false;
        return (
          countryCodeFromText(manifest.portOfLoading) === originCountry &&
          countryCodeFromText(manifest.portOfDischarge) === destination
        );
      })
      .sort(
        (first, second) =>
          second.manifestDate.localeCompare(first.manifestDate) ||
          second.createdAt.localeCompare(first.createdAt),
      );
  }, [
    destinationCountry,
    manifests,
    originHub,
    selectedServiceRoute,
    selectedServiceRouteOption,
    serviceRouteId,
    shipmentMode,
  ]);
  const selectedCatalogueItems =
    selectedServiceRoute?.items.filter(
      (item) => item.group?.toLowerCase() !== "base rate",
    ) ?? [];
  const baseCatalogueItems =
    selectedServiceRoute?.items.filter(
      (item) => item.group?.toLowerCase() === "base rate",
    ) ?? [];
  const needsKilograms =
    shipmentMode === "Air" &&
    baseCatalogueItems.some((item) => item.unit.toLowerCase() === "kg");
  const selectedCatalogueEntries = selectedCatalogueItems
    .map((item) => ({
      item,
      quantity: Number(catalogueQuantities[item.id]) || 0,
    }))
    .filter((entry) => entry.quantity > 0);
  const catalogueDiscountsValid = selectedCatalogueEntries.every(
    ({ item, quantity }) => {
      const unitPrice = Number(catalogueAppliedPrices[item.id]) || item.price;
      return shipmentLineDiscountIsValid(
        quantity,
        unitPrice,
        Number(catalogueDiscounts[item.id]) || 0,
      );
    },
  );
  const availableAdditionalCatalogueItems = selectedCatalogueItems.filter(
    (item) => shipmentMode !== "Sea" || catalogueSeaSize(item) === null,
  );
  const normalizedExtraCharges = extraCharges.map((item) => ({
    ...item,
    description: item.description.trim(),
    quantity: Math.max(0, Math.trunc(Number(item.quantity) || 0)),
    unitPrice: Number(item.unitPrice) || 0,
    discountAmount: Number(item.discountAmount) || 0,
  }));
  const extraChargesValid = normalizedExtraCharges.every(
    (item) =>
      item.description.length >= 2 &&
      item.description.length <= 120 &&
      item.quantity > 0 &&
      item.unitPrice > 0 &&
      item.discountAmount >= 0 &&
      item.discountAmount <= item.quantity * item.unitPrice,
  );
  const selectedSeaEntries = seaEntries.map((entry) => ({
    ...entry,
    quantity: Math.max(0, Math.trunc(Number(entry.quantity) || 0)),
    amount: Number(entry.amount) || 0,
    discountAmount: Number(entry.discountAmount) || 0,
  }));
  const seaEntriesValid =
    shipmentMode !== "Sea" ||
    (selectedSeaEntries.length > 0 &&
      selectedSeaEntries.every(
        (entry) =>
          entry.quantity > 0 &&
          entry.amount > 0 &&
          seaEntryDescriptionValid(entry),
      ));
  const seaDiscountsValid = selectedSeaEntries.every(
    (entry) =>
      entry.discountAmount >= 0 &&
      entry.discountAmount <= entry.quantity * entry.amount,
  );
  const hasPricedSelection =
    shipmentMode === "Sea"
      ? seaEntriesValid
      : baseCatalogueItems.length > 0 || selectedCatalogueEntries.length > 0;
  const calculatedAirPackages = airPackages.map(airPackageWeight);
  const actualWeightNumber =
    shipmentMode === "Air"
      ? calculatedAirPackages.reduce(
          (sum, item) => sum + item.actualWeightKg,
          0,
        )
      : 0;
  const costWeightNumber =
    shipmentMode === "Air"
      ? calculatedAirPackages.reduce(
          (sum, item) => sum + item.chargeableWeightKg,
          0,
        )
      : 0;
  const packageCount =
    shipmentMode === "Air"
      ? calculatedAirPackages.reduce((sum, item) => sum + item.quantity, 0)
      : selectedSeaEntries.reduce((sum, item) => sum + item.quantity, 0);
  const derivedDescription =
    shipmentMode === "Air"
      ? calculatedAirPackages
          .map(
            (item) => `${item.quantity} × ${item.description.trim() || "Box"}`,
          )
          .join(", ")
      : selectedSeaEntries
          .map((item) =>
            seaCargoEntrySummary(item.size, item.quantity, item.description),
          )
          .join(", ");
  const averageWeightNumber =
    actualWeightNumber > 0 && packageCount > 0
      ? actualWeightNumber / packageCount
      : 0;
  const airPackagesValid =
    shipmentMode !== "Air" ||
    !needsKilograms ||
    (airPackages.length > 0 &&
      calculatedAirPackages.every(
        (item) =>
          item.quantity > 0 &&
          item.actualWeightKg > 0 &&
          item.lengthCm > 0 &&
          item.widthCm > 0 &&
          item.heightCm > 0 &&
          item.chargeableWeightKg > 0,
      ));
  const airWeightValid =
    !needsKilograms ||
    (airPackagesValid &&
      costWeightNumber > 0 &&
      costWeightNumber >= actualWeightNumber);
  const airDiscountsValid = calculatedAirPackages.every(
    (item) => item.discountAmount >= 0,
  );
  const hasAppliedPrice =
    shipmentMode === "Air" &&
    Object.values(catalogueAppliedPrices).some((value) => value.trim());
  const appliedPriceValid =
    !hasAppliedPrice ||
    (appliedPriceReason.trim().length >= 8 &&
      Object.values(catalogueAppliedPrices).every(
        (value) => !value.trim() || Number(value) > 0,
      ) &&
      seaEntriesValid &&
      seaDiscountsValid);
  const currency = originHub?.currency ?? "GBP";
  const selected = customers.find((item) => item.id === customerId);
  const matches =
    customerId || serverDuplicateReview
      ? []
      : findClientMatches(
          { name: customerName, phone: customerPhone, email: customerEmail },
          customers,
          invoices,
        )
          .filter((match) =>
            match.exactFields.some(
              (field) => field === "phone" || field === "email",
            ),
          )
          .slice(0, 4);
  const normalisedCustomerQuery = normaliseName(customerName);
  const customerQueryTokens = normalisedCustomerQuery
    .split(" ")
    .filter(Boolean);
  const localNameSuggestions: CustomerNameSuggestion[] =
    customerId || serverDuplicateReview || normalisedCustomerQuery.length < 2
      ? []
      : customers
          .filter((customer) => {
            const savedName = normaliseName(customer.name);
            const savedTokens = savedName.split(" ").filter(Boolean);
            return (
              savedName.includes(normalisedCustomerQuery) ||
              customerQueryTokens.every((queryToken) =>
                savedTokens.some((savedToken) =>
                  savedToken.startsWith(queryToken),
                ),
              )
            );
          })
          .slice(0, 5)
          .map((customer) => ({
            id: customer.id,
            clientNumber: customer.clientNumber,
            name: customer.name,
            initials: customer.initials,
            email: customer.email,
            phone: customer.phone,
          }));
  const nameSuggestions = [...localNameSuggestions, ...serverNameSuggestions]
    .filter(
      (customer, index, suggestions) =>
        suggestions.findIndex((candidate) => candidate.id === customer.id) ===
        index,
    )
    .slice(0, 5);
  const serverContactMatches =
    serverDuplicateReview?.matches.filter(
      (match) =>
        match.isExact &&
        match.matchingFields.some(
          (field) => field === "Phone" || field === "Email",
        ),
    ) ?? [];
  const visibleServerDuplicateReview =
    serverDuplicateReview && serverContactMatches.length > 0
      ? {
          ...serverDuplicateReview,
          hasExactConflict: true,
          matches: serverContactMatches,
        }
      : null;
  const hasExactMatch =
    Boolean(visibleServerDuplicateReview) || matches.length > 0;
  const requestedDiscount = Number(discountAmount) || 0;
  const subtotalAfterItemDiscounts = estimate?.estimatedTotal ?? 0;
  const itemDiscountTotal =
    estimate?.lines.reduce(
      (sum, line) => sum + (line.discountAmount ?? 0),
      0,
    ) ?? 0;
  const grossBeforeItemDiscounts =
    subtotalAfterItemDiscounts + itemDiscountTotal;
  const discountValid =
    requestedDiscount >= 0 &&
    (!estimate || requestedDiscount < subtotalAfterItemDiscounts);
  const total = Math.max(0, subtotalAfterItemDiscounts - requestedDiscount);
  const amountPaidNumber = Number(amountPaid) || 0;
  const paymentValid = amountPaidNumber >= 0 && amountPaidNumber <= total;
  const customerEmailValid =
    !customerEmail.trim() ||
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim());
  const customerDetailsValid = Boolean(
    customerName.trim() &&
      customerPhone.trim().length >= 7 &&
      customerEmailValid,
  );
  const newCustomerAllowed =
    !customerId &&
    customerDetailsValid &&
    referralSelectionComplete(referralAnswer, referredByClientId) &&
    !hasExactMatch;
  const receiverValid = Boolean(receiverName.trim() || customerName.trim());
  const pricingValid = Boolean(
    selectedServiceRoute &&
      hasPricedSelection &&
      airWeightValid &&
      airDiscountsValid &&
      seaDiscountsValid &&
      catalogueDiscountsValid &&
      appliedPriceValid &&
      estimate &&
      estimate.serviceCode === selectedServiceRoute.code &&
      discountValid &&
      total > 0,
  );
  const missingRequirements = [
    ...(customerId || newCustomerAllowed
      ? []
      : [
          hasExactMatch
            ? "Resolve the exact customer information clash"
            : !customerEmailValid
              ? "Enter a valid customer email or leave it empty"
              : "Add a valid customer name and phone number",
        ]),
    ...(!customerId && !referralSelectionComplete(referralAnswer, referredByClientId)
      ? ["Answer the referral question and select the referrer when applicable"]
      : []),
    ...(receiverValid ? [] : ["Add the receiver name"]),
    ...(originHub ? [] : ["Choose a working hub in the top branch menu"]),
    ...(shipmentMode ? [] : ["Choose Air or Sea"]),
    ...(shipmentMode && !selectedCorridor
      ? ["Choose the destination country route"]
      : []),
    ...(selectedCorridor && !selectedServiceRoute
      ? ["Choose the destination hub or area"]
      : []),
    ...(destinationCountry.trim()
      ? []
      : shipmentMode
        ? ["Choose the destination country"]
        : []),
    ...(packageCount > 0 ? [] : ["Enter the number of pieces"]),
    ...(!airWeightValid
      ? [
          costWeightNumber <= 0
            ? "Enter the charged / cost kilograms"
            : "Cost weight cannot be below actual weight",
        ]
      : []),
    ...(!appliedPriceValid
      ? [
          "Enter positive approved item prices and an approval reason of at least 8 characters",
        ]
      : []),
    ...(!extraChargesValid
      ? [
          "Complete every additional charge with a name, quantity and positive price",
        ]
      : []),
    ...(!airDiscountsValid || !seaDiscountsValid || !catalogueDiscountsValid
      ? ["Keep every item discount between zero and that row amount"]
      : []),
    ...(pricingValid
      ? []
      : selectedServiceRoute
        ? !hasPricedSelection
          ? [
              shipmentMode === "Air"
                ? "Add an active kilogram price to this route"
                : "Add at least one Sea size or item with quantity and amount",
            ]
          : !discountValid
            ? ["Keep the discount below the calculated shipment price"]
            : ["Calculate the managed service price"]
        : []),
    ...(city.trim()
      ? []
      : shipmentMode
        ? ["Add the destination state or province"]
        : []),
    ...(handoverMethod === "Delivery" && !deliveryAddress.trim()
      ? ["Add the final delivery address"]
      : []),
    ...(onwardDelivery && !onwardCarrierName.trim()
      ? ["Choose or enter the onward delivery provider"]
      : []),
    ...(paymentValid
      ? []
      : ["Keep the initial payment between zero and the invoice total"]),
    ...(invoiceDueDate ? [] : ["Choose the invoice due date"]),
  ];
  const valid = missingRequirements.length === 0;

  const reset = () => {
    setCustomerId("");
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setReceiverName("");
    setServerDuplicateReview(null);
    setValidationAttempted(false);
    setShipmentMode("");
    setRouteCorridorKey("");
    setServiceRouteId("");
    setDestinationCountry("");
    setPricingMethod("Weight");
    setContents("");
    setGoodsType("Non-fragile");
    setAirPackages([newAirPackage(1)]);
    setSeaEntries([newSeaEntry()]);
    setExtraCharges([]);
    setCatalogueAppliedPrices({});
    setCatalogueDiscounts({});
    setAppliedPriceReason("");
    setCatalogueQuantities({});
    setEstimate(null);
    setEstimateError("");
    setEstimating(false);
    setDiscountAmount("");
    setPaymentMethod("Bank transfer");
    setAmountPaid("");
    setPaymentReference("");
    setInvoiceDueDate(new Date().toISOString().slice(0, 10));
    setHandoverMethod("Pickup");
    setCity("");
    setDeliveryAddress("");
    setDeliveryCity("");
    setOnwardCarrierName("");
    setOnwardTrackingReference("");
    setManifestId("");
    setCreatedNumber("");
  };
  const close = () => {
    reset();
    onClose();
  };
  const chooseShipmentMode = (mode: ShipmentMode) => {
    setShipmentMode(mode);
    setRouteCorridorKey("");
    setServiceRouteId("");
    setDestinationCountry("");
    setCity("");
    setDeliveryAddress("");
    setDeliveryCity("");
    setOnwardCarrierName("");
    setOnwardTrackingReference("");
    setPricingMethod(mode === "Air" ? "Weight" : "Box sizes and items");
    setCatalogueQuantities({});
    setCatalogueAppliedPrices({});
    setCatalogueDiscounts({});
    setAppliedPriceReason("");
    setSeaEntries([newSeaEntry()]);
    setExtraCharges([]);
    setEstimate(null);
    setEstimateError("");
    setManifestId("");
  };
  const chooseCountryRoute = (key: string) => {
    setRouteCorridorKey(key);
    setServiceRouteId("");
    setDestinationCountry("");
    setCity("");
    setDeliveryAddress("");
    setDeliveryCity("");
    setOnwardCarrierName("");
    setOnwardTrackingReference("");
    setCatalogueQuantities({});
    setCatalogueAppliedPrices({});
    setCatalogueDiscounts({});
    setAppliedPriceReason("");
    setExtraCharges([]);
    setEstimate(null);
    setEstimateError("");
    setManifestId("");
  };
  const chooseServiceRoute = (id: string) => {
    setServiceRouteId(id);
    const route = availableRoutes.find((item) => item.id === id);
    if (!route) return;
    setDestinationCountry(
      route.countries.length === 1 ? route.countries[0] : "",
    );
    setCity(suggestedDestinationState(destinationAreaLabel(route)));
    setDeliveryAddress("");
    setDeliveryCity("");
    setOnwardCarrierName("");
    setOnwardTrackingReference("");
    setPricingMethod(shipmentMode === "Air" ? "Weight" : "Box sizes and items");
    if (shipmentMode === "Sea") {
      const entry = newSeaEntry();
      const catalogue = route.items.find(
        (item) => catalogueSeaSize(item) === entry.size,
      );
      setSeaEntries([
        {
          ...entry,
          amount: catalogue ? String(catalogue.price) : "",
          cataloguePriceId: catalogue?.id,
        },
      ]);
    }
    setCatalogueQuantities({});
    setCatalogueAppliedPrices({});
    setCatalogueDiscounts({});
    setAppliedPriceReason("");
    setExtraCharges([]);
    setEstimate(null);
    setEstimateError("");
    setManifestId("");
  };
  const invalidateEstimate = () => {
    setEstimate(null);
    setEstimateError("");
  };
  const updateAirPackage = (
    id: string,
    field: keyof Omit<AirPackageDraft, "id">,
    value: string,
  ) => {
    setAirPackages((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
    invalidateEstimate();
  };
  const addAirPackage = () => {
    setAirPackages((current) =>
      current.length >= 100
        ? current
        : [...current, newAirPackage(current.length + 1)],
    );
    invalidateEstimate();
  };
  const removeAirPackage = (id: string) => {
    setAirPackages((current) =>
      current.length === 1 ? current : current.filter((item) => item.id !== id),
    );
    invalidateEstimate();
  };
  const updateSeaEntry = (
    id: string,
    field: "size" | "quantity" | "amount" | "description" | "discountAmount",
    value: string,
  ) => {
    setSeaEntries((current) =>
      current.map((entry) => {
        if (entry.id !== id) return entry;
        if (field !== "size") return { ...entry, [field]: value };
        const size = value as SeaCargoSize;
        const catalogue = selectedCatalogueItems.find(
          (item) => catalogueSeaSize(item) === size,
        );
        return {
          ...entry,
          size,
          amount: catalogue ? String(catalogue.price) : "",
          cataloguePriceId: catalogue?.id,
        };
      }),
    );
    invalidateEstimate();
  };
  const addSeaEntry = () => {
    setSeaEntries((current) =>
      current.length >= 100 ? current : [...current, newSeaEntry()],
    );
    invalidateEstimate();
  };
  const removeSeaEntry = (id: string) => {
    setSeaEntries((current) =>
      current.length === 1
        ? current
        : current.filter((entry) => entry.id !== id),
    );
    invalidateEstimate();
  };
  const updateExtraCharge = (
    id: string,
    field: "description" | "quantity" | "unitPrice" | "discountAmount",
    value: string,
  ) => {
    setExtraCharges((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
    invalidateEstimate();
  };
  const addExtraCharge = () => {
    setExtraCharges((current) => [...current, newExtraCharge()]);
    invalidateEstimate();
  };
  const addCatalogueCharge = (catalogueId: string) => {
    const item = availableAdditionalCatalogueItems.find(
      (entry) => entry.id === catalogueId,
    );
    if (!item) return;
    if (shipmentMode === "Air") {
      setCatalogueQuantities((current) => ({
        ...current,
        [item.id]: current[item.id] || "1",
      }));
    } else {
      setExtraCharges((current) => [
        ...current,
        newExtraCharge(item.name, String(item.price)),
      ]);
    }
    invalidateEstimate();
  };
  const removeExtraCharge = (id: string) => {
    setExtraCharges((current) => current.filter((item) => item.id !== id));
    invalidateEstimate();
  };
  const calculateManagedPrice = async () => {
    if (!selectedServiceRoute) return;
    setEstimating(true);
    setEstimateError("");
    try {
      const seaCatalogueSelections = selectedSeaEntries.flatMap((entry) => {
        const catalogue = selectedCatalogueItems.find(
          (item) => item.id === entry.cataloguePriceId,
        );
        return catalogue
          ? [{ code: catalogue.code, quantity: entry.quantity }]
          : [];
      });
      const apiSelections =
        shipmentMode === "Sea"
          ? seaCatalogueSelections
          : selectedCatalogueEntries.map(({ item, quantity }) => ({
              code: item.code,
              quantity,
            }));
      const value =
        apiSelections.length > 0 || shipmentMode === "Air"
          ? await apiClient.request<ManagedShippingEstimate>(
              "/api/public/shipping-services/estimate",
              {
                method: "POST",
                body: JSON.stringify({
                  serviceCode: selectedServiceRoute.code,
                  actualWeightKg: costWeightNumber || actualWeightNumber,
                  selections: apiSelections,
                }),
              },
            )
          : {
              serviceCode: selectedServiceRoute.code,
              currency: selectedServiceRoute.currency,
              actualWeightKg: actualWeightNumber,
              billableQuantity: packageCount,
              billableUnit: "items",
              estimatedTotal: 0,
              lines: [],
            };
      if (originHub && value.currency !== originHub.currency) {
        throw new Error(
          `This service is configured in ${value.currency}, but the ${originHub.hub} must invoice in ${originHub.currency}.`,
        );
      }
      const adjustedLines = value.lines.map((line) => {
        const routeItem = selectedServiceRoute.items.find(
          (item) => item.code === line.code,
        );
        const selectedItem = selectedCatalogueEntries.find(
          ({ item }) => item.code === line.code,
        );
        const applied = routeItem
          ? Number(catalogueAppliedPrices[routeItem.id]) || line.unitPrice
          : line.unitPrice;
        const discount = selectedItem
          ? Number(catalogueDiscounts[selectedItem.item.id]) || 0
          : 0;
        if (!shipmentLineDiscountIsValid(line.quantity, applied, discount)) {
          throw new Error(
            `${line.description} discount cannot exceed its row amount.`,
          );
        }
        return {
          ...line,
          unitPrice: applied,
          discountAmount: discount,
          amount: shipmentLineNet(line.quantity, applied, discount),
        };
      });
      const finalLines =
        shipmentMode === "Sea"
          ? selectedSeaEntries.map((entry, index) => ({
              code:
                selectedCatalogueItems.find(
                  (item) => item.id === entry.cataloguePriceId,
                )?.code ?? `SEA-${index + 1}`,
              description:
                entry.description.trim() ||
                (entry.size === "Other"
                  ? "Other Sea cargo"
                  : `${entry.size} box`),
              quantity: entry.quantity,
              unit: entry.size === "Other" ? "item" : "box",
              unitPrice: entry.amount,
              discountAmount: entry.discountAmount,
              amount: shipmentLineNet(
                entry.quantity,
                entry.amount,
                entry.discountAmount,
              ),
            }))
          : (() => {
              if (!needsKilograms || calculatedAirPackages.length === 0)
                return adjustedLines;
              const baseLineIndex = adjustedLines.findIndex(
                (line) =>
                  line.unit.toLowerCase() === "kg" ||
                  baseCatalogueItems.some((item) => item.code === line.code),
              );
              if (baseLineIndex < 0) {
                throw new Error(
                  "The managed Air rate could not be matched to the package rows.",
                );
              }
              const baseLine = adjustedLines[baseLineIndex];
              const packageLines = calculatedAirPackages.map((item, index) => {
                const description = item.description || `Box ${index + 1}`;
                if (
                  !shipmentLineDiscountIsValid(
                    item.chargeableWeightKg,
                    baseLine.unitPrice,
                    item.discountAmount,
                  )
                ) {
                  throw new Error(
                    `${description} discount cannot exceed its row amount.`,
                  );
                }
                return {
                  code: `${baseLine.code}-PACKAGE-${index + 1}`,
                  description: `${description} · ${item.chargeableWeightKg.toLocaleString()} charged kg`,
                  quantity: item.chargeableWeightKg,
                  unit: "kg",
                  unitPrice: baseLine.unitPrice,
                  discountAmount: item.discountAmount,
                  amount: shipmentLineNet(
                    item.chargeableWeightKg,
                    baseLine.unitPrice,
                    item.discountAmount,
                  ),
                };
              });
              const coveredWeight = calculatedAirPackages.reduce(
                (sum, item) => sum + item.chargeableWeightKg,
                0,
              );
              const minimumWeight = Math.max(
                0,
                baseLine.quantity - coveredWeight,
              );
              const minimumLine =
                minimumWeight > 0
                  ? [
                      {
                        code: `${baseLine.code}-MINIMUM`,
                        description: "Minimum Air charge adjustment",
                        quantity: minimumWeight,
                        unit: "kg",
                        unitPrice: baseLine.unitPrice,
                        discountAmount: 0,
                        amount: shipmentLineGross(
                          minimumWeight,
                          baseLine.unitPrice,
                        ),
                      },
                    ]
                  : [];
              return [
                ...packageLines,
                ...minimumLine,
                ...adjustedLines.filter((_, index) => index !== baseLineIndex),
              ];
            })();
      const customChargeLines = normalizedExtraCharges.map((charge, index) => ({
        code: `EXTRA-${index + 1}`,
        description: charge.description,
        quantity: charge.quantity,
        unit: "charge",
        unitPrice: charge.unitPrice,
        discountAmount: charge.discountAmount,
        amount: shipmentLineNet(
          charge.quantity,
          charge.unitPrice,
          charge.discountAmount,
        ),
      }));
      const invoiceLines = [...finalLines, ...customChargeLines];
      setEstimate({
        ...value,
        billableQuantity:
          shipmentMode === "Sea" ? packageCount : value.billableQuantity,
        billableUnit: shipmentMode === "Sea" ? "items" : value.billableUnit,
        estimatedTotal:
          Math.round(
            invoiceLines.reduce((sum, line) => sum + line.amount, 0) * 100,
          ) / 100,
        lines: invoiceLines,
      });
    } catch (error) {
      setEstimate(null);
      setEstimateError(
        error instanceof Error
          ? error.message
          : "The managed price could not be calculated.",
      );
    } finally {
      setEstimating(false);
    }
  };

  const save = async () => {
    if (!valid || !originHub || !shipmentMode || saving) return;
    setSaving(true);
    try {
      const protectedCustomerName = formatPersonName(customerName);
      const protectedReceiverName = formatPersonName(
        receiverName || customerName,
      );
      const protectedDestinationState = city.trim().replace(/\s+/g, " ");
      const protectedDeliveryCity = deliveryCity.trim().replace(/\s+/g, " ");
      const protectedDestinationCountry = destinationCountry
        .trim()
        .replace(/\s+/g, " ");
      const route =
        selectedCorridor?.label ??
        `${originHub.country} → ${countryNameFromCode(protectedDestinationCountry)}`;
      const now = new Date();
      const dateTime = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
        .format(now)
        .replace(",", " ·");
      const shipment: CustomerShipment = {
        id: invoiceNumber,
        clientId: customerId || undefined,
        customer: protectedCustomerName,
        initials:
          selected?.initials ??
          protectedCustomerName
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase(),
        route,
        service: `${shipmentMode} freight`,
        pieces: packageCount,
        weight: estimate
          ? `${estimate.billableQuantity.toLocaleString()} ${estimate.billableUnit}`
          : "Fixed item price",
        amount: total,
        amountPaid: amountPaidNumber,
        paymentStatus:
          amountPaidNumber >= total
            ? "Paid"
            : amountPaidNumber > 0
              ? "Partial"
              : "Unpaid",
        currency,
        status: "New",
        departure: "Not set",
        branch: originHub.branch,
        createdAt: dateTime,
        lastUpdate: "Just now",
        description: derivedDescription || "Shipment entries",
        contents: contents.trim(),
        goodsType,
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim().toLowerCase() || undefined,
        receiver: { name: protectedReceiverName },
        pricingMethod,
        serviceCode: selectedServiceRoute?.code,
        actualWeightKg:
          shipmentMode === "Air" && actualWeightNumber > 0
            ? actualWeightNumber
            : undefined,
        chargeableWeightKg:
          shipmentMode === "Air"
            ? estimate?.billableUnit === "kg"
              ? estimate.billableQuantity
              : costWeightNumber > 0
                ? costWeightNumber
                : undefined
            : undefined,
        airPackages: shipmentMode === "Air" ? calculatedAirPackages : undefined,
        seaEntries:
          shipmentMode === "Sea"
            ? selectedSeaEntries.map((entry) => ({
                id: entry.id,
                size: entry.size,
                quantity: entry.quantity,
                amount: entry.amount,
                description: entry.description.trim() || undefined,
                cataloguePriceId: entry.cataloguePriceId,
                discountAmount: entry.discountAmount,
                chargeType: entry.size === "Other" ? "Item" : "BoxSize",
              }))
            : undefined,
        extraCharges: normalizedExtraCharges.map((item) => ({
          id: item.id,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountAmount: item.discountAmount,
        })),
        catalogueSelections: (shipmentMode === "Air"
          ? selectedCatalogueEntries
          : []
        ).map(({ item, quantity }) => ({
          cataloguePriceId: item.id,
          code: item.code,
          name: item.name,
          unit: item.unit,
          quantity,
          unitPrice: item.price,
          appliedUnitPrice:
            Number(catalogueAppliedPrices[item.id]) > 0
              ? Number(catalogueAppliedPrices[item.id])
              : undefined,
          discountAmount: Number(catalogueDiscounts[item.id]) || 0,
        })),
        appliedPriceReason:
          shipmentMode === "Air" && hasAppliedPrice
            ? appliedPriceReason.trim()
            : undefined,
        appliedBasePrice:
          shipmentMode === "Air"
            ? (() => {
                const baseItem =
                  baseCatalogueItems.find(
                    (item) => item.unit.toLowerCase() === "kg",
                  ) ?? baseCatalogueItems[0];
                const value = baseItem
                  ? Number(catalogueAppliedPrices[baseItem.id])
                  : 0;
                return value > 0 ? value : undefined;
              })()
            : undefined,
        discountAmount:
          Number(discountAmount) > 0 ? Number(discountAmount) : undefined,
        sourceQuotationId: sourceQuotation?.id,
        sourceQuotationApiId: sourceQuotation?.apiId,
        manifestId: manifestId || undefined,
        serviceRouteId: selectedServiceRoute?.id,
        handoverMethod,
        paymentMethod,
        city: `${protectedDestinationState}, ${protectedDestinationCountry}`,
        deliveryAddress:
          handoverMethod === "Delivery" ? deliveryAddress.trim() : undefined,
        deliveryCity:
          handoverMethod === "Delivery" && protectedDeliveryCity
            ? protectedDeliveryCity
            : undefined,
        onwardCarrierName: onwardDelivery
          ? onwardCarrierName.trim()
          : undefined,
        onwardTrackingReference: onwardDelivery
          ? onwardTrackingReference.trim() || undefined
          : undefined,
        originHub: originHub.hub,
        destinationCountry: protectedDestinationCountry,
        invoiceDueDate,
      };
      const invoice: Invoice = {
        id: invoiceNumber,
        customerId: customerId,
        customer: protectedCustomerName,
        customerContactName: protectedCustomerName,
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim().toLowerCase() || undefined,
        invoiceType: "Sales invoice",
        issued: dateTime,
        due: new Intl.DateTimeFormat("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        }).format(new Date(`${invoiceDueDate}T12:00:00`)),
        dueDate: invoiceDueDate,
        amount: total,
        discountAmount:
          Number(discountAmount) > 0 ? Number(discountAmount) : undefined,
        balance: Math.max(0, total - amountPaidNumber),
        currency,
        status:
          amountPaidNumber >= total
            ? "Paid"
            : amountPaidNumber > 0
              ? "Partially paid"
              : "Issued",
        paymentStatus:
          amountPaidNumber >= total
            ? "Paid"
            : amountPaidNumber > 0
              ? "Part paid"
              : "Unpaid",
        paymentMethod,
        paymentReference: paymentReference.trim() || undefined,
        branch: originHub.branch,
        issuerBranch: originHub.branch,
        updatedAt: dateTime,
        notes: "",
        shipmentName: invoiceNumber,
        lineItems: estimate
          ? estimate.lines.map((line, index) => ({
              id: `${invoiceNumber}-${index + 1}`,
              description: line.description,
              quantity: line.quantity,
              unit: line.unit,
              unitPrice: line.unitPrice,
              discountAmount: line.discountAmount,
              vatRate: 0,
            }))
          : [],
      };
      let result = await createCustomerShipment(
        shipment,
        invoice,
        {
          id: customerId || undefined,
          name: protectedCustomerName,
          phone: customerPhone.trim(),
          email: customerEmail.trim(),
          branch: originHub.branch,
          currency,
          manager: user?.fullName ?? "Staff",
          duplicateReviewId: serverDuplicateReview?.reviewId,
          duplicateReviewReason:
            serverDuplicateReview && !serverDuplicateReview.hasExactConflict
              ? "Created after a non-exact similarity warning; no exact identity field matched."
              : undefined,
          referredByClientId:
            referralAnswer === "yes" ? referredByClientId : undefined,
        },
        user?.fullName ?? "Staff",
      );
      if (
        !result.ok &&
        result.duplicateReview &&
        !result.duplicateReview.hasExactConflict
      ) {
        const nonExactReason =
          "Created after a non-exact similarity warning; no exact identity field matched.";
        result = await createCustomerShipment(
          shipment,
          invoice,
          {
            name: protectedCustomerName,
            phone: customerPhone.trim(),
            email: customerEmail.trim(),
            branch: originHub.branch,
            currency,
            manager: user?.fullName ?? "Staff",
            duplicateReviewId: result.duplicateReview.reviewId,
            duplicateReviewReason: nonExactReason,
            referredByClientId:
              referralAnswer === "yes" ? referredByClientId : undefined,
          },
          user?.fullName ?? "Staff",
        );
      }
      notify({
        title: result.ok ? "Shipment created" : "Shipment was not created",
        detail: result.message,
        tone: result.ok ? "success" : "warning",
      });
      if (result.ok) {
        setServerDuplicateReview(null);
        setCreatedNumber(result.resourceId ?? invoiceNumber);
      } else if (result.duplicateReview) {
        setServerDuplicateReview(result.duplicateReview);
        setValidationAttempted(true);
      }
    } finally {
      setSaving(false);
    }
  };
  const attemptSave = () => {
    if (saving) return;
    if (valid) {
      save();
      return;
    }
    setValidationAttempted(true);
    notify({
      title: "Shipment details are incomplete",
      detail: `Please complete: ${missingRequirements.join("; ")}.`,
      tone: "warning",
    });
  };

  if (createdNumber) {
    return (
      <Drawer
        open={open}
        onClose={close}
        title="Shipment created"
        description="The invoice and shipment record are ready"
        width="lg"
        footer={
          <>
            <Button onClick={close}>Close</Button>
            <Button
              onClick={() => {
                const number = createdNumber;
                close();
                navigate(`/shipments/${encodeURIComponent(number)}`);
              }}
            >
              <PackagePlus size={15} />
              Open shipment
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const number = createdNumber;
                close();
                navigate(
                  `/sales/invoices?invoice=${encodeURIComponent(number)}`,
                );
              }}
            >
              <FileStack size={15} />
              Open invoice
            </Button>
          </>
        }
      >
        <div className="shipment-created-result" role="status">
          <CheckCircle2 size={28} />
          <span>Invoice / shipment number</span>
          <strong>{createdNumber}</strong>
          <p>
            The same protected BGL…INV number identifies the invoice and
            shipment.{" "}
            {manifestId
              ? "It has been added to the selected dated manifest."
              : "It is awaiting assignment to a compatible dated manifest."}
          </p>
        </div>
      </Drawer>
    );
  }

  return (
    <Drawer
      open={open}
      onClose={close}
      title="Create a customer shipment"
      description="Save once to create the shipment and invoice; manifest assignment can be completed later"
      footer={
        <>
          <Button onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className={!valid ? "button-soft-disabled" : ""}
            data-incomplete={!valid}
            onClick={attemptSave}
            disabled={saving}
          >
            <PackagePlus size={15} />
            {saving
              ? "Creating shipment…"
              : valid
                ? "Check and create shipment"
                : "Show what is missing"}
          </Button>
        </>
      }
      width="xl"
    >
      <div className="shipment-create-shell">
        <section className="shipment-create-hero">
          <div className="shipment-create-hero-icon">
            <PackagePlus size={24} />
          </div>
          <div className="shipment-create-hero-copy">
            <span>New shipment</span>
            <h3>Enter the shipment and invoice details in one guided flow.</h3>
            <p>
              Add a matching dated manifest now, or leave the shipment awaiting
              assignment until the route manifest is created.
            </p>
          </div>
          <div className="shipment-create-id-card">
            <small>Invoice / shipment number</small>
            <strong>Generated on save</strong>
            <span>One protected BGL…INV number</span>
          </div>
        </section>
        <div
          className="shipment-create-guide"
          aria-label="Shipment creation steps"
        >
          <span>
            <strong>1</strong> Customer
          </span>
          <span>
            <strong>2</strong> Route
          </span>
          <span>
            <strong>3</strong> Packages & price
          </span>
          <span>
            <strong>4</strong> Delivery & assignment
          </span>
          <span>
            <strong>5</strong> Payment & review
          </span>
        </div>
        <div className="invoice-number-rule shipment-create-rule">
          <WalletCards size={17} />
          <div>
            <strong>One save, one protected number</strong>
            <span>
              Saving creates the invoice and shipment together. The generated
              BGL…INV number is used everywhere as the shipment identifier.
            </span>
          </div>
        </div>
        {sourceQuotation && (
          <div className="shipment-validation-ready mt-4" role="status">
            <ShieldCheck size={17} />
            <div>
              <strong>{sourceQuotation.id} accepted quotation loaded</strong>
              <span>
                {sourceQuotation.customerName} · {sourceQuotation.route} ·{" "}
                {sourceQuotation.lines.length} agreed row
                {sourceQuotation.lines.length === 1 ? "" : "s"} ·{" "}
                {money(sourceQuotation.total, sourceQuotation.currency)} after
                discounts. Complete only the physical shipment, delivery and
                payment details below.
              </span>
            </div>
          </div>
        )}
        <p className="shipment-required-note">
          <RequiredMark /> Only fields marked with an asterisk are required.
        </p>
        {validationAttempted && missingRequirements.length > 0 && (
          <div className="shipment-attempt-alert" role="alert">
            <CircleAlert size={17} />
            <div>
              <strong>Shipment cannot be created yet</strong>
              <span>
                {missingRequirements.join(" · ")}
                {missingRequirements.length > 3
                  ? ` · and ${missingRequirements.length - 3} more below`
                  : ""}
              </span>
            </div>
          </div>
        )}

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading">
            <span>1</span>
            <div>
              <h3>Customer and shipment record</h3>
              <p>
                Start with the customer. The protected invoice number and
                creation time are handled by the system.
              </p>
            </div>
          </div>
          <div className="form-grid">
            <div>
              <span className="field-label">Invoice / shipment number</span>
              <ReadOnlyValue value="Generated safely when saved" />
              <small className="field-help">
                The protected BGL…INV number appears after save and identifies
                both records.
              </small>
            </div>
            <div>
              <span className="field-label">Created now</span>
              <ReadOnlyValue
                value={new Intl.DateTimeFormat("en-GB", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date())}
              />
            </div>
          </div>
          <div className="client-picker mt-4">
            <div className="shipment-section-heading-simple">
              <div>
                <h3 className="shipment-form-title">Customer contact</h3>
                <p className="shipment-form-help">
                  Choose a suggestion or enter a new customer. A new customer is
                  saved to Contacts automatically.
                </p>
              </div>
            </div>
            <div className="form-grid mt-4">
              <div className="form-grid-full">
                <span className="field-label">
                  Customer&apos;s name <RequiredMark />
                </span>
                {customerId ? (
                  <ReadOnlyValue value={customerName} />
                ) : (
                  <>
                    <div className="search-field">
                      <UserRoundSearch size={15} />
                      <input
                        id="shipment-customer"
                        value={customerName}
                        onChange={(event) => {
                          setCustomerName(event.target.value);
                          setCustomerId("");
                          setServerDuplicateReview(null);
                        }}
                        onBlur={() =>
                          setCustomerName(formatPersonName(customerName))
                        }
                        placeholder="Start typing the customer name"
                        autoComplete="off"
                        required
                      />
                    </div>
                    {nameSuggestions.length > 0 &&
                      !visibleServerDuplicateReview &&
                      matches.length === 0 && (
                        <div className="match-panel possible mt-2" role="listbox" aria-label="Matching saved customers">
                          <div className="match-panel-head">
                            <UserRoundSearch size={17} />
                            <div>
                              <strong>Saved customers matching this name</strong>
                              <span>Select a customer to reuse the contact already stored in the database.</span>
                            </div>
                          </div>
                          {nameSuggestions.map((customer) => (
                            <div className="match-card" key={customer.id} role="option" aria-selected="false">
                              <Avatar initials={customer.initials} size="sm" tone="blue" />
                              <div>
                                <strong>{customer.name} · {customer.clientNumber || "Saved customer"}</strong>
                                <span>{customer.phone}{customer.email ? ` · ${customer.email}` : ""}</span>
                              </div>
                              <Button
                                size="sm"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => {
                                  setCustomerId(customer.id);
                                  setCustomerName(customer.name);
                                  setCustomerPhone(customer.phone);
                                  setCustomerEmail(customer.email ?? "");
                                  setServerDuplicateReview(null);
                                }}
                              >
                                Use customer
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                  </>
                )}
              </div>
              <div>
                <span className="field-label">
                  Customer phone number <RequiredMark />
                </span>
                {customerId ? (
                  <ReadOnlyValue value={customerPhone} />
                ) : (
                  <input
                    id="shipment-customer-phone"
                    className="field-input"
                    type="tel"
                    value={customerPhone}
                    onChange={(event) => {
                      setCustomerPhone(event.target.value);
                      setCustomerId("");
                      setServerDuplicateReview(null);
                    }}
                    placeholder="Phone number"
                    required
                  />
                )}
              </div>
              <div>
                <span className="field-label">Customer&apos;s email</span>
                {customerId ? (
                  <ReadOnlyValue value={customerEmail} empty="Not supplied" />
                ) : (
                  <input
                    id="shipment-customer-email"
                    className="field-input"
                    type="email"
                    value={customerEmail}
                    onChange={(event) => {
                      setCustomerEmail(event.target.value);
                      setCustomerId("");
                      setServerDuplicateReview(null);
                    }}
                    onBlur={() =>
                      setCustomerEmail(customerEmail.trim().toLowerCase())
                    }
                    placeholder="Email address, if provided"
                    aria-invalid={!customerEmailValid}
                  />
                )}{" "}
                {!customerId && !customerEmailValid && (
                  <small className="field-help field-error">
                    Enter a valid email or leave this field empty.
                  </small>
                )}
              </div>
              {!customerId && (
                <ReferralSelector
                  id="shipment-client-referrer"
                  answer={referralAnswer}
                  referredByClientId={referredByClientId}
                  candidates={customers}
                  onAnswerChange={setReferralAnswer}
                  onReferrerChange={setReferredByClientId}
                />
              )}
              <div className="form-grid-full">
                <label className="field-label" htmlFor="shipment-receiver-name">
                  Receiver name{" "}
                  <small>only when different from the customer</small>
                </label>
                <input
                  id="shipment-receiver-name"
                  className="field-input"
                  value={receiverName}
                  onChange={(event) => setReceiverName(event.target.value)}
                  onBlur={() => setReceiverName(formatPersonName(receiverName))}
                  placeholder={
                    customerName
                      ? `Leave blank to use ${customerName}`
                      : "Leave blank to use the customer name"
                  }
                />
              </div>
            </div>
            {customerId ? (
              <div className="match-clear">
                <CheckCircle2 size={16} />
                <div>
                  <strong>
                    {selected?.name ?? customerName} ·{" "}
                    {selected?.clientNumber || "Saved customer"}
                  </strong>
                  <span>
                    {selected?.phone ?? customerPhone}
                    {(selected?.email ?? customerEmail)
                      ? ` · ${selected?.email ?? customerEmail}`
                      : ""}
                  </span>
                </div>
                {!sourceQuotation && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setCustomerId("");
                      setCustomerName("");
                      setCustomerPhone("");
                      setCustomerEmail("");
                      setServerDuplicateReview(null);
                    }}
                  >
                    Change
                  </Button>
                )}
              </div>
            ) : visibleServerDuplicateReview ? (
              <div className="match-panel exact">
                <div className="match-panel-head">
                  <CircleAlert size={17} />
                  <div>
                    <strong>Saved customer contact found</strong>
                    <span>
                      The phone number or email you entered is already used by
                      this customer. Use the saved customer or change that
                      contact detail.
                    </span>
                  </div>
                </div>
                {visibleServerDuplicateReview.matches.map((match) => (
                  <div className="match-card" key={match.customerId}>
                    <Avatar
                      initials={match.fullName
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")
                        .toUpperCase()}
                      size="sm"
                      tone="amber"
                    />
                    <div>
                      <strong>{match.fullName} · Saved customer</strong>
                      <span>
                        {match.matchingFields.includes("Phone")
                          ? match.phone
                          : ""}
                        {match.matchingFields.includes("Phone") &&
                        match.matchingFields.includes("Email")
                          ? " · "
                          : ""}
                        {match.matchingFields.includes("Email")
                          ? match.email
                          : ""}
                      </span>
                      <small>
                        Exact:{" "}
                        {match.matchingFields
                          .filter(
                            (field) => field === "Phone" || field === "Email",
                          )
                          .map(duplicateFieldLabel)
                          .join(", ")}
                      </small>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setCustomerId(match.customerId);
                        setCustomerName(match.fullName);
                        setCustomerPhone(match.phone);
                        setCustomerEmail(match.email ?? "");
                        setServerDuplicateReview(null);
                      }}
                    >
                      Use customer
                    </Button>
                  </div>
                ))}
              </div>
            ) : matches.length > 0 ? (
              <div className="match-panel exact">
                <div className="match-panel-head">
                  <CircleAlert size={17} />
                  <div>
                    <strong>Saved customer contact found</strong>
                    <span>
                      The phone number or email you entered exactly matches a
                      saved customer. Changing that value will close this
                      suggestion.
                    </span>
                  </div>
                </div>
                {matches.map((match) => (
                  <div className="match-card" key={match.customer.id}>
                    <Avatar
                      initials={match.customer.initials}
                      size="sm"
                      tone={match.exactFields.length ? "amber" : "blue"}
                    />
                    <div>
                      <strong>
                        {match.customer.name} ·{" "}
                        {match.customer.clientNumber || "Customer profile"}
                      </strong>
                      <span>
                        {match.exactFields.includes("phone")
                          ? match.customer.phone
                          : ""}
                        {match.exactFields.includes("phone") &&
                        match.exactFields.includes("email")
                          ? " · "
                          : ""}
                        {match.exactFields.includes("email")
                          ? match.customer.email
                          : ""}
                      </span>
                      <small>
                        Exact:{" "}
                        {match.exactFields
                          .filter(
                            (field) => field === "phone" || field === "email",
                          )
                          .join(", ")}
                      </small>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setCustomerId(match.customer.id);
                        setCustomerName(match.customer.name);
                        setCustomerPhone(match.customer.phone);
                        setCustomerEmail(match.customer.email ?? "");
                        setServerDuplicateReview(null);
                      }}
                    >
                      Use customer
                    </Button>
                  </div>
                ))}
              </div>
            ) : customerDetailsValid ? (
              <div className="match-clear">
                <CheckCircle2 size={16} />
                <div>
                  <strong>New customer contact</strong>
                  <span>
                    The name, phone number and supplied email will be saved
                    automatically when this shipment is created.
                  </span>
                </div>
              </div>
            ) : customerName.trim().length >= 2 ? (
              <div className="match-panel possible">
                <div className="match-panel-head">
                  <CircleAlert size={17} />
                  <div>
                    <strong>Complete the customer contact</strong>
                    <span>
                      {!customerEmailValid
                        ? "Enter a valid email or leave the email field empty."
                        : "Add a valid phone number to create a new customer safely."}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading compact">
            <span>2</span>
            <div>
              <h3 className="shipment-form-title">Route and transport</h3>
              <p className="shipment-form-help">
                Choose how the shipment travels, then select its destination
                route.
              </p>
            </div>
          </div>
          <fieldset className="shipment-mode-fieldset mt-4">
            <legend>
              How will this shipment travel? <RequiredMark />
            </legend>
            <div className="shipment-mode-choice">
              <button
                type="button"
                className={shipmentMode === "Air" ? "active" : ""}
                aria-pressed={shipmentMode === "Air"}
                disabled={Boolean(sourceQuotation)}
                onClick={() => chooseShipmentMode("Air")}
              >
                <Plane size={20} />
                <span>
                  <strong>Air</strong>
                  <small>Measure every package separately</small>
                </span>
              </button>
              <button
                type="button"
                className={shipmentMode === "Sea" ? "active" : ""}
                aria-pressed={shipmentMode === "Sea"}
                disabled={Boolean(sourceQuotation)}
                onClick={() => chooseShipmentMode("Sea")}
              >
                <Ship size={20} />
                <span>
                  <strong>Sea</strong>
                  <small>Use box sizes and item prices</small>
                </span>
              </button>
            </div>
          </fieldset>
          {shipmentMode ? (
            <div className="shipment-substep mt-4">
              <div className="shipment-substep-title">
                <span>Route details</span>
                <small>
                  The working hub is automatic. Complete the destination from
                  left to right.
                </small>
              </div>
              <div className="form-grid">
                <div className="shipment-route-readout" aria-live="polite">
                  <span>Route from hub</span>
                  <strong>
                    {originHub
                      ? (selectedCorridor?.label ??
                        `${originHub.country} → Choose destination`)
                      : "Choose a working hub in the top menu"}
                  </strong>
                  <small>
                    {originHub
                      ? `${originHub.hub} is the automatic dispatch point.`
                      : "UK, Nigeria and China are operating hubs."}
                  </small>
                </div>
                <div>
                  <label
                    className="field-label"
                    htmlFor="shipment-country-route"
                  >
                    Country route <RequiredMark />
                  </label>
                  <AppSelect
                    id="shipment-country-route"
                    className="field-select"
                    value={routeCorridorKey}
                    onChange={(event) => chooseCountryRoute(event.target.value)}
                    disabled={Boolean(sourceQuotation)}
                    required
                  >
                    <option value="">
                      {routeCorridors.length
                        ? "Choose a service route"
                        : "No active country route configured for this hub"}
                    </option>
                    {routeCorridors.map((route) => (
                      <option key={route.key} value={route.key}>
                        {route.label}
                      </option>
                    ))}
                  </AppSelect>
                  <small className="field-help">
                    {sourceQuotation
                      ? "Fixed by the accepted quotation."
                      : "The list follows BiGSAM's managed Air, Sea and express services for this hub."}
                  </small>
                </div>
                <div>
                  <label
                    className="field-label"
                    htmlFor="shipment-service-route"
                  >
                    Destination hub / area <RequiredMark />
                  </label>
                  <AppSelect
                    id="shipment-service-route"
                    className="field-select"
                    value={serviceRouteId}
                    onChange={(event) => chooseServiceRoute(event.target.value)}
                    disabled={!selectedCorridor || Boolean(sourceQuotation)}
                    required
                  >
                    <option value="">
                      {selectedCorridor
                        ? "Choose the destination hub or area"
                        : "Choose the country route first"}
                    </option>
                    {locationServices.map((route) => (
                      <option key={route.id} value={route.id}>
                        {destinationAreaLabel(route)}
                      </option>
                    ))}
                  </AppSelect>
                  <small className="field-help">
                    {sourceQuotation
                      ? "The agreed service and prices are carried forward."
                      : "Prices and hub currency are applied automatically after the area is selected."}
                  </small>
                </div>
                {selectedServiceRoute &&
                  selectedServiceRoute.countries.length > 1 && (
                    <div>
                      <label
                        className="field-label"
                        htmlFor="shipment-destination-country"
                      >
                        Destination country <RequiredMark />
                      </label>
                      <AppSelect
                        id="shipment-destination-country"
                        className="field-select"
                        value={destinationCountry}
                        disabled={Boolean(sourceQuotation)}
                        onChange={(event) => {
                          setDestinationCountry(event.target.value);
                          setManifestId("");
                          invalidateEstimate();
                        }}
                        required
                      >
                        <option value="">Choose the destination country</option>
                        {selectedServiceRoute.countries.map((code) => (
                          <option key={code} value={code}>
                            {countryNameFromCode(code)}
                          </option>
                        ))}
                      </AppSelect>
                      <small className="field-help">
                        {sourceQuotation
                          ? "Fixed by the accepted quotation."
                          : "Grouped routes such as USA / Canada need this extra choice."}
                      </small>
                    </div>
                  )}
                <div>
                  <label className="field-label" htmlFor="shipment-city">
                    Destination state / province <RequiredMark />
                  </label>
                  <input
                    id="shipment-city"
                    className="field-input"
                    value={city}
                    onChange={(event) => {
                      setCity(event.target.value);
                      setManifestId("");
                    }}
                    placeholder="For example, Lagos, Greater Manchester or Ontario"
                    required
                  />
                </div>
                {selectedServiceRoute && (
                  <div className="shipment-route-hint form-grid-full">
                    <CheckCircle2 size={16} />
                    <div>
                      <strong>{selectedServiceRoute.area}</strong>
                      <span>
                        {destinationAreaLabel(selectedServiceRoute)} ·{" "}
                        {selectedServiceRoute.deliveryTime ||
                          "Delivery time managed by the hub"}{" "}
                        ·{" "}
                        {selectedServiceRoute.schedule ||
                          "Dispatch schedule managed by the hub"}
                        .
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="shipment-method-empty mt-4">
              <CircleAlert size={17} />
              <span>
                Select Air or Sea to continue with the shipment details.
              </span>
            </div>
          )}

          {shipmentMode && selectedServiceRoute && (
            <div
              className={`shipment-pricing-note shipment-pricing-intro mt-4 ${shipmentMode === "Sea" ? "sea" : ""}`}
            >
              {shipmentMode === "Air" ? (
                <Plane size={16} />
              ) : (
                <Ship size={16} />
              )}
              <div>
                <strong>
                  {shipmentMode === "Air"
                    ? "Managed Air price"
                    : "Sea box and item pricing"}
                </strong>
                <span>
                  {shipmentMode === "Air"
                    ? "The current catalogue is the default. An approved applied price can be entered below and its reason is kept in the audit trail."
                    : "Sea cargo is priced only by each box or item row. Standard box prices are suggested; machines, pallets and other cargo use their entered description and price."}
                </span>
              </div>
            </div>
          )}

          {shipmentMode && (
            <div className="shipment-substep shipment-substep-emphasis mt-4">
              <div className="shipment-step-heading compact">
                <span>3</span>
                <div>
                  <h3 className="shipment-form-title">Packages and price</h3>
                  <p className="shipment-form-help">
                    {shipmentMode === "Air"
                      ? "Enter every measured package. The rows become the shipment and invoice descriptions."
                      : "Enter every box or item. The rows become the shipment and invoice descriptions."}
                  </p>
                </div>
              </div>
              {shipmentMode === "Air" && (
                <div className="air-package-builder mt-4">
                  <div className="air-package-builder-head">
                    <div>
                      <strong>Measure every physical package separately</strong>
                      <span>
                        Each row describes its package. Cost kg is the higher of
                        actual kg and L × W × H ÷ 5,000.
                      </span>
                    </div>
                    <Button
                      onClick={addAirPackage}
                      disabled={airPackages.length >= 100}
                    >
                      <Plus size={15} />
                      Add package
                    </Button>
                  </div>
                  <div className="air-package-list">
                    {airPackages.map((item, index) => {
                      const calculated = calculatedAirPackages[index];
                      const usesVolumetric =
                        calculated.volumetricWeightKg >
                        calculated.actualWeightKg;
                      const baseItem =
                        baseCatalogueItems.find(
                          (entry) => entry.unit.toLowerCase() === "kg",
                        ) ?? baseCatalogueItems[0];
                      const rowRate = baseItem
                        ? Number(catalogueAppliedPrices[baseItem.id]) ||
                          baseItem.price
                        : 0;
                      const rowGross = shipmentLineGross(
                        calculated.chargeableWeightKg,
                        rowRate,
                      );
                      const rowDiscount = Number(item.discountAmount) || 0;
                      const rowDiscountValid = shipmentLineDiscountIsValid(
                        calculated.chargeableWeightKg,
                        rowRate,
                        rowDiscount,
                      );
                      return (
                        <div className="air-package-row" key={item.id}>
                          <div className="air-package-index">
                            <span>{index + 1}</span>
                            <strong>Package</strong>
                          </div>
                          <div className="air-package-fields">
                            <div className="air-package-description">
                              <label
                                className="field-label"
                                htmlFor={`air-package-description-${item.id}`}
                              >
                                Description
                              </label>
                              <input
                                id={`air-package-description-${item.id}`}
                                className="field-input"
                                value={item.description}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "description",
                                    event.target.value,
                                  )
                                }
                                placeholder="Box, parcel, machine…"
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`air-package-quantity-${item.id}`}
                              >
                                Quantity <RequiredMark />
                              </label>
                              <input
                                id={`air-package-quantity-${item.id}`}
                                className="field-input"
                                type="number"
                                min="1"
                                step="1"
                                value={item.quantity}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "quantity",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`air-package-actual-${item.id}`}
                              >
                                Actual kg <RequiredMark />
                              </label>
                              <input
                                id={`air-package-actual-${item.id}`}
                                className="field-input"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={item.actualWeightKg}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "actualWeightKg",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`air-package-length-${item.id}`}
                              >
                                Length cm <RequiredMark />
                              </label>
                              <input
                                id={`air-package-length-${item.id}`}
                                className="field-input"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={item.lengthCm}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "lengthCm",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`air-package-width-${item.id}`}
                              >
                                Width cm <RequiredMark />
                              </label>
                              <input
                                id={`air-package-width-${item.id}`}
                                className="field-input"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={item.widthCm}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "widthCm",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`air-package-height-${item.id}`}
                              >
                                Height cm <RequiredMark />
                              </label>
                              <input
                                id={`air-package-height-${item.id}`}
                                className="field-input"
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={item.heightCm}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "heightCm",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`air-package-discount-${item.id}`}
                              >
                                Discount · {currency}
                              </label>
                              <input
                                id={`air-package-discount-${item.id}`}
                                className="field-input"
                                type="number"
                                min="0"
                                max={rowGross || undefined}
                                step="0.01"
                                value={item.discountAmount}
                                onChange={(event) =>
                                  updateAirPackage(
                                    item.id,
                                    "discountAmount",
                                    event.target.value,
                                  )
                                }
                                aria-invalid={!rowDiscountValid}
                              />
                            </div>
                          </div>
                          <div
                            className={`air-package-result ${usesVolumetric ? "volumetric" : "actual"}`}
                          >
                            <span>
                              Actual{" "}
                              <strong>
                                {calculated.actualWeightKg.toFixed(0)} kg
                              </strong>
                            </span>
                            <span>
                              Volumetric{" "}
                              <strong>
                                {calculated.volumetricWeightKg.toFixed(0)} kg
                              </strong>
                            </span>
                            <span>
                              Charged{" "}
                              <strong>
                                {calculated.chargeableWeightKg.toFixed(0)} kg
                              </strong>
                            </span>
                            {rowRate > 0 && (
                              <>
                                <span className="air-package-rate-used">
                                  <em>Rate used</em>
                                  <strong>{money(rowRate, currency)} / kg</strong>
                                </span>
                                <span className="air-package-calculation">
                                  <em>Calculation</em>
                                  <strong>
                                    {calculated.chargeableWeightKg.toLocaleString(
                                      "en-GB",
                                      { maximumFractionDigits: 2 },
                                    )}{" "}
                                    kg × {money(rowRate, currency)} ={" "}
                                    {money(rowGross, currency)}
                                  </strong>
                                </span>
                                <span>
                                  After discount{" "}
                                  <strong>
                                    {money(
                                      shipmentLineNet(
                                        calculated.chargeableWeightKg,
                                        rowRate,
                                        rowDiscount,
                                      ),
                                      currency,
                                    )}
                                  </strong>
                                </span>
                              </>
                            )}
                            <small>
                              {!rowDiscountValid
                                ? "Discount exceeds this row"
                                : usesVolumetric
                                  ? "Volumetric is higher"
                                  : "Actual is higher"}
                            </small>
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove package ${index + 1}`}
                            disabled={airPackages.length === 1}
                            onClick={() => removeAirPackage(item.id)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="air-package-totals">
                    <span>
                      <small>Physical packages</small>
                      <strong>{packageCount}</strong>
                    </span>
                    <span>
                      <small>Total actual kg</small>
                      <strong>{actualWeightNumber.toFixed(0)}</strong>
                    </span>
                    <span>
                      <small>Total charged kg</small>
                      <strong>{costWeightNumber.toFixed(0)}</strong>
                    </span>
                    <span>
                      <small>Average actual kg</small>
                      <strong>{averageWeightNumber.toFixed(0)}</strong>
                    </span>
                  </div>
                </div>
              )}
              {shipmentMode === "Sea" && (
                <div className="air-package-builder sea-entry-builder mt-4">
                  <div className="air-package-builder-head">
                    <div>
                      <strong>Add every Sea box or item as a row</strong>
                      <span>
                        Choose a standard box size or Other for machines,
                        pallets and separately priced cargo. The amount is per
                        unit.
                      </span>
                    </div>
                    <Button
                      onClick={addSeaEntry}
                      disabled={seaEntries.length >= 100}
                    >
                      <Plus size={15} />
                      Add Sea entry
                    </Button>
                  </div>
                  <div className="air-package-list">
                    {seaEntries.map((entry, index) => {
                      const catalogue = selectedCatalogueItems.find(
                        (item) => item.id === entry.cataloguePriceId,
                      );
                      return (
                        <div
                          className="air-package-row sea-entry-row"
                          key={entry.id}
                        >
                          <div className="air-package-index">
                            <span>{index + 1}</span>
                            <strong>Entry</strong>
                          </div>
                          <div className="air-package-fields sea-entry-fields">
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`sea-size-${entry.id}`}
                              >
                                Box size or item <RequiredMark />
                              </label>
                              <AppSelect
                                id={`sea-size-${entry.id}`}
                                className="field-select"
                                value={entry.size}
                                onChange={(event) =>
                                  updateSeaEntry(
                                    entry.id,
                                    "size",
                                    event.target.value,
                                  )
                                }
                              >
                                {seaCargoSizes.map((size) => (
                                  <option key={size} value={size}>
                                    {seaCargoOptionLabel(size)}
                                  </option>
                                ))}
                              </AppSelect>
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`sea-quantity-${entry.id}`}
                              >
                                Quantity <RequiredMark />
                              </label>
                              <input
                                id={`sea-quantity-${entry.id}`}
                                className="field-input"
                                type="number"
                                min="1"
                                step="1"
                                value={entry.quantity}
                                onChange={(event) =>
                                  updateSeaEntry(
                                    entry.id,
                                    "quantity",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`sea-amount-${entry.id}`}
                              >
                                Amount · {currency} <RequiredMark />
                              </label>
                              <input
                                id={`sea-amount-${entry.id}`}
                                className="field-input"
                                type="number"
                                min=".01"
                                step=".01"
                                value={entry.amount}
                                onChange={(event) =>
                                  updateSeaEntry(
                                    entry.id,
                                    "amount",
                                    event.target.value,
                                  )
                                }
                                placeholder={
                                  catalogue
                                    ? String(catalogue.price)
                                    : "Enter amount"
                                }
                              />
                            </div>
                            <div>
                              <label
                                className="field-label"
                                htmlFor={`sea-discount-${entry.id}`}
                              >
                                Discount · {currency}
                              </label>
                              <input
                                id={`sea-discount-${entry.id}`}
                                className="field-input"
                                type="number"
                                min="0"
                                max={
                                  shipmentLineGross(
                                    Number(entry.quantity) || 0,
                                    Number(entry.amount) || 0,
                                  ) || undefined
                                }
                                step="0.01"
                                value={entry.discountAmount}
                                onChange={(event) =>
                                  updateSeaEntry(
                                    entry.id,
                                    "discountAmount",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <div className="air-package-description">
                              <label
                                className="field-label"
                                htmlFor={`sea-description-${entry.id}`}
                              >
                                Description{" "}
                                {entry.size === "Other" && <RequiredMark />}
                              </label>
                              <input
                                id={`sea-description-${entry.id}`}
                                className="field-input"
                                maxLength={120}
                                value={entry.description}
                                onChange={(event) =>
                                  updateSeaEntry(
                                    entry.id,
                                    "description",
                                    event.target.value,
                                  )
                                }
                                placeholder={
                                  entry.size === "Other"
                                    ? "Machine, pallet, furniture or other item"
                                    : "Item details"
                                }
                                required={entry.size === "Other"}
                              />
                            </div>
                          </div>
                          <div className="air-package-result actual">
                            <span>
                              Gross{" "}
                              <strong>
                                {money(
                                  shipmentLineGross(
                                    Number(entry.quantity) || 0,
                                    Number(entry.amount) || 0,
                                  ),
                                  currency,
                                )}
                              </strong>
                            </span>
                            <span>
                              Discount{" "}
                              <strong>
                                {money(
                                  Number(entry.discountAmount) || 0,
                                  currency,
                                )}
                              </strong>
                            </span>
                            <span>
                              After discount{" "}
                              <strong>
                                {money(
                                  shipmentLineNet(
                                    Number(entry.quantity) || 0,
                                    Number(entry.amount) || 0,
                                    Number(entry.discountAmount) || 0,
                                  ),
                                  currency,
                                )}
                              </strong>
                            </span>
                            <small>
                              {catalogue
                                ? `Listed ${money(catalogue.price, currency)} / ${catalogue.unit}`
                                : "Custom Sea item"}
                            </small>
                          </div>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove Sea entry ${index + 1}`}
                            disabled={seaEntries.length === 1}
                            onClick={() => removeSeaEntry(entry.id)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="air-package-totals sea-entry-totals">
                    <span>
                      <small>Entry rows</small>
                      <strong>{seaEntries.length}</strong>
                    </span>
                    <span>
                      <small>Total boxes / items</small>
                      <strong>{packageCount}</strong>
                    </span>
                    <span>
                      <small>Rows after discounts</small>
                      <strong>
                        {money(
                          selectedSeaEntries.reduce(
                            (sum, item) =>
                              sum +
                              shipmentLineNet(
                                item.quantity,
                                item.amount,
                                item.discountAmount,
                              ),
                            0,
                          ),
                          currency,
                        )}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
              <div className="form-grid mt-4">
                <div className="shipment-quantity-readout" aria-live="polite">
                  <span>Total physical boxes / items</span>
                  <strong>{packageCount.toLocaleString()}</strong>
                  <small>
                    Calculated automatically from the row quantities above.
                  </small>
                </div>
                <div>
                  <label className="field-label" htmlFor="shipment-goods-type">
                    Handling
                  </label>
                  <AppSelect
                    id="shipment-goods-type"
                    className="field-select"
                    value={goodsType}
                    onChange={(event) =>
                      setGoodsType(event.target.value as typeof goodsType)
                    }
                  >
                    <option>Non-fragile</option>
                    <option>Fragile</option>
                    <option>Mixed</option>
                  </AppSelect>
                </div>
                <div className="form-grid-full">
                  <label className="field-label" htmlFor="shipment-contents">
                    Contents
                  </label>
                  <textarea
                    id="shipment-contents"
                    className="field-textarea shipment-compact-textarea"
                    value={contents}
                    onChange={(event) => setContents(event.target.value)}
                    placeholder="What is inside, if the customer provided it?"
                  />
                </div>
              </div>
            </div>
          )}
          {shipmentMode && selectedServiceRoute && (
            <div className="shipment-pricing-block mt-4">
              <section className="shipment-extra-charge-builder mt-4">
                <div className="shipment-extra-charge-head">
                  <div>
                    <strong>
                      {shipmentMode === "Sea"
                        ? "Packaging and additional charges"
                        : "Additional charges"}
                    </strong>
                    <span>
                      {shipmentMode === "Sea"
                        ? "Add packaging supplied by BiGSAM, such as cartons, barrels, Amazon bags, wrapping or another approved fee."
                        : "Add battery, NAFDAC, pickup, handling or any charge missing from the price list."}
                    </span>
                  </div>
                  <Button onClick={addExtraCharge}>
                    <Plus size={15} />
                    {shipmentMode === "Sea"
                      ? "Add packaging charge"
                      : "Custom charge"}
                  </Button>
                </div>
                {availableAdditionalCatalogueItems.length > 0 && (
                  <div className="shipment-charge-catalogue">
                    <label
                      className="field-label"
                      htmlFor="shipment-catalogue-item"
                    >
                      Add from the managed price list
                    </label>
                    <AppSelect
                      id="shipment-catalogue-item"
                      className="field-select"
                      value=""
                      onChange={(event) =>
                        addCatalogueCharge(event.target.value)
                      }
                    >
                      <option value="">
                        {shipmentMode === "Sea"
                          ? "Choose packaging or another listed charge"
                          : "Choose battery, NAFDAC or another listed charge"}
                      </option>
                      {availableAdditionalCatalogueItems
                        .filter((item) => !catalogueQuantities[item.id])
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {money(item.price, item.currency)} /{" "}
                            {item.unit}
                          </option>
                        ))}
                    </AppSelect>
                  </div>
                )}
                {selectedCatalogueEntries.length > 0 && (
                  <div className="detail-list mt-3">
                    {selectedCatalogueEntries.map(({ item, quantity }) => {
                      const appliedPrice =
                        Number(catalogueAppliedPrices[item.id]) || item.price;
                      const rowDiscount =
                        Number(catalogueDiscounts[item.id]) || 0;
                      return (
                        <div
                          className="detail-row shipment-applied-price-row"
                          key={item.id}
                        >
                          <span>
                            <strong>{item.name}</strong>
                            <small>
                              Managed price: {money(item.price, item.currency)}{" "}
                              / {item.unit}
                            </small>
                          </span>
                          <span className="shipment-line-price-controls">
                            <label>
                              <small>Qty</small>
                              <input
                                aria-label={`${item.name} quantity`}
                                type="number"
                                min="1"
                                step="1"
                                className="field-input"
                                value={quantity}
                                onChange={(event) => {
                                  setCatalogueQuantities((current) => ({
                                    ...current,
                                    [item.id]: event.target.value,
                                  }));
                                  invalidateEstimate();
                                }}
                              />
                            </label>
                            <label>
                              <small>Override price</small>
                              <input
                                aria-label={`${item.name} override price`}
                                type="number"
                                min="0.01"
                                step="0.01"
                                className="field-input"
                                value={catalogueAppliedPrices[item.id] ?? ""}
                                placeholder={String(item.price)}
                                onChange={(event) => {
                                  setCatalogueAppliedPrices((current) => ({
                                    ...current,
                                    [item.id]: event.target.value,
                                  }));
                                  invalidateEstimate();
                                }}
                              />
                            </label>
                            <label>
                              <small>Discount · {currency}</small>
                              <input
                                aria-label={`${item.name} discount`}
                                type="number"
                                min="0"
                                max={shipmentLineGross(quantity, appliedPrice)}
                                step="0.01"
                                className="field-input"
                                value={catalogueDiscounts[item.id] ?? "0"}
                                onChange={(event) => {
                                  setCatalogueDiscounts((current) => ({
                                    ...current,
                                    [item.id]: event.target.value,
                                  }));
                                  invalidateEstimate();
                                }}
                              />
                            </label>
                            <output>
                              {money(
                                shipmentLineNet(
                                  quantity,
                                  appliedPrice,
                                  rowDiscount,
                                ),
                                currency,
                              )}
                            </output>
                            <Button
                              size="sm"
                              onClick={() => {
                                setCatalogueQuantities((current) => {
                                  const next = { ...current };
                                  delete next[item.id];
                                  return next;
                                });
                                setCatalogueAppliedPrices((current) => {
                                  const next = { ...current };
                                  delete next[item.id];
                                  return next;
                                });
                                setCatalogueDiscounts((current) => {
                                  const next = { ...current };
                                  delete next[item.id];
                                  return next;
                                });
                                invalidateEstimate();
                              }}
                            >
                              Remove
                            </Button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {extraCharges.length > 0 && (
                  <div className="shipment-extra-charge-list">
                    {extraCharges.map((item, index) => (
                      <div className="shipment-extra-charge-row" key={item.id}>
                        <span className="shipment-extra-charge-number">
                          {index + 1}
                        </span>
                        <label>
                          <small>Charge name</small>
                          <input
                            aria-label={`Additional charge ${index + 1} name`}
                            className="field-input"
                            value={item.description}
                            onChange={(event) =>
                              updateExtraCharge(
                                item.id,
                                "description",
                                event.target.value,
                              )
                            }
                            placeholder={
                              shipmentMode === "Sea"
                                ? "Packaging box, barrel, Amazon bag…"
                                : "For example, battery charge"
                            }
                          />
                        </label>
                        <label>
                          <small>Qty</small>
                          <input
                            aria-label={`Additional charge ${index + 1} quantity`}
                            className="field-input"
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(event) =>
                              updateExtraCharge(
                                item.id,
                                "quantity",
                                event.target.value,
                              )
                            }
                          />
                        </label>
                        <label>
                          <small>Price · {currency}</small>
                          <input
                            aria-label={`Additional charge ${index + 1} price`}
                            className="field-input"
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(event) =>
                              updateExtraCharge(
                                item.id,
                                "unitPrice",
                                event.target.value,
                              )
                            }
                            placeholder="0.00"
                          />
                        </label>
                        <label>
                          <small>Discount · {currency}</small>
                          <input
                            aria-label={`Additional charge ${index + 1} discount`}
                            className="field-input"
                            type="number"
                            min="0"
                            max={shipmentLineGross(
                              Number(item.quantity) || 0,
                              Number(item.unitPrice) || 0,
                            )}
                            step="0.01"
                            value={item.discountAmount}
                            onChange={(event) =>
                              updateExtraCharge(
                                item.id,
                                "discountAmount",
                                event.target.value,
                              )
                            }
                          />
                        </label>
                        <output>
                          {money(
                            shipmentLineNet(
                              Number(item.quantity) || 0,
                              Number(item.unitPrice) || 0,
                              Number(item.discountAmount) || 0,
                            ),
                            currency,
                          )}
                        </output>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove additional charge ${index + 1}`}
                          onClick={() => removeExtraCharge(item.id)}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <small className="shipment-charge-help">
                  Each row is preserved on the invoice and receipt. Custom
                  charges are recorded separately from the physical package
                  count.
                </small>
              </section>
              {shipmentMode === "Air" && hasAppliedPrice && (
                <div className="form-grid mt-4">
                  <div>
                    <label
                      className="field-label"
                      htmlFor="shipment-applied-price-reason"
                    >
                      Reason for applied price <RequiredMark />
                    </label>
                    <input
                      id="shipment-applied-price-reason"
                      className="field-input"
                      value={appliedPriceReason}
                      onChange={(event) =>
                        setAppliedPriceReason(event.target.value)
                      }
                      placeholder="Approval or operational reason"
                    />
                    <small
                      className={
                        appliedPriceValid
                          ? "field-help"
                          : "field-help field-error"
                      }
                    >
                      At least 8 characters. This is preserved in the audit
                      trail.
                    </small>
                  </div>
                </div>
              )}
              <div className="mt-4">
                <Button
                  variant="primary"
                  onClick={calculateManagedPrice}
                  disabled={
                    estimating ||
                    (shipmentMode === "Air" &&
                      selectedServiceRoute.items.length === 0) ||
                    !hasPricedSelection ||
                    !airWeightValid ||
                    !extraChargesValid ||
                    !seaDiscountsValid ||
                    !catalogueDiscountsValid
                  }
                >
                  {estimating ? "Calculating…" : "Calculate invoice amount"}
                </Button>
              </div>
              {shipmentMode === "Air" &&
                selectedServiceRoute.items.length === 0 && (
                  <div className="shipment-attempt-alert mt-4">
                    <CircleAlert size={17} />
                    <div>
                      <strong>This route needs prices</strong>
                      <span>
                        Add active fixed prices under Sales → Shipping prices
                        before creating a shipment on this route.
                      </span>
                    </div>
                  </div>
                )}
              {estimateError && (
                <div className="shipment-attempt-alert mt-4" role="alert">
                  <CircleAlert size={17} />
                  <div>
                    <strong>Price needs attention</strong>
                    <span>{estimateError}</span>
                  </div>
                </div>
              )}
              {estimate && (
                <div className="shipment-validation-ready mt-4" role="status">
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>
                      {money(estimate.estimatedTotal, estimate.currency)} after
                      item discounts
                    </strong>
                    <span>
                      Billable: {estimate.billableQuantity.toLocaleString()}{" "}
                      {estimate.billableUnit}
                      {estimate.volumetricWeightKg
                        ? ` · volumetric ${estimate.volumetricWeightKg.toLocaleString()} kg`
                        : ""}
                      . The invoice keeps each row price and discount as a
                      protected snapshot.
                    </span>
                    <small className="shipment-calculation-detail">
                      {estimate.lines
                        .map(
                          (line) =>
                            `${line.description}: ${money(shipmentLineGross(line.quantity, line.unitPrice), currency)}${line.discountAmount ? ` − ${money(line.discountAmount, currency)} discount` : ""} = ${money(line.amount, currency)}`,
                        )
                        .join(" · ")}
                    </small>
                  </div>
                </div>
              )}
            </div>
          )}

          {shipmentMode && (
            <div className="shipment-substep shipment-delivery-step mt-4">
              <div className="shipment-step-heading compact">
                <span>4</span>
                <div>
                  <h3 className="shipment-form-title">
                    Delivery and manifest assignment
                  </h3>
                  <p className="shipment-form-help">
                    Choose how the customer receives the goods. Manifest
                    assignment is optional and can be completed later.
                  </p>
                </div>
              </div>
              <div className="form-grid mt-4">
                <div>
                  <label className="field-label" htmlFor="shipment-handover">
                    Customer handover <RequiredMark />
                  </label>
                  <AppSelect
                    id="shipment-handover"
                    className="field-select"
                    value={handoverMethod}
                    onChange={(event) =>
                      setHandoverMethod(
                        event.target.value as typeof handoverMethod,
                      )
                    }
                    disabled={onwardDelivery}
                    required
                  >
                    <option>Pickup</option>
                    <option>Delivery</option>
                  </AppSelect>
                  <small className="field-help">
                    {onwardDelivery
                      ? `Delivery is required because the package continues beyond the ${countryNameFromCode(operationalDestination)} hub with an onward carrier.`
                      : "Choose hub pickup or delivery to the receiver."}
                  </small>
                </div>
                <div>
                  <label className="field-label" htmlFor="shipment-manifest">
                    Dated country-route manifest
                  </label>
                  <AppSelect
                    id="shipment-manifest"
                    className="field-select"
                    value={manifestId}
                    onChange={(event) => setManifestId(event.target.value)}
                    disabled={!serviceRouteId}
                  >
                    <option value="">
                      {!serviceRouteId
                        ? "Choose a service first"
                        : "Assign later — no manifest yet"}
                    </option>
                    {compatibleCreateManifests.map((item) => (
                      <option value={item.id} key={item.id}>
                        {manifestOptionLabel(item)}
                      </option>
                    ))}
                  </AppSelect>
                  <small className="field-help">
                    {compatibleCreateManifests.length
                      ? `Optional: choose a matching ${shipmentMode} manifest now, or assign one later from the shipment edit screen.`
                      : serviceRouteId
                        ? `No matching manifest exists yet. This shipment can still be created and will wait for a compatible ${shipmentMode} manifest.`
                        : "Choose the service to see matching manifests."}
                  </small>
                </div>
                {handoverMethod === "Delivery" && (
                  <div className="shipment-delivery-location form-grid-full">
                    <div>
                      <label
                        className="field-label"
                        htmlFor="shipment-delivery-city"
                      >
                        City <span className="field-optional">Optional</span>
                      </label>
                      <input
                        id="shipment-delivery-city"
                        className="field-input"
                        value={deliveryCity}
                        onChange={(event) =>
                          setDeliveryCity(event.target.value)
                        }
                        placeholder="For example, Ikeja"
                      />
                      <small className="field-help">
                        City is optional and stays separate from the required
                        state or province.
                      </small>
                    </div>
                    <AddressAutocomplete
                      id="shipment-delivery-address"
                      label="Final delivery address"
                      value={deliveryAddress}
                      onChange={setDeliveryAddress}
                      onCityChange={setDeliveryCity}
                      countryCodes={
                        destinationCountry
                          ? [countryCodeFromText(destinationCountry)]
                          : selectedServiceRoute?.countries
                      }
                      placeholder="Start typing the receiver street, building or postcode"
                      required
                    />
                  </div>
                )}
                {onwardDelivery && (
                  <>
                    <div>
                      <label
                        className="field-label"
                        htmlFor="shipment-onward-carrier"
                      >
                        Onward delivery provider <RequiredMark />
                      </label>
                      <input
                        id="shipment-onward-carrier"
                        className="field-input"
                        list="onward-carrier-options"
                        value={onwardCarrierName}
                        onChange={(event) =>
                          setOnwardCarrierName(event.target.value)
                        }
                        placeholder="DHL or another provider"
                        required
                      />
                      <datalist id="onward-carrier-options">
                        <option value="DHL" />
                        <option value="UPS" />
                        <option value="FedEx" />
                        <option value="Royal Mail" />
                        <option value="DPD" />
                      </datalist>
                    </div>
                    <div>
                      <label
                        className="field-label"
                        htmlFor="shipment-onward-reference"
                      >
                        Provider tracking reference
                      </label>
                      <input
                        id="shipment-onward-reference"
                        className="field-input"
                        value={onwardTrackingReference}
                        onChange={(event) =>
                          setOnwardTrackingReference(
                            event.target.value.toUpperCase(),
                          )
                        }
                        placeholder="DHL or courier tracking number"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="form-section shipment-step-card">
          <div className="shipment-step-heading compact">
            <span>5</span>
            <div>
              <h3 className="shipment-form-title">Payment and final check</h3>
              <p className="shipment-form-help">
                Confirm the approved invoice amount and payment method.
              </p>
            </div>
          </div>
          <div className="shipment-total-display mt-4" aria-live="polite">
            <span>Invoice-ready total · {currency}</span>
            <strong>{money(total, currency)}</strong>
            <small>
              {estimate ? (
                <>
                  {money(grossBeforeItemDiscounts, currency)} rows
                  {itemDiscountTotal > 0
                    ? ` − ${money(itemDiscountTotal, currency)} item discounts`
                    : ""}
                  {requestedDiscount > 0
                    ? ` − ${money(requestedDiscount, currency)} final discount`
                    : ""}
                </>
              ) : (
                "Calculate the invoice amount to see the full charge breakdown."
              )}
            </small>
          </div>
          <div className="shipment-payment-grid mt-4">
            <div className="shipment-payment-compact">
              <label className="field-label" htmlFor="shipment-amount-paid">
                Initial payment · {currency}
              </label>
              <input
                id="shipment-amount-paid"
                type="number"
                min="0"
                max={total || undefined}
                step="0.01"
                className="field-input"
                value={amountPaid}
                onChange={(event) => setAmountPaid(event.target.value)}
                placeholder="0.00"
                aria-invalid={!paymentValid}
              />
              <small
                className={
                  paymentValid ? "field-help" : "field-help field-error"
                }
              >
                {paymentValid
                  ? "Use zero if no money was received."
                  : "Payment cannot exceed the invoice total."}
              </small>
            </div>
            <div>
              <label className="field-label" htmlFor="shipment-invoice-due">
                Invoice due date <RequiredMark />
              </label>
              <input
                id="shipment-invoice-due"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                className="field-input"
                value={invoiceDueDate}
                onChange={(event) => setInvoiceDueDate(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="shipment-payment-method">
                Payment method <RequiredMark />
              </label>
              <AppSelect
                id="shipment-payment-method"
                className="field-select"
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(event.target.value as PaymentMethod)
                }
              >
                {paymentMethodOptions.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </AppSelect>
            </div>
            <div className="shipment-payment-compact">
              <label className="field-label" htmlFor="shipment-discount">
                Discount · {currency}
              </label>
              <input
                id="shipment-discount"
                type="number"
                min="0"
                step="0.01"
                className="field-input"
                value={discountAmount}
                onChange={(event) => setDiscountAmount(event.target.value)}
                placeholder="0.00"
                aria-invalid={!discountValid}
              />
              {!discountValid && (
                <small className="field-help field-error">
                  Keep below the subtotal.
                </small>
              )}
            </div>
          </div>
          <div className="shipment-payment-preview unpaid">
            <StatusPill tone="blue">Invoice created on save</StatusPill>
            <span>
              Invoice total <strong>{money(total, currency)}</strong>
            </span>
            <span>
              Initial payment{" "}
              <strong>{money(amountPaidNumber, currency)}</strong>
            </span>
            <span>
              Manifest{" "}
              <strong>{manifestId ? "Selected" : "Assign later"}</strong>
            </span>
          </div>
          {missingRequirements.length ? (
            <div className="shipment-validation-panel mt-4" role="status">
              <CircleAlert size={18} />
              <div>
                <strong>
                  {missingRequirements.length} required detail
                  {missingRequirements.length === 1 ? " is" : "s are"} still
                  missing
                </strong>
                <p>Complete these before the shipment can be created:</p>
                <ul>
                  {missingRequirements.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="shipment-validation-ready mt-4" role="status">
              <CheckCircle2 size={18} />
              <div>
                <strong>Ready for the final check</strong>
                <span>
                  The customer, route and protected shipment price are complete.
                  A manifest can be assigned now or later.
                </span>
              </div>
            </div>
          )}
          <div className="issue-caution mt-4">
            <CircleAlert size={16} />
            <p>
              <strong>Manifest assignment:</strong> leaving this blank does not
              block the shipment or invoice. If a manifest is selected, it must
              match the Air or Sea method and managed country corridor. An
              unassigned shipment can be attached later from its edit screen.
            </p>
          </div>
        </div>
      </div>
    </Drawer>
  );
}

export default function ShipmentsPage() {
  const {
    customerShipments,
    manifests,
    quotations,
    invoices,
    customers,
    receipts,
  } = useOperations();
  const { notify, branch } = useApp();
  const { user } = useAuth();
  const canEditDeparted = user?.role === "MD" || user?.role === "Manager";
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedQuotationId = searchParams.get("quote");
  const sourceQuotation =
    quotations.find(
      (item) => item.id === requestedQuotationId && item.status === "Accepted",
    ) ?? null;
  // Keep the accepted quotation snapshot mounted through a successful save. The
  // refresh marks it converted, but the success drawer must still retain the
  // generated invoice number until the user chooses where to go next.
  const [activeSourceQuotation, setActiveSourceQuotation] =
    useState<Quotation | null>(sourceQuotation);
  const [paymentFilter, setPaymentFilter] = useState<
    "All" | CustomerShipmentPaymentStatus
  >("All");
  const [freightMode, setFreightMode] = useState<FreightModeFilter>("All");
  const requestedStageFilter = shipmentStageFilterFromParameter(
    searchParams.get("stage"),
  );
  const requestedStageParameter = shipmentStageParameter(requestedStageFilter);
  const stageShipmentsQuery = useQuery({
    queryKey: [
      "customer-shipments",
      "lifecycle-stage",
      branch,
      requestedStageParameter,
    ],
    queryFn: async () => {
      const response = await loadAllPaged<CustomerShipmentApi>(
        `/api/customer-shipments?stage=${encodeURIComponent(requestedStageParameter ?? "")}`,
      );
      return response.items.flatMap((value) => {
        try {
          return [mapCustomerShipment(value)];
        } catch {
          return [];
        }
      });
    },
    enabled: requestedStageParameter !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const listedShipments =
    requestedStageParameter !== null && stageShipmentsQuery.data
      ? stageShipmentsQuery.data
      : customerShipments;
  const [stageFilter, setStageFilter] = useState<ShipmentStageFilter>(
    requestedStageFilter,
  );
  const [query, setQuery] = useState("");
  const [newOpen, setNewOpen] = useState(Boolean(sourceQuotation));
  const [editing, setEditing] = useState<CustomerShipment | null>(null);
  const navigate = useNavigate();
  const { shipmentId, bookingId } = useParams();
  const selectedId = shipmentId ?? bookingId;
  const selected =
    customerShipments.find((item) => item.id === selectedId) ?? null;
  const resetShipmentListFilters = () => {
    setQuery("");
    setPaymentFilter("All");
    setFreightMode("All");
    setStageFilter("All");
  };
  useEffect(() => {
    setStageFilter(requestedStageFilter);
  }, [requestedStageFilter]);
  const changeStageFilter = (value: ShipmentStageFilter) => {
    setStageFilter(value);
    const next = new URLSearchParams(searchParams);
    const parameter = shipmentStageParameter(value);
    if (parameter) next.set("stage", parameter);
    else next.delete("stage");
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    if (!requestedQuotationId || !sourceQuotation) return;
    setActiveSourceQuotation(sourceQuotation);
    resetShipmentListFilters();
    setNewOpen(true);
  }, [requestedQuotationId, sourceQuotation?.id]);
  const openNewShipment = () => {
    resetShipmentListFilters();
    setActiveSourceQuotation(null);
    setSearchParams({});
    setNewOpen(true);
  };
  const closeNewShipment = () => {
    setNewOpen(false);
    setActiveSourceQuotation(null);
    setSearchParams({});
    resetShipmentListFilters();
  };
  const requestedEditReference = searchParams.get("edit");
  useEffect(() => {
    if (!requestedEditReference) return;
    const requested = customerShipments.find(
      (item) =>
        item.id === requestedEditReference ||
        item.invoiceNumber === requestedEditReference,
    );
    if (!requested) return;

    const isWarehouseShipment = ["New", "At hub", "Ready to send"].includes(
      requested.status,
    );
    if (isWarehouseShipment || canEditDeparted) setEditing(requested);
  }, [canEditDeparted, customerShipments, requestedEditReference]);
  const closeEditing = () => {
    setEditing(null);
    if (!requestedEditReference) return;
    const returnTo = searchParams.get("return");
    const next = new URLSearchParams(searchParams);
    next.delete("edit");
    next.delete("return");
    next.delete("source");
    setSearchParams(next, { replace: true });
    if (returnTo?.startsWith("/")) navigate(returnTo);
  };
  const selectedManifest = selected
    ? manifests.find((manifest) =>
        manifest.lineItems.some(
          (line) =>
            line.shipmentNumber === selected.id ||
            line.trackingNumber === selected.id,
        ),
      )
    : undefined;

  const filtered = useMemo(
    () =>
      newestSalesFirst(
        listedShipments.filter(
          (shipment) =>
            (paymentFilter === "All" ||
              shipment.paymentStatus === paymentFilter) &&
            matchesShipmentStage(shipment.status, stageFilter) &&
            (stageFilter !== "At warehouse" ||
              !shipmentIsOnClosedManifest(shipment, manifests)) &&
            matchesFreightMode(
              freightModeFromShipment(shipment),
              freightMode,
            ) &&
            `${shipment.id} ${shipment.clientNumber ?? ""} ${shipment.customer} ${shipment.customerPhone ?? ""} ${shipment.route} ${shipment.description ?? ""} ${shipment.contents ?? ""} ${shipment.city ?? ""} ${shipment.deliveryCity ?? ""} ${shipment.deliveryAddress ?? ""}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        ),
        (shipment) => shipment.createdTimestamp,
      ),
    [freightMode, listedShipments, manifests, paymentFilter, query, stageFilter],
  );
  const pages = usePagination(
    filtered,
    10,
    `${query}-${paymentFilter}-${freightMode}-${stageFilter}`,
  );

  const unpaidCount = listedShipments.filter(
    (item) => item.paymentStatus === "Unpaid",
  ).length;
  const partialCount = listedShipments.filter(
    (item) => item.paymentStatus === "Partial",
  ).length;
  const paidCount = listedShipments.filter(
    (item) => item.paymentStatus === "Paid",
  ).length;
  const movingCount = listedShipments.filter((item) =>
    item.status === "On the way",
  ).length;
  const exportRows = filtered.map((item) => ({
    InvoiceShipmentNumber: item.invoiceNumber ?? item.id,
    CustomerNumber: item.clientNumber ?? "",
    Customer: item.customer,
    CustomerPhone: item.customerPhone ?? "",
    Receiver: item.receiver?.name ?? "",
    CustomerHandover: item.handoverMethod ?? "",
    DestinationStateOrProvince: item.city?.split(",")[0]?.trim() ?? "",
    DestinationCountry: item.destinationCountry ?? "",
    DeliveryCity: item.deliveryCity ?? "",
    FinalDeliveryAddress: item.deliveryAddress ?? "",
    Route: item.route,
    Method: item.service.replace(" freight", ""),
    PricingMethod: item.pricingMethod ?? "",
    Description: item.description ?? "",
    Contents: item.contents ?? "",
    Pieces: item.pieces,
    ActualWeightKg: item.actualWeightKg ?? "",
    CostWeightKg: item.chargeableWeightKg ?? "",
    Boxes:
      item.boxes?.map((box) => `${box.quantity} ${box.size}`).join("; ") ?? "",
    DiscountAmount: item.discountAmount ?? 0,
    AmountToPay: item.amount,
    AmountPaid: item.amountPaid,
    CreditApplied: item.creditApplied ?? 0,
    CreditNotes: item.creditNoteIds?.join("; ") ?? "",
    AmountLeft: paymentLeft(item),
    Currency: item.currency,
    Payment: item.paymentStatus,
    Movement: item.status,
    Updated: item.lastUpdate,
  }));
  const hasNoShipmentsAtAll =
    listedShipments.length === 0 && stageFilter === "All";

  return (
    <>
      <PageHeader
        eyebrow="Customer shipments"
        title="Every shipment, invoice and route in one place."
        description="Create the shipment and invoice now, then assign a compatible dated route manifest now or later. The protected BGL…INV number identifies both records."
        actions={
          <>
            <ExportMenu filename="customer-shipments" rows={exportRows} />
            <Button variant="primary" onClick={openNewShipment}>
              <PackagePlus size={15} />
              Create shipment
            </Button>
          </>
        }
      />

      <div className="shipment-id-note">
        <CheckCircle2 size={17} />
        <div>
          <strong>One invoice number for each shipment</strong>
          <span>
            The generated BGL…INV number is the shipment identifier. Unassigned
            shipments remain clearly marked until a matching dated manifest is
            available.
          </span>
        </div>
      </div>

      <div className="mini-stat-grid shipment-stat-grid">
        {[
          {
            label: stageFilter === "All" ? "All shipments" : stageFilter,
            value: listedShipments.length,
            meta:
              stageFilter === "All"
                ? "One invoice for every shipment"
                : `Only ${stageFilter.toLowerCase()} records`,
            icon: Boxes,
            tone: "slate",
          },
          {
            label: "Paid",
            value: paidCount,
            meta: "Nothing left to pay",
            icon: CheckCircle2,
            tone: "green",
          },
          {
            label: "Part paid",
            value: partialCount,
            meta: "Some money is still left",
            icon: WalletCards,
            tone: "amber",
          },
          {
            label: "Unpaid",
            value: unpaidCount,
            meta: "No payment recorded",
            icon: CircleAlert,
            tone: "red",
          },
          {
            label: "On the move",
            value: movingCount,
            meta: "Departed and currently in transit",
            icon: Truck,
            tone: "blue",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              className={`mini-stat shipment-stat ${stat.tone}`}
              key={stat.label}
            >
              <div className="mini-stat-head">
                <span>{stat.label}</span>
                <Icon size={16} />
              </div>
              <strong>{stat.value}</strong>
              <small>{stat.meta}</small>
            </Card>
          );
        })}
      </div>

      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Search shipment, customer, state, city or address…"
        selects={[
          {
            label: "Shipment stage",
            value: stageFilter,
            onChange: (value) =>
              changeStageFilter(value as ShipmentStageFilter),
            options: shipmentStageFilterOptions,
          },
          {
            label: "Transport",
            value: freightMode,
            onChange: (value) => setFreightMode(value as FreightModeFilter),
            options: freightModeFilterOptions,
          },
          {
            label: "Payment",
            value: paymentFilter,
            onChange: (value) =>
              setPaymentFilter(value as typeof paymentFilter),
            options: paymentOptions,
          },
        ]}
        onClear={() => {
          setQuery("");
          setPaymentFilter("All");
          setFreightMode("All");
          changeStageFilter("All");
        }}
      />

      {filtered.length > 0 && (
        <div className="shipment-list-head" aria-hidden="true">
          <span>Shipment and customer</span>
          <span>Trip</span>
          <span>Items</span>
          <span>Payment</span>
          <span>Date</span>
          <span>Actions</span>
        </div>
      )}
      <div className="shipment-record-list">
        {pages.pageItems.map((shipment) => {
          const rowManifest = manifests.find((manifest) =>
            manifest.lineItems.some(
              (line) =>
                line.shipmentNumber === shipment.id ||
                line.invoiceNumber === shipment.invoiceNumber,
            ),
          );
          const invoiceReference = shipment.invoiceNumber || shipment.id;
          const itemSummary = shipmentEntrySummary(shipment);
          const downloadInvoice = async () => {
            try {
              const invoice = invoices.find(
                (item) => item.id === invoiceReference,
              );
              if (!invoice) {
                throw new Error(`Invoice ${invoiceReference} is not available.`);
              }
              await downloadInvoiceDocumentPdf({
                invoice,
                shipment,
                customer: customers.find(
                  (customer) => customer.id === invoice.customerId,
                ),
                receipts: receipts
                  .filter((receipt) => receipt.invoiceId === invoice.id)
                  .sort((left, right) => left.issuedAt.localeCompare(right.issuedAt)),
              });
              notify({
                title: `${invoiceReference} downloaded`,
                detail: "The invoice PDF is ready.",
                tone: "success",
                presentation: "toast",
              });
            } catch (error) {
              notify({
                title: "Invoice could not be downloaded",
                detail:
                  error instanceof Error ? error.message : "Please try again.",
                tone: "danger",
              });
            }
          };
          return (
            <div
              className="shipment-record"
              role="button"
              tabIndex={0}
              key={shipment.id}
              onClick={() => navigate(`/shipments/${shipment.id}`)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ")
                  navigate(`/shipments/${shipment.id}`);
              }}
            >
              <div className="shipment-record-client">
                <Avatar initials={shipment.initials} size="sm" tone="blue" />
                <div>
                  <span className="table-id">{shipment.id}</span>
                  <small>Invoice and shipment</small>
                  <strong>{shipment.customer}</strong>
                </div>
              </div>
              <div className="shipment-record-route">
                <div className="shipment-record-icon">
                  <ServiceIcon service={shipment.service} />
                </div>
                <div>
                  <strong>{shipment.route}</strong>
                  <span>
                    {shipment.service.replace(" freight", "")} · {shipment.city}
                  </span>
                </div>
              </div>
              <div className="shipment-record-items">
                <strong title={itemSummary}>{itemSummary}</strong>
                <span title={shipment.contents || undefined}>
                  {shipment.contents ? `${shipment.contents} · ` : ""}
                  {shipment.pieces} {shipment.pieces === 1 ? "piece" : "pieces"}{" "}
                  · {shipmentChargeSummary(shipment)}
                </span>
              </div>
              <div className="shipment-record-payment">
                <StatusPill tone={paymentTone(shipment.paymentStatus)}>
                  {shipment.paymentStatus}
                </StatusPill>
                <PaymentAmounts shipment={shipment} compact />
              </div>
              <div className="shipment-record-date">
                <strong>{shipment.createdAt}</strong>
                <span>Updated {shipment.lastUpdate}</span>
                <small>
                  {rowManifest
                    ? `Manifest ${manifestDateLabel(rowManifest)}`
                    : "Awaiting manifest"}
                </small>
              </div>
              <RecordActionsMenu
                label="Actions"
                actions={[
                  {
                    label: "View shipment",
                    icon: Eye,
                    onSelect: () => navigate(`/shipments/${shipment.id}`),
                  },
                  {
                    label: "Edit shipment",
                    icon: Pencil,
                    disabled: !["New", "At hub", "Ready to send"].includes(shipment.status) && !canEditDeparted,
                    onSelect: () => setEditing(shipment),
                  },
                  {
                    label: "Open invoice",
                    icon: FileStack,
                    onSelect: () =>
                      navigate(
                        `/sales/invoices?invoice=${encodeURIComponent(invoiceReference)}`,
                      ),
                  },
                  {
                    label: "Download invoice PDF",
                    icon: Download,
                    onSelect: downloadInvoice,
                  },
                  {
                    label: "Open manifest",
                    icon: Ship,
                    disabled: !rowManifest,
                    onSelect: () =>
                      rowManifest &&
                      navigate(
                        `/operations/manifests/${rowManifest.manifestNumber}`,
                      ),
                  },
                ]}
              />
            </div>
          );
        })}
      </div>

      {!filtered.length && (
        <Card className="shipment-empty-state">
          <EmptyState
            icon={
              hasNoShipmentsAtAll ? (
                <PackagePlus size={20} />
              ) : (
                <Search size={20} />
              )
            }
            eyebrow={
              hasNoShipmentsAtAll
                ? "Shipment workspace ready"
                : stageFilter === "All"
                  ? "No filter results"
                  : stageFilter
            }
            title={
              hasNoShipmentsAtAll
                ? "No shipments yet"
                : stageFilter === "All"
                  ? "No shipments match"
                  : `No ${stageFilter.toLowerCase()} shipments`
            }
            description={
              hasNoShipmentsAtAll
                ? "Create the first shipment to generate its invoice and place it on a matching manifest."
                : stageFilter === "All"
                  ? "Clear the search or choose another payment filter."
                  : "There are no shipments at this current lifecycle stage for the active hub."
            }
            action={
              hasNoShipmentsAtAll ? (
                <Button variant="primary" onClick={openNewShipment}>
                  <PackagePlus size={14} />
                  Create first shipment
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    resetShipmentListFilters();
                    changeStageFilter("All");
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          />
        </Card>
      )}
      {filtered.length > 0 && (
        <Card className="data-card mt-3">
          <Pagination
            page={pages.page}
            pageSize={pages.pageSize}
            total={filtered.length}
            onPageChange={pages.setPage}
            onPageSizeChange={pages.setPageSize}
            noun="shipments"
          />
        </Card>
      )}
      {!filtered.length && (
        <Pagination
          page={pages.page}
          pageSize={pages.pageSize}
          total={0}
          onPageChange={pages.setPage}
          onPageSizeChange={pages.setPageSize}
          noun="shipments"
        />
      )}

      <ShipmentDrawer
        shipment={selected}
        manifest={selectedManifest}
        onClose={() => navigate("/shipments")}
        onEdit={(shipment) => {
          setEditing(shipment);
          navigate("/shipments");
        }}
      />
      <ShipmentEditDrawer
        key={editing?.id ?? "no-shipment-edit"}
        shipment={editing}
        manifests={manifests}
        onClose={closeEditing}
      />
      <NewShipmentDrawer
        key={activeSourceQuotation?.id ?? "new-shipment"}
        open={newOpen}
        sourceQuotation={activeSourceQuotation}
        onClose={closeNewShipment}
      />
    </>
  );
}
