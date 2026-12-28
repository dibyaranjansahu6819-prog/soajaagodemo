// Learn & Act stand-ins while the backend has no learning content yet (same rule as lib/demoContent.ts):
// one clearly sample item so the screen's design is visible, then "Not Updated" slots. As soon as the JAAGO team
// publishes real skill bites or manuals the API returns them and these disappear. Nothing here is sent anywhere.
import { NOT_UPDATED, NOT_UPDATED_IMAGE } from '../lib/demoContent';
import type { FieldManual } from './fieldManuals';
import type { SkillBiteWithCheck } from './learningContent';

const SLOTS = 5;

export const DEMO_SKILL_BITES: SkillBiteWithCheck[] = [
  {
    id: 'demo-bite-first-aid',
    title: 'First aid for a bleeding cut (sample)',
    minutes: 3,
    pillar: 'Health',
    points: [
      'Wash your hands or put on gloves, then press a clean cloth firmly on the wound.',
      'Keep steady pressure for 10 minutes and raise the injured part above the heart if you can.',
      'When it stops, cover it with a clean dressing. If blood soaks through or it will not stop, call 108.',
    ],
    check: { q: 'The cut is still bleeding through the cloth. What do you do?', options: ['Add another cloth on top and keep pressing', 'Remove the cloth to look'], answer: 0 },
  },
  ...Array.from({ length: SLOTS - 1 }, (_, i) => ({
    id: `placeholder-bite-${i}`,
    title: NOT_UPDATED,
    minutes: 0,
    pillar: '—',
    points: [],
    check: null,
  })),
];

export const DEMO_MANUALS: FieldManual[] = [
  {
    id: 'demo-manual-blood',
    vol: 'Vol. 1 (sample)',
    title: 'Blood Donation Drive',
    spine: '#b91c1c',
    cover: '/images/demo/manual-blood-donation.svg',
    pillar: 'Health',
    minutes: 4,
    sections: [
      { heading: 'Before the drive', points: ['Confirm the blood bank, date and venue with the hospital team.', 'Share the eligibility list: 18–65 years, at least 45 kg, feeling well, 3 months since the last donation.'] },
      { heading: 'At the venue', points: ['Welcome donors, check eligibility forms and keep water and snacks ready.', 'Never pressure anyone to donate; a "not today" is always fine.'] },
      { heading: 'After donating', points: ['Ask donors to rest 10 minutes, drink fluids and skip heavy lifting for the day.', 'Thank every donor and log the drive so hours are verified.'] },
    ],
  },
  ...Array.from({ length: SLOTS - 1 }, (_, i) => ({
    id: `placeholder-manual-${i}`,
    vol: '—',
    title: NOT_UPDATED,
    spine: '#cbd5e1',
    lightSpine: true,
    cover: NOT_UPDATED_IMAGE,
    pillar: '—',
    minutes: 0,
    sections: [],
  })),
];
