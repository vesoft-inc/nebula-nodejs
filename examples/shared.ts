import { Edge, NebulaClient, Node, Path, ResultRecord, ResultSet, ValueWrapper } from "../src";

export interface ExampleConfig {
  address: string;
  user: string;
  password: string;
  graph: string;
  connectTimeoutMs: number;
  requestTimeoutMs: number;
}

export function loadConfig(): ExampleConfig {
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

export async function createClient(config = loadConfig()): Promise<NebulaClient> {
  return NebulaClient.builder(config.address, config.user, config.password)
    .withConnectTimeoutMills(config.connectTimeoutMs)
    .withRequestTimeoutMills(config.requestTimeoutMs)
    .build();
}

export function ensureSucceeded(result: ResultSet, statement: string): void {
  if (!result.isSucceeded()) {
    throw new Error(
      `Statement failed (${result.getErrorCode()}): ${result.getErrorMessage()}\n${statement}`,
    );
  }
}

export function printResult(result: ResultSet): void {
  ensureSucceeded(result, "query");
  const columns = result.getColumnNames();
  console.log(`columns: ${columns.join(", ")}`);
  console.log(`rows: ${result.rowSize()}, latency: ${result.getLatency()} us`);
  for (const row of result) {
    console.log(formatRecord(row, columns));
  }
}

export function formatRecord(
  record: ResultRecord,
  columns: string[] = [],
): Record<string, unknown> {
  return Object.fromEntries(
    record.values().map((value, index) => [columns[index] ?? String(index), formatValue(value)]),
  );
}

export function formatValue(wrapper: ValueWrapper): unknown {
  if (wrapper.isNull()) return null;
  const value = wrapper.getValue();
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Node) {
    return {
      id: value.getId().toString(),
      graph: value.getGraph(),
      type: value.getType(),
      labels: value.getLabels(),
      properties: formatProperties(value.getProperties()),
    };
  }
  if (value instanceof Edge) {
    return {
      src: value.getSrcId().toString(),
      dst: value.getDstId().toString(),
      rank: value.getRank().toString(),
      graph: value.getGraph(),
      type: value.getType(),
      properties: formatProperties(value.getProperties()),
    };
  }
  if (value instanceof Path) return value.values().map(formatValue);
  if (value instanceof ValueWrapper) return formatValue(value);
  if (Array.isArray(value)) return value.map((item) => formatUnknown(item));
  if (value instanceof Set) return [...value].map((item) => formatUnknown(item));
  if (value instanceof Map) {
    return Object.fromEntries(
      [...value].map(([key, item]) => [String(formatUnknown(key)), formatUnknown(item)]),
    );
  }
  if (typeof value === "object" && value !== null && "toString" in value) {
    return String(value);
  }
  return value;
}

export function readPositiveInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw) return defaultValue;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function formatProperties(properties: Map<string, ValueWrapper>): Record<string, unknown> {
  return Object.fromEntries([...properties].map(([name, value]) => [name, formatValue(value)]));
}

function formatUnknown(value: unknown): unknown {
  return value instanceof ValueWrapper ? formatValue(value) : value;
}
