// An engraved stack of pages with a family of plotted curves.
export function PreviewArt({ busy }: { busy: boolean }) {
  return (
    <svg
      className={'previewArt' + (busy ? ' drafting' : '')}
      viewBox="0 0 200 160"
      fill="none"
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth=".8">
        {[-15, -7, 0].map((angle, i) => (
          <g key={angle} transform={'rotate(' + angle + ' 100 131)'}>
            <rect
              x="65"
              y="15"
              width="91"
              height="121"
              rx="3"
              fill={['#dfded9', '#eeede9', '#fff'][i]}
              stroke="#95938f"
            />
          </g>
        ))}
        <path d="M78 31h38m-38 5h27M78 107h64m-64 5h64m-64 5h44" opacity=".47" />
        <path d="M78 90h64M78 47v43" opacity=".35" />
        {Array.from({ length: 18 }, (_, n) => (
          <path
            key={n}
            d={`M78 ${79 + n * 0.39}C${102 - n * 0.4} ${86 - n * 2} ${103 + n * 0.8} ${21 + n * 4} 143 ${63 + n * 1.15}`}
            strokeWidth=".74"
            opacity={1 - n * 0.027}
          />
        ))}
        <path
          className="scan"
          d="M56 32h110"
          strokeWidth="1.25"
          strokeDasharray="2 3"
          opacity={busy ? 0.75 : 0}
        />
      </g>
    </svg>
  )
}
