// Use the same geometry in the camera moves and in the LaTeX picture.
export const goldenAngle = Math.PI * (3 - Math.sqrt(5))
export const seeds = Array.from({ length: 610 }, (_, i) => {
  const a = i * goldenAngle
  const r = Math.sqrt((i + 0.5) / 610)
  return { x: r * Math.cos(a), y: r * Math.sin(a), a, r }
})
