import mongoose from "mongoose";
import connectdb from "@/server/db";

/** No database to ask: none is configured, or the site is being built. */
const mayUseFallback = () =>
  !process.env.MONGO_URI ||
  process.env.NEXT_PHASE === "phase-production-build";

/**
 * Runs a read against MongoDB and returns plain JSON that is safe to pass to
 * client components. Returns null when nothing was found.
 *
 * Throws when the database fails on the running site, on purpose: Next.js then
 * keeps serving the last good copy of a cached page instead of replacing it
 * with fallback content.
 */
export async function read<T>(
  label: string,
  query: () => Promise<unknown>
): Promise<T | null> {
  try {
    await connectdb();
    const result = await query();
    if (!result || (Array.isArray(result) && result.length === 0)) return null;
    return JSON.parse(JSON.stringify(result)) as T;
  } catch (error) {
    // An id in the address that could never exist is simply not found
    if (error instanceof mongoose.Error.CastError) return null;
    if (!mayUseFallback()) throw error;
    console.warn(`Could not read ${label}:`, error);
    return null;
  }
}
