// Velocity stays in map space when the camera or the character turns.
export const turnTo = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount
export const newWalker = () => ({ vx: 0, vy: 0, tired: false, stride: 0, step: false })

export function moveOnFoot(person, input, world, dt) {
  const f = person.foot
  const { ahead, side, sprint } = input
  const wants = ahead !== 0 || side !== 0
  const target = person.yaw + Math.atan2(side, ahead)
  if (person.stamina > 0.24) f.tired = false
  if (person.stamina <= 0.01) f.tired = true
  const running = wants && sprint && !f.tired
  const speed = !wants ? 0 : running ? 5.9 : 2.15
  const dx = Math.cos(target) * speed - f.vx, dy = Math.sin(target) * speed - f.vy
  const braking = !wants || f.vx * dx + f.vy * dy < 0
  const delta = Math.min(1, (braking ? 23 : 15) * dt / (Math.hypot(dx, dy) || 1))
  f.vx += dx * delta
  f.vy += dy * delta
  const next = world.push(person.x + f.vx * dt, person.y + f.vy * dt, 0.32)
  if (next.hit) {
    const into = Math.min(0, f.vx * next.nx + f.vy * next.ny)
    f.vx -= into * next.nx
    f.vy -= into * next.ny
  }
  person.x = next.x
  person.y = next.y
  person.speed = Math.hypot(f.vx, f.vy)
  if (wants) {
    const facing = person.speed > 0.25 ? Math.atan2(f.vy, f.vx) : target
    person.heading = turnTo(person.heading, facing, 1 - Math.exp(-dt * 18))
  }
  const effort = running && person.speed > 2.5
  person.stamina = Math.max(0, Math.min(1, person.stamina + dt * (effort ? (person.boost ? -0.03 : -0.1) : 0.12)))
  f.stride += person.speed * dt / (person.speed < 2.9 ? 0.8 : 1.48)
  f.step = f.stride >= 1
  if (f.step) f.stride %= 1
}
