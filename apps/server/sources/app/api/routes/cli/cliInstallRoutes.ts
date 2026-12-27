import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";

import { type Fastify } from "../../types";
import {
    buildCliInstallScript,
    CLI_PACKAGE_ROUTE,
    resolveCliPackagePath,
    resolveInstallServerUrl,
} from "./cliInstallScript";
import { CLI_VERSION_ROUTE, readCliPackageVersion } from "./cliPackageVersion";

/** Public: `curl -fsSL <server>/install.sh | sh` installs the `hh` CLI from this server. */
export function cliInstallRoutes(app: Fastify): void {
    app.get("/install.sh", async (request: any, reply: any) => {
        const serverUrl = resolveInstallServerUrl(process.env, { protocol: request.protocol, host: request.headers?.host });
        if (!serverUrl) return reply.code(400).type("text/plain").send("Cannot tell this server's address. Set HALOHIVE_PUBLIC_SERVER_URL.\n");
        return reply
            .header("cache-control", "no-store")
            .type("text/x-shellscript; charset=utf-8")
            .send(buildCliInstallScript(serverUrl));
    });

    /** Public: what `hh update` compares with the sha256 install.sh recorded. */
    app.get(CLI_VERSION_ROUTE, async (_request: any, reply: any) => {
        const version = await readCliPackageVersion(resolveCliPackagePath(process.env));
        if (!version) return reply.code(503).send({ error: "cli_package_not_built" });
        return reply.header("cache-control", "no-store").send(version);
    });

    app.get(CLI_PACKAGE_ROUTE, async (_request: any, reply: any) => {
        const packagePath = resolveCliPackagePath(process.env);
        const info = packagePath ? await stat(packagePath).catch(() => null) : null;
        if (!packagePath || !info?.isFile()) {
            return reply.code(503).type("text/plain").send(
                "The hh CLI package is not built on this server yet (HALOHIVE_CLI_PACKAGE_PATH). Try again in a minute.\n",
            );
        }
        return reply
            .header("cache-control", "no-store")
            .header("content-length", String(info.size))
            .type("application/gzip")
            .send(createReadStream(packagePath));
    });
}
