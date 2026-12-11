/** Two linked rings: something goes out and comes back. */
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2 font-display text-xl font-bold">
      <svg aria-hidden viewBox="0 0 32 32" className="size-7">
        <rect width="32" height="32" rx="8" fill={light ? "#ffc21a" : "#1f4d3d"} />
        <circle cx="12.5" cy="16" r="5.5" fill="none" stroke={light ? "#17251f" : "#ffc21a"} strokeWidth="3" />
        <circle cx="19.5" cy="16" r="5.5" fill="none" stroke={light ? "#17251f" : "#fff"} strokeWidth="3" />
      </svg>
      LendLoop
    </span>
  );
}
