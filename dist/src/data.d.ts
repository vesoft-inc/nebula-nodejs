export declare enum ColumnType {
    NODE = 1,
    EDGE = 2,
    NULL = 3,
    BOOL = 4,
    INT8 = 5,
    UINT8 = 6,
    INT16 = 7,
    UINT16 = 8,
    INT32 = 9,
    UINT32 = 10,
    INT64 = 11,
    UINT64 = 12,
    FLOAT32 = 13,
    FLOAT64 = 14,
    STRING = 16,
    LIST = 17,
    PATH = 18,
    RECORD = 19,
    EMBEDDING_VECTOR = 20,
    LOCAL_TIME = 21,
    DURATION = 22,
    DATE = 23,
    LOCAL_DATETIME = 24,
    ZONED_TIME = 25,
    ZONED_DATETIME = 32,
    REFERENCE = 33,
    DECIMAL = 34,
    GEOGRAPHY = 36,
    SET = 37,
    MAP = 38,
    ANY = 254,
    INVALID = 255
}
export declare class HostAddress {
    readonly host: string;
    readonly port: number;
    constructor(host: string, port: number);
    getHost(): string;
    getPort(): number;
    toString(): string;
}
export declare class NDate {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    constructor(year: number, month: number, day: number);
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    toString(): string;
}
export declare class NTime {
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly microsecond: number;
    constructor(hour: number, minute: number, second: number, microsecond?: number);
    getHour(): number;
    getMinute(): number;
    getSecond(): number;
    getMicrosec(): number;
    toString(): string;
}
export declare class NZonedTime extends NTime {
    readonly offsetMinutes: number;
    constructor(hour: number, minute: number, second: number, microsecond: number, offsetMinutes: number);
    getOffset(): number;
    toString(): string;
}
export declare class NDateTime extends NDate {
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly microsecond: number;
    constructor(year: number, month: number, day: number, hour: number, minute: number, second: number, microsecond?: number);
    getHour(): number;
    getMinute(): number;
    getSecond(): number;
    getMicrosec(): number;
    toString(): string;
}
export declare class NZonedDateTime extends NDateTime {
    readonly offsetMinutes: number;
    constructor(year: number, month: number, day: number, hour: number, minute: number, second: number, microsecond: number, offsetMinutes: number);
    getOffset(): number;
    toString(): string;
}
export declare class NDuration {
    readonly monthBased: boolean;
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly microsecond: number;
    constructor(monthBased: boolean, year: number, month: number, day: number, hour: number, minute: number, second: number, microsecond: number);
    isMonthBased(): boolean;
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getHour(): number;
    getMinute(): number;
    getSecond(): number;
    getMicrosecond(): number;
    toString(): string;
}
export declare enum GeoShape {
    Point = 0,
    LineString = 4,
    Polygon = 8
}
export declare abstract class Geography {
    readonly shape: GeoShape;
    constructor(shape: GeoShape);
    getShape(): GeoShape;
}
export declare class NPoint extends Geography {
    readonly x: number;
    readonly y: number;
    constructor(x: number, y: number);
    getLng(): number;
    getLat(): number;
    toString(): string;
}
export declare class NLineString extends Geography {
    readonly points: NPoint[];
    constructor(points: NPoint[]);
    getPoints(): NPoint[];
    toString(): string;
}
export declare class NPolygon extends Geography {
    readonly loops: NPoint[][];
    constructor(loops: NPoint[][]);
    getLoops(): NPoint[][];
    getLoopNum(): number;
    toString(): string;
}
export declare class EmbeddingVector {
    readonly dim: number;
    readonly values: number[];
    constructor(dim: number, values: number[]);
    getDim(): number;
    getValues(): number[];
    size(): number;
    toString(): string;
}
export declare class NRecord {
    readonly values: Map<string, ValueWrapper>;
    constructor(values: Map<string, ValueWrapper>);
    containsKey(key: string): boolean;
    getValue(key: string): ValueWrapper | undefined;
    isEmpty(): boolean;
    size(): number;
    getValuesMap(): Map<string, ValueWrapper>;
    toString(): string;
}
export declare class Node {
    readonly graphId: number;
    readonly nodeTypeId: number;
    readonly id: bigint;
    readonly properties: Map<string, ValueWrapper>;
    readonly graph: string;
    readonly type: string;
    readonly labels: string[];
    decodeType?: string;
    constructor(graphId: number, nodeTypeId: number, id: bigint, properties: Map<string, ValueWrapper>, graph: string, type: string, labels: string[]);
    getGraph(): string;
    getType(): string;
    getNodeTypeId(): number;
    getLabels(): string[];
    getId(): bigint;
    getColumnNames(): string[];
    getValues(): ValueWrapper[];
    getProperties(): Map<string, ValueWrapper>;
    toString(): string;
}
export declare enum Direction {
    OUTGOING = "OUTGOING",
    INCOMING = "INCOMING",
    UNDIRECTED = "UNDIRECTED",
    KNOWN = "KNOWN"
}
export declare class Edge {
    readonly graphId: number;
    readonly edgeTypeId: number;
    readonly rank: bigint;
    readonly properties: Map<string, ValueWrapper>;
    readonly graph: string;
    readonly type: string;
    readonly labels: string[];
    decodeType?: string;
    readonly direction: Direction;
    readonly srcId: bigint;
    readonly dstId: bigint;
    constructor(graphId: number, edgeTypeId: number, rank: bigint, srcId: bigint, dstId: bigint, properties: Map<string, ValueWrapper>, graph: string, type: string, labels: string[]);
    getGraph(): string;
    getType(): string;
    getEdgeTypeId(): number;
    isDirected(): boolean;
    getLabels(): string[];
    getSrcId(): bigint;
    getDstId(): bigint;
    getRank(): bigint;
    getColumnNames(): string[];
    getPropertyValues(): ValueWrapper[];
    getProperties(): Map<string, ValueWrapper>;
    toString(): string;
}
export declare class Path {
    private readonly elements;
    constructor(elements: ValueWrapper[]);
    nodes(): Node[];
    edges(): Edge[];
    values(): ValueWrapper[];
    toString(): string;
}
export declare class ValueWrapper<T = unknown> {
    private readonly value;
    private readonly type;
    constructor(value: T, type: ColumnType);
    getDataType(): ColumnType;
    getDataTypeString(): string;
    getValue(): T;
    isNull(): boolean;
    isBoolean(): boolean;
    isLong(): boolean;
    isInt(): boolean;
    isFloat(): boolean;
    isDouble(): boolean;
    isString(): boolean;
    isList(): boolean;
    isVector(): boolean;
    isNode(): boolean;
    isEdge(): boolean;
    isLocalTime(): boolean;
    isZonedTime(): boolean;
    isLocalDateTime(): boolean;
    isZonedDateTime(): boolean;
    isDate(): boolean;
    isRecord(): boolean;
    isDuration(): boolean;
    isPath(): boolean;
    isDecimal(): boolean;
    isGeography(): boolean;
    isSet(): boolean;
    isMap(): boolean;
    asBoolean(): boolean;
    asInt(): number;
    asLong(): bigint;
    asFloat(): number;
    asDouble(): number;
    asString(): string;
    asList(): ValueWrapper[];
    asVector(): EmbeddingVector;
    asNode(): Node;
    asEdge(): Edge;
    asLocalTime(): NTime;
    asZonedTime(): NZonedTime;
    asDate(): NDate;
    asLocalDateTime(): NDateTime;
    asZonedDateTime(): NZonedDateTime;
    asDuration(): NDuration;
    asRecord(): NRecord;
    asPath(): Path;
    asDecimal(): string;
    asGeography(): Geography;
    asSet(): Set<ValueWrapper>;
    asMap(): Map<ValueWrapper, ValueWrapper>;
    private as;
    private invalid;
    toString(): string;
}
export declare class PlanInfoNode {
    readonly id: string;
    readonly name: string;
    readonly details: string;
    readonly timeMs: number;
    readonly rows: bigint;
    readonly memoryKib: number;
    readonly blockedMs: number;
    readonly children: PlanInfoNode[];
    constructor(id?: string, name?: string, details?: string, timeMs?: number, rows?: bigint, memoryKib?: number, blockedMs?: number, children?: PlanInfoNode[]);
    getPlanId(): string;
    getId(): string;
    getName(): string;
    getDetails(): string;
    getTimeMs(): number;
    getRows(): bigint;
    getMemoryKib(): number;
    getBlockedMs(): number;
    getChildren(): PlanInfoNode[];
}
export declare class ExtraInfo {
    cursor?: string;
    affectedNodes: bigint;
    affectedEdges: bigint;
    totalServerTimeUs: bigint;
    parseTimeUs: bigint;
    buildTimeUs: bigint;
    optimizeTimeUs: bigint;
    serializeTimeUs: bigint;
    numWarnings: bigint;
    numExportedRecords: bigint;
    exportPaths: string[];
    getCursor(): string | undefined;
    getAffectedNodes(): bigint;
    getAffectedEdges(): bigint;
    getTotalServerTimeUs(): bigint;
    getParseTimeUs(): bigint;
    getBuildTimeUs(): bigint;
    getOptimizeTimeUs(): bigint;
    getSerializeTimeUs(): bigint;
    getNumWarnings(): bigint;
    getNumExportedRecords(): bigint;
    getExportPaths(): string[];
}
