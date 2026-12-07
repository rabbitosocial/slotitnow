/** Official-style Google Calendar icon — inline SVG for crisp rendering at any size. */
export default function GoogleCalendarIcon({ size = 40 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      width={size}
      height={size}
    >
      {/* Calendar body — white */}
      <rect x="24" y="50" width="152" height="130" rx="12" fill="#fff" />

      {/* Top bar — blue */}
      <rect x="24" y="50" width="152" height="36" rx="12" fill="#4285F4" />
      <rect x="24" y="70" width="152" height="16" fill="#4285F4" />

      {/* Clips */}
      <rect x="60" y="30" width="14" height="40" rx="7" fill="#1A73E8" />
      <rect x="126" y="30" width="14" height="40" rx="7" fill="#1A73E8" />

      {/* Grid lines */}
      <line x1="24" y1="120" x2="176" y2="120" stroke="#E0E0E0" strokeWidth="1.5" />
      <line x1="24" y1="150" x2="176" y2="150" stroke="#E0E0E0" strokeWidth="1.5" />
      <line x1="90" y1="86" x2="90" y2="180" stroke="#E0E0E0" strokeWidth="1.5" />
      <line x1="134" y1="86" x2="134" y2="180" stroke="#E0E0E0" strokeWidth="1.5" />

      {/* Event blocks — row 1 */}
      <rect x="50" y="96" width="30" height="16" rx="3" fill="#EA4335" />
      <rect x="98" y="96" width="28" height="16" rx="3" fill="#34A853" />
      <rect x="142" y="96" width="28" height="16" rx="3" fill="#FBBC04" />

      {/* Event blocks — row 2 */}
      <rect x="50" y="128" width="30" height="14" rx="3" fill="#4285F4" />
      <rect x="98" y="128" width="28" height="14" rx="3" fill="#EA4335" />
      <rect x="142" y="128" width="28" height="14" rx="3" fill="#34A853" />

      {/* Event blocks — row 3 */}
      <rect x="50" y="157" width="30" height="14" rx="3" fill="#FBBC04" />
      <rect x="98" y="157" width="28" height="14" rx="3" fill="#4285F4" />
      <rect x="142" y="157" width="28" height="14" rx="3" fill="#EA4335" />
    </svg>
  );
}
