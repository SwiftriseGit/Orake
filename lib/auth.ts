import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { db, getDb } from "./db";
import type { Db } from "mongodb";
import { emailOTP } from "better-auth/plugins";
import { sendOTPEmail } from "./mailer";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { claimGuestOrdersForUser } from "./order-tracking";

export const auth = betterAuth({
  database: mongodbAdapter(db as unknown as Db),

  trustedOrigins: Array.from(
    new Set(
      [
        process.env.BETTER_AUTH_URL?.trim(),
        process.env.NEXT_PUBLIC_APP_URL?.trim(),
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
			const rawEmail = ctx.body?.email;
			if (!rawEmail || typeof rawEmail !== "string") return;
			const email = rawEmail.trim().toLowerCase();

			const isOtpSend = ctx.path === "/email-otp/send-verification-otp";
			const isOtpVerify =
				ctx.path === "/sign-in/email-otp" || ctx.path === "/email-otp/verify-email";

			if (isOtpSend || isOtpVerify) {
				const existing = await ctx.context.internalAdapter.findUserByEmail(email);
				const existingUser =
					(existing?.user as any) ||
					(await (await getDb()).collection("user").findOne({ email }));

				if (existingUser?.isBlocked) {
					throw new APIError("FORBIDDEN", {
						message: "Your account has been blocked by the administrator. Please contact support.",
					});
				}

				if (existingUser?.isDelete) {
					throw new APIError("FORBIDDEN", {
						message: "This account has been deleted. Please contact support.",
					});
				}

				if (isOtpSend) {
					const intent =
						ctx.headers?.get("x-auth-intent") ||
						ctx.request?.headers.get("x-auth-intent");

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
			}
		}),
		after: createAuthMiddleware(async (ctx) => {
			const newSession = ctx.context.newSession;
			if (newSession?.user?.id && newSession?.user?.email) {
				await claimGuestOrdersForUser(newSession.user.id, newSession.user.email).catch((err) => {
					console.error("Failed to claim guest orders on auth:", err);
				});
			}
		}),
	},

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const email = user.email?.trim().toLowerCase();
          if (email) {
            const mongoDb = await getDb();
            const existingDoc = await mongoDb.collection("user").findOne({ email });
            if (existingDoc?.isBlocked) {
              throw new APIError("FORBIDDEN", {
                message: "Your account has been blocked by the administrator. Please contact support.",
              });
            }
            if (existingDoc?.isDelete) {
              throw new APIError("FORBIDDEN", {
                message: "This account has been deleted. Please contact support.",
              });
            }
          }
        },
      },
    },
    session: {
      create: {
        before: async (session, ctx) => {
          if (!ctx) return;
          const user = await ctx.context.internalAdapter.findUserById(session.userId);
          if ((user as any)?.isBlocked) {
            throw new APIError("FORBIDDEN", {
              message: "Your account has been blocked by the administrator. Please contact support.",
            });
          }
          if ((user as any)?.isDelete) {
            throw new APIError("FORBIDDEN", {
              message: "This account has been deleted. Please contact support.",
            });
          }
        },
      },
    },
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
        input: false,
      },
      isBlocked: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      isDelete: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
});