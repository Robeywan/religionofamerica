// Encode only generated map files. Keep source data and public CSVs unchanged.
export function encodeSnapshotPart(part) {
  const schema = [], tokens = [];
  const shapes = new Map(), references = new Map(), counts = new Map();
  function count(value) {
    if (typeof value === 'string' && value.length > 4) {
      counts.set(value, (counts.get(value) || 0) + 1);
    } else if (value && typeof value === 'object') {
      for (const item of Object.values(value)) count(item);
    }
  }
  function encode(value) {
    if (typeof value === 'string' && counts.get(value) > 1) {
      if (!references.has(value)) references.set(value, -tokens.push(value));
      return [references.get(value)];
    }
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return [0, ...value.map(encode)];
    const keys = Object.keys(value);
    const shape = JSON.stringify(keys);
    if (!shapes.has(shape)) shapes.set(shape, schema.push(keys));
    return [shapes.get(shape), ...keys.map(key => encode(value[key]))];
  }
  count(part);
  const data = encode(part);
  return {encoding: 'snapshot-tables-v2', schema, tokens, data};
}
