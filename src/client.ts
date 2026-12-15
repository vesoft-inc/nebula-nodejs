import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HostAddress } from "./data";
import { AuthFailedError, ErrorCode, IOError } from "./errors";
import { ResultSet, StreamingResultSet } from "./result";

const sourceRoot = join(__dirname, "..");
const packageRoot = existsSync(join(sourceRoot, "proto", "graph.proto"))
  ? sourceRoot
  : join(sourceRoot, "..");
export const CLIENT_VERSION: string = JSON.parse(
  readFileSync(join(packageRoot, "package.json"), "utf8"),
).version;
const PROTOCOL_VERSION = "5.0.0";
const DEFAULT_MAX_TIMEOUT = 2_147_483_647;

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

let serviceConstructor: grpc.ServiceClientConstructor | undefined;
function graphService(): grpc.ServiceClientConstructor {
  if (serviceConstructor) return serviceConstructor;
  const protoDir = join(packageRoot, "proto");
  const definition = protoLoader.loadSync(join(protoDir, "graph.proto"), {
    keepCase: false,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
    includeDirs: [protoDir],
  });
  const root: any = grpc.loadPackageDefinition(definition);
  return (serviceConstructor = root.nebula.proto.graph.GraphService);
}

class GrpcConnection {
  private client?: grpc.Client & Record<string, Function>;
  private activeStream?: StreamingResultSet;
  constructor(
    private readonly address: HostAddress,
    private readonly options: ClientOptions,
  ) {}
  async open(): Promise<void> {
    const credentials = this.credentials();
    const Constructor = graphService();
    this.client = new Constructor(this.address.toString(), credentials, {
      "grpc.max_receive_message_length": -1,
      "grpc.max_send_message_length": -1,
    }) as grpc.Client & Record<string, Function>;
    await new Promise<void>((resolve, reject) =>
      this.client!.waitForReady(deadline(this.options.connectTimeoutMills), (error) =>
        error
          ? reject(this.ioError(error, this.options.connectTimeoutMills, "connect"))
          : resolve(),
      ),
    );
  }
  private credentials(): grpc.ChannelCredentials {
    if (!this.options.enableTls) return grpc.credentials.createInsecure();
    const root = this.options.tlsCa ? readFileSync(this.options.tlsCa) : undefined;
    const key = this.options.tlsKey ? readFileSync(this.options.tlsKey) : undefined;
    const cert = this.options.tlsCert ? readFileSync(this.options.tlsCert) : undefined;
    const verify = this.options.disableVerifyServerCert
      ? { checkServerIdentity: () => undefined }
      : undefined;
    return grpc.credentials.createSsl(root, key, cert, verify);
  }
  async authenticate(user: string | undefined): Promise<{ sessionId: bigint; version: string }> {
    const stringOptions = Object.fromEntries(
      Object.entries(this.options.authOptions).map(([key, value]) => [key, String(value)]),
    );
    const response = await this.unary(
      "authenticate",
      {
        username: Buffer.from(user ?? ""),
        authInfo: Buffer.from(JSON.stringify(stringOptions)),
        clientInfo: {
          lang: "JAVASCRIPT",
          protocolVersion: Buffer.from(PROTOCOL_VERSION),
          version: Buffer.from(CLIENT_VERSION),
        },
      },
      this.options.connectTimeoutMills,
    );
    const code = bufferText(response.status?.code);
    if (code !== ErrorCode.SUCCESSFUL_COMPLETION) {
      this.close();
      throw new AuthFailedError(bufferText(response.status?.message), code);
    }
    return { sessionId: BigInt(response.sessionId), version: bufferText(response.version) };
  }
  async execute(sessionId: bigint, statement: string, timeout: number): Promise<any> {
    this.rejectActiveStream();
    if (statement == null) throw new TypeError("statement is null");
    return this.unary(
      "execute",
      { sessionId: sessionId.toString(), stmt: Buffer.from(statement) },
      timeout,
    );
  }
  async streamingExecute(
    sessionId: bigint,
    statement: string,
    timeout: number,
  ): Promise<StreamingResultSet> {
    this.rejectActiveStream();
    if (statement == null) throw new TypeError("statement is null");
    const stream = this.client!.streamingExecute(
      { sessionId: sessionId.toString(), stmt: Buffer.from(statement) },
      new grpc.Metadata(),
      { deadline: deadline(timeout) },
    ) as grpc.ClientReadableStream<any>;
    let result: StreamingResultSet;
    result = await StreamingResultSet.create(stream, () => {
      if (this.activeStream === result) this.activeStream = undefined;
    });
    this.activeStream = result;
    return result;
  }
  hasActiveStream(): boolean {
    return !!this.activeStream;
  }
  closeActiveStream(): void {
    this.activeStream?.close();
    this.activeStream = undefined;
  }
  close(): void {
    this.closeActiveStream();
    this.client?.close();
    this.client = undefined;
  }
  private rejectActiveStream(): void {
    if (this.activeStream)
      throw new IOError(
        IOError.E_UNKNOWN,
        "the client has an unread streaming result; consume or close it first",
      );
  }
  private unary(method: string, request: unknown, timeout: number): Promise<any> {
    return new Promise((resolve, reject) =>
      this.client![method](
        request,
        new grpc.Metadata(),
        { deadline: deadline(timeout) },
        (error: grpc.ServiceError | null, response: unknown) =>
          error ? reject(this.ioError(error, timeout, "request")) : resolve(response),
      ),
    );
  }
  private ioError(error: grpc.ServiceError | Error, timeout: number, operation: string): IOError {
    const code = "code" in error ? error.code : undefined;
    if (code === grpc.status.DEADLINE_EXCEEDED)
      return new IOError(
        IOError.E_TIME_OUT,
        `${operation} to ${this.address} timeout after ${timeout}ms`,
        { cause: error },
      );
    return new IOError(IOError.E_UNKNOWN, error.message, { cause: error });
  }
}

export class NebulaClientBuilder {
  readonly addresses: HostAddress[];
  readonly options: ClientOptions = {
    authOptions: {},
    connectTimeoutMills: 3000,
    requestTimeoutMills: 0,
    scanParallel: 10,
    enableTls: false,
    disableVerifyServerCert: false,
  };
  constructor(
    addresses: string | HostAddress[],
    readonly userName: string,
    readonly password?: string,
  ) {
    this.addresses = typeof addresses === "string" ? parseAddresses(addresses) : [...addresses];
  }
  withAuthOptions(options: Record<string, unknown>): this {
    Object.assign(this.options.authOptions, options);
    return this;
  }
  withConnectTimeoutMills(value: number): this {
    this.options.connectTimeoutMills =
      value > 0 && value <= DEFAULT_MAX_TIMEOUT ? value : DEFAULT_MAX_TIMEOUT;
    return this;
  }
  withRequestTimeoutMills(value: number): this {
    this.options.requestTimeoutMills =
      value >= 0 && value <= DEFAULT_MAX_TIMEOUT ? value : DEFAULT_MAX_TIMEOUT;
    return this;
  }
  withScanParallel(value: number): this {
    if (value < 1) throw new RangeError("scanParallel must be positive");
    this.options.scanParallel = value;
    return this;
  }
  withEnableTls(value: boolean): this {
    this.options.enableTls = value;
    return this;
  }
  withDisableVerifyServerCert(value: boolean): this {
    this.options.disableVerifyServerCert = value;
    return this;
  }
  withTlsCa(path: string): this {
    this.options.tlsCa = path;
    return this;
  }
  withTlsCert(cert: string, key: string): this {
    this.options.tlsCert = cert;
    this.options.tlsKey = key;
    return this;
  }
  clone(): NebulaClientBuilder {
    const b = new NebulaClientBuilder(this.addresses, this.userName, this.password);
    Object.assign(b.options, this.options, { authOptions: { ...this.options.authOptions } });
    return b;
  }
  async build(): Promise<NebulaClient> {
    if (!this.addresses.length) throw new Error("Graph addresses cannot be empty");
    if (this.options.enableTls && !this.options.disableVerifyServerCert && !this.options.tlsCa)
      throw new Error("TLS is enabled, tlsCa cannot be empty");
    if (this.password != null) this.options.authOptions.password = this.password;
    return NebulaClient.connect(this);
  }
}

export interface ScanOptions {
  schema?: string;
  properties?: string[] | null;
  parts?: number[];
  batchSize?: number;
}

export class NebulaClient {
  private connection!: GrpcConnection;
  private sessionId = 0n;
  private version = "";
  private createTime = 0;
  private closed = false;
  private constructor(private readonly builderConfig: NebulaClientBuilder) {}
  static builder(
    addresses: string | HostAddress[],
    userName: string,
    password?: string,
  ): NebulaClientBuilder {
    return new NebulaClientBuilder(addresses, userName, password);
  }
  static async connect(builder: NebulaClientBuilder): Promise<NebulaClient> {
    const result = new NebulaClient(builder);
    let lastError: unknown;
    const addresses = shuffle(builder.addresses);
    for (const address of addresses) {
      const connection = new GrpcConnection(address, builder.options);
      try {
        await connection.open();
        const auth = await connection.authenticate(builder.userName);
        result.connection = connection;
        result.sessionId = auth.sessionId;
        result.version = auth.version;
        result.createTime = Date.now();
        return result;
      } catch (error) {
        connection.close();
        lastError = error;
        if (error instanceof AuthFailedError) throw error;
      }
    }
    throw lastError ?? new IOError(IOError.E_CONNECT_BROKEN, "No server is available");
  }
  async execute(
    gql: string,
    requestTimeout = this.builderConfig.options.requestTimeoutMills,
  ): Promise<ResultSet> {
    this.checkClosed();
    return new ResultSet(
      await this.connection.execute(this.sessionId, gql, normalizeTimeout(requestTimeout)),
    );
  }
  async streamingExecute(
    gql: string,
    requestTimeout = this.builderConfig.options.requestTimeoutMills,
  ): Promise<StreamingResultSet> {
    this.checkClosed();
    return this.connection.streamingExecute(this.sessionId, gql, normalizeTimeout(requestTimeout));
  }
  getSessionId(): bigint {
    return this.sessionId;
  }
  getVersion(): string {
    return this.version;
  }
  getCreateTime(): number {
    return this.createTime;
  }
  getHost(): string {
    return this.builderConfig.addresses.map(String).join(",");
  }
  getConnectTimeoutMills(): number {
    return this.builderConfig.options.connectTimeoutMills;
  }
  getRequestTimeoutMills(): number {
    return this.builderConfig.options.requestTimeoutMills;
  }
  getScanParallel(): number {
    return this.builderConfig.options.scanParallel;
  }
  async ping(timeoutMs = 1000): Promise<boolean> {
    try {
      return (await this.execute("RETURN 1", timeoutMs)).isSucceeded();
    } catch {
      return false;
    }
  }
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.connection.closeActiveStream();
    try {
      await this.connection.execute(this.sessionId, "SESSION CLOSE", 1000);
    } catch {}
    this.connection.close();
  }
  isClosed(): boolean {
    return this.closed;
  }
  hasActiveStreamingResult(): boolean {
    return this.connection?.hasActiveStream() ?? false;
  }
  async scanNode(
    graphName: string,
    nodeType: string,
    options: ScanOptions = {},
  ): Promise<ScanNodeResultIterator> {
    const properties = await this.nodeProperties(graphName, nodeType);
    const selected =
      options.properties == null
        ? properties
        : [properties[0], ...options.properties.filter((p) => p.trim() !== properties[0])];
    return this.newScan(
      "node",
      graphName,
      nodeType,
      selected,
      options,
    ) as Promise<ScanNodeResultIterator>;
  }
  async scanEdge(
    graphName: string,
    edgeType: string,
    options: ScanOptions = {},
  ): Promise<ScanEdgeResultIterator> {
    const properties =
      options.properties == null
        ? await this.edgeProperties(graphName, edgeType)
        : options.properties;
    return this.newScan(
      "edge",
      graphName,
      edgeType,
      properties,
      options,
    ) as Promise<ScanEdgeResultIterator>;
  }
  private async newScan(
    kind: "node" | "edge",
    graph: string,
    label: string,
    properties: string[],
    options: ScanOptions,
  ): Promise<ScanResultIterator> {
    const parts = options.parts ?? (await this.allParts());
    const config = {
      kind,
      schema: options.schema,
      graph,
      label,
      properties,
      parts,
      batchSize: options.batchSize ?? 1000,
      builder: this.builderConfig.clone(),
    };
    return kind === "node"
      ? ScanNodeResultIterator.create(config)
      : ScanEdgeResultIterator.create(config);
  }
  private async allParts(): Promise<number[]> {
    const result = await this.execute("CALL show_partitions() RETURN *");
    if (!result.isSucceeded() || result.isEmpty())
      throw new Error(`get all partitions failed: ${result.getErrorMessage()}`);
    return [...result].map((r) => r.get("partition_id").asInt()).filter((p) => p !== 0);
  }
  private async graphType(graph: string): Promise<string> {
    const result = await this.execute(`DESCRIBE GRAPH \`${gqlEscape(graph)}\``);
    if (!result.isSucceeded() || result.isEmpty()) throw new Error(`graph ${graph} does not exist`);
    return result.next().get(1).asString();
  }
  private async nodeProperties(graph: string, type: string): Promise<string[]> {
    const result = await this.execute(
      `DESCRIBE NODE TYPE \`${gqlEscape(type)}\` OF \`${gqlEscape(await this.graphType(graph))}\``,
    );
    if (!result.isSucceeded() || result.isEmpty())
      throw new Error(`node type ${type} does not exist in ${graph}`);
    const primary: string[] = [],
      rest: string[] = [];
    for (const row of result) {
      const name = row.get("property_name").asString();
      rest.push(name);
      if (row.get("primary_key").asString() === "Y") primary.push(name);
    }
    if (!primary.length) throw new Error(`node type ${type} has no primary key`);
    return [...primary, ...rest.filter((p) => !primary.includes(p))];
  }
  private async edgeProperties(graph: string, type: string): Promise<string[]> {
    const result = await this.execute(
      `CALL describe_graph_type(\"${gqlEscape(await this.graphType(graph))}\") FILTER type_name=\"${gqlEscape(type)}\" RETURN properties`,
    );
    if (!result.isSucceeded() || result.isEmpty())
      throw new Error(`edge type ${type} does not exist in ${graph}`);
    return result
      .next()
      .get("properties")
      .asList()
      .map((v) => v.asString());
  }
  private checkClosed(): void {
    if (this.closed) throw new Error("The NebulaClient is already closed");
  }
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
export class TableRow {
  constructor(private readonly rowValues: import("./data").ValueWrapper[]) {}
  size(): number {
    return this.rowValues.length;
  }
  isNullAt(index: number): boolean {
    return this.rowValues[index].isNull();
  }
  getValues(): import("./data").ValueWrapper[] {
    return this.rowValues;
  }
}
export class ScanResult {
  readonly tableRows: TableRow[];
  constructor(readonly results: ResultSet[]) {
    this.tableRows = results.flatMap((result) =>
      [...result].map((row) => new TableRow(row.values())),
    );
  }
  isEmpty(): boolean {
    return this.tableRows.length === 0;
  }
  getTableRows(): TableRow[] {
    return this.tableRows;
  }
}
export class ScanNodeResult extends ScanResult {
  constructor(
    results: ResultSet[],
    private readonly propNames: string[],
  ) {
    super(results);
  }
  getPropNames(): string[] {
    return this.propNames;
  }
}
export class ScanEdgeResult extends ScanResult {
  constructor(
    results: ResultSet[],
    private readonly propNames: string[],
  ) {
    super(results);
  }
  getPropNames(): string[] {
    return this.propNames;
  }
}
export class ScanResultIterator {
  protected readonly cursors = new Map<number, string>();
  protected readonly clients = new Map<number, NebulaClient>();
  protected hasMore = true;
  protected constructor(protected readonly config: ScanConfig) {
    for (const part of config.parts) this.cursors.set(part, "");
  }
  static async create(config: ScanConfig): Promise<ScanResultIterator> {
    const result = new this(config);
    await result.initialize();
    return result;
  }
  protected async initialize(): Promise<void> {
    await Promise.all(
      [...this.cursors].map(async ([part]) => {
        const client = await this.config.builder.clone().build();
        if (this.config.schema) {
          const result = await client.execute(
            `SESSION SET SCHEMA \`${gqlEscape(this.config.schema)}\``,
          );
          if (!result.isSucceeded())
            throw new Error(`SESSION SET SCHEMA failed: ${result.getErrorMessage()}`);
        }
        this.clients.set(part, client);
      }),
    );
  }
  hasNext(): boolean {
    return this.hasMore;
  }
  protected async scan(): Promise<ResultSet[]> {
    if (!this.hasMore) throw new Error("iterator has no more data");
    const results = await mapLimit(
      [...this.cursors],
      this.config.builder.options.scanParallel,
      async ([part, cursor]) => {
        const props = `list[${this.config.properties.map((p) => `\"${gqlEscape(p)}\"`).join(",")}]`;
        const procedure = this.config.kind === "node" ? "cursor_node_scan" : "cursor_edge_scan";
        const statement = `USE \`${gqlEscape(this.config.graph)}\` CALL ${procedure}(\"${gqlEscape(this.config.graph)}\",\"${gqlEscape(this.config.label)}\",${props},${part},\"${cursor}\", ${this.config.batchSize}) RETURN *`;
        const result = await this.clients.get(part)!.execute(statement);
        if (!result.isSucceeded())
          throw new Error(`part ${part} scan failed: ${result.getErrorMessage()}`);
        const next = result.getExtraInfo().getCursor();
        if (next == null) throw new Error("result does not contain cursor in extra info");
        this.cursors.set(part, next);
        return result;
      },
    );
    for (const [part, cursor] of this.cursors)
      if (!cursor) {
        this.cursors.delete(part);
        await this.clients.get(part)?.close();
        this.clients.delete(part);
      }
    this.hasMore = this.cursors.size > 0;
    return results;
  }
  async close(): Promise<void> {
    this.hasMore = false;
    await Promise.all([...this.clients.values()].map((c) => c.close()));
    this.clients.clear();
  }
}
export class ScanNodeResultIterator extends ScanResultIterator {
  override async scan(): Promise<ResultSet[]> {
    return super.scan();
  }
  async next(): Promise<ScanNodeResult> {
    return new ScanNodeResult(await super.scan(), this.config.properties);
  }
}
export class ScanEdgeResultIterator extends ScanResultIterator {
  override async scan(): Promise<ResultSet[]> {
    return super.scan();
  }
  async next(): Promise<ScanEdgeResult> {
    return new ScanEdgeResult(await super.scan(), this.config.properties);
  }
}

export function parseAddresses(addresses: string): HostAddress[] {
  return addresses.split(",").map((value) => {
    const item = value.trim();
    const match = item.match(/^\[([^\]]+)]:(\d+)$/) ?? item.match(/^([^:]+):(\d+)$/);
    if (!match) throw new Error(`invalid address: ${item}`);
    return new HostAddress(match[1], Number(match[2]));
  });
}
export function gqlEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\"/g, '\\"');
}
function normalizeTimeout(value: number): number {
  return value > 0 ? value : DEFAULT_MAX_TIMEOUT;
}
function deadline(timeout: number): Date {
  return new Date(Date.now() + normalizeTimeout(timeout));
}
function bufferText(value: unknown): string {
  return Buffer.isBuffer(value)
    ? value.toString("utf8")
    : value instanceof Uint8Array
      ? Buffer.from(value).toString("utf8")
      : String(value ?? "");
}
function shuffle<T>(values: T[]): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
async function mapLimit<T, R>(
  values: T[],
  limit: number,
  fn: (value: T) => Promise<R>,
): Promise<R[]> {
  const result = new Array<R>(values.length);
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, async () => {
      while (true) {
        const current = index++;
        if (current >= values.length) break;
        result[current] = await fn(values[current]);
      }
    }),
  );
  return result;
}
