"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const src_1 = require("../src");
function i32(values) {
    const data = Buffer.alloc(values.length * 4);
    values.forEach((value, index) => data.writeInt32LE(value, index * 4));
    return data;
}
function strings(values) {
    const data = Buffer.alloc(values.length * 16);
    values.forEach((value, index) => {
        const encoded = Buffer.from(value);
        data.writeInt32LE(encoded.length, index * 16);
        encoded.copy(data, index * 16 + 4);
    });
    return data;
}
(0, node_test_1.default)("decodes the vector result format used by sdk-java", () => {
    const response = {
        status: { code: Buffer.from("00000"), message: Buffer.alloc(0) },
        result: {
            meta: {
                numRecords: "2",
                numBatches: 1,
                timeZoneOffset: 480,
                isLittleEndian: true,
                rowType: {
                    numColumns: 2,
                    columnNames: ["number", "name"],
                    columnTypes: [
                        { valueType: Buffer.from([src_1.ColumnType.INT32]) },
                        { valueType: Buffer.from([src_1.ColumnType.STRING]) },
                    ],
                },
                graphSchema: [],
            },
            batch: [
                {
                    vectors: [
                        {
                            commonMetaData: { numRecords: 2, vectorContentType: 0x102 },
                            vectorData: i32([7, 42]),
                            nullBitMap: Buffer.alloc(0),
                            specialMetaData: Buffer.alloc(0),
                            nestedVectors: [],
                        },
                        {
                            commonMetaData: { numRecords: 2, vectorContentType: 0x102 },
                            vectorData: strings(["nebula", "星云"]),
                            nullBitMap: Buffer.alloc(0),
                            specialMetaData: Buffer.alloc(0),
                            nestedVectors: [],
                        },
                    ],
                },
            ],
        },
        summary: { elapsedTime: { totalServerTimeUs: "123" }, queryStats: {} },
        cursor: Buffer.from("next"),
    };
    const result = new src_1.ResultSet(response);
    strict_1.default.equal(result.isSucceeded(), true);
    strict_1.default.equal(result.rowSize(), 2n);
    strict_1.default.deepEqual(result.getColumnNames(), ["number", "name"]);
    const first = result.next();
    strict_1.default.equal(first.get("number").asInt(), 7);
    strict_1.default.equal(first.get("name").asString(), "nebula");
    const second = result.next();
    strict_1.default.equal(second.get(0).asInt(), 42);
    strict_1.default.equal(second.get(1).asString(), "星云");
    strict_1.default.equal(result.hasNext(), false);
    strict_1.default.equal(result.getLatency(), 123n);
    strict_1.default.equal(result.getExtraInfo().getCursor(), "next");
});
(0, node_test_1.default)("preserves 64-bit values as bigint", () => {
    const value = new src_1.ValueWrapper(9007199254740993n, src_1.ColumnType.INT64);
    strict_1.default.equal(value.isLong(), true);
    strict_1.default.equal(value.asLong(), 9007199254740993n);
    strict_1.default.throws(() => value.asString());
});
(0, node_test_1.default)("decodes graph nodes, properties, and nested lists", () => {
    const sized = (value) => {
        const bytes = Buffer.from(value);
        const data = Buffer.alloc(2 + bytes.length);
        data.writeInt16LE(bytes.length);
        bytes.copy(data, 2);
        return data;
    };
    const nodeType = Buffer.concat([
        Buffer.from([src_1.ColumnType.NODE]),
        i32([1]),
        i32([7]),
        Buffer.from([2, 0]),
        i32([1]),
        sized("name"),
        Buffer.from([src_1.ColumnType.STRING]),
    ]);
    const nodeMeta = Buffer.concat([
        i32([1]),
        sized("name"),
        i32([1]),
        i32([7]),
        Buffer.from([2, 0]),
        i32([1]),
        i32([0]),
    ]);
    const nodeId = (2n << 48n) | 123n;
    const nodeHeader = Buffer.alloc(16);
    nodeHeader.writeBigInt64LE(nodeId);
    nodeHeader.writeInt32LE(7, 8);
    const listHeader = Buffer.alloc(8);
    listHeader.writeUInt32LE(0, 0);
    listHeader.writeUInt32LE(2, 4);
    const response = {
        status: { code: Buffer.from("00000"), message: Buffer.alloc(0) },
        result: {
            meta: {
                numRecords: "1",
                numBatches: 1,
                timeZoneOffset: 0,
                isLittleEndian: true,
                rowType: {
                    numColumns: 2,
                    columnNames: ["n", "values"],
                    columnTypes: [
                        { valueType: nodeType },
                        { valueType: Buffer.from([src_1.ColumnType.LIST, src_1.ColumnType.INT32]) },
                    ],
                },
                graphSchema: [
                    {
                        graphId: 7,
                        graphName: Buffer.from("social"),
                        nodeType: [
                            {
                                nodeTypeId: 2,
                                nodeTypeName: Buffer.from("person"),
                                label: [Buffer.from("Person")],
                            },
                        ],
                        edgeType: [],
                    },
                ],
            },
            batch: [
                {
                    vectors: [
                        {
                            commonMetaData: { numRecords: 1, vectorContentType: 0x102 },
                            vectorData: nodeHeader,
                            specialMetaData: nodeMeta,
                            nullBitMap: Buffer.alloc(0),
                            nestedVectors: [
                                {
                                    commonMetaData: { numRecords: 1, vectorContentType: 0x102 },
                                    vectorData: strings(["Nicole"]),
                                    specialMetaData: Buffer.alloc(0),
                                    nullBitMap: Buffer.alloc(0),
                                    nestedVectors: [],
                                },
                            ],
                        },
                        {
                            commonMetaData: { numRecords: 1, vectorContentType: 0x102 },
                            vectorData: listHeader,
                            specialMetaData: Buffer.alloc(0),
                            nullBitMap: Buffer.alloc(0),
                            nestedVectors: [
                                {
                                    commonMetaData: { numRecords: 2, vectorContentType: 0x102 },
                                    vectorData: i32([3, 5]),
                                    specialMetaData: Buffer.alloc(0),
                                    nullBitMap: Buffer.alloc(0),
                                    nestedVectors: [],
                                },
                            ],
                        },
                    ],
                },
            ],
        },
    };
    const row = new src_1.ResultSet(response).next();
    const node = row.get("n").asNode();
    strict_1.default.equal(node.getId(), nodeId);
    strict_1.default.equal(node.getGraph(), "social");
    strict_1.default.equal(node.getType(), "person");
    strict_1.default.deepEqual(node.getLabels(), ["Person"]);
    strict_1.default.equal(node.getProperties().get("name")?.asString(), "Nicole");
    strict_1.default.deepEqual(row
        .get("values")
        .asList()
        .map((v) => v.asInt()), [3, 5]);
});
(0, node_test_1.default)("validates and formats addresses including IPv6", () => {
    const addresses = (0, src_1.parseAddresses)("127.0.0.1:9669,[::1]:9670");
    strict_1.default.deepEqual(addresses.map(String), ["127.0.0.1:9669", "[::1]:9670"]);
    strict_1.default.throws(() => new src_1.HostAddress("localhost", 70000));
    strict_1.default.throws(() => (0, src_1.parseAddresses)("localhost"));
});
(0, node_test_1.default)("exposes Java-compatible data helpers and builders", () => {
    strict_1.default.equal(new src_1.NDate(2026, 12, 10).toString(), "2026-12-10");
    strict_1.default.equal((0, src_1.gqlEscape)('a`b\\c"d'), 'a\\`b\\\\c\\"d');
    const builder = src_1.NebulaClient.builder("localhost:9669", "root", "password")
        .withConnectTimeoutMills(5000)
        .withRequestTimeoutMills(30000)
        .withScanParallel(4);
    strict_1.default.equal(builder.options.connectTimeoutMills, 5000);
    strict_1.default.equal(builder.options.requestTimeoutMills, 30000);
    strict_1.default.equal(src_1.ErrorCode.SUCCESSFUL_COMPLETION, "00000");
});
//# sourceMappingURL=sdk.test.js.map