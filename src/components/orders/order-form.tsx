"use client";
/* eslint-disable react-hooks/incompatible-library */

import { useState, useMemo, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ChevronRight,
  Clock,
  Plus,
  X,
  Info,
  Search,
  AlertCircle,
  UserPlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppSelect } from "@/components/ui/app-select";
import { toast } from "sonner";
import { readScheduleReturn, scheduleHref } from "@/lib/schedule-return";
import { isIsoDay } from "@/lib/date";
import { cn } from "@/lib/utils";
import { createOrder, updateOrder } from "@/features/orders/server/actions";
import { clashTimeLabel, findOverlap } from "@/features/orders/conflicts";
import { operatorSelectOptions } from "@/features/orders/operator-options";
import { findTravelClash, keepsTravelPlacement } from "@/features/orders/travel";
import { TravelClashDialog, type PendingTravelClash } from "@/components/schedule/travel-clash-dialog";
import { EquipmentSuppliesCard } from "@/components/orders/equipment-supplies-card";
import { rowsFromItems, rowsToItems, type ExtraItemRow } from "@/features/orders/extra-items";
import { PowerLinesToggle } from "@/components/orders/power-lines-toggle";
import { UnfoldSideSelect } from "@/components/orders/unfold-side-select";
import { OrderNotesCard } from "@/components/orders/order-notes-card";
import { useVolumeUnit } from "@/components/providers/volume-unit-provider";
import { useDriveTime } from "@/components/orders/use-drive-time";
import { useStartingPoint } from "@/components/orders/use-starting-point";
import { StartingPointField } from "@/components/orders/starting-point-field";
import { clockFromHour } from "@/features/orders/mappers";
import { CLEANUP_MINUTES, PREP_MINUTES, formatDuration, pumpMinutesFor } from "@/features/orders/duration";
import { reportAction } from "@/lib/action-feedback";
import { DatePicker } from "@/components/ui/date-picker";
import type {
  FullOrderData,
  OrderFormContact,
  OrderFormCustomer,
  OrderFormOptions,
  OrderFormSite,
  UnfoldSide,
} from "@/features/orders/types";
import { NO_MAX_PUMP_SIZE } from "@/features/orders/constants";
import { isPipeFill, pourTypeSelectOptions } from "@/features/pour-types/options";
import { PipeFittingSizeField } from "@/components/orders/pipe-fitting-size-field";
import { QuickCustomerDialog } from "@/components/schedule/quick-customer-dialog";
import { customerChoices } from "@/features/crm/duplicates";

/** Select value for the "add new customer" row at the bottom of the customer picker. */
const NEW_CUSTOMER = "__new_customer__";

/** A ?customer= link may carry the customer's id or, from older links, its name. */
function customerIdFromParam(param: string | null, customers: readonly { id: string; name: string }[]): string {
  if (!param) return "";
  return customers.find((c) => c.id === param)?.id ?? customers.find((c) => c.name === param)?.id ?? "";
}
const NEW_CONTACT = "__new_contact__";
/** Leaves the order without a job contact, even when the customer has some. */
const NO_CONTACT = "__no_contact__";
import { JobSiteDialog } from "@/components/customers/job-site-dialog";
import { SiteCombobox } from "@/components/orders/site-combobox";
import { siteCoordsPayload, type Coords } from "@/features/places/coords";
import { SupplierCombobox } from "@/components/orders/supplier-combobox";
import { ensureSupplier } from "@/features/suppliers/ensure";
import { QuickContactDialog } from "@/components/schedule/quick-contact-dialog";
import { useHoldLiveUpdates } from "@/components/providers/live-updates";
import { EDITABLE_ORDER_STATUSES, toBookingStatus, type EditableOrderStatus } from "@/features/orders/statuses";

const newOrderSchema = z.object({
  status: z.enum(EDITABLE_ORDER_STATUSES),
  /** The customer's id: two customers can share a name. */
  customer: z.string().min(1, "Customer name is required"),
  jobContact: z.string().optional(),
  jobSite: z.string().min(2, "Town or site address is required"),
  jobName: z.string().optional(),

  date: z.string().min(1, "Pour date is required"),
  pourTime: z.string().min(1, "Pour start time is required"),
  arriveBy: z.string().min(1, "Arrival time is required"),
  estimatedFinish: z.string().min(1, "Estimated finish time is required"),
  prepDuration: z.string(),
  pumpingDuration: z.string(),
  cleanupDuration: z.string(),

  supplier: z.string().optional(),
  // Optional: blank means no volume, and the pour defaults to 1 hour.
  estimatedVolume: z
    .string()
    .refine(
      (val) => {
        if (val.trim() === "") return true;
        const n = Number(val);
        return !isNaN(n) && n >= 1 && n <= 10000;
      },
      { message: "Volume must be between 1 and 10,000" },
    ),
  pourType: z.string().min(1, "Please select a pour type"),
  linesOnSite: z.boolean(),
  customerDetails: z.string().optional(),

  minPumpSize: z.string(),
  billingService: z.string().optional(),
  assignedPump: z.string(),
  assignedOperator: z.string(),
  operatorInstructions: z.string().optional(),

  internalNote: z.string().optional(),

  purchaseOrder: z.string().optional(),
  collectOnDelivery: z.boolean(),
});

function parseMinutes(durationStr: string): number {
  if (!durationStr) return 0;
  const hrMatch = durationStr.match(/(\d+(?:\.\d+)?)\s*hr/i);
  const minMatch = durationStr.match(/(\d+)\s*min/i);
  return (hrMatch ? Math.round(parseFloat(hrMatch[1]) * 60) : 0) + (minMatch ? parseInt(minMatch[1], 10) : 0);
}

function parseTimeToMinutes(timeStr: string): number {
  if (!timeStr) return 14 * 60;
  const match = timeStr.match(/(\d+):?(\d*)\s*(AM|PM)?/i);
  if (!match) return 14 * 60;
  let hour = parseInt(match[1], 10);
  const min = match[2] ? parseInt(match[2], 10) : 0;
  const period = match[3]?.toUpperCase();
  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  return hour * 60 + min;
}

function formatMinutesToTime(totalMinutes: number): string {
  const mins = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(mins / 60);
  const minutes = mins % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minStr = minutes < 10 ? `0${minutes}` : `${minutes}`;
  return `${hour12}:${minStr} ${period}`;
}

/** Every step from startHour up to, but not including, endHour. */
function generateTimeOptions(startHour = 0, endHour = 24, stepMinutes = 15): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  for (let h = startHour; h < endHour; h++) {
    for (let m = 0; m < 60; m += stepMinutes) {
      const period = h >= 12 ? 'PM' : 'AM';
      const displayHour = h % 12 === 0 ? 12 : h % 12;
      const displayMin = m < 10 ? `0${m}` : `${m}`;
      const label = `${displayHour}:${displayMin} ${period}`;
      options.push({ value: label, label });
    }
  }
  return options;
}

const ALL_TIME_OPTIONS = generateTimeOptions(0, 24, 15);

/** The Branch field's value when the order takes its truck's default branch. */
const TRUCK_BRANCH = "truck";

type NewOrderFormValues = z.infer<typeof newOrderSchema>;

interface OrderFormProps {
  options: OrderFormOptions;
  /** Today in the company timezone (yyyy-MM-dd): the default pour date. */
  todayIso: string;
  /** Editing a saved order: the form opens with its values and saves the changes to it. */
  order?: FullOrderData;
  /** Leaves the edit (Cancel, or after saving). Only used with `order`. */
  onClose?: () => void;
}

/** The status an order is edited from; a cancelled order cannot be edited, so it never gets here. */
const editableStatusOf = (status: FullOrderData["status"]): EditableOrderStatus =>
  status === "Cancelled" ? "Pending" : status;

/** "30 min" / "1 hr 15 min" from hours on the saved order. */
const durationOf = (hours: number) => formatDuration(Math.round(hours * 60));

/**
 * New order and Edit order: the same form, so both look and work the same.
 * New orders read their starting values from the link (schedule slot, quick form); an edit from the order.
 */
export function OrderForm({ options, todayIso, order, onClose }: OrderFormProps) {
  // A live update while typing would start this form over, or save old values over a newer order.
  useHoldLiveUpdates();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEdit = Boolean(order);
  const volumeUnit = useVolumeUnit();

  // Read search parameters passed from schedule slot or quick order modal
  const rawStatus = searchParams.get("status");
  const paramStatus = EDITABLE_ORDER_STATUSES.find((status) => status === rawStatus) ?? null;
  const paramVolume = searchParams.get("volume");
  const paramPourTime = searchParams.get("pourTime");
  const paramHour = searchParams.get("hour");
  const paramDate = searchParams.get("date");
  const paramPump = searchParams.get("pumpId");
  const paramSite = searchParams.get("site");
  const paramTown = searchParams.get("town");
  const paramOperator = searchParams.get("operator");
  const paramBranch = options.branches.find((b) => b.id === searchParams.get("branch"))?.id ?? null;

  // Back to the board the form was opened from, not the day typed in the form.
  const board = readScheduleReturn(searchParams);
  const scheduleBackHref = board ? scheduleHref(board) : "/schedule";

  // Where the dispatcher came from: the Orders page sends ?from=orders, a customer's page ?from=customer,
  // everything else comes from the schedule.
  const fromOrders = searchParams.get("from") === "orders";
  const paramCustomerId = customerIdFromParam(searchParams.get("customer"), options.customers);
  const fromCustomer = searchParams.get("from") === "customer" && paramCustomerId !== "";
  const backHref = order
    ? `/orders/${order.id}`
    : fromCustomer
      ? `/customers/${paramCustomerId}`
      : fromOrders
        ? "/orders"
        : scheduleBackHref;
  const backLabel = order ? order.id : fromCustomer ? "Customer" : fromOrders ? "Orders" : "Schedule";
  const leave = () => (onClose ? onClose() : router.push(backHref));

  // Determine initial pour time based on clicked time slot
  const initialPourTime = useMemo(() => {
    if (paramPourTime) return paramPourTime;
    if (paramHour) {
      const h = parseInt(paramHour, 10);
      if (!isNaN(h)) {
        return h === 12 ? "12:00 PM" : h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`;
      }
    }
    return "7:00 AM";
  }, [paramPourTime, paramHour]);

  // How long the pour takes for the starting volume: 60 minutes + 1.5 per yard, to the nearest 15.
  const initialPumpMinutes = pumpMinutesFor(Number(paramVolume || 0));

  // Arrival is prep (30 min) before the pour; the order finishes after the pour and clean-up (30 min).
  const initialCalculatedTimes = useMemo(() => {
    const pourMins = parseTimeToMinutes(initialPourTime);
    const arriveMins = pourMins - PREP_MINUTES;
    const finishMins = pourMins + initialPumpMinutes + CLEANUP_MINUTES;
    return {
      arriveBy: formatMinutesToTime(arriveMins),
      estimatedFinish: formatMinutesToTime(finishMins),
    };
  }, [initialPourTime, initialPumpMinutes]);

  const initialJobSite = useMemo(() => {
    if (paramSite && paramTown) return `${paramSite}, ${paramTown}`;
    if (paramSite) return paramSite;
    if (paramTown) return paramTown;
    // Booked from a customer's page: start with their first saved site.
    return options.customers.find((c) => c.id === paramCustomerId)?.sites[0]?.address ?? "";
  }, [paramSite, paramTown, paramCustomerId, options.customers]);

  // Google's map point for the typed address; null for a typed or saved address.
  const [siteCoords, setSiteCoords] = useState<Coords | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<NewOrderFormValues>({
    resolver: zodResolver(newOrderSchema),
    defaultValues: order
      ? {
          status: editableStatusOf(order.status),
          customer: order.customerId,
          jobContact: order.customerContact,
          jobSite: order.jobSiteAddress,
          jobName: order.jobName,
          date: order.serviceDateIso,
          pourTime: order.pourTime,
          arriveBy: order.arriveBy,
          estimatedFinish: order.estimatedEnd,
          prepDuration: durationOf(order.adjustedPrep),
          pumpingDuration: durationOf(order.adjustedPour),
          cleanupDuration: durationOf(order.adjustedCleanup),
          supplier: order.supplierName,
          estimatedVolume: order.volumeYards ? String(order.volumeYards) : "",
          pourType: order.pourType,
          linesOnSite: order.linesOnSite,
          customerDetails: order.customerNotes,
          minPumpSize: order.pumpRequested,
          billingService: options.pumps.find((p) => `${p.code} · ${p.hourlyRate}` === order.billingService)?.id ?? "",
          assignedPump: order.pumpId ?? "unassigned",
          assignedOperator: order.operatorId ?? "unassigned",
          operatorInstructions: order.siteInstructions,
          internalNote: order.internalNote,
          purchaseOrder: order.purchaseOrder,
          collectOnDelivery: order.collectOnDelivery,
        }
      : {
          status: paramStatus || "Pending",
          customer: paramCustomerId,
          // Booked from a customer's page: start with their main contact, as picking the customer would.
          jobContact: options.customers.find((c) => c.id === paramCustomerId)?.contacts[0]?.name ?? "",
          jobSite: initialJobSite,
          jobName: "",
          date: paramDate && isIsoDay(paramDate) ? paramDate : todayIso,
          pourTime: initialPourTime,
          arriveBy: initialCalculatedTimes.arriveBy,
          estimatedFinish: initialCalculatedTimes.estimatedFinish,
          prepDuration: "30 min",
          pumpingDuration: formatDuration(initialPumpMinutes),
          cleanupDuration: "30 min",
          supplier: "",
          estimatedVolume: paramVolume || "",
          pourType: "",
          linesOnSite: false,
          customerDetails: "",
          minPumpSize: "",
          billingService: "",
          assignedPump: paramPump || "unassigned",
          // A pump chosen before the form opened brings its default operator, unless one was named too.
          assignedOperator:
            options.operators.find((o) => o.id === paramOperator || o.name === paramOperator)?.id ??
            options.operators.find((o) => o.id === options.pumps.find((p) => p.id === paramPump)?.defaultOperatorId)?.id ??
            "unassigned",
          operatorInstructions: "",
          internalNote: "",
          purchaseOrder: "",
          collectOnDelivery: false,
        },
    mode: "onBlur",
  });

  const [linesOnSite, setLinesOnSite] = useState(order?.linesOnSite ?? false);
  const [startingPointMissing, setStartingPointMissing] = useState(false);
  const [pendingTravel, setPendingTravel] = useState<{
    clash: PendingTravelClash;
    suggestedPour: string | null;
    save: (times?: { pourTime: string; arriveBy: string; estimatedFinish: string }) => void;
    pump: number;
    prep: number;
    cleanup: number;
  } | null>(null);
  const [collectOnDelivery, setCollectOnDelivery] = useState(order?.collectOnDelivery ?? false);

  const updateCalculatedTimes = (
    pourTimeVal: string,
    prepVal: string,
    pumpingVal: string,
    cleanupVal: string
  ) => {
    const pourMins = parseTimeToMinutes(pourTimeVal || "2:00 PM");
    const prepMins = parseMinutes(prepVal || "30 min");
    const pumpingMins = parseMinutes(pumpingVal || "2 hr");
    const cleanupMins = parseMinutes(cleanupVal || "30 min");

    const arriveMins = pourMins - prepMins;
    const finishMins = pourMins + pumpingMins + cleanupMins;

    setValue("arriveBy", formatMinutesToTime(arriveMins), { shouldValidate: true });
    setValue("estimatedFinish", formatMinutesToTime(finishMins), { shouldValidate: true });
  };

  // The usual choices, plus whatever the volume worked out to.
  const pumpingOptions = [...new Set([...["1 hr", "2 hr", "3 hr", "4 hr", "5 hr"], watch("pumpingDuration")])].sort(
    (a, b) => parseMinutes(a) - parseMinutes(b),
  );

  const changeLinesOnSite = (next: boolean) => {
    setLinesOnSite(next);
    setValue("linesOnSite", next);
  };

  const toggleCollectOnDelivery = () => {
    const next = !collectOnDelivery;
    setCollectOnDelivery(next);
    setValue("collectOnDelivery", next);
  };

  // Real records for the dropdowns, from the database.
  // Customers added from this form show at once, without leaving it.
  const [addedCustomers, setAddedCustomers] = useState<OrderFormCustomer[]>([]);
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const customers = useMemo(() => {
    const known = new Set(options.customers.map((c) => c.id));
    return [...options.customers, ...addedCustomers.filter((c) => !known.has(c.id))];
  }, [options.customers, addedCustomers]);
  const selectedCustomer = customers.find((c) => c.id === watch("customer"));

  // Sites and contacts added from this form show up at once, before the page data reloads.
  // Extra equipment or supplies, one row each.
  const [extraItems, setExtraItems] = useState<ExtraItemRow[]>(() => rowsFromItems(order?.extraItems ?? []));
  // Pump section extras.
  const [maxPumpSize, setMaxPumpSize] = useState(order?.maxPumpSize ?? "");
  const [unfoldSide, setUnfoldSide] = useState<UnfoldSide | "">(order?.unfoldSide ?? "");
  const [pipeFittingSize, setPipeFittingSize] = useState(order?.pipeFittingSize ?? "");
  const [showSecondOperator, setShowSecondOperator] = useState(Boolean(order?.secondOperatorId));
  const [secondOperatorId, setSecondOperatorId] = useState(order?.secondOperatorId ?? "unassigned");
  // The branch the order is for: its own when editing, else the one the link names, else its truck's.
  const savedBranchId = order?.branchId ?? null;
  const [branchId, setBranchId] = useState(savedBranchId ?? paramBranch ?? TRUCK_BRANCH);

  const [isAddSiteOpen, setIsAddSiteOpen] = useState(false);
  const [addedSites, setAddedSites] = useState<{ customerId: string; site: OrderFormSite }[]>([]);
  const siteChoices = [
    ...(selectedCustomer?.sites ?? []),
    ...addedSites
      .filter(
        (added) =>
          added.customerId === selectedCustomer?.id &&
          !selectedCustomer.sites.some((site) => site.id === added.site.id),
      )
      .map((added) => added.site),
  ];
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);
  const [addedContacts, setAddedContacts] = useState<{ customerId: string; contact: OrderFormContact }[]>([]);
  const contactChoices = [
    ...(selectedCustomer?.contacts ?? []),
    ...addedContacts
      .filter(
        (added) =>
          added.customerId === selectedCustomer?.id &&
          !selectedCustomer.contacts.some((c) => c.id === added.contact.id),
      )
      .map((added) => added.contact),
  ];
  const pumpSizeOptions = useMemo(() => {
    const sizes = [...new Set(options.pumps.map((p) => p.sizeLabel).filter(Boolean))];
    // A saved size stays on the list even if no pump has it any more.
    for (const saved of [order?.pumpRequested, order?.maxPumpSize]) {
      if (saved && !sizes.includes(saved)) sizes.push(saved);
    }
    return sizes;
  }, [options.pumps, order?.pumpRequested, order?.maxPumpSize]);

  const pourTypeChoices = useMemo(
    () => pourTypeSelectOptions(options.pourTypes, order?.pourType),
    [options.pourTypes, order?.pourType],
  );

  const billingServiceOptions = useMemo(
    () =>
      options.pumps
        .filter((p) => p.hourlyRate)
        .map((p) => ({ value: p.id, label: `${p.code} · ${p.hourlyRate}` })),
    [options.pumps],
  );

  const handleCustomerChange = (id: string) => {
    if (id === NEW_CUSTOMER) {
      setIsAddCustomerOpen(true);
      return;
    }
    setValue("customer", id, { shouldValidate: true });
    const customer = customers.find((c) => c.id === id);
    // A new customer means a new contact; offer the customer's first contact and site.
    setValue("jobContact", customer?.contacts[0]?.name ?? "");
    setValue("jobSite", customer?.sites[0]?.address ?? "", { shouldValidate: Boolean(customer?.sites[0]) });
    setSiteCoords(null);
  };

  const [isSaving, startSaving] = useTransition();

  const chosenDate = watch("date");

  // Only a warning: a dispatcher can still save a time that overlaps another pour.
  const chosenPump = watch("assignedPump");
  // The block covers everything: from arrival (prep) to the end of clean-up.
  const startMinutes = parseTimeToMinutes(watch("arriveBy") || watch("pourTime"));
  let endMinutes = parseTimeToMinutes(watch("estimatedFinish") || "");
  if (endMinutes <= startMinutes) endMinutes += 1440;
  // With an earlier job on the pump that day, the admin says whether the operator comes straight from it.
  const startingPoint = useStartingPoint({
    date: chosenDate,
    pumpId: chosenPump && chosenPump !== "unassigned" ? chosenPump : null,
    startHour: startMinutes / 60,
    ignoreId: order?.jobId,
    saved: order && { date: order.serviceDateIso, pumpId: order.pumpId, linkedToPrevious: order.linkedToPrevious },
  });
  const clash =
    chosenPump && chosenPump !== "unassigned"
      ? findOverlap(startingPoint.blocks, {
          pumpId: chosenPump,
          startHour: startMinutes / 60,
          durationHours: Math.max(0.25, (endMinutes - startMinutes) / 60),
          ignoreId: order?.jobId,
        })
      : null;
  const clashPump = options.pumps.find((p) => p.id === chosenPump);

  // The drive time from Google, once the pump, time and address are known.
  const drive = useDriveTime({
    enabled: true,
    date: chosenDate,
    pumpId: chosenPump && chosenPump !== "unassigned" ? chosenPump : null,
    startHour: startMinutes / 60,
    destination: watch("jobSite") ?? "",
    linked: startingPoint.isLinked,
    ignoreId: order?.jobId,
    operatorId: watch("assignedOperator") !== "unassigned" ? watch("assignedOperator") : undefined,
  });

  const handleCreateOrder = (data: NewOrderFormValues) => {
    if (startingPoint.isLoading) {
      toast.info("Checking the pump's other jobs", { description: "Try again in a moment." });
      return;
    }
    if (startingPoint.previous && !startingPoint.value) {
      setStartingPointMissing(true);
      toast.error("One more answer needed", { description: "Choose where the operator starts from." });
      return;
    }
    // The warning about too little time to drive from that job needs Google's answer first.
    if (startingPoint.isLinked && drive.state === "loading") {
      toast.info("Getting the drive time from Google", { description: "Try again in a moment." });
      return;
    }
    const pumpId = data.assignedPump !== "unassigned" ? data.assignedPump : null;
    const operatorId = data.assignedOperator !== "unassigned" ? data.assignedOperator : null;
    const contact = contactChoices.find((c) => c.name === data.jobContact);
    // An edit keeps the saved contact when its name is unchanged, even if they are no longer listed.
    const contactId = contact?.id ?? (order && data.jobContact === order.customerContact ? order.contactId : null);
    const savedSite = siteChoices.find((site) => site.address === data.jobSite);

    const payload = {
      customerId: selectedCustomer?.id ?? "",
      jobSiteId: savedSite?.id ?? null,
      siteLabel: data.jobSite,
      ...siteCoordsPayload(savedSite ? null : siteCoords),
      jobName: data.jobName ?? "",
      pourType: data.pourType,
      supplierName: data.supplier ?? "",
      date: data.date,
      pourTime: data.pourTime,
      arriveBy: data.arriveBy,
      estimatedFinish: data.estimatedFinish,
      prepMinutes: parseMinutes(data.prepDuration),
      pumpMinutes: parseMinutes(data.pumpingDuration),
      cleanupMinutes: parseMinutes(data.cleanupDuration),
      estimatedYards: Number(data.estimatedVolume) || 0,
      minPumpSize: data.minPumpSize,
      linesOnSite: data.linesOnSite,
      purchaseOrder: data.purchaseOrder ?? "",
      collectOnDelivery: data.collectOnDelivery,
      customerNotes: data.customerDetails ?? "",
      siteInstructions: data.operatorInstructions ?? "",
      internalNote: data.internalNote ?? "",
      billingService: billingServiceOptions.find((o) => o.value === data.billingService)?.label ?? "",
      bookingStatus: toBookingStatus(data.status),
      contactId,
      equipmentId: pumpId,
      employeeId: operatorId,
      linkedToPrevious: startingPoint.linkedToPrevious,
      maxPumpSize,
      unfoldSide,
      pipeFittingSize: isPipeFill(data.pourType) ? pipeFittingSize.trim() : "",
      extraItems: rowsToItems(extraItems),
      secondEmployeeId: showSecondOperator && secondOperatorId !== "unassigned" ? secondOperatorId : null,
      // A new order without a branch takes its truck's; an edit sends one only when it changed.
      ...(branchId !== TRUCK_BRANCH && branchId !== savedBranchId ? { branchId } : {}),
    };

    const save = (times?: { pourTime: string; arriveBy: string; estimatedFinish: string }) =>
      startSaving(async () => {
      await ensureSupplier(data.supplier ?? "", options.suppliers);
      if (order) {
        const result = await updateOrder({ ...payload, ...times, id: order.jobId, version: order.version });
        if (!reportAction(result, { entity: "order", refresh: () => router.refresh() })) return;
        toast.success("Order changes saved", { description: `${order.id} updated.` });
        leave();
        return;
      }
      const result = await createOrder({ ...payload, ...times });
      if (!reportAction(result, { entity: "order", refresh: () => router.refresh() })) return;
      toast.success("Order created", {
        description: `${selectedCustomer?.name ?? ""} • ${result.data.job_number} saved as ${data.status}.`,
      });
      router.push(backHref);
      });

    // Too little drive time from the pump's other job: ask before saving.
    const prepMins = parseMinutes(data.prepDuration);
    const leftInPlace =
      !!order &&
      keepsTravelPlacement(
        {
          pumpId: order.pumpId,
          date: order.serviceDateIso,
          pour: order.pourTime,
          site: order.jobSiteAddress,
          totalMinutes: Math.round((order.adjustedPrep + order.adjustedPour + order.adjustedCleanup) * 60),
        },
        { pumpId, date: data.date, pour: data.pourTime, site: data.jobSite, totalMinutes: endMinutes - startMinutes },
      );
    const travel = pumpId && !leftInPlace
      ? findTravelClash(startingPoint.blocks, {
          pumpId,
          startHour: startMinutes / 60,
          durationHours: Math.max(0.25, (endMinutes - startMinutes) / 60),
          prepHours: prepMins / 60,
          travelMinutes: drive.state === "ready" ? drive.minutes : 0,
          linked: startingPoint.isLinked,
          ignoreId: order?.jobId,
        })
      : null;
    if (travel) {
      setPendingTravel({
        save,
        pump: parseMinutes(data.pumpingDuration),
        prep: prepMins,
        cleanup: parseMinutes(data.cleanupDuration),
        suggestedPour: travel.suggestedPourHour === null ? null : clockFromHour(travel.suggestedPourHour),
        clash: {
          kind: travel.kind,
          customerName: selectedCustomer?.name ?? "",
          otherCustomerName: travel.other.customerName,
          otherOrderNumber: travel.other.orderNumber,
          gapMinutes: travel.gapMinutes,
          travelMinutes: travel.travelMinutes,
          suggestedPourClock: travel.suggestedPourHour === null ? null : clockFromHour(travel.suggestedPourHour),
          chosenPourClock: data.pourTime,
        },
      });
      return;
    }
    save();
  };

  const answerTravel = (moveToSuggested: boolean) => {
    if (!pendingTravel) return;
    const { save, suggestedPour, prep, pump, cleanup } = pendingTravel;
    setPendingTravel(null);
    if (!moveToSuggested || !suggestedPour) {
      save();
      return;
    }
    const pourMins = parseTimeToMinutes(suggestedPour);
    setValue("pourTime", suggestedPour, { shouldValidate: true });
    updateCalculatedTimes(suggestedPour, getValues("prepDuration"), getValues("pumpingDuration"), getValues("cleanupDuration"));
    save({
      pourTime: suggestedPour,
      arriveBy: formatMinutesToTime(pourMins - prep),
      estimatedFinish: formatMinutesToTime(pourMins + pump + cleanup),
    });
  };

  const onError = () => {
    toast.error("Form Validation Error", {
      description: "Please fix all required fields highlighted in red below.",
    });
  };

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5">
      {/* ── Breadcrumb ── */}
      <nav className="flex items-center gap-1.5 text-xs text-slate-500">
        <Link
          href={backHref}
          className="hover:text-slate-900 transition-colors font-medium"
        >
          {backLabel}
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-semibold text-slate-900">
          {isEdit ? "Edit" : "New order"}
        </span>
      </nav>

      {/* ── Top Header Bar ── */}
      {/* Phone: title and status only, the buttons are at the end of the form. Wider: the buttons are here too. */}
      <div className="flex flex-wrap items-center gap-3 sm:gap-4">
        <h1 className="flex-1 min-w-0 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
          {order ? `Edit order · ${order.id}` : "New order"}
        </h1>

        <div className="contents sm:flex sm:items-center sm:gap-3">
          {/* Status Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600 shrink-0">
            <span className="font-medium hidden sm:inline">Status:</span>
            <div className="w-36 sm:w-44">
              <AppSelect
                size="sm"
                value={watch("status")}
                onChange={(val) => setValue("status", val as EditableOrderStatus)}
                options={[...EDITABLE_ORDER_STATUSES]}
              />
            </div>
          </div>

          <div className="hidden gap-2 sm:flex sm:items-center shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={leave}
              className="h-9 px-4 rounded-lg border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
            >
              Cancel
            </Button>

            <Button
              form="full-order-form"
              type="submit"
              disabled={isSaving}
              className="h-9 px-5 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-2xs transition-all cursor-pointer active:scale-98 shrink-0 whitespace-nowrap"
            >
              {isSaving ? "Saving..." : isEdit ? "Save changes" : "Create order"}
            </Button>
          </div>
        </div>
      </div>

      {/* ── Validation Warning Alert (if errors exist) ── */}
      {hasErrors && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 shadow-2xs">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span className="font-semibold">
            Please fill in the required fields highlighted in red below before {isEdit ? "saving" : "creating your order"}.
          </span>
        </div>
      )}

      {/* ── Main Form Form Element ── */}
      <form
        id="full-order-form"
        onSubmit={handleSubmit(handleCreateOrder, onError)}
        noValidate
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* ════ LEFT COLUMN ════ */}
          <div className="space-y-5">
            {/* 1. Customer & site Card */}
            <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Customer & site
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Customer */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Customer <span className="text-red-500">*</span>
                  </label>
                  <AppSelect
                    value={watch("customer")}
                    onChange={handleCustomerChange}
                    options={[
                      ...customerChoices(customers.filter((c) => !c.inactive || c.id === watch("customer"))),
                      {
                        value: NEW_CUSTOMER,
                        label: "Add new customer",
                        description: "Keeps your order as it is",
                        icon: UserPlus,
                        variant: "action" as const,
                      },
                    ]}
                    placeholder="Select customer *"
                    icon={Search}
                    error={Boolean(errors.customer)}
                  />
                  {errors.customer && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.customer.message}
                    </p>
                  )}
                </div>

                {/* Job contact */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Job contact
                  </label>
                  <AppSelect
                    value={watch("jobContact") || ""}
                    onChange={(val) => {
                      if (val === NEW_CONTACT) {
                        setIsAddContactOpen(true);
                        return;
                      }
                      setValue("jobContact", val === NO_CONTACT ? "" : val);
                    }}
                    placeholder={selectedCustomer ? "No contact" : "Pick a customer first"}
                    disabled={!selectedCustomer}
                    options={[
                      ...(selectedCustomer ? [{ value: NO_CONTACT, label: "No contact" }] : []),
                      ...contactChoices.map((c) => ({
                        value: c.name,
                        label: c.name,
                        description: c.role || undefined,
                      })),
                      ...(selectedCustomer
                        ? [
                            {
                              value: NEW_CONTACT,
                              label: "Add new contact",
                              description: `For ${selectedCustomer.name}`,
                              icon: UserPlus,
                              variant: "action" as const,
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>

              {/* Job site */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Town or site address <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10.5px] text-amber-700 font-medium">Town required for dispatch</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <SiteCombobox
                      value={watch("jobSite")}
                      onChange={(value) => setValue("jobSite", value, { shouldValidate: true })}
                      onCoordsChange={setSiteCoords}
                      sites={siteChoices}
                      error={Boolean(errors.jobSite)}
                      placeholder="Enter town, cross streets, or street address"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!selectedCustomer) {
                        toast.info("Pick a customer first");
                        return;
                      }
                      setIsAddSiteOpen(true);
                    }}
                    className="h-9 px-3 text-xs font-medium text-slate-700 border-slate-200 hover:bg-slate-50 gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New site</span>
                  </Button>
                </div>
                {errors.jobSite && (
                  <p className="text-[11px] text-red-500 font-medium mt-1">
                    {errors.jobSite.message}
                  </p>
                )}
                <PowerLinesToggle checked={linesOnSite} onCheckedChange={changeLinesOnSite} className="mt-2.5" />
              </div>

              {/* Job name / lot */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Job name / lot
                </label>
                <input
                  type="text"
                  {...register("jobName")}
                  placeholder="Optional"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-brand placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* 2. Pour details Card */}
            <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Pour details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {/* Concrete supplier (Optional) */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1 whitespace-nowrap">
                    Concrete supplier
                  </label>
                  <SupplierCombobox
                    value={watch("supplier") ?? ""}
                    onChange={(value) => setValue("supplier", value)}
                    suppliers={options.suppliers}
                    placeholder="Search or type a supplier"
                    className="h-9"
                  />
                  {errors.supplier && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.supplier.message}
                    </p>
                  )}
                </div>

                {/* Estimated volume */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1 whitespace-nowrap">
                    Estimated volume
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      step={5}
                      {...register("estimatedVolume", {
                        // Volume sets how long the pour takes; the arrival and finish times follow.
                        onChange: (e) => {
                          const pumping = formatDuration(pumpMinutesFor(Number(e.target.value)));
                          setValue("pumpingDuration", pumping);
                          updateCalculatedTimes(getValues("pourTime"), getValues("prepDuration"), pumping, getValues("cleanupDuration"));
                        },
                      })}
                      placeholder="e.g. 80"
                      className={cn(
                        "w-full h-9 pl-3 pr-14 rounded-lg border bg-white text-xs outline-none transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                        errors.estimatedVolume
                          ? "border-red-500 focus:border-red-500 text-red-900 bg-red-50/20"
                          : "border-slate-200 text-slate-900 focus:border-brand placeholder:text-slate-400"
                      )}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 pointer-events-none select-none">
                      {volumeUnit.label}
                    </span>
                  </div>
                  {errors.estimatedVolume && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.estimatedVolume.message}
                    </p>
                  )}
                </div>

                {/* Pour type */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1 whitespace-nowrap">
                    Pour type <span className="text-red-500">*</span>
                  </label>
                  <AppSelect
                    value={watch("pourType")}
                    onChange={(val) => setValue("pourType", val, { shouldValidate: true })}
                    placeholder="Select type"
                    options={pourTypeChoices}
                    error={Boolean(errors.pourType)}
                  />
                  {errors.pourType && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.pourType.message}
                    </p>
                  )}
                </div>

                {isPipeFill(watch("pourType")) && (
                  <PipeFittingSizeField value={pipeFittingSize} onChange={setPipeFittingSize} />
                )}
              </div>

            </div>

            {/* 3. Equipment & supplies Card */}
            <EquipmentSuppliesCard rows={extraItems} onChange={setExtraItems} inventory={options.inventory} />

            {/* 4. Order notes: who sees each one */}
            <OrderNotesCard
              jobsiteInstructions={watch("operatorInstructions") ?? ""}
              onJobsiteInstructionsChange={(value) => setValue("operatorInstructions", value)}
              customerNote={watch("customerDetails") ?? ""}
              onCustomerNoteChange={(value) => setValue("customerDetails", value)}
              dispatchNote={watch("internalNote") ?? ""}
              onDispatchNoteChange={(value) => setValue("internalNote", value)}
            />
          </div>

          {/* ════ RIGHT COLUMN ════ */}
          <div className="space-y-5">
            {/* 1. Date & timing Card */}
            <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Date & timing
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Date */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Date <span className="text-red-500">*</span>
                  </label>
                  <DatePicker
                    ariaLabel="Pour date"
                    size="sm"
                    value={watch("date")}
                    onChange={(value) => setValue("date", value, { shouldValidate: true })}
                  />
                  {errors.date && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.date.message}
                    </p>
                  )}
                </div>

                {/* Pour time */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Pour time <span className="text-red-500">*</span>
                  </label>
                  <AppSelect
                    value={watch("pourTime")}
                    onChange={(val) => {
                      setValue("pourTime", val, { shouldValidate: true });
                      updateCalculatedTimes(val, getValues("prepDuration"), getValues("pumpingDuration"), getValues("cleanupDuration"));
                    }}
                    icon={Clock}
                    options={ALL_TIME_OPTIONS}
                    error={Boolean(errors.pourTime)}
                  />
                  {errors.pourTime && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.pourTime.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Arrive by & Estimated finish */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Arrive by
                    </label>
                    <span className="text-[10px] font-semibold text-brand bg-brand-light px-1.5 py-0.2 rounded">
                      Auto
                    </span>
                  </div>
                  <AppSelect
                    value={watch("arriveBy") || "8:30 AM"}
                    onChange={(val) => setValue("arriveBy", val, { shouldValidate: true })}
                    icon={Clock}
                    options={ALL_TIME_OPTIONS}
                    error={Boolean(errors.arriveBy)}
                  />
                  {errors.arriveBy && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.arriveBy.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Estimated finish
                    </label>
                    <span className="text-[10px] font-semibold text-brand bg-brand-light px-1.5 py-0.2 rounded">
                      Auto
                    </span>
                  </div>
                  <AppSelect
                    value={watch("estimatedFinish") || "11:30 AM"}
                    onChange={(val) => setValue("estimatedFinish", val, { shouldValidate: true })}
                    icon={Clock}
                    options={ALL_TIME_OPTIONS}
                    error={Boolean(errors.estimatedFinish)}
                  />
                  {errors.estimatedFinish && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.estimatedFinish.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Durations Row: Setup, Pumping, Cleanup */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">
                    Setup
                  </label>
                  <AppSelect
                    size="sm"
                    value={watch("prepDuration")}
                    onChange={(val) => {
                      setValue("prepDuration", val);
                      updateCalculatedTimes(getValues("pourTime"), val, getValues("pumpingDuration"), getValues("cleanupDuration"));
                    }}
                    options={["15 min", "30 min", "45 min", "1 hr"]}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">
                    Pumping
                  </label>
                  <AppSelect
                    size="sm"
                    value={watch("pumpingDuration")}
                    onChange={(val) => {
                      setValue("pumpingDuration", val);
                      updateCalculatedTimes(getValues("pourTime"), getValues("prepDuration"), val, getValues("cleanupDuration"));
                    }}
                    options={pumpingOptions}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 block mb-1">
                    Cleanup
                  </label>
                  <AppSelect
                    size="sm"
                    value={watch("cleanupDuration")}
                    onChange={(val) => {
                      setValue("cleanupDuration", val);
                      updateCalculatedTimes(getValues("pourTime"), getValues("prepDuration"), getValues("pumpingDuration"), val);
                    }}
                    options={["15 min", "30 min", "45 min", "1 hr"]}
                  />
                </div>

              </div>

              <p className="text-[10.5px] text-slate-400 leading-tight">
                Arrival and finish are worked out from these times. Travel time is added on the schedule.
              </p>
            </div>

            {/* 2. Pump & crew Card */}
            <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Pump & crew
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Minimum pump size
                  </label>
                  <AppSelect
                    value={watch("minPumpSize")}
                    onChange={(val) => setValue("minPumpSize", val, { shouldValidate: true })}
                    options={pumpSizeOptions}
                    placeholder="Select minimum pump size"
                    error={Boolean(errors.minPumpSize)}
                  />
                  {errors.minPumpSize && (
                    <p className="text-[11px] text-red-500 font-medium mt-1">
                      {errors.minPumpSize.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Maximum pump size
                  </label>
                  <AppSelect
                    value={maxPumpSize}
                    onChange={(v) => setMaxPumpSize(v === NO_MAX_PUMP_SIZE ? "" : v)}
                    options={[{ value: NO_MAX_PUMP_SIZE, label: "No limit" }, ...pumpSizeOptions]}
                    placeholder="Select maximum pump size"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Unfold side
                  </label>
                  <UnfoldSideSelect value={unfoldSide} onChange={setUnfoldSide} />
                </div>
              </div>

              {/* Billing service */}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Billing service
                </label>
                <AppSelect
                  value={watch("billingService")}
                  onChange={(val) => setValue("billingService", val, { shouldValidate: true })}
                  placeholder="Select billing service"
                  options={billingServiceOptions}
                  error={Boolean(errors.billingService)}
                />
                {errors.billingService ? (
                  <p className="text-[11px] text-red-500 font-medium mt-1">
                    {errors.billingService.message}
                  </p>
                ) : (
                  <p className="text-[10.5px] text-slate-400 mt-1 leading-tight">
                    Rate taken from the pump. Invoicing and rate cards come in a later release.
                  </p>
                )}
              </div>

              {/* Assigned pump & Operator */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Assigned pump
                  </label>
                  <AppSelect
                    value={watch("assignedPump")}
                    onChange={(val) => {
                      setValue("assignedPump", val);
                      // Swap in the pump's default operator, or clear it when it has none.
                      const defaultId = options.pumps.find((p) => p.id === val)?.defaultOperatorId;
                      setValue(
                        "assignedOperator",
                        options.operators.find((o) => o.id === defaultId)?.id ?? "unassigned",
                      );
                    }}
                    options={[{ value: "unassigned", label: "Unassigned" }, ...options.pumps.map((p) => ({ value: p.id, label: p.label }))]}
                  />
                </div>

                {clash && (
                  <p className="sm:col-span-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                    <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                    <span>
                      {clashPump?.code ?? "This pump"} already has {clash.customerName} ({clash.orderNumber}){" "}
                      {clashTimeLabel(clash)}. You can still save this order.
                    </span>
                  </p>
                )}

                {startingPoint.previous && (
                  <StartingPointField
                    previous={startingPoint.previous}
                    value={startingPoint.value}
                    onChange={startingPoint.choose}
                    drive={drive}
                    showError={startingPointMissing}
                    className="sm:col-span-2"
                  />
                )}

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Operator
                  </label>
                  <AppSelect
                    value={watch("assignedOperator")}
                    onChange={(val) => setValue("assignedOperator", val)}
                    options={[
                      { value: "unassigned", label: "Unassigned" },
                      ...operatorSelectOptions(options.operators, order?.operatorId ? { id: order.operatorId, name: order.assignedOperator } : null),
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowSecondOperator((on) => !on);
                      setSecondOperatorId("unassigned");
                    }}
                    className="text-[11px] text-brand hover:underline font-medium mt-1 inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    {showSecondOperator ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                    <span>{showSecondOperator ? "Remove additional operator" : "Additional operator"}</span>
                  </button>
                  {showSecondOperator && (
                    <div className="mt-2">
                      <label className="text-xs font-semibold text-slate-700 block mb-1">Additional operator</label>
                      <AppSelect
                        value={secondOperatorId}
                        onChange={setSecondOperatorId}
                        options={[
                          { value: "unassigned", label: "None" },
                          ...operatorSelectOptions(
                            options.operators,
                            order?.secondOperatorId ? { id: order.secondOperatorId, name: order.secondOperatorName } : null,
                          ).filter((o) => o.value !== watch("assignedOperator")),
                        ]}
                      />
                    </div>
                  )}
                </div>

                {/* The branch the order is for: it shows on that branch's board and on its truck's */}
                {options.branches.length > 1 && (
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Branch</label>
                    <AppSelect
                      value={branchId}
                      onChange={setBranchId}
                      options={[
                        ...(branchId === TRUCK_BRANCH ? [{ value: TRUCK_BRANCH, label: "Truck's branch" }] : []),
                        ...options.branches.map((b) => ({ value: b.id, label: b.name })),
                      ]}
                    />
                    <p className="text-[10.5px] text-slate-400 mt-1 leading-tight">
                      Shows on this branch&apos;s schedule and on its truck&apos;s.
                    </p>
                  </div>
                )}
              </div>

            </div>

            {/* 3. Billing & labels Card */}
            <div className="p-5 rounded-2xl border border-slate-200/90 bg-white shadow-2xs space-y-4">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Billing & labels
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Purchase order
                  </label>
                  <input
                    type="text"
                    {...register("purchaseOrder")}
                    placeholder="Optional"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 outline-none focus:border-brand placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Collect on delivery
                  </label>
                  <div className="pt-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={collectOnDelivery}
                      onClick={toggleCollectOnDelivery}
                      className={cn(
                        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out outline-none",
                        collectOnDelivery ? "bg-brand" : "bg-slate-200"
                      )}
                    >
                      <span
                        className={cn(
                          "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out",
                          collectOnDelivery ? "translate-x-4" : "translate-x-0"
                        )}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      {/* ── Bottom Bar ── */}
      <div className="p-4 rounded-xl border border-slate-200/90 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Info className="h-4 w-4 text-slate-400 shrink-0" />
          <span>
            {isEdit
              ? "Changes are saved to this order."
              : "New orders are Pending until the customer or dispatch confirms them."}
          </span>
        </div>

        {/* On a phone the buttons stack full width, the main one on top, as on the quick order form. */}
        <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={leave}
            className="h-11 w-full px-4 sm:h-9 sm:w-auto rounded-lg border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
          >
            Cancel
          </Button>

          <Button
            form="full-order-form"
            type="submit"
            disabled={isSaving}
            className="h-11 w-full px-5 sm:h-9 sm:w-auto rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-2xs transition-all cursor-pointer active:scale-98 shrink-0 whitespace-nowrap"
          >
            {isSaving ? "Saving..." : isEdit ? "Save changes" : "Create order"}
          </Button>
        </div>
      </div>

      {/* Add a job site for the chosen customer without leaving the order form */}
      {isAddSiteOpen && selectedCustomer && (
        <JobSiteDialog
          open
          onOpenChange={setIsAddSiteOpen}
          customerId={selectedCustomer.id}
          customerName={selectedCustomer.name}
          onCreated={(site) => {
            setAddedSites((prev) => [...prev, { customerId: selectedCustomer.id, site }]);
            setValue("jobSite", site.address, { shouldValidate: true });
            setSiteCoords(null);
          }}
        />
      )}

      {/* Add a customer without leaving the order form */}
      <TravelClashDialog
        clash={pendingTravel?.clash ?? null}
        onMove={() => answerTravel(true)}
        onKeep={() => answerTravel(false)}
        onCancel={() => setPendingTravel(null)}
      />
      <QuickCustomerDialog
        customers={customers}
        open={isAddCustomerOpen}
        onOpenChange={setIsAddCustomerOpen}
        onCreated={(created) => {
          setAddedCustomers((prev) => [...prev, { id: created.id, name: created.name, contacts: [], sites: [] }]);
          setValue("customer", created.id, { shouldValidate: true });
          setValue("jobContact", "");
        }}
        onReload={() => router.refresh()}
      />

      {/* Add a contact for the chosen customer without leaving the order form */}
      {selectedCustomer && (
        <QuickContactDialog
          open={isAddContactOpen}
          onOpenChange={setIsAddContactOpen}
          customerId={selectedCustomer.id}
          customerName={selectedCustomer.name}
          onCreated={(created) => {
            setAddedContacts((prev) => [...prev, { customerId: selectedCustomer.id, contact: created }]);
            setValue("jobContact", created.name);
          }}
          onReload={() => router.refresh()}
        />
      )}
    </div>
  );
}
