import { describe, expect, it } from "vitest";

import { en } from "./en";
import { dictionaries, pickLocale } from "./index";

describe("pickLocale", () => {
    it("matches the base language and falls back to English", () => {
        expect(pickLocale(["fr-CA", "en"])).toBe("fr");
        expect(pickLocale(["nl", "de-AT"])).toBe("de");
        expect(pickLocale(["nl"])).toBe("en");
        expect(pickLocale([])).toBe("en");
    });

    it("splits Chinese into simplified and traditional", () => {
        expect(pickLocale(["zh-CN"])).toBe("zh-Hans");
        expect(pickLocale(["zh-TW"])).toBe("zh-Hant");
        expect(pickLocale(["zh-Hant-HK"])).toBe("zh-Hant");
    });
});

describe("dictionaries", () => {
    it("fill every key in every locale", () => {
        for (const [name, dict] of Object.entries(dictionaries)) {
            for (const key of Object.keys(en)) {
                expect(dict[key as keyof typeof en], `${name}.${key}`).toBeTruthy();
            }
        }
    });
});
