import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { brandMetadata, brandViewport } from "@/lib/brand-metadata";
import { getContractor, type Language } from "@/lib/contractor";
import { pickLanguage } from "@/lib/request-texts";
import { BrandHeader, brandColours } from "../brand-header";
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
  const { name, slug, languages } = contractor;

  return (
    <>
      <BrandHeader contractor={contractor} />
      <RequestForm
        slug={slug}
        contractorName={name}
        colours={brandColours(contractor)}
        languages={languages as Language[]}
        firstLanguage={pickLanguage((await headers()).get("accept-language"), languages)}
      />
    </>
  );
}
