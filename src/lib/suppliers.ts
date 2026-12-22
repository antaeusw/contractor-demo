import "server-only";
import { z } from "zod";
import { supabaseAdmin } from "./supabase-admin";

const COLUMNS =
  "id, name, trade, contact, phone, email, website, account_number, discount_percent, notes";

export type Supplier = {
  id: string;
  name: string;
  trade: string | null;
  contact: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  account_number: string | null;
  discount_percent: number;
  notes: string | null;
};

export async function listSuppliers(contractorId: string): Promise<Supplier[]> {
  const { data, error } = await supabaseAdmin()
    .from("suppliers")
    .select(COLUMNS)
    .eq("contractor_id", contractorId)
    .order("name");
  if (error) throw error;
  return data;
}

export async function getSupplier(contractorId: string, id: string): Promise<Supplier | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const { data, error } = await supabaseAdmin()
    .from("suppliers")
    .select(COLUMNS)
    .eq("contractor_id", contractorId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}
