"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScanEdgeResultIterator = exports.ScanNodeResultIterator = exports.ScanResultIterator = exports.ScanEdgeResult = exports.ScanNodeResult = exports.ScanResult = exports.TableRow = exports.NebulaClient = exports.NebulaClientBuilder = exports.CLIENT_VERSION = void 0;
exports.parseAddresses = parseAddresses;
exports.gqlEscape = gqlEscape;
const grpc = __importStar(require("@grpc/grpc-js"));
const protoLoader = __importStar(require("@grpc/proto-loader"));
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const data_1 = require("./data");
const errors_1 = require("./errors");
const result_1 = require("./result");
const sourceRoot = (0, node_path_1.join)(__dirname, "..");
const packageRoot = (0, node_fs_1.existsSync)((0, node_path_1.join)(sourceRoot, "proto", "graph.proto"))
    ? sourceRoot
    : (0, node_path_1.join)(sourceRoot, "..");
exports.CLIENT_VERSION = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(packageRoot, "package.json"), "utf8")).version;
const PROTOCOL_VERSION = "5.0.0";
const DEFAULT_MAX_TIMEOUT = 2_147_483_647;
let serviceConstructor;
function graphService() {
    if (serviceConstructor)
        return serviceConstructor;
    const protoDir = (0, node_path_1.join)(packageRoot, "proto");
    const definition = protoLoader.loadSync((0, node_path_1.join)(protoDir, "graph.proto"), {
        keepCase: false,
        longs: String,
        enums: String,
        defaults: true,
        oneofs: true,
        includeDirs: [protoDir],
    });
    const root = grpc.loadPackageDefinition(definition);
    return (serviceConstructor = root.nebula.proto.graph.GraphService);
}
class GrpcConnection {
    address;
    options;
    client;
    activeStream;
    constructor(address, options) {
        this.address = address;
        this.options = options;
    }
    async open() {
        const credentials = this.credentials();
        const Constructor = graphService();
        this.client = new Constructor(this.address.toString(), credentials, {
            "grpc.max_receive_message_length": -1,
            "grpc.max_send_message_length": -1,
        });
        await new Promise((resolve, reject) => this.client.waitForReady(deadline(this.options.connectTimeoutMills), (error) => error
            ? reject(this.ioError(error, this.options.connectTimeoutMills, "connect"))
            : resolve()));
    }
    credentials() {
        if (!this.options.enableTls)
            return grpc.credentials.createInsecure();
        const root = this.options.tlsCa ? (0, node_fs_1.readFileSync)(this.options.tlsCa) : undefined;
        const key = this.options.tlsKey ? (0, node_fs_1.readFileSync)(this.options.tlsKey) : undefined;
        const cert = this.options.tlsCert ? (0, node_fs_1.readFileSync)(this.options.tlsCert) : undefined;
        const verify = this.options.disableVerifyServerCert
            ? { checkServerIdentity: () => undefined }
            : undefined;
        return grpc.credentials.createSsl(root, key, cert, verify);
    }
    async authenticate(user) {
        const stringOptions = Object.fromEntries(Object.entries(this.options.authOptions).map(([key, value]) => [key, String(value)]));
        const response = await this.unary("authenticate", {
            username: Buffer.from(user ?? ""),
            authInfo: Buffer.from(JSON.stringify(stringOptions)),
            clientInfo: {
                lang: "JAVASCRIPT",
                protocolVersion: Buffer.from(PROTOCOL_VERSION),
                version: Buffer.from(exports.CLIENT_VERSION),
            },
        }, this.options.connectTimeoutMills);
        const code = bufferText(response.status?.code);
        if (code !== errors_1.ErrorCode.SUCCESSFUL_COMPLETION) {
            this.close();
            throw new errors_1.AuthFailedError(bufferText(response.status?.message), code);
        }
        return { sessionId: BigInt(response.sessionId), version: bufferText(response.version) };
    }
    async execute(sessionId, statement, timeout) {
        this.rejectActiveStream();
        if (statement == null)
            throw new TypeError("statement is null");
        return this.unary("execute", { sessionId: sessionId.toString(), stmt: Buffer.from(statement) }, timeout);
    }
    async streamingExecute(sessionId, statement, timeout) {
        this.rejectActiveStream();
        if (statement == null)
            throw new TypeError("statement is null");
        const stream = this.client.streamingExecute({ sessionId: sessionId.toString(), stmt: Buffer.from(statement) }, new grpc.Metadata(), { deadline: deadline(timeout) });
        let result;
        result = await result_1.StreamingResultSet.create(stream, () => {
            if (this.activeStream === result)
                this.activeStream = undefined;
        });
        this.activeStream = result;
        return result;
    }
    hasActiveStream() {
        return !!this.activeStream;
    }
    closeActiveStream() {
        this.activeStream?.close();
        this.activeStream = undefined;
    }
    close() {
        this.closeActiveStream();
        this.client?.close();
        this.client = undefined;
    }
    rejectActiveStream() {
        if (this.activeStream)
            throw new errors_1.IOError(errors_1.IOError.E_UNKNOWN, "the client has an unread streaming result; consume or close it first");
    }
    unary(method, request, timeout) {
        return new Promise((resolve, reject) => this.client[method](request, new grpc.Metadata(), { deadline: deadline(timeout) }, (error, response) => error ? reject(this.ioError(error, timeout, "request")) : resolve(response)));
    }
    ioError(error, timeout, operation) {
        const code = "code" in error ? error.code : undefined;
        if (code === grpc.status.DEADLINE_EXCEEDED)
            return new errors_1.IOError(errors_1.IOError.E_TIME_OUT, `${operation} to ${this.address} timeout after ${timeout}ms`, { cause: error });
        return new errors_1.IOError(errors_1.IOError.E_UNKNOWN, error.message, { cause: error });
    }
}
class NebulaClientBuilder {
    userName;
    password;
    addresses;
    options = {
        authOptions: {},
        connectTimeoutMills: 3000,
        requestTimeoutMills: 0,
        scanParallel: 10,
        enableTls: false,
        disableVerifyServerCert: false,
    };
    constructor(addresses, userName, password) {
        this.userName = userName;
        this.password = password;
        this.addresses = typeof addresses === "string" ? parseAddresses(addresses) : [...addresses];
    }
    withAuthOptions(options) {
        Object.assign(this.options.authOptions, options);
        return this;
    }
    withConnectTimeoutMills(value) {
        this.options.connectTimeoutMills =
            value > 0 && value <= DEFAULT_MAX_TIMEOUT ? value : DEFAULT_MAX_TIMEOUT;
        return this;
    }
    withRequestTimeoutMills(value) {
        this.options.requestTimeoutMills =
            value >= 0 && value <= DEFAULT_MAX_TIMEOUT ? value : DEFAULT_MAX_TIMEOUT;
        return this;
    }
    withScanParallel(value) {
        if (value < 1)
            throw new RangeError("scanParallel must be positive");
        this.options.scanParallel = value;
        return this;
    }
    withEnableTls(value) {
        this.options.enableTls = value;
        return this;
    }
    withDisableVerifyServerCert(value) {
        this.options.disableVerifyServerCert = value;
        return this;
    }
    withTlsCa(path) {
        this.options.tlsCa = path;
        return this;
    }
    withTlsCert(cert, key) {
        this.options.tlsCert = cert;
        this.options.tlsKey = key;
        return this;
    }
    clone() {
        const b = new NebulaClientBuilder(this.addresses, this.userName, this.password);
        Object.assign(b.options, this.options, { authOptions: { ...this.options.authOptions } });
        return b;
    }
    async build() {
        if (!this.addresses.length)
            throw new Error("Graph addresses cannot be empty");
        if (this.options.enableTls && !this.options.disableVerifyServerCert && !this.options.tlsCa)
            throw new Error("TLS is enabled, tlsCa cannot be empty");
        if (this.password != null)
            this.options.authOptions.password = this.password;
        return NebulaClient.connect(this);
    }
}
exports.NebulaClientBuilder = NebulaClientBuilder;
class NebulaClient {
    builderConfig;
    connection;
    sessionId = 0n;
    version = "";
    createTime = 0;
    closed = false;
    constructor(builderConfig) {
        this.builderConfig = builderConfig;
    }
    static builder(addresses, userName, password) {
        return new NebulaClientBuilder(addresses, userName, password);
    }
    static async connect(builder) {
        const result = new NebulaClient(builder);
        let lastError;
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
            }
            catch (error) {
                connection.close();
                lastError = error;
                if (error instanceof errors_1.AuthFailedError)
                    throw error;
            }
        }
        throw lastError ?? new errors_1.IOError(errors_1.IOError.E_CONNECT_BROKEN, "No server is available");
    }
    async execute(gql, requestTimeout = this.builderConfig.options.requestTimeoutMills) {
        this.checkClosed();
        return new result_1.ResultSet(await this.connection.execute(this.sessionId, gql, normalizeTimeout(requestTimeout)));
    }
    async streamingExecute(gql, requestTimeout = this.builderConfig.options.requestTimeoutMills) {
        this.checkClosed();
        return this.connection.streamingExecute(this.sessionId, gql, normalizeTimeout(requestTimeout));
    }
    getSessionId() {
        return this.sessionId;
    }
    getVersion() {
        return this.version;
    }
    getCreateTime() {
        return this.createTime;
    }
    getHost() {
        return this.builderConfig.addresses.map(String).join(",");
    }
    getConnectTimeoutMills() {
        return this.builderConfig.options.connectTimeoutMills;
    }
    getRequestTimeoutMills() {
        return this.builderConfig.options.requestTimeoutMills;
    }
    getScanParallel() {
        return this.builderConfig.options.scanParallel;
    }
    async ping(timeoutMs = 1000) {
        try {
            return (await this.execute("RETURN 1", timeoutMs)).isSucceeded();
        }
        catch {
            return false;
        }
    }
    async close() {
        if (this.closed)
            return;
        this.closed = true;
        this.connection.closeActiveStream();
        try {
            await this.connection.execute(this.sessionId, "SESSION CLOSE", 1000);
        }
        catch { }
        this.connection.close();
    }
    isClosed() {
        return this.closed;
    }
    hasActiveStreamingResult() {
        return this.connection?.hasActiveStream() ?? false;
    }
    async scanNode(graphName, nodeType, options = {}) {
        const properties = await this.nodeProperties(graphName, nodeType);
        const selected = options.properties == null
            ? properties
            : [properties[0], ...options.properties.filter((p) => p.trim() !== properties[0])];
        return this.newScan("node", graphName, nodeType, selected, options);
    }
    async scanEdge(graphName, edgeType, options = {}) {
        const properties = options.properties == null
            ? await this.edgeProperties(graphName, edgeType)
            : options.properties;
        return this.newScan("edge", graphName, edgeType, properties, options);
    }
    async newScan(kind, graph, label, properties, options) {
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
    async allParts() {
        const result = await this.execute("CALL show_partitions() RETURN *");
        if (!result.isSucceeded() || result.isEmpty())
            throw new Error(`get all partitions failed: ${result.getErrorMessage()}`);
        return [...result].map((r) => r.get("partition_id").asInt()).filter((p) => p !== 0);
    }
    async graphType(graph) {
        const result = await this.execute(`DESCRIBE GRAPH \`${gqlEscape(graph)}\``);
        if (!result.isSucceeded() || result.isEmpty())
            throw new Error(`graph ${graph} does not exist`);
        return result.next().get(1).asString();
    }
    async nodeProperties(graph, type) {
        const result = await this.execute(`DESCRIBE NODE TYPE \`${gqlEscape(type)}\` OF \`${gqlEscape(await this.graphType(graph))}\``);
        if (!result.isSucceeded() || result.isEmpty())
            throw new Error(`node type ${type} does not exist in ${graph}`);
        const primary = [], rest = [];
        for (const row of result) {
            const name = row.get("property_name").asString();
            rest.push(name);
            if (row.get("primary_key").asString() === "Y")
                primary.push(name);
        }
        if (!primary.length)
            throw new Error(`node type ${type} has no primary key`);
        return [...primary, ...rest.filter((p) => !primary.includes(p))];
    }
    async edgeProperties(graph, type) {
        const result = await this.execute(`CALL describe_graph_type(\"${gqlEscape(await this.graphType(graph))}\") FILTER type_name=\"${gqlEscape(type)}\" RETURN properties`);
        if (!result.isSucceeded() || result.isEmpty())
            throw new Error(`edge type ${type} does not exist in ${graph}`);
        return result
            .next()
            .get("properties")
            .asList()
            .map((v) => v.asString());
    }
    checkClosed() {
        if (this.closed)
            throw new Error("The NebulaClient is already closed");
    }
}
exports.NebulaClient = NebulaClient;
class TableRow {
    rowValues;
    constructor(rowValues) {
        this.rowValues = rowValues;
    }
    size() {
        return this.rowValues.length;
    }
    isNullAt(index) {
        return this.rowValues[index].isNull();
    }
    getValues() {
        return this.rowValues;
    }
}
exports.TableRow = TableRow;
class ScanResult {
    results;
    tableRows;
    constructor(results) {
        this.results = results;
        this.tableRows = results.flatMap((result) => [...result].map((row) => new TableRow(row.values())));
    }
    isEmpty() {
        return this.tableRows.length === 0;
    }
    getTableRows() {
        return this.tableRows;
    }
}
exports.ScanResult = ScanResult;
class ScanNodeResult extends ScanResult {
    propNames;
    constructor(results, propNames) {
        super(results);
        this.propNames = propNames;
    }
    getPropNames() {
        return this.propNames;
    }
}
exports.ScanNodeResult = ScanNodeResult;
class ScanEdgeResult extends ScanResult {
    propNames;
    constructor(results, propNames) {
        super(results);
        this.propNames = propNames;
    }
    getPropNames() {
        return this.propNames;
    }
}
exports.ScanEdgeResult = ScanEdgeResult;
class ScanResultIterator {
    config;
    cursors = new Map();
    clients = new Map();
    hasMore = true;
    constructor(config) {
        this.config = config;
        for (const part of config.parts)
            this.cursors.set(part, "");
    }
    static async create(config) {
        const result = new this(config);
        await result.initialize();
        return result;
    }
    async initialize() {
        await Promise.all([...this.cursors].map(async ([part]) => {
            const client = await this.config.builder.clone().build();
            if (this.config.schema) {
                const result = await client.execute(`SESSION SET SCHEMA \`${gqlEscape(this.config.schema)}\``);
                if (!result.isSucceeded())
                    throw new Error(`SESSION SET SCHEMA failed: ${result.getErrorMessage()}`);
            }
            this.clients.set(part, client);
        }));
    }
    hasNext() {
        return this.hasMore;
    }
    async scan() {
        if (!this.hasMore)
            throw new Error("iterator has no more data");
        const results = await mapLimit([...this.cursors], this.config.builder.options.scanParallel, async ([part, cursor]) => {
            const props = `list[${this.config.properties.map((p) => `\"${gqlEscape(p)}\"`).join(",")}]`;
            const procedure = this.config.kind === "node" ? "cursor_node_scan" : "cursor_edge_scan";
            const statement = `USE \`${gqlEscape(this.config.graph)}\` CALL ${procedure}(\"${gqlEscape(this.config.graph)}\",\"${gqlEscape(this.config.label)}\",${props},${part},\"${cursor}\", ${this.config.batchSize}) RETURN *`;
            const result = await this.clients.get(part).execute(statement);
            if (!result.isSucceeded())
                throw new Error(`part ${part} scan failed: ${result.getErrorMessage()}`);
            const next = result.getExtraInfo().getCursor();
            if (next == null)
                throw new Error("result does not contain cursor in extra info");
            this.cursors.set(part, next);
            return result;
        });
        for (const [part, cursor] of this.cursors)
            if (!cursor) {
                this.cursors.delete(part);
                await this.clients.get(part)?.close();
                this.clients.delete(part);
            }
        this.hasMore = this.cursors.size > 0;
        return results;
    }
    async close() {
        this.hasMore = false;
        await Promise.all([...this.clients.values()].map((c) => c.close()));
        this.clients.clear();
    }
}
exports.ScanResultIterator = ScanResultIterator;
class ScanNodeResultIterator extends ScanResultIterator {
    async scan() {
        return super.scan();
    }
    async next() {
        return new ScanNodeResult(await super.scan(), this.config.properties);
    }
}
exports.ScanNodeResultIterator = ScanNodeResultIterator;
class ScanEdgeResultIterator extends ScanResultIterator {
    async scan() {
        return super.scan();
    }
    async next() {
        return new ScanEdgeResult(await super.scan(), this.config.properties);
    }
}
exports.ScanEdgeResultIterator = ScanEdgeResultIterator;
function parseAddresses(addresses) {
    return addresses.split(",").map((value) => {
        const item = value.trim();
        const match = item.match(/^\[([^\]]+)]:(\d+)$/) ?? item.match(/^([^:]+):(\d+)$/);
        if (!match)
            throw new Error(`invalid address: ${item}`);
        return new data_1.HostAddress(match[1], Number(match[2]));
    });
}
function gqlEscape(value) {
    return value.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\"/g, '\\"');
}
function normalizeTimeout(value) {
    return value > 0 ? value : DEFAULT_MAX_TIMEOUT;
}
function deadline(timeout) {
    return new Date(Date.now() + normalizeTimeout(timeout));
}
function bufferText(value) {
    return Buffer.isBuffer(value)
        ? value.toString("utf8")
        : value instanceof Uint8Array
            ? Buffer.from(value).toString("utf8")
            : String(value ?? "");
}
function shuffle(values) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
async function mapLimit(values, limit, fn) {
    const result = new Array(values.length);
    let index = 0;
    await Promise.all(Array.from({ length: Math.min(limit, values.length) }, async () => {
        while (true) {
            const current = index++;
            if (current >= values.length)
                break;
            result[current] = await fn(values[current]);
        }
    }));
    return result;
}
//# sourceMappingURL=client.js.map