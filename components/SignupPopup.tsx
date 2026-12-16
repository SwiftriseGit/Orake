"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, X } from "lucide-react";
import { textFont, titleFont } from "@/lib/fonts";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthStore } from "@/store/useAuthStore";
import { authClient } from "@/lib/auth-client";
import { shopActiveOfferQueryOptions } from "@/lib/queries/shop";
import { formatOfferCountdown } from "@/lib/offer-utils";
import { useMinuteTimestamp } from "@/hooks/useMinuteTimestamp";

const FIRST_DELAY = 15 * 1000;   // 15 seconds
const RESHOW_DELAY = 20 * 1000;  // 20 seconds

export default function SignupPopup() {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const { openAuthModal, isAuthModalOpen } = useAuthStore();
  const session = authClient.useSession();
  const isAuthenticated = !!session.data?.user;
  const nowMs = useMinuteTimestamp();

  const { data } = useQuery(shopActiveOfferQueryOptions());
  const offer = data?.offer ?? null;

  const schedulePopup = (delay: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setVisible(true), delay);
  };

  useEffect(() => {
    if (!offer || !offer.isActive) return;

    if (isAuthenticated) {
      localStorage.setItem("orake_subscribed", "true");
      return;
    }

    // Don't show if already subscribed/dismissed permanently
    if (localStorage.getItem("orake_subscribed")) return;

    schedulePopup(FIRST_DELAY);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isAuthenticated, offer]);

  useEffect(() => {
    const handleOpen = () => {
      if (!isAuthenticated && offer && offer.isActive) {
        setVisible(true);
      }
    };
    window.addEventListener("open-signup-popup", handleOpen);
    return () => window.removeEventListener("open-signup-popup", handleOpen);
  }, [isAuthenticated, offer]);

  const handleClose = () => {
    setVisible(false);
    schedulePopup(RESHOW_DELAY);
  };

  const handleSignUpClick = () => {
    setVisible(false);
    openAuthModal("signup");
  };

  const shouldShow =
    Boolean(offer && offer.isActive) &&
    visible &&
    !isAuthenticated &&
    !isAuthModalOpen;

  const countdown =
    offer?.showCountdown && offer.endsAt
      ? formatOfferCountdown(offer.endsAt, nowMs)
      : null;

  return (
    <AnimatePresence>
      {shouldShow && offer && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/50 z-50 backdrop-blur-sm"
          />

          {/* Banner slides down from top */}
          <motion.div
            initial={{ y: "-100vh", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "-100vh", opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div className="bg-gradient-to-br from-[#15161b] to-[#1a1b22] rounded-3xl w-full max-w-md max-h-[90dvh] overflow-y-auto modal-scroll p-6 sm:p-8 relative shadow-[0_20px_60px_rgba(0,0,0,0.6)] border border-white/10 pointer-events-auto">
              {/* Glow */}
              <div className="absolute w-52 h-52 bg-[#de3e4f]/20 rounded-full blur-[80px] -top-16 -right-10 pointer-events-none" />

              {/* Close */}
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close offer"
                className="absolute top-3.5 right-3.5 w-9 h-9 bg-white/5 hover:bg-white/10 rounded-full flex items-center justify-center text-white/70 hover:text-white transition-all z-10"
              >
                <X size={15} />
              </button>

              <div className="relative z-10">
                <div className="flex flex-wrap items-center gap-2 mb-4 pr-8">
                  <span
                    className={`${textFont.className} inline-block bg-[#de3e4f] text-white text-[10px] font-bold tracking-[3px] uppercase px-4 py-1.5 rounded-full shadow-[0_0_20px_rgba(222,62,79,0.3)]`}
                  >
                    {offer.badgeText}
                  </span>
                  {countdown && (
                    <span
                      className={`${textFont.className} inline-flex items-center gap-1 bg-amber-400/15 border border-amber-400/30 text-amber-300 text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full`}
                    >
                      <Clock size={10} /> {countdown}
                    </span>
                  )}
                </div>

                <h2 className={`${titleFont.className} text-white text-2xl sm:text-4xl uppercase leading-tight mb-3`}>
                  {offer.headlinePrefix ? `${offer.headlinePrefix} ` : ""}
                  <span className="text-[#de3e4f]">{offer.discountPercentage}%</span>
                  <br />
                  {offer.headline}
                </h2>

                <p className={`${textFont.className} text-gray-400 text-sm leading-relaxed mb-6`}>
                  {offer.description}
                </p>

                <div className="mb-4">
                  <button
                    type="button"
                    onClick={handleSignUpClick}
                    className={`${textFont.className} w-full flex items-center justify-center gap-2 bg-[#de3e4f] hover:bg-[#c25b5e] text-white rounded-xl py-4 text-xs font-bold tracking-widest uppercase transition-all shadow-[0_10px_30px_rgba(222,62,79,0.2)] hover:shadow-[0_10px_30px_rgba(222,62,79,0.4)]`}
                  >
                    {offer.ctaText}
                  </button>
                </div>

                {offer.dismissText && (
                  <p
                    onClick={handleClose}
                    className={`${textFont.className} text-center text-xs text-gray-500 hover:text-gray-300 cursor-pointer transition-colors uppercase tracking-wider font-semibold`}
                  >
                    {offer.dismissText}
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
