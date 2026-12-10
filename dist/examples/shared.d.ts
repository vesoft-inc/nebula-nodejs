import { NebulaClient, ResultRecord, ResultSet, ValueWrapper } from "../src";
export interface ExampleConfig {
    address: string;
    user: string;
    password: string;
    graph: string;
    connectTimeoutMs: number;
    requestTimeoutMs: number;
}
export declare function loadConfig(): ExampleConfig;
export declare function createClient(config?: ExampleConfig): Promise<NebulaClient>;
export declare function ensureSucceeded(result: ResultSet, statement: string): void;
export declare function printResult(result: ResultSet): void;
export declare function formatRecord(record: ResultRecord, columns?: string[]): Record<string, unknown>;
export declare function formatValue(wrapper: ValueWrapper): unknown;
export declare function readPositiveInt(name: string, defaultValue: number): number;
export declare function sleep(milliseconds: number): Promise<void>;
