import { CountUp } from "@/components/app/count-up";

/** The headline number: condensed Barlow, large enough to read from the back of the room. */
export function BigPct({ value }: { value: number }) {
  return (
    <p className="font-display text-[9.5rem] font-semibold leading-[0.85] tracking-tight" data-testid="headline-score">
      <CountUp value={value} as="pct" duration={1.1} />
    </p>
  );
}
