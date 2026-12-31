// All sound is synthesised, so there are no audio files to load or license.
export function createAudio() {
  let ctx, engine, engineGain, rainGain, skidGain, windGain, master, muted = false
  const noise = seconds => {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }
  const tone = (frequency, seconds, type = 'sine', volume = 0.12, delay = 0) => {
    if (!ctx) return
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay
    o.type = type
    o.frequency.value = frequency
    g.gain.setValueAtTime(volume, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    o.connect(g).connect(master)
    o.start(t)
    o.stop(t + seconds)
  }
  return {
    // Browsers only allow sound after a click.
    start() {
      if (ctx) return
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : 0.6
      master.connect(ctx.destination)
      engine = ctx.createOscillator()
      engine.type = 'sawtooth'
      const filter = ctx.createBiquadFilter()
      filter.frequency.value = 420
      engineGain = ctx.createGain()
      engineGain.gain.value = 0
      engine.connect(filter).connect(engineGain).connect(master)
      engine.start()
      const rain = ctx.createBufferSource(), soft = ctx.createBiquadFilter()
      rain.buffer = noise(3)
      rain.loop = true
      soft.type = 'bandpass'
      soft.frequency.value = 2600
      soft.Q.value = 0.4
      rainGain = ctx.createGain()
      rainGain.gain.value = 0
      rain.connect(soft).connect(rainGain).connect(master)
      rain.start()
      // Tyres and wind reuse the same noise through other filters.
      const through = (type, frequency, q) => {
        const f = ctx.createBiquadFilter(), g = ctx.createGain()
        Object.assign(f, { type })
        f.frequency.value = frequency
        f.Q.value = q
        g.gain.value = 0
        rain.connect(f).connect(g).connect(master)
        return g
      }
      skidGain = through('bandpass', 1150, 5)
      windGain = through('lowpass', 480, 0.5)
    },
    update(riding, speed, throttle, rain, skid = 0) {
      if (!ctx) return
      engine.frequency.setTargetAtTime(46 + speed * 6.5 + throttle * 16, ctx.currentTime, 0.08)
      engineGain.gain.setTargetAtTime(riding ? 0.07 + throttle * 0.05 : 0, ctx.currentTime, 0.1)
      skidGain.gain.setTargetAtTime(Math.min(0.55, skid * 0.12), ctx.currentTime, 0.04)
      windGain.gain.setTargetAtTime(riding ? Math.min(0.3, speed * speed * 0.0006) : 0, ctx.currentTime, 0.15)
      rainGain.gain.setTargetAtTime(rain * 0.16, ctx.currentTime, 0.4)
    },
    horn() { tone(420, 0.35, 'square', 0.07); tone(520, 0.35, 'square', 0.05) },
    whistle() { tone(2300, 0.16, 'sine', 0.1); tone(2500, 0.3, 'sine', 0.1, 0.2) },
    good() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.14, i * 0.1)) },
    bad() { [330, 262, 196].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.07, i * 0.18)) },
    // Hollow knock of plastic or tin.
    knock(force) { tone(150 + Math.random() * 90, 0.09, 'triangle', Math.min(0.3, 0.06 + force * 0.02)); tone(480 + Math.random() * 260, 0.05, 'square', Math.min(0.08, force * 0.008)) },
    thud(force) { tone(68, 0.16, 'sine', Math.min(0.5, force * 0.11)) },
    crash(force) {
      if (!ctx) return
      const s = ctx.createBufferSource(), g = ctx.createGain()
      s.buffer = noise(0.25)
      g.gain.value = Math.min(0.4, force * 0.03)
      s.connect(g).connect(master)
      s.start()
    },
    thunder() {
      if (!ctx) return
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + 0.5
      s.buffer = noise(3)
      f.frequency.value = 130
      g.gain.setValueAtTime(0.9, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.8)
      s.connect(f).connect(g).connect(master)
      s.start(t)
    },
    toggle() {
      muted = !muted
      if (master) master.gain.value = muted ? 0 : 0.6
      return muted
    },
  }
}
