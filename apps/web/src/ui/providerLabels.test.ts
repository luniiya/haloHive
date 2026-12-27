import { describe, expect, it } from "vitest";

import { PROVIDER_SECTIONS } from "@/sessions/providerSettingsModel";
import { FIELD_COPY, optionLabel, SECTION_TITLE } from "./providerLabels";

describe("provider copy", () => {
    it("has a label for every field and a title for every section", () => {
        for (const sections of Object.values(PROVIDER_SECTIONS)) {
            for (const sec of sections) {
                expect(SECTION_TITLE[sec.id], sec.id).toBeTruthy();
                for (const f of sec.fields) expect(FIELD_COPY[f.key], f.key).toBeTruthy();
            }
        }
    });

    it("translates plain choices and keeps product names", () => {
        expect(optionLabel("ask_every_time")).toBe("Ask every time");
        expect(optionLabel("tmux")).toBe("tmux");
        expect(optionLabel("acp")).toBe("ACP");
    });
});
