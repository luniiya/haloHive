import { type Fastify } from "../../types";

import { connectVendorTokenRoutes } from "./connectRoutes.vendorTokens";
import { connectConnectedServicesV2Routes } from "./connectRoutes.connectedServicesV2";
import { connectConnectedServicesQuotasV2Routes } from "./connectRoutes.connectedServicesQuotasV2";
import { connectConnectedServicesQuotasV3Routes } from "./connectRoutes.connectedServicesQuotasV3";
import { connectConnectedServicesV3Routes } from "./connectRoutes.connectedServicesV3";
import { createServerFeatureGatedRouteApp } from "@/app/features/catalog/serverFeatureGate";

export function connectRoutes(app: Fastify) {
    const connectedServicesApp = createServerFeatureGatedRouteApp(app, "connectedServices", process.env);
    connectVendorTokenRoutes(connectedServicesApp);

    connectConnectedServicesV2Routes(createServerFeatureGatedRouteApp(app, "connectedServices", process.env));
    connectConnectedServicesV3Routes(createServerFeatureGatedRouteApp(app, "connectedServices", process.env));
    connectConnectedServicesQuotasV2Routes(createServerFeatureGatedRouteApp(app, "connectedServices.quotas", process.env));
    connectConnectedServicesQuotasV3Routes(createServerFeatureGatedRouteApp(app, "connectedServices.quotas", process.env));
}
