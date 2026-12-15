"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  Save,
  Truck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import type { AdminOrder } from "@/lib/data/admin-orders";
import {
  COURIER_PRESET_OPTIONS,
  getOrderPaymentLabel,
  hasPrintedShippingLabel,
} from "@/lib/order-state";
import {
  adminKeys,
  adminOrderDetailQueryOptions,
} from "@/lib/queries/admin";
import {
  recordShippingLabelPrints,
  updateOrderCourierDetails,
} from "@/actions/admin-orders";
import ShippingLabel from "@/components/admin/ShippingLabel";

export interface BulkPdfSession {
  mode: "today_pending" | "selected" | "filtered";
  filterLabel?: string;
  pdfUrl: string;
  filename: string;
  includedOrderIds: string[];
  includedOrderNumbers: string[];
  excludedOrderNumbers: string[];
  requestId: string;
}

function getInitialCourierSelection(courierName?: string): {
  preset: (typeof COURIER_PRESET_OPTIONS)[number];
  custom: string;
} {
  const clean = (courierName || "").trim();
  if (clean === "India Post") return { preset: "India Post", custom: "" };
  if (clean === "Delhivery") return { preset: "Delhivery", custom: "" };
  if (clean === "Other") return { preset: "Other", custom: "" };
  if (clean.length > 0) return { preset: "Other", custom: clean };
  return { preset: "India Post", custom: "" };
}

function SingleLabelStudioBody({
  order,
  labelEligibility,
  onOrderUpdated,
}: {
  order: AdminOrder;
  labelEligibility: { eligible: boolean; reason: string | null };
  onOrderUpdated: () => void;
}) {
  const initialCourier = getInitialCourierSelection(order.courierName);
  const [courierPreset, setCourierPreset] = useState<
    (typeof COURIER_PRESET_OPTIONS)[number]
  >(initialCourier.preset);
  const [customCourier, setCustomCourier] = useState(initialCourier.custom);
  const [courierTracking, setCourierTracking] = useState(
    order.courierTrackingNumber || ""
  );
  const [activeRequestId, setActiveRequestId] = useState<string>(() =>
    crypto.randomUUID()
  );
  const [awaitingPrintConfirm, setAwaitingPrintConfirm] = useState(false);
  const [isOpeningPdf, setIsOpeningPdf] = useState(false);

  const alreadyPrinted = hasPrintedShippingLabel(order);

  const effectiveCourierName =
    courierPreset === "Other"
      ? customCourier.trim() || "Other"
      : courierPreset;

  const courierMutation = useMutation({
    mutationFn: () =>
      updateOrderCourierDetails(
        order._id,
        effectiveCourierName,
        courierTracking.trim()
      ),
    onSuccess: (res) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to update courier details");
        return;
      }
      toast.success("Courier details saved to shipping label");
      onOrderUpdated();
    },
    onError: () => {
      toast.error("Failed to save courier details");
    },
  });

  const recordPrintMutation = useMutation({
    mutationFn: (requestId: string) =>
      recordShippingLabelPrints({
        orderIds: [order._id],
        requestId,
        allowReprint: alreadyPrinted,
      }),
    onSuccess: (res) => {
      if (!res?.success) {
        toast.error(res?.error || "Could not record shipping label print");
        return;
      }
      setAwaitingPrintConfirm(false);
      setActiveRequestId(crypto.randomUUID());
      toast.success(
        alreadyPrinted
          ? "Reprint count recorded"
          : "Order marked as printed (Ready to Dispatch)"
      );
      onOrderUpdated();
    },
    onError: () => {
      toast.error("Failed to update label print history");
    },
  });

  const pdfActionMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/orders/labels/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "single",
          orderId: order._id,
          allowReprint: true,
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || "Failed to generate 4x6 shipping label PDF");
      }

      const blob = await res.blob();
      const orderNum = (order.orderNumber || order._id).replace(/[^A-Za-z0-9_-]/g, "");
      return {
        blobUrl: URL.createObjectURL(blob),
        filename: `${orderNum}.pdf`,
      };
    },
    onSuccess: ({ blobUrl, filename }) => {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      setAwaitingPrintConfirm(true);
      toast.info("4×6 PDF downloaded — confirm below only if it printed cleanly");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to generate shipping label PDF");
    },
  });

  const handleOpenPdfClick = () => {
    if (isOpeningPdf || !labelEligibility.eligible) return;
    setIsOpeningPdf(true);
    const orderNum = (order.orderNumber || order._id).replace(/[^A-Za-z0-9_-]/g, "");
    const preWindow = window.open("", "_blank");
    if (preWindow) {
      preWindow.document.title = orderNum;
      preWindow.document.body.innerHTML =
        '<p style="font-family:sans-serif;padding:24px;">Generating 4x6 shipping label PDF...</p>';
    }

    fetch("/api/admin/orders/labels/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "single",
        orderId: order._id,
        allowReprint: true,
      }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || "Failed to generate 4x6 PDF");
        }
        return res.blob();
      })
      .then((blob) => {
        const blobUrl = URL.createObjectURL(blob);
        if (preWindow && !preWindow.closed) {
          preWindow.location.replace(blobUrl);
          setAwaitingPrintConfirm(true);
          toast.info("4×6 PDF opened — confirm below once printed cleanly");
          setTimeout(() => URL.revokeObjectURL(blobUrl), 120_000);
        } else {
          URL.revokeObjectURL(blobUrl);
          toast.error("Popup window was blocked or closed before PDF loaded — use Download PDF.");
        }
      })
      .catch((err: unknown) => {
        if (preWindow && !preWindow.closed) preWindow.close();
        toast.error(
          err instanceof Error ? err.message : "Failed to generate shipping label PDF"
        );
      })
      .finally(() => {
        setIsOpeningPdf(false);
      });
  };

  const handleThermalDomPrint = () => {
    if (!labelEligibility.eligible) return;

    const previousTitle = document.title;
    const printTitle = (order.orderNumber || order._id).replace(/[^A-Za-z0-9_-]/g, "");

    const cleanup = () => {
      document.body.classList.remove("printing-shipping-label");
      document.title = previousTitle;
      window.removeEventListener("afterprint", handleAfterPrint);
    };

    const handleAfterPrint = () => {
      cleanup();
      // Browsers fire afterprint on Cancel/Back as well as Print, so never
      // auto-mark printed here — ask admin to confirm below instead.
      setAwaitingPrintConfirm(true);
    };

    window.addEventListener("afterprint", handleAfterPrint);
    document.title = printTitle;
    document.body.classList.add("printing-shipping-label");

    try {
      window.print();
    } catch {
      cleanup();
      toast.error("Browser print dialog could not be opened");
    }
  };

  const handleDiscardPrintAttempt = () => {
    setAwaitingPrintConfirm(false);
    setActiveRequestId(crypto.randomUUID());
    toast.info(
      alreadyPrinted
        ? "Reprint skipped — print count unchanged"
        : "Kept order as Pending — label remains printable"
    );
  };

  const previewOrder: AdminOrder = {
    ...order,
    courierName: effectiveCourierName,
    courierTrackingNumber: courierTracking.trim(),
  };

  const printCount = order.shippingLabelPrintCount ?? 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Controls & Courier Details */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-gray-400`}>
              Print Status
            </span>
            <span
              className={`${tx.className} text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                printCount > 0
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              {printCount > 0 ? `Printed ${printCount}×` : "Unprinted"}
            </span>
          </div>
          {order.shippingLabelPrintedAt && (
            <p className={`${tx.className} text-xs text-gray-500`}>
              Last printed:{" "}
              {new Date(order.shippingLabelPrintedAt).toLocaleString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
          <p className={`${tx.className} text-[11px] text-gray-500`}>
            Payment:{" "}
            <span className="font-bold text-[#15161b]">
              {getOrderPaymentLabel(order)}
            </span>{" "}
            · Note: Opening or downloading a label leaves the order Pending until you confirm it printed cleanly (marking Printed locks customer cancellation).
          </p>
        </div>

        {!labelEligibility.eligible && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
            <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
            <div>
              <p className={`${tx.className} text-xs font-bold uppercase tracking-wider text-red-700`}>
                Label Printing Blocked
              </p>
              <p className={`${tx.className} text-xs text-red-600 mt-1`}>
                {labelEligibility.reason}
              </p>
            </div>
          </div>
        )}

        {/* Courier Manual Details */}
        <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-3">
          <div className="flex items-center gap-2">
            <Truck size={14} className="text-[#c25b5e]" />
            <h4 className={`${tx.className} text-xs font-bold uppercase tracking-widest text-[#15161b]`}>
              Courier Details (Optional)
            </h4>
          </div>
          <p className={`${tx.className} text-[11px] text-gray-500`}>
            Printed separately from your internal ORAKE Code 128 barcode.
          </p>

          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5`}>
              Courier Partner
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {COURIER_PRESET_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  disabled={!labelEligibility.eligible}
                  onClick={() => setCourierPreset(option)}
                  className={`${tx.className} py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                    courierPreset === option
                      ? "bg-[#15161b] text-white border-[#15161b]"
                      : "bg-white text-gray-600 border-gray-200 hover:border-gray-400"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          {courierPreset === "Other" && (
            <div>
              <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
                Custom Courier Name
              </label>
              <input
                type="text"
                value={customCourier}
                disabled={!labelEligibility.eligible}
                onChange={(e) => setCustomCourier(e.target.value)}
                placeholder="e.g. Blue Dart / DTDC"
                maxLength={60}
                className={`${tx.className} w-full bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs focus:border-[#c25b5e] focus:outline-none disabled:bg-gray-100 disabled:text-gray-400`}
              />
            </div>
          )}

          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              Courier Tracking Number (Optional)
            </label>
            <input
              type="text"
              value={courierTracking}
              disabled={!labelEligibility.eligible}
              onChange={(e) => setCourierTracking(e.target.value)}
              placeholder="e.g. DL123456789IN"
              maxLength={80}
              className={`${tx.className} w-full bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs font-mono focus:border-[#c25b5e] focus:outline-none disabled:bg-gray-100 disabled:text-gray-400`}
            />
          </div>

          <button
            type="button"
            disabled={courierMutation.isPending || !labelEligibility.eligible}
            onClick={() => courierMutation.mutate()}
            className={`${tx.className} w-full flex items-center justify-center gap-2 bg-white hover:bg-gray-100 border border-gray-200 text-[#15161b] py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {courierMutation.isPending ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Save size={13} />
            )}
            Save Courier Info
          </button>
        </div>

        {/* Print Actions */}
        {labelEligibility.eligible && (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={recordPrintMutation.isPending}
              onClick={handleThermalDomPrint}
              className={`${tx.className} w-full flex items-center justify-center gap-2 bg-[#c25b5e] hover:bg-[#de3e4f] text-white py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-[#c25b5e]/20 transition-colors disabled:opacity-50`}
            >
              <Printer size={15} />
              {alreadyPrinted ? "Reprint 4×6 Thermal Label" : "Print 4×6 Thermal Label"}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isOpeningPdf || pdfActionMutation.isPending || recordPrintMutation.isPending}
                onClick={handleOpenPdfClick}
                className={`${tx.className} flex items-center justify-center gap-1.5 bg-[#15161b] hover:bg-gray-800 text-white py-2.5 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50`}
              >
                {isOpeningPdf ? <Loader2 size={13} className="animate-spin" /> : <ExternalLink size={13} />}
                Open PDF
              </button>
              <button
                type="button"
                disabled={isOpeningPdf || pdfActionMutation.isPending || recordPrintMutation.isPending}
                onClick={() => pdfActionMutation.mutate()}
                className={`${tx.className} flex items-center justify-center gap-1.5 bg-white hover:bg-gray-100 border border-gray-200 text-[#15161b] py-2.5 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50`}
              >
                {pdfActionMutation.isPending ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Download size={13} />
                )}
                Download PDF
              </button>
            </div>

            {awaitingPrintConfirm && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5">
                <div>
                  <p className={`${tx.className} text-xs font-bold uppercase tracking-wider text-amber-900`}>
                    {alreadyPrinted
                      ? "Did the reprint come out cleanly?"
                      : "Did the label print cleanly?"}
                  </p>
                  <p className={`${tx.className} text-[11px] text-amber-800 mt-0.5 leading-relaxed`}>
                    {alreadyPrinted
                      ? "Only increment the print count if the label actually printed."
                      : "If you cancelled or went back in the print dialog, choose No / Cancelled so the order stays Pending."}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={recordPrintMutation.isPending}
                    onClick={() => recordPrintMutation.mutate(activeRequestId)}
                    className={`${tx.className} flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50`}
                  >
                    {recordPrintMutation.isPending ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={13} />
                    )}
                    {alreadyPrinted ? "Yes, Record Reprint" : "Yes, Mark Printed"}
                  </button>
                  <button
                    type="button"
                    disabled={recordPrintMutation.isPending}
                    onClick={handleDiscardPrintAttempt}
                    className={`${tx.className} py-2 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 transition-colors disabled:opacity-50`}
                  >
                    No / Cancelled
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right column: Actual 4x6 Preview */}
      <div className="lg:col-span-7 bg-gray-100 rounded-2xl p-4 sm:p-5 overflow-x-auto flex flex-col items-center">
        <p className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-3`}>
          4 × 6 inch (100 × 150 mm) Live Thermal Preview
        </p>
        <div className="max-w-full overflow-x-auto">
          <ShippingLabel id="shipping-label-print-root" order={previewOrder} />
        </div>
      </div>
    </div>
  );
}

export function SingleLabelPrintModal({
  orderId,
  onClose,
  onOrderUpdated,
}: {
  orderId: string | null;
  onClose: () => void;
  onOrderUpdated?: (order: AdminOrder) => void;
}) {
  const queryClient = useQueryClient();

  const onOrderUpdatedRef = useRef(onOrderUpdated);
  useEffect(() => {
    onOrderUpdatedRef.current = onOrderUpdated;
  }, [onOrderUpdated]);

  const { data, isPending, isError, error } = useQuery({
    ...adminOrderDetailQueryOptions(orderId || ""),
    enabled: Boolean(orderId),
  });

  useEffect(() => {
    if (data?.order) {
      onOrderUpdatedRef.current?.(data.order);
    }
  }, [data?.order]);

  if (!orderId) return null;

  const handleOrderUpdated = () => {
    queryClient.invalidateQueries({ queryKey: adminKeys.orderDetail(orderId) });
    queryClient.invalidateQueries({ queryKey: adminKeys.ordersRoot() });
    queryClient.invalidateQueries({ queryKey: adminKeys.todayLabelsSummary() });
  };

  return (
    <div
      className="fixed inset-0 bg-black/65 z-[60] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto modal-scroll shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between z-20">
          <div>
            <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>
              Shipping Label Studio
            </h3>
            {data?.order && (
              <p className={`${tx.className} text-xs font-mono font-bold text-[#c25b5e]`}>
                #{data.order.orderNumber || data.order._id}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shipping label modal"
            className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {isPending ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 size={28} className="animate-spin text-[#c25b5e]" />
              <p className={`${tx.className} text-xs uppercase tracking-widest text-gray-400`}>
                Fetching latest order record from database…
              </p>
            </div>
          ) : isError || !data?.order ? (
            <div className="py-12 text-center space-y-2">
              <AlertTriangle size={28} className="text-red-500 mx-auto" />
              <p className={`${tx.className} text-sm font-semibold text-[#15161b]`}>
                Could not load latest order details
              </p>
              <p className={`${tx.className} text-xs text-gray-400`}>
                {error instanceof Error ? error.message : "Order may have been removed."}
              </p>
            </div>
          ) : (
            <SingleLabelStudioBody
              key={`${data.order._id}-${data.order.courierName || ""}-${data.order.courierTrackingNumber || ""}-${data.order.shippingLabelPrintCount ?? 0}`}
              order={data.order}
              labelEligibility={data.labelEligibility}
              onOrderUpdated={handleOrderUpdated}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function BulkLabelPrintModal({
  session,
  onClose,
  onRecorded,
}: {
  session: BulkPdfSession | null;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const [recordedRequestIds, setRecordedRequestIds] = useState<Set<string>>(
    () => new Set()
  );
  const [awaitingConfirmRequestIds, setAwaitingConfirmRequestIds] = useState<
    Set<string>
  >(() => new Set());

  useEffect(() => {
    const url = session?.pdfUrl;
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [session?.pdfUrl]);

  const recordMutation = useMutation({
    mutationFn: ({
      orderIds,
      requestId,
      allowReprint,
    }: {
      orderIds: string[];
      requestId: string;
      allowReprint: boolean;
    }) => recordShippingLabelPrints({ orderIds, requestId, allowReprint }),
    onSuccess: (res, vars) => {
      if (!res?.success) {
        toast.error(res?.error || "Could not record bulk label print history");
        return;
      }
      setAwaitingConfirmRequestIds((prev) => {
        const next = new Set(prev);
        next.delete(vars.requestId);
        return next;
      });
      setRecordedRequestIds((prev) => new Set(prev).add(vars.requestId));
      onRecorded();
      toast.success(
        `Marked ${res.printedCount ?? vars.orderIds.length} order${
          (res.printedCount ?? vars.orderIds.length) !== 1 ? "s" : ""
        } as printed`
      );
    },
    onError: () => {
      toast.error("Failed to record label print status");
    },
  });

  if (!session) return null;

  const isRecorded = recordedRequestIds.has(session.requestId);
  const isAwaitingConfirm = awaitingConfirmRequestIds.has(session.requestId);

  const markAwaitingConfirm = () => {
    if (isRecorded) return;
    setAwaitingConfirmRequestIds((prev) => new Set(prev).add(session.requestId));
  };

  const clearAwaitingConfirm = () => {
    setAwaitingConfirmRequestIds((prev) => {
      const next = new Set(prev);
      next.delete(session.requestId);
      return next;
    });
    toast.info("Kept batch orders as Pending");
  };

  const confirmBatchPrinted = () => {
    if (isRecorded || recordMutation.isPending) return;
    recordMutation.mutate({
      orderIds: session.includedOrderIds,
      requestId: session.requestId,
      allowReprint: session.mode === "selected" || session.mode === "filtered",
    });
  };

  const handleOpenAndPrintTab = () => {
    const win = window.open(session.pdfUrl, "_blank");
    if (!win) {
      toast.error(
        "Popup blocked — allow popups for this site or click Download Batch PDF."
      );
      return;
    }
    if (!isRecorded) {
      markAwaitingConfirm();
      toast.info("Batch 4×6 PDF opened — confirm below once all labels print cleanly");
    }
  };

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = session.pdfUrl;
    link.download = session.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (!isRecorded) {
      markAwaitingConfirm();
      toast.info("Batch 4×6 PDF downloaded — confirm below once printed");
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/65 z-[60] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto modal-scroll shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between z-20">
          <div>
            <h3 className={`${tf.className} text-xl uppercase tracking-wide text-[#15161b]`}>
              {session.mode === "today_pending"
                ? "Today's Pending Shipping Labels"
                : session.mode === "filtered"
                  ? `Filtered Orders Labels${session.filterLabel ? ` (${session.filterLabel})` : ""}`
                  : "Selected Orders Shipping Labels"}
            </h3>
            <p className={`${tx.className} text-xs text-gray-500 mt-0.5`}>
              {session.includedOrderIds.length} label
              {session.includedOrderIds.length !== 1 ? "s" : ""} · 4 × 6 in thermal
              PDF (1 order per page)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk print modal"
            className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {session.excludedOrderNumbers.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div className={`${tx.className} text-xs text-amber-900`}>
                <p className="font-bold uppercase tracking-wider">
                  Excluded Ineligible Orders ({session.excludedOrderNumbers.length})
                </p>
                <p className="mt-0.5">
                  Cancelled, unpaid, pending-review, or delivered orders were skipped:{" "}
                  <span className="font-mono font-semibold">
                    {session.excludedOrderNumbers.join(", ")}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Included Orders Pill Strip */}
          <div className="bg-gray-50 border border-gray-100 rounded-xl p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-gray-400`}>
                Labels Included in PDF ({session.includedOrderNumbers.length})
              </span>
              {isRecorded ? (
                <span className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full flex items-center gap-1`}>
                  <CheckCircle2 size={11} /> Print Recorded
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`${tx.className} text-[10px] font-semibold text-gray-500`}>
                    Orders stay Pending until you confirm they printed cleanly
                  </span>
                  {!isAwaitingConfirm && (
                    <button
                      type="button"
                      onClick={markAwaitingConfirm}
                      className={`${tx.className} text-[10px] font-bold uppercase tracking-wider text-[#c25b5e] hover:underline`}
                    >
                      Printed from preview?
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto modal-scroll">
              {session.includedOrderNumbers.map((num) => (
                <span
                  key={num}
                  className={`${tx.className} text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[#15161b]`}
                >
                  #{num}
                </span>
              ))}
            </div>
          </div>

          {/* Embedded PDF Preview */}
          <iframe
            src={session.pdfUrl}
            title="Shipping Labels 4x6 PDF Preview"
            className="w-full h-[340px] sm:h-[420px] rounded-xl border border-gray-200 bg-gray-100"
          />

          {/* Explicit Post-Print Confirmation Bar */}
          {!isRecorded && isAwaitingConfirm && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className={`${tx.className} text-xs font-bold uppercase tracking-wider text-amber-900`}>
                  Did all {session.includedOrderIds.length} labels print cleanly?
                </p>
                <p className={`${tx.className} text-[11px] text-amber-800 mt-0.5`}>
                  If you cancelled or went back in the print dialog, choose Keep Pending so orders stay printable.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={recordMutation.isPending}
                  onClick={clearAwaitingConfirm}
                  className={`${tx.className} px-3 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 disabled:opacity-50`}
                >
                  No / Cancelled
                </button>
                <button
                  type="button"
                  disabled={recordMutation.isPending}
                  onClick={confirmBatchPrinted}
                  className={`${tx.className} flex items-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50`}
                >
                  {recordMutation.isPending ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={13} />
                  )}
                  Yes, Mark {session.includedOrderIds.length} Printed
                </button>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`${tx.className} px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest border border-gray-200 text-gray-500 hover:bg-gray-50`}
            >
              Close
            </button>
            <button
              type="button"
              disabled={recordMutation.isPending}
              onClick={handleDownload}
              className={`${tx.className} flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest border border-gray-200 bg-white hover:bg-gray-100 text-[#15161b] disabled:opacity-45 disabled:cursor-not-allowed`}
            >
              <Download size={14} /> Download Batch PDF
            </button>
            <button
              type="button"
              disabled={recordMutation.isPending}
              onClick={handleOpenAndPrintTab}
              className={`${tx.className} flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#c25b5e] hover:bg-[#de3e4f] text-white shadow-lg shadow-[#c25b5e]/20 disabled:opacity-45 disabled:cursor-not-allowed`}
            >
              {recordMutation.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : isRecorded ? (
                <CheckCircle2 size={14} />
              ) : (
                <Printer size={14} />
              )}
              {isRecorded
                ? `Open Batch PDF Again (${session.includedOrderIds.length})`
                : `Print All ${session.includedOrderIds.length} Labels`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
