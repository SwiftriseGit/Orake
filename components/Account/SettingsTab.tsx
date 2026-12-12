"use client";
import { useState } from "react";
import { Loader2, AlertTriangle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { authClient, getAuthErrorMessage } from "@/lib/auth-client";
import { deleteMyAccount } from "@/actions/account";
import { useCartWishlistStore } from "@/store/useCartWishlistStore";
import { toast } from "sonner";
import { titleFont, textFont } from "@/lib/fonts";


export default function SettingsTab() {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const queryClient = useQueryClient();
  const { setCartCount, setWishlistCount } = useCartWishlistStore();

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const res = await deleteMyAccount();

      if (!res.success) {
        toast.error(res.error || "Failed to delete account.");
        return;
      }

      setCartCount(0);
      setWishlistCount(0);
      queryClient.clear();
      await authClient.signOut().catch(() => {});
      toast.success("Account deleted. Goodbye!");
      window.location.href = "/";
    } catch (err) {
      toast.error(getAuthErrorMessage(err, "Failed to delete account. Please try again."));
    } finally {
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <>
      <div className="bg-white border border-gray-200 rounded-[1.5rem] sm:rounded-[2rem] p-5 sm:p-8 lg:p-10 shadow-[0_20px_50px_rgba(0,0,0,0.06)]">
        <h3 className={`${titleFont.className} text-2xl uppercase tracking-wide text-[#15161b] mb-4`}>
          Account Settings
        </h3>
        <p className={`${textFont.className} text-gray-500 text-sm mb-8`}>
          Your account uses passwordless email OTP sign-in for enhanced security.
        </p>

        {/* Danger Zone */}
        <div className="pt-8 border-t border-gray-100">
          <h4 className={`${titleFont.className} text-lg uppercase tracking-wide text-red-500 mb-3`}>
            Danger Zone
          </h4>
          <p className={`${textFont.className} text-gray-400 text-sm mb-4`}>
            Deleting your account deactivates your login and permanently removes all your orders, saved addresses, cart, wishlist, and reviews.
          </p>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className={`${textFont.className} bg-red-50 border-2 border-red-200 text-red-500 hover:bg-red-100 px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors`}
          >
            Delete Account
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4" onClick={() => setShowDeleteConfirm(false)}>
          <div className="bg-white rounded-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl p-6 sm:p-8" onClick={e => e.stopPropagation()}>
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-5">
                <AlertTriangle size={28} className="text-red-500" />
              </div>
              <h3 className={`${titleFont.className} text-2xl uppercase tracking-wide text-[#15161b] mb-2`}>
                Delete Account?
              </h3>
              <p className={`${textFont.className} text-gray-400 text-sm mb-8 leading-relaxed`}>
                This action cannot be undone. All your orders, saved addresses, cart, wishlist, and reviews will be permanently deleted and you will be signed out immediately.
              </p>
              <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3 w-full">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className={`${textFont.className} flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest border-2 border-gray-200 text-gray-500 hover:bg-gray-50 transition-colors`}
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleting}
                  className={`${textFont.className} flex-1 py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2`}
                >
                  {deleting && <Loader2 size={14} className="animate-spin" />}
                  Yes, Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
