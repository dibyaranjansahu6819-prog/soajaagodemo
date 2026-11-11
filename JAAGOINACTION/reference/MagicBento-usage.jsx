import MagicBento, { MagicBentoCard } from "../src/components/MagicBento.jsx";

<MagicBento
  columns={4}
  rowHeight={200}
  gap={12}
  radius={20}
  enableBorderGlow={true}
  enableSpotlight={true}
  spotlightRadius={300}
  clickEffect={true}
  theme="light"
>
  <MagicBentoCard eyebrow="EDUCATION" title="Learning opens doors" metric="Verified metric" description="A concise initiative summary." accent="#E77A22" />
</MagicBento>
