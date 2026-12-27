import { loadPixelAgentsKit, PIXEL_AGENTS_TOKENS } from "../../styles/pixelAgents";
import { TOWER_SCENE } from "../scenes";
import type { OfficePack } from "../types";

/** The look of pixel-agents, at the top of a skyscraper. */
const pixelAgents: OfficePack = {
    id: "pixel-agents",
    name: "Pixel Agents",
    nameKey: "officeStylePixelAgents",
    aliases: ["pixelAgents"],
    author: "haloHive",
    previewColor: "#c6925e",
    kit: loadPixelAgentsKit,
    tokens: PIXEL_AGENTS_TOKENS,
    scene: TOWER_SCENE,
    // the average colors of its art, by day and by night
    palette: { wall: "#a6b4c6", wallCap: "#7f91a9", trim: "#8e9caf", floor: "#c89b6e", lounge: "#9dbbaa", kitchenTile: "#5f697d", kitchenTileAlt: "#656f83" },
    nightPalette: { wall: "#28374b", wallCap: "#131a24", trim: "#1e2938", floor: "#704527", lounge: "#2f4a45", kitchenTile: "#333a4b", kitchenTileAlt: "#373e4f" },
};
export default pixelAgents;
