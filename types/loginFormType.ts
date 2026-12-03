import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.email("Invalid email address").trim(),
});

export type loginFormType = z.infer<typeof loginFormSchema>;