// JAAGO Volunteer Field Manuals — short, practical guides shown on the Field Library shelf.
// ✎ Starter content written for the demo. Have the pillar coordinators review each manual
//   before volunteers rely on it; replace the photos with ones from the matching drives.
const H = '/images/helix/SaveClip.App_';

export interface FieldManual {
  id: string;
  vol: string;
  title: string;
  /** spine colour and whether the spine text should be dark */
  spine: string;
  lightSpine?: boolean;
  cover: string;
  pillar: string;
  minutes: number;
  sections: { heading: string; points: string[] }[];
}

export const FIELD_MANUALS: FieldManual[] = [
  {
    id: 'fm1',
    vol: 'Vol. 01',
    title: 'Emergency Blood Mobilisation',
    spine: '#b91c1c',
    cover: `${H}650051855_18185806213365262_5586887543922445113_n.webp`,
    pillar: 'Health',
    minutes: 4,
    sections: [
      { heading: 'When an SOS comes in', points: ['Confirm the request with the hospital blood bank before forwarding it.', 'Note the blood group, units needed, ward and a contact person.', 'Share only through official JAAGO channels — never post patient names.'] },
      { heading: 'Who can donate', points: ['Healthy adults roughly 18–65 years, usually at least 45 kg.', 'No donation if unwell, on antibiotics, or after recent tattoos — the blood bank screens everyone.', 'Ask donors to eat a light meal and drink water first.'] },
      { heading: 'After the donation', points: ['Log every donor in the SOS thread so the request can be closed.', 'Thank donors and remind them of the gap before donating again.'] },
    ],
  },
  {
    id: 'fm2',
    vol: 'Vol. 02',
    title: 'Plantation & Native Sapling Care',
    spine: '#166534',
    cover: `${H}573337519_18104978716625533_2753160201033225368_n.webp`,
    pillar: 'Environment',
    minutes: 4,
    sections: [
      { heading: 'Before the drive', points: ['Choose native species suited to the soil and rainfall.', 'Get permission for the site and mark every pit in advance.'] },
      { heading: 'Planting', points: ['Dig the pit about twice as wide as the root ball.', 'Remove the plastic bag, keep the soil ball intact, firm the soil and water deeply.', 'Add a stake or tree guard where cattle graze.'] },
      { heading: 'Aftercare', points: ['Water twice a week for the first month unless it rains.', 'Assign a local caretaker for every ten saplings and log survival after 90 days.'] },
    ],
  },
  {
    id: 'fm3',
    vol: 'Vol. 03',
    title: 'Basti Tutoring: Numeracy & Odia Phonics',
    spine: '#ca8a04',
    lightSpine: true,
    cover: `${H}566919888_18102866851625533_7263145356813508205_n.webp`,
    pillar: 'Education',
    minutes: 5,
    sections: [
      { heading: 'Set up the class', points: ['Group children by level, not by age.', 'Start with a quick game so everyone joins in.'] },
      { heading: 'Teaching', points: ['Use counters, sticks or bottle caps before writing numbers.', 'Teach letter sounds before letter names; read short words aloud together.', 'Give older children a helper role.'] },
      { heading: 'Close', points: ['End with one thing each child can say they learned.', 'Note who needs extra help for the next volunteer.'] },
    ],
  },
  {
    id: 'fm4',
    vol: 'Vol. 04',
    title: 'Cyclone & Flood Relief Protocol',
    spine: '#1e3a8a',
    cover: `${H}650081396_18126046816500063_821432827795179504_n.webp`,
    pillar: 'Village Development',
    minutes: 5,
    sections: [
      { heading: 'Safety first', points: ['Follow official warnings and district administration instructions at all times.', 'Never enter flood water or work alone; travel in groups with a team lead.'] },
      { heading: 'Relief kits', points: ['Pack dry food, drinking water, ORS, candles, matchboxes and sanitary products.', 'Distribute through local leaders and keep a simple list of families reached.'] },
      { heading: 'Afterwards', points: ['Report needs you could not meet to the coordinator.', 'Check on volunteers — rest and debrief together.'] },
    ],
  },
  {
    id: 'fm5',
    vol: 'Vol. 05',
    title: 'First Aid & Campus Emergency Response',
    spine: '#c2410c',
    cover: `${H}651552727_18145498417471873_4636608831992053109_n.webp`,
    pillar: 'Health',
    minutes: 4,
    sections: [
      { heading: 'Check and call', points: ['Make sure the scene is safe, then check if the person responds and is breathing.', 'Call 108 for an ambulance (or 112 for any emergency) and send someone to meet it.'] },
      { heading: 'CPR basics (trained volunteers)', points: ['Push hard and fast in the centre of the chest, about 100–120 compressions a minute.', 'Use an AED as soon as one arrives and follow its voice prompts.'] },
      { heading: 'Common cases', points: ['Bleeding: press firmly with a clean cloth.', 'Fainting: lay the person down and raise their legs.', 'Log every case with time and what you did.'] },
    ],
  },
  {
    id: 'fm6',
    vol: 'Vol. 06',
    title: 'Zero-Waste Audit & Composting',
    spine: '#0f766e',
    cover: `${H}652675212_18139190554500967_7873734153822545329_n.webp`,
    pillar: 'Environment',
    minutes: 4,
    sections: [
      { heading: 'Audit', points: ['Collect one day of waste from a hostel wing or canteen, with gloves.', 'Sort into wet, dry recyclable and reject; weigh each pile.'] },
      { heading: 'Composting', points: ['Mix wet waste with dry leaves in roughly equal parts.', 'Turn the pile weekly and keep it as damp as a squeezed sponge.'] },
      { heading: 'Share results', points: ['Post the numbers in Jaago Voices and set a reduction target.'] },
    ],
  },
  {
    id: 'fm7',
    vol: 'Vol. 07',
    title: 'Civic Rights, RTI & Ward Governance',
    spine: '#6d28d9',
    cover: `${H}653577956_18157692820389793_7187258069177924449_n.webp`,
    pillar: 'Eradication of Evil Customs',
    minutes: 5,
    sections: [
      { heading: 'Know the basics', points: ['Every ward has an elected councillor — find their office and contact.', 'An RTI application asks a public authority for information; the usual fee is ₹10 and a reply is due within 30 days.'] },
      { heading: 'Helping residents', points: ['Write the question simply and keep a copy of everything filed.', 'Never charge residents for help or promise outcomes.'] },
    ],
  },
  {
    id: 'fm8',
    vol: 'Vol. 08',
    title: 'Senior Citizen Care & Active Listening',
    spine: '#be185d',
    cover: `${H}670648046_18120228472625533_7798419827567153436_n.webp`,
    pillar: 'Self-Refinement',
    minutes: 3,
    sections: [
      { heading: 'Visiting', points: ['Introduce yourself each time and sit at eye level.', 'Ask before helping; let them lead the conversation.'] },
      { heading: 'Listening', points: ['Listen more than you speak and reflect back what you heard.', 'Note any health or safety worry and pass it to the coordinator.'] },
    ],
  },
];
