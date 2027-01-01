/**
 * Original local SVG landscape for the Today progress banner. It uses the
 * active palette's CSS variables so it follows colour themes automatically.
 */
export function ProgressIllustration() {
  return (
    <svg viewBox="0 0 340 210" className="h-full w-full" aria-hidden="true">
      <circle cx="250" cy="70" r="42" style={{ fill: "rgb(var(--accent) / 0.12)" }} />
      <circle cx="250" cy="70" r="27" style={{ fill: "rgb(var(--accent) / 0.22)" }} />
      <circle cx="250" cy="70" r="17" style={{ fill: "rgb(var(--accent) / 0.42)" }} />

      <path
        d="M0 154 C52 118 92 126 132 146 C176 112 222 120 258 142 C286 126 314 128 340 142 L340 210 L0 210 Z"
        style={{ fill: "rgb(var(--accent) / 0.08)" }}
      />
      <path
        d="M0 174 C58 142 112 150 160 166 C206 140 262 148 300 166 C320 162 332 164 340 168 L340 210 L0 210 Z"
        style={{ fill: "rgb(var(--accent) / 0.14)" }}
      />
      <path
        d="M0 192 C66 168 140 176 200 188 C250 176 300 178 340 186 L340 210 L0 210 Z"
        style={{ fill: "rgb(var(--accent) / 0.22)" }}
      />

      <path
        d="M234 210 C216 183 246 166 236 150 C230 140 242 132 232 122"
        fill="none"
        style={{ stroke: "rgb(var(--surface))", strokeWidth: 7, strokeLinecap: "round" }}
        opacity="0.85"
      />

      <g style={{ fill: "rgb(var(--accent) / 0.34)" }}>
        <path d="M74 156 L88 116 L102 156 Z" />
        <path d="M92 158 L108 108 L124 158 Z" />
        <path d="M116 158 L128 126 L140 158 Z" />
        <rect x="85" y="154" width="5" height="12" rx="2" />
        <rect x="105" y="154" width="5" height="14" rx="2" />
        <rect x="125" y="154" width="4" height="10" rx="2" />
      </g>

      <g style={{ fill: "rgb(var(--accent) / 0.55)" }}>
        <circle cx="170" cy="160" r="3" />
        <circle cx="182" cy="166" r="2" />
        <circle cx="292" cy="166" r="3" />
        <circle cx="304" cy="172" r="2" />
        <circle cx="196" cy="178" r="2" />
      </g>

      <g>
        <circle cx="286" cy="44" r="14" style={{ fill: "rgb(var(--surface))", stroke: "rgb(var(--accent) / 0.45)", strokeWidth: 2 }} />
        <path
          d="M280 44.5 L284.5 49 L292.5 40"
          fill="none"
          style={{ stroke: "rgb(var(--accent) / 0.8)", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" }}
        />
      </g>
      <g style={{ stroke: "rgb(var(--ink) / 0.25)", strokeWidth: 1.6, strokeLinecap: "round", fill: "none" }}>
        <path d="M196 54 q5 -5 10 0 q5 -5 10 0" />
        <path d="M214 64 q4 -4 8 0 q4 -4 8 0" />
      </g>
    </svg>
  );
}
