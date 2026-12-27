/** Keep the original whenever the browser cannot decode or produce a smaller image. */
export async function compressImage(file: File): Promise<File> {
    if (file.size <= 1_200_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
    try {
        const bitmap = await createImageBitmap(file);
        try {
            const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const ctx = canvas.getContext("2d");
            if (!ctx) return file;
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const type = file.type === "image/jpeg" ? file.type : "image/webp";
            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
            if (!blob || blob.type !== type || !blob.size || blob.size >= file.size) return file;
            const name = type === file.type ? file.name : file.name.replace(/\.[^.]*$/, "") + ".webp";
            return new File([blob], name, { type, lastModified: file.lastModified });
        } finally {
            bitmap.close();
        }
    } catch {
        return file;
    }
}
