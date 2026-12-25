export function PageOrbit() {
  return (
    <svg className="pageOrbit" viewBox="0 0 120 120" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => (
        <g
          key={i}
          transform={`rotate(${(360 * i) / 7} 60 60)`}
          opacity={0.15 + 0.85 * ((i + 1) / 7) ** 2}
        >
          <rect
            x="48"
            y="4"
            width="24"
            height="31"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.3"
            fill="#fff"
          />
          <path
            d="M53 11h9m-9 5h14m-14 4h14m-14 4h14m-14 4h8"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.45"
          />
        </g>
      ))}
    </svg>
  )
}
// An engraved stack of pages with a family of plotted curves.
export function PreviewArt({ busy }: { busy: boolean }) {
  return (
    <svg
      className={'previewArt' + (busy ? ' building' : '')}
      viewBox="0 0 200 160"
      fill="none"
      aria-hidden="true"
    >
      <g className="pageStack" stroke="currentColor" strokeWidth=".8">
        {[-15, -7, 0].map((angle, i) => (
          <g key={angle} className="sheet">
            <g transform={'rotate(' + angle + ' 100 131)'}>
              <rect
                x="65"
                y="15"
                width="91"
                height="121"
                rx="3"
                fill={['#dfded9', '#eeede9', '#fff'][i]}
                stroke="#95938f"
              />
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
            </g>
          </g>
        ))}
      </g>
    </svg>
  )
}
