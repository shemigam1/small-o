export function Logo({ size = 28 }: { size?: number }) {
  const inner = Math.round(size * 0.36);
  return (
    <div
      className="flex flex-shrink-0 items-center justify-center rounded-[7px] bg-orange"
      style={{ width: size, height: size, boxShadow: "0 2px 8px rgba(255,106,26,.35)" }}
    >
      <div
        className="rounded-[2px] bg-white"
        style={{ width: inner, height: inner, transform: "rotate(45deg)" }}
      />
    </div>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <Logo size={size} />
      <span className="text-[15px] font-bold tracking-[-0.01em]">smallo</span>
    </div>
  );
}
