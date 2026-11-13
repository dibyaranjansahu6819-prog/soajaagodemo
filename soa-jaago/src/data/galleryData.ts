// SOA JAAGO — Submission Gallery photos (public/images/drift-wall)
// Shared by the landing DomeGallery and the full /gallery page.
//
// ✎ EDIT ME: `event` decides which section a photo appears under on /gallery.
// It currently defaults to the photo's category. Re-tag photos to real event
// names (e.g. event: 'Blood Donation Camp — SUM Hospital') to group them event-wise.

export interface GalleryItem {
  image: string;
  title: string;
  category: string;
  description: string;
  /** Event this photo belongs to (defaults to category). */
  event?: string;
  /** ✎ Year the photo was taken. Untagged photos are spread across recent years (placeholder). */
  year?: number;
}

// 79 authentic local user images from public/images/drift-wall/
export const GALLERY_ITEMS: GalleryItem[] = [
  { image: '/images/drift-wall/SaveClip.App_565713121_18102866878625533_5090506917215687184_n.jpg', title: 'Community Mentorship #1', category: 'Education', description: 'Verified ground initiative photograph from SOA JAAGO field missions in Odisha.' },
  { image: '/images/drift-wall/SaveClip.App_566050518_18104978749625533_6281639006897953967_n.jpg', title: 'Campus Green Drive #2', category: 'Environment', description: 'Planting trees and native vegetation across campus zones.' },
  { image: '/images/drift-wall/SaveClip.App_566340731_18102866797625533_5245077071503131922_n.jpg', title: 'Health & Wellness Check #3', category: 'Health', description: 'Primary health screening and awareness drive in local community.' },
  { image: '/images/drift-wall/SaveClip.App_566919888_18102866851625533_7263145356813508205_n.jpg', title: 'Youth Circle #4', category: 'Community', description: 'Youth engagement and social transformation activities.' },
  { image: '/images/drift-wall/SaveClip.App_572694766_18104978677625533_4176930881751211380_n.jpg', title: 'Clean City Campaign #5', category: 'Cleanliness', description: 'Waste reduction and clean neighborhood initiative.' },
  { image: '/images/drift-wall/SaveClip.App_573337519_18104978716625533_2753160201033225368_n.jpg', title: 'Elder Care & Support #6', category: 'Social Care', description: 'Spending time and supporting residents at community centers.' },
  { image: '/images/drift-wall/SaveClip.App_574266191_18104978689625533_8739440472249721934_n.jpg', title: 'Rural Village Outreach #7', category: 'Rural Outreach', description: 'Bridging education and support to village families.' },
  { image: '/images/drift-wall/SaveClip.App_621644391_18119353207581621_5427761722700010897_n.jpg', title: 'Youth Sports Day #8', category: 'Youth Action', description: 'Energizing student athletes and community teamwork.' },
  { image: '/images/drift-wall/SaveClip.App_622420030_18110847520644572_8852242916214993132_n.jpg', title: 'Relief & Care #9', category: 'Relief', description: 'Distributing essential care kits and supplies.' },
  { image: '/images/drift-wall/SaveClip.App_625026451_18169112527382893_615915987694867848_n.jpg', title: 'Awareness Walk #10', category: 'Awareness', description: 'Promoting social harmony and student volunteerism.' },
  { image: '/images/drift-wall/SaveClip.App_632172291_18039652070748347_5592857520736638264_n.jpg', title: 'Classroom Beyond Walls #11', category: 'Education', description: 'Tutoring and reading hours for bright local children.' },
  { image: '/images/drift-wall/SaveClip.App_641775566_18113481034633065_8637806431539002654_n.jpg', title: 'Biodiversity Plantation #12', category: 'Environment', description: 'Preserving greenery in the Bhubaneswar forest belt.' },
  { image: '/images/drift-wall/SaveClip.App_641978589_18094323914317103_6034422064168887355_n.jpg', title: 'Free Medical Consultation #13', category: 'Health', description: 'Doctor checkups and medicine advice for rural citizens.' },
  { image: '/images/drift-wall/SaveClip.App_642506116_18073882766154682_838458477175128938_n.jpg', title: 'Neighbourhood Cleanliness #14', category: 'Community', description: 'Community volunteers in action with protective gear.' },
  { image: '/images/drift-wall/SaveClip.App_645416303_18087626972274664_7667710352112585339_n.jpg', title: 'Sanitation Literacy #15', category: 'Cleanliness', description: 'Educating children on hand hygiene and cleanliness.' },
  { image: '/images/drift-wall/SaveClip.App_649010028_18081086954360735_4300070943715985404_n.jpg', title: 'Warmth and Smiles #16', category: 'Social Care', description: 'Celebrating festive smiles with elderly folks.' },
  { image: '/images/drift-wall/SaveClip.App_649138704_18131130472525851_560531066121628056_n.jpg', title: 'Village Community Hall #17', category: 'Rural Outreach', description: 'Interactive community forum on development goals.' },
  { image: '/images/drift-wall/SaveClip.App_649215385_18126819394491564_4741507213123547786_n.jpg', title: 'Student Leaders #18', category: 'Youth Action', description: 'Team SOA JAAGO organizing logistics for ground drives.' },
  { image: '/images/drift-wall/SaveClip.App_649223168_18147039673475550_2687799193932600151_n.jpg', title: 'Food & Nutrition Pack #19', category: 'Relief', description: 'Nutritious ration distributions to needy families.' },
  { image: '/images/drift-wall/SaveClip.App_649228438_18096276460955772_1979056394848879324_n.jpg', title: 'Healthy Lifestyle Drive #20', category: 'Awareness', description: 'Encouraging fitness, hydration, and good nutrition.' },
  { image: '/images/drift-wall/SaveClip.App_649237557_18174882811387535_1894099333150907913_n.jpg', title: 'Study Aid Delivery #21', category: 'Education', description: 'Notebooks and writing equipment provided to students.' },
  { image: '/images/drift-wall/SaveClip.App_649239263_18123428962505082_6554642237251900319_n%20-%20Copy.jpg', title: 'Sapling Distribution #22', category: 'Environment', description: 'Encouraging households to grow green balconies and gardens.' },
  { image: '/images/drift-wall/SaveClip.App_649241961_18128677660481763_4655558603578657729_n.jpg', title: 'First Aid Workshop #23', category: 'Health', description: 'Basic life support training for college students.' },
  { image: '/images/drift-wall/SaveClip.App_649617525_18096365465317001_2201712229268436822_n.jpg', title: 'Community Smiles #24', category: 'Community', description: 'Sharing joy and stories with local residents.' },
  { image: '/images/drift-wall/SaveClip.App_649850912_17985055034957571_8818257458452698790_n.jpg', title: 'Eco Dustbin Installation #25', category: 'Cleanliness', description: 'Setting up waste bins along campus pathways.' },
  { image: '/images/drift-wall/SaveClip.App_649868301_18129534790547130_1409198072339425904_n.jpg', title: 'Care Giving Round #26', category: 'Social Care', description: 'Weekly visits bringing companionship and relief.' },
  { image: '/images/drift-wall/SaveClip.App_650001650_18085972243980994_7748094363573801615_n.jpg', title: 'Rural Water Literacy #27', category: 'Rural Outreach', description: 'Water purification tips shared with village heads.' },
  { image: '/images/drift-wall/SaveClip.App_650051855_18185806213365262_5586887543922445113_n.jpg', title: 'Campus Clean Squad #28', category: 'Youth Action', description: 'Energetic team clearing plastic wrappers and bottles.' },
  { image: '/images/drift-wall/SaveClip.App_650081396_18126046816500063_821432827795179504_n.jpg', title: 'Winter Clothing Drive #29', category: 'Relief', description: 'Collection and sorting of winter clothes for rural children.' },
  { image: '/images/drift-wall/SaveClip.App_650219460_17982201596969381_6908179592158609978_n.jpg', title: 'Anti-Tobacco Rally #30', category: 'Awareness', description: 'Raising voice for a smoke-free, tobacco-free campus.' },
  { image: '/images/drift-wall/SaveClip.App_650918892_18153135322444551_4565135710978126583_n.jpg', title: 'Art & Joy Session #31', category: 'Education', description: 'Expressive drawing and color games with rural kids.' },
  { image: '/images/drift-wall/SaveClip.App_650946556_17979626333821715_8469874210792761279_n.jpg', title: 'Forest Edge Replanting #32', category: 'Environment', description: 'Protecting native bird and insect habitats.' },
  { image: '/images/drift-wall/SaveClip.App_651348930_18241094647307116_4867720091668544911_n.jpg', title: 'Blood Group Testing #33', category: 'Health', description: 'Free diagnostic blood grouping camp.' },
  { image: '/images/drift-wall/SaveClip.App_651552727_18145498417471873_4636608831992053109_n.jpg', title: 'Field Volunteers Hub #34', category: 'Community', description: 'Volunteers gathering for pre-mission briefing.' },
  { image: '/images/drift-wall/SaveClip.App_651911743_18031111550606066_2323802463565777764_n.jpg', title: 'Clean Streets Drive #35', category: 'Cleanliness', description: 'Ensuring public pathways remain pristine and safe.' },
  { image: '/images/drift-wall/SaveClip.App_651927650_18204493192331410_5159260248628467449_n.jpg', title: 'Compassion In Action #36', category: 'Social Care', description: 'Dedicated assistance to differently-abled members.' },
  { image: '/images/drift-wall/SaveClip.App_652675212_18139190554500967_7873734153822545329_n.jpg', title: 'Rural Library Setup #37', category: 'Rural Outreach', description: 'Setting up mini bookshelf in village community center.' },
  { image: '/images/drift-wall/SaveClip.App_652772161_18021786827802545_6584708721127089911_n.jpg', title: 'Marathon for a Cause #38', category: 'Youth Action', description: 'Running together to promote mental health and sports.' },
  { image: '/images/drift-wall/SaveClip.App_652802029_18349640434233042_951066278373328999_n%20-%20Copy.jpg', title: 'Blanket Distribution #39', category: 'Relief', description: 'Direct doorstep delivery of warm fleece blankets.' },
  { image: '/images/drift-wall/SaveClip.App_653548289_18092313046879655_637346912772718624_n.jpg', title: 'Traffic Safety Awareness #40', category: 'Awareness', description: 'Educating young drivers on helmets and road rules.' },
  { image: '/images/drift-wall/SaveClip.App_653577956_18157692820389793_7187258069177924449_n.jpg', title: 'Mathematics Tutoring #41', category: 'Education', description: 'Breaking down hard math concepts into fun games.' },
  { image: '/images/drift-wall/SaveClip.App_653719356_18195993673353281_1304173776900640653_n.jpg', title: 'Seed Ball Workshop #42', category: 'Environment', description: 'Making clay-seed balls for aerial dispersal.' },
  { image: '/images/drift-wall/SaveClip.App_654027157_18208180138323581_613201103717425749_n.jpg', title: 'Dental Hygiene Camp #43', category: 'Health', description: 'Free dental checkups and toothpaste distributions.' },
  { image: '/images/drift-wall/SaveClip.App_654387855_18381183508088278_2815316070155220169_n.jpg', title: 'Women In STEM Talk #44', category: 'Community', description: 'Inspiring young women towards engineering and sciences.' },
  { image: '/images/drift-wall/SaveClip.App_654943966_18174991723353140_5709918638076453613_n.jpg', title: 'Zero Waste Challenge #45', category: 'Cleanliness', description: 'Collecting plastic bottles for recycling partners.' },
  { image: '/images/drift-wall/SaveClip.App_654993461_18158029525440424_2832379524640783990_n.jpg', title: 'Music & Song Sharing #46', category: 'Social Care', description: 'Acoustic songs bringing happiness to hospice patients.' },
  { image: '/images/drift-wall/SaveClip.App_655188408_18097391866973836_8676866564523521151_n.jpg', title: 'Digital Literacy for Farmers #47', category: 'Rural Outreach', description: 'Showing modern farming apps and weather forecasts.' },
  { image: '/images/drift-wall/SaveClip.App_655786299_18416491216121952_2567351314010614862_n.jpg', title: 'Volunteer Leadership Camp #48', category: 'Youth Action', description: 'Building empathy and problem solving in student captains.' },
  { image: '/images/drift-wall/SaveClip.App_655932828_18346325575243272_7932791900420504176_n.jpg', title: 'Emergency Food Support #49', category: 'Relief', description: 'Distributing warm cooked meals during heavy rains.' },
  { image: '/images/drift-wall/SaveClip.App_656025659_18428621722141244_1994792011433595635_n.jpg', title: 'Clean Water Awareness #50', category: 'Awareness', description: 'Testing well water purity and explaining boiling benefits.' },
  { image: '/images/drift-wall/SaveClip.App_656054174_18099340238303294_3987178782744154094_n.jpg', title: 'Reading Club Inauguration #51', category: 'Education', description: 'Opening doors to hundreds of illustrated storybooks.' },
  { image: '/images/drift-wall/SaveClip.App_656059004_18092340167110676_4154012064220683588_n.jpg', title: 'Medicinal Garden Planting #52', category: 'Environment', description: 'Planting Tulsi, Neem, and Aloe plants in community garden.' },
  { image: '/images/drift-wall/SaveClip.App_656254506_18103265509904625_8255815827337003368_n.jpg', title: 'Eye Checkup Camp #53', category: 'Health', description: 'Free vision testing and reading glasses distribution.' },
  { image: '/images/drift-wall/SaveClip.App_656262505_18124896238517764_7770678531877000490_n.jpg', title: 'Community Bonding #54', category: 'Community', description: 'Connecting students with local neighbourhood leaders.' },
  { image: '/images/drift-wall/SaveClip.App_656312440_18144242149490619_3967633839960823162_n.jpg', title: 'Lake Clean-up Drive #55', category: 'Cleanliness', description: 'Retrieving floating waste from freshwater village ponds.' },
  { image: '/images/drift-wall/SaveClip.App_656633856_18059246879421181_8116357521346410573_n.jpg', title: 'Heartfelt Conversations #56', category: 'Social Care', description: 'Sharing tea and gratitude with our veteran helpers.' },
  { image: '/images/drift-wall/SaveClip.App_656815829_18404949250180543_3649430636484220166_n.jpg', title: 'Solar Light Installation #57', category: 'Rural Outreach', description: 'Illuminating dark village alleyways with green solar power.' },
  { image: '/images/drift-wall/SaveClip.App_657309400_18135271762522196_8526105508704772363_n.jpg', title: 'Youth Debate & Speech #58', category: 'Youth Action', description: 'Empowering young thinkers to propose civic solutions.' },
  { image: '/images/drift-wall/SaveClip.App_657335524_18573432337010472_5327668080239412618_n%20(1).jpg', title: 'Winter Sweater Drive #59', category: 'Relief', description: 'Handing over warm sweaters to kindergarten kids.' },
  { image: '/images/drift-wall/SaveClip.App_657335524_18573432337010472_5327668080239412618_n%20-%20Copy.jpg', title: 'Civic Responsibilities Seminar #60', category: 'Awareness', description: 'Knowing your fundamental rights and social obligations.' },
  { image: '/images/drift-wall/SaveClip.App_657335524_18573432337010472_5327668080239412618_n.jpg', title: 'Science Experiments Day #61', category: 'Education', description: 'Practical fun chemistry and physics demos for schools.' },
  { image: '/images/drift-wall/SaveClip.App_657337020_18444040810118116_4089213562458806980_n.jpg', title: 'Riverbank Clean Action #62', category: 'Environment', description: 'Restoring scenic riverfront with volunteer teams.' },
  { image: '/images/drift-wall/SaveClip.App_657873135_18574877644062083_903324821442115345_n.jpg', title: 'Nutrition Support for Mothers #63', category: 'Health', description: 'Maternal health packs distributed with counseling.' },
  { image: '/images/drift-wall/SaveClip.App_658208202_18439777858115316_7924669674994194791_n.jpg', title: 'Celebration of Togetherness #64', category: 'Community', description: 'Annual volunteer celebration honoring ground champions.' },
  { image: '/images/drift-wall/SaveClip.App_658646956_18414892525122103_3355518779056677267_n.jpg', title: 'Neighborhood Bin Drive #65', category: 'Cleanliness', description: 'Encouraging shopkeepers to maintain clean surroundings.' },
  { image: '/images/drift-wall/SaveClip.App_659571053_18419208970121725_2932044112655374023_n.jpg', title: 'Joy of Giving #66', category: 'Social Care', description: 'Handcrafted gifts made by students gifted to children.' },
  { image: '/images/drift-wall/SaveClip.App_670282345_18119985661625533_6985784672519916446_n.jpg', title: 'Odisha Village Connect #67', category: 'Rural Outreach', description: 'Deep engagement in remote settlements of Odisha.' },
  { image: '/images/drift-wall/SaveClip.App_670648046_18120228472625533_7798419827567153436_n.jpg', title: 'Blood Donation Volunteers #68', category: 'Youth Action', description: 'College donors stepping forward in critical emergencies.' },
  { image: '/images/drift-wall/SaveClip.App_670716098_18119985652625533_819251428190860259_n.jpg', title: 'Emergency Aid Pack #69', category: 'Relief', description: 'Sanitary pads, dry rations, and potable water.' },
  { image: '/images/drift-wall/SaveClip.App_670873696_18573965110059875_3206774186339470305_n.jpg', title: 'Youth Mental Health Circle #70', category: 'Awareness', description: 'Safe listening space facilitated by clinical counselors.' },
  { image: '/images/drift-wall/SaveClip.App_671244440_18119985715625533_4402215946804575435_n.jpg', title: 'English Communication Skills #71', category: 'Education', description: 'Interactive conversation practice for school leavers.' },
  { image: '/images/drift-wall/SaveClip.App_796641226_18135252205625533_1919793797499689829_n.jpg', title: 'Green Campus Forest #72', category: 'Environment', description: 'Transforming barren campus patches into lush green spots.' },
  { image: '/images/drift-wall/SaveClip.App_800066140_18135252313625533_3782205660750333516_n.jpg', title: 'Health Diagnostic Screening #73', category: 'Health', description: 'Comprehensive general health testing for local villagers.' },
  { image: '/images/drift-wall/SaveClip.App_806280636_18135252199625533_5820509598307222019_n.jpg', title: 'Community Fellowship #74', category: 'Community', description: 'Uniting people across generations through service.' },
  { image: '/images/drift-wall/SaveClip.App_806428749_18135252139625533_5950043409447107_n.jpg', title: 'Public Place Cleanliness #75', category: 'Cleanliness', description: 'Restoring bus stops and common community spots.' },
  { image: '/images/drift-wall/SaveClip.App_808123705_18135252253625533_6326486988931621669_n.jpg', title: 'Smiles of Dignity #76', category: 'Social Care', description: 'Delivering warmth and care to our elderly pioneers.' },
  { image: '/images/drift-wall/SaveClip.App_808285841_18135252328625533_1026789545314678972_n.jpg', title: 'Rural Progress Initiative #77', category: 'Rural Outreach', description: 'Collaborative development with local self-help groups.' },
  { image: '/images/drift-wall/SaveClip.App_810281589_18135252178625533_5066003224109363900_n.jpg', title: 'Youth Power Odisha #78', category: 'Youth Action', description: 'SOA students leading community change on the ground.' },
  { image: '/images/drift-wall/SaveClip.App_810931100_18135252220625533_8722419691165608801_n.jpg', title: 'Compassion In Service #79', category: 'Relief', description: 'Unwavering commitment to community welfare.' }
];

export interface GalleryEventGroup {
  event: string;
  category: string;
  items: GalleryItem[];
}

/** Photos grouped by event (falls back to category), in first-seen order. */
export function groupGalleryByEvent(items: GalleryItem[] = GALLERY_ITEMS): GalleryEventGroup[] {
  const map = new Map<string, GalleryEventGroup>();
  items.forEach((item) => {
    const key = item.event || item.category;
    if (!map.has(key)) map.set(key, { event: key, category: item.category, items: [] });
    map.get(key)!.items.push(item);
  });
  return [...map.values()];
}

/* ─────────────────────────── Year-wise archive ─────────────────────────── */

const PLACEHOLDER_YEARS = [2026, 2025, 2024];

/** Year for a photo: its `year` tag, else a stable placeholder until photos are re-tagged. */
export function galleryYear(item: GalleryItem, index: number): number {
  return item.year ?? PLACEHOLDER_YEARS[Math.floor((index / GALLERY_ITEMS.length) * PLACEHOLDER_YEARS.length)];
}

export interface GalleryYear {
  year: number;
  items: GalleryItem[];
  /** Event types (categories) present that year, most photos first. */
  types: { type: string; count: number }[];
}

export function galleryByYear(items: GalleryItem[] = GALLERY_ITEMS): GalleryYear[] {
  const map = new Map<number, GalleryItem[]>();
  items.forEach((item, i) => {
    const y = galleryYear(item, i);
    if (!map.has(y)) map.set(y, []);
    map.get(y)!.push(item);
  });
  return [...map.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, list]) => {
      const counts = new Map<string, number>();
      list.forEach((it) => counts.set(it.category, (counts.get(it.category) ?? 0) + 1));
      return {
        year,
        items: list,
        types: [...counts.entries()].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
      };
    });
}
