# Kathmandu Durbar Square terrain

A metre-scale study of the southern Hanuman Dhoka precinct, spanning the Maru court, palace approach, and Basantapur dabali. Open [Durbar_Square_Terrain.blend](Durbar_Square_Terrain.blend) to edit the terrain or import [Durbar_Square_Terrain.glb](exports/Durbar_Square_Terrain.glb) in a glTF viewer. The preview cameras are saved at frames 1–3. The scene includes its materials and lighting, so it is ready to render on opening.

| Preview | What it shows |
| --- | --- |
| [Aerial](renders/aerial.png) | Monument footprints, open courts, and connections |
| [Eye level](renders/eye_level.png) | The approach between the Trailokya Mohan and Maju Dega plinths |
| [Paving close-up](renders/paving_close_up.png) | Weathered clay, recessed joints, settling, and replacement bricks |

### References and site choice

The brief gave priority to Kathmandu and listed an empty Image A entry. Kathmandu was used because the available records document the layout and the relationship between the brick and stone walking surfaces, tiered monuments, and dabali. Patan’s conservation photographs show comparable brick matting and stone around its monuments. Bhaktapur’s field photographs and excavations likewise show brick paving and successive ground levels. These shared details do not identify a location on their own. [UNESCO monument-zone maps](https://whc.unesco.org/en/list/121/maps/), [Patan conservation photographs](https://whc.unesco.org/document/158654), [Cambridge field photographs of Bhaktapur](https://museums.cam.ac.uk/story/continuity-and-change-in-the-durbar-square-at-bhaktapur-nepal/), [Durham University fieldwork](https://stories.durham.ac.uk/resilience-2/).

- **Layout.** The open rectangular Basantapur dabali extends southeast of the monument cluster. The mapped centres establish the relationship of Maju Dega, Trailokya Mohan, Kasthamandap, Kumari Ghar, and Gaddi Baithak. The older and newer photos show how the ground and temple bases frame open routes through the site. [Basantapur courtyard study](https://pure.qub.ac.uk/files/392889121/3446_3_art_file_43485_rmcpj8_2.pdf), [mapped monument locations](https://mapcarta.com/W1414593331), [Basantapur photo series](https://theannapurnaexpress.com/story/53777/).
- **Paving and colour.** The Basantapur market photo shows a broad, warm brown brick surface. The public-space study describes both stone and brick paving around the square. The clay in the model ranges from muted terracotta to dusty tan. The stone flags and thresholds use gray-brown tones. The published images guided the palette and material changes. [Basantapur market photograph](https://kathmandupost.com/opinion/2015/01/26/cities-without-addresses), [*Talking Spaces*, pp. 215–216](https://soscbaha.org/wp-content/uploads/2024/06/talking-spaces-a-collection-of-research-articles-on-public-open-spaces-of-the-kathmandu-valley.pdf).
- **Plinths and access.** The model uses Maju Dega’s surveyed 24.90 × 24.95 m base and 7.44 m plinth height, its nine tiers and east stair, Trailokya Mohan’s five tiers and west approach, and the 18.73 m square Kasthamandap base. Brick faces, stone curbs, column seats, and low doorway thresholds give the surrounding surfaces a sense of scale. [Korn’s Maju Dega survey, pp. 80–83](https://pahar.in/pahar/Books%20and%20Articles/Nepal/1976%20Traditional%20Architecture%20of%20Kathmandu%20Valley%20by%20Korn%20s.pdf), [Department of Archaeology and ICOMOS Nepal inventory](https://icomosnepal.org.np/storage/download/2025/03/251-hanuman-dhoka-inventory-report-full.pdf), [Kasthamandap reconstruction study](https://www.researchgate.net/publication/379925031_Structural_Features_of_the_Kasthamandap_and_its_Post-Earthquake_Reconstruction).

### Scale and modeling

| Feature | Value or approach |
| --- | --- |
| Scene coordinates | Metres. +X east, +Y north. Local origin at Trailokya Mohan (27.70396° N, 85.30628° E) |
| Extents | About 192 × 96 m at the widest points. Basantapur’s brick court is 90 × 27 m based on the published study |
| Brick pitch | 246 × 124 mm including 4–8 mm joints. Staggered courses turn between the Maru and Basantapur paving fields |
| Stone flags | 640 × 340 mm nominal pitch with offset joints |
| Ground grade | Approximate 0.27% overall fall with low-amplitude undulation, a shallow palace-side runnel, and local settling |
| Typical access stair riser | About 180 mm at the main plinths, with shallower risers at palace and courtyard thresholds |

The generator establishes the graded sub-base and footprint exclusions, lays individual pavers in spatial batches, and builds the monument bases and thresholds. The batches keep the Outliner manageable. In Edit Mode, hover over a brick and press **L** to select its connected mesh. The focal areas have beveled or chipped brick edges, millimetre-scale tilts, uneven gaps, darker joints, and lighter repair patches. Spatial vertex tints describe foot traffic and dust. Packed colour, normal and roughness maps add surface detail in Blender and in the GLB.

The scene uses surveyed dimensions where listed and map-based landmark centres. The site outline, exact masonry bond and brick dimensions, repair patch locations, grades, drain profile, subsidiary footprint dimensions, and wall openings are inferred. Building context stops at plinths, low walls, and entrances. The study is suitable as a terrain and camera setup for architectural visualization.

### Regenerate or import

Run with Blender 5.2 from the project root. The script uses Blender’s bundled Python and NumPy.

```sh
blender -b -t 8 --factory-startup --python-exit-code 1 --python models/durbar-square-terrain/generate_terrain.py
```

The script writes the Blender file beside the generator, the GLB to `exports/`, and the previews to `renders/`. To write the Blender file and GLB directly to another folder, append `-- --output-dir /path/to/output`. Add `-- --skip-renders` to skip the previews. Open the Blender file and use frames **1**, **2**, and **3** to choose the corresponding preview camera. Use Material Preview or Rendered shading to inspect the surface maps.

The GLB is a full-detail export with Draco-compressed geometry and embedded PBR maps. It can be imported into Blender via **File → Import → glTF 2.0**. In Three.js, configure `GLTFLoader.setDRACOLoader()` with a decoder path before loading the asset. [Three.js GLTFLoader documentation](https://threejs.org/docs/#GLTFLoader), [DRACOLoader documentation](https://threejs.org/docs/#DRACOLoader).
