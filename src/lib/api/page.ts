import "server-only";
import { notFound } from "next/navigation";
import { ApiError } from "./errors";

/** Services throw ApiError. In a page, "not found" becomes the 404 page and "locked" becomes null. */
export async function orLocked<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.code === "module_locked") return null;
    throw error;
  }
}
