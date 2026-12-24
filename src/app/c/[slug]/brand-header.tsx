import { initials, textOn, type Contractor } from "@/lib/contractor";

export const brandColours = ({ primary_colour }: Contractor) => ({
  backgroundColor: primary_colour,
  color: textOn(primary_colour),
});

export function BrandHeader({ contractor }: { contractor: Contractor }) {
  const { name, logo_url } = contractor;
  return (
    <header className="flex items-center gap-3 px-5 py-4" style={brandColours(contractor)}>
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
  );
}
