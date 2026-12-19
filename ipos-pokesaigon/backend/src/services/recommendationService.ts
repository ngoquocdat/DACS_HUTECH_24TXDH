import { MENU, BASE_BOWL_PRICE } from "../constants/menu";

// Deterministic candidate generation. No LLM calls in this baseline.
// Server owns all IDs and authoritative prices.
export interface RecommendationRequest {
  maxBudgetVnd: number;
  protein?: keyof typeof MENU.proteins;
  avoidSpicy?: boolean;
}
export interface MenuCandidate {
  selection: {
    base: keyof typeof MENU.bases;
    protein: keyof typeof MENU.proteins;
    toppings: Array<keyof typeof MENU.toppings>;
    sauce: keyof typeof MENU.sauces;
    drink: keyof typeof MENU.drinks;
    quantity: 1;
  };
  totalAmountVnd: number;
  reason: string;
}
export function validateRecommendationRequest(value: unknown): value is RecommendationRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const r = value as Record<string, unknown>;
  if (typeof r.maxBudgetVnd !== "number" || !Number.isSafeInteger(r.maxBudgetVnd) || r.maxBudgetVnd < 99000 || r.maxBudgetVnd > 1000000) return false;
  if (r.protein !== undefined && (typeof r.protein !== "string" || !Object.prototype.hasOwnProperty.call(MENU.proteins, r.protein))) return false;
  if (r.avoidSpicy !== undefined && typeof r.avoidSpicy !== "boolean") return false;
  return true;
}
export function generateCandidates(req: RecommendationRequest, limit = 5): MenuCandidate[] {
  const bases = Object.keys(MENU.bases) as Array<keyof typeof MENU.bases>;
  const proteins = (req.protein ? [req.protein] : Object.keys(MENU.proteins)) as Array<keyof typeof MENU.proteins>;
  const sauces = Object.keys(MENU.sauces) as Array<keyof typeof MENU.sauces>;
  const drinks = Object.keys(MENU.drinks) as Array<keyof typeof MENU.drinks>;
  const out: MenuCandidate[] = [];
  for (const base of bases) for (const protein of proteins) for (const sauce of sauces) for (const drink of drinks) {
    if (req.avoidSpicy && sauce === "spicy_mayo") continue;
    const amount = BASE_BOWL_PRICE + MENU.bases[base].price + MENU.proteins[protein].price
      + MENU.sauces[sauce].price + MENU.drinks[drink].price;
    if (amount > req.maxBudgetVnd) continue;
    out.push({
      selection: { base, protein, toppings: [], sauce, drink, quantity: 1 },
      totalAmountVnd: amount,
      reason: `Phần poke ${MENU.proteins[protein].name} với ${MENU.bases[base].name}, giá ${amount.toLocaleString("vi-VN")}đ phù hợp ngân sách.`,
    });
  }
  // Stable ordering, bounded response for low-traffic thesis.
  return out.sort((a,b)=>a.totalAmountVnd - b.totalAmountVnd || a.selection.base.localeCompare(b.selection.base))
    .slice(0, limit);
}
export function publicMenu() {
  return { baseBowlPriceVnd: BASE_BOWL_PRICE, ...MENU };
}
