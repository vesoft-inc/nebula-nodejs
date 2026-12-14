import { HostAddress } from "./data";
import { ResultSet, StreamingResultSet } from "./result";
export declare const CLIENT_VERSION = "5.4.0";
export interface ClientOptions {
    authOptions: Record<string, unknown>;
    connectTimeoutMills: number;
    requestTimeoutMills: number;
    scanParallel: number;
    enableTls: boolean;
    disableVerifyServerCert: boolean;
    tlsCa?: string;
    tlsCert?: string;
    tlsKey?: string;
}
export declare class NebulaClientBuilder {
    readonly userName: string;
    readonly password?: string | undefined;
    readonly addresses: HostAddress[];
    readonly options: ClientOptions;
    constructor(addresses: string | HostAddress[], userName: string, password?: string | undefined);
    withAuthOptions(options: Record<string, unknown>): this;
    withConnectTimeoutMills(value: number): this;
    withRequestTimeoutMills(value: number): this;
    withScanParallel(value: number): this;
    withEnableTls(value: boolean): this;
    withDisableVerifyServerCert(value: boolean): this;
    withTlsCa(path: string): this;
    withTlsCert(cert: string, key: string): this;
    clone(): NebulaClientBuilder;
    build(): Promise<NebulaClient>;
}
export interface ScanOptions {
    schema?: string;
    properties?: string[] | null;
    parts?: number[];
    batchSize?: number;
}
export declare class NebulaClient {
    private readonly builderConfig;
    private connection;
    private sessionId;
    private version;
    private createTime;
    private closed;
    private constructor();
    static builder(addresses: string | HostAddress[], userName: string, password?: string): NebulaClientBuilder;
    static connect(builder: NebulaClientBuilder): Promise<NebulaClient>;
    execute(gql: string, requestTimeout?: number): Promise<ResultSet>;
    streamingExecute(gql: string, requestTimeout?: number): Promise<StreamingResultSet>;
    getSessionId(): bigint;
    getVersion(): string;
    getCreateTime(): number;
    getHost(): string;
    getConnectTimeoutMills(): number;
    getRequestTimeoutMills(): number;
    getScanParallel(): number;
    ping(timeoutMs?: number): Promise<boolean>;
    close(): Promise<void>;
    isClosed(): boolean;
    hasActiveStreamingResult(): boolean;
    scanNode(graphName: string, nodeType: string, options?: ScanOptions): Promise<ScanNodeResultIterator>;
    scanEdge(graphName: string, edgeType: string, options?: ScanOptions): Promise<ScanEdgeResultIterator>;
    private newScan;
    private allParts;
    private graphType;
    private nodeProperties;
    private edgeProperties;
    private checkClosed;
}
interface ScanConfig {
    kind: "node" | "edge";
    schema?: string;
    graph: string;
    label: string;
    properties: string[];
    parts: number[];
    batchSize: number;
    builder: NebulaClientBuilder;
}
export declare class TableRow {
    private readonly rowValues;
    constructor(rowValues: import("./data").ValueWrapper[]);
    size(): number;
    isNullAt(index: number): boolean;
    getValues(): import("./data").ValueWrapper[];
}
export declare class ScanResult {
    readonly results: ResultSet[];
    readonly tableRows: TableRow[];
    constructor(results: ResultSet[]);
    isEmpty(): boolean;
    getTableRows(): TableRow[];
}
export declare class ScanNodeResult extends ScanResult {
    private readonly propNames;
    constructor(results: ResultSet[], propNames: string[]);
    getPropNames(): string[];
}
export declare class ScanEdgeResult extends ScanResult {
    private readonly propNames;
    constructor(results: ResultSet[], propNames: string[]);
    getPropNames(): string[];
}
export declare class ScanResultIterator {
    protected readonly config: ScanConfig;
    protected readonly cursors: Map<number, string>;
    protected readonly clients: Map<number, NebulaClient>;
    protected hasMore: boolean;
    protected constructor(config: ScanConfig);
    static create(config: ScanConfig): Promise<ScanResultIterator>;
    protected initialize(): Promise<void>;
    hasNext(): boolean;
    protected scan(): Promise<ResultSet[]>;
    close(): Promise<void>;
}
export declare class ScanNodeResultIterator extends ScanResultIterator {
    scan(): Promise<ResultSet[]>;
    next(): Promise<ScanNodeResult>;
}
export declare class ScanEdgeResultIterator extends ScanResultIterator {
    scan(): Promise<ResultSet[]>;
    next(): Promise<ScanEdgeResult>;
}
export declare function parseAddresses(addresses: string): HostAddress[];
export declare function gqlEscape(value: string): string;
export {};
