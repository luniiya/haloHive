import { hash } from "./seasonModel";

const families = {
    deepseek: /deepseek/i,
    glm: /glm|zhipu/i,
    qwen: /qwen/i,
    grok: /grok|\bxai\b/i,
    meta: /\bmeta\b|llama/i,
    kimi: /kimi|moonshot/i,
    minimax: /minimax/i,
    claude: /claude/i,
    codex: /gpt|codex|(?:^|[^a-z0-9])o[134](?![a-z0-9])/i,
    gemini: /gemini/i,
};

export type WaifuFamily = keyof typeof families;
const keys = Object.keys(families) as WaifuFamily[];
export const modelFamily = (model: string) => keys.find((key) => families[key].test(model));
export const shinyFamily = (family: WaifuFamily) => family === "claude" || family === "codex" || family === "gemini";

export function waifuFamily(look: string, id: string): WaifuFamily | undefined {
    const family = modelFamily(look);
    if (!family || !shinyFamily(family)) return family;
    return hash(`mythic:${id}`) % 100 === 0 ? family : undefined;
}

export function isMythicWaifu(look: string, id: string): boolean {
    const family = waifuFamily(look, id);
    return !!family && shinyFamily(family);
}
