import { getContractor, iconUrl } from "@/lib/contractor";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/c/[slug]/manifest.webmanifest">,
) {
  const contractor = await getContractor((await params).slug);
  if (!contractor) return new Response(null, { status: 404 });

  const home = `/c/${contractor.slug}`;
  const icon = (size: number, purpose: "any" | "maskable") => ({
    src: iconUrl(contractor, size),
    sizes: `${size}x${size}`,
    type: "image/png",
    purpose,
  });

  return Response.json(
    {
      id: home,
      name: contractor.name,
      short_name: contractor.name,
      start_url: home,
      scope: home,
      display: "standalone",
      theme_color: contractor.primary_colour,
      background_color: contractor.primary_colour,
      icons: [icon(192, "any"), icon(512, "any"), icon(512, "maskable")],
    },
    {
      headers: {
        "Content-Type": "application/manifest+json",
        "Cache-Control": "no-cache",
      },
    },
  );
}
