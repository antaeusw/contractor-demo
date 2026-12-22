import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { getContractor, iconUrl } from "./contractor";

// The contractor's name, icon and colour for every customer page.
export async function brandMetadata(slug: string): Promise<Metadata> {
  const contractor = await getContractor(slug);
  if (!contractor) notFound();

  return {
    title: contractor.name,
    manifest: `/c/${contractor.slug}/manifest.webmanifest`,
    icons: {
      icon: { url: iconUrl(contractor, 192), type: "image/png", sizes: "192x192" },
      apple: { url: iconUrl(contractor, 180), sizes: "180x180" },
    },
    appleWebApp: { capable: true, title: contractor.name },
  };
}

export async function brandViewport(slug: string): Promise<Viewport> {
  return { themeColor: (await getContractor(slug))?.primary_colour };
}
