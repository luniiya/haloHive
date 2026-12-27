import { requireDbProviderFromEnv } from "../sources/storage/prisma";

type LightMigrateMode = "always" | "skip";

export type LightDevPlan = Readonly<{
    provider: "postgres" | "mysql" | "sqlite" | "pglite";
    migrateMode: LightMigrateMode;
    migrateDeployArgs: string[] | null;
    shouldRunMigrateDeploy: boolean;
    startLightArgs: string[];
    /**
     * Env for the migrate and start steps. Pins the provider the plan resolved: `migrate:deploy`
     * falls back to postgres on its own, so without this a default light run migrated the wrong DB.
     */
    childEnvOverrides: Readonly<{ HALOHIVE_DB_PROVIDER: LightDevPlan["provider"] }>;
}>;

function resolveMigrateMode(env: NodeJS.ProcessEnv): LightMigrateMode {
    return String(env.HALOHIVE_STACK_MIGRATE_MODE ?? "").trim().toLowerCase() === "skip"
        ? "skip"
        : "always";
}

export function buildLightDevPlan(env: NodeJS.ProcessEnv): LightDevPlan {
    const provider = requireDbProviderFromEnv(env, "sqlite");
    const migrateMode = resolveMigrateMode(env);
    const shouldRunMigrateDeploy = migrateMode === "always";

    return {
        provider,
        migrateMode,
        migrateDeployArgs: shouldRunMigrateDeploy
            ? ["-s", "migrate:deploy"]
            : null,
        shouldRunMigrateDeploy,
        startLightArgs: ["-s", "start:light"],
        childEnvOverrides: { HALOHIVE_DB_PROVIDER: provider },
    };
}
