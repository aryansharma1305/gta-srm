// Mission rules only. Places are names from world.spots; hour is the in-game clock at the start.
export const MISSIONS = [
  {
    id: 'attendance', title: '75% ATTENDANCE', start: 'Paari Hostel', hour: 8.6, reward: 500,
    intro: '“Arjun, where are you? She’s already taking roll.”',
    steps: [
      { to: 'Tech Park', time: 100, park: true, radius: 10, text: 'Park by Tech Park and get off' },
      { to: 'Tech Park entrance', time: 25, foot: true, radius: 2.6, text: 'Run to the doors under the blue canopy' },
    ],
    win: '“Present, ma’am.” Attendance 75.0%.', lose: 'DEBARRED. The portal does not forgive.',
  },
  {
    id: 'chai', title: 'CHAI RUN', start: 'Vendhar Square', hour: 17, reward: 800, fragile: 3,
    intro: 'Five friends, five chais, one scooty. Three hard bumps and the chai is gone.',
    steps: [
      { to: 'Coffee House', time: 375, text: 'Pick up the chai at Coffee House' },
      { to: 'Vendhar Square', time: 240, text: 'Bring it back before it goes cold' },
    ],
    win: 'Hot chai delivered. You are the group favourite.', lose: 'Cold chai. The group chat has muted you.',
  },
  {
    id: 'curfew', title: 'HOSTEL CURFEW', start: 'Guduvanchery Signal', hour: 21.3, reward: 1500, stars: 1,
    intro: 'Biryani ran late. The hostel gate shuts soon and security already knows your scooty.',
    steps: [{ to: 'Paari Hostel', time: 390, text: 'Get back to Paari Hostel before the gate shuts' }],
    win: 'In by a second. The warden saw nothing.', lose: 'Gate shut. Enjoy the call to your parents.',
  },
  {
    id: 'cones', title: 'ROAD WORK REVENGE', start: 'Arch Gate', hour: 11, reward: 1000,
    intro: 'They dug up the road again. The night before exams. Every cone must pay.',
    steps: [{ knock: 15, time: 200, text: 'Knock over 15 cones' }],
    win: 'Traffic flows. Nobody saw anything.', lose: 'The road work is extended by another semester.',
  },
  {
    id: 'biryani', title: 'BIRYANI EXPRESS', start: 'Coffee House', hour: 19.4, reward: 1800, fragile: 4, loaded: true,
    intro: 'Three hungry blocks, one scooty. Slow down for speed breakers or the biryani lands before you do.',
    steps: [
      { to: 'Estancia Apartments', time: 495, text: 'First plate: Estancia Apartments' },
      { to: 'Paari Hostel', time: 320, text: 'Second plate: Paari Hostel' },
      { to: 'Abode Valley', time: 170, text: 'Last plate: Abode Valley' },
    ],
    win: 'Five stars from everyone. Even the warden ordered.', lose: 'Refund issued. Out of your pocket.',
  },
  {
    id: 'idcard', title: 'NO ID CARD', start: 'Tech Park', hour: 15, reward: 2500, stars: 3,
    intro: 'You forgot your ID card and every guard on campus knows. Lose them, then hide at Estancia.',
    steps: [
      { escape: true, time: 240, text: 'Lose security. Stay 45 m away, or respray the scooty' },
      { to: 'Estancia Apartments', time: 515, text: 'Lie low at Estancia Apartments' },
    ],
    win: 'What ID card? They were looking for someone else.', lose: 'Found you. The form has 14 pages.',
  },
  {
    id: 'commute', title: 'FIRST INTERNAL', start: 'Abode Valley', hour: 8.25, reward: 900,
    intro: '“Leave Abode now. The first internal starts at nine.”',
    steps: [
      { to: 'Arch Gate', time: 155, radius: 12, text: 'Follow the lake road to Arch Gate' },
      { to: 'Tech Park', time: 115, park: true, radius: 12, text: 'Park at Tech Park and get off' },
      { to: 'Tech Park entrance', time: 30, foot: true, radius: 3, lesson: true, text: 'Run inside for the maths test' },
    ],
    win: 'Internal cleared. Your attendance is safe.', lose: 'See you at the retest.',
  },
  {
    id: 'practical', title: 'LAB VIVA', start: 'Java Green', hour: 12.8, reward: 750,
    intro: '“My lab record’s with Priya at the Chola statue. Get it before the viva!”',
    steps: [
      { to: 'Chola statue', time: 60, radius: 9, text: 'Collect the record at the Chola statue' },
      { to: 'Tech Park', time: 100, park: true, radius: 12, text: 'Park at Tech Park with the record' },
      { to: 'Tech Park entrance', time: 30, foot: true, radius: 3, lesson: true, text: 'Run inside for your Python viva' },
    ],
    win: 'Record signed. Lab cleared.', lose: 'The record needs another signature.',
  },
  {
    id: 'circuit', title: 'CLOCK TOWER SPRINT', start: 'Clock Tower', hour: 16.35, reward: 650, timed: true,
    intro: 'Chola, Tech Park road, back to the clock. Beat your time.',
    steps: [
      { to: 'Chola statue', time: 49, radius: 10, text: 'Take the hostel road to Chola' },
      { to: 'North road', time: 43, radius: 10, text: 'Take the north exit at Chola' },
      { to: 'Tech Park road', time: 48, radius: 10, text: 'Turn right towards Tech Park' },
      { to: 'Clock Tower', time: 43, radius: 8, text: 'Turn right and finish at the clock' },
    ],
    win: 'Lap complete.', lose: 'Missed the checkpoint. Try braking before the turn.',
  },
]

export function createMissions() {
  const state = { active: null, step: 0, left: 0, bumps: 0, count: 0, done: new Set() }
  const finish = type => {
    const mission = state.active
    if (type === 'win') state.done.add(mission.id)
    state.active = null
    state.inClass = false
    return { type, mission }
  }
  return Object.assign(state, {
    begin(mission) {
      Object.assign(state, { active: mission, inClass: false, elapsed: 0, step: 0, left: mission.steps[0].time, bumps: 0, count: 0 })
    },
    submit: passed => state.inClass && finish(passed ? 'win' : 'lose'),
    fail: () => state.active && finish('lose'),
    // A spill. Food is on board from the second step, or from the start when the mission says loaded.
    bump() {
      if (state.active?.fragile && (state.step > 0 || state.active.loaded) && ++state.bumps >= state.active.fragile) return finish('lose')
    },
    // near(place) says whether the player stands at that place. seen: { knocked, stars } this frame. Returns an event or undefined.
    update(dt, near, { knocked = 0, stars = 0, riding, down } = {}) {
      if (!state.active || state.inClass) return
      state.elapsed += dt
      state.left -= dt
      if (state.left <= 0) return finish('lose')
      const steps = state.active.steps, { to, knock, escape, park, foot, radius = 7 } = steps[state.step]
      state.count += knocked
      if (state.active.timed && (!riding || down)) return
      if ((park || foot) && (riding || down)) return
      if (knock ? state.count < knock : escape ? stars > 0 : !near(to, radius)) return
      if (steps[state.step].lesson) {
        state.inClass = true
        return { type: 'lesson', mission: state.active }
      }
      if (++state.step === steps.length) return finish('win')
      state.left = steps[state.step].time
      return { type: 'step', mission: state.active }
    },
  })
}
