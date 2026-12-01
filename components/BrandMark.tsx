import { cn } from "../lib/utils";

interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("w-5 h-5", className)}
    >
      <rect
        x="2.5"
        y="2.5"
        width="19"
        height="19"
        rx="4"
        className="stroke-zinc-700 fill-zinc-900"
        strokeWidth="1.25"
      />
      <path
        d="M7.5 8.5L16.5 8.5M7.5 15.5L16.5 15.5M7.5 8.5L16.5 15.5M16.5 8.5L7.5 15.5"
        className="stroke-zinc-500"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="7.5" cy="8.5" r="2" className="fill-zinc-100" />
      <circle cx="16.5" cy="8.5" r="2" className="fill-emerald-400" />
      <circle cx="7.5" cy="15.5" r="2" className="fill-zinc-400" />
      <circle cx="16.5" cy="15.5" r="2" className="fill-zinc-100" />
    </svg>
  );
}
