// Screenshots of the test room: `node shot.cjs <url> <outDir>`.
const { chromium } = require("playwright");

const [base, out] = process.argv.slice(2);
// the sky and the season follow the clock: pick time zones where it is noon, and where it is night
const zoneAt = (hour) => {
    let offset = (hour - new Date().getUTCHours() + 24) % 24;
    if (offset > 12) offset -= 24;
    return offset === 0 ? "UTC" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
};
const SHOTS = [];
for (const style of ["pastel", "pixel-agents"])
    for (const [name, hour, colorScheme] of [["day", 13, "light"], ["night", 23, "dark"]])
        for (const event of ["none", "xmas", "halloween"]) SHOTS.push({ file: `${style}-${name}-${event}`, query: `style=${style}&event=${event}`, hour, colorScheme, width: 1600, height: 1000 });
SHOTS.push({ file: "pastel-day-accessories", query: "style=pastel&event=none&accessory=all", hour: 13, colorScheme: "light", width: 1600, height: 1000 });
SHOTS.push({ file: "phone-night-newyear", query: "style=pastel&event=newyear", hour: 23, colorScheme: "dark", width: 390, height: 780 });

(async () => {
    const browser = await chromium.launch();
    const errors = new Set();
    for (const shot of SHOTS) {
        const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height }, colorScheme: shot.colorScheme, timezoneId: zoneAt(shot.hour) });
        page.on("pageerror", (e) => errors.add(e.message));
        page.on("console", (m) => m.type() === "error" && errors.add(m.text()));
        await page.goto(`${base}?${shot.query}`);
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${out}/${shot.file}.png`, timeout: 60000 });
        await page.close();
    }
    await browser.close();
    console.log(errors.size ? `ERRORS:\n${[...errors].join("\n")}` : `${SHOTS.length} screenshots, no errors`);
    process.exit(errors.size ? 1 : 0);
})();
