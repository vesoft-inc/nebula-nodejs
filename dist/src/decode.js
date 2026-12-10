"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResultTable = exports.Row = exports.ResultSchema = exports.ValueTypeParser = exports.BytesReader = void 0;
exports.asBuffer = asBuffer;
exports.text = text;
exports.toBigInt = toBigInt;
exports.planInfoFromProto = planInfoFromProto;
exports.extraInfoFromProto = extraInfoFromProto;
const data_1 = require("./data");
class BytesReader {
    data;
    position = 0;
    constructor(data) {
        this.data = data;
    }
    read(length) {
        if (length < 0 || this.position + length > this.data.length)
            throw new RangeError("binary result is truncated");
        const value = this.data.subarray(this.position, this.position + length);
        this.position += length;
        return value;
    }
    readSizedString(order) {
        const length = readI16(this.read(2), 0, order);
        if (length < 0)
            throw new RangeError(`invalid string length ${length}`);
        return this.read(length).toString("utf8");
    }
    get remaining() {
        return this.data.length - this.position;
    }
}
exports.BytesReader = BytesReader;
class ValueTypeParser {
    order;
    constructor(order) {
        this.order = order;
    }
    getDataType(reader) {
        return this.decodeValueType(reader);
    }
    decodeValueType(reader) {
        const type = reader.read(1).readUInt8(0);
        switch (type) {
            case data_1.ColumnType.DECIMAL:
                reader.read(4);
                return { type };
            case data_1.ColumnType.NODE:
                return { type, graphTypes: this.readGraphTypes(reader, 2) };
            case data_1.ColumnType.EDGE:
                return { type, graphTypes: this.readGraphTypes(reader, 4) };
            case data_1.ColumnType.PATH: {
                const count = readI32(reader.read(4), 0, this.order);
                return {
                    type,
                    dataTypes: Array.from({ length: count }, () => this.decodeValueType(reader)),
                };
            }
            case data_1.ColumnType.LIST:
            case data_1.ColumnType.SET:
                return { type, valueType: this.decodeValueType(reader) };
            case data_1.ColumnType.MAP:
                return {
                    type,
                    keyType: this.decodeValueType(reader),
                    valueType: this.decodeValueType(reader),
                };
            case data_1.ColumnType.RECORD: {
                const count = readI32(reader.read(4), 0, this.order);
                const fields = new Map();
                for (let i = 0; i < count; i++)
                    fields.set(reader.readSizedString(this.order), this.decodeValueType(reader));
                return { type, fieldTypes: fields };
            }
            case data_1.ColumnType.EMBEDDING_VECTOR: {
                const dim = readI32(reader.read(4), 0, this.order);
                const valueType = this.decodeValueType(reader);
                if (valueType.type !== data_1.ColumnType.FLOAT32)
                    throw new Error(`unexpected vector child type ${valueType.type}`);
                return { type, dim, valueType };
            }
            default:
                if (!Object.values(data_1.ColumnType).includes(type))
                    throw new Error(`unsupported column type ${type}`);
                return { type };
        }
    }
    readGraphTypes(reader, idSize) {
        const result = new Map();
        const count = readI32(reader.read(4), 0, this.order);
        for (let i = 0; i < count; i++) {
            const graphId = readI32(reader.read(4), 0, this.order);
            const typeId = idSize === 2
                ? readI16(reader.read(2), 0, this.order)
                : readI32(reader.read(4), 0, this.order);
            const propertyCount = readI32(reader.read(4), 0, this.order);
            const properties = new Map();
            for (let p = 0; p < propertyCount; p++)
                properties.set(reader.readSizedString(this.order), this.decodeValueType(reader));
            let graph = result.get(graphId);
            if (!graph)
                result.set(graphId, (graph = new Map()));
            graph.set(typeId, properties);
        }
        return result;
    }
}
exports.ValueTypeParser = ValueTypeParser;
class ResultSchema {
    byteOrder;
    graphSchemas = new Map();
    timeZoneOffset;
    columnNames;
    columnDataTypes;
    constructor(metadata) {
        if (!metadata?.rowType)
            throw new Error("result metadata has no row type");
        this.byteOrder = metadata.isLittleEndian ? "LE" : "BE";
        this.timeZoneOffset = Number(metadata.timeZoneOffset ?? 0);
        this.columnNames = [...(metadata.rowType.columnNames ?? [])];
        const parser = new ValueTypeParser(this.byteOrder);
        this.columnDataTypes = (metadata.rowType.columnTypes ?? []).map((v) => parser.getDataType(new BytesReader(asBuffer(v.valueType))));
        for (const graph of metadata.graphSchema ?? []) {
            const nodes = new Map();
            const edges = new Map();
            for (const n of graph.nodeType ?? [])
                nodes.set(Number(n.nodeTypeId), {
                    name: text(n.nodeTypeName),
                    labels: (n.label ?? []).map(text),
                });
            for (const e of graph.edgeType ?? [])
                edges.set(Number(e.edgeTypeId), {
                    name: text(e.edgeTypeName),
                    labels: (e.label ?? []).map(text),
                });
            this.graphSchemas.set(Number(graph.graphId), { name: text(graph.graphName), nodes, edges });
        }
    }
    getColumnNames() {
        return this.columnNames;
    }
    getColumnTypes() {
        return this.columnDataTypes.map((t) => t.type);
    }
}
exports.ResultSchema = ResultSchema;
var VectorType;
(function (VectorType) {
    VectorType[VectorType["INVALID"] = 0] = "INVALID";
    VectorType[VectorType["CONST"] = 1] = "CONST";
    VectorType[VectorType["FLAT"] = 2] = "FLAT";
    VectorType[VectorType["PARALLEL"] = 3] = "PARALLEL";
})(VectorType || (VectorType = {}));
class VectorWrapper {
    raw;
    order;
    children;
    data;
    special;
    nullBitmap;
    allSet;
    vectorType;
    numRecords;
    constDecoded = false;
    constValue;
    propertyIndexes;
    constructor(raw, order) {
        this.raw = raw;
        this.order = order;
        this.data = asBuffer(raw.vectorData);
        this.special = asBuffer(raw.specialMetaData);
        this.nullBitmap = asBuffer(raw.nullBitMap);
        const contentType = Number(raw.commonMetaData?.vectorContentType ?? 0);
        this.vectorType = (contentType & 0xff);
        this.allSet = (contentType & (1 << 8)) !== 0;
        this.numRecords = Number(raw.commonMetaData?.numRecords ?? 0);
        this.children = (raw.nestedVectors ?? []).map((v) => new VectorWrapper(v, order));
    }
    getPropertyIndexes(typeIdSize) {
        if (this.propertyIndexes)
            return this.propertyIndexes;
        const reader = new BytesReader(this.special);
        const propCount = readI32(reader.read(4), 0, this.order);
        const names = Array.from({ length: propCount }, () => reader.readSizedString(this.order));
        const typeCount = readI32(reader.read(4), 0, this.order);
        const result = new Map();
        for (let i = 0; i < typeCount; i++) {
            const graphId = readI32(reader.read(4), 0, this.order);
            const typeId = typeIdSize === 2
                ? readI16(reader.read(2), 0, this.order)
                : readI32(reader.read(4), 0, this.order);
            const count = readI32(reader.read(4), 0, this.order);
            const props = new Map();
            for (let p = 0; p < count; p++) {
                const index = readI32(reader.read(4), 0, this.order);
                props.set(names[index], index);
            }
            let graph = result.get(graphId);
            if (!graph)
                result.set(graphId, (graph = new Map()));
            graph.set(typeId, props);
        }
        return (this.propertyIndexes = result);
    }
}
class Row {
    values;
    constructor(values = []) {
        this.values = values;
    }
    getValues() {
        return this.values;
    }
}
exports.Row = Row;
class ResultTable {
    schema;
    totalNumRecords;
    batches;
    parser;
    batchIndex = 0;
    rowIndex = 0;
    current;
    constructor(table, schema, batch, batchRecords) {
        if (schema && batch) {
            this.schema = schema;
            this.batches = [batch];
            this.totalNumRecords = batchRecords ?? 0n;
        }
        else if (table?.meta) {
            this.schema = new ResultSchema(table.meta);
            this.batches = table.batch ?? [];
            this.totalNumRecords = toBigInt(table.meta.numRecords);
            if (this.batches.length && Number(table.meta.numBatches) !== this.batches.length)
                throw new Error("the number of batches does not match result metadata");
        }
        else {
            this.batches = [];
            this.totalNumRecords = 0n;
        }
        if (this.schema)
            this.parser = new ValueParser(this.schema);
        this.bind();
    }
    getColumnNames() {
        return this.schema?.columnNames ?? [];
    }
    getTotalNumRecords() {
        return this.totalNumRecords;
    }
    hasNext() {
        while (this.current && this.rowIndex >= this.currentRowCount()) {
            this.batchIndex++;
            this.rowIndex = 0;
            this.bind();
        }
        return !!this.current && this.rowIndex < this.currentRowCount();
    }
    next() {
        if (!this.hasNext() || !this.current || !this.schema || !this.parser)
            throw new Error("no more batch data");
        const values = this.current.map((v, i) => this.parser.decodeValueWrapper(v, this.schema.columnDataTypes[i], this.rowIndex));
        this.rowIndex++;
        return new Row(values);
    }
    bind() {
        const batch = this.batches[this.batchIndex];
        this.current = batch
            ? (batch.vectors ?? []).map((v) => new VectorWrapper(v, this.schema.byteOrder))
            : undefined;
    }
    currentRowCount() {
        return this.current?.length
            ? this.current[0].numRecords
            : this.batches.length === 1
                ? Number(this.totalNumRecords)
                : 0;
    }
}
exports.ResultTable = ResultTable;
class ValueParser {
    schema;
    constructor(schema) {
        this.schema = schema;
    }
    decodeValueWrapper(vector, type, row) {
        const value = this.decodeValue(vector, type, row);
        if (value == null)
            return new data_1.ValueWrapper(null, data_1.ColumnType.NULL);
        if (type.type === data_1.ColumnType.ANY)
            return value;
        return new data_1.ValueWrapper(value, type.type);
    }
    decodeValue(vector, type, row) {
        if (!vector.allSet &&
            vector.nullBitmap.length &&
            (vector.nullBitmap[Math.floor(row / 8)] & (1 << (row % 8))) === 0)
            return null;
        if (vector.vectorType === VectorType.FLAT)
            return this.decodeFlat(vector, type, row);
        if (vector.vectorType === VectorType.CONST) {
            if (!vector.constDecoded) {
                vector.constValue = this.decodeConst(new BytesReader(vector.data), type.type);
                vector.constDecoded = true;
            }
            return vector.constValue;
        }
        throw new Error(`unsupported vector type ${vector.vectorType}`);
    }
    decodeFlat(v, t, row) {
        const b = v.data, o = this.schema.byteOrder;
        switch (t.type) {
            case data_1.ColumnType.NULL:
                return null;
            case data_1.ColumnType.INT8:
                return b.readInt8(row);
            case data_1.ColumnType.UINT8:
                return b.readUInt8(row);
            case data_1.ColumnType.INT16:
                return readI16(b, row * 2, o);
            case data_1.ColumnType.UINT16:
                return readU16(b, row * 2, o);
            case data_1.ColumnType.INT32:
                return readI32(b, row * 4, o);
            case data_1.ColumnType.UINT32:
                return readU32(b, row * 4, o);
            case data_1.ColumnType.INT64:
                return readI64(b, row * 8, o);
            case data_1.ColumnType.UINT64:
                return readU64(b, row * 8, o);
            case data_1.ColumnType.FLOAT32:
                return readF32(b, row * 4, o);
            case data_1.ColumnType.FLOAT64:
                return readF64(b, row * 8, o);
            case data_1.ColumnType.BOOL:
                return b[row] === 1;
            case data_1.ColumnType.STRING:
                return this.readStringHeader(b.subarray(row * 16, row * 16 + 16), v);
            case data_1.ColumnType.DECIMAL:
                return this.validateDecimal(this.readStringHeader(b.subarray(row * 16, row * 16 + 16), v));
            case data_1.ColumnType.DATE:
                return this.readDate(b.subarray(row * 4, row * 4 + 4));
            case data_1.ColumnType.LOCAL_TIME:
                return this.readTime(b.subarray(row * 8, row * 8 + 8));
            case data_1.ColumnType.ZONED_TIME:
                return this.readZonedTime(b.subarray(row * 8, row * 8 + 8));
            case data_1.ColumnType.LOCAL_DATETIME:
                return this.readDateTime(b.subarray(row * 8, row * 8 + 8));
            case data_1.ColumnType.ZONED_DATETIME:
                return this.readZonedDateTime(b.subarray(row * 8, row * 8 + 8));
            case data_1.ColumnType.DURATION:
                return this.readDuration(b.subarray(row * 8, row * 8 + 8));
            case data_1.ColumnType.EMBEDDING_VECTOR: {
                const values = [];
                for (let i = 0; i < (t.dim ?? 0); i++)
                    values.push(readF32(b, (row * (t.dim ?? 0) + i) * 4, o));
                return new data_1.EmbeddingVector(t.dim ?? 0, values);
            }
            case data_1.ColumnType.LIST:
            case data_1.ColumnType.SET: {
                const offset = readU32(b, row * 8, o), count = readU32(b, row * 8 + 4, o), values = [];
                for (let i = 0; i < count; i++)
                    values.push(this.decodeValueWrapper(v.children[0], t.valueType, offset + i));
                return t.type === data_1.ColumnType.SET ? new Set(values) : values;
            }
            case data_1.ColumnType.MAP: {
                const offset = readU32(b, row * 8, o), count = readU32(b, row * 8 + 4, o), map = new Map();
                for (let i = 0; i < count; i++)
                    map.set(this.decodeValueWrapper(v.children[0], t.keyType, offset + i), this.decodeValueWrapper(v.children[1], t.valueType, offset + i));
                return map;
            }
            case data_1.ColumnType.RECORD: {
                const reader = new BytesReader(v.special), map = new Map(), fields = t.fieldTypes;
                for (let i = 0; i < fields.size; i++) {
                    const name = reader.readSizedString(o);
                    map.set(name, this.decodeValueWrapper(v.children[i], fields.get(name), row));
                }
                return new data_1.NRecord(map);
            }
            case data_1.ColumnType.NODE:
                return this.readNode(v, t, row);
            case data_1.ColumnType.EDGE:
                return this.readEdge(v, t, row);
            case data_1.ColumnType.PATH:
                return this.readPath(v, t, row);
            case data_1.ColumnType.ANY:
                return this.readAny(v, row);
            case data_1.ColumnType.GEOGRAPHY: {
                const header = b.subarray(row * 8, row * 8 + 8), child = v.children[readI32(header, 0, o)];
                return this.readGeography(new BytesReader(child.data.subarray(readI32(header, 4, o))));
            }
            default:
                throw new Error(`unsupported result type ${t.type}`);
        }
    }
    readNode(v, t, row) {
        const start = row * 16, id = readI64(v.data, start, this.schema.byteOrder), graphId = readI32(v.data, start + 8, this.schema.byteOrder);
        const typeId = Number(BigInt.asIntN(16, id >> 48n));
        const props = this.readElementProps(v, t, row, graphId, typeId, 2);
        const graph = this.schema.graphSchemas.get(graphId), element = graph?.nodes.get(typeId);
        if (!graph || !element)
            throw new Error(`node schema not found: graph ${graphId}, type ${typeId}`);
        return new data_1.Node(graphId, typeId, id, props, graph.name, element.name, element.labels);
    }
    readEdge(v, t, row) {
        const p = row * 32, o = this.schema.byteOrder;
        const src = readI64(v.data, p, o), dst = readI64(v.data, p + 8, o), rank = readI64(v.data, p + 16, o);
        const graphId = readI32(v.data, p + 24, o), edgeTypeId = readI32(v.data, p + 28, o), typeId = edgeTypeId & 0x3fffffff;
        const props = this.readElementProps(v, t, row, graphId, typeId, 4);
        const graph = this.schema.graphSchemas.get(graphId), element = graph?.edges.get(typeId);
        if (!graph || !element)
            throw new Error(`edge schema not found: graph ${graphId}, type ${typeId}`);
        return new data_1.Edge(graphId, edgeTypeId, rank, src, dst, props, graph.name, element.name, element.labels);
    }
    readElementProps(v, t, row, graphId, typeId, idSize) {
        const declared = t.graphTypes?.get(graphId)?.get(typeId);
        const indexes = v.getPropertyIndexes(idSize).get(graphId)?.get(typeId);
        if (!declared || !indexes)
            throw new Error(`property metadata not found: graph ${graphId}, type ${typeId}`);
        const result = new Map();
        for (const [name, type] of declared) {
            const index = indexes.get(name);
            if (index != null)
                result.set(name, this.decodeValueWrapper(v.children[index], type, row));
        }
        return result;
    }
    readPath(v, t, row) {
        const o = this.schema.byteOrder, p = row * 16, count = readU32(v.data, p, o);
        if (!count)
            return new data_1.Path([]);
        const headPair = readU16(v.data, p + 4, o), headOffset = readU32(v.data, p + 8, o);
        const meta = this.readPathMeta(v), nodeType = mergeGraphTypes(t.dataTypes?.filter((x) => x.type === data_1.ColumnType.NODE) ?? [], data_1.ColumnType.NODE), edgeType = mergeGraphTypes(t.dataTypes?.filter((x) => x.type === data_1.ColumnType.EDGE) ?? [], data_1.ColumnType.EDGE);
        let pair = meta.nodes.get(headPair);
        if (!pair)
            throw new Error("path head vector not found");
        const values = [this.decodeValueWrapper(pair.value, nodeType, headOffset)];
        let adj = readU64(pair.adj.data, headOffset * 8, o);
        while ((adj & (1n << 63n)) === 0n) {
            const nextEdge = (adj & (1n << 62n)) !== 0n, index = Number((adj >> 32n) & 0xffffn), offset = Number(adj & 0xffffffffn);
            pair = (nextEdge ? meta.edges : meta.nodes).get(index);
            if (!pair)
                throw new Error("path element vector not found");
            values.push(this.decodeValueWrapper(pair.value, nextEdge ? edgeType : nodeType, offset));
            adj = readU64(pair.adj.data, offset * 8, o);
        }
        return new data_1.Path(values);
    }
    readPathMeta(v) {
        const reader = new BytesReader(v.special), o = this.schema.byteOrder, nodes = new Map(), edges = new Map();
        let child = 0;
        const nc = readI32(reader.read(4), 0, o);
        for (let i = 0; i < nc; i++) {
            reader.read(4);
            reader.read(2);
            const index = readI16(reader.read(2), 0, o);
            nodes.set(index, { value: v.children[child++], adj: v.children[child++] });
        }
        const ec = readI32(reader.read(4), 0, o);
        for (let i = 0; i < ec; i++) {
            reader.read(4);
            reader.read(4);
            const index = readI16(reader.read(2), 0, o);
            edges.set(index, { value: v.children[child++], adj: v.children[child++] });
        }
        return { nodes, edges };
    }
    readAny(v, row) {
        const type = v.children[0].data.readUInt8(row), header = v.data.subarray(row * 8, row * 8 + 8);
        if (isBasic(type))
            return new data_1.ValueWrapper(this.readBasic(new BytesReader(header), type), type);
        const index = readU32(header, 0, this.schema.byteOrder) + 1, offset = readU32(header, 4, this.schema.byteOrder), reader = new BytesReader(v.children[index].data.subarray(offset));
        const value = type === data_1.ColumnType.STRING || type === data_1.ColumnType.DECIMAL
            ? reader.readSizedString(this.schema.byteOrder)
            : this.readComposite(reader, type);
        return new data_1.ValueWrapper(type === data_1.ColumnType.DECIMAL ? this.validateDecimal(value) : value, type);
    }
    decodeConst(reader, type) {
        if (isBasic(type))
            return this.readBasic(reader, type);
        if (type === data_1.ColumnType.STRING)
            return reader.readSizedString(this.schema.byteOrder);
        if (type === data_1.ColumnType.DECIMAL)
            return this.validateDecimal(reader.readSizedString(this.schema.byteOrder));
        if (type === data_1.ColumnType.ANY) {
            const actual = reader.read(1).readUInt8(0);
            return new data_1.ValueWrapper(this.decodeConst(reader, actual), actual);
        }
        return this.readComposite(reader, type);
    }
    readBasic(r, type) {
        const o = this.schema.byteOrder;
        switch (type) {
            case data_1.ColumnType.NULL:
                return null;
            case data_1.ColumnType.BOOL:
                return r.read(1)[0] === 1;
            case data_1.ColumnType.INT8:
                return r.read(1).readInt8(0);
            case data_1.ColumnType.UINT8:
                return r.read(1).readUInt8(0);
            case data_1.ColumnType.INT16:
                return readI16(r.read(2), 0, o);
            case data_1.ColumnType.UINT16:
                return readU16(r.read(2), 0, o);
            case data_1.ColumnType.INT32:
                return readI32(r.read(4), 0, o);
            case data_1.ColumnType.UINT32:
                return readU32(r.read(4), 0, o);
            case data_1.ColumnType.INT64:
                return readI64(r.read(8), 0, o);
            case data_1.ColumnType.UINT64:
                return readU64(r.read(8), 0, o);
            case data_1.ColumnType.FLOAT32:
                return readF32(r.read(4), 0, o);
            case data_1.ColumnType.FLOAT64:
                return readF64(r.read(8), 0, o);
            case data_1.ColumnType.DATE:
                return this.readDate(r.read(4));
            case data_1.ColumnType.LOCAL_TIME:
                return this.readTime(r.read(8));
            case data_1.ColumnType.ZONED_TIME:
                return this.readZonedTime(r.read(8));
            case data_1.ColumnType.LOCAL_DATETIME:
                return this.readDateTime(r.read(8));
            case data_1.ColumnType.ZONED_DATETIME:
                return this.readZonedDateTime(r.read(8));
            case data_1.ColumnType.DURATION:
                return this.readDuration(r.read(8));
            case data_1.ColumnType.GEOGRAPHY:
                return this.readGeography(r);
            default:
                throw new Error(`type ${type} is not basic`);
        }
    }
    readComposite(r, type) {
        if (isBasic(type))
            return this.readBasic(r, type);
        if (type === data_1.ColumnType.STRING)
            return r.readSizedString(this.schema.byteOrder);
        if (type === data_1.ColumnType.DECIMAL)
            return this.validateDecimal(r.readSizedString(this.schema.byteOrder));
        const o = this.schema.byteOrder;
        if (type === data_1.ColumnType.LIST || type === data_1.ColumnType.SET) {
            const et = r.read(1).readUInt8(0), count = type === data_1.ColumnType.LIST ? readU16(r.read(2), 0, o) : readI32(r.read(4), 0, o), bitmap = r.read(Math.ceil(count / 8)), values = [];
            for (let i = 0; i < count; i++)
                values.push(bitmap[i >> 3] & (1 << (i & 7))
                    ? new data_1.ValueWrapper(this.readComposite(r, et), et)
                    : new data_1.ValueWrapper(null, data_1.ColumnType.NULL));
            return type === data_1.ColumnType.SET ? new Set(values) : values;
        }
        if (type === data_1.ColumnType.RECORD) {
            const count = readU16(r.read(2), 0, o), map = new Map();
            for (let i = 0; i < count; i++) {
                const name = r.readSizedString(o), ft = r.read(1).readUInt8(0);
                map.set(name, new data_1.ValueWrapper(this.readComposite(r, ft), ft));
            }
            return new data_1.NRecord(map);
        }
        if (type === data_1.ColumnType.NODE) {
            const id = readI64(r.read(8), 0, o), graphId = readI32(r.read(4), 0, o), typeId = Number(BigInt.asIntN(16, id >> 48n)), props = this.readCompositeProps(r);
            const graph = this.schema.graphSchemas.get(graphId), element = graph?.nodes.get(typeId);
            if (!graph || !element)
                throw new Error("node schema not found");
            return new data_1.Node(graphId, typeId, id, props, graph.name, element.name, element.labels);
        }
        if (type === data_1.ColumnType.EDGE) {
            const src = readI64(r.read(8), 0, o), dst = readI64(r.read(8), 0, o), rank = readI64(r.read(8), 0, o), graphId = readI32(r.read(4), 0, o), edgeTypeId = readI32(r.read(4), 0, o), props = this.readCompositeProps(r), typeId = edgeTypeId & 0x3fffffff;
            const graph = this.schema.graphSchemas.get(graphId), element = graph?.edges.get(typeId);
            if (!graph || !element)
                throw new Error("edge schema not found");
            return new data_1.Edge(graphId, edgeTypeId, rank, src, dst, props, graph.name, element.name, element.labels);
        }
        if (type === data_1.ColumnType.PATH) {
            const count = readU16(r.read(2), 0, o), values = [];
            for (let i = 0; i < count; i++) {
                const et = r.read(1)[0];
                values.push(new data_1.ValueWrapper(this.readComposite(r, et), et));
            }
            return new data_1.Path(values);
        }
        if (type === data_1.ColumnType.EMBEDDING_VECTOR) {
            const count = readI16(r.read(2), 0, o), values = [];
            for (let i = 0; i < count; i++)
                values.push(readF32(r.read(4), 0, o));
            return new data_1.EmbeddingVector(count, values);
        }
        if (type === data_1.ColumnType.MAP) {
            const kt = r.read(1)[0], kc = readI32(r.read(4), 0, o), kb = r.read(Math.ceil(kc / 8)), keys = [];
            for (let i = 0; i < kc; i++)
                keys.push(kb[i >> 3] & (1 << (i & 7))
                    ? new data_1.ValueWrapper(this.readComposite(r, kt), kt)
                    : new data_1.ValueWrapper(null, data_1.ColumnType.NULL));
            const vt = r.read(1)[0], vc = readI32(r.read(4), 0, o), vb = r.read(Math.ceil(vc / 8)), map = new Map();
            for (let i = 0; i < vc; i++)
                map.set(keys[i], vb[i >> 3] & (1 << (i & 7))
                    ? new data_1.ValueWrapper(this.readComposite(r, vt), vt)
                    : new data_1.ValueWrapper(null, data_1.ColumnType.NULL));
            return map;
        }
        throw new Error(`unsupported composite type ${type}`);
    }
    readCompositeProps(r) {
        const count = readU16(r.read(2), 0, this.schema.byteOrder), props = new Map();
        for (let i = 0; i < count; i++) {
            const name = r.readSizedString(this.schema.byteOrder), type = r.read(1)[0];
            props.set(name, new data_1.ValueWrapper(this.readComposite(r, type), type));
        }
        return props;
    }
    readStringHeader(header, vector) {
        const length = readI32(header, 0, this.schema.byteOrder);
        if (length <= 12)
            return header.subarray(4, 4 + length).toString("utf8");
        const offset = readI32(header, 8, this.schema.byteOrder), index = readI32(header, 12, this.schema.byteOrder);
        return vector.children[index].data.subarray(offset, offset + length).toString("utf8");
    }
    readDate(b) {
        return new data_1.NDate(readU16(b, 0, this.schema.byteOrder), b[2], b[3]);
    }
    readTime(b) {
        return new data_1.NTime(b.readInt8(0), b[1], b[2], readI32(b, 4, this.schema.byteOrder));
    }
    readZonedTime(b) {
        const minutes = this.schema.timeZoneOffset, total = (((Math.abs(b.readInt8(0)) * 60 + b[1] + minutes) % 1440) + 1440) % 1440;
        return new data_1.NZonedTime(Math.floor(total / 60), total % 60, b[2], readI32(b, 4, this.schema.byteOrder), minutes);
    }
    readDateTime(b) {
        let n = readU64(b, 0, this.schema.byteOrder);
        const year = Number(n & 0xffffn);
        n >>= 16n;
        const month = Number(n & 0xfn);
        n >>= 4n;
        const day = Number(n & 0x1fn);
        n >>= 5n;
        const hour = Number(n & 0x1fn);
        n >>= 5n;
        const minute = Number(n & 0x3fn);
        n >>= 6n;
        const second = Number(n & 0x3fn);
        n >>= 6n;
        const micro = Number(n & 0x3fffffn);
        return new data_1.NDateTime(year, month, day, hour, minute, second, micro);
    }
    readZonedDateTime(b) {
        const d = this.readDateTime(b), shifted = shiftDateTime(d, this.schema.timeZoneOffset);
        return new data_1.NZonedDateTime(shifted.year, shifted.month, shifted.day, shifted.hour, shifted.minute, shifted.second, shifted.microsecond, this.schema.timeZoneOffset);
    }
    readDuration(b) {
        const raw = readI64(b, 0, this.schema.byteOrder), monthly = (raw & 1n) === 1n, n = raw >> 1n;
        if (monthly)
            return new data_1.NDuration(true, Number(n / 12n), Number(n % 12n), 0, 0, 0, 0, 0);
        const day = n / 86400000000n, hour = (n % 86400000000n) / 3600000000n, minute = (n % 3600000000n) / 60000000n, second = (n % 60000000n) / 1000000n;
        return new data_1.NDuration(false, 0, 0, Number(day), Number(hour), Number(minute), Number(second), Number(n % 1000000n));
    }
    readGeography(r) {
        const shape = r.read(1)[0];
        r.read(4);
        if (shape <= 3)
            return new data_1.NPoint(readF64(r.read(8), 0, this.schema.byteOrder), readF64(r.read(8), 0, this.schema.byteOrder));
        if (shape <= 7) {
            const count = readI32(r.read(4), 0, this.schema.byteOrder), points = [];
            for (let i = 0; i < count; i++)
                points.push(new data_1.NPoint(readF64(r.read(8), 0, this.schema.byteOrder), readF64(r.read(8), 0, this.schema.byteOrder)));
            return new data_1.NLineString(points);
        }
        if (shape <= 11) {
            const count = readI32(r.read(4), 0, this.schema.byteOrder), indexes = [];
            for (let i = 0; i <= count; i++)
                indexes.push(readI32(r.read(4), 0, this.schema.byteOrder));
            const points = [];
            for (let i = 0; i < indexes[count]; i++)
                points.push(new data_1.NPoint(readF64(r.read(8), 0, this.schema.byteOrder), readF64(r.read(8), 0, this.schema.byteOrder)));
            return new data_1.NPolygon(Array.from({ length: count }, (_, i) => points.slice(indexes[i], indexes[i + 1])));
        }
        throw new Error(`unsupported geography shape ${shape}`);
    }
    validateDecimal(value) {
        if (["NaN", "+Inf", "-Inf"].includes(value))
            throw new Error(value);
        return value;
    }
}
function mergeGraphTypes(types, type) {
    const result = new Map();
    for (const t of types)
        for (const [gid, entries] of t.graphTypes ?? []) {
            let target = result.get(gid);
            if (!target)
                result.set(gid, (target = new Map()));
            for (const [id, props] of entries) {
                let p = target.get(id);
                if (!p)
                    target.set(id, (p = new Map()));
                for (const entry of props)
                    p.set(...entry);
            }
        }
    return { type, graphTypes: result };
}
function isBasic(t) {
    return [
        data_1.ColumnType.NULL,
        data_1.ColumnType.BOOL,
        data_1.ColumnType.INT8,
        data_1.ColumnType.UINT8,
        data_1.ColumnType.INT16,
        data_1.ColumnType.UINT16,
        data_1.ColumnType.INT32,
        data_1.ColumnType.UINT32,
        data_1.ColumnType.INT64,
        data_1.ColumnType.UINT64,
        data_1.ColumnType.FLOAT32,
        data_1.ColumnType.FLOAT64,
        data_1.ColumnType.DATE,
        data_1.ColumnType.LOCAL_TIME,
        data_1.ColumnType.ZONED_TIME,
        data_1.ColumnType.LOCAL_DATETIME,
        data_1.ColumnType.ZONED_DATETIME,
        data_1.ColumnType.DURATION,
        data_1.ColumnType.GEOGRAPHY,
    ].includes(t);
}
function asBuffer(value) {
    if (Buffer.isBuffer(value))
        return value;
    if (value instanceof Uint8Array)
        return Buffer.from(value);
    if (typeof value === "string")
        return Buffer.from(value, "base64");
    return Buffer.alloc(0);
}
function text(value) {
    return asBuffer(value).toString("utf8");
}
function toBigInt(value) {
    if (typeof value === "bigint")
        return value;
    if (typeof value === "number" || typeof value === "string")
        return BigInt(value);
    const v = value;
    if (v && typeof v.low === "number")
        return BigInt.asIntN(64, BigInt(v.low >>> 0) | (BigInt(v.high ?? 0) << 32n));
    return 0n;
}
function readI16(b, p, o) {
    return o === "LE" ? b.readInt16LE(p) : b.readInt16BE(p);
}
function readU16(b, p, o) {
    return o === "LE" ? b.readUInt16LE(p) : b.readUInt16BE(p);
}
function readI32(b, p, o) {
    return o === "LE" ? b.readInt32LE(p) : b.readInt32BE(p);
}
function readU32(b, p, o) {
    return o === "LE" ? b.readUInt32LE(p) : b.readUInt32BE(p);
}
function readI64(b, p, o) {
    return o === "LE" ? b.readBigInt64LE(p) : b.readBigInt64BE(p);
}
function readU64(b, p, o) {
    return o === "LE" ? b.readBigUInt64LE(p) : b.readBigUInt64BE(p);
}
function readF32(b, p, o) {
    return o === "LE" ? b.readFloatLE(p) : b.readFloatBE(p);
}
function readF64(b, p, o) {
    return o === "LE" ? b.readDoubleLE(p) : b.readDoubleBE(p);
}
function shiftDateTime(d, minutes) {
    const date = new Date(0);
    date.setUTCFullYear(d.year, d.month - 1, d.day);
    date.setUTCHours(d.hour, d.minute + minutes, d.second, Math.floor(d.microsecond / 1000));
    return new data_1.NDateTime(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), d.microsecond);
}
function planInfoFromProto(p) {
    if (!p)
        return new data_1.PlanInfoNode();
    return new data_1.PlanInfoNode(text(p.id), text(p.name), text(p.details), Number(p.timeMs ?? 0), toBigInt(p.rows), Number(p.memoryKib ?? 0), Number(p.blockedMs ?? 0), (p.children ?? []).map(planInfoFromProto));
}
function extraInfoFromProto(response) {
    const e = new data_1.ExtraInfo(), summary = response?.summary, elapsed = summary?.elapsedTime, stats = summary?.queryStats;
    e.cursor = response?.cursor ? text(response.cursor) : undefined;
    e.affectedNodes = toBigInt(stats?.numAffectedNodes);
    e.affectedEdges = toBigInt(stats?.numAffectedEdges);
    e.numExportedRecords = toBigInt(stats?.numExportedRecords);
    e.exportPaths = (stats?.exportedPaths ?? []).map(text);
    e.totalServerTimeUs = toBigInt(elapsed?.totalServerTimeUs);
    e.parseTimeUs = toBigInt(elapsed?.parseTimeUs);
    e.buildTimeUs = toBigInt(elapsed?.buildTimeUs);
    e.optimizeTimeUs = toBigInt(elapsed?.optimizeTimeUs);
    e.serializeTimeUs = toBigInt(elapsed?.serializeTimeUs);
    e.numWarnings = toBigInt(summary?.numWarnings);
    return e;
}
//# sourceMappingURL=decode.js.map