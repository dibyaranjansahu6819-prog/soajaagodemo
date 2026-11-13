// ✎ SAMPLE DATA — past JAAGO events for the /events archive.
// Replace titles, dates and venues with the real event history; photos come from the submission gallery.
import type { EventItem } from './mockData';
import { GALLERY_ITEMS } from './galleryData';

const photo = (i: number) => GALLERY_ITEMS[i % GALLERY_ITEMS.length].image;

const past = (
  id: string,
  title: string,
  date: string,
  venue: string,
  category: string,
  img: number,
  description: string,
  volunteers?: number
): EventItem => ({
  id,
  title,
  description,
  status: 'COMPLETED',
  image: photo(img),
  date,
  startTime: '9:00 AM',
  venue,
  contact: '+91 674 272 5113',
  category,
  actionLabel: 'View photos',
  actionRoute: '/gallery',
  volunteers: volunteers ? { current: volunteers, total: volunteers } : undefined,
});

export const EVENT_ARCHIVE: EventItem[] = [
  past('ar1', 'Winter Clothing Drive', '18 Dec 2025', 'Khandagiri & Patia', 'Relief', 28, 'Collected, sorted and distributed winter clothes to families in two settlements.', 60),
  past('ar2', 'Free Health Check-up Camp', '12 Oct 2025', 'Sundarpada Village', 'Health', 12, 'Primary health screening, BP and sugar checks with SUM Hospital doctors.', 35),
  past('ar3', 'Anti-Tobacco Campus Rally', '31 May 2025', 'SOA ITER Campus', 'Awareness', 29, 'World No Tobacco Day rally and pledge drive across campus.', 120),
  past('ar4', 'Seed Ball Workshop', '5 Jun 2025', 'Chandaka Forest Edge', 'Environment', 41, 'Made and dispersed clay seed balls on World Environment Day.', 80),
  past('ar5', 'Rural Library Set-up', '14 Nov 2024', 'Village community centre, Khordha', 'Education', 36, 'Set up a mini library with donated books for village children.', 22),
  past('ar6', 'Blood Donation Camp', '1 Oct 2024', 'SUM Hospital, Bhubaneswar', 'Health', 32, 'National Voluntary Blood Donation Day camp with student donors.', 90),
  past('ar7', 'Clean Streets Drive', '2 Oct 2024', 'Jagamara, Bhubaneswar', 'Cleanliness', 34, 'Gandhi Jayanti clean-up of lanes and drains with residents.', 70),
  past('ar8', 'Marathon for a Cause', '20 Jan 2024', 'Bhubaneswar', 'Youth Action', 37, 'A run for mental health awareness and sports for all.', 150),
];
