/** Two-letter initials for an owner. */
export function Initials({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const ini = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    // The letters are drawn by CSS, not text, so they never become part of a button's name
    // (the name is already written out next to them).
    <span
      aria-hidden
      data-initials={ini}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-nav-active font-bold text-muted-foreground before:content-[attr(data-initials)] ${size === "lg" ? "size-11 text-base" : size === "sm" ? "size-7 text-[11px]" : "size-9 text-sm"}`}
    />
  );
}
