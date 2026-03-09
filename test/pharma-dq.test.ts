// ============================================
// UNIT TESTS FOR PHARMA-DQ QUALITY HANDLER
// ============================================

// To run: npx jest test/quality-check.test.ts

// We need to extract the functions from index.ts to test them
// For now, we duplicate the logic here for testing
// In production, you'd refactor into separate modules

// ============================================
// COPY OF INTERFACES AND FUNCTIONS TO TEST
// ============================================

interface ShipmentRecord {
  shipment_id: string;
  supplier_id: string;
  ndc_code: string;
  drug_name: string;
  lot_number: string;
  quantity: string;
  unit_price: string;
  manufacture_date: string;
  expiry_date: string;
  destination_dea: string;
  temperature_zone: string;
  ship_date: string;
}

interface ValidationResult {
  record: ShipmentRecord;
  score: number;
  passed: string[];
  failed: string[];
}

const VALID_SUPPLIERS = ['SUP-1001', 'SUP-1002', 'SUP-1003', 'SUP-1004', 'SUP-1005'];
const VALID_TEMP_ZONES = ['CRT', 'COLD', 'FROZEN'];

function isValidDate(dateStr: string): boolean {
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

function parseCSV(csvString: string): ShipmentRecord[] {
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

function validateFile(key: string): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!key.endsWith('.csv')) {
    reasons.push('File must be .csv format');
  }
  const fileName = key.split('/').pop() || '';
  const namePattern = /^shipments_\d{4}-\d{2}-\d{2}\.csv$/;
  if (!namePattern.test(fileName)) {
    reasons.push('File name must follow pattern: shipments_YYYY-MM-DD.csv');
  }
  return { valid: reasons.length === 0, reasons };
}

function validateRecord(record: ShipmentRecord): ValidationResult {
  const passed: string[] = [];
  const failed: string[] = [];

  const shipmentIdPattern = /^SHP-\d{8}-\d{4}$/;
  if (record.shipment_id && shipmentIdPattern.test(record.shipment_id)) {
    passed.push('shipment_id: valid format');
  } else {
    failed.push('shipment_id: missing or invalid format');
  }

  if (record.supplier_id && VALID_SUPPLIERS.includes(record.supplier_id)) {
    passed.push('supplier_id: exists in supplier master');
  } else {
    failed.push('supplier_id: missing or not found in supplier master');
  }

  const ndcPattern = /^\d{5}-\d{3,4}-\d{2}$/;
  if (record.ndc_code && ndcPattern.test(record.ndc_code)) {
    passed.push('ndc_code: valid NDC format');
  } else {
    failed.push('ndc_code: missing or invalid format');
  }

  if (record.drug_name && record.drug_name.trim().length > 0) {
    passed.push('drug_name: present');
  } else {
    failed.push('drug_name: missing or empty');
  }

  const lotPattern = /^LOT\d{4}-[A-Z0-9]+$/;
  if (record.lot_number && lotPattern.test(record.lot_number)) {
    passed.push('lot_number: valid format');
  } else {
    failed.push('lot_number: missing or invalid format');
  }

  const qty = parseInt(record.quantity);
  if (!isNaN(qty) && qty > 0 && Number.isInteger(qty)) {
    passed.push('quantity: valid positive integer');
  } else {
    failed.push('quantity: missing or not a positive integer');
  }

  const price = parseFloat(record.unit_price);
  if (!isNaN(price) && price > 0) {
    passed.push('unit_price: valid positive number');
  } else {
    failed.push('unit_price: missing or not a positive number');
  }

  if (record.manufacture_date && isValidDate(record.manufacture_date)) {
    const mfgDate = new Date(record.manufacture_date);
    if (mfgDate <= new Date()) {
      passed.push('manufacture_date: valid and not future');
    } else {
      failed.push('manufacture_date: cannot be a future date');
    }
  } else {
    failed.push('manufacture_date: missing or invalid date');
  }

  if (record.expiry_date && isValidDate(record.expiry_date)) {
    const expDate = new Date(record.expiry_date);
    const mfgDate = new Date(record.manufacture_date);
    if (expDate > mfgDate && expDate > new Date()) {
      passed.push('expiry_date: valid');
    } else {
      failed.push('expiry_date: must be after manufacture_date and not expired');
    }
  } else {
    failed.push('expiry_date: missing or invalid date');
  }

  const deaPattern = /^[A-Z]{2}\d{7}$/;
  if (record.destination_dea && deaPattern.test(record.destination_dea)) {
    passed.push('destination_dea: valid DEA format');
  } else {
    failed.push('destination_dea: missing or invalid');
  }

  if (record.temperature_zone && VALID_TEMP_ZONES.includes(record.temperature_zone)) {
    passed.push('temperature_zone: valid zone');
  } else {
    failed.push('temperature_zone: missing or invalid');
  }

  if (record.ship_date && isValidDate(record.ship_date)) {
    const shipDate = new Date(record.ship_date);
    const mfgDate = new Date(record.manufacture_date);
    if (shipDate >= mfgDate) {
      passed.push('ship_date: valid');
    } else {
      failed.push('ship_date: must be on or after manufacture_date');
    }
  } else {
    failed.push('ship_date: missing or invalid date');
  }

  const totalRules = passed.length + failed.length;
  const score = Math.round((passed.length / totalRules) * 100);

  return { record, score, passed, failed };
}

// ============================================
// TESTS
// ============================================

describe('Layer 1: File Validation', () => {

  test('valid file name passes', () => {
    const result = validateFile('shipments_2024-03-01.csv');
    expect(result.valid).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });

  test('file with folder prefix passes', () => {
    const result = validateFile('uploads/shipments_2024-03-01.csv');
    expect(result.valid).toBe(true);
  });

  test('non-csv file fails', () => {
    const result = validateFile('shipments_2024-03-01.xlsx');
    expect(result.valid).toBe(false);
    expect(result.reasons).toContain('File must be .csv format');
  });

  test('wrong naming convention fails', () => {
    const result = validateFile('random_upload.csv');
    expect(result.valid).toBe(false);
    expect(result.reasons).toContain('File name must follow pattern: shipments_YYYY-MM-DD.csv');
  });

  test('json file fails both checks', () => {
    const result = validateFile('data.json');
    expect(result.valid).toBe(false);
    expect(result.reasons).toHaveLength(2);
  });
});

describe('Layer 2: Record Validation', () => {

  const perfectRecord: ShipmentRecord = {
    shipment_id: 'SHP-20240301-0001',
    supplier_id: 'SUP-1001',
    ndc_code: '00069-3150-83',
    drug_name: 'Lipitor 20mg',
    lot_number: 'LOT2024-A1',
    quantity: '500',
    unit_price: '12.50',
    manufacture_date: '2024-01-15',
    expiry_date: '2028-01-15',
    destination_dea: 'AB1234567',
    temperature_zone: 'CRT',
    ship_date: '2024-03-01',
  };

  test('perfect record scores 100', () => {
    const result = validateRecord(perfectRecord);
    expect(result.score).toBe(100);
    expect(result.failed).toHaveLength(0);
    expect(result.passed).toHaveLength(12);
  });

  test('invalid NDC code fails', () => {
    const record = { ...perfectRecord, ndc_code: '12345' };
    const result = validateRecord(record);
    expect(result.score).toBeLessThan(100);
    expect(result.failed.some(f => f.includes('ndc_code'))).toBe(true);
  });

  test('missing drug name fails', () => {
    const record = { ...perfectRecord, drug_name: '' };
    const result = validateRecord(record);
    expect(result.score).toBeLessThan(100);
    expect(result.failed.some(f => f.includes('drug_name'))).toBe(true);
  });

  test('invalid supplier fails', () => {
    const record = { ...perfectRecord, supplier_id: 'SUP-9999' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('supplier_id'))).toBe(true);
  });

  test('negative quantity fails', () => {
    const record = { ...perfectRecord, quantity: '-50' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('quantity'))).toBe(true);
  });

  test('expired drug fails', () => {
    const record = { ...perfectRecord, expiry_date: '2020-01-01' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('expiry_date'))).toBe(true);
  });

  test('future manufacture date fails', () => {
    const record = { ...perfectRecord, manufacture_date: '2030-01-01' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('manufacture_date'))).toBe(true);
  });

  test('invalid DEA number fails', () => {
    const record = { ...perfectRecord, destination_dea: '123' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('destination_dea'))).toBe(true);
  });

  test('invalid temperature zone fails', () => {
    const record = { ...perfectRecord, temperature_zone: 'WARM' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('temperature_zone'))).toBe(true);
  });

  test('invalid shipment ID format fails', () => {
    const record = { ...perfectRecord, shipment_id: 'INVALID-ID' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('shipment_id'))).toBe(true);
  });

  test('invalid lot number format fails', () => {
    const record = { ...perfectRecord, lot_number: 'BADLOT' };
    const result = validateRecord(record);
    expect(result.failed.some(f => f.includes('lot_number'))).toBe(true);
  });

  test('record with all fields invalid scores 0', () => {
    const badRecord: ShipmentRecord = {
      shipment_id: '',
      supplier_id: 'SUP-9999',
      ndc_code: 'XXXXX',
      drug_name: '',
      lot_number: 'NOLOT',
      quantity: '0',
      unit_price: '-5',
      manufacture_date: 'invalid',
      expiry_date: 'invalid',
      destination_dea: '123',
      temperature_zone: 'WARM',
      ship_date: 'not-a-date',
    };
    const result = validateRecord(badRecord);
    expect(result.score).toBe(0);
    expect(result.failed).toHaveLength(12);
  });
});

describe('CSV Parser', () => {

  test('parses valid CSV correctly', () => {
    const csv = `shipment_id,supplier_id,ndc_code,drug_name,lot_number,quantity,unit_price,manufacture_date,expiry_date,destination_dea,temperature_zone,ship_date
SHP-20240301-0001,SUP-1001,00069-3150-83,Lipitor 20mg,LOT2024-A1,500,12.50,2024-01-15,2026-01-15,AB1234567,CRT,2024-03-01`;
    const records = parseCSV(csv);
    expect(records).toHaveLength(1);
    expect(records[0].shipment_id).toBe('SHP-20240301-0001');
    expect(records[0].drug_name).toBe('Lipitor 20mg');
  });

  test('handles multiple rows', () => {
    const csv = `shipment_id,supplier_id,ndc_code,drug_name,lot_number,quantity,unit_price,manufacture_date,expiry_date,destination_dea,temperature_zone,ship_date
SHP-20240301-0001,SUP-1001,00069-3150-83,Lipitor,LOT2024-A1,500,12.50,2024-01-15,2026-01-15,AB1234567,CRT,2024-03-01
SHP-20240301-0002,SUP-1002,00078-0456-05,Xarelto,LOT2024-B3,250,45.00,2024-02-10,2027-02-10,CD2345678,COLD,2024-03-15`;
    const records = parseCSV(csv);
    expect(records).toHaveLength(2);
  });

  test('handles missing values as empty strings', () => {
    const csv = `shipment_id,supplier_id,ndc_code,drug_name,lot_number,quantity,unit_price,manufacture_date,expiry_date,destination_dea,temperature_zone,ship_date
,,,,,,,,,,,`;
    const records = parseCSV(csv);
    expect(records).toHaveLength(1);
    expect(records[0].shipment_id).toBe('');
    expect(records[0].drug_name).toBe('');
  });
});

describe('Scoring Logic', () => {

  test('score is calculated as percentage of passed rules', () => {
    const record: ShipmentRecord = {
      shipment_id: 'SHP-20240301-0001',
      supplier_id: 'SUP-1001',
      ndc_code: '00069-3150-83',
      drug_name: 'Lipitor 20mg',
      lot_number: 'LOT2024-A1',
      quantity: '500',
      unit_price: '12.50',
      manufacture_date: '2024-01-15',
      expiry_date: '2028-01-15',
      destination_dea: 'AB1234567',
      temperature_zone: 'CRT',
      ship_date: '2024-03-01',
    };
    const result = validateRecord(record);
    // 12 rules, all pass = 100%
    expect(result.score).toBe(100);
    expect(result.passed.length + result.failed.length).toBe(12);
  });

  test('score rounds correctly', () => {
    // 1 failure out of 12 = 11/12 = 91.67 -> rounds to 92
    const record: ShipmentRecord = {
      shipment_id: 'SHP-20240301-0001',
      supplier_id: 'SUP-1001',
      ndc_code: '12345', // invalid
      drug_name: 'Lipitor 20mg',
      lot_number: 'LOT2024-A1',
      quantity: '500',
      unit_price: '12.50',
      manufacture_date: '2024-01-15',
      expiry_date: '2028-01-15',
      destination_dea: 'AB1234567',
      temperature_zone: 'CRT',
      ship_date: '2024-03-01',
    };
    const result = validateRecord(record);
    expect(result.score).toBe(92);
    expect(result.failed).toHaveLength(1);
  });
});