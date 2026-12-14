"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadConfig = loadConfig;
exports.createClient = createClient;
exports.ensureSucceeded = ensureSucceeded;
exports.printResult = printResult;
exports.formatRecord = formatRecord;
exports.formatValue = formatValue;
exports.readPositiveInt = readPositiveInt;
exports.sleep = sleep;
const src_1 = require("../src");
function loadConfig() {
    const password = process.env.NEBULA_PASSWORD;
    if (!password) {
        throw new Error("Please set NEBULA_PASSWORD before running an example");
    }
    return {
        address: process.env.NEBULA_ADDRESS ?? "127.0.0.1:9669",
        user: process.env.NEBULA_USER ?? "root",
        password,
        graph: process.env.NEBULA_GRAPH ?? "nba",
        connectTimeoutMs: readPositiveInt("NEBULA_CONNECT_TIMEOUT_MS", 5_000),
        requestTimeoutMs: readPositiveInt("NEBULA_REQUEST_TIMEOUT_MS", 30_000),
    };
}
async function createClient(config = loadConfig()) {
    return src_1.NebulaClient.builder(config.address, config.user, config.password)
        .withConnectTimeoutMills(config.connectTimeoutMs)
        .withRequestTimeoutMills(config.requestTimeoutMs)
        .build();
}
function ensureSucceeded(result, statement) {
    if (!result.isSucceeded()) {
        throw new Error(`Statement failed (${result.getErrorCode()}): ${result.getErrorMessage()}\n${statement}`);
    }
}
function printResult(result) {
    ensureSucceeded(result, "query");
    const columns = result.getColumnNames();
    console.log(`columns: ${columns.join(", ")}`);
    console.log(`rows: ${result.rowSize()}, latency: ${result.getLatency()} us`);
    for (const row of result) {
        console.log(formatRecord(row, columns));
    }
}
function formatRecord(record, columns = []) {
    return Object.fromEntries(record.values().map((value, index) => [columns[index] ?? String(index), formatValue(value)]));
}
function formatValue(wrapper) {
    if (wrapper.isNull())
        return null;
    const value = wrapper.getValue();
    if (typeof value === "bigint")
        return value.toString();
    if (value instanceof src_1.Node) {
        return {
            id: value.getId().toString(),
            graph: value.getGraph(),
            type: value.getType(),
            labels: value.getLabels(),
            properties: formatProperties(value.getProperties()),
        };
    }
    if (value instanceof src_1.Edge) {
        return {
            src: value.getSrcId().toString(),
            dst: value.getDstId().toString(),
            rank: value.getRank().toString(),
            graph: value.getGraph(),
            type: value.getType(),
            properties: formatProperties(value.getProperties()),
        };
    }
    if (value instanceof src_1.Path)
        return value.values().map(formatValue);
    if (value instanceof src_1.ValueWrapper)
        return formatValue(value);
    if (Array.isArray(value))
        return value.map((item) => formatUnknown(item));
    if (value instanceof Set)
        return [...value].map((item) => formatUnknown(item));
    if (value instanceof Map) {
        return Object.fromEntries([...value].map(([key, item]) => [String(formatUnknown(key)), formatUnknown(item)]));
    }
    if (typeof value === "object" && value !== null && "toString" in value) {
        return String(value);
    }
    return value;
}
function readPositiveInt(name, defaultValue) {
    const raw = process.env[name];
    if (!raw)
        return defaultValue;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }
    return value;
}
function sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
function formatProperties(properties) {
    return Object.fromEntries([...properties].map(([name, value]) => [name, formatValue(value)]));
}
function formatUnknown(value) {
    return value instanceof src_1.ValueWrapper ? formatValue(value) : value;
}
//# sourceMappingURL=shared.js.map