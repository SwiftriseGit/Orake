"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import {
  resetNewUserOffer,
  saveNewUserOffer,
} from "@/actions/admin-offers";
import {
  DEFAULT_NEW_USER_OFFER,
  formatOfferCountdown,
  isNewUserOfferLive,
  type NewUserOfferDTO,
} from "@/lib/offer-utils";
import { adminKeys, adminOfferQueryOptions } from "@/lib/queries/admin";
import { shopKeys } from "@/lib/queries/shop";
import { useMinuteTimestamp } from "@/hooks/useMinuteTimestamp";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

interface OfferEditorState {
  badgeText: string;
  headlinePrefix: string;
  discountPercentage: string;
  headline: string;
  description: string;
  ctaText: string;
  dismissText: string;
  endsAt: string;
  showCountdown: boolean;
  isActive: boolean;
}

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function addDaysToLocalInput(days: number): string {
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return toLocalDateTimeInput(target.toISOString());
}

function toEditorState(offer: NewUserOfferDTO): OfferEditorState {
  return {
    badgeText: offer.badgeText,
    headlinePrefix: offer.headlinePrefix,
    discountPercentage: String(offer.discountPercentage),
    headline: offer.headline,
    description: offer.description,
    ctaText: offer.ctaText,
    dismissText: offer.dismissText,
    endsAt: toLocalDateTimeInput(offer.endsAt),
    showCountdown: offer.showCountdown,
    isActive: offer.isActive,
  };
}

function OfferEditorForm({
  offer,
  onSaved,
}: {
  offer: NewUserOfferDTO;
  onSaved: () => void;
}) {
  const nowMs = useMinuteTimestamp();
  const [form, setForm] = useState<OfferEditorState>(() => toEditorState(offer));

  const saveMutation = useMutation({
    mutationFn: () =>
      saveNewUserOffer({
        badgeText: form.badgeText,
        headlinePrefix: form.headlinePrefix,
        discountPercentage: Number(form.discountPercentage || 0),
        headline: form.headline,
        description: form.description,
        ctaText: form.ctaText,
        dismissText: form.dismissText,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        showCountdown: form.showCountdown,
        isActive: form.isActive,
      }),
    onSuccess: (res) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to save offer");
        return;
      }
      toast.success("New-user offer updated");
      onSaved();
    },
    onError: () => toast.error("Failed to save offer"),
  });

  const resetMutation = useMutation({
    mutationFn: () => resetNewUserOffer(),
    onSuccess: (res) => {
      if (!res?.success) {
        toast.error(res?.error || "Failed to reset offer");
        return;
      }
      setForm(toEditorState(DEFAULT_NEW_USER_OFFER));
      toast.success("Reset to default new-user offer");
      onSaved();
    },
    onError: () => toast.error("Failed to reset offer"),
  });

  const parsedEndsIso = form.endsAt ? new Date(form.endsAt).toISOString() : null;
  const previewLive = isNewUserOfferLive(
    { isActive: form.isActive, endsAt: parsedEndsIso },
    nowMs ?? undefined
  );
  const previewCountdown =
    form.showCountdown && parsedEndsIso
      ? formatOfferCountdown(parsedEndsIso, nowMs)
      : null;

  const isBusy = saveMutation.isPending || resetMutation.isPending;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Form Card */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
          <div>
            <p className={`${tx.className} text-xs font-bold uppercase tracking-widest text-[#15161b]`}>
              Popup Offer Settings
            </p>
            <p className={`${tx.className} text-[11px] text-gray-400 mt-0.5`}>
              Shown to new visitors when they land on your store.
            </p>
          </div>
          <label className={`${tx.className} inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider cursor-pointer px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50`}>
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="w-4 h-4 accent-[#c25b5e]"
            />
            {form.isActive ? "Enabled" : "Paused"}
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              Offer Header / Festival Badge *
            </label>
            <input
              type="text"
              value={form.badgeText}
              onChange={(e) => setForm({ ...form, badgeText: e.target.value })}
              placeholder="e.g. Limited Offer / Diwali Sale"
              maxLength={60}
              className={`${tx.className} w-full border border-gray-200 px-3.5 py-2.5 rounded-xl text-sm focus:border-[#c25b5e] focus:outline-none`}
            />
          </div>

          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              New-User Discount (%) *
            </label>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={99}
                value={form.discountPercentage}
                onChange={(e) =>
                  setForm({ ...form, discountPercentage: e.target.value })
                }
                className={`${tx.className} w-full border border-gray-200 pl-3.5 pr-9 py-2.5 rounded-xl text-sm font-bold text-[#c25b5e] focus:border-[#c25b5e] focus:outline-none`}
              />
              <span className={`${tx.className} absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400`}>
                %
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              Prefix Word
            </label>
            <input
              type="text"
              value={form.headlinePrefix}
              onChange={(e) =>
                setForm({ ...form, headlinePrefix: e.target.value })
              }
              placeholder="Save / Flat"
              maxLength={30}
              className={`${tx.className} w-full border border-gray-200 px-3.5 py-2.5 rounded-xl text-sm focus:border-[#c25b5e] focus:outline-none`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              Main Headline *
            </label>
            <input
              type="text"
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="On Your 1st Purchase"
              maxLength={120}
              className={`${tx.className} w-full border border-gray-200 px-3.5 py-2.5 rounded-xl text-sm focus:border-[#c25b5e] focus:outline-none`}
            />
          </div>
        </div>

        <div>
          <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
            Description *
          </label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            maxLength={300}
            className={`${tx.className} w-full border border-gray-200 px-3.5 py-2.5 rounded-xl text-sm focus:border-[#c25b5e] focus:outline-none`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              Button Text *
            </label>
            <input
              type="text"
              value={form.ctaText}
              onChange={(e) => setForm({ ...form, ctaText: e.target.value })}
              maxLength={40}
              className={`${tx.className} w-full border border-gray-200 px-3.5 py-2.5 rounded-xl text-sm focus:border-[#c25b5e] focus:outline-none`}
            />
          </div>
          <div>
            <label className={`${tx.className} block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1`}>
              Dismiss Link Text
            </label>
            <input
              type="text"
              value={form.dismissText}
              onChange={(e) => setForm({ ...form, dismissText: e.target.value })}
              maxLength={100}
              className={`${tx.className} w-full border border-gray-200 px-3.5 py-2.5 rounded-xl text-sm focus:border-[#c25b5e] focus:outline-none`}
            />
          </div>
        </div>

        {/* Optional Festival Duration */}
        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-[#15161b]`}>
              Festival / Offer End Time (Optional)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "No Expiry", days: null },
                { label: "1 Day", days: 1 },
                { label: "3 Days", days: 3 },
                { label: "7 Days", days: 7 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      endsAt: preset.days ? addDaysToLocalInput(preset.days) : "",
                    })
                  }
                  className={`${tx.className} px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white border border-gray-200 hover:border-[#c25b5e] text-[#15161b]`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              className={`${tx.className} flex-1 bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs focus:border-[#c25b5e] focus:outline-none`}
            />
            <label className={`${tx.className} inline-flex items-center gap-2 text-xs font-semibold text-[#15161b] cursor-pointer shrink-0`}>
              <input
                type="checkbox"
                checked={form.showCountdown}
                onChange={(e) =>
                  setForm({ ...form, showCountdown: e.target.checked })
                }
                className="w-4 h-4 accent-[#c25b5e]"
              />
              Show Countdown Timer
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => resetMutation.mutate()}
            className={`${tx.className} inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-50`}
          >
            <RotateCcw size={13} /> Reset Default
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => saveMutation.mutate()}
            className={`${tx.className} inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#c25b5e] hover:bg-[#de3e4f] text-white shadow-sm disabled:opacity-50`}
          >
            {saveMutation.isPending ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            Save Offer
          </button>
        </div>
      </div>

      {/* Right Column: Live Popup Preview */}
      <div className="lg:col-span-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className={`${tx.className} text-[10px] font-bold uppercase tracking-widest text-gray-400`}>
            Live New-User Popup Preview
          </span>
          <span
            className={`${tx.className} text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
              previewLive
                ? "bg-emerald-100 text-emerald-700"
                : "bg-gray-200 text-gray-600"
            }`}
          >
            {previewLive ? "Visible on Storefront" : "Hidden / Expired"}
          </span>
        </div>

        <div className="bg-gradient-to-br from-[#15161b] to-[#1a1b22] rounded-3xl p-6 sm:p-8 relative overflow-hidden border border-white/10 shadow-xl">
          <div className="absolute w-44 h-44 bg-[#de3e4f]/20 rounded-full blur-[70px] -top-12 -right-8 pointer-events-none" />

          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span className={`${tx.className} inline-block bg-[#de3e4f] text-white text-[10px] font-bold tracking-[3px] uppercase px-4 py-1.5 rounded-full`}>
                {form.badgeText || "Limited Offer"}
              </span>
              {previewCountdown && (
                <span className={`${tx.className} inline-flex items-center gap-1 bg-amber-400/15 border border-amber-400/30 text-amber-300 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full`}>
                  <Clock size={10} /> {previewCountdown}
                </span>
              )}
            </div>

            <h2 className={`${tf.className} text-white text-2xl sm:text-4xl uppercase leading-tight mb-3`}>
              {form.headlinePrefix ? `${form.headlinePrefix} ` : ""}
              <span className="text-[#de3e4f]">
                {Number(form.discountPercentage || 0)}%
              </span>
              <br />
              {form.headline || "On Your 1st Purchase"}
            </h2>

            <p className={`${tx.className} text-gray-400 text-sm leading-relaxed mb-6`}>
              {form.description}
            </p>

            <div className={`${tx.className} w-full text-center bg-[#de3e4f] text-white rounded-xl py-3.5 text-xs font-bold tracking-widest uppercase mb-3`}>
              {form.ctaText || "Sign Up"}
            </div>

            {form.dismissText && (
              <p className={`${tx.className} text-center text-xs text-gray-500 uppercase tracking-wider font-semibold`}>
                {form.dismissText}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AdminOffersClient() {
  const queryClient = useQueryClient();
  const { data, isPending, isFetching } = useQuery(adminOfferQueryOptions());

  if (isPending && !data) {
    return <AdminTableSkeleton filtersCount={2} />;
  }

  const offer = data?.offer ?? DEFAULT_NEW_USER_OFFER;

  const handleSaved = () => {
    queryClient.invalidateQueries({ queryKey: adminKeys.offer() });
    queryClient.invalidateQueries({ queryKey: shopKeys.offer });
  };

  return (
    <div className="flex flex-col gap-5 pb-6">
      <div>
        <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>
          New User Offer
        </h1>
        <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
          {isFetching
            ? "Syncing offer settings…"
            : "Manage offer header, discount percentage, and festival text"}
        </p>
      </div>

      <OfferEditorForm
        key={`${offer._id || "default"}-${offer.updatedAt || ""}`}
        offer={offer}
        onSaved={handleSaved}
      />
    </div>
  );
}
