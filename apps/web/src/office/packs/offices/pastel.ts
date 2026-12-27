import { loadPastelKit, PASTEL_TOKENS } from "../../styles/pastel";
import { GARDEN_SCENE } from "../scenes";
import type { RootPack } from "../types";

/** The default office: candy colors and gingham floors, floating on a cloud. */
const pastel: RootPack = {
    id: "pastel",
    name: "Pastel",
    nameKey: "officeStylePastel",
    author: "haloHive",
    previewColor: "#ff9ec7",
    kit: loadPastelKit,
    tokens: PASTEL_TOKENS,
    scene: GARDEN_SCENE,
    // the average colors of its art, by day and by night
    palette: { wall: "#f5e9fc", wallCap: "#cfbcfa", trim: "#faa9cf", floor: "#ffe7f2", lounge: "#f4f0ff", kitchenTile: "#a6a0cf", kitchenTileAlt: "#a6a0cf" },
    nightPalette: { wall: "#8a69c0", wallCap: "#6245bd", trim: "#8f3883", floor: "#9667b0", lounge: "#8870c4", kitchenTile: "#403283", kitchenTileAlt: "#403283" },
};
export default pastel;
