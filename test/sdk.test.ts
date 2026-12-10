import test from "node:test";
import assert from "node:assert/strict";
import {
  ColumnType,
  ErrorCode,
  HostAddress,
  NDate,
  NebulaClient,
  ResultSet,
  ValueWrapper,
  gqlEscape,
  parseAddresses,
} from "../src";

function i32(values: number[]): Buffer {
  const data = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => data.writeInt32LE(value, index * 4));
  return data;
}

function strings(values: string[]): Buffer {
  const data = Buffer.alloc(values.length * 16);
  values.forEach((value, index) => {
    const encoded = Buffer.from(value);
    data.writeInt32LE(encoded.length, index * 16);
    encoded.copy(data, index * 16 + 4);
  });
  return data;
}

test("decodes the vector result format used by sdk-java", () => {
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
            { valueType: Buffer.from([ColumnType.INT32]) },
            { valueType: Buffer.from([ColumnType.STRING]) },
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
  const result = new ResultSet(response);
  assert.equal(result.isSucceeded(), true);
  assert.equal(result.rowSize(), 2n);
  assert.deepEqual(result.getColumnNames(), ["number", "name"]);
  const first = result.next();
  assert.equal(first.get("number").asInt(), 7);
  assert.equal(first.get("name").asString(), "nebula");
  const second = result.next();
  assert.equal(second.get(0).asInt(), 42);
  assert.equal(second.get(1).asString(), "星云");
  assert.equal(result.hasNext(), false);
  assert.equal(result.getLatency(), 123n);
  assert.equal(result.getExtraInfo().getCursor(), "next");
});

test("preserves 64-bit values as bigint", () => {
  const value = new ValueWrapper(9_007_199_254_740_993n, ColumnType.INT64);
  assert.equal(value.isLong(), true);
  assert.equal(value.asLong(), 9_007_199_254_740_993n);
  assert.throws(() => value.asString());
});

test("decodes graph nodes, properties, and nested lists", () => {
  const sized = (value: string) => {
    const bytes = Buffer.from(value);
    const data = Buffer.alloc(2 + bytes.length);
    data.writeInt16LE(bytes.length);
    bytes.copy(data, 2);
    return data;
  };
  const nodeType = Buffer.concat([
    Buffer.from([ColumnType.NODE]),
    i32([1]),
    i32([7]),
    Buffer.from([2, 0]),
    i32([1]),
    sized("name"),
    Buffer.from([ColumnType.STRING]),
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
            { valueType: Buffer.from([ColumnType.LIST, ColumnType.INT32]) },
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
  const row = new ResultSet(response).next();
  const node = row.get("n").asNode();
  assert.equal(node.getId(), nodeId);
  assert.equal(node.getGraph(), "social");
  assert.equal(node.getType(), "person");
  assert.deepEqual(node.getLabels(), ["Person"]);
  assert.equal(node.getProperties().get("name")?.asString(), "Nicole");
  assert.deepEqual(
    row
      .get("values")
      .asList()
      .map((v) => v.asInt()),
    [3, 5],
  );
});

test("validates and formats addresses including IPv6", () => {
  const addresses = parseAddresses("127.0.0.1:9669,[::1]:9670");
  assert.deepEqual(addresses.map(String), ["127.0.0.1:9669", "[::1]:9670"]);
  assert.throws(() => new HostAddress("localhost", 70000));
  assert.throws(() => parseAddresses("localhost"));
});

test("exposes Java-compatible data helpers and builders", () => {
  assert.equal(new NDate(2026, 12, 10).toString(), "2026-12-10");
  assert.equal(gqlEscape('a`b\\c"d'), 'a\\`b\\\\c\\"d');
  const builder = NebulaClient.builder("localhost:9669", "root", "password")
    .withConnectTimeoutMills(5000)
    .withRequestTimeoutMills(30000)
    .withScanParallel(4);
  assert.equal(builder.options.connectTimeoutMills, 5000);
  assert.equal(builder.options.requestTimeoutMills, 30000);
  assert.equal(ErrorCode.SUCCESSFUL_COMPLETION, "00000");
});
