import { memo } from 'react';
import './HeroPosterGallery.css';

// 96 authentic JAAGO community action photos (kinetic + drift-wall), grouped for readability
const PHOTO_GROUPS: string[][] = [
  [
    "/images/kinetic/Picsart_26-11-06_12-30-24-765.webp",
    "/images/drift-wall/SaveClip.App_565713121_18102866878625533_5090506917215687184_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-30-49-204.webp",
    "/images/drift-wall/SaveClip.App_566050518_18104978749625533_6281639006897953967_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-31-06-499.webp",
    "/images/drift-wall/SaveClip.App_566340731_18102866797625533_5245077071503131922_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-31-31-535.webp",
    "/images/drift-wall/SaveClip.App_566919888_18102866851625533_7263145356813508205_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-31-52-147.webp",
    "/images/drift-wall/SaveClip.App_572694766_18104978677625533_4176930881751211380_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-32-08-527.webp",
    "/images/drift-wall/SaveClip.App_573337519_18104978716625533_2753160201033225368_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_12-32-25-194.webp",
    "/images/drift-wall/SaveClip.App_574266191_18104978689625533_8739440472249721934_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-32-49-141.webp",
    "/images/drift-wall/SaveClip.App_621644391_18119353207581621_5427761722700010897_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-33-06-289.webp",
    "/images/drift-wall/SaveClip.App_622420030_18110847520644572_8852242916214993132_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-33-19-347.webp",
    "/images/drift-wall/SaveClip.App_625026451_18169112527382893_615915987694867848_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-33-34-074.webp",
    "/images/drift-wall/SaveClip.App_632172291_18039652070748347_5592857520736638264_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-33-50-079.webp",
    "/images/drift-wall/SaveClip.App_641775566_18113481034633065_8637806431539002654_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_12-34-12-730.webp",
    "/images/drift-wall/SaveClip.App_641978589_18094323914317103_6034422064168887355_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-34-26-959.webp",
    "/images/drift-wall/SaveClip.App_642506116_18073882766154682_838458477175128938_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-34-43-719.webp",
    "/images/drift-wall/SaveClip.App_645416303_18087626972274664_7667710352112585339_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-35-18-529.webp",
    "/images/drift-wall/SaveClip.App_649010028_18081086954360735_4300070943715985404_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-35-31-552.webp",
    "/images/drift-wall/SaveClip.App_649138704_18131130472525851_560531066121628056_n.jpg",
    "/images/kinetic/Picsart_26-11-06_12-35-42-852.webp",
    "/images/drift-wall/SaveClip.App_649215385_18126819394491564_4741507213123547786_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_13-07-36-241.webp",
    "/images/drift-wall/SaveClip.App_649223168_18147039673475550_2687799193932600151_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-07-52-562.webp",
    "/images/drift-wall/SaveClip.App_649228438_18096276460955772_1979056394848879324_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-08-09-046.webp",
    "/images/drift-wall/SaveClip.App_649237557_18174882811387535_1894099333150907913_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-08-57-536.webp",
    "/images/drift-wall/SaveClip.App_649239263_18123428962505082_6554642237251900319_n - Copy.jpg",
    "/images/kinetic/Picsart_26-11-06_13-09-09-581.webp",
    "/images/drift-wall/SaveClip.App_649241961_18128677660481763_4655558603578657729_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-09-26-380.webp",
    "/images/drift-wall/SaveClip.App_649617525_18096365465317001_2201712229268436822_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_13-09-47-879.webp",
    "/images/drift-wall/SaveClip.App_649850912_17985055034957571_8818257458452698790_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-10-03-034.webp",
    "/images/drift-wall/SaveClip.App_649868301_18129534790547130_1409198072339425904_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-10-17-767.webp",
    "/images/drift-wall/SaveClip.App_650001650_18085972243980994_7748094363573801615_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-10-55-272.webp",
    "/images/drift-wall/SaveClip.App_650051855_18185806213365262_5586887543922445113_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-11-12-466.webp",
    "/images/drift-wall/SaveClip.App_650081396_18126046816500063_821432827795179504_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-11-25-968.webp",
    "/images/drift-wall/SaveClip.App_650219460_17982201596969381_6908179592158609978_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_13-11-53-034.webp",
    "/images/drift-wall/SaveClip.App_650918892_18153135322444551_4565135710978126583_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-12-06-574.webp",
    "/images/drift-wall/SaveClip.App_650946556_17979626333821715_8469874210792761279_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-12-19-493.webp",
    "/images/drift-wall/SaveClip.App_651348930_18241094647307116_4867720091668544911_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-12-36-991.webp",
    "/images/drift-wall/SaveClip.App_651552727_18145498417471873_4636608831992053109_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-12-49-937.webp",
    "/images/drift-wall/SaveClip.App_651911743_18031111550606066_2323802463565777764_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-13-11-343.webp",
    "/images/drift-wall/SaveClip.App_651927650_18204493192331410_5159260248628467449_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_13-13-24-357.webp",
    "/images/drift-wall/SaveClip.App_652675212_18139190554500967_7873734153822545329_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-13-46-295.webp",
    "/images/drift-wall/SaveClip.App_652772161_18021786827802545_6584708721127089911_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-14-17-689.webp",
    "/images/drift-wall/SaveClip.App_652802029_18349640434233042_951066278373328999_n - Copy.jpg",
    "/images/kinetic/Picsart_26-11-06_13-14-30-201.webp",
    "/images/drift-wall/SaveClip.App_653548289_18092313046879655_637346912772718624_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-14-46-076.webp",
    "/images/drift-wall/SaveClip.App_653577956_18157692820389793_7187258069177924449_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-15-04-769.webp",
    "/images/drift-wall/SaveClip.App_653719356_18195993673353281_1304173776900640653_n.jpg"
  ],
  [
    "/images/kinetic/Picsart_26-11-06_13-15-15-118.webp",
    "/images/drift-wall/SaveClip.App_654027157_18208180138323581_613201103717425749_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-15-29-926.webp",
    "/images/drift-wall/SaveClip.App_654387855_18381183508088278_2815316070155220169_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-15-43-970.webp",
    "/images/drift-wall/SaveClip.App_654943966_18174991723353140_5709918638076453613_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-16-03-056.webp",
    "/images/drift-wall/SaveClip.App_654993461_18158029525440424_2832379524640783990_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-16-18-086.webp",
    "/images/drift-wall/SaveClip.App_655188408_18097391866973836_8676866564523521151_n.jpg",
    "/images/kinetic/Picsart_26-11-06_13-16-32-680.webp",
    "/images/drift-wall/SaveClip.App_655786299_18416491216121952_2567351314010614862_n.jpg"
  ]
];

// Corridor grid: 10 columns per row (must match `.hero-perspective-row` grid-template-columns)
const COLUMNS = 10;
const IMAGE_POOL: string[] = ([] as string[]).concat(...PHOTO_GROUPS);
const ROW_COUNT = Math.ceil(IMAGE_POOL.length / COLUMNS);

// 10 rows x 10 columns; the final row wraps back to the start of the pool so every row is full
const FLOOR_ROWS: string[][] = Array.from({ length: ROW_COUNT }, (_, r) =>
  Array.from({ length: COLUMNS }, (_, c) => IMAGE_POOL[(r * COLUMNS + c) % IMAGE_POOL.length])
);

function HeroPosterGallery() {
  return (
    <div className="hero-perspective-viewport" aria-hidden="true">
      {/* 3D Floor Plane with Atmospheric Horizon Mask */}
      <div className="hero-perspective-stage">
        <div className="hero-perspective-plane">
          <div className="hero-perspective-track">
            {/* Primary Set A (10 Rows x 10 Columns) */}
            {FLOOR_ROWS.map((row, rIdx) => (
              <div key={`set-a-${rIdx}`} className="hero-perspective-row">
                {row.map((src, cIdx) => (
                  <div key={`a-${rIdx}-${cIdx}`} className="hero-perspective-tile">
                    <img src={src} alt="" loading="lazy" decoding="async" />
                  </div>
                ))}
              </div>
            ))}

            {/* Seamless Duplicated Set B (identical to Set A) for a zero-jump -50% loop */}
            {FLOOR_ROWS.map((row, rIdx) => (
              <div key={`set-b-${rIdx}`} className="hero-perspective-row">
                {row.map((src, cIdx) => (
                  <div key={`b-${rIdx}-${cIdx}`} className="hero-perspective-tile">
                    <img src={src} alt="" loading="lazy" decoding="async" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Atmospheric Horizon Fog & Soft Sky Blending Overlay */}
      <div className="hero-perspective-fog" />
      <div className="hero-perspective-side-fades" />
    </div>
  );
}

export default memo(HeroPosterGallery);
