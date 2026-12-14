import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { NebulaClient, ScanEdgeResultIterator, ScanNodeResultIterator, TableRow } from "../src";

const host = process.env.NEBULA_TEST_HOST;
const user = process.env.NEBULA_TEST_USER;
const password = process.env.NEBULA_TEST_PASSWORD;
const tlsHost = process.env.NEBULA_TEST_TLS_HOST;
const requireAll = process.env.NEBULA_TEST_REQUIRE_ALL === "1";

async function execute(client: NebulaClient, statement: string) {
  const result = await client.execute(statement);
  assert.ok(result.isSucceeded(), `${statement}: ${result.getErrorMessage()}`);
  return result;
}

async function collect(
  scan: ScanNodeResultIterator | ScanEdgeResultIterator,
  expectedProperties: string[],
  batchLimit: number,
) {
  const rows: TableRow[] = [];
  let columns: string[] | undefined;
  try {
    for (let page = 0; scan.hasNext(); page++) {
      assert.ok(page < batchLimit, "scan did not finish within the expected number of pages");
      const batch = await scan.next();
      assert.deepEqual([...batch.getPropNames()].sort(), [...expectedProperties].sort());
      assert.equal(batch.isEmpty(), batch.getTableRows().length === 0);
      for (const result of batch.results) {
        if (result.isEmpty()) continue;
        columns ??= result.getColumnNames();
        assert.deepEqual(result.getColumnNames(), columns);
      }
      rows.push(...batch.getTableRows());
    }
    return { rows, columns: columns ?? [] };
  } finally {
    await scan.close();
  }
}

for (const endpoint of [
  { name: "graphd", host, tls: false },
  { name: "graphd with TLS", host: tlsHost, tls: true },
]) {
  test(
    `${endpoint.name}: scan node and edge properties, partitions, and cursor pages`,
    { skip: !requireAll && !(endpoint.host && user && password), timeout: 120_000 },
    async (t) => {
      assert.ok(
        endpoint.host && user && password,
        `missing connection settings for ${endpoint.name}`,
      );
      const builder = NebulaClient.builder(endpoint.host, user, password)
        .withConnectTimeoutMills(5000)
        .withRequestTimeoutMills(15000);
      if (endpoint.tls) {
        const ca = process.env.NEBULA_TEST_TLS_CA;
        const cert = process.env.NEBULA_TEST_TLS_CERT;
        const key = process.env.NEBULA_TEST_TLS_KEY;
        assert.ok(ca, "NEBULA_TEST_TLS_CA is required when NEBULA_TEST_TLS_HOST is set");
        if (requireAll) assert.ok(cert && key, "CI requires a TLS client certificate and key");
        assert.equal(
          Boolean(cert),
          Boolean(key),
          "configure both the TLS client certificate and key",
        );
        builder.withEnableTls(true).withTlsCa(ca);
        if (cert && key) builder.withTlsCert(cert, key);
      }

      const client = await builder.build();
      const suffix = randomBytes(6).toString("hex");
      const graph = `图_${suffix}`;
      const graphType = `scan_type_${suffix}`;
      let typeCreated = false;
      let graphCreated = false;
      t.after(async () => {
        try {
          if (graphCreated) await execute(client, `DROP GRAPH \`${graph}\``);
          if (typeCreated) await execute(client, `DROP GRAPH TYPE ${graphType}`);
        } finally {
          await client.close();
        }
      });

      const partitions = await execute(client, "CALL show_partitions() RETURN *");
      const parts = [
        ...new Set(
          [...partitions].map((row) => row.get("partition_id").asInt()).filter((id) => id > 0),
        ),
      ];
      assert.ok(parts.length > 0, "scan needs at least one data partition");
      const ids = Array.from({ length: parts.length + 1 }, (_, i) => i + 1);

      await execute(
        client,
        `CREATE GRAPH TYPE ${graphType} AS {
          NODE \`user\` (LABEL \`user\` {id INT32 PRIMARY KEY, \`姓名\` STRING, \`age\\t\` INT32}),
          EDGE \`edge\` (\`user\`)-[LABEL \`edge\` {likeness FLOAT64, \`type\\r\` STRING}]->(\`user\`)
        }`,
      );
      typeCreated = true;
      await execute(client, `CREATE GRAPH \`${graph}\` TYPED ${graphType}`);
      graphCreated = true;
      await execute(
        client,
        `USE \`${graph}\` INSERT OR REPLACE ${ids
          .map((id) => `(@\`user\`{id:${id}, \`姓名\`:"用户${id}", \`age\\t\`:${id + 20}})`)
          .join(",")}`,
      );
      await execute(
        client,
        `TABLE t{srcId,dstId,kind} = (1,2,"a"),(2,1,"b")
         USE \`${graph}\`
         FOR r IN t
         MATCH(src@\`user\`) WHERE src.id=r.srcId
         MATCH(dst@\`user\`) WHERE dst.id=r.dstId
         INSERT OR REPLACE (src)-[@\`edge\`{likeness:66.8, \`type\\r\`:r.kind}]->(dst)`,
      );

      await t.test("node projection with explicit, null, and empty properties", async () => {
        for (const [properties, expected] of [
          [
            ["id", "age\t"],
            ["id", "age\t"],
          ],
          [null, ["id", "姓名", "age\t"]],
          [[], ["id"]],
        ] as const) {
          const scan = await client.scanNode(graph, "user", {
            properties: properties && [...properties],
            batchSize: 1,
          });
          const { rows } = await collect(scan, [...expected], ids.length + 1);
          const nodes = rows.map((row) => row.getValues()[0].asNode().getProperties());
          const actualIds = nodes.map((node) => {
            assert.deepEqual([...node.keys()].sort(), [...expected].sort());
            const id = node.get("id")!.asInt();
            if (node.has("姓名")) assert.equal(node.get("姓名")!.asString(), `用户${id}`);
            if (node.has("age\t")) assert.equal(node.get("age\t")!.asInt(), id + 20);
            return id;
          });
          assert.deepEqual(
            actualIds.sort((a, b) => a - b),
            ids,
          );
        }
      });

      await t.test("edge projection with explicit, omitted, and empty properties", async () => {
        for (const [properties, expected] of [
          [["type\r"], ["type\r"]],
          [undefined, ["likeness", "type\r"]],
          [[], []],
        ] as const) {
          const scan = await client.scanEdge(graph, "edge", {
            properties: properties && [...properties],
            batchSize: 1,
          });
          const { rows, columns } = await collect(scan, [...expected], 3);
          const srcIndex = columns.indexOf("src");
          const dstIndex = columns.indexOf("dst");
          const edgeIndex = columns.indexOf("edge");
          assert.ok(
            srcIndex >= 0 && dstIndex >= 0 && edgeIndex >= 0,
            `Edge scan columns: ${columns}`,
          );
          const pairs = rows.map((row) => {
            const values = row.getValues();
            const from = values[srcIndex].asNode().getProperties().get("id")!.asInt();
            const to = values[dstIndex].asNode().getProperties().get("id")!.asInt();
            const props = values[edgeIndex].asEdge().getProperties();
            assert.deepEqual([...props.keys()].sort(), [...expected].sort());
            if (props.has("likeness")) assert.equal(props.get("likeness")!.asDouble(), 66.8);
            if (props.has("type\r"))
              assert.equal(props.get("type\r")!.asString(), from === 1 ? "a" : "b");
            return `${from}->${to}`;
          });
          assert.deepEqual(pairs.sort(), ["1->2", "2->1"]);
        }
      });

      await t.test("single partition returns and consumes a nonempty cursor", async () => {
        let candidate: number | undefined;
        for (const part of parts) {
          const page = await execute(
            client,
            `USE \`${graph}\` CALL cursor_node_scan("${graph}","user",list["id"],${part},"", 2) RETURN *`,
          );
          if (page.rowSize() === 2n) {
            candidate = part;
            break;
          }
        }
        assert.ok(candidate, "expected a partition with at least two nodes");
        const scan = await client.scanNode(graph, "user", {
          parts: [candidate],
          properties: [],
          batchSize: 1,
        });
        try {
          const batch = await scan.next();
          assert.equal(batch.getTableRows().length, 1);
          assert.ok(batch.results[0].getExtraInfo().getCursor());
          assert.equal(scan.hasNext(), true);
          const { rows: remaining } = await collect(scan, ["id"], ids.length);
          assert.ok(remaining.length > 0);
          const primaryKey = (row: TableRow) =>
            row.getValues()[0].asNode().getProperties().get("id")!.asInt();
          const seen = [...batch.getTableRows(), ...remaining].map(primaryKey);
          assert.equal(new Set(seen).size, seen.length);
        } finally {
          await scan.close();
        }
      });

      await assert.rejects(client.scanNode(`missing_${suffix}`, "user"), /graph .* does not exist/);
    },
  );
}
