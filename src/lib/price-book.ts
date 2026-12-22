import "server-only";
import { supabaseAdmin } from "./supabase-admin";

export type PriceBookItem = {
  id: string;
  name: string;
  unit: string;
  unit_price: number;
  list_price: number | null;
  discount_percent: number | null;
  price_date: string;
  supplier_id: string | null;
  supplier_name: string | null;
};

// Supabase returns at most 1,000 rows at a time, so read page by page.
export async function loadPriceBook(contractorId: string): Promise<PriceBookItem[]> {
  const PAGE = 1000;
  const items: PriceBookItem[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabaseAdmin()
      .from("price_book_items")
      .select(
        "id, name, unit, unit_price, list_price, discount_percent, price_date, supplier_id, suppliers(name)",
      )
      .eq("contractor_id", contractorId)
      .order("name")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const { suppliers, ...item } of data) {
      const supplier = suppliers as unknown as { name: string } | null;
      items.push({ ...item, supplier_name: supplier?.name ?? null });
    }
    if (data.length < PAGE) return items;
  }
}
