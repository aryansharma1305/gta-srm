// Each question is [prompt, options, correct index, feedback].
export const lessons = {
  commute: [
    ['18 of 24 classes attended. What’s your attendance?', ['72%', '75%', '80%'], 1, '18 ÷ 24 = 0.75'],
    ['Miss one more class. What does the portal show?', ['72%', '74%', '75%'], 0, '18 ÷ 25 = 0.72'],
    ['At 18 out of 25, how many straight classes get you back to 75%?', ['1', '2', '3'], 2, '21 ÷ 28 = 0.75'],
  ],
  practical: [
    ['In Python, what does len(["chai", "dosa", "idli"]) return?', ['2', '3', '4'], 1, 'There are three items in the list.'],
    ['prices = [15, 40, 30]. What is prices[-1]?', ['15', '40', '30'], 2, 'Index −1 selects the last item.'],
    ['Which expression counts full ₹15 teas you can buy for ₹50?', ['50 // 15', '50 % 15', '15 / 50'], 0, 'Floor division gives 3. The remainder is ₹5.'],
  ],
}

export function grade(id, answers) {
  const questions = lessons[id]
  const score = questions.filter((q, i) => answers[i] === q[2]).length
  return { score, passed: answers.length === questions.length && score >= 2 }
}
