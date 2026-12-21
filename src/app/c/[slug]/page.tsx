import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { getContractor, iconUrl, initials, textOn } from "@/lib/contractor";

// Wait for the contractor's brand, so nothing unbranded is ever shown.
export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/c/[slug]">): Promise<Metadata> {
  const contractor = await getContractor((await params).slug);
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

export async function generateViewport({
  params,
}: PageProps<"/c/[slug]">): Promise<Viewport> {
  const contractor = await getContractor((await params).slug);
  return { themeColor: contractor?.primary_colour };
}

export default async function CustomerHomePage({ params }: PageProps<"/c/[slug]">) {
  const contractor = await getContractor((await params).slug);
  if (!contractor) notFound();

  const { name, logo_url, primary_colour, secondary_colour } = contractor;

  return (
    <main
      className="flex flex-1 flex-col items-center justify-center gap-6 p-6 text-center"
      style={{ backgroundColor: primary_colour, color: textOn(primary_colour) }}
    >
      {logo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logo_url}
          alt=""
          className="h-40 w-40 rounded-3xl bg-white object-contain p-4"
        />
      ) : (
        <div
          aria-hidden
          className="flex h-40 w-40 items-center justify-center rounded-3xl text-6xl font-bold"
          style={{
            backgroundColor: secondary_colour,
            color: textOn(secondary_colour),
          }}
        >
          {initials(name)}
        </div>
      )}
      <h1 className="max-w-full text-4xl font-bold break-words">{name}</h1>
      <div
        aria-hidden
        className="h-2 w-24 rounded-full"
        style={{ backgroundColor: secondary_colour }}
      />
    </main>
  );
}
