export function PreviewArt({ busy }: { busy: boolean }) {
  return (
    <svg
      className={'previewArt' + (busy ? ' drafting' : '')}
      aria-hidden="true"
      viewBox="0 0 168 123"
      fill="none"
    >
      <g stroke="currentColor" strokeWidth=".7" opacity=".46">
        <ellipse cx="84" cy="63" rx="78" ry="22" transform="rotate(-19 84 63)" strokeDasharray="2 4" />
        <path d="M43 23v-9h9m64 0h9v9M43 100v9h9m64 0h9v-9" />
        <circle cx="141" cy="31" r="2.4" fill="currentColor" />
        <path d="M15 81h10m-5-5v10M136 85h7m-3.5-3.5v7" />
      </g>
      <g strokeWidth="1">
        <rect x="52" y="22" width="64" height="79" rx="4" fill="#252528" stroke="#797779" />
        <path d="M68 35H100M76 40H92" stroke="#cac6bd" strokeWidth="1.8" />
        <g stroke="#939092" strokeWidth="1.2">
          <path d="M62 50h44M62 55h39M62 60h44M62 65h25M62 84h44M62 89h34" />
        </g>
      </g>
      <text
        x="84"
        y="78"
        fontFamily="Georgia"
        fontStyle="italic"
        fontSize="11"
        textAnchor="middle"
        fill="#ece1d0"
      >
        ∫ f(x) dx
      </text>
      {busy && <path className="scan" d="M49 29h70" stroke="#fff0d5" strokeWidth="1.4" />}
    </svg>
  )
}
