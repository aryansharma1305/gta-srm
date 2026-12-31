// On-screen controls for phones. They press the same keys as a keyboard.
export function createTouch(root, keys, press, player) {
  const stick = root.querySelector('#stick'), knob = stick.firstElementChild
  const steer = event => {
    const box = stick.getBoundingClientRect(), r = box.width / 2
    let x = (event.clientX - box.left - r) / r, y = (event.clientY - box.top - r) / r
    const far = Math.max(1, Math.hypot(x, y))
    x /= far
    y /= far
    knob.style.transform = `translate(${x * 60}%, ${y * 60}%)`
    for (const [key, down] of [['KeyW', y < -0.3], ['KeyS', y > 0.45], ['KeyA', x < -0.3], ['KeyD', x > 0.3]]) down ? keys.add(key) : keys.delete(key)
  }
  const release = () => {
    knob.style.transform = ''
    for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) keys.delete(key)
  }
  stick.addEventListener('pointerdown', event => { stick.setPointerCapture(event.pointerId); steer(event) })
  stick.addEventListener('pointermove', event => { if (stick.hasPointerCapture(event.pointerId)) steer(event) })
  for (const type of ['pointerup', 'pointercancel']) stick.addEventListener(type, release)
  for (const button of root.querySelectorAll('button')) {
    // Open interaction dialogs after the tap ends. Otherwise the synthetic
    // click can land on a purchase or an answer in the newly opened panel.
    if (button.dataset.press === 'KeyE') {
      button.addEventListener('click', press.KeyE)
      continue
    }
    const held = button.dataset.hold?.split(' ') ?? []
    button.addEventListener('pointerdown', () => {
      held.forEach(key => keys.add(key))
      press[button.dataset.press]?.()
    })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => held.forEach(key => keys.delete(key)))
  }
  // Dragging anywhere else looks around.
  let last
  const canvas = document.querySelector('body > canvas')
  canvas.addEventListener('touchstart', event => { last = event.targetTouches[0] }, { passive: true })
  canvas.addEventListener('touchmove', event => {
    const now = event.targetTouches[0]
    player.look((now.clientX - last.clientX) * 1.8, (now.clientY - last.clientY) * 1.5)
    last = now
    event.preventDefault()
  }, { passive: false })
}
