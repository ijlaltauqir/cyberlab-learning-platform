import "server-only";
import { notFound } from "next/navigation";
import { z } from "zod";

const numeric = z.coerce.number().int().positive().max(2_147_483_647);

/** "new" becomes null and anything that is not an id becomes the 404 page. */
export function editorId(raw: string): number | null {
  if (raw === "new") return null;
  const parsed = numeric.safeParse(raw);
  if (!parsed.success) notFound();
  return parsed.data;
}

export const queryId = (raw: string | string[] | undefined): number | null => {
  const parsed = numeric.safeParse(raw);
  return parsed.success ? parsed.data : null;
};
