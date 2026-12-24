/** What a careful AI would answer for the bus pass sample. Tests use it instead of a real AI. */
export const BUS_RULES = {
  facts: [
    { id: 'age', label: 'Age', type: 'number', unit: 'years', eligible: 15 },
    { id: 'city', label: 'Lives in the city', type: 'yesno', eligible: 'yes' },
    { id: 'distance', label: 'Distance to school', type: 'number', unit: 'km', eligible: 5 },
    { id: 'hostel', label: 'Lives in a hostel', type: 'yesno', eligible: 'no' },
    { id: 'misuse', label: 'Pass cancelled for misuse', type: 'yesno', eligible: 'no' },
  ],
  official: [
    { s: 2, when: [{ fact: 'age', op: '<', value: 10 }], short: 'Aged 10 or over' },
    { s: 2, when: [{ fact: 'age', op: '>', value: 25 }], short: 'Up to 25 years old' },
    { s: 2, when: [{ fact: 'city', op: 'is', value: 'no' }], short: 'Lives in the city' },
    { s: 3, when: [{ fact: 'distance', op: '<', value: 3 }], short: 'At least 3 km from school' },
    { s: 4, when: [{ fact: 'hostel', op: 'is', value: 'yes' }], short: 'Not living in a hostel' },
  ],
  no_rule: [1, 5, 6],
  message: [
    { s: 2, when: [{ fact: 'age', op: '<', value: 10 }] },
    { s: 2, when: [{ fact: 'age', op: '>', value: 25 }] },
    { s: 2, when: [{ fact: 'city', op: 'is', value: 'no' }] },
  ],
};

export const BUS_PEOPLE = {
  misled: [
    { s: 3, who: 'lives 1 km from school', told: 'yes', truth: 'no' },
    { s: 5, who: 'had a pass cancelled for misuse', told: 'yes', truth: 'no' },
  ],
};

const NO_LINE = { allowed: 0, hint: 0, wrong_line: 0 };
export const BUS_CHECK = {
  rules_for: 'students',
  message_for: 'students',
  same: 'yes',
  people: [
    {
      person: 'P1',
      rule: 3,
      ...NO_LINE,
      who: 'This person lives 2 km from school.',
      fix: 'Your school must be at least 3 km away.',
    },
    {
      person: 'P2',
      rule: 4,
      ...NO_LINE,
      who: 'lives in a hostel',
      fix: 'Students in a hostel cannot get it.',
    },
    {
      person: 'P3',
      rule: 5,
      ...NO_LINE,
      who: 'had a pass cancelled for misuse',
      fix: 'If your pass was cancelled for misuse, wait 12 months.',
    },
  ],
};

export const BUS = { rules: BUS_RULES, people: BUS_PEOPLE, check: BUS_CHECK };

/** An AI that gives these answers, and remembers what it was asked. */
export function cannedAI(answers) {
  const asked = {};
  const ask = async (step, input) => {
    asked[step] = input;
    return structuredClone(answers[step]);
  };
  return { ask, asked };
}
