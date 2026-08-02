// Inline stroke icons (Lucide-style paths) matching the design.
type P = { size?: number; className?: string };
const base = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className,
});

export const ListIcon = ({ size = 16, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </svg>
);
export const ChartIcon = ({ size = 16, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M6 20V10M12 20V4M18 20v-7" />
  </svg>
);
export const CheckSquareIcon = ({ size = 16, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </svg>
);
export const UsersIcon = ({ size = 16, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
);
export const CalendarIcon = ({ size = 16, className }: P) => (
  <svg {...base(size, className)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 9h18M8 3v4M16 3v4" />
  </svg>
);
export const CheckIcon = ({ size = 16, className }: P) => (
  <svg {...{ ...base(size, className), strokeWidth: 2.6 }}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
export const ChevronRight = ({ size = 14, className }: P) => (
  <svg {...base(size, className)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const SearchIcon = ({ size = 15, className }: P) => (
  <svg {...base(size, className)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);
export const PlayIcon = ({ size = 13, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M8 5v14l11-7z" />
  </svg>
);
export const PlusIcon = ({ size = 14, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const TrashIcon = ({ size = 15, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
  </svg>
);
export const LogOutIcon = ({ size = 16, className }: P) => (
  <svg {...base(size, className)}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
  </svg>
);
export const StarIcon = ({ size = 15, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M12 2l2.9 6.3 6.9.7-5.1 4.6 1.4 6.8L12 17.8 5.9 20.4l1.4-6.8L2.2 9l6.9-.7z" />
  </svg>
);
