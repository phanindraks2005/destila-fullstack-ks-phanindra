"use client";

import { ErrorState } from "@/components/app/states";
import { ERRORS } from "@/lib/ui/copy";

/** Any unexpected failure on a screen: a plain message and a way to try again, never a stack trace. */
export default function ScreenError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <div className="space-y-4">
      <ErrorState heading="h1" title="This screen could not be shown" message={ERRORS.generic} />
      <button type="button" onClick={() => unstable_retry()} className="rounded-[8px] bg-primary px-4 py-2.5 text-base font-semibold text-primary-foreground">
        Try again
      </button>
    </div>
  );
}
