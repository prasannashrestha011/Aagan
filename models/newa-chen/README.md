# Newa Chén

An editable architectural reconstruction of Shrestha House in Patan, Nepal, with a Three.js walkthrough. The street elevations follow the supplied photograph. Same-building photography and a published case study inform the courtyard. The walkable interior is a conceptual layout. [Reference analysis](references/reference_analysis.md)

## Deliverables

| File | Contents |
| --- | --- |
| [Blender project](blender/newari_heritage_house.blend) | Metric geometry, packed PBR materials, eleven named collections, and nine camera presets |
| [GLB](exports/newari_heritage_house.glb) | Draco-compressed geometry, embedded maps, instanced strut pegs, and navigation metadata |
| [Reference angle](renders/reference_angle.png) | Street corner aligned to the supplied photograph |
| [Isometric](renders/isometric.png) | Elevated view of the two street elevations |
| [Roof close-up](renders/rooftop.png) | Dormer, clay pans, and hip caps |
| [Interior](renders/interior.png) | Ground-floor brickwork and stair |
| [Courtyard](renders/courtyard.png) | Return wings, inward slopes, and timber gallery |
| [Browser screenshot](renders/browser_viewer.png) | The actual GLB loaded in the viewer |

## Run the viewer

With Node.js 20 or later, run from this folder.

```sh
cd viewer
npm ci
npm start
```

Open [localhost:4173](http://127.0.0.1:4173/). The server streams the GLB directly from `exports/`. Once installed, the viewer loads its assets and Draco decoder locally.

| Mode | Controls |
| --- | --- |
| Orbit | Left-drag to orbit. Scroll or pinch to zoom. Right-drag to pan. |
| Walk | Click the canvas to capture the mouse. Use WASD to walk and Shift to move faster. Use Escape to release the mouse. The view starts at 1.6 m above street level. |
| Fly | Use WASD to fly, Space to rise, C to descend, and Shift to move faster. Fly reaches the roof and attic. |
| Keyboard look | Use the arrow keys in Walk or Fly. Drag to look when pointer lock is unavailable. |

Walk mode uses collision volumes derived from the wall openings, floors, stair treads, and guardrails. The street entrance and courtyard entry are open. Follow the first stair to the back landing, cross to the adjacent stair, then continue up to reach the second floor. Select **Bunting** to show or hide the flags and wires. **Low** quality reduces pixel density and disables real-time shadows. Phones can inspect the house in Orbit mode.

Run `npm test` from `viewer/` to check export metadata, embedded materials, entry and exit routes, stair traversal, courtyard access, and collisions.

## Work in Blender

Open the project in Blender 5.2.3. Use **Material Preview** or **Rendered** shading to see the packed textures. The camera markers on frames 1–9 switch among the reference, elevated, rooftop, interior, front, side, rear, street, and courtyard views. Toggle collection **11_Decorations** to hide the flags and wires. Brick and tile batches contain disconnected pieces. In Edit Mode, hover over a piece and press **L** to select its geometry.

From the workspace root, regenerate the assets and render the previews with the following commands. The generator shares [mesh and material helpers](../durbar-square-terrain/generate_terrain.py) with the terrain model.

```sh
blender -b -t 8 --factory-startup --python-exit-code 1 --python models/newa-chen/blender/build_house.py
blender -b -t 8 models/newa-chen/blender/newari_heritage_house.blend --python-exit-code 1 --python models/newa-chen/blender/build_house.py -- --render-only
```

Use **File → Import → glTF 2.0** to bring the GLB into Blender. Other viewers need support for the `KHR_draco_mesh_compression` extension. Three.js 0.180.0 and its official Draco decoder are included through the viewer’s locked dependency.
