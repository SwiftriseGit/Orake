"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { User, Mail, Phone, Check, Loader2, ShieldCheck, ArrowRight } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { titleFont, textFont } from "@/lib/fonts";


export default function ProfileTab({ userRole = "user" }: { userRole?: string }) {
  const session = authClient.useSession();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeRole = session.data?.user ? (session.data.user as any).role : userRole;
  const isAdmin = isAdminRole(activeRole);
  const isSuperAdmin = isSuperAdminRole(activeRole);
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm({
    defaultValues: {
      name: "",
      email: "",
      phone: "",
    }
  });

  const watchPhone = watch("phone");

  useEffect(() => {
    if (session.data?.user) {
      reset({
        name: session.data.user.name || "",
        email: session.data.user.email || "",
        phone: (session.data.user as any).phone || "",
      });
    }
  }, [session.data, reset]);

  const onSubmit = async (data: any) => {
    setSaving(true);
    try {
      const { error } = await authClient.updateUser({
        name: data.name,
        phone: data.phone,
      });

      if (error) {
        toast.error(error.message || "Failed to update profile");
      } else {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="bg-[#15161b] text-white rounded-[2rem] p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#c25b5e]/20 text-[#c25b5e] flex items-center justify-center shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <p className={`${textFont.className} text-[10px] font-bold uppercase tracking-[0.22em] text-[#c25b5e]`}>
                {isSuperAdmin ? "Super Admin Access" : "Administrator Access"}
              </p>
              <h3 className={`${titleFont.className} text-xl sm:text-2xl uppercase tracking-wide text-white`}>
                Admin Dashboard
              </h3>
              <p className={`${textFont.className} text-xs text-gray-400 mt-0.5`}>
                Manage products, orders, tracking links, and users.
              </p>
            </div>
          </div>
          <Link
            href="/admin"
            className={`${textFont.className} inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest bg-[#c25b5e] hover:bg-[#de3e4f] text-white transition-all shadow-lg shadow-[#c25b5e]/25 shrink-0`}
          >
            Go to Admin Panel <ArrowRight size={14} />
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="bg-white border border-gray-200 rounded-[1.5rem] sm:rounded-[2rem] p-5 sm:p-8 lg:p-10 shadow-[0_20px_50px_rgba(0,0,0,0.06)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 sm:mb-8 gap-4">
        <h3 className={`${titleFont.className} text-2xl uppercase tracking-wide text-[#15161b]`}>
          Personal Info
        </h3>
        <button
          type="submit"
          disabled={saving}
          className={`${textFont.className} flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all disabled:opacity-50 ${
            saved
              ? "bg-green-500 text-white"
              : "bg-[#15161b] hover:bg-[#c25b5e] text-white shadow-lg shadow-[#c25b5e]/20"
          }`}
        >
          {saving ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : saved ? <><Check size={14} /> Saved!</> : "Save Changes"}
        </button>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className={`${textFont.className} block text-xs font-semibold uppercase tracking-[0.2em] text-gray-400 mb-2`}>Full Name</label>
            <div className="relative">
              <User size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
              <input type="text" {...register("name", { required: "Name is required" })}
                className={`${textFont.className} w-full border-2 border-gray-200 bg-gray-50 pl-11 pr-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl ${errors.name ? 'border-red-400' : ''}`}
              />
            </div>
          </div>
          <div>
            <label className={`${textFont.className} block text-xs font-semibold uppercase tracking-[0.2em] text-gray-400 mb-2`}>Email Address</label>
            <div className="relative">
              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
              <input type="email" {...register("email", { required: "Email is required" })} readOnly
                className={`${textFont.className} w-full border-2 border-gray-200 bg-gray-100 pl-11 pr-4 py-3 text-base sm:text-sm font-medium text-gray-500 cursor-not-allowed rounded-xl`}
              />
            </div>
          </div>
        </div>

        <div>
          <label className={`${textFont.className} block text-xs font-semibold uppercase tracking-[0.2em] text-gray-400 mb-2`}>Phone Number</label>
          <div className="relative">
            <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-300" />
            <input type="tel" {...register("phone", { required: "Phone is required" })}
              className={`${textFont.className} w-full border-2 ${!watchPhone ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-gray-50'} pl-11 pr-4 py-3 text-base sm:text-sm font-medium text-[#15161b] focus:border-[#c25b5e] focus:bg-white focus:outline-none transition-all rounded-xl`}
              placeholder="+91 98765 43210"
            />
          </div>
        </div>
      </div>
    </form>
    </div>
  );
}
