<<<<<<< HEAD
# nebula-nodejs
nebula-nodejs
=======
# NebulaGraph Node.js SDK for NebulaGraph 5

## 环境

- Node.js 18 或更高版本
- NebulaGraph 5.x

```bash
npm install
npm run build
```

## Examples

示例与 Java SDK 的 `GraphClientExample`、`NebulaPoolExample` 对应，但按用途拆成了独立文件：

- `examples/basic-client.ts`：直接连接、查询节点和边、遍历结果。
- `examples/setup-nba.ts`：创建 Java 示例使用的 graph type、graph 和示例数据。该示例会修改服务端数据。
- `examples/streaming-query.ts`：流式读取大量结果并正确关闭流。
- `examples/pool-concurrency.ts`：使用连接池并发执行查询。
- `examples/scan.ts`：通过 cursor scan 扫描节点和边。

所有示例都从环境变量读取连接信息：

```bash
export NEBULA_ADDRESS="127.0.0.1:9669"
export NEBULA_USER="root"
export NEBULA_PASSWORD="your-password"
export NEBULA_GRAPH="nba"
```

然后执行所需示例：

```bash
npm run example:basic
npm run example:streaming
npm run example:pool
npm run example:scan

# 会执行 DDL/DML，确认允许修改服务端后再运行
npm run example:setup
```

流式行数、连接池并发度和扫描类型可以额外配置：

```bash
NEBULA_STREAM_ROWS=100000 npm run example:streaming
NEBULA_PARALLEL=50 NEBULA_POOL_SIZE=10 npm run example:pool
NEBULA_NODE_TYPE=node_type_player \
NEBULA_EDGE_TYPE=edge_type_follow \
npm run example:scan
```

## 直接使用客户端

```ts
import { NebulaClient } from "@vesoft/nebula-nodejs";

const client = await NebulaClient.builder("127.0.0.1:9669,127.0.0.2:9669", "root", "nebula")
  .withConnectTimeoutMills(5000)
  .withRequestTimeoutMills(30000)
  .build();

try {
  const result = await client.execute("USE nba MATCH (v:player) RETURN v.id, v.name");
  if (!result.isSucceeded()) {
    throw new Error(`${result.getErrorCode()}: ${result.getErrorMessage()}`);
  }
  for (const row of result) {
    console.log(row.get("v.id").getValue(), row.get("v.name").asString());
  }
} finally {
  await client.close();
}
```

`INT64`/`UINT64`、节点 ID、边 ID、rank 和 session ID 均使用 `bigint`，不会因 JavaScript `number` 的精度限制丢失数据。

## 连接池

```ts
import { NebulaPool } from "@vesoft/nebula-nodejs";

const pool = await NebulaPool.builder("127.0.0.1:9669", "root", "password")
  .withMaxClientSize(10)
  .withMinClientSize(1)
  .withConnectTimeoutMills(5000)
  .withRequestTimeoutMills(30000)
  .withBlockWhenExhausted(true)
  .withMaxWaitMills(60000)
  .withGraph("nba")
  .build();

const client = await pool.getClient();
try {
  const result = await client.execute("MATCH (v) RETURN v LIMIT 10");
  console.log(result.rowSize());
} finally {
  await pool.returnClient(client);
  await pool.close();
}
```

## 流式查询

```ts
const stream = await client.streamingExecute("MATCH (v) RETURN v");
try {
  for await (const row of stream) {
    console.log(row.get(0).getValue());
  }
  if (!stream.isSucceeded()) throw stream.getError();
} finally {
  if (!stream.isDone()) stream.close();
}
```

同一个客户端同时只允许一个未消费完的流式结果；必须读完或调用 `close()` 后才能执行下一条语句，也不能在流未结束时把客户端归还连接池。

## 扫描

```ts
const nodes = await client.scanNode("nba", "player", {
  properties: ["name", "age"],
  batchSize: 1000,
  // parts: [1, 2],
  // schema: "public",
});

while (nodes.hasNext()) {
  const batch = await nodes.next();
  for (const row of batch.getTableRows()) console.log(row.getValues());
}
```

`scanEdge` 的用法相同。没有传 `parts` 时，客户端通过 `show_partitions()` 获取分区；没有传 `properties` 时返回全部属性。

## TLS / mTLS

```ts
const client = await NebulaClient.builder("graph.example.com:9669", "root", "password")
  .withEnableTls(true)
  .withTlsCa("/path/to/ca.pem")
  .withTlsCert("/path/to/client.cert", "/path/to/client-private.key") // 仅 mTLS 需要
  .build();
```

开发环境可以使用 `.withDisableVerifyServerCert(true)` 跳过服务端证书身份校验，不建议在生产环境启用。

## 数据类型

SDK 解码并导出 `ValueWrapper`、`Node`、`Edge`、`Path`、`NRecord`、`EmbeddingVector`、`NDate`、`NTime`、`NZonedTime`、`NDateTime`、`NZonedDateTime`、`NDuration`、`NPoint`、`NLineString`、`NPolygon`、`Set` 和 `Map`。`ValueWrapper` 提供与 Java SDK 对应的 `isXxx()` 和 `asXxx()` 方法。

## 验证

```bash
npm test
```

单元测试直接构造 NebulaGraph 5.x 向量批协议数据，验证解码和公共 API。连接真实集群的集成测试需要提供可用的 graphd 地址和账号。

真实集群集成测试从环境变量读取凭据，不会把密码写入文件：

```bash
NEBULA_TEST_HOST="127.0.0.1:9669" \
NEBULA_TEST_USER="root" \
NEBULA_TEST_PASSWORD="your-password" \
npm run test:integration
```
>>>>>>> eb0357e (nebula-nodejs sdk)
