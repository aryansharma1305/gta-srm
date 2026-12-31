import { grade, lessons } from './study.js'
import { createClassroom } from './classroom.js'

// Prices and boost durations are game balance, in rupees and seconds.
const menu = [
  ['Filter coffee', 15, 30], ['Idli & vada', 30, 75], ['Masala dosai', 45, 125],
  ['Sweet lime juice', 35, 90], ['Paneer roll', 55, 160], ['Bhel puri', 25, 60],
]

export function createCampusUI(keys, audio) {
  const panel = document.createElement('dialog')
  panel.id = 'campus-panel'
  panel.setAttribute('aria-labelledby', 'activity')
  document.body.append(panel)
  let classroom, subject, cancel, trip
  const close = () => {
    panel.close()
    subject = trip = cancel = null
    keys.clear()
    document.body.classList.remove('activity')
  }
  const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text })
  function show(mode, label, title, choices, leave = close) {
    keys.clear()
    audio.update(false, 0, 0, 0)
    cancel = leave
    panel.className = mode
    const heading = element('h2', title)
    heading.id = 'activity'
    const exit = element('button', mode === 'school' ? 'Leave class' : 'Close')
    exit.onclick = leave
    const header = element('header', label)
    if (mode !== 'trip') header.append(exit)
    const list = element('div', '')
    choices.forEach(([name, detail, action, disabled], i) => {
      const button = element('button', '')
      button.append(element('kbd', mode === 'trip' ? 'E' : i + 1), element('span', name), element('small', detail))
      button.onclick = action
      button.disabled = !!disabled
      list.append(button)
    })
    panel.replaceChildren(header, heading, list)
    if (!panel.open) {
      document.body.classList.add('activity')
      panel.showModal()
      if (document.pointerLockElement) document.exitPointerLock()
    }
    list.querySelector('button:enabled')?.focus({ preventScroll: true })
    panel.scrollTop = 0
  }
  panel.oncancel = e => { e.preventDefault(); cancel?.() }
  panel.onkeydown = e => {
    e.stopPropagation()
    if (e.repeat) return e.preventDefault()
    const index = trip && e.code === 'KeyE' ? 0 : Number(e.key) - 1
    if (index >= 0) panel.querySelectorAll('div button')[index]?.click()
  }
  const select = action => () => { close(); action() }
  function lesson(mission, onResult) {
    classroom ??= createClassroom()
    const answers = [], questions = lessons[mission.id]
    subject = mission.id
    const leave = select(() => onResult(false))
    const ask = (feedback = 'Score 2 out of 3 to pass') => {
      const [text, options, correct, hint] = questions[answers.length]
      const answer = i => {
        answers.push(i)
        const result = (i === correct ? 'Correct' : 'Missed') + '  ·  ' + hint
        if (answers.length < questions.length) return ask(result)
        const { passed, score } = grade(mission.id, answers)
        const finish = select(() => onResult(passed))
        show('school', result, mission.title + '   /   ' + score + ' of 3', [[passed ? 'Passed' : 'Retest needed', 'Return to campus', finish]], finish)
      }
      show('school', feedback, (answers.length + 1) + '.  ' + text, options.map((option, i) => [option, '', () => answer(i)]), leave)
    }
    ask()
  }
  return {
    get open() { return panel.open },
    lesson,
    render(renderer, dt, time) {
      if (subject) classroom(renderer, subject, dt, time)
      return !!subject
    },
    atStop(mission, cash, begin, ride, eat) {
      const job = ['Start ' + mission.title, '+₹' + mission.reward, select(begin)]
      if (mission.start === 'Java Green') {
        const choices = menu.map(([name, price, boost]) => [name, '₹' + price + '  ·  ' + boost + 's', select(() => eat(name, price, boost)), price > cash])
        show('shop', 'JAVA GREEN   /   ₹' + cash, 'Food & stamina boosts', [job, ...choices])
      } else {
        const to = mission.start === 'Arch Gate' ? 'Abode Valley' : 'Arch Gate'
        show('shop', mission.start.toUpperCase() + '   /   ₹' + cash, 'Auto Anna', [
          ['Ride to ' + to, '₹30', select(() => ride(to, 30)), cash < 30], job,
        ])
      }
    },
    journey(to, end) {
      trip = to
      const arrive = select(end)
      show('trip', 'AUTO ANNA', to, [['Skip ride', '', arrive]], arrive)
      const distance = panel.querySelector('small')
      return metres => { distance.textContent = Math.ceil(metres) + ' m' }
    },
    arrive() { cancel?.() },
  }
}
