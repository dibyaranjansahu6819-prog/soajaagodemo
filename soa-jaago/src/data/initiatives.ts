export interface PillarDef {
  id: string;
  label: string;
  color: string;
  icon: string;
}

export interface InitiativeItem {
  id: string;
  title: string;
  pillar: string;
  location: string;
  lat: number;
  lng: number;
  description: string;
}

export const pillars: PillarDef[] = [
  { id: 'education', label: 'Education', color: '#E77A22', icon: '✳' },
  { id: 'environment', label: 'Environment', color: '#20A66A', icon: '✿' },
  { id: 'health', label: 'Health', color: '#D64B50', icon: '＋' },
  { id: 'rural', label: 'Rural Development', color: '#2864C5', icon: '⌂' },
  { id: 'community', label: 'Community Welfare', color: '#0D9DAE', icon: '◎' },
  { id: 'arts', label: 'Arts & Culture', color: '#BD4E91', icon: '✦' }
];

export const initiatives: InitiativeItem[] = [
  {
    id: 'ini-edu-1',
    title: 'Sundarpada Teaching Centre',
    pillar: 'education',
    location: 'Sundarpada, Bhubaneswar',
    lat: 20.2961,
    lng: 85.8245,
    description: '30 children enrolled in evening tutoring and foundational literacy sessions.'
  },
  {
    id: 'ini-env-1',
    title: 'Chandaka Plantation Site',
    pillar: 'environment',
    location: 'Chandaka Reserve Fringe, Bhubaneswar',
    lat: 20.3120,
    lng: 85.8413,
    description: '500 native saplings planted and maintained by university volunteers.'
  },
  {
    id: 'ini-hlth-1',
    title: 'Tankapani Free Health Camp',
    pillar: 'health',
    location: 'Tankapani Village, Bhubaneswar',
    lat: 20.2700,
    lng: 85.8340,
    description: 'General health checkups, vitals monitoring, and free basic medicine distribution.'
  },
  {
    id: 'ini-edu-2',
    title: 'Khandagiri Learning Center',
    pillar: 'education',
    location: 'Khandagiri, Bhubaneswar',
    lat: 20.3000,
    lng: 85.8200,
    description: '25 students receiving weekend mathematics and digital literacy mentorship.'
  },
  {
    id: 'ini-rur-1',
    title: 'Jatni Rural Empowerment Project',
    pillar: 'rural',
    location: 'Jatni Block, Khordha',
    lat: 20.2500,
    lng: 85.7900,
    description: 'Skill development workshops and self-help group mentorship for village youth.'
  },
  {
    id: 'ini-hlth-2',
    title: 'SUM Hospital Emergency Blood Unit',
    pillar: 'health',
    location: 'SUM Hospital Campus, Bhubaneswar',
    lat: 20.3300,
    lng: 85.8100,
    description: '24/7 volunteer donor dispatch coordinating blood requests across SOA institutes.'
  },
  {
    id: 'ini-edu-3',
    title: 'KIIT Area Community Teaching',
    pillar: 'education',
    location: 'Patia / KIIT Area, Bhubaneswar',
    lat: 20.3500,
    lng: 85.8300,
    description: '15 underprivileged children attending daily peer study circles led by college mentors.'
  },
  {
    id: 'ini-env-2',
    title: 'Lingraj Forest Belt Afforestation',
    pillar: 'environment',
    location: 'Old Town / Lingraj Belt, Bhubaneswar',
    lat: 20.2800,
    lng: 85.8500,
    description: 'Urban mini-forest restoration project with 200+ geotagged trees.'
  },
  {
    id: 'ini-com-1',
    title: 'Nandankanan Community Outreach',
    pillar: 'community',
    location: 'Nandankanan Road, Bhubaneswar',
    lat: 20.3200,
    lng: 85.8600,
    description: 'Community welfare, elder care visits, and relief material distribution desk.'
  },
  {
    id: 'ini-art-1',
    title: 'Bhubaneswar Heritage Art & Awareness',
    pillar: 'arts',
    location: 'Ekamra Kshetra, Bhubaneswar',
    lat: 20.2726,
    lng: 85.8214,
    description: 'Traditional Pattachitra and social issue poster competitions engaging youth.'
  }
];
