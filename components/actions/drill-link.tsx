"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { href, viewOf } from "@/lib/ui/params";

/** From another screen into the overview's drill-down (e.g. a PO), keeping month and date. */
export function DrillLinkTo({ po, line, className, children }: { po?: string; line?: string; className?: string; children: React.ReactNode }) {
  const sp = useSearchParams();
  return (
    <Link href={href("/", viewOf(sp), { po, line })} className={className}>
      {children}
    </Link>
  );
}
