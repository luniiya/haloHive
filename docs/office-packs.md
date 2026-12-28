# Office packs

An office pack gives the Hive its look: room colors, furniture art, the backdrop and, if you like, a floor plan. Pastel and Pixel Agents are packs too, and any number can be installed next to them.

There are two ways to make one:

- **A JSON file** you import in the app. No code and no build.
- **A TypeScript module** in this repo, for art drawn by code. It ships with the app.

A pack only needs an `id` and a `name`. Whatever you leave out comes from its `base` pack.

## Make one in five minutes

1. Save this as `nebula.json`:

```json
{
    "kind": "halohive-office-pack",
    "format": 1,
    "id": "nebula",
    "name": "Nebula",
    "description": "A quiet station among the stars",
    "version": "1.0.0",
    "previewColor": "#7c5cff",
    "palette": {
        "wall": "#cfd3f2",
        "wallCap": "#8b8fd0",
        "trim": "#7c5cff",
        "floor": "#b9bde0",
        "lounge": "#d5c4f0",
        "kitchenTile": "#8fa3c8"
    },
    "nightPalette": {
        "wall": "#3a3a6b",
        "floor": "#2b2b52",
        "lighting": "#5a3cff1f"
    },
    "backdrop": {
        "colors": ["#1b1440", "#4a2a7a", "#b0568f"],
        "nightColors": ["#05040f", "#140f33", "#3a1d5c"],
        "stars": "#ffffff"
    },
    "ground": "none",
    "catalogExtensions": [
        {
            "id": "crystal",
            "name": "Crystal",
            "like": "plant",
            "sprite": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAASBAMAAACgFUNZAAAAFVBMVEUAAAAqGFDW//pe6tQmoKp8ZL5UQIz1HZp4AAAAAXRSTlMAQObYZgAAAF1JREFUeNpdi7ENgDAMBO0NgpHoQyYAZwELrwA9DfuPwDsECXHNn+Qz0QdOXSS/srRJPGvcOHPpIqqGnkuIPFKt/MStIpdVfTO8japeITw00OzBAbkaiKfYk3qU6AafqRCXoLoUZQAAAABJRU5ErkJggg=="
        }
    ]
}
```

2. In the app, open **Settings → The Hive → Office packs → Import / manage** and import the file. You can also get there from the office editor, under **Office style**.
3. Change something and import it again. A pack with the same `id` replaces the earlier import.

To start from an office you already like, use **Export this office as a pack** in the same dialog. The file holds its colors and your current floor plan. Desk projects are left out, because they name a machine and a folder.

If a file has mistakes, the dialog lists each one with the field it is in, and nothing is imported.

### Where imported packs live

Imported packs are stored in the browser you imported them in. Your account remembers which office you picked, but another browser, or a visitor to your public Hive, sees the default office unless the pack is installed there too. Your choice is kept, so the office comes back once you import the pack. To give everyone a pack, add it as a module.

## Fields

| Field | What it does |
| --- | --- |
| `kind`, `format` | Always `"halohive-office-pack"` and `1`. JSON files only. |
| `id` | Lowercase letters, digits and dashes, up to 48. It is saved in people's settings, so don't change it later. |
| `name` | Shown in the picker. |
| `description`, `author`, `version` | Shown in the list of imported packs. |
| `previewColor` | The swatch in that list, `#rrggbb`. |
| `base` | Id of the pack to build on. Default: `pastel`. |
| `palette` | Colors by day. See below. |
| `nightPalette` | Colors after dark. |
| `supportsDayNight` | `false` keeps the office in its day look in dark mode. |
| `sprites` | Your own art for single tiles, furniture, chairs or agents. |
| `catalogExtensions` | Extra furniture only this pack has. |
| `defaultLayout` | The floor plan for people who never edited theirs, and what **Reset** goes back to. |
| `backdrop` | Replaces the sky. |
| `ground` | What the room stands on: `tower`, `cloud` or `none`. |

### Colors

Room colors re-ink the base pack's textures, so wood grain, checks and outlines stay visible: `wall`, `wallCap`, `trim` (baseboard), `floor`, `lounge`, `kitchenTile` and `kitchenTileAlt` (every other kitchen tile).

- `lighting` is a wash over the whole room. It may carry its strength: `#rrggbbaa`.
- `backdrop` is a single flat color instead of the sky.
- `ink`, `bubble`, `bubbleEdge`, `alert` and `alertInk` color the speech bubbles.

You don't have to pick night colors. Room colors missing from `nightPalette` are your day colors under moonlight. Bubble colors and `lighting` carry over as they are.

### Backdrop

`colors` (1 to 8) blend from top to bottom. `nightColors` are used in dark mode; without them the day colors are dimmed. `stars` and `grid` each take a color and draw on top.

A dark grid: `{ "colors": ["#0b0f1a"], "grid": "#1d2740" }`.

### Sprites

`sprites` maps a key to a PNG or WebP data URL. One image pixel is one art pixel, and a tile is 16×16. Images can be up to 256×256, and a pack file up to 2 MB.

| Key | Replaces |
| --- | --- |
| `tile:work`, `tile:lounge`, `tile:kitchen` | A floor tile, 16×16 |
| `tile:wall`, `tile:glass` | The face of a wall, 16×32 |
| `item:<kind>` | A piece of furniture, for example `item:sofa` |
| `item:<kind>@<turn>` | The same, facing one way: `item:sofa@1` |
| `chair:<kind>` | A chair, 24 wide |
| `character:<agent>` | An agent, for example `character:claude` |
| `character:<agent>@<pose>` | One pose: `idle`, `work`, `sleep` or `walk` |

An OpenCode agent (or one without a mascot of its own) looks like the model it runs: `character:deepseek`, `character:claude`, `character:codex` or `character:gemini`. A pack without art for that model draws the agent's own, such as `character:opencode`. DeepSeek models look like `character:deepseek` in every agent.

Furniture stands on the bottom left of its tiles, and may be taller than they are. Agents stand on the bottom center. The furniture kinds and their sizes are in [`officeModel.ts`](../apps/web/src/office/officeModel.ts) (`FOOTPRINT`).

**Never draw a chair into a desk.** `item:<desk kind>` (and any extra piece that is `like` a desk) is the desk alone, with the seat behind it left empty. The chair is its own sprite, put behind the desk from what is picked under **Chair** in the desk's panel. A desk with a chair in its art would show two chairs, and still show one with **None** picked. This goes for every desk, `ceo_desk` included: it only *starts* with the Executive chair.

Draw for daylight: images are dimmed for you at night. An image that can't be drawn falls back to the base pack's.

To turn an image into a data URL: `echo "data:image/png;base64,$(base64 < sofa.png | tr -d '\n')"`

### Extra furniture

Each entry of `catalogExtensions` is a new piece with its own art. It takes its size, seats and behavior from the built-in kind it is `like`. The editor lists them under **Pack extras**. When someone switches to another office, the piece turns into its built-in kind and comes back with the pack.

## Add a pack as a module

Drop a file into [`apps/web/src/office/packs/offices/`](../apps/web/src/office/packs/offices). Its default export is registered by being there; no list to edit.

```ts
// apps/web/src/office/packs/offices/midnight.ts
import { Painter } from "../../paint";
import type { OfficePack } from "../types";

const midnight: OfficePack = {
    id: "midnight",
    name: "Midnight",
    base: "pixel-agents",
    previewColor: "#1b2340",
    palette: { wall: "#4a5580", floor: "#39406a", trim: "#f2c14e" },
    // sprites can be code: return null to keep the base pack's
    sprites: {
        "tile:lounge": ({ scheme }) => new Painter(16, 16).rect(0, 0, 16, 16, scheme === "dark" ? "#1b2340" : "#5b6699").rect(0, 0, 8, 8, "#ffffff14").done(),
    },
    // art pixels, painted on every frame
    backdrop: (g, { w, h, dark }) => {
        g.fillStyle = dark ? "#05070f" : "#22305c";
        g.fillRect(0, 0, w, h);
    },
};
export default midnight;
```

The chair rule holds for code too: a kit's `item()` returns the bare desk and puts the picked chair in the sprite's `back` layer. With `chair: null` there is no `back`.

Modules can do everything a file can, plus sprites, backdrops and grounds drawn by code, a whole set of art (`kit`), fonts (`tokens`) and a living sky (`scene`). [`types.ts`](../apps/web/src/office/packs/types.ts) documents every field, and [`pixelAgents.ts`](../apps/web/src/office/packs/offices/pixelAgents.ts) is a full example.

### Register while the app runs

```ts
import { getOfficePack, listOfficePacks, registerOfficePack, subscribeOfficePacks, unregisterOfficePack } from "@/office/packs";

const remove = registerOfficePack({ id: "mint", name: "Mint", palette: { floor: "#c8f2dc" } });
const stop = subscribeOfficePacks(() => console.log(listOfficePacks().map((p) => p.id)));

getOfficePack("mint"); // the pack, or undefined
remove(); // or unregisterOfficePack("mint")
stop();
```

Registering an id twice throws, unless you pass `{ replace: true }`. The default office can't be replaced or removed, since the others build on it.
