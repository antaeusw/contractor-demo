import { getOwnerContractor } from "@/lib/owner-auth";
import { OwnerNav } from "./owner-nav";

export const instant = false;

export default async function OwnerLayout({ children }: LayoutProps<"/owner">) {
  const { owner_language } = await getOwnerContractor();
  return (
    <div lang={owner_language} className="contents">
      <OwnerNav />
      {children}
    </div>
  );
}
