import { afterEach, expect, it, vi } from "vitest";
import { compressImage } from "./compressImage";

afterEach(() => vi.unstubAllGlobals());

const photo = (type: string, size = 1_200_001) => new File([new Uint8Array(size)], "phone.png", { type });

it("leaves audio, other formats and small images untouched", async () => {
    const decode = vi.fn();
    vi.stubGlobal("createImageBitmap", decode);
    for (const file of [photo("audio/wav"), photo("application/pdf"), photo("image/gif"), photo("image/jpeg", 1_200_000)]) {
        expect(await compressImage(file)).toBe(file);
    }
    expect(decode).not.toHaveBeenCalled();
});

it.each(["image/png", "image/jpeg", "image/webp"])("scales %s and keeps the original on encoder failure", async (type) => {
    const image = { width: 2000, height: 4000, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", async () => image);
    const toBlob = vi.fn((done, mime) => done(new Blob(["small"], { type: mime })));
    const canvas = { getContext: () => ({ drawImage: vi.fn() }), toBlob };
    vi.stubGlobal("document", { createElement: () => canvas });
    const file = photo(type);
    const result = await compressImage(file);
    expect(canvas).toMatchObject({ width: 1024, height: 2048 });
    expect(result.size).toBe(5);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), type === "image/jpeg" ? type : "image/webp", 0.85);
    if (type === "image/png") expect(result.name).toBe("phone.webp");
    toBlob.mockImplementationOnce((done) => done(null));
    expect(await compressImage(file)).toBe(file);
    expect(image.close).toHaveBeenCalledTimes(2);
});
