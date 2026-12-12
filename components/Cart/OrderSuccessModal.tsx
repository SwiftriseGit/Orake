"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Package, Truck, X } from "lucide-react";
import { titleFont, textFont } from "@/lib/fonts";
import Link from "next/link";

interface OrderSuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId?: string;
  trackingUrl?: string;
  isLoggedIn?: boolean;
}

export default function OrderSuccessModal({
  isOpen,
  onClose,
  orderId,
  trackingUrl,
  isLoggedIn = false,
}: OrderSuccessModalProps) {
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-3 sm:px-6 py-4 sm:py-6 bg-black/60 backdrop-blur-md">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0"
            onClick={onClose}
          />

          {/* Modal Content */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="relative z-10 w-full max-w-[480px] max-h-[90dvh] overflow-y-auto modal-scroll bg-white rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col p-6 sm:p-10 text-center"
          >
            {/* Close button */}
            <div className="absolute top-3 right-3 z-50">
              <button
                onClick={onClose}
                aria-label="Close success dialog"
                className="w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 size={40} className="text-green-600" />
            </div>

            <h3 className={`${titleFont.className} text-2xl sm:text-3xl uppercase tracking-wide text-[#15161b] mb-4`}>
              Payment Successful!
            </h3>
            
            <p className={`${textFont.className} text-gray-500 text-sm sm:text-base mb-2`}>
              Thank you for your order! We&apos;ve received your payment and sent a confirmation email with your tracking link.
            </p>
            <p className={`${textFont.className} text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5 text-xs font-medium mb-4`}>
              You can request cancellation within <strong>12 hours</strong> of placing this order (before dispatch).
            </p>
            
            {orderId && (
              <p className={`${textFont.className} text-gray-400 text-xs sm:text-sm mb-6`}>
                Order ID: <span className="font-semibold text-[#15161b] font-mono">#{orderId}</span>
              </p>
            )}

            {!isLoggedIn && (
              <p className={`${textFont.className} text-xs text-gray-500 bg-gray-50 border border-gray-100 rounded-xl px-4 py-3 mb-6`}>
                Signed up later with the same email? Your order will appear automatically in your Order History.
              </p>
            )}

            <div className="flex flex-col gap-3">
              {isLoggedIn ? (
                <Link
                  href="/account"
                  onClick={onClose}
                  className={`${textFont.className} w-full bg-[#15161b] hover:bg-[#c25b5e] text-white py-3.5 sm:py-4 rounded-full text-sm sm:text-base font-bold uppercase tracking-wider transition-all duration-300 hover:shadow-[0_10px_30px_rgba(194,91,94,0.3)] flex items-center justify-center gap-2`}
                >
                  <Package size={18} /> View Orders
                </Link>
              ) : (
                <Link
                  href={trackingUrl || (orderId ? `/track-order?order=${encodeURIComponent(orderId)}` : "/track-order")}
                  onClick={onClose}
                  className={`${textFont.className} w-full bg-[#15161b] hover:bg-[#c25b5e] text-white py-3.5 sm:py-4 rounded-full text-sm sm:text-base font-bold uppercase tracking-wider transition-all duration-300 hover:shadow-[0_10px_30px_rgba(194,91,94,0.3)] flex items-center justify-center gap-2`}
                >
                  <Truck size={18} /> Track Order
                </Link>
              )}
              <Link
                href="/products"
                onClick={onClose}
                className={`${textFont.className} w-full bg-gray-100 hover:bg-gray-200 text-[#15161b] py-3.5 sm:py-4 rounded-full text-sm sm:text-base font-bold uppercase tracking-wider transition-colors text-center`}
              >
                Continue Shopping
              </Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

