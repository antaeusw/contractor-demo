import { cache } from "react";
import { supabase } from "./supabase";

export const LANGUAGE_CODES = ["es", "en", "de", "sv", "fi", "fr"] as const;
export type Language = (typeof LANGUAGE_CODES)[number];

export type Contractor = {
  name: string;
  slug: string;
  logo_url: string | null;
  primary_colour: string;
  secondary_colour: string;
  languages: string[];
};

// cache() means one page visit asks the database only once.
export const getContractor = cache(
  async (slug: string): Promise<Contractor | null> => {
    const { data, error } = await supabase
      .from("contractors")
      .select("name, slug, logo_url, primary_colour, secondary_colour, languages")
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      throw new Error(`Could not load contractor: ${error.message}`);
    }
    return data;
  },
);

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join("")
    .toUpperCase();
}

// Black or white, whichever is easier to read on the given colour.
export function textOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

// The address changes whenever the brand does, so phones fetch the new icon.
export function iconUrl(contractor: Contractor, size: number) {
  const version = [
    contractor.primary_colour.slice(1),
    contractor.logo_url?.split("/").pop() ?? initials(contractor.name),
  ].join("-");
  return `/c/${contractor.slug}/icon/${size}?v=${encodeURIComponent(version)}`;
}
