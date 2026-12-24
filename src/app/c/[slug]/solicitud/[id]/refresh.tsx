"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Loads the page again every few seconds while the request is being read.
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    let left = 40;
    const timer = setInterval(() => {
      if (left-- <= 0) clearInterval(timer);
      else if (!document.hidden) router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
