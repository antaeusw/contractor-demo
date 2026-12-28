import Link from "next/link";
import { signOut } from "@/app/login/actions";

const LINKS = [
  ["/owner/solicitudes", "Solicitudes"],
  ["/owner/revisar", "Revisar"],
  ["/owner/mejoras", "Mejoras"],
  ["/owner/proveedores", "Proveedores"],
  ["/owner/precios", "Precios"],
  ["/owner/import", "Importar"],
  ["/settings", "Ajustes"],
];

export function OwnerNav() {
  return (
    <nav aria-label="Menú" className="border-b border-neutral-300">
      <ul className="mx-auto flex max-w-2xl overflow-x-auto px-2 text-sm font-medium">
        {LINKS.map(([href, label]) => (
          <li key={href}>
            <Link href={href} prefetch={false} className="flex min-h-12 items-center px-3">
              {label}
            </Link>
          </li>
        ))}
        <li>
          <form action={signOut}>
            <button className="min-h-12 px-3 text-neutral-600">Salir</button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
