"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExtraInfo = exports.PlanInfoNode = exports.ValueWrapper = exports.Path = exports.Edge = exports.Direction = exports.Node = exports.NRecord = exports.EmbeddingVector = exports.NPolygon = exports.NLineString = exports.NPoint = exports.Geography = exports.GeoShape = exports.NDuration = exports.NZonedDateTime = exports.NDateTime = exports.NZonedTime = exports.NTime = exports.NDate = exports.HostAddress = exports.ColumnType = void 0;
const errors_1 = require("./errors");
var ColumnType;
(function (ColumnType) {
    ColumnType[ColumnType["NODE"] = 1] = "NODE";
    ColumnType[ColumnType["EDGE"] = 2] = "EDGE";
    ColumnType[ColumnType["NULL"] = 3] = "NULL";
    ColumnType[ColumnType["BOOL"] = 4] = "BOOL";
    ColumnType[ColumnType["INT8"] = 5] = "INT8";
    ColumnType[ColumnType["UINT8"] = 6] = "UINT8";
    ColumnType[ColumnType["INT16"] = 7] = "INT16";
    ColumnType[ColumnType["UINT16"] = 8] = "UINT16";
    ColumnType[ColumnType["INT32"] = 9] = "INT32";
    ColumnType[ColumnType["UINT32"] = 10] = "UINT32";
    ColumnType[ColumnType["INT64"] = 11] = "INT64";
    ColumnType[ColumnType["UINT64"] = 12] = "UINT64";
    ColumnType[ColumnType["FLOAT32"] = 13] = "FLOAT32";
    ColumnType[ColumnType["FLOAT64"] = 14] = "FLOAT64";
    ColumnType[ColumnType["STRING"] = 16] = "STRING";
    ColumnType[ColumnType["LIST"] = 17] = "LIST";
    ColumnType[ColumnType["PATH"] = 18] = "PATH";
    ColumnType[ColumnType["RECORD"] = 19] = "RECORD";
    ColumnType[ColumnType["EMBEDDING_VECTOR"] = 20] = "EMBEDDING_VECTOR";
    ColumnType[ColumnType["LOCAL_TIME"] = 21] = "LOCAL_TIME";
    ColumnType[ColumnType["DURATION"] = 22] = "DURATION";
    ColumnType[ColumnType["DATE"] = 23] = "DATE";
    ColumnType[ColumnType["LOCAL_DATETIME"] = 24] = "LOCAL_DATETIME";
    ColumnType[ColumnType["ZONED_TIME"] = 25] = "ZONED_TIME";
    ColumnType[ColumnType["ZONED_DATETIME"] = 32] = "ZONED_DATETIME";
    ColumnType[ColumnType["REFERENCE"] = 33] = "REFERENCE";
    ColumnType[ColumnType["DECIMAL"] = 34] = "DECIMAL";
    ColumnType[ColumnType["GEOGRAPHY"] = 36] = "GEOGRAPHY";
    ColumnType[ColumnType["SET"] = 37] = "SET";
    ColumnType[ColumnType["MAP"] = 38] = "MAP";
    ColumnType[ColumnType["ANY"] = 254] = "ANY";
    ColumnType[ColumnType["INVALID"] = 255] = "INVALID";
})(ColumnType || (exports.ColumnType = ColumnType = {}));
const TYPE_NAMES = {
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
class HostAddress {
    host;
    port;
    constructor(host, port) {
        this.host = host;
        this.port = port;
        if (!host || !Number.isInteger(port) || port < 1 || port > 65535)
            throw new Error("invalid host address");
    }
    getHost() {
        return this.host;
    }
    getPort() {
        return this.port;
    }
    toString() {
        return this.host.includes(":") ? `[${this.host}]:${this.port}` : `${this.host}:${this.port}`;
    }
}
exports.HostAddress = HostAddress;
class NDate {
    year;
    month;
    day;
    constructor(year, month, day) {
        this.year = year;
        this.month = month;
        this.day = day;
    }
    getYear() {
        return this.year;
    }
    getMonth() {
        return this.month;
    }
    getDay() {
        return this.day;
    }
    toString() {
        return `${padSigned(this.year, 4)}-${pad(this.month)}-${pad(this.day)}`;
    }
}
exports.NDate = NDate;
class NTime {
    hour;
    minute;
    second;
    microsecond;
    constructor(hour, minute, second, microsecond = 0) {
        this.hour = hour;
        this.minute = minute;
        this.second = second;
        this.microsecond = microsecond;
    }
    getHour() {
        return this.hour;
    }
    getMinute() {
        return this.minute;
    }
    getSecond() {
        return this.second;
    }
    getMicrosec() {
        return this.microsecond;
    }
    toString() {
        return `${pad(this.hour)}:${pad(this.minute)}:${pad(this.second)}.${String(this.microsecond).padStart(6, "0")}`;
    }
}
exports.NTime = NTime;
class NZonedTime extends NTime {
    offsetMinutes;
    constructor(hour, minute, second, microsecond, offsetMinutes) {
        super(hour, minute, second, microsecond);
        this.offsetMinutes = offsetMinutes;
    }
    getOffset() {
        return this.offsetMinutes;
    }
    toString() {
        return `${super.toString()}${formatOffset(this.offsetMinutes)}`;
    }
}
exports.NZonedTime = NZonedTime;
class NDateTime extends NDate {
    hour;
    minute;
    second;
    microsecond;
    constructor(year, month, day, hour, minute, second, microsecond = 0) {
        super(year, month, day);
        this.hour = hour;
        this.minute = minute;
        this.second = second;
        this.microsecond = microsecond;
    }
    getHour() {
        return this.hour;
    }
    getMinute() {
        return this.minute;
    }
    getSecond() {
        return this.second;
    }
    getMicrosec() {
        return this.microsecond;
    }
    toString() {
        return `${super.toString()}T${pad(this.hour)}:${pad(this.minute)}:${pad(this.second)}.${String(this.microsecond).padStart(6, "0")}`;
    }
}
exports.NDateTime = NDateTime;
class NZonedDateTime extends NDateTime {
    offsetMinutes;
    constructor(year, month, day, hour, minute, second, microsecond, offsetMinutes) {
        super(year, month, day, hour, minute, second, microsecond);
        this.offsetMinutes = offsetMinutes;
    }
    getOffset() {
        return this.offsetMinutes;
    }
    toString() {
        return `${super.toString()}${formatOffset(this.offsetMinutes)}`;
    }
}
exports.NZonedDateTime = NZonedDateTime;
class NDuration {
    monthBased;
    year;
    month;
    day;
    hour;
    minute;
    second;
    microsecond;
    constructor(monthBased, year, month, day, hour, minute, second, microsecond) {
        this.monthBased = monthBased;
        this.year = year;
        this.month = month;
        this.day = day;
        this.hour = hour;
        this.minute = minute;
        this.second = second;
        this.microsecond = microsecond;
    }
    isMonthBased() {
        return this.monthBased;
    }
    getYear() {
        return this.year;
    }
    getMonth() {
        return this.month;
    }
    getDay() {
        return this.day;
    }
    getHour() {
        return this.hour;
    }
    getMinute() {
        return this.minute;
    }
    getSecond() {
        return this.second;
    }
    getMicrosecond() {
        return this.microsecond;
    }
    toString() {
        return this.monthBased
            ? `P${this.year}Y${this.month}M`
            : `P${this.day}DT${this.hour}H${this.minute}M${this.second}.${String(this.microsecond).padStart(6, "0")}S`;
    }
}
exports.NDuration = NDuration;
var GeoShape;
(function (GeoShape) {
    GeoShape[GeoShape["Point"] = 0] = "Point";
    GeoShape[GeoShape["LineString"] = 4] = "LineString";
    GeoShape[GeoShape["Polygon"] = 8] = "Polygon";
})(GeoShape || (exports.GeoShape = GeoShape = {}));
class Geography {
    shape;
    constructor(shape) {
        this.shape = shape;
    }
    getShape() {
        return this.shape;
    }
}
exports.Geography = Geography;
class NPoint extends Geography {
    x;
    y;
    constructor(x, y) {
        super(GeoShape.Point);
        this.x = x;
        this.y = y;
    }
    getLng() {
        return this.x;
    }
    getLat() {
        return this.y;
    }
    toString() {
        return `POINT(${formatDouble(this.x)} ${formatDouble(this.y)})`;
    }
}
exports.NPoint = NPoint;
class NLineString extends Geography {
    points;
    constructor(points) {
        super(GeoShape.LineString);
        this.points = points;
    }
    getPoints() {
        return this.points;
    }
    toString() {
        return `LINESTRING(${this.points.map((p) => `${formatDouble(p.x)} ${formatDouble(p.y)}`).join(",")})`;
    }
}
exports.NLineString = NLineString;
class NPolygon extends Geography {
    loops;
    constructor(loops) {
        super(GeoShape.Polygon);
        this.loops = loops;
    }
    getLoops() {
        return this.loops;
    }
    getLoopNum() {
        return this.loops.length;
    }
    toString() {
        return `POLYGON(${this.loops.map((l) => `(${l.map((p) => `${formatDouble(p.x)} ${formatDouble(p.y)}`).join(",")})`).join(",")})`;
    }
}
exports.NPolygon = NPolygon;
class EmbeddingVector {
    dim;
    values;
    constructor(dim, values) {
        this.dim = dim;
        this.values = values;
    }
    getDim() {
        return this.dim;
    }
    getValues() {
        return this.values;
    }
    size() {
        return this.values.length;
    }
    toString() {
        return `[${this.values.join(", ")}]`;
    }
}
exports.EmbeddingVector = EmbeddingVector;
class NRecord {
    values;
    constructor(values) {
        this.values = values;
    }
    containsKey(key) {
        return this.values.has(key);
    }
    getValue(key) {
        return this.values.get(key);
    }
    isEmpty() {
        return this.values.size === 0;
    }
    size() {
        return this.values.size;
    }
    getValuesMap() {
        return this.values;
    }
    toString() {
        return `{${[...this.values].map(([k, v]) => `${k}:${v}`).join(",")}}`;
    }
}
exports.NRecord = NRecord;
class Node {
    graphId;
    nodeTypeId;
    id;
    properties;
    graph;
    type;
    labels;
    decodeType;
    constructor(graphId, nodeTypeId, id, properties, graph, type, labels) {
        this.graphId = graphId;
        this.nodeTypeId = nodeTypeId;
        this.id = id;
        this.properties = properties;
        this.graph = graph;
        this.type = type;
        this.labels = labels;
    }
    getGraph() {
        return this.graph;
    }
    getType() {
        return this.type;
    }
    getNodeTypeId() {
        return this.nodeTypeId;
    }
    getLabels() {
        return this.labels;
    }
    getId() {
        return this.id;
    }
    getColumnNames() {
        return [...this.properties.keys()];
    }
    getValues() {
        return [...this.properties.values()];
    }
    getProperties() {
        return this.properties;
    }
    toString() {
        return `(${this.id}@${this.type}:${this.labels.join("&")}{${propsToString(this.properties)}})`;
    }
}
exports.Node = Node;
var Direction;
(function (Direction) {
    Direction["OUTGOING"] = "OUTGOING";
    Direction["INCOMING"] = "INCOMING";
    Direction["UNDIRECTED"] = "UNDIRECTED";
    Direction["KNOWN"] = "KNOWN";
})(Direction || (exports.Direction = Direction = {}));
class Edge {
    graphId;
    edgeTypeId;
    rank;
    properties;
    graph;
    type;
    labels;
    decodeType;
    direction;
    srcId;
    dstId;
    constructor(graphId, edgeTypeId, rank, srcId, dstId, properties, graph, type, labels) {
        this.graphId = graphId;
        this.edgeTypeId = edgeTypeId;
        this.rank = rank;
        this.properties = properties;
        this.graph = graph;
        this.type = type;
        this.labels = labels;
        const bits = (edgeTypeId >>> 30) & 3;
        this.direction =
            bits === 0 ? Direction.OUTGOING : bits === 1 ? Direction.INCOMING : Direction.UNDIRECTED;
        this.srcId = this.direction === Direction.INCOMING ? dstId : srcId;
        this.dstId = this.direction === Direction.INCOMING ? srcId : dstId;
    }
    getGraph() {
        return this.graph;
    }
    getType() {
        return this.type;
    }
    getEdgeTypeId() {
        return this.edgeTypeId;
    }
    isDirected() {
        return this.direction !== Direction.UNDIRECTED;
    }
    getLabels() {
        return this.labels;
    }
    getSrcId() {
        return this.srcId;
    }
    getDstId() {
        return this.dstId;
    }
    getRank() {
        return this.rank;
    }
    getColumnNames() {
        return [...this.properties.keys()];
    }
    getPropertyValues() {
        return [...this.properties.values()];
    }
    getProperties() {
        return this.properties;
    }
    toString() {
        return `[${this.srcId}->${this.dstId}@${this.type}:${this.labels.join("&")}@${this.rank}{${propsToString(this.properties)}}]`;
    }
}
exports.Edge = Edge;
class Path {
    elements;
    constructor(elements) {
        this.elements = elements;
    }
    nodes() {
        return this.elements.filter((v) => v.isNode()).map((v) => v.asNode());
    }
    edges() {
        return this.elements.filter((v) => v.isEdge()).map((v) => v.asEdge());
    }
    values() {
        return this.elements;
    }
    toString() {
        return `<${this.elements.join(",")}>`;
    }
}
exports.Path = Path;
class ValueWrapper {
    value;
    type;
    constructor(value, type) {
        this.value = value;
        this.type = type;
    }
    getDataType() {
        return this.type;
    }
    getDataTypeString() {
        const name = TYPE_NAMES[this.type];
        if (!name)
            throw new Error(`Unknown data type: ${this.type}`);
        return name;
    }
    getValue() {
        return this.value;
    }
    isNull() {
        return this.value == null;
    }
    isBoolean() {
        return this.type === ColumnType.BOOL;
    }
    isLong() {
        return this.type === ColumnType.INT64 || this.type === ColumnType.UINT64;
    }
    isInt() {
        return [
            ColumnType.INT8,
            ColumnType.UINT8,
            ColumnType.INT16,
            ColumnType.UINT16,
            ColumnType.INT32,
            ColumnType.UINT32,
        ].includes(this.type);
    }
    isFloat() {
        return this.type === ColumnType.FLOAT32;
    }
    isDouble() {
        return this.type === ColumnType.FLOAT64;
    }
    isString() {
        return this.type === ColumnType.STRING;
    }
    isList() {
        return this.type === ColumnType.LIST;
    }
    isVector() {
        return this.type === ColumnType.EMBEDDING_VECTOR;
    }
    isNode() {
        return this.type === ColumnType.NODE;
    }
    isEdge() {
        return this.type === ColumnType.EDGE;
    }
    isLocalTime() {
        return this.type === ColumnType.LOCAL_TIME;
    }
    isZonedTime() {
        return this.type === ColumnType.ZONED_TIME;
    }
    isLocalDateTime() {
        return this.type === ColumnType.LOCAL_DATETIME;
    }
    isZonedDateTime() {
        return this.type === ColumnType.ZONED_DATETIME;
    }
    isDate() {
        return this.type === ColumnType.DATE;
    }
    isRecord() {
        return this.type === ColumnType.RECORD;
    }
    isDuration() {
        return this.type === ColumnType.DURATION;
    }
    isPath() {
        return this.type === ColumnType.PATH;
    }
    isDecimal() {
        return this.type === ColumnType.DECIMAL;
    }
    isGeography() {
        return this.type === ColumnType.GEOGRAPHY;
    }
    isSet() {
        return this.type === ColumnType.SET;
    }
    isMap() {
        return this.type === ColumnType.MAP;
    }
    asBoolean() {
        return this.as(ColumnType.BOOL);
    }
    asInt() {
        if (!this.isInt())
            this.invalid("integer");
        return this.value;
    }
    asLong() {
        if (!this.isLong())
            this.invalid("long");
        return this.value;
    }
    asFloat() {
        return this.as(ColumnType.FLOAT32);
    }
    asDouble() {
        return this.as(ColumnType.FLOAT64);
    }
    asString() {
        return this.as(ColumnType.STRING);
    }
    asList() {
        return this.as(ColumnType.LIST);
    }
    asVector() {
        return this.as(ColumnType.EMBEDDING_VECTOR);
    }
    asNode() {
        return this.as(ColumnType.NODE);
    }
    asEdge() {
        return this.as(ColumnType.EDGE);
    }
    asLocalTime() {
        return this.as(ColumnType.LOCAL_TIME);
    }
    asZonedTime() {
        return this.as(ColumnType.ZONED_TIME);
    }
    asDate() {
        return this.as(ColumnType.DATE);
    }
    asLocalDateTime() {
        return this.as(ColumnType.LOCAL_DATETIME);
    }
    asZonedDateTime() {
        return this.as(ColumnType.ZONED_DATETIME);
    }
    asDuration() {
        return this.as(ColumnType.DURATION);
    }
    asRecord() {
        return this.as(ColumnType.RECORD);
    }
    asPath() {
        return this.as(ColumnType.PATH);
    }
    asDecimal() {
        return this.as(ColumnType.DECIMAL);
    }
    asGeography() {
        return this.as(ColumnType.GEOGRAPHY);
    }
    asSet() {
        return this.as(ColumnType.SET);
    }
    asMap() {
        return this.as(ColumnType.MAP);
    }
    as(expected) {
        if (this.type !== expected)
            this.invalid(TYPE_NAMES[expected] ?? String(expected));
        return this.value;
    }
    invalid(expected) {
        throw new errors_1.InvalidValueError(`Value is ${this.getDataTypeString()}, not ${expected}`);
    }
    toString() {
        if (this.value == null)
            return "NULL";
        if (typeof this.value === "string")
            return `\"${this.value}\"`;
        return String(this.value);
    }
}
exports.ValueWrapper = ValueWrapper;
class PlanInfoNode {
    id;
    name;
    details;
    timeMs;
    rows;
    memoryKib;
    blockedMs;
    children;
    constructor(id = "", name = "", details = "", timeMs = 0, rows = 0n, memoryKib = 0, blockedMs = 0, children = []) {
        this.id = id;
        this.name = name;
        this.details = details;
        this.timeMs = timeMs;
        this.rows = rows;
        this.memoryKib = memoryKib;
        this.blockedMs = blockedMs;
        this.children = children;
    }
    getPlanId() {
        return this.id;
    }
    getId() {
        return this.id;
    }
    getName() {
        return this.name;
    }
    getDetails() {
        return this.details;
    }
    getTimeMs() {
        return this.timeMs;
    }
    getRows() {
        return this.rows;
    }
    getMemoryKib() {
        return this.memoryKib;
    }
    getBlockedMs() {
        return this.blockedMs;
    }
    getChildren() {
        return this.children;
    }
}
exports.PlanInfoNode = PlanInfoNode;
class ExtraInfo {
    cursor;
    affectedNodes = 0n;
    affectedEdges = 0n;
    totalServerTimeUs = 0n;
    parseTimeUs = 0n;
    buildTimeUs = 0n;
    optimizeTimeUs = 0n;
    serializeTimeUs = 0n;
    numWarnings = 0n;
    numExportedRecords = 0n;
    exportPaths = [];
    getCursor() {
        return this.cursor;
    }
    getAffectedNodes() {
        return this.affectedNodes;
    }
    getAffectedEdges() {
        return this.affectedEdges;
    }
    getTotalServerTimeUs() {
        return this.totalServerTimeUs;
    }
    getParseTimeUs() {
        return this.parseTimeUs;
    }
    getBuildTimeUs() {
        return this.buildTimeUs;
    }
    getOptimizeTimeUs() {
        return this.optimizeTimeUs;
    }
    getSerializeTimeUs() {
        return this.serializeTimeUs;
    }
    getNumWarnings() {
        return this.numWarnings;
    }
    getNumExportedRecords() {
        return this.numExportedRecords;
    }
    getExportPaths() {
        return this.exportPaths;
    }
}
exports.ExtraInfo = ExtraInfo;
function pad(value) {
    return String(value).padStart(2, "0");
}
function formatDouble(value) {
    return Number.isInteger(value) ? `${value}.0` : String(value);
}
function padSigned(value, width) {
    return value < 0 ? `-${String(-value).padStart(width, "0")}` : String(value).padStart(width, "0");
}
function formatOffset(minutes) {
    const sign = minutes < 0 ? "-" : "+";
    const n = Math.abs(minutes);
    return `${sign}${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
}
function propsToString(props) {
    return [...props].map(([k, v]) => `${k}:${v}`).join(",");
}
//# sourceMappingURL=data.js.map