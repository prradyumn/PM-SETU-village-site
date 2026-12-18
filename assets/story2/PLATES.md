# V2 story: image briefs

Each plate is a photographic still, 1600 × 900 WebP (16:9), with a 640 × 360 depth map `<name>_depth.webp`
(near = white, Depth Anything V2 Small, as for V1). The film draws them in plates2.js; until a file exists its plate shows
a labelled placeholder card. Originals go in source/story2/plates/, and each is recorded in CREDITS.txt.

House style, shared with V1:
- Natural warm winter morning in rural Bihar, Panchayat-style realism. Never pink or magenta.
- Real places, worn and lived-in, practical kit. No holograms or glowing UI.
- People appear only in these stills. Faces show only in a reflection (glass, a window) or on a screen, or people are seen
  from behind or the side. No one looks into the lens.
- No real brands, logos, readable text, phone numbers or real institutions. Leave blank areas where lettering will go:
  the film draws it.
- Ravi's sister: about 17, slim, dark hair in a single plait, a simple salwar kameez with a cardigan (winter), a school-style
  backpack. Keep her consistent with source/life/ravi/ravi_reference_sheet.png (same family features).

| Plate | Image | What it shows | Notes for the film |
|---|---|---|---|
| window_before | window_before.webp | Pre-dawn blue. Her face as a faint reflection in an old wooden-framed window pane at home. Through the glass: the empty village road and fields in mist, the far-off ITI building small in the haze. | Face only in the glass. Slow push. |
| bus_window | bus_window.webp | Morning, inside a plain village bus. Her face reflected in the side window, a backpack strap on her shoulder. Mustard and wheat fields streak past outside with soft motion blur. Other girls blurred in the seats behind. | Glints sweep across the glass in code. |
| hub_monitor | hub_monitor.webp | A real ITI classroom-workshop. Sharp in the foreground: a small field monitor on a tripod camera, showing the instructor explaining a CNC part at a whiteboard. The instructor stands in the background, out of focus. Practical kit: tripod, webcam-style PTZ camera, lapel mic. | The film adds a red LIVE dot. Its centre region is reused inside the spoke TV. |
| spoke_class | spoke_class.webp | A smaller, older ITI classroom in another village. Eight to ten trainees, men and women, seen from behind at their benches, facing a wall-mounted TV. The TV's screen is plain and evenly lit (mid grey). Ceiling fan, green chalkboard edge, afternoon window light. | The film puts the hub picture into the TV. Set the TV rectangle in plates2.js (`PLATES.spoke_class.tv`) after looking at the image. |
| spoke_lathe | spoke_lathe.webp | A trainee at a lathe in the spoke ITI, seen from behind and the side with the face turned away, wearing safety glasses, measuring a part with vernier calipers. The wall TV with the instructor is softly out of focus behind. | |
| sensor | sensor.webp | Macro close-up: a small grey clamp-on sensor box (a current clamp plus a vibration puck) cable-tied to a CNC lathe's guard. One small green status LED, a thin cable running off. Coolant sheen, shallow focus. | To be replaced by a Blender Cycles insert. The LED blink is drawn in code (`PLATES.sensor.led`). |
| dashboard | (none needed) | Drawn entirely in code (dashboard.js) as a TV on the lab wall. An optional `lab_wall.webp` backdrop: a plastered lab wall, a cable trunking run, a safety sign with no text. | |
| map_board | (none needed) | Drawn in code: a printed district map pinned to cork, the hub's pin in red, four spokes in blue, red thread pulled to each. Optional `cork.webp`. | |
| factory_gate | factory_gate.webp | Late afternoon at a plain factory gate with no brand and no readable signs. Workers in blue and grey uniforms, men and women, walking in, seen from behind and the side. Bicycles and two-wheelers; a bus unloading. Dust, low sun. | |
| school_gate | school_gate.webp | A village school gate at 1:30 pm. Children in uniform streaming out, seen from behind and the side, with no faces to camera. On the right, a whitewashed boundary wall with a large plain painted panel left blank. | The film letters the panel "दसवीं के बाद आईटीआई" (`PLATES.school_gate.panel`). |

3D (Blender, procedural, original), in assets/story2/models/:
- `bus.glb`: a plain village passenger bus, about 10.2 × 2.46 × 3.05 m. Cream body, a painted lower band, no brand, no
  number plate text. Door on the left (kerb) side. Origin at road level, +Z forward (glTF). Wheels named `wheel*`, lamp
  materials named `lamp_head` and `lamp_tail`. Meshopt compressed, under 8 MB. Until it exists, world2.js builds a stand-in.
- Later: the bus shelter, the classroom camera, the sensor, and the wall TV for the lab.
