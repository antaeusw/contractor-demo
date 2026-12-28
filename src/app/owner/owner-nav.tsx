import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";

export async function OwnerNav() {
  const t = ownerTexts((await getOwnerContractor()).owner_language);
  const links = [
    ["/owner/solicitudes", t.requests],
    ["/owner/revisar", t.review],
    ["/owner/mejoras", t.improvements],
    ["/owner/proveedores", t.suppliers],
    ["/owner/precios", t.prices],
    ["/owner/import", t.importNav],
    ["/settings", t.settings],
  ];
  return (
    <nav aria-label={t.menu} className="border-b border-neutral-300">
      <ul className="mx-auto flex max-w-2xl overflow-x-auto px-2 text-sm font-medium">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} prefetch={false} className="flex min-h-12 items-center px-3">
              {label}
            </Link>
          </li>
        ))}
        <li>
          <form action={signOut}>
            <button className="min-h-12 px-3 text-neutral-600">{t.signOut}</button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
