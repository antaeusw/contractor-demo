import { ImageResponse } from "next/og";
import { getContractor, initials, textOn } from "@/lib/contractor";

const SIZES = [180, 192, 512];

async function loadLogo(url: string) {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:image/png;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

// App icon: the logo (or initials) on the contractor's main colour. The logo
// stays in the middle because phones crop icons to a circle or rounded square.
export async function GET(
  _request: Request,
  { params }: RouteContext<"/c/[slug]/icon/[size]">,
) {
  const { slug, size: sizeText } = await params;
  const size = Number(sizeText);
  const contractor = SIZES.includes(size) ? await getContractor(slug) : null;
  if (!contractor) return new Response(null, { status: 404 });

  const logo = contractor.logo_url && (await loadLogo(contractor.logo_url));
  const box = Math.round(size * 0.58);
  const logoSize = Math.round(size * 0.48);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: contractor.primary_colour,
          color: textOn(contractor.primary_colour),
          fontSize: size * 0.4,
        }}
      >
        {logo ? (
          <div
            style={{
              width: box,
              height: box,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "white",
              borderRadius: size * 0.1,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logo}
              alt=""
              width={logoSize}
              height={logoSize}
              style={{ objectFit: "contain" }}
            />
          </div>
        ) : (
          initials(contractor.name)
        )}
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "Cache-Control": "public, max-age=300" },
    },
  );
}
