import type { Lab } from "@/lib/sim/lab";
import { defensiveLabs } from "./defensive";
import { foundationLabs } from "./foundations";
import { offensiveLabs } from "./offensive";
import { operatorLabs } from "./operators";

/** Contains answers and checks. Import this from server code only; pages use lib/services/labs. */
export const labs: Lab[] = [...foundationLabs, ...operatorLabs, ...offensiveLabs, ...defensiveLabs];

const bySlug = new Map(labs.map((l) => [l.slug, l]));
export const findLab = (slug: string) => bySlug.get(slug) ?? null;
