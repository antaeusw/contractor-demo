import Link from "next/link";

export default function OwnerLayout({ children }: LayoutProps<"/owner">) {
  return (
    <>
      <nav aria-label="Menú" className="border-b border-neutral-300">
        <ul className="mx-auto flex max-w-2xl overflow-x-auto px-2 text-sm font-medium">
          {[
            ["/owner/proveedores", "Proveedores"],
            ["/owner/precios", "Precios"],
            ["/owner/import", "Importar"],
            ["/settings", "Ajustes"],
          ].map(([href, label]) => (
            <li key={href}>
              <Link href={href} prefetch={false} className="flex min-h-12 items-center px-3">
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {children}
    </>
  );
}
