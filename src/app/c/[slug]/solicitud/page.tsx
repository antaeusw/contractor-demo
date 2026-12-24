import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { brandMetadata, brandViewport } from "@/lib/brand-metadata";
import { getContractor, initials, textOn, type Language } from "@/lib/contractor";
import { pickLanguage } from "@/lib/request-texts";
import { RequestForm } from "./request-form";

// Wait for the contractor's brand, so nothing unbranded is ever shown.
export const instant = false;
// Transcribing and translating a new request runs after it is sent.
export const maxDuration = 300;

type Props = PageProps<"/c/[slug]/solicitud">;

export async function generateMetadata({ params }: Props) {
  return brandMetadata((await params).slug);
}

export async function generateViewport({ params }: Props) {
  return brandViewport((await params).slug);
}

export default async function RequestPage({ params }: Props) {
  const contractor = await getContractor((await params).slug);
  if (!contractor) notFound();
  const { name, slug, logo_url, primary_colour, languages } = contractor;
  const colours = { backgroundColor: primary_colour, color: textOn(primary_colour) };

  return (
    <>
      <header className="flex items-center gap-3 px-5 py-4" style={colours}>
        {logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo_url} alt="" className="h-12 w-12 rounded-lg bg-white object-contain p-1" />
        ) : (
          <span aria-hidden className="text-2xl font-bold">
            {initials(name)}
          </span>
        )}
        <span className="min-w-0 text-lg font-bold break-words">{name}</span>
      </header>
      <RequestForm
        slug={slug}
        contractorName={name}
        colours={colours}
        languages={languages as Language[]}
        firstLanguage={pickLanguage((await headers()).get("accept-language"), languages)}
      />
    </>
  );
}
