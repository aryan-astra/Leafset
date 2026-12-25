// Lightweight typesetting specimens. No TeX engine is needed to browse templates.
function Lines({
  y,
  count,
  indent = 0,
  step = 5,
}: {
  y: number
  count: number
  indent?: number
  step?: number
}) {
  return (
    <g opacity=".68">
      {Array.from({ length: count }, (_, i) => (
        <path
          key={i}
          stroke="currentColor"
          strokeWidth={1.1}
          d={
            'M' +
            (17 + indent) +
            ' ' +
            (y + i * step) +
            'h' +
            (i === count - 1 ? 86 : 125 - (i % 3) * 4 - indent)
          }
        />
      ))}
    </g>
  )
}
export function Paper({ name, title }: { name: string; title?: string }) {
  const resume = name.includes('resume')
  const compact = name === 'Compact resume'
  return (
    <svg
      className="paper"
      viewBox="0 0 160 206"
      aria-hidden="true"
      fill="currentColor"
      fontFamily="Georgia,serif"
    >
      {title ? (
        <>
          <text fontSize="8" textAnchor="middle" x="80" y="33" fontWeight="bold">
            {title.slice(0, 20)}
          </text>
          <Lines y={49} count={6} />
          <Lines y={88} count={9} />
          <Lines y={144} count={6} />
        </>
      ) : name === 'Blank document' ? (
        <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".55">
          <path className="blankPlus" d="M70 84H90M80 74V94" />
        </g>
      ) : resume ? (
        <>
          <text
            textAnchor={compact ? 'start' : 'middle'}
            x={compact ? 17 : 80}
            y="27"
            fontSize={compact ? 11 : 12}
            fontWeight="bold"
          >
            Your Name
          </text>
          <text textAnchor={compact ? 'start' : 'middle'} x={compact ? 17 : 80} y="36" fontSize="4.6">
            you@example.com · City, Country · GitHub
          </text>
          {['Education', 'Experience', 'Projects', 'Technical Skills'].map((label, i) => (
            <g key={label} transform={'translate(0 ' + (49 + i * (compact ? 30 : 38)) + ')'}>
              <text x="17" y="1" fontSize="6.4" fontWeight={compact ? 700 : 400}>
                {compact ? label : label.toUpperCase()}
              </text>
              <path d="M17 4h126" stroke="currentColor" strokeWidth=".6" />
              <rect x="17" y="8" width="46" height="2.1" />
              <rect x="123" y="8" width="20" height="1.4" />
              <Lines y={14} count={i === 0 ? 2 : 3} step={compact ? 3.7 : 4.5} indent={i ? 5 : 0} />
            </g>
          ))}
        </>
      ) : (
        <>
          <g textAnchor="middle">
            <text x="80" y="27" fontSize="9.6" fontWeight="bold">
              {'Shade and Surface Heat'}
            </text>
            {!title && (
              <text x="80" y="38" fontSize="9.6" fontWeight="bold">
                on Urban Streets
              </text>
            )}
            <text x="80" y="49" fontSize="5">
              {title ? '' : 'A. Sen and M. Rao'}
            </text>
            <text x="80" y="62" fontWeight="bold" fontSize="6">
              Abstract
            </text>
            <text x="80" y="132" fontStyle="italic" fontSize="8">
              ΔT = T₁ − T₂
            </text>
          </g>
          <Lines y={68} count={4} step={4} />
          <text x="17" y="96" fontWeight="bold" fontSize="7.5">
            1　Introduction
          </text>
          <Lines y={103} count={4} />
          <text x="17" y="147" fontWeight="bold" fontSize="7.5">
            2　Methods
          </text>
          <Lines y={154} count={5} />
        </>
      )}
    </svg>
  )
}
