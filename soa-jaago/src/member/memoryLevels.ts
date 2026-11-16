// Impact Memory Matrix — 10 levels. Each pair matches a community NEED to a JAAGO ACTION.
// ✎ Starter content from the design brief. Have the pillar coordinators check that every place
//   and programme named here is accurate before launch (no statistics are shown in the game).

export type PillarKey = 'edu' | 'health' | 'env' | 'women' | 'deadd' | 'self' | 'village' | 'customs';

export const MM_PILLARS: Record<PillarKey, { label: string; emoji: string; color: string }> = {
  self: { label: 'Self-Refinement', emoji: '🧘', color: '#ea580c' },
  village: { label: 'Village Dev', emoji: '🏡', color: '#b45309' },
  edu: { label: 'Education', emoji: '🎓', color: '#2563eb' },
  env: { label: 'Environment', emoji: '🌿', color: '#16a34a' },
  health: { label: 'Health', emoji: '🩺', color: '#dc2626' },
  deadd: { label: 'De-Addiction', emoji: '🕊️', color: '#0891b2' },
  customs: { label: 'Evil Customs', emoji: '⚖️', color: '#a16207' },
  women: { label: 'Women Empowerment', emoji: '👩', color: '#db2777' },
};

export interface MMPair {
  need: string;
  action: string;
  pillar: PillarKey;
}

export interface MMLevel {
  n: number;
  name: string;
  tier: 1 | 2 | 3 | 4;
  title: string;
  /** grid columns on wide screens */
  cols: number;
  pairs: MMPair[];
  timer?: number;
  decoys?: number;
  decoyPenalty?: number;
  preview?: number;
  shuffleAfter?: number;
  factFlash?: boolean;
  tracker?: boolean;
  lockout?: boolean;
  first: number;
  daily: number;
  /** extra learning points for finishing with this many seconds left */
  bonus?: { secondsLeft: number; pts: number };
  mechanic: string;
}

export const MM_DECOYS = ['Win a free iPhone — tap now!', 'Forward this to 10 people for luck', 'Share this to win ₹5000'];

const T1 = '/images/drift-wall/SaveClip.App_565713121_18102866878625533_5090506917215687184_n.jpg';
const T2 = '/images/drift-wall/SaveClip.App_645416303_18087626972274664_7667710352112585339_n.jpg';
const T3 = '/images/drift-wall/SaveClip.App_621644391_18119353207581621_5427761722700010897_n.jpg';
const T4 = '/images/drift-wall/SaveClip.App_650219460_17982201596969381_6908179592158609978_n.jpg';
/** Hidden photo revealed as cards are matched, by visual tier. */
export const MM_PHOTOS: Record<1 | 2 | 3 | 4, string> = { 1: T1, 2: T2, 3: T3, 4: T4 };

export const MM_LEVELS: MMLevel[] = [
  {
    n: 1, name: 'First Light', tier: 1, title: 'Seedling', cols: 2, first: 5, daily: 2, mechanic: 'Basic match',
    pairs: [
      { need: 'Children can’t afford textbooks', action: 'Book & Stationery Donation Drive', pillar: 'edu' },
      { need: 'Blood shortage at SUM Hospital', action: '24/7 Emergency Donor Mobilisation', pillar: 'health' },
    ],
  },
  {
    n: 2, name: 'Roots', tier: 1, title: 'Seedling', cols: 3, first: 8, daily: 3, mechanic: 'Photo reveal',
    pairs: [
      { need: 'Barren wasteland at Chandaka fringe', action: '1,000 Native Sal & Mahua Saplings', pillar: 'env' },
      { need: 'Rural mothers lack steady income', action: 'Maa Tarini SHG Handloom Cluster', pillar: 'women' },
      { need: 'Campus littered with single-use plastic', action: 'Zero-Waste Audit & Compost Station', pillar: 'env' },
    ],
  },
  {
    n: 3, name: 'Awakening', tier: 1, title: 'Awakened', cols: 4, first: 10, daily: 4, mechanic: '4-pillar spread',
    pairs: [
      { need: 'Slum children falling behind in maths', action: 'Project Vidya: Daily Evening Tuition', pillar: 'edu' },
      { need: 'Students trapped in substance abuse', action: 'Peer Counselling & De-Addiction Circles', pillar: 'deadd' },
      { need: 'Village elders unable to reach hospitals', action: 'Mobile Health Camp (Monthly)', pillar: 'health' },
      { need: 'Youth lack civic leadership skills', action: 'Self-Refinement Workshop Series', pillar: 'self' },
    ],
  },
  {
    n: 4, name: 'Against the Clock', tier: 2, title: 'Awakened', cols: 4, timer: 90, first: 12, daily: 5, bonus: { secondsLeft: 30, pts: 3 }, mechanic: 'Timer bar',
    pairs: [
      { need: 'Superstition exploiting sick villagers', action: 'Street Play (Nukkad Natak) & Legal Clinic', pillar: 'customs' },
      { need: 'No safe drinking water in Gadakhai village', action: 'Borewell & Filtration Unit Installation', pillar: 'village' },
      { need: 'Teenage girls dropping out after Class 8', action: 'Menstrual Hygiene Kit + Scholarship Fund', pillar: 'women' },
      { need: 'Plastic choking the Kuakhai riverbank', action: 'River Clean-up Rally', pillar: 'env' },
    ],
  },
  {
    n: 5, name: 'The Field', tier: 2, title: 'Active', cols: 5, timer: 80, factFlash: true, first: 15, daily: 6, mechanic: 'Fact flash',
    pairs: [
      { need: 'Local toddy shops trapping daily-wage earners', action: 'Community De-Addiction Pledge Drive', pillar: 'deadd' },
      { need: 'Migrant families with no ID documents', action: 'Aadhaar & Ration Card Registration Camp', pillar: 'village' },
      { need: 'Canteen food waste piling up every day', action: 'Vermicompost Pit Behind the Hostel', pillar: 'env' },
      { need: 'Tribal children who have never seen a dentist', action: 'Dental Check-up Mobile Van', pillar: 'health' },
      { need: 'College freshers feeling isolated & anxious', action: 'Buddy Mentorship & Wellness Circle', pillar: 'self' },
    ],
  },
  {
    n: 6, name: 'Noise', tier: 2, title: 'Active', cols: 4, timer: 75, decoys: 2, decoyPenalty: 5, first: 18, daily: 7, mechanic: 'Decoy cards',
    pairs: [
      { need: 'Child marriage being planned in Ganjam district', action: 'Women’s Legal Cell + Childline 1098 Alert', pillar: 'customs' },
      { need: 'No streetlights on the girls’ hostel road', action: 'Campus Safety Petition to SOA Admin', pillar: 'women' },
      { need: 'Elderly villagers eating only rice & salt', action: 'Nutrition Awareness + Kitchen Garden Kit', pillar: 'village' },
      { need: 'Freshers being ragged in senior hostels', action: 'Anti-Ragging Cell + Peer Support Helpline', pillar: 'self' },
      { need: 'Stray animals injured near the campus gates', action: 'Animal First-Aid & ABC Partnership', pillar: 'health' },
    ],
  },
  {
    n: 7, name: 'Fading Memory', tier: 3, title: 'Contributor', cols: 4, timer: 70, preview: 4, first: 20, daily: 8, mechanic: '4 s preview, then flip',
    pairs: [
      { need: 'Basti kids have no safe play area', action: 'Community Playground Build (Bamboo + Tyre)', pillar: 'edu' },
      { need: 'Tobacco use rising among Class 9 boys', action: 'School Anti-Tobacco Awareness Skit', pillar: 'deadd' },
      { need: 'Pregnant women in remote villages lack care', action: 'ASHA Worker Training + Referral Network', pillar: 'health' },
      { need: 'Deforestation for illegal brick kilns', action: 'RTI Filing + Forest Dept Complaint Drive', pillar: 'env' },
      { need: 'Dowry demands ruining young families', action: 'Legal Literacy Camp: Know Your Rights', pillar: 'customs' },
      { need: 'Students lack public-speaking confidence', action: 'Weekly Debate Club & Mock Parliament', pillar: 'self' },
    ],
  },
  {
    n: 8, name: 'Shifting Ground', tier: 3, title: 'Mentor', cols: 7, timer: 65, shuffleAfter: 3, first: 25, daily: 10, mechanic: 'Mid-game shuffle',
    pairs: [
      { need: 'Flood waters isolating Jagatsinghpur villages', action: 'Emergency Ration & Tarpaulin Boat Delivery', pillar: 'village' },
      { need: 'Tribal girls forced into bonded labour', action: 'Rescue Coordination + CHILDLINE 1098', pillar: 'women' },
      { need: 'Campus water wasted in leaky taps', action: 'Green Audit: Fix & Monitor', pillar: 'env' },
      { need: 'Elderly in old-age homes feel forgotten', action: 'Weekend Visit: Music, Conversation & Care', pillar: 'self' },
      { need: 'Alcoholism draining family savings', action: 'Family Intervention Counselling', pillar: 'deadd' },
      { need: 'Post-cyclone debris blocking village roads', action: 'Debris Clearance Rally', pillar: 'village' },
      { need: 'First-gen students can’t use computers', action: 'Digital Literacy Bootcamp (10 Sessions)', pillar: 'edu' },
    ],
  },
  {
    n: 9, name: 'The 8-Pillar Challenge', tier: 4, title: 'JAAGO Gem', cols: 4, timer: 60, tracker: true, first: 30, daily: 12, mechanic: 'Pillar tracker · boss',
    pairs: [
      { need: 'Children memorising without understanding', action: 'Activity-Based Joyful Learning', pillar: 'edu' },
      { need: 'No veterinary care for village livestock', action: 'Animal Husbandry Awareness + Vet Camp', pillar: 'village' },
      { need: 'Exam-season burnout and low mood', action: 'Mindfulness & Journaling 21-Day Challenge', pillar: 'self' },
      { need: 'Groundwater contamination near mines', action: 'Water Testing Kit + Community Report', pillar: 'env' },
      { need: 'Malaria outbreak in a hill block', action: 'Bed-Net Distribution + Drainage Clean-up', pillar: 'health' },
      { need: 'Youth hooked on online betting apps', action: 'Awareness Session + Screen-Time Pledge', pillar: 'deadd' },
      { need: 'Harmful rituals targeting tribal families', action: 'Tribal Welfare Officer + Awareness Rally', pillar: 'customs' },
      { need: 'Acid-attack survivor unable to find work', action: 'Vocational Training + Legal Support Fund', pillar: 'women' },
    ],
  },
  {
    n: 10, name: 'Legend Trial', tier: 4, title: 'Legend', cols: 6, timer: 50, preview: 3, decoys: 2, decoyPenalty: 8, shuffleAfter: 4, tracker: true, lockout: true, first: 40, daily: 15, mechanic: 'Everything combined',
    pairs: [
      { need: 'Girls skipping school during periods', action: 'Free Pad Bank + Awareness Talk', pillar: 'women' },
      { need: 'Families fearing witch-hunting accusations', action: 'Legal Aid + Village Sensitisation', pillar: 'customs' },
      { need: 'Gutka sold right outside a school', action: 'Tobacco-Free Zone Drive with Police', pillar: 'deadd' },
      { need: 'Anaemia common among teenage girls', action: 'Iron-Rich Diet & Screening Camp', pillar: 'health' },
      { need: 'Lake choked with water hyacinth', action: 'Weed Removal & Compost Day', pillar: 'env' },
      { need: 'Class 10 students without a guide', action: 'One-to-One Exam Mentors', pillar: 'edu' },
      { need: 'Village road cut off every monsoon', action: 'Gram Sabha Petition + Shramdaan', pillar: 'village' },
      { need: 'Volunteers burning out after drives', action: 'Reflection Circle & Rest Rota', pillar: 'self' },
    ],
  },
];
