import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { db } from "./db";
import type { Db } from "mongodb";
import { emailOTP } from "better-auth/plugins";
import { sendOTPEmail } from "./mailer";
import { createAuthMiddleware, APIError } from "better-auth/api";

export const auth = betterAuth({
  database: mongodbAdapter(db as unknown as Db),

  trustedOrigins: Array.from(
    new Set(
      [
        process.env.BETTER_AUTH_URL?.trim(),
        process.env.NEXT_PUBLIC_APP_URL?.trim(),
        process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : undefined,
      ]
        .filter((url): url is string => Boolean(url))
        .flatMap((url) => {
          try {
            const parsed = new URL(url);
            const origins = [parsed.origin];
            if (parsed.hostname.startsWith("www.")) {
              origins.push(`${parsed.protocol}//${parsed.hostname.slice(4)}${parsed.port ? `:${parsed.port}` : ""}`);
            } else if (!["localhost", "127.0.0.1"].includes(parsed.hostname)) {
              origins.push(`${parsed.protocol}//www.${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}`);
            }
            return origins;
          } catch {
            return [];
          }
        })
    )
  ),

  // ─── AUTH HOOKS ───
	hooks: {
		before: createAuthMiddleware(async (ctx) => {
			const email = ctx.body?.email;
			if (!email || typeof email !== "string") return;

			if (ctx.path === "/email-otp/send-verification-otp") {
				const intent =
					ctx.headers?.get("x-auth-intent") ||
					ctx.request?.headers.get("x-auth-intent");
				const existing = await ctx.context.internalAdapter.findUserByEmail(email);

				if ((existing?.user as any)?.isDelete) {
					throw new APIError("FORBIDDEN", {
						message: "Your account has been deactivated. Please contact support.",
					});
				}

				if (intent === "login" && !existing) {
					throw new APIError("NOT_FOUND", {
						message: "No account found with this email address. Please sign up first.",
					});
				}

				if (intent === "signup" && existing) {
					throw new APIError("UNPROCESSABLE_ENTITY", {
						message: "Email already registered. Please sign in instead.",
					});
				}
			}

			if (ctx.path === "/sign-in/email-otp") {
				const existing = await ctx.context.internalAdapter.findUserByEmail(email);
				if ((existing?.user as any)?.isDelete) {
					throw new APIError("FORBIDDEN", {
						message: "Your account has been deactivated. Please contact support.",
					});
				}
			}
		}),
	},
  plugins: [
    emailOTP({
      otpLength: 4,
      async sendVerificationOTP({ email, otp, type }) {
        if (type === "sign-in" || type === "email-verification") {
          await sendOTPEmail(email, otp, type === "sign-in" ? "Sign-In" : "Verification");
        }
      },
    }),
  ],

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },

  user: {
    additionalFields: {
      phone: {
        type: "string",
        required: false,
        input: true,
      },
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
      },
      isDelete: {
        type: "boolean",
        required: false,
        defaultValue: false,
      },
    },
  },
});