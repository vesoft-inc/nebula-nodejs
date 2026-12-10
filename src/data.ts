import { InvalidValueError } from "./errors";

export enum ColumnType {
  NODE = 0x01,
  EDGE = 0x02,
  NULL = 0x03,
  BOOL = 0x04,
  INT8 = 0x05,
  UINT8 = 0x06,
  INT16 = 0x07,
  UINT16 = 0x08,
  INT32 = 0x09,
  UINT32 = 0x0a,
  INT64 = 0x0b,
  UINT64 = 0x0c,
  FLOAT32 = 0x0d,
  FLOAT64 = 0x0e,
  STRING = 0x10,
  LIST = 0x11,
  PATH = 0x12,
  RECORD = 0x13,
  EMBEDDING_VECTOR = 0x14,
  LOCAL_TIME = 0x15,
  DURATION = 0x16,
  DATE = 0x17,
  LOCAL_DATETIME = 0x18,
  ZONED_TIME = 0x19,
  ZONED_DATETIME = 0x20,
  REFERENCE = 0x21,
  DECIMAL = 0x22,
  GEOGRAPHY = 0x24,
  SET = 0x25,
  MAP = 0x26,
  ANY = 0xfe,
  INVALID = 0xff,
}

const TYPE_NAMES: Partial<Record<ColumnType, string>> = {
  [ColumnType.NULL]: "NULL",
  [ColumnType.BOOL]: "BOOLEAN",
  [ColumnType.INT8]: "INT8",
  [ColumnType.UINT8]: "UINT8",
  [ColumnType.INT16]: "INT16",
  [ColumnType.UINT16]: "UINT16",
  [ColumnType.INT32]: "INT32",
  [ColumnType.UINT32]: "UINT32",
  [ColumnType.INT64]: "INT64",
  [ColumnType.UINT64]: "UINT64",
  [ColumnType.FLOAT32]: "FLOAT",
  [ColumnType.FLOAT64]: "DOUBLE",
  [ColumnType.STRING]: "STRING",
  [ColumnType.NODE]: "NODE",
  [ColumnType.EDGE]: "EDGE",
  [ColumnType.LIST]: "LIST",
  [ColumnType.EMBEDDING_VECTOR]: "VECTOR",
  [ColumnType.DURATION]: "DURATION",
  [ColumnType.LOCAL_TIME]: "LOCAL_TIME",
  [ColumnType.LOCAL_DATETIME]: "LOCAL_DATETIME",
  [ColumnType.ZONED_TIME]: "ZONED_TIME",
  [ColumnType.ZONED_DATETIME]: "ZONED_DATETIME",
  [ColumnType.DATE]: "DATE",
  [ColumnType.RECORD]: "RECORD",
  [ColumnType.PATH]: "PATH",
  [ColumnType.DECIMAL]: "DECIMAL",
  [ColumnType.ANY]: "ANY",
  [ColumnType.GEOGRAPHY]: "GEOGRAPHY",
  [ColumnType.SET]: "SET",
  [ColumnType.MAP]: "MAP",
};

export class HostAddress {
  constructor(
    public readonly host: string,
    public readonly port: number,
  ) {
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535)
      throw new Error("invalid host address");
  }
  getHost(): string {
    return this.host;
  }
  getPort(): number {
    return this.port;
  }
  toString(): string {
    return this.host.includes(":") ? `[${this.host}]:${this.port}` : `${this.host}:${this.port}`;
  }
}

export class NDate {
  constructor(
    public readonly year: number,
    public readonly month: number,
    public readonly day: number,
  ) {}
  getYear(): number {
    return this.year;
  }
  getMonth(): number {
    return this.month;
  }
  getDay(): number {
    return this.day;
  }
  toString(): string {
    return `${padSigned(this.year, 4)}-${pad(this.month)}-${pad(this.day)}`;
  }
}
export class NTime {
  constructor(
    public readonly hour: number,
    public readonly minute: number,
    public readonly second: number,
    public readonly microsecond = 0,
  ) {}
  getHour(): number {
    return this.hour;
  }
  getMinute(): number {
    return this.minute;
  }
  getSecond(): number {
    return this.second;
  }
  getMicrosec(): number {
    return this.microsecond;
  }
  toString(): string {
    return `${pad(this.hour)}:${pad(this.minute)}:${pad(this.second)}.${String(this.microsecond).padStart(6, "0")}`;
  }
}
export class NZonedTime extends NTime {
  constructor(
    hour: number,
    minute: number,
    second: number,
    microsecond: number,
    public readonly offsetMinutes: number,
  ) {
    super(hour, minute, second, microsecond);
  }
  getOffset(): number {
    return this.offsetMinutes;
  }
  override toString(): string {
    return `${super.toString()}${formatOffset(this.offsetMinutes)}`;
  }
}
export class NDateTime extends NDate {
  constructor(
    year: number,
    month: number,
    day: number,
    public readonly hour: number,
    public readonly minute: number,
    public readonly second: number,
    public readonly microsecond = 0,
  ) {
    super(year, month, day);
  }
  getHour(): number {
    return this.hour;
  }
  getMinute(): number {
    return this.minute;
  }
  getSecond(): number {
    return this.second;
  }
  getMicrosec(): number {
    return this.microsecond;
  }
  override toString(): string {
    return `${super.toString()}T${pad(this.hour)}:${pad(this.minute)}:${pad(this.second)}.${String(this.microsecond).padStart(6, "0")}`;
  }
}
export class NZonedDateTime extends NDateTime {
  constructor(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    microsecond: number,
    public readonly offsetMinutes: number,
  ) {
    super(year, month, day, hour, minute, second, microsecond);
  }
  getOffset(): number {
    return this.offsetMinutes;
  }
  override toString(): string {
    return `${super.toString()}${formatOffset(this.offsetMinutes)}`;
  }
}
export class NDuration {
  constructor(
    public readonly monthBased: boolean,
    public readonly year: number,
    public readonly month: number,
    public readonly day: number,
    public readonly hour: number,
    public readonly minute: number,
    public readonly second: number,
    public readonly microsecond: number,
  ) {}
  isMonthBased(): boolean {
    return this.monthBased;
  }
  getYear(): number {
    return this.year;
  }
  getMonth(): number {
    return this.month;
  }
  getDay(): number {
    return this.day;
  }
  getHour(): number {
    return this.hour;
  }
  getMinute(): number {
    return this.minute;
  }
  getSecond(): number {
    return this.second;
  }
  getMicrosecond(): number {
    return this.microsecond;
  }
  toString(): string {
    return this.monthBased
      ? `P${this.year}Y${this.month}M`
      : `P${this.day}DT${this.hour}H${this.minute}M${this.second}.${String(this.microsecond).padStart(6, "0")}S`;
  }
}

export enum GeoShape {
  Point = 0,
  LineString = 4,
  Polygon = 8,
}
export abstract class Geography {
  constructor(public readonly shape: GeoShape) {}
  getShape(): GeoShape {
    return this.shape;
  }
}
export class NPoint extends Geography {
  constructor(
    public readonly x: number,
    public readonly y: number,
  ) {
    super(GeoShape.Point);
  }
  getLng(): number {
    return this.x;
  }
  getLat(): number {
    return this.y;
  }
  toString(): string {
    return `POINT(${formatDouble(this.x)} ${formatDouble(this.y)})`;
  }
}
export class NLineString extends Geography {
  constructor(public readonly points: NPoint[]) {
    super(GeoShape.LineString);
  }
  getPoints(): NPoint[] {
    return this.points;
  }
  toString(): string {
    return `LINESTRING(${this.points.map((p) => `${formatDouble(p.x)} ${formatDouble(p.y)}`).join(",")})`;
  }
}
export class NPolygon extends Geography {
  constructor(public readonly loops: NPoint[][]) {
    super(GeoShape.Polygon);
  }
  getLoops(): NPoint[][] {
    return this.loops;
  }
  getLoopNum(): number {
    return this.loops.length;
  }
  toString(): string {
    return `POLYGON(${this.loops.map((l) => `(${l.map((p) => `${formatDouble(p.x)} ${formatDouble(p.y)}`).join(",")})`).join(",")})`;
  }
}

export class EmbeddingVector {
  constructor(
    public readonly dim: number,
    public readonly values: number[],
  ) {}
  getDim(): number {
    return this.dim;
  }
  getValues(): number[] {
    return this.values;
  }
  size(): number {
    return this.values.length;
  }
  toString(): string {
    return `[${this.values.join(", ")}]`;
  }
}

export class NRecord {
  constructor(public readonly values: Map<string, ValueWrapper>) {}
  containsKey(key: string): boolean {
    return this.values.has(key);
  }
  getValue(key: string): ValueWrapper | undefined {
    return this.values.get(key);
  }
  isEmpty(): boolean {
    return this.values.size === 0;
  }
  size(): number {
    return this.values.size;
  }
  getValuesMap(): Map<string, ValueWrapper> {
    return this.values;
  }
  toString(): string {
    return `{${[...this.values].map(([k, v]) => `${k}:${v}`).join(",")}}`;
  }
}

export class Node {
  decodeType?: string;
  constructor(
    public readonly graphId: number,
    public readonly nodeTypeId: number,
    public readonly id: bigint,
    public readonly properties: Map<string, ValueWrapper>,
    public readonly graph: string,
    public readonly type: string,
    public readonly labels: string[],
  ) {}
  getGraph(): string {
    return this.graph;
  }
  getType(): string {
    return this.type;
  }
  getNodeTypeId(): number {
    return this.nodeTypeId;
  }
  getLabels(): string[] {
    return this.labels;
  }
  getId(): bigint {
    return this.id;
  }
  getColumnNames(): string[] {
    return [...this.properties.keys()];
  }
  getValues(): ValueWrapper[] {
    return [...this.properties.values()];
  }
  getProperties(): Map<string, ValueWrapper> {
    return this.properties;
  }
  toString(): string {
    return `(${this.id}@${this.type}:${this.labels.join("&")}{${propsToString(this.properties)}})`;
  }
}

export enum Direction {
  OUTGOING = "OUTGOING",
  INCOMING = "INCOMING",
  UNDIRECTED = "UNDIRECTED",
  KNOWN = "KNOWN",
}
export class Edge {
  decodeType?: string;
  readonly direction: Direction;
  readonly srcId: bigint;
  readonly dstId: bigint;
  constructor(
    public readonly graphId: number,
    public readonly edgeTypeId: number,
    public readonly rank: bigint,
    srcId: bigint,
    dstId: bigint,
    public readonly properties: Map<string, ValueWrapper>,
    public readonly graph: string,
    public readonly type: string,
    public readonly labels: string[],
  ) {
    const bits = (edgeTypeId >>> 30) & 3;
    this.direction =
      bits === 0 ? Direction.OUTGOING : bits === 1 ? Direction.INCOMING : Direction.UNDIRECTED;
    this.srcId = this.direction === Direction.INCOMING ? dstId : srcId;
    this.dstId = this.direction === Direction.INCOMING ? srcId : dstId;
  }
  getGraph(): string {
    return this.graph;
  }
  getType(): string {
    return this.type;
  }
  getEdgeTypeId(): number {
    return this.edgeTypeId;
  }
  isDirected(): boolean {
    return this.direction !== Direction.UNDIRECTED;
  }
  getLabels(): string[] {
    return this.labels;
  }
  getSrcId(): bigint {
    return this.srcId;
  }
  getDstId(): bigint {
    return this.dstId;
  }
  getRank(): bigint {
    return this.rank;
  }
  getColumnNames(): string[] {
    return [...this.properties.keys()];
  }
  getPropertyValues(): ValueWrapper[] {
    return [...this.properties.values()];
  }
  getProperties(): Map<string, ValueWrapper> {
    return this.properties;
  }
  toString(): string {
    return `[${this.srcId}->${this.dstId}@${this.type}:${this.labels.join("&")}@${this.rank}{${propsToString(this.properties)}}]`;
  }
}

export class Path {
  constructor(private readonly elements: ValueWrapper[]) {}
  nodes(): Node[] {
    return this.elements.filter((v) => v.isNode()).map((v) => v.asNode());
  }
  edges(): Edge[] {
    return this.elements.filter((v) => v.isEdge()).map((v) => v.asEdge());
  }
  values(): ValueWrapper[] {
    return this.elements;
  }
  toString(): string {
    return `<${this.elements.join(",")}>`;
  }
}

export class ValueWrapper<T = unknown> {
  constructor(
    private readonly value: T,
    private readonly type: ColumnType,
  ) {}
  getDataType(): ColumnType {
    return this.type;
  }
  getDataTypeString(): string {
    const name = TYPE_NAMES[this.type];
    if (!name) throw new Error(`Unknown data type: ${this.type}`);
    return name;
  }
  getValue(): T {
    return this.value;
  }
  isNull(): boolean {
    return this.value == null;
  }
  isBoolean(): boolean {
    return this.type === ColumnType.BOOL;
  }
  isLong(): boolean {
    return this.type === ColumnType.INT64 || this.type === ColumnType.UINT64;
  }
  isInt(): boolean {
    return [
      ColumnType.INT8,
      ColumnType.UINT8,
      ColumnType.INT16,
      ColumnType.UINT16,
      ColumnType.INT32,
      ColumnType.UINT32,
    ].includes(this.type);
  }
  isFloat(): boolean {
    return this.type === ColumnType.FLOAT32;
  }
  isDouble(): boolean {
    return this.type === ColumnType.FLOAT64;
  }
  isString(): boolean {
    return this.type === ColumnType.STRING;
  }
  isList(): boolean {
    return this.type === ColumnType.LIST;
  }
  isVector(): boolean {
    return this.type === ColumnType.EMBEDDING_VECTOR;
  }
  isNode(): boolean {
    return this.type === ColumnType.NODE;
  }
  isEdge(): boolean {
    return this.type === ColumnType.EDGE;
  }
  isLocalTime(): boolean {
    return this.type === ColumnType.LOCAL_TIME;
  }
  isZonedTime(): boolean {
    return this.type === ColumnType.ZONED_TIME;
  }
  isLocalDateTime(): boolean {
    return this.type === ColumnType.LOCAL_DATETIME;
  }
  isZonedDateTime(): boolean {
    return this.type === ColumnType.ZONED_DATETIME;
  }
  isDate(): boolean {
    return this.type === ColumnType.DATE;
  }
  isRecord(): boolean {
    return this.type === ColumnType.RECORD;
  }
  isDuration(): boolean {
    return this.type === ColumnType.DURATION;
  }
  isPath(): boolean {
    return this.type === ColumnType.PATH;
  }
  isDecimal(): boolean {
    return this.type === ColumnType.DECIMAL;
  }
  isGeography(): boolean {
    return this.type === ColumnType.GEOGRAPHY;
  }
  isSet(): boolean {
    return this.type === ColumnType.SET;
  }
  isMap(): boolean {
    return this.type === ColumnType.MAP;
  }
  asBoolean(): boolean {
    return this.as(ColumnType.BOOL);
  }
  asInt(): number {
    if (!this.isInt()) this.invalid("integer");
    return this.value as number;
  }
  asLong(): bigint {
    if (!this.isLong()) this.invalid("long");
    return this.value as bigint;
  }
  asFloat(): number {
    return this.as(ColumnType.FLOAT32);
  }
  asDouble(): number {
    return this.as(ColumnType.FLOAT64);
  }
  asString(): string {
    return this.as(ColumnType.STRING);
  }
  asList(): ValueWrapper[] {
    return this.as(ColumnType.LIST);
  }
  asVector(): EmbeddingVector {
    return this.as(ColumnType.EMBEDDING_VECTOR);
  }
  asNode(): Node {
    return this.as(ColumnType.NODE);
  }
  asEdge(): Edge {
    return this.as(ColumnType.EDGE);
  }
  asLocalTime(): NTime {
    return this.as(ColumnType.LOCAL_TIME);
  }
  asZonedTime(): NZonedTime {
    return this.as(ColumnType.ZONED_TIME);
  }
  asDate(): NDate {
    return this.as(ColumnType.DATE);
  }
  asLocalDateTime(): NDateTime {
    return this.as(ColumnType.LOCAL_DATETIME);
  }
  asZonedDateTime(): NZonedDateTime {
    return this.as(ColumnType.ZONED_DATETIME);
  }
  asDuration(): NDuration {
    return this.as(ColumnType.DURATION);
  }
  asRecord(): NRecord {
    return this.as(ColumnType.RECORD);
  }
  asPath(): Path {
    return this.as(ColumnType.PATH);
  }
  asDecimal(): string {
    return this.as(ColumnType.DECIMAL);
  }
  asGeography(): Geography {
    return this.as(ColumnType.GEOGRAPHY);
  }
  asSet(): Set<ValueWrapper> {
    return this.as(ColumnType.SET);
  }
  asMap(): Map<ValueWrapper, ValueWrapper> {
    return this.as(ColumnType.MAP);
  }
  private as<R>(expected: ColumnType): R {
    if (this.type !== expected) this.invalid(TYPE_NAMES[expected] ?? String(expected));
    return this.value as unknown as R;
  }
  private invalid(expected: string): never {
    throw new InvalidValueError(`Value is ${this.getDataTypeString()}, not ${expected}`);
  }
  toString(): string {
    if (this.value == null) return "NULL";
    if (typeof this.value === "string") return `\"${this.value}\"`;
    return String(this.value);
  }
}

export class PlanInfoNode {
  constructor(
    public readonly id = "",
    public readonly name = "",
    public readonly details = "",
    public readonly timeMs = 0,
    public readonly rows = 0n,
    public readonly memoryKib = 0,
    public readonly blockedMs = 0,
    public readonly children: PlanInfoNode[] = [],
  ) {}
  getPlanId(): string {
    return this.id;
  }
  getId(): string {
    return this.id;
  }
  getName(): string {
    return this.name;
  }
  getDetails(): string {
    return this.details;
  }
  getTimeMs(): number {
    return this.timeMs;
  }
  getRows(): bigint {
    return this.rows;
  }
  getMemoryKib(): number {
    return this.memoryKib;
  }
  getBlockedMs(): number {
    return this.blockedMs;
  }
  getChildren(): PlanInfoNode[] {
    return this.children;
  }
}

export class ExtraInfo {
  cursor?: string;
  affectedNodes = 0n;
  affectedEdges = 0n;
  totalServerTimeUs = 0n;
  parseTimeUs = 0n;
  buildTimeUs = 0n;
  optimizeTimeUs = 0n;
  serializeTimeUs = 0n;
  numWarnings = 0n;
  numExportedRecords = 0n;
  exportPaths: string[] = [];
  getCursor(): string | undefined {
    return this.cursor;
  }
  getAffectedNodes(): bigint {
    return this.affectedNodes;
  }
  getAffectedEdges(): bigint {
    return this.affectedEdges;
  }
  getTotalServerTimeUs(): bigint {
    return this.totalServerTimeUs;
  }
  getParseTimeUs(): bigint {
    return this.parseTimeUs;
  }
  getBuildTimeUs(): bigint {
    return this.buildTimeUs;
  }
  getOptimizeTimeUs(): bigint {
    return this.optimizeTimeUs;
  }
  getSerializeTimeUs(): bigint {
    return this.serializeTimeUs;
  }
  getNumWarnings(): bigint {
    return this.numWarnings;
  }
  getNumExportedRecords(): bigint {
    return this.numExportedRecords;
  }
  getExportPaths(): string[] {
    return this.exportPaths;
  }
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
function formatDouble(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}
function padSigned(value: number, width: number): string {
  return value < 0 ? `-${String(-value).padStart(width, "0")}` : String(value).padStart(width, "0");
}
function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const n = Math.abs(minutes);
  return `${sign}${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
}
function propsToString(props: Map<string, ValueWrapper>): string {
  return [...props].map(([k, v]) => `${k}:${v}`).join(",");
}
