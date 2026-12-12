"use client";
import { ArrowRight, Tag, Shield, Clock, Loader2, LogIn, X } from "lucide-react";
import { titleFont, textFont } from "@/lib/fonts";
import { MIN_ORDER_QTY } from "@/lib/order-state";
import { useState, useEffect, useTransition } from "react";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useAuthStore } from "@/store/useAuthStore";

function CheckoutLinkContent() {
  const { pending } = useLinkStatus();
  return pending ? (
    <>
      <Loader2 size={20} className="animate-spin" /> Processing...
    </>
  ) : (
    <>
      Checkout <ArrowRight size={20} />
    </>
  );
}

interface OrderSummaryProps {
  subtotal: number;
  savings: number;
  potentialMemberSavings?: number;
  total: number;
  itemsQty: number;
  isLoggedIn?: boolean;
}

export default function OrderSummary({
  subtotal,
  savings,
  potentialMemberSavings = 0,
  itemsQty,
  isLoggedIn = false,
}: OrderSummaryProps) {
  const [showGuestOfferModal, setShowGuestOfferModal] = useState(false);
  const [isGuestNavigating, startGuestTransition] = useTransition();
  const router = useRouter();
  const { openAuthModal, setRedirectAfterLogin } = useAuthStore();

  useEffect(() => {
    const closeOnPopState = () => setShowGuestOfferModal(false);
    window.addEventListener("popstate", closeOnPopState);
    return () => {
      window.removeEventListener("popstate", closeOnPopState);
    };
  }, []);

  useEffect(() => {
    if (showGuestOfferModal) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [showGuestOfferModal]);

  const originalSubtotal = subtotal + savings;
  const finalTotal = subtotal;
  const memberTotal = Math.max(0, finalTotal - potentialMemberSavings);
  const hasMemberDiscount = potentialMemberSavings > 0;
  const isValidCheckout = itemsQty >= MIN_ORDER_QTY;

  const handleContinueWithoutDiscount = () => {
    if (!isValidCheckout || isGuestNavigating) return;
    startGuestTransition(() => {
      setShowGuestOfferModal(false);
      router.push("/checkout");
    });
  };

  const handleCheckout = () => {
    if (!isValidCheckout) return;
    setShowGuestOfferModal(true);
  };

  const handleSignInForDiscount = () => {
    setShowGuestOfferModal(false);
    setRedirectAfterLogin("/checkout");
    openAuthModal("login");
  };

  return (
    <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0">
      <div className="bg-[#15161b] rounded-[1.5rem] p-5 sm:p-8 text-white shadow-xl lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto modal-scroll">
        <h3 className={`${textFont.className} text-sm sm:text-base font-bold uppercase tracking-[0.2em] text-gray-400 mb-5 sm:mb-6 pb-4 border-b border-white/10`}>
          Order Summary
        </h3>

        {/* Price Breakdown */}
        <div className="space-y-4 mb-7">
          <div className="flex justify-between items-baseline">
            <span className={`${textFont.className} text-gray-400 text-sm sm:text-base`}>Original Price</span>
            <span className={`${textFont.className} text-white text-sm sm:text-base font-semibold`}>₹{originalSubtotal.toFixed(0)}</span>
          </div>

          {savings > 0 && (
            <div className="flex justify-between items-baseline">
              <span className={`${textFont.className} text-[#4ade80] text-sm sm:text-base flex items-center gap-1.5`}>
                <Tag size={14} /> Product Savings
              </span>
              <span className={`${textFont.className} text-[#4ade80] text-sm sm:text-base font-semibold`}>
                -₹{savings.toFixed(0)}
              </span>
            </div>
          )}

          <div className="h-px bg-white/10 !mt-5" />

          <div className="flex justify-between items-end !mt-5">
            <span className={`${textFont.className} text-white text-base sm:text-lg font-bold uppercase tracking-widest mb-1`}>Total</span>
            <div className="text-right flex flex-col items-end">
              {(savings > 0) && (
                <span className={`${textFont.className} text-gray-400 text-sm sm:text-base line-through mb-1 decoration-[#c25b5e] decoration-2`}>
                  ₹{originalSubtotal.toFixed(0)}
                </span>
              )}
              <span className={`${titleFont.className} text-white text-4xl sm:text-5xl tracking-tight leading-none`}>
                ₹{finalTotal.toFixed(0)}
              </span>
            </div>
          </div>
        </div>

        {/* Checkout Button */}
        {!isValidCheckout && (
          <div className="bg-[#c25b5e]/10 border border-[#c25b5e]/20 rounded-xl p-4 mb-4 text-center">
            <p className={`${textFont.className} text-[#c25b5e] text-xs sm:text-sm font-bold uppercase tracking-widest`}>
              Please add {MIN_ORDER_QTY - itemsQty} more item{MIN_ORDER_QTY - itemsQty > 1 ? 's' : ''} to checkout. Minimum order is {MIN_ORDER_QTY} items.
            </p>
          </div>
        )}
        {isLoggedIn && isValidCheckout ? (
          <Link
            href="/checkout"
            className={`${textFont.className} w-full bg-[#c25b5e] hover:bg-[#de3e4f] text-white py-4 rounded-xl text-base font-bold uppercase tracking-[0.2em] transition-all duration-300 hover:shadow-[0_8px_25px_rgba(194,91,94,0.35)] active:scale-[0.98] flex items-center justify-center gap-3`}
          >
            <CheckoutLinkContent />
          </Link>
        ) : (
          <button
            type="button"
            onClick={handleCheckout}
            disabled={!isValidCheckout}
            className={`${textFont.className} w-full bg-[#c25b5e] hover:bg-[#de3e4f] disabled:opacity-50 disabled:cursor-not-allowed text-white py-4 rounded-xl text-base font-bold uppercase tracking-[0.2em] transition-all duration-300 hover:shadow-[0_8px_25px_rgba(194,91,94,0.35)] active:scale-[0.98] flex items-center justify-center gap-3`}
          >
            Checkout <ArrowRight size={20} />
          </button>
        )}

        {/* Trust Badges */}
        <div className="flex items-center justify-center gap-6 mt-6 pt-5 border-t border-white/5">
          {[
            { icon: Shield, label: "Secure" },
            { icon: Clock, label: "12h Free Cancel" },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center gap-2">
              <Icon size={16} className="text-gray-400" />
              <span className={`${textFont.className} text-xs sm:text-sm text-gray-400 uppercase tracking-widest font-medium`}>{label}</span>
            </div>
          ))}
        </div>
        <p className={`${textFont.className} text-[11px] text-gray-400 text-center mt-2.5 leading-relaxed`}>
          Cancel within 12 hours of placing your order (before dispatch) for a full refund.
        </p>
      </div>

      {/* Guest Offer Modal (2 options only: Sign In & Claim Discount vs Continue Without Discount) */}
      <AnimatePresence>
        {showGuestOfferModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center px-3 sm:px-6 py-4 bg-black/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0"
              onClick={() => setShowGuestOfferModal(false)}
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative z-10 w-full max-w-[460px] max-h-[90dvh] overflow-y-auto modal-scroll bg-white rounded-3xl shadow-2xl p-6 sm:p-8 text-center"
            >
              <button
                type="button"
                onClick={() => setShowGuestOfferModal(false)}
                aria-label="Close offer modal"
                className="absolute top-3.5 right-3.5 w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X size={18} />
              </button>

              <span className={`${textFont.className} inline-block bg-[#f2c56f]/25 text-[#9a6b0e] px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest mb-3`}>
                Member Discount Offer
              </span>

              <h3 className={`${titleFont.className} text-2xl sm:text-3xl uppercase tracking-wide text-[#15161b] mb-2`}>
                {hasMemberDiscount
                  ? `You're Losing ₹${potentialMemberSavings.toFixed(0)} Extra Discount!`
                  : "Unlock Extra Member Savings!"}
              </h3>

              <p className={`${textFont.className} text-gray-500 text-xs sm:text-sm leading-relaxed mb-5`}>
                {hasMemberDiscount
                  ? `Sign in with a quick email OTP before checking out to save ₹${potentialMemberSavings.toFixed(0)} instantly on your cart.`
                  : "Sign in with a quick email OTP to unlock member pricing on discounted packs, saved addresses, and instant order history."}
              </p>

              {hasMemberDiscount && (
                <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 mb-6 space-y-2 text-left">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className={`${textFont.className} text-gray-500`}>Guest Price</span>
                    <span className={`${textFont.className} font-semibold text-gray-400 line-through`}>
                      ₹{finalTotal.toFixed(0)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-base">
                    <span className={`${textFont.className} font-bold text-[#15161b]`}>With Sign In</span>
                    <div className="flex items-center gap-2">
                      <span className={`${textFont.className} text-[11px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full`}>
                        Save ₹{potentialMemberSavings.toFixed(0)}
                      </span>
                      <span className={`${titleFont.className} text-xl text-[#c25b5e]`}>
                        ₹{memberTotal.toFixed(0)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={handleSignInForDiscount}
                  className={`${textFont.className} w-full bg-[#c25b5e] hover:bg-[#de3e4f] text-white px-4 py-3.5 sm:py-4 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-widest transition-all duration-300 shadow-[0_8px_20px_rgba(194,91,94,0.25)] flex items-center justify-center gap-2`}
                >
                  <LogIn size={16} />
                  {hasMemberDiscount
                    ? `Sign In & Save ₹${potentialMemberSavings.toFixed(0)}`
                    : "Sign In for Member Benefits"}
                </button>
                <button
                  type="button"
                  onClick={handleContinueWithoutDiscount}
                  disabled={isGuestNavigating}
                  className={`${textFont.className} w-full bg-gray-100 hover:bg-gray-200 disabled:opacity-60 text-[#15161b] px-4 py-3.5 rounded-xl text-xs sm:text-sm font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2`}
                >
                  {isGuestNavigating && <Loader2 size={15} className="animate-spin" />}
                  {isGuestNavigating ? "Opening Checkout..." : "Continue Without Discount"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
