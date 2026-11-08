# Aangan

A collection of 3D studies of Newar architecture in the Kathmandu Valley, with an interactive browser viewer and downloadable GLB files.

## Run

Requires Node.js 20 or later. No install or build is needed.

```sh
npm start
```

Open http://localhost:3000 to browse the 3D model collection. Each model has its own shareable URL. Any static web server can also serve the `dist/` folder.

Open [The Newari home](http://localhost:3000/?model=newari-home) for the original house model. Choose [Newa Chén](http://localhost:3000/?model=newa-chen) to see Shrestha House, then use **Walk through Newa Chén** to explore its rooms.

Open [Nyatapola Temple](http://localhost:3000/?model=nyatapola) to explore the five-roof temple. The viewer can download the temple as a GLB, and a ready-to-import copy is listed below.

Drag to orbit; scroll or pinch to zoom. Use the Front and Top buttons for preset views, the rotation button for a turntable, and the sun button for evening light. The canvas supports arrow keys, + / −, and 0 to reset. Download model exports a textured GLB with standard mesh geometry and baked vertex colors.

## Project assets

`models/` contains the Blender projects, GLB exports, references, and renders. `dist/` contains the website and browser assets. Run `git lfs pull` to fetch the source models. To sync the Newa Chén walkthrough and GLB to the website, run `npm ci --prefix models/newa-chen/viewer` and then `npm run build:newari-house`.

| Model | Source | GLB export |
| --- | --- | --- |
| The Newari home | [Browser geometry](dist/model.js) | [aangan-newari-home.glb](models/newari-home/exports/aangan-newari-home.glb) |
| [Newa Chén](models/newa-chen/README.md) | [Blender project](models/newa-chen/blender/newari_heritage_house.blend) | [newari_heritage_house.glb](models/newa-chen/exports/newari_heritage_house.glb) |
| [Nyatapola Temple](models/nyatapola-temple/README.md) | [Browser geometry](dist/nyatapola.js) | [nyatapola-temple.glb](models/nyatapola-temple/exports/nyatapola-temple.glb) |
| [Kathmandu Durbar Square terrain](models/durbar-square-terrain/README.md) | [Blender project](models/durbar-square-terrain/Durbar_Square_Terrain.blend) | [Durbar_Square_Terrain.glb](models/durbar-square-terrain/exports/Durbar_Square_Terrain.glb) |

## Check

```sh
npm test
```

The original Newari home is a stylized exterior interpretation informed by [Newar architecture](https://en.wikipedia.org/wiki/Newa_architecture) and [Newar windows](https://en.wikipedia.org/wiki/Newar_window).

Three.js 0.180.0 and its MIT license are included under `dist/vendor/`. Fonts are Inter and Newsreader (SIL Open Font License). The viewer and model work without external asset requests.
