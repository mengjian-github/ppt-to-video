// The built-in sample deck: six slides drawn in this site's own palette.
// It exists so a visitor can see the whole loop (frames, timing, MP4) before
// trusting the page with their own file. It is labelled as a sample.

import type { Para, SlideSpec, TextItem } from "./draw";

const INK = "#08292B";
const MUTED = "#3E5B5C";
const STAGE = "#0A5052";
const AMBER = "#F0A63C";
const PAPER = "#FFFFFF";

function title(text: string, size = 54): TextItem {
  return {
    k: "text",
    x: 96,
    y: 68,
    w: 1088,
    h: 110,
    anchor: "top",
    paras: [{ align: "left", runs: [{ text, size, bold: true, color: INK, font: '"Instrument Serif", Georgia, serif' }] }],
  };
}

function body(lines: string[]): TextItem {
  const paras: Para[] = lines.map((line) => ({
    align: "left",
    bullet: true,
    runs: [{ text: line, size: 30, color: MUTED }],
  }));
  return { k: "text", x: 104, y: 210, w: 1060, h: 400, anchor: "top", paras };
}

function bar(color = AMBER): SlideSpec["items"][number] {
  return { k: "rect", x: 96, y: 190, w: 132, h: 8, fill: color, radius: 4 };
}

export function sampleDeck(): SlideSpec[] {
  return [
    {
      w: 1280,
      h: 720,
      bg: PAPER,
      items: [
        { k: "rect", x: 0, y: 0, w: 1280, h: 26, fill: STAGE },
        title("Sample deck"),
        bar(),
        {
          k: "text",
          x: 96,
          y: 232,
          w: 1088,
          h: 90,
          paras: [
            {
              align: "left",
              runs: [{ text: "Six slides on a 3-second clock", size: 36, color: MUTED }],
            },
          ],
        },
        {
          k: "text",
          x: 96,
          y: 600,
          w: 1088,
          h: 60,
          paras: [
            {
              align: "left",
              runs: [{ text: "Ppt to Video · rendered in your browser", size: 24, color: STAGE }],
            },
          ],
        },
      ],
    },
    {
      w: 1280,
      h: 720,
      bg: PAPER,
      items: [
        title("Why convert here", 48),
        bar(),
        body([
          "Your deck is read and drawn on this device",
          "No upload, no queue, no account to start",
          "The export is a real H.264 MP4 file",
        ]),
      ],
    },
    {
      w: 1280,
      h: 720,
      bg: "#E9F2F0",
      items: [
        title("Slide time adds up", 48),
        bar(),
        body([
          "3 seconds × 6 slides = 0:18 total",
          "Change Seconds per slide to 6 and the total becomes 0:36",
          "The amber bar under each frame shows its share",
        ]),
      ],
    },
    {
      w: 1280,
      h: 720,
      bg: PAPER,
      items: [
        title("Order stays yours", 48),
        bar(),
        body([
          "The filmstrip keeps the deck's real slide order",
          "Move a frame up or down before exporting",
          "Remove a frame you do not want in the video",
        ]),
      ],
    },
    {
      w: 1280,
      h: 720,
      bg: "#E9F2F0",
      items: [
        title("Narration is optional", 48),
        bar(),
        body([
          "Attach an MP3, WAV or M4A under Narration",
          "It becomes the MP4's AAC audio track",
          "No narration? The video gets a silent AAC track",
        ]),
      ],
    },
    {
      w: 1280,
      h: 720,
      bg: STAGE,
      items: [
        {
          k: "text",
          x: 96,
          y: 230,
          w: 1088,
          h: 130,
          paras: [
            {
              align: "left",
              runs: [{ text: "That is the sample.", size: 64, bold: true, color: PAPER, font: '"Instrument Serif", Georgia, serif' }],
            },
          ],
        },
        {
          k: "text",
          x: 96,
          y: 380,
          w: 1088,
          h: 120,
          paras: [
            {
              align: "left",
              runs: [{ text: "Drop your own .pptx above to replace it.", size: 32, color: "#DCEAE7" }],
            },
          ],
        },
        { k: "rect", x: 96, y: 520, w: 180, h: 10, fill: AMBER, radius: 5 },
      ],
    },
  ];
}
