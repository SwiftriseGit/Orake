import { connectDB } from "@/lib/db";
import { Address } from "@/models/Address";
import { getSession } from "@/lib/session";

export async function getAddresses() {
  const session = await getSession();
  if (!session?.user) return [];

  try {

    await connectDB();
    const addresses = await Address.find({ userId: session.user.id }).lean();

    return JSON.parse(JSON.stringify(addresses));
  } catch (error) {
    console.error("Failed to fetch addresses:", error);
    return [];
  }
}
