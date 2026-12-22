import { OwnerNav } from "./owner-nav";

export default function OwnerLayout({ children }: LayoutProps<"/owner">) {
  return (
    <>
      <OwnerNav />
      {children}
    </>
  );
}
