// Awareness Hub ka content. Backend aane par yahi data API se aayega.
// Ye general guidance hai, college ki official policy wording NAHI.
export const POLICY_NOTE =
  'General guidance only. This is not the official college policy.';

export const POLICIES = [
  {
    id: 'harassment',
    title: 'Anti-ragging and anti-harassment',
    summary: 'Every student deserves to feel safe and respected.',
    points: [
      'Ragging, bullying, threats and unwanted behaviour should not be ignored.',
      'Note the date, time and place, and keep any messages or screenshots.',
      'Report it through SENTRA or speak to a staff member you trust.',
    ],
  },
  {
    id: 'conduct',
    title: 'Code of conduct',
    summary: 'Expected behaviour for students and staff.',
    points: [
      'Treat others with respect, in person and online.',
      'Take care of campus property and shared spaces.',
      'Follow safety instructions given on campus.',
    ],
  },
  {
    id: 'reporting',
    title: 'Anonymous reporting and non-retaliation',
    summary: 'Raise a concern without fear.',
    points: [
      'You can choose to report anonymously.',
      'Nobody should be treated unfairly for reporting a concern honestly.',
      'Tell a staff member if you face pressure after reporting.',
    ],
  },
  {
    id: 'privacy',
    title: 'Data privacy',
    summary: 'Share only what is needed to handle your report.',
    points: [
      'Avoid adding personal details that are not related to the incident.',
      'Only upload evidence that is relevant to your report.',
      'Ask the college how report data is stored and who can see it.',
    ],
  },
];

export const SAFETY_TIPS = [
  {
    id: 'personal',
    title: 'Personal safety',
    tips: [
      'Tell a trusted person where you are going after dark.',
      'Keep valuables with you in shared spaces.',
      'Do not confront someone if you feel unsafe.',
    ],
  },
  {
    id: 'digital',
    title: 'Digital safety',
    tips: [
      'Never share passwords or OTPs.',
      'Save screenshots and dates before reporting online abuse.',
    ],
  },
  {
    id: 'campus',
    title: 'Campus safety',
    tips: [
      'Report damaged equipment and unsafe areas.',
      'Report early; small issues are easier to fix.',
    ],
  },
  {
    id: 'emergency',
    title: 'Emergency awareness',
    tips: [
      'In immediate danger, call 112.',
      'Move to a safe place first, then report.',
    ],
  },
];