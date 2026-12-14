"use client";

import { useRef, useState } from "react";
import { useSession } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { titleFont, textFont } from "@/lib/fonts";
import { clearCart } from "@/actions/cart";
import { placeOrder, deleteAbandonedOrder } from "@/actions/order";
import { verifyPayment } from "@/actions/payment";
import { toast } from "sonner";
import { Loader2, X, ShieldCheck, LogIn, CreditCard, Clock } from "lucide-react";
import OrderSuccessModal from "../Cart/OrderSuccessModal";
import { addAddress } from "@/actions/address";
import { useQueryClient } from "@tanstack/react-query";
import { shopKeys } from "@/lib/queries/shop";
import { useCartWishlistStore } from "@/store/useCartWishlistStore";
import { useAuthStore } from "@/store/useAuthStore";
import { resolveProductPrices, calculatePotentialMemberSavings } from "@/lib/pricing";
import { MIN_ORDER_QTY } from "@/lib/order-state";

export default function CheckoutForm({
  initialCartItems,
  user,
  initialAddresses = [],
}: {
  initialCartItems: any[];
  user: any;
  initialAddresses?: any[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: sessionData, isPending: isSessionPending } = useSession();
  const activeUser = isSessionPending ? user : sessionData?.user || null;
  const isAuthenticated = !!activeUser;
  const { openAuthModal, setRedirectAfterLogin } = useAuthStore();

  const [processing, setProcessing] = useState(false);
  const checkoutIdempotencyKeyRef = useRef<string>("");
  const [cartItems] = useState<any[]>(initialCartItems);
  const { setCartCount } = useCartWishlistStore();
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [successOrderId, setSuccessOrderId] = useState<string>();
  const [successTrackingUrl, setSuccessTrackingUrl] = useState<string>();

  const [addresses, setAddresses] = useState<any[]>(initialAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    initialAddresses.find((a: any) => a.isDefault)?._id || initialAddresses[0]?._id || ""
  );
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  const [shippingForm, setShippingForm] = useState({
    fullName: activeUser?.name || "",
    email: activeUser?.email || "",
    phone: (activeUser as any)?.phone || "",
    street: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    checkoutIdempotencyKeyRef.current = "";
    setShippingForm({ ...shippingForm, [e.target.name]: e.target.value });
  };

  const handleAddNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);

    try {
      const res = await addAddress({ ...shippingForm, isDefault: addresses.length === 0 });
      if (res.success) {
        setAddresses((prev) => [...prev, res.address]);
        setSelectedAddressId(res.address._id);
        toast.success("Address added");
        setIsAddressModalOpen(false);
        setShippingForm({
          fullName: activeUser?.name || "",
          email: activeUser?.email || "",
          phone: (activeUser as any)?.phone || "",
          street: "",
          city: "",
          state: "",
          postalCode: "",
          country: "India",
        });
      } else {
        toast.error(res.error || "Failed to add address");
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setProcessing(false);
    }
  };

  const loadRazorpayScript = () => {
    return new Promise<boolean>((resolve) => {
      if (typeof window !== "undefined" && (window as any).Razorpay) {
        resolve(true);
        return;
      }
      const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        existing.addEventListener("load", () => resolve(true), { once: true });
        existing.addEventListener("error", () => resolve(false), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      toast.error("Your cart is empty");
      return;
    }

    const totalCartQty = cartItems.reduce((sum, item) => sum + (item.qty || 0), 0);
    if (totalCartQty < MIN_ORDER_QTY) {
      toast.error(`Minimum order quantity is ${MIN_ORDER_QTY} items.`);
      return;
    }

    const useSavedAddress = isAuthenticated && addresses.length > 0 && selectedAddressId;
    const selectedAddress = useSavedAddress
      ? addresses.find((a) => a._id === selectedAddressId)
      : {
          ...shippingForm,
          email: (activeUser?.email || shippingForm.email || "").trim(),
        };

    if (!selectedAddress) {
      toast.error("Please enter or select a shipping address");
      return;
    }

    if (
      !selectedAddress.fullName?.trim() ||
      !selectedAddress.phone?.trim() ||
      !selectedAddress.street?.trim() ||
      !selectedAddress.city?.trim() ||
      !selectedAddress.state?.trim() ||
      !selectedAddress.postalCode?.trim()
    ) {
      toast.error("Please fill in all required shipping fields");
      return;
    }

    const resolvedEmail = (selectedAddress.email || activeUser?.email || "").trim();
    if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
      toast.error("Please enter a valid email address for confirmation & tracking");
      return;
    }

    if (selectedAddress.phone.replace(/\D/g, "").length < 10) {
      toast.error("Please enter a valid 10-digit mobile number");
      return;
    }

    setProcessing(true);

    if (!checkoutIdempotencyKeyRef.current) {
      checkoutIdempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      const res = await placeOrder(
        {
          fullName: selectedAddress.fullName.trim(),
          email: resolvedEmail,
          phone: selectedAddress.phone.trim(),
          street: selectedAddress.street.trim(),
          city: selectedAddress.city.trim(),
          state: selectedAddress.state.trim(),
          postalCode: selectedAddress.postalCode.trim(),
          country: selectedAddress.country?.trim() || "India",
        },
        "Razorpay",
        checkoutIdempotencyKeyRef.current
      );

      if (!res.success || !res.orderId) {
        toast.error(res.error || "Failed to create order");
        setProcessing(false);
        return;
      }

      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !(window as any).Razorpay) {
        await deleteAbandonedOrder(res.orderId).catch(() => {});
        toast.error("Failed to load Razorpay SDK");
        setProcessing(false);
        return;
      }

      let paymentHandled = false;
      const options: any = {
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: Math.round((res.totalPrice || 0) * 100),
        currency: "INR",
        name: "Orake",
        description: "Order Payment",
        order_id: res.razorpayOrderId,
        handler: async function (response: any) {
          paymentHandled = true;
          try {
            const verifyRes = await verifyPayment(
              response.razorpay_order_id,
              response.razorpay_payment_id,
              response.razorpay_signature,
              res.orderId
            );

            if (verifyRes.success) {
              checkoutIdempotencyKeyRef.current = "";
              await clearCart();
              setCartCount(0);
              queryClient.invalidateQueries({ queryKey: shopKeys.counts });
              setSuccessOrderId(res.orderNumber || res.orderId);
              setSuccessTrackingUrl(res.trackingUrl);
              setIsSuccessModalOpen(true);
            } else {
              await deleteAbandonedOrder(res.orderId).catch(() => {});
              checkoutIdempotencyKeyRef.current = "";
              toast.error(verifyRes.error || "Payment verification failed");
            }
          } catch {
            toast.error("Failed to verify payment");
          } finally {
            setProcessing(false);
          }
        },
        prefill: {
          name: selectedAddress.fullName,
          email: resolvedEmail,
          contact: selectedAddress.phone,
        },
        theme: {
          color: "#c25b5e",
        },
        modal: {
          ondismiss: async function () {
            if (!paymentHandled) {
              await deleteAbandonedOrder(res.orderId).catch(() => {});
              checkoutIdempotencyKeyRef.current = "";
              toast.error("Payment cancelled. Your order was not placed.");
            }
            setProcessing(false);
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (response: any) {
        toast.error(response?.error?.description || "Payment failed. Please try again or cancel.");
      });
      rzp.open();
    } catch (error) {
      console.error(error);
      toast.error("An error occurred during checkout");
      setProcessing(false);
    }
  };

  const displayItems = cartItems.map((i) => {
    const { effectivePrice, basePrice } = resolveProductPrices(
      { price: i.discountedPrice ?? i.price, oldPrice: i.oldPrice, discount: i.discount },
      isAuthenticated
    );
    return {
      ...i,
      price: effectivePrice,
      oldPrice: basePrice,
    };
  });

  const totalQty = displayItems.reduce((sum, item) => sum + (item.qty || 0), 0);
  const meetsMinQty = totalQty >= MIN_ORDER_QTY;
  const subtotal = displayItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const originalSubtotal = displayItems.reduce(
    (sum, item) => sum + (item.oldPrice || item.price) * item.qty,
    0
  );
  const memberSavings = Math.max(0, originalSubtotal - subtotal);
  const potentialMemberSavings = isAuthenticated
    ? 0
    : calculatePotentialMemberSavings(cartItems);
  const shipping = subtotal > 999 ? 0 : 99;
  const total = subtotal + shipping;

  const showSavedAddresses = isAuthenticated && addresses.length > 0;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20 py-8 sm:py-12 md:py-16">
      {!meetsMinQty && (
        <div className="mb-8 bg-[#c25b5e]/10 border border-[#c25b5e]/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className={`${textFont.className} text-sm font-bold text-[#c25b5e]`}>
            Please add {MIN_ORDER_QTY - totalQty} more item{MIN_ORDER_QTY - totalQty > 1 ? "s" : ""} to place an order. Minimum order is {MIN_ORDER_QTY} items.
          </p>
          <button
            type="button"
            onClick={() => router.push("/products")}
            className={`${textFont.className} px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#15161b] hover:bg-[#c25b5e] text-white transition-colors shrink-0`}
          >
            Add Products
          </button>
        </div>
      )}
      {!isAuthenticated && (
        <div className="mb-8 bg-[#15161b] text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#c25b5e]/20 text-[#f2c56f] flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className={`${textFont.className} text-sm font-bold`}>
                {potentialMemberSavings > 0
                  ? `You're Losing ₹${potentialMemberSavings.toFixed(0)} Extra Member Discount`
                  : "Checking out as Guest"}
              </p>
              <p className={`${textFont.className} text-xs text-gray-300 mt-0.5`}>
                {potentialMemberSavings > 0
                  ? `Sign in with OTP to save ₹${potentialMemberSavings.toFixed(0)} instantly and use saved addresses — or continue without discount below.`
                  : "Sign in to unlock member discounts and access saved addresses — or continue directly below."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setRedirectAfterLogin("/checkout");
              openAuthModal("login");
            }}
            className={`${textFont.className} inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#c25b5e] hover:bg-[#de3e4f] text-white transition-colors shrink-0`}
          >
            <LogIn size={14} /> {potentialMemberSavings > 0 ? `Sign In & Save ₹${potentialMemberSavings.toFixed(0)}` : "Sign In for Discount"}
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">
        {/* Form Column */}
        <div className="flex-1 min-w-0 w-full">
          <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
            {/* Shipping & Contact Details */}
            <div className="bg-gray-50 p-5 sm:p-6 md:p-8 rounded-[1.5rem] border border-gray-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
                <div>
                  <h2 className={`${textFont.className} text-xl font-bold uppercase tracking-wide`}>
                    Shipping Details
                  </h2>
                  {!showSavedAddresses && (
                    <p className={`${textFont.className} text-xs text-gray-500 mt-1`}>
                      Confirmation &amp; tracking link will be sent to your email.
                    </p>
                  )}
                </div>
                {showSavedAddresses && (
                  <button
                    type="button"
                    onClick={() => setIsAddressModalOpen(true)}
                    className={`${textFont.className} flex items-center justify-center px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-all bg-[#15161b] hover:bg-[#c25b5e] text-white shrink-0`}
                  >
                    + Add New
                  </button>
                )}
              </div>

              {showSavedAddresses ? (
                <div className="flex flex-col gap-4">
                  {addresses.map((addr: any) => (
                    <label
                      key={addr._id}
                      className={`relative flex flex-col p-5 rounded-2xl border-2 cursor-pointer transition-all ${
                        selectedAddressId === addr._id
                          ? "border-[#c25b5e] bg-red-50/20"
                          : "border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="selectedAddressId"
                        value={addr._id}
                        checked={selectedAddressId === addr._id}
                        onChange={(e) => setSelectedAddressId(e.target.value)}
                        className="sr-only"
                      />

                      <div className="flex items-start justify-between mb-2">
                        <h4 className={`${textFont.className} text-sm font-bold text-[#15161b]`}>
                          {addr.fullName}
                        </h4>
                        {selectedAddressId === addr._id && (
                          <div className="w-4 h-4 rounded-full bg-[#c25b5e] flex items-center justify-center">
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          </div>
                        )}
                      </div>
                      <p className={`${textFont.className} text-xs text-gray-500 mb-2`}>{addr.phone}</p>
                      <p className={`${textFont.className} text-xs text-gray-600 leading-relaxed`}>
                        {addr.street}
                        <br />
                        {addr.city}, {addr.state} {addr.postalCode}
                        <br />
                        {addr.country}
                      </p>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                      Full Name *
                    </label>
                    <input
                      required
                      type="text"
                      name="fullName"
                      placeholder="Your full name"
                      value={shippingForm.fullName}
                      onChange={handleInputChange}
                      className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                        Email Address *
                      </label>
                      <input
                        required
                        type="email"
                        name="email"
                        placeholder="you@example.com"
                        value={activeUser?.email || shippingForm.email}
                        onChange={handleInputChange}
                        readOnly={!!activeUser?.email}
                        className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl ${activeUser?.email ? "opacity-80 cursor-not-allowed" : ""}`}
                      />
                    </div>
                    <div>
                      <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                        Mobile Number *
                      </label>
                      <input
                        required
                        type="tel"
                        name="phone"
                        placeholder="10-digit mobile number"
                        value={shippingForm.phone}
                        onChange={handleInputChange}
                        className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                      Street Address *
                    </label>
                    <input
                      required
                      type="text"
                      name="street"
                      placeholder="House / Flat no., Street, Landmark"
                      value={shippingForm.street}
                      onChange={handleInputChange}
                      className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                        City *
                      </label>
                      <input
                        required
                        type="text"
                        name="city"
                        value={shippingForm.city}
                        onChange={handleInputChange}
                        className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                      />
                    </div>
                    <div>
                      <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                        State *
                      </label>
                      <input
                        required
                        type="text"
                        name="state"
                        value={shippingForm.state}
                        onChange={handleInputChange}
                        className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                        Postal Code *
                      </label>
                      <input
                        required
                        type="text"
                        name="postalCode"
                        value={shippingForm.postalCode}
                        onChange={handleInputChange}
                        className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                      />
                    </div>
                    <div>
                      <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                        Country *
                      </label>
                      <input
                        required
                        type="text"
                        name="country"
                        value={shippingForm.country}
                        onChange={handleInputChange}
                        className={`${textFont.className} w-full border border-gray-200 bg-white px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:outline-none transition-all rounded-xl`}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Online Payment Section */}
            <div className="bg-gray-50 p-6 md:p-8 rounded-[1.5rem] border border-gray-100">
              <h2 className={`${textFont.className} text-xl font-bold uppercase tracking-wide mb-4`}>
                Payment Method
              </h2>
              <div className="flex items-center p-4 border-2 border-[#c25b5e] bg-white rounded-xl shadow-sm">
                <div className="w-10 h-10 rounded-xl bg-[#c25b5e]/10 text-[#c25b5e] flex items-center justify-center shrink-0">
                  <CreditCard size={18} />
                </div>
                <div className="ml-4 flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className={`${textFont.className} font-bold text-gray-800 block`}>
                      Pay Online via Razorpay
                    </span>
                    <span className={`${textFont.className} text-xs text-gray-500`}>
                      UPI, Credit/Debit Cards, NetBanking &amp; Wallets
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-[#c25b5e] text-white px-2.5 py-1 rounded-full w-fit">
                    Secured
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <Clock size={18} />
              </div>
              <div>
                <p className={`${textFont.className} text-xs sm:text-sm font-bold text-[#15161b]`}>
                  12-Hour Easy Cancellation Window
                </p>
                <p className={`${textFont.className} text-xs text-gray-600 mt-0.5 leading-relaxed`}>
                  You can cancel your order within <strong className="text-[#15161b]">12 hours</strong> of placing it (as long as it hasn&apos;t been dispatched yet) for a full Razorpay refund.
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={processing || cartItems.length === 0 || !meetsMinQty}
              className={`${textFont.className} w-full bg-[#15161b] text-white rounded-xl py-4 font-bold text-lg uppercase tracking-widest hover:bg-[#c25b5e] hover:shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50`}
            >
              {processing && <Loader2 size={20} className="animate-spin" />}
              {processing ? "Processing..." : `Pay Rs. ${total.toFixed(2)}`}
            </button>
          </form>
        </div>

        {/* Order Summary Column */}
        <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0">
          <div className="bg-[#15161b] rounded-[1.5rem] sm:rounded-[2rem] p-5 sm:p-8 text-white lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto modal-scroll">
            <h2 className={`${textFont.className} text-xl font-bold uppercase tracking-widest mb-6 border-b border-white/10 pb-4`}>
              Order Summary
            </h2>

            <div
              className="space-y-4 mb-6 max-h-[300px] overflow-y-auto pr-2"
              style={{ scrollbarWidth: "thin", scrollbarColor: "#c25b5e transparent" }}
            >
              {displayItems.map((item) => (
                <div key={item.id} className="flex justify-between items-start gap-3 text-sm">
                  <div className="flex gap-3 min-w-0">
                    <div className="w-12 h-12 bg-white/5 rounded-lg flex items-center justify-center p-1 shrink-0">
                      <img
                        src={typeof item.image === "string" ? item.image : (item.image as any)?.url || ""}
                        alt={item.name}
                        className="h-full object-contain drop-shadow-md"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className={`${textFont.className} font-bold truncate`}>{item.name}</p>
                      <p className="text-gray-400 text-xs mt-0.5">Qty: {item.qty}</p>
                    </div>
                  </div>
                  <p className="font-medium shrink-0">Rs. {(item.price * item.qty).toFixed(2)}</p>
                </div>
              ))}
            </div>

            <div className="space-y-4 text-sm border-t border-white/10 pt-6">
              {memberSavings > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Member Savings</span>
                  <span>-Rs. {memberSavings.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-300">
                <span>Subtotal</span>
                <span>Rs. {subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-300">
                <span>Shipping</span>
                <span>{shipping === 0 ? "FREE" : `Rs. ${shipping.toFixed(2)}`}</span>
              </div>
              <div className="flex justify-between text-xl font-bold border-t border-white/10 pt-4 mt-2">
                <span>Total</span>
                <span className="text-[#c25b5e]">Rs. {total.toFixed(2)}</span>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-white/10 flex items-start gap-2.5 text-xs text-gray-300">
              <Clock size={15} className="text-[#f2c56f] shrink-0 mt-0.5" />
              <p className={`${textFont.className} leading-relaxed`}>
                <span className="font-bold text-white">12-Hour Cancellation:</span> You can cancel within 12 hours of ordering (before dispatch).
              </p>
            </div>
          </div>
        </div>
      </div>

      <OrderSuccessModal
        isOpen={isSuccessModalOpen}
        onClose={() => {
          setIsSuccessModalOpen(false);
          if (isAuthenticated) {
            router.push("/account");
          } else if (successTrackingUrl) {
            router.push(successTrackingUrl);
          } else {
            router.push("/products");
          }
        }}
        orderId={successOrderId || "unknown"}
        trackingUrl={successTrackingUrl}
        isLoggedIn={isAuthenticated}
      />

      {isAddressModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4"
          onClick={() => setIsAddressModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-xl max-h-[90dvh] overflow-y-auto modal-scroll shadow-2xl p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className={`${titleFont.className} text-2xl uppercase tracking-wide text-[#15161b]`}>
                Add New Address
              </h3>
              <button
                type="button"
                onClick={() => setIsAddressModalOpen(false)}
                aria-label="Close address dialog"
                className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b] transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddNewAddress} className="space-y-4">
              <div>
                <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                  Full Name
                </label>
                <input
                  required
                  type="text"
                  name="fullName"
                  value={shippingForm.fullName}
                  onChange={handleInputChange}
                  className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                    Email Address
                  </label>
                  <input
                    required
                    type="email"
                    name="email"
                    value={shippingForm.email}
                    onChange={handleInputChange}
                    className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                  />
                </div>
                <div>
                  <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                    Phone Number
                  </label>
                  <input
                    required
                    type="tel"
                    name="phone"
                    value={shippingForm.phone}
                    onChange={handleInputChange}
                    className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                  />
                </div>
              </div>

              <div>
                <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                  Street Address
                </label>
                <input
                  required
                  type="text"
                  name="street"
                  value={shippingForm.street}
                  onChange={handleInputChange}
                  className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                    City
                  </label>
                  <input
                    required
                    type="text"
                    name="city"
                    value={shippingForm.city}
                    onChange={handleInputChange}
                    className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                  />
                </div>
                <div>
                  <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                    State
                  </label>
                  <input
                    required
                    type="text"
                    name="state"
                    value={shippingForm.state}
                    onChange={handleInputChange}
                    className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                    Postal Code
                  </label>
                  <input
                    required
                    type="text"
                    name="postalCode"
                    value={shippingForm.postalCode}
                    onChange={handleInputChange}
                    className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                  />
                </div>
                <div>
                  <label className={`${textFont.className} block text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 mb-2`}>
                    Country
                  </label>
                  <input
                    required
                    type="text"
                    name="country"
                    value={shippingForm.country}
                    onChange={handleInputChange}
                    className={`${textFont.className} w-full border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
                  />
                </div>
              </div>

              <div className="pt-6">
                <button
                  type="submit"
                  disabled={processing}
                  className={`${textFont.className} w-full bg-[#15161b] text-white py-3.5 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-[#c25b5e] transition-colors shadow-lg shadow-[#15161b]/20 disabled:opacity-50 flex items-center justify-center gap-2`}
                >
                  {processing && <Loader2 size={14} className="animate-spin" />}
                  Save Address &amp; Use
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
