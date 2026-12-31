import { MathUtils } from 'three'
import { turnTo } from './locomotion.js'

const { clamp, lerp } = MathUtils
// Retract the camera immediately at walls, ease it back out once the view clears.
export function createChase(camera, colliders, reduced) {
  let arm = 0, roll = 0, pull = 0, shoulder = 0, last
  return (p, dt) => {
    const b = p.motion
    const fast = p.riding ? clamp(Math.abs(p.speed) / 23, 0, 1) : 0
    const moving = p.riding && p.sinceLook > 1.1 && Math.abs(p.speed) > 1
    const ease = rate => 1 - Math.exp(-dt * rate)
    if (moving) {
      const road = p.speed > 0 ? turnTo(p.heading, p.drift, 0.6) : p.heading
      p.yaw = turnTo(p.yaw, road + clamp(b.yaw * 0.14, -0.21, 0.21), ease(4.6))
      p.pitch = lerp(p.pitch, 0.19, ease(1.5))
    }
    const cut = !last || Math.hypot(last.x - p.x, last.y - p.y) > 5
    last = { x: p.x, y: p.y }
    const reach = p.passenger ? 6.7 : p.down ? 4.8 : p.riding ? 5.25 + fast * 1.35 : 4.15
    const load = p.riding && !reduced ? clamp(b.pitch * 3.8, -0.26, 0.18) : 0
    pull = cut ? 0 : lerp(pull, load, ease(6))
    shoulder = lerp(shoulder, p.passenger ? 1.4 : p.down || p.riding ? 0 : 0.43, cut ? 1 : ease(7))
    roll = cut ? 0 : lerp(roll, moving && !reduced ? b.lean * 0.07 : 0, ease(6))
    const eye = p.h + (p.down ? 0.95 : 1.35) + (p.riding ? b.z * 0.45 : 0)
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), pitch = Math.sin(p.pitch)
    const flat = Math.cos(p.pitch) * (reach + pull)
    const dx = -c * flat + s * shoulder, dy = -s * flat - c * shoulder
    const open = colliders.sight(p.x, p.y, p.x + dx, p.y + dy)
    const max = open < 1 ? Math.max(0.05, open * flat - 0.32) : flat
    arm = cut ? max : Math.min(max, lerp(arm, flat, ease(5)))
    const ratio = arm / flat
    p.shake = Math.max(0, p.shake - dt * 2.4)
    const jolt = () => (Math.random() - 0.5) * p.shake * 0.35
    camera.position.set(p.x + dx * ratio + jolt(), Math.max(p.h + 0.35, eye + pitch * reach * ratio) + jolt(), -p.y - dy * ratio + jolt())
    const lead = 1.6 + fast * 1.4
    camera.lookAt(p.x + c * lead + s * shoulder, eye - pitch * 0.35, -p.y - s * lead + c * shoulder)
    camera.rotateZ(roll)
    const fov = 56 + (reduced ? 0 : fast * 11)
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = lerp(camera.fov, fov, ease(4))
      camera.updateProjectionMatrix()
    }
  }
}
