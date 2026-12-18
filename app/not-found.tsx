import Link from "next/link";
import { EmptyState } from "@/components/app/states";

export default function NotFound() {
  return (
    <EmptyState heading="h1" title="There is no screen at this address" message="The link may be old or mistyped. Start from the month overview.">
      <Link href="/" className="mt-3 inline-block text-base font-semibold underline decoration-input underline-offset-4 hover:decoration-foreground">
        Go to the overview
      </Link>
    </EmptyState>
  );
}
