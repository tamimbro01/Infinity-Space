import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart }) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Top-Left Custom SVG Title Emblem & Primary CTA */}
      <div className="max-w-md pointer-events-auto">
        <div className="mb-5">
          <svg
            viewBox="0 0 380 120"
            className="w-72 md:w-96 h-auto drop-shadow-[0_6px_20px_rgba(9,14,32,0.7)]"
            role="img"
            aria-label="Infinity Space"
          >
            <defs>
              <linearGradient id="logoRing" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="50%" stopColor="#a855f7" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
              <linearGradient id="logoText" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
            </defs>

            {/* Orbital Ring */}
            <ellipse
              cx="190"
              cy="64"
              rx="168"
              ry="32"
              transform="rotate(-8 190 64)"
              fill="none"
              stroke="url(#logoRing)"
              strokeWidth="5"
              strokeLinecap="round"
              opacity="0.9"
            />

            {/* Stylized Mini Rocket Icon */}
            <g transform="translate(322, 16) rotate(32)">
              <path
                d="M12 0 C18 8, 20 18, 18 28 L6 28 C4 18, 6 8, 12 0 Z"
                fill="#f8fafc"
                stroke="#0f172a"
                strokeWidth="2"
              />
              <path d="M12 0 C16 5, 17 10, 17 12 L7 12 C7 10, 8 5, 12 0 Z" fill="#ef4444" />
              <circle cx="12" cy="18" r="3.2" fill="#38bdf8" />
              <path d="M6 22 L1 29 L6 28 Z" fill="#f59e0b" />
              <path d="M18 22 L23 29 L18 28 Z" fill="#f59e0b" />
            </g>

            {/* INFINITY Wordmark */}
            <text
              x="24"
              y="56"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="44"
              letterSpacing="2"
              fill="url(#logoText)"
              stroke="#0f172a"
              strokeWidth="6"
              paintOrder="stroke fill"
            >
              INFINITY
            </text>

            {/* SPACE Wordmark */}
            <text
              x="44"
              y="98"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="38"
              letterSpacing="6"
              fill="#38bdf8"
              stroke="#0f172a"
              strokeWidth="6"
              paintOrder="stroke fill"
            >
              SPACE
            </text>
          </svg>
        </div>

        <p
          className="text-sm md:text-base text-slate-100 font-medium max-w-sm mb-5 px-4 py-2.5 rounded-xl border border-white/15 shadow-lg"
          style={{ backgroundColor: 'rgba(10, 17, 38, 0.78)' }}
        >
          Touch down on the desert frontier, chart glowing crystal formations, and prepare your rocket for launch.
        </p>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="px-7 py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:translate-y-0.5 text-slate-950 font-display font-bold text-base tracking-wide uppercase shadow-[0_10px_28px_rgba(14,165,233,0.45)] border border-sky-200/70 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap"
        >
          Start Exploration
        </button>
      </div>

      {/* Bottom Safe Margin Flat Controls Line */}
      <div className="flex justify-center">
        <p
          className="px-4 py-1.5 rounded-lg text-xs md:text-sm font-medium text-white tracking-wide text-center border border-white/10"
          style={{ backgroundColor: 'rgba(10, 17, 38, 0.76)' }}
        >
          WASD Move · Shift Run · Space Jump · Drag / Mouse Look · E Board Rocket
        </p>
      </div>
    </div>
  );
};
