/** Brief sample memories (take-home acceptance set). */
export const SAMPLE_MEMORIES = [
  {
    id: 1,
    text: "Spent Saturday morning at Cranbrook with my mom. She brought her old film camera and we walked the gardens for hours. She kept talking about how she used to come here as a kid in Detroit.",
  },
  {
    id: 2,
    text: "Mom finally taught me how to load film into that Pentax. We are planning to drive up to Lake Michigan next month to actually use it.",
  },
  {
    id: 3,
    text: "My friend Daniel came over and we played chess. He is the one who got me into photography in the first place, back in freshman year.",
  },
] as const;

export type SampleMemory = (typeof SAMPLE_MEMORIES)[number];
