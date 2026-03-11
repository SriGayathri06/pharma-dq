// ============================================
// CSV PARSER
// ============================================

import { ShipmentRecord } from './types';

// Converts raw CSV string into an array of ShipmentRecord objects
export function parseCSV(csvString: string): ShipmentRecord[] {
  const lines = csvString.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());

  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim());
    const record: any = {};
    headers.forEach((header, index) => {
      record[header] = values[index] || '';
    });
    return record as ShipmentRecord;
  });
}