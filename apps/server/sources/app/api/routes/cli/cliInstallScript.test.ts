import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { buildCliInstallScript, resolveCliPackagePath, resolveInstallServerUrl } from "./cliInstallScript";

describe("buildCliInstallScript", () => {
    it("downloads from this server and points the next step at it", () => {
        const script = buildCliInstallScript("http://192.0.2.22:3005/");
        expect(script).toContain("SERVER_URL='http://192.0.2.22:3005'");
        expect(script).toContain('"$SERVER_URL/v1/cli/package.tgz"');
        expect(script).toContain("--allow-scripts=@halohive/cli,node-pty,");
        expect(script).not.toContain("sharp");
        expect(script).toContain("npm_config_onnxruntime_node_install_cuda=skip npm install");
        expect(script).toContain('ln -sf "$PREFIX/bin/hh" "$BIN_DIR/hh"');
        expect(script).toContain('> "$PREFIX/installed.sha256"');
        expect(script).toContain('"$BIN_DIR/hh" completion fish > "$FISH_DIR/hh.fish"');
        expect(script).toContain('Next: hh setup --relay \\"$SERVER_URL\\"');
    });

    it("is valid sh", () => {
        const file = join(mkdtempSync(join(tmpdir(), "hh-install-")), "install.sh");
        writeFileSync(file, buildCliInstallScript("https://hive.example.com"));
        expect(spawnSync("sh", ["-n", file]).status).toBe(0);
    });

    it("refuses URLs that could break out of the quoted string", () => {
        expect(() => buildCliInstallScript("http://evil.test/'$(rm -rf ~)'")).toThrow();
        expect(() => buildCliInstallScript("ftp://hive.test")).toThrow();
    });
});

describe("resolveInstallServerUrl", () => {
    it("prefers the configured public URL, else the request origin", () => {
        expect(resolveInstallServerUrl({ HALOHIVE_PUBLIC_SERVER_URL: "https://hive.example.com/" }, { host: "10.0.0.1:3005" }))
            .toBe("https://hive.example.com");
        expect(resolveInstallServerUrl({}, { protocol: "http", host: "192.0.2.22:3005" })).toBe("http://192.0.2.22:3005");
        expect(resolveInstallServerUrl({}, {})).toBeNull();
    });
});

describe("resolveCliPackagePath", () => {
    it("uses HALOHIVE_CLI_PACKAGE_PATH, else the light data dir", () => {
        expect(resolveCliPackagePath({ HALOHIVE_CLI_PACKAGE_PATH: "/opt/hh.tgz", HALOHIVE_SERVER_LIGHT_DATA_DIR: "/d" })).toBe("/opt/hh.tgz");
        expect(resolveCliPackagePath({ HALOHIVE_SERVER_LIGHT_DATA_DIR: "/data" })).toBe("/data/cli/hh-cli.tgz");
        expect(resolveCliPackagePath({})).toBeNull();
    });
});
