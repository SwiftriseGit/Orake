import { z } from "zod";

export const signupformSchema = z.object({
  fullname: z.string().min(3, "Full name must be at least 3 characters").trim(),
  email: z.email("Invalid email address").trim(),
  phone: z
    .string()
    .min(10, "Phone number must be at least 10 digits")
    .regex(/^[0-9\+\-\s]+$/, "Only numbers allowed"),
});

export type signupFormType = z.infer<typeof signupformSchema>;
