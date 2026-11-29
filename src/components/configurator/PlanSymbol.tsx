import type { ReactNode } from 'react'

/** Local X/Z centimetres. The parent applies the same rotation as the 3B object. */
export function PlanSymbol({
  kind,
  width: w,
  depth: d,
}: {
  kind?: string
  width: number
  depth: number
}) {
  let detail: ReactNode = null
  if (kind === 'toilet')
    detail = (
      <>
        <rect x={-w * 0.43} y={-d / 2} width={w * 0.86} height={d * 0.22} rx={3} />
        <ellipse cx={0} cy={d * 0.1} rx={w * 0.43} ry={d * 0.34} />
        <ellipse cx={0} cy={d * 0.1} rx={w * 0.29} ry={d * 0.24} className="dc-plan-thin" />
      </>
    )
  else if (kind === 'sink' || kind === 'bath')
    detail = (
      <>
        <ellipse cx={0} cy={0} rx={w * 0.34} ry={d * 0.32} />
        <circle cx={w * 0.18} cy={0} r={Math.min(w, d) * 0.035} className="dc-plan-drain" />
      </>
    )
  else if (kind === 'shower')
    detail = (
      <>
        <path
          d={`M${-w / 2},${d / 2}A${w},${d} 0 0 1 ${w / 2},${-d / 2}`}
          className="dc-plan-swing"
        />
        <path
          d={`M${-w / 2},${-d / 2}L${-w / 2},${d / 2}L${w / 2},${d / 2}L${w / 2},${-d / 2}`}
          className="dc-plan-glass"
        />
        <circle cx={-w * 0.26} cy={-d * 0.26} r={Math.min(w, d) * 0.045} />
      </>
    )
  else if (kind === 'hob')
    detail = (
      <>
        {[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => (
            <circle key={`${x}-${z}`} cx={x * w * 0.2} cy={z * d * 0.2} r={Math.min(w, d) * 0.12} />
          )),
        )}
      </>
    )
  else if (kind === 'door')
    detail = (
      <>
        <path
          d={`M${-w / 2},0v${w * 0.8}M${-w / 2},${w * 0.8}A${w * 0.8},${w * 0.8} 0 0 0 ${w * 0.3},0`}
          className="dc-plan-swing"
        />
      </>
    )
  else if (kind === 'window' || kind === 'vent' || kind === 'towelRadiator')
    detail = (
      <>
        {Array.from({ length: kind === 'window' ? 2 : 6 }, (_, i) => (
          <path
            key={i}
            d={`M${-w / 2 + 3},${-d / 2 + ((i + 1) * d) / (kind === 'window' ? 3 : 7)}h${w - 6}`}
          />
        ))}
        {kind === 'vent' ? <path d={`M0,${-d / 2}v${d}`} /> : null}
      </>
    )
  else if (kind === 'drawers' || kind === 'fridge')
    detail = <path d={`M${-w / 2 + 3},0h${w - 6}`} className="dc-plan-thin" />
  return (
    <g className={`dc-plan-symbol dc-plan-symbol-${kind ?? 'cabinet'}`}>
      <rect
        x={-w / 2}
        y={-d / 2}
        width={w}
        height={d}
        rx={Math.min(3, w / 10, d / 10)}
        className="dc-plan-footprint"
      />
      <g className="dc-plan-symbol-detail">{detail}</g>
    </g>
  )
}
