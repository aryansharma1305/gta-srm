import * as T from 'three'
import { assembly } from './campusModels.js'
import { createPerson, loiter } from './people.js'

// A separate room lets us render just the occupants and the interior.
export function createClassroom() {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(53, 1, 0.1, 32)
  scene.background = new T.Color('#d2f2f8')
  const { box, column, sign, build } = assembly()
  const cream = '#f5e7c6', teal = '#3e6e66', wood = '#92502a', metal = '#31413d'
  scene.add(new T.HemisphereLight('#fffaf3', '#c4afa0', 2))
  const sun = new T.DirectionalLight('#ffedcd', 2.1)
  sun.position.set(-5, 4, 2)
  scene.add(sun)
  box('#d1beb0', 12, 0.1, 12, 0, -0.05, 5)
  box(cream, 12, 0.1, 12, 0, 4.1, 5)
  box(cream, 12, 4.1, 0.2, 0, 2.05, 0)
  box(teal, 12, 1.05, 0.25, 0, 0.53, 0)
  box(wood, 6.8, 2.05, 0.12, 0, 2.04, 0.2)
  box('#123b32', 6.64, 1.91, 0.1, 0, 2.04, 0.28)
  box(wood, 6.85, 0.08, 0.27, 0, 1.04, 0.31)
  box(cream, 0.12, 0.035, 0.05, 1.6, 1.1, 0.4)
  const math = sign('Attendance  =  present  ÷  total  ×  100', 5.5, 0.32, 0, 2.21, 0.34)
  const code = sign('Python     /     Lists and operators', 5.1, 0.35, 0, 2.21, 0.34)
  sign('TECH PARK     •     III  B', 3.8, 0.27, 0, 3.55, 0.14, '#253b49')
  const fans = []
  for (const side of [-1, 1]) {
    box(teal, 0.12, 1.2, 12, side * 5.8, 0.6, 5)
    box(cream, 0.12, 0.77, 12, side * 5.8, 3.72, 5)
    for (let z = 0; z < 10; z++) box(metal, 0.14, 2.22, 0.083, side * 5.8, 2.23, z)
    for (let h = 1.3; h <= 3.2; h += 0.35) box(metal, 0.07, 0.036, 12, side * 5.8, h, 5)
    for (const z of [2.2, 5.5]) {
      box('#ffffff', 2.5, 0.11, 0.14, side * 3.8, 4, z)
      column(metal, 0.025, 0.025, 0.48, side * 2.4, 3.78, z)
      const blades = assembly()
      blades.column(metal, 0.14, 0.12, 0.15, 0, 0, 0)
      for (let i = 0; i < 3; i++) {
        const blade = new T.Mesh(new T.BoxGeometry(0.81, 0.035, 0.135).translate(0.4, 0, 0), new T.MeshStandardMaterial({ color: metal }))
        blade.rotation.y = i * Math.PI * 2 / 3
        blades.group.add(blade)
      }
      blades.group.position.set(side * 2.4, 3.56, z)
      fans.push(blades.build())
      scene.add(blades.group)
    }
  }
  const people = []
  const lecturer = createPerson('Female_Adult_05')
  lecturer.position.set(-1.1, 0.16, 1.26)
  lecturer.rotation.y = -1.38
  box('#9f886e', 8.4, 0.16, 1.9, 0, 0.08, 1)
  box(wood, 1.28, 1.06, 0.54, -1.76, 0.68, 1.66)
  box('#612f1a', 1.39, 0.08, 0.68, -1.76, 1.25, 1.66)
  scene.add(lecturer)
  for (const x of [-3.9, -1.58, 1.58, 3.9]) for (const z of [3.2, 4.7, 6.2]) {
    box(wood, 2.02, 0.09, 0.62, x, 0.81, z)
    box(wood, 2.02, 0.09, 0.36, x, 0.43, z + 0.55)
    box(wood, 2.02, 0.28, 0.065, x, 0.81, z + 0.75)
    for (const dx of [-0.92, 0.92]) for (const dz of [0, 0.71]) box(metal, 0.07, 0.83, 0.06, x + dx, 0.42, z + dz)
    const offset = x + Math.sign(x) * (z === 4.7 ? 0.55 : -0.24)
    box('#fffbeb', 0.41, 0.018, 0.3, offset, 0.87, z + 0.09)
    const student = createPerson(['Male_Adult_01', 'Female_Adult_12', 'Male_Adult_10', 'Female_Adult_14', 'Male_Adult_20'][people.length % 5])
    student.rotation.y = Math.PI / 2 + x * 0.055
    student.position.set(offset, 0.015, z + 0.55)
    loiter(student, 'sit', 9)
    people.push(student)
    scene.add(student)
  }
  scene.add(build())
  return (renderer, id, dt, time) => {
    math.visible = id === 'commute'
    code.visible = !math.visible
    camera.aspect = innerWidth / innerHeight
    // Keep the full chalk line legible on narrow portrait screens.
    const scale = Math.min(1, camera.aspect * 1.24)
    math.scale.setScalar(scale)
    code.scale.setScalar(scale)
    camera.updateProjectionMatrix()
    camera.position.set(0, 1.63, 7.8)
    camera.lookAt(0, camera.aspect < 1 ? 0.53 : 1.18, 0)
    for (const fan of fans) fan.rotation.y = time * 4
    loiter(lecturer, 'idle', dt)
    for (const p of people) loiter(p, 'sit', dt)
    renderer.info.reset()
    renderer.render(scene, camera)
  }
}
