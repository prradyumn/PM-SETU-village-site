# source/life: village life kit, Ravi's house, photographic inserts

Everything here was built procedurally in Blender 5.2.2 from the scripts in `scripts/`, so it can be rebuilt.
Third-party assets are listed in `CREDITS_life.txt` (all CC0).

| File | Size | What |
|---|---|---|
| `life_kit.glb` / `.blend` | 7.70 MB | 37 props, each at the world origin |
| `ravi_house.glb` / `.blend` | 7.89 MB | house + yard, modelled in place, 4 build stages |
| `lm_shared.png`, `lm_stage_{0,1,3,5}.png` | about 1 MB each | 1024 px baked lightmaps for the house |
| `ravi_house_lightmaps.json` | | lightmap decode scale per node |
| `previews/` | | `life_kit_contact.png`, `kit_tiles/*.png`, `house_stage_N.png`, `ravi_house_stages.png` |
| `inserts/` | | `kettle.mp4`, `handpump.mp4` and their PNG frames (see the end of this file) |

## Common conventions (both GLBs)
- glTF: +Y up, modifiers applied, no cameras or lights, Principled materials, JPEG textures embedded.
  Only the `KHR_materials_specular` extension is used.
- Each mesh has **`COLOR_0` = baked ambient occlusion** (grey; 1 = unoccluded). Multiply it into the diffuse/AO term.
  In the kit it was baked per face corner (CORNER domain). In the house it was baked per vertex (POINT domain).
- Units are metres. In Blender, front = −Y and up = +Z; after export the front is +Z in three.js (glTF axis conversion).
- Textures are 512 px. The house brick and plaster colour maps are 1k.
- Glass uses alpha BLEND. Leaf cards and the sachet decal use alpha MASK.
- Emissive material `led_emit` (street lamp, house LED bulb) is exported at emissive strength 0.
  Raise `emissiveIntensity` in code if a lamp should glow.

## Decals (placeholder materials to replace with your own art)
Each decal is a separate material named `decal_<id>` on a clean quad. Its UVs fill 0–1, upright. The colour is a plain placeholder.

| id | where | quad size (m) | aspect w:h |
|---|---|---|---|
| `decal_chai_board` | chai_stall: board above the counter | 0.96 × 0.32 | 3 : 1 |
| `decal_packets` | kirana_dressing: shelf-front packet rows (one quad per shelf row) | 2.70 × 0.34 | about 8 : 1 |
| `decal_sachets` | kirana_dressing: hanging sachet strips. Alpha MASK: the image needs transparency between sachets | 0.10 × 1.00 | 1 : 10 |
| `decal_puncture_board` | puncture_shop: painted tin sign | 0.58 × 0.38 | about 3 : 2 |
| `decal_meter_label` | electric_meter_box (kit), and the meter on the house in stage_3/5 | 0.105 × 0.035 | 3 : 1 |

No brand, logo or readable text exists anywhere in the geometry or textures.

## life_kit.glb
37 top-level nodes, one per prop. Origin at the bottom centre, front facing −Y (Blender), all at the world origin.
Children: `crawler_crane` → `crawler_crane_hook`, `crawler_crane_rope`; `flag_pennant` → `flag_pennant_cloth`.
Dimensions are X × Y × Z in metres (width × depth × height). Total is 91,217 tris.

| node | dims (m) | tris |
|---|---|---|
| `chai_stall` | 2.90 x 2.70 x 2.43 | 6758 |
| `kettle` | 0.27 x 0.20 x 0.29 | 656 |
| `kulhad_stack` | 0.21 x 0.27 x 0.17 | 1600 |
| `lpg_cylinder` (cylinder + regulator + hose running to +X) | 0.96 x 0.37 x 0.74 | 1816 |
| `lpg_stove` | 0.74 x 0.40 x 0.13 | 1452 |
| `chulha` | 0.53 x 0.84 x 0.27 | 2488 |
| `firewood_stack` | 0.69 x 1.21 x 0.48 | 2240 |
| `dung_cakes_wall` | 1.96 x 0.04 x 1.18 | 2150 |
| `dung_cake_stack` | 1.52 x 1.53 x 1.55 | 3184 |
| `charpai` | 0.94 x 1.92 x 0.49 | 1948 |
| `monobloc_chair_white` | 0.64 x 0.63 x 0.88 | 1900 |
| `monobloc_chair_red` | 0.64 x 0.63 x 0.88 | 1900 |
| `bicycle_roadster` | 0.63 x 1.88 x 1.04 | 4788 |
| `motorbike_commuter` | 0.77 x 1.98 x 1.49 | 6220 |
| `kirana_dressing` | 3.40 x 3.22 x 2.56 | 6408 |
| `handcart_veg` | 1.18 x 2.40 x 1.80 | 7016 |
| `puncture_shop` | 1.74 x 1.25 x 2.21 | 4181 |
| `matka_pair` | 0.75 x 0.37 x 0.72 | 1608 |
| `steel_bucket` | 0.32 x 0.32 x 0.37 | 722 |
| `plastic_drum_blue` | 0.49 x 0.48 x 0.88 | 1800 |
| `clay_planter` | 0.27 x 0.26 x 0.44 | 1852 |
| `e_rickshaw` | 1.35 x 2.57 x 1.91 | 4030 |
| `tractor` | 1.92 x 3.40 x 2.14 | 6284 |
| `crawler_crane` | 4.32 x 20.75 x 29.84 | 4848 |
| `form_traveller` | 6.05 x 8.70 x 7.55 | 1088 |
| `scaffold_bay` | 2.50 x 2.50 x 4.20 | 1284 |
| `rebar_bundle` | 6.13 x 0.60 x 0.33 | 1160 |
| `shuttering_plywood_stack` | 2.51 x 1.31 x 0.27 | 712 |
| `tulsi_chaura` | 0.63 x 0.63 x 1.27 | 2888 |
| `barber_chair_open` | 0.46 x 1.12 x 2.20 | 1198 |
| `flag_pennant` | 1.00 x 0.07 x 3.60 | 172 |
| `street_lamp_led` | 0.30 x 1.80 x 6.10 | 434 |
| `electric_meter_box` | 0.42 x 0.09 x 1.20 | 514 |
| `solar_panel_small` | 1.48 x 0.95 x 0.78 | 442 |
| `air_cooler` | 0.71 x 0.80 x 1.23 | 2500 |
| `school_bag` | 0.30 x 0.23 x 0.43 | 456 |
| `transistor_radio` | 0.32 x 0.10 x 0.55 | 520 |

### Special origins and rigs
- **Wall-mounted props** (`dung_cakes_wall`, `electric_meter_box`): the back face sits on the plane y = 0, so place the origin on the wall surface.
- **`kirana_dressing`**: the origin is at the floor centre of the shop opening, on the wall plane y = 0. Shelves and stock extend to +Y (into the shop) and the counter steps out to −Y.
- **`air_cooler`**: the origin is at the bottom of the cooler body. The stand legs go below z = 0. Mount it on a window sill, or lower it by the leg height to stand on the ground.
- **`form_traveller`**: the origin is at the deck edge at deck level. The working platform hangs below to about z = −2.8, toward −Y. Put the origin on the end of the bridge deck.
- **`crawler_crane`**: `crawler_crane_hook` has its origin at the top of the hook block. `crawler_crane_rope` is 1 m long, hangs downward from its origin at the boom tip, and is scaled in local Z for length. To animate a lift, set `rope.scale.z = L` and `hook.position = tip − L` (in the rope's parent space).
- **`flag_pennant_cloth`**: 16 × 4 segments. UV u runs along the length (0 at the pole) and v across it, so a vertex-shader wave can use `amplitude ∝ uv.x`.
- **`bicycle_roadster`**: the drive side (chain) is on −X. **`motorbike_commuter`** stands on its side stand and leans 8° toward +X.

## ravi_house.glb
Modelled in place in world coordinates (Blender): house x −36…−31.2, y −24…−20.3; verandah to y −18.5; kitchen lean-to east to x −29;
yard wall x −38…−27, y −18.5…−14 with the gate gap in the north wall. Ground z = 3.64; plinth top 4.09. The front faces +Y (north).
The node transforms are identity, so drop the file in at the origin.

| node | contents | tris | total with shared |
|---|---|---|---|
| `house_shared` | plinth, steps, yard wall with chipped coping and ivy creeper, India Mark II hand pump + bucket, clothesline, kitchen lean-to structure, interior floor, window grille, matka, charpai | 11,043 | n/a |
| `stage_0` | brick walls with sloped tops, tin roof on wooden verandah posts (bricks and tyres on it), plank doors, chulha kitchen, trunk, bicycle, one red chair, dung-cake wall | 10,626 | 21,669 |
| `stage_1` | stage 0 plus LPG cylinder + stove on a counter, LED bulb, school bag, extra trunk, second (white) chair | 12,890 | 23,933 |
| `stage_3` | RCC slab over house and verandah, columns and beam, parapet, green-painted plastered front with dado band, tiled verandah, motorbike, solar panel, dish, meter box (`decal_meter_label`), water tank, chairs, tulsi chaura | 8,890 | 19,933 |
| `stage_5` | stage 3 plus a first-floor room under construction (columns with rebar, starter stubs, fresh brick walls, window gap), external stair, bamboo ladder, sand heap, brick stacks, air cooler | 12,394 | 23,437 |

Show `house_shared` plus exactly one `stage_N`. Each stage node is self-contained: walls, roof, doors and stage props are all in it.

### Lightmaps
- Each node has a second UV set, **`UVLight` = `TEXCOORD_1`**. It is exposed in three.js as `uv1`.
- Images: `lm_shared.png` (for `house_shared`) and `lm_stage_N.png`. Each is 1024 px, sRGB-encoded PNG.
- Contents: Cycles DIFFUSE bake, direct + indirect, without albedo, so it is irradiance. Lighting matched the village (`meta.json`):
  sun az 112°, el 19°, E = 1.0822, colour (1.0, 0.7, 0.46), angle 0.6°; sky (0.45, 0.62, 1.0) × 0.0557.
- **Decode:** `linear_irradiance = scale * pow(png_rgb, 2.2)`. The per-image `scale` (about 0.34) is in `ravi_house_lightmaps.json`.
  The decoded value is Cycles' bake convention: albedo × value = outgoing radiance, i.e. value = irradiance / π. That is why scale ≈ E/π.
  So a custom shader computes `albedo * decoded`. With the stock three.js `lightMap`, load the PNG as sRGB (≈ pow 2.2) and set `lightMapIntensity = π · scale`. three.js multiplies lightmaps by albedo/π, and this cancels that.
- **Note:** these bakes contain direct sun plus sky and bounce. The village adds its sun live, so the coordinator does not use them at present.
  To use them with a live sun, they would need a re-bake with sky and bounce only.
- `lm_shared` was baked with stage_0 present. Under stage_3/5 the shared parts near the house miss the slab's shadow. This is minor because the AO in `COLOR_0` still applies.

### Materials
- House materials start with `h_`: h_brick (1k), h_brick_new, h_plaster_green / band / grey (1k), h_plinth, h_mudfloor, h_concrete, h_tin, h_thatch, h_tiles, h_tank, h_door, h_trunk, h_soot_wall.
- Kit palette materials (shared names between the two files) include steel, alu, iron, rust, wood, wood_dark, bamboo, clay, plastic_*, cloth_*, and others.
- Inside the house file, the kit materials have no normal maps, to save file size.

## Blender add-ons
- Used: **IvyGen** (the creeper) and **Cell Fracture** (chipped coping). Both are tools only.
- Not used: Bagapie, LoopTools, Archimesh, Sapling and other add-ons. Everything else is bmesh scripting (`scripts/lib.py`).

## Compromises and things skipped
- Per-prop budget: `dung_cake_stack` is 3,184 tris, slightly over the 3k per-prop budget. Everything else is within budget (vehicles and stalls ≤ 8k, crane 4.8k).
- `cycle_rickshaw_cart` and `wall_ad_frame` were not built, to stay within time and the GLB size limit. An ad frame would only have been a decal quad.
- Both GLBs are close to the 8 MB limit before compression. Draco or meshopt plus KTX2 should more than halve them.
- AO domain differs between the files (kit: CORNER, house: POINT). There is no visual difference at these sizes.
- The thatch on the kitchen lean-to is a textured slab, not strands.
- The hand pump's handle is modelled in the rest position.

## Rebuild
```
blender -b --factory-startup -P scripts/build_kit.py      # life_kit.glb + previews
blender -b --factory-startup -P scripts/house_build.py    # ravi_house.glb + lightmaps + previews (about 100 s)
```

## Inserts (pre-rendered photographic shots)
| file | length | content |
|---|---|---|
| `inserts/kettle.mp4` | 4.5 s, 108 frames | Close-up of the dented aluminium kettle on a single LPG burner (blue flame) at a chai stall. Steam rises from the spout, backlit by the low sun. Kulhad stacks soft in the foreground; a hazy, backlit street with an e-rickshaw, handcart, shops, poles and wires in the bokeh; slow 3 % push-in. |
| `inserts/handpump.mp4` | 4.0 s, 96 frames | India Mark II pump (worn green paint) gushing in strokes into a nearly full steel bucket on bricks. Animated jet, splash droplets, ripples, plunge churn and bubbles; wet concrete apron; the yard (charpai, matka, wall) in the bokeh. The handle is above the frame. |

No people, hands or animals. Frames are kept in `inserts/kettle_frames/` and `inserts/handpump_frames/` (PNG, 1280×720), with `timing_*.json` holding per-frame render times.

**Look:** sun az 112°, el 19°, colour (1.0, 0.7, 0.46) at 5 W/m²; a gradient blue sky fill with a warm glow around the sun; a homogeneous haze volume (density 0.016 / 0.010 per metre, anisotropy 0.65). AgX view transform with the Medium High Contrast look, no tint added.

**Render:** Blender 5.2.2 Cycles on the Metal GPU (Apple M5, 8-core GPU), 1280×720, 28 samples with adaptive sampling (threshold 0.025–0.03) and OpenImageDenoise. Depth of field: kettle 50 mm f/2.8, handpump 40 mm f/2.4, 7 aperture blades. Light paths: 8 total / 3 diffuse / 4 glossy / 8 transmission / 1 volume bounce; caustics off.
- Steam: a procedural volume. Animated 4D noise inside a plume envelope that leaves the spout, bends upward and drifts, with a clear vapour gap at the mouth. Principled Volume, anisotropy 0.6.
- Water: the jet is a tube mesh rebuilt every frame along the ballistic path. Its radius follows flow continuity and pump strokes, and surface ripples travel with the water. The bucket surface is a radial mesh with rings spreading from the plunge point. Droplets and bubbles are deterministic ballistic objects.

**Encode** (`scripts/encode_inserts.sh`): ffmpeg lanczos upscale to 1920×1080, then eq contrast/saturation 1.02, a soft vignette, and fine temporal luma grain. libx264 high profile, preset slow, yuv420p, 24 fps, no audio, +faststart.

**Results:**

| shot | render | per frame | file |
|---|---|---|---|
| kettle | 30.1 min wall for 108 frames | 16.7 s average (first frame 36 s, including kernel load) | `kettle.mp4`: 2.32 MB, CRF 20, 4.50 s |
| handpump | 12.2 min wall for 96 frames | 7.6 s average | `handpump.mp4`: 2.75 MB, CRF 20, 4.00 s |

Rendering at 720p and upscaling was a deliberate trade-off for the time budget on this GPU: native 1080p Cycles measured about 0.8 s per sample. The kettle came out over the 20-minute guide because of the steam volume.
Re-render with `blender -b --factory-startup -P scripts/insert_kettle.py -- final`, likewise `insert_handpump.py`, then run `scripts/encode_inserts.sh <name> 20`.
