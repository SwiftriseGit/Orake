import { create } from "zustand";

export type AuthModalView = "login" | "signup" | "verify-otp";

export interface OtpSignupData {
  name: string;
  email: string;
  phone: string;
}

interface AuthState {
  isAuthModalOpen: boolean;
  authModalView: AuthModalView;
  otpEmail: string;
  otpSignupData: OtpSignupData | null;
  redirectAfterLogin: string | null;
  openAuthModal: (view?: AuthModalView) => void;
  closeAuthModal: () => void;
  setAuthModalView: (view: AuthModalView) => void;
  setOtpEmail: (email: string) => void;
  setOtpSignupData: (data: OtpSignupData | null) => void;
  setRedirectAfterLogin: (path: string | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthModalOpen: false,
  authModalView: "login",
  otpEmail: "",
  otpSignupData: null,
  redirectAfterLogin: null,
  openAuthModal: (view = "login") => set({ isAuthModalOpen: true, authModalView: view }),
  closeAuthModal: () => set({ isAuthModalOpen: false, otpSignupData: null, redirectAfterLogin: null }),
  setAuthModalView: (view) => set({ authModalView: view }),
  setOtpEmail: (email) => set({ otpEmail: email }),
  setOtpSignupData: (data) => set({ otpSignupData: data }),
  setRedirectAfterLogin: (path) => set({ redirectAfterLogin: path }),
}));
