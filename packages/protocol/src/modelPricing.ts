// Standard text prices in USD per million tokens, reviewed 2026-12-28.
// https://platform.claude.com/docs/en/about-claude/pricing
// https://developers.openai.com/api/docs/pricing
// https://ai.google.dev/gemini-api/docs/pricing
// https://api-docs.deepseek.com/quick_start/pricing
// Use short-lived writes when available. Excludes tools, storage and service tier premiums.
type Rate = [input: number, output: number, cacheRead: number, cacheWrite?: number];
const rates: Record<string, Rate> = {
    'claude-opus-5-6': [4, 20, .2, 5],
    'claude-opus-5-5': [4, 20, .2, 5],
    'claude-opus-5': [5, 25, .5, 6.25],
    'claude-opus-4-8': [5, 25, .5, 6.25],
    'claude-opus-4-7': [5, 25, .5, 6.25],
    'claude-opus-4-6': [5, 25, .5, 6.25],
    'claude-opus-4-5': [5, 25, .5, 6.25],
    'claude-opus-4-1': [15, 75, 1.5, 18.75],
    'claude-opus-4': [15, 75, 1.5, 18.75],
    'claude-sonnet-5-6': [2, 10, .1, 2.5],
    'claude-sonnet-5-5': [2, 10, .1, 2.5],
    'claude-sonnet-5': [2, 10, .2, 2.5],
    'claude-sonnet-4-6': [3, 15, .3, 3.75],
    'claude-sonnet-4-5': [3, 15, .3, 3.75],
    'claude-sonnet-4': [3, 15, .3, 3.75],
    'claude-3-5-sonnet': [3, 15, .3, 3.75],
    'claude-haiku-5-5': [.1, .5, .01, .125],
    'claude-haiku-4-5': [1, 5, .1, 1.25],
    'claude-3-5-haiku': [.8, 4, .08, 1],
    'claude-3-haiku': [.25, 1.25, .03, .3],
    'gpt-6.3-astra': [8, 40, .4, 10],
    'gpt-6.2-sol': [2, 10, .1, 2.5],
    'gpt-oss-120b': [.15, .6, .075],
    'gpt-oss-20b': [.05, .2, .025],
    'gpt-6.1-terra': [1, 5, .05, 1.25],
    'gpt-6-luna': [.1, .5, .01, .125],
    'gpt-5.5-pro': [30, 180, 30],
    'gpt-5.5': [5, 30, .5],
    'gpt-5.4-mini': [.75, 4.5, .075],
    'gpt-5.4-nano': [.2, 1.25, .02],
    'gpt-5.4-pro': [30, 180, 30],
    'gpt-5.4': [2.5, 15, .25],
    'gpt-5.3-codex': [1.75, 14, .175],
    'gpt-5.2-codex': [1.75, 14, .175],
    'gpt-5.2-pro': [21, 168, 21],
    'gpt-5.2': [1.75, 14, .175],
    'gpt-5.1-codex-mini': [.25, 2, .025],
    'gpt-5.1-codex-max': [1.25, 10, .125],
    'gpt-5.1-codex': [1.25, 10, .125],
    'gpt-5.1': [1.25, 10, .125],
    'gpt-5-codex': [1.25, 10, .125],
    'gpt-5-mini': [.25, 2, .025],
    'gpt-5-nano': [.05, .4, .005],
    'gpt-5-pro': [15, 120, 15],
    'gpt-5': [1.25, 10, .125],
    'gpt-4.1-mini': [.4, 1.6, .1],
    'gpt-4.1-nano': [.1, .4, .025],
    'gpt-4.1': [2, 8, .5],
    'o3-mini': [1.1, 4.4, .55],
    'o3-pro': [20, 80, 20],
    'o3': [2, 8, .5],
    'o4-mini': [1.1, 4.4, .275],
    'codex-mini-latest': [1.5, 6, .375],
    'gemini-4-argon': [1, 5, .05],
    'gemini-4-neon': [3, 15, .15],
    'gemini-3.1-pro': [2, 12, .2],
    'gemini-3-pro': [2, 12, .2],
    'gemini-3.1-flash-lite': [.25, 1.5, .025],
    'gemini-3-flash': [.5, 3, .05],
    'gemini-2.5-pro': [1.25, 10, .125],
    'gemini-2.5-flash-lite': [.1, .4, .01],
    'gemini-2.5-flash': [.3, 2.5, .03],
    'deepseek-flash': [.15, .6, .003],
    'deepseek-v4.1-flash': [.15, .6, .003],
    'deepseek-v4-pro': [.66, 1.98, .022],
    'deepseek-v4-flash': [.14, .28, .0028],
    'deepseek-v3': [.27, 1.1, .07],
    'deepseek-r1': [.55, 2.19, .14],
};
const families: Record<string, string> = {
    'claude-opus': 'claude-opus-5-6', 'claude-sonnet': 'claude-sonnet-4-6',
    'claude-haiku': 'claude-haiku-4-5', 'codex': 'gpt-5-codex', 'o4': 'o4-mini',
    'gpt-6.1-sol': 'gpt-6.2-sol', 'gpt-6-sol': 'gpt-6.2-sol',
    'gpt-6.2-astra': 'gpt-6.3-astra', 'gpt-6-astra': 'gpt-6.3-astra',
    'gemini-4-carbon': 'gemini-4-neon', 'gemini-4-hydrogen': 'gemini-4-neon',
    'gemini-3': 'gemini-3-pro', 'gemini-2.5': 'gemini-2.5-pro', 'deepseek-v4': 'deepseek-v4-pro',
};
const prefixes = [...Object.keys(rates), ...Object.keys(families)].sort((a, b) => b.length - a.length);

export function modelPricing(model: string, prompt = 0, date?: Date) {
    const slug = model.toLowerCase().split('/').pop()!;
    if (slug.endsWith('-free')) return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, estimated: false };
    let name = slug.replace(/^gpt-oss:(20b|120b)\b/, 'gpt-oss-$1').split(':')[0].replace(/-\d{4}-?\d{2}-?\d{2}$/, '');
    if (name.startsWith('claude-')) name = name.replaceAll('.', '-');
    const prefix = prefixes.find(p => name === p || name.startsWith(p + '-') || name.startsWith(p + '.'));
    if (!prefix) return null;
    const id = families[prefix] ?? prefix;
    let [input, output, cacheRead, cacheWrite = input] = rates[id];
    let estimated = id !== name;
    if (id === 'claude-haiku-5-5' && prompt > 100000) {
        [input, output, cacheRead, cacheWrite] = [.5, 2.5, .05, .625];
    }
    if (prompt > 272000 && /^gpt-(6|5\.[45](-pro)?$)/.test(id)) {
        input *= 2;
        output *= 1.5;
        cacheRead *= 2;
        cacheWrite *= 2;
    }
    if (prompt > 200000 && id.startsWith('gemini-') && id.endsWith('-pro')) {
        input *= 2;
        cacheRead *= 2;
        output *= 1.5;
        cacheWrite = input;
    }
    if (['deepseek-v4.1-flash', 'deepseek-flash', 'deepseek-v4-pro'].includes(id)) {
        estimated = true; // UTC schedule excludes Chinese public holidays, which reports don't identify.
        const h = date?.getUTCHours() ?? 0;
        if (date && date.getUTCDay() % 6 && ((h >= 1 && h < 4) || (h >= 6 && h < 10))) {
            input *= 2;
            output *= 2;
            cacheRead *= 2;
            cacheWrite *= 2;
        }
    }
    return { input, output, cacheRead, cacheWrite, estimated };
}

export function priceUsage(model: string, tokens: {
    inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; totalTokens?: number;
}, date?: Date) {
    const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens } = tokens;
    const prompt = inputTokens + cacheReadTokens + cacheWriteTokens;
    const rate = modelPricing(model, prompt, date);
    // A total alone cannot be split across rates, except when all tokens are free.
    if (!rate || (rate.input > 0 && tokens.totalTokens && !prompt && !outputTokens)) return { apiEquivalentUsd: 0, cacheSavingsUsd: 0, estimated: true, unpriced: true };
    const cached = cacheReadTokens * rate.cacheRead + cacheWriteTokens * rate.cacheWrite;
    return {
        apiEquivalentUsd: (inputTokens * rate.input + cached + outputTokens * rate.output) / 1e6,
        cacheSavingsUsd: ((cacheReadTokens + cacheWriteTokens) * rate.input - cached) / 1e6,
        estimated: rate.estimated,
        unpriced: false,
    };
}

const fallback = new Map([
    ['claude', 'claude-sonnet-4-6'], ['codex', 'gpt-5-codex'],
    ['gemini', 'gemini-2.5-pro'], ['agy', 'gemini-2.5-pro'],
]);

export function priceHistory(model: string, agent: string, tokens: {
    input: number; output: number; cacheRead: number; cacheWrite: number; total?: number;
}, date: Date) {
    const pricedAs = model === 'unknown' ? fallback.get(agent) ?? model : model;
    return {
        pricedAs,
        ...priceUsage(pricedAs, {
            inputTokens: tokens.input, outputTokens: tokens.output,
            cacheReadTokens: tokens.cacheRead, cacheWriteTokens: tokens.cacheWrite, totalTokens: tokens.total,
        }, date),
    };
}
