// JAAGO Volunteer Field Manuals — the shape of a manual served by learning/manuals/ (managed by the main admin).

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
