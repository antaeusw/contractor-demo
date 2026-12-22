import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { brandMetadata, brandViewport } from "@/lib/brand-metadata";
import { getContractor, initials, textOn } from "@/lib/contractor";
import { pickLanguage, REQUEST_TEXTS } from "@/lib/request-texts";

// Wait for the contractor's brand, so nothing unbranded is ever shown.
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/c/[slug]">) {
  return brandMetadata((await params).slug);
}

export async function generateViewport({ params }: PageProps<"/c/[slug]">) {
  return brandViewport((await params).slug);
}

export default async function CustomerHomePage({ params }: PageProps<"/c/[slug]">) {
  const contractor = await getContractor((await params).slug);
  if (!contractor) notFound();

  const { name, logo_url, primary_colour, secondary_colour } = contractor;
  const language = pickLanguage((await headers()).get("accept-language"), contractor.languages);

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
      <Link
        href={`/c/${contractor.slug}/solicitud`}
        prefetch={false}
        lang={language}
        className="rounded-xl px-8 py-4 text-lg font-semibold"
        style={{ backgroundColor: secondary_colour, color: textOn(secondary_colour) }}
      >
        {REQUEST_TEXTS[language].cta}
      </Link>
    </main>
  );
}
