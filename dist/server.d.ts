import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SiPluginsClient, type SiPluginsClientOptions } from "./client.js";
export interface CreateServerOptions {
    client?: SiPluginsClient;
    clientOptions?: SiPluginsClientOptions;
}
export declare function createSiPluginsServer(options?: CreateServerOptions): McpServer;
