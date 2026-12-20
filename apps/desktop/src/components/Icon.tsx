const paths = {
  mail: "M3 6h18v12H3z M3 7l9 7 9-7",
  lock: "M5 11h14v10H5z M8 11V8a4 4 0 0 1 8 0v3 M12 15v2",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21c0-4 4-6 8-6s8 2 8 6",
  userPlus: "M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M3 21c0-4 3-6 7-6 2 0 4 .5 5 1.5 M19 13v7 M15.5 16.5h7",
  people: "M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M2 21c0-4 3-6 7-6s7 2 7 6 M16 5a3.5 3.5 0 0 1 0 7 M18 15c3 .6 4 2.800 4 6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  eyeOff: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M4 4l16 16",
  arrow: "M4 12h15 M13 6l6 6-6 6",
  back: "M20 12H5 M11 6l-6 6 6 6",
};

export type IconName = keyof typeof paths;

export function Icon({ name, className = "size-6" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d={paths[name]} />
    </svg>
  );
}
