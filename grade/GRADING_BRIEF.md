# PM-SETU film: grading brief

## What you're getting

| Folder | What's in it |
|---|---|
| `grade/log/` | One ProRes 422 clip per camera set-up (`PMSETU_LOG_01.mov` …), plus `SHOTS.md` with each clip's place in the film and the line spoken over it. |
| `grade/luts/` | Two viewing LUTs for Lumetri's **Input LUT**: `…_current.cube` (today's look) and `…_neutral.cube` (plain filmic, no look). |

**Format:** ARRI LogC3 (EI 800), Alexa Wide Gamut 3, 1920×804 (the film's 2.39:1 frame), 24 fps.

The clips are clean plates. They have no subtitles, letterbox, ledger, title cards, fades, vignette or grain; those stay in the engine.

What's already in the picture is everything a LUT can't do:
- exposure
- haze and river mist
- depth of field
- bloom
- the sunrise flare
- the graduated ND on the sky

Your grade becomes one LUT that the real-time village applies live. Through the `current` LUT the footage matches today's engine render to within about 1.5% (checked).

## Premiere setup

1. **New sequence:** 1920×804, 24 fps, square pixels. Working colour space: Rec.709. Turn off *Auto Tone Map Media* and *Auto Detect Log* if your version has them.
   - **Viewer gamma:** Preferences → Color → Viewer Gamma = **2.2**, with Display Color Management on. The film plays in a browser, which shows pixels as sRGB (about 2.2). At Premiere's default gamma (1.96 or 2.4) you'd grade for a different picture from the one people will see.
2. **Import the clips.** Put them on the timeline in number order and you have the film.
3. **Add a viewing LUT to each clip:** Lumetri → Basic Correction → Input LUT → Browse. Pick `PMSETU_LogC3-AWG_to_Rec709_current.cube` to start from today's look, or `_neutral.cube` for a blank slate. You can't use Premiere's built-in ARRI LUT: it renders differently from the engine.
4. **Grade on top**, in Lumetri, on the clips themselves (adjustment layers are fine too).

## Rules (so the grade can become a LUT)

- **Global colour only.** Basic Correction, Creative (Look, Faded Film, Vibrance, Saturation, Shadow/Highlight Tint), Curves (RGB and Hue vs Sat/Hue/Luma), Color Wheels & Match.
- **None of these:**
  - vignette, masks, HSL qualifier masks or windows
  - sharpen, blur or noise reduction
  - grain
  - keyframes
  - Lumetri's Vignette section (leave it at 0)

  The engine adds vignette and grain itself. Tell me if you want them stronger or weaker.
- **One grade per scene group** (table below): the same Lumetri settings on every clip in a group. Then I can build one LUT per group and the engine switches between them at the cuts. If you want a single look for the whole film, that works too.
- Ignore the edit. Clip lengths, fades and title cards are handled by the engine.

## The look I want

Natural, observed realism, like *Panchayat* and *Siliguri Days*. It should feel shot on location on a winter morning in Bihar, not graded for a poster.

- **Contrast:** soft. Blacks lifted slightly (around 3–4 IRE), never crushed. Highlights roll off gently; the sky never clips to white.
- **White balance:** warm-neutral. Whitewashed walls read as off-white, not yellow. Shade sits slightly cool; sunlight is warm.
- **Palette:** earthy.
  - Brick, dust and mustard fields carry the colour.
  - Greens lean olive and a little desaturated: no lime, no neon foliage.
  - Skies are pale cyan-blue, not saturated.
  - Water picks up the sky.
- **Saturation:** about 90% of the `current` look overall. Hindi wall lettering and shop signs should still pop a little.
- **Never:** pink or magenta anywhere, especially in the sunrise and the haze. No teal-and-orange look, and no bleach bypass.

## Scene groups

Film order, the clips in each group (see `SHOTS.md` for timecodes) and each group's intent:

| Group | Scenes | Clips | Intent |
|---|---|---|---|
| **A · Dawn village** | Chai stall, main street at 6:10, hand pump, Ravi's home, title wall | 01–05 | First light. Cool blue shade, warm low sun on roof tops and smoke. The quietest grade. |
| **B · Ghat sunrise** | Ghat with the sun, factory across the river | 06, 10 | The warmest, most golden shot of the film (gold, not orange-pink). The hazy factory across the water reads slightly cooler and paler: the future, far away. |
| **C · Village day** | Unfinished bridge (hook), Ravi walking up the street, kirana and khata, poster, fields | 07, 08, 09, 11, 12 | Neutral warm daylight, dusty, honest. The kirana close-up is a little warmer and closer. |
| **D · Old workshop** | ITI lab, before | 13_lab, 0:00 to the water sweep at 0:20 | Tired tungsten warmth, slightly dingy and lower contrast. |
| **E · New lab** | ITI lab, after the transformation | 13_lab, from 0:22 | Clean, brighter, neutral-to-slightly-cool. It should feel like a step up from D without looking clinical. |
| **F · The bridge** | The bridge built segment by segment, crane up | 14 | Optimistic golden light, a touch richer than C. The payoff. |
| **G · Five years** | Ravi's home at year 0, 1, 3 and 5 | 15, 16, 17 | Same light as A/C. Keep it consistent so the house changes, not the grade. |

## Sending it back

**Received 15 December 2026:** one LogC3-to-display LUT per group (A–F, with G on the dawn LUT), now live in the engine. Each scene switches look at its cut, and the lab dissolves from D to E during the water sweep. Applied with ffmpeg to the log clips, each LUT reproduces its Premiere render to within ProRes noise (about 42 dB PSNR); the engine matches the LUT to about 1/255 at frame centre, before its own vignette and grain.

**To regrade a group:** export a new 33³ `.cube` with the same name (for example `PMSETU_Dawn.cube`), put it in `source/grade/`, and run `node tools/pack-looks.mjs`. Nothing else changes. The clips here are the complete film (196 s, recorded 15 December), including group G.
