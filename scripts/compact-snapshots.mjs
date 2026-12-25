// Internal PWA data only. Do not pack the public downloads or yearly index.
export const researchTables = new Set([
  'religion-data.json', 'national-religion-data.json', 'state-year-research.json',
  'modern-state-records.json', 'historical-gss-state-model.json', 'historical-religion-data.json',
  'state-records-1975-2000.json', 'census-expanded-state-records.json', 'yearly-religion-polls.json'
]);

export function encodeResearchData(record) {
  // The offline installer needs this list before the app has been loaded.
  const table = encodeSnapshotPart(record);
  if (record.snapshotFiles) table.snapshotFiles = record.snapshotFiles;
  return table;
}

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
