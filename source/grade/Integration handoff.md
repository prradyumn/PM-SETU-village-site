# PM-SETU color grade

16 Premiere Pro renders cover 6 scene groups (A–F). Each is video-only Apple ProRes 422 at 1920 × 804, 24 fps, square pixels, with Rec.709 tags. The workshop, lab, and bridge exports use representative excerpts from the capture. `clip-mapping.csv` records their 24 fps film timecodes, frame counts, and source matches when available.

The files in `luts/` are the 33³ color transforms used for the Premiere renders. Use each LUT as the sole ARRI LogC3 EI 800 / Alexa Wide Gamut 3 to display Rec.709 transform for the assigned scene. The display values follow the browser/sRGB convention in the grading brief. Group G (Five years) is pending while the capture continues. The intended grade for that group is the dawn transform.

| Group | Scene | LUT | Look |
| --- | --- | --- | --- |
| A | Dawn village | `PMSETU_Dawn.cube` | Cool shade, warm highlights, soft contrast |
| B | Ghat sunrise | `PMSETU_Ghat.cube` | Golden light and restrained highlights |
| C | Village day | `PMSETU_Village_day.cube` | Dusty warm-neutral daylight and subdued greens |
| D | Old workshop | `PMSETU_Old_workshop.cube` | Muted tungsten warmth |
| E | New lab | `PMSETU_New_lab.cube` | Brighter, slightly cool neutrals |
| F | The bridge | `PMSETU_Bridge.cube` | Warmer golden light and slightly richer color |

The live capture was still rendering at handoff. It writes the numbered LogC3 source clips and `SHOTS.md` after capture. The CSV includes the capture frame numbers and 24 fps timecodes for pairing when they are ready.

Original capture folder `/Users/pradyumnawasthi/Desktop/mission iti/PM-SETU village site/grade/log`.
