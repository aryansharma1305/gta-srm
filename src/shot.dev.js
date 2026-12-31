// Fixed camera spots for comparing rounds, loaded by hand from the browser console.
let clock = performance.now() / 1000
export function shot(name, { ride = true, hour = 15, weather = 'clear', pitch = 0.1, turn = 0, settle = 130, at } = {}) {
  const g = window.__game, p = g.player, r = g.renderer, gl = r.getContext(), pixel = new Uint8Array(4)
  if (!document.body.classList.contains('playing')) g.play()
  g.travel(name)
  if (at) p.place(...at)
  if (p.riding !== ride) {
    if (!p.riding) p.callScooter()
    p.mount()
  }
  g.climate.hour = hour
  g.climate.setWeather(weather)
  g.climate.wet = weather === 'rain' ? 1 : 0
  g.life.reset()
  Object.assign(p, { yaw: p.heading + turn, pitch, sinceLook: -99 })
  for (let i = 0; i < settle; i++) g.frame(0.033, clock += 0.033)
  const start = performance.now()
  for (let i = 0; i < 20; i++) {
    g.frame(0.016, clock += 0.016)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  }
  return `${name}: ${((performance.now() - start) / 20).toFixed(1)} ms, ${r.info.render.calls} calls, ${(r.info.render.triangles / 1e6).toFixed(1)}M triangles`
}
