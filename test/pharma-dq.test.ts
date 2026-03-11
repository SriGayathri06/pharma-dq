// ============================================
// UNIT TESTS — imports directly from source code
// ============================================

import { validateFile, validateRecord } from '../lib/handlers/quality-check/validators';
import { parseCSV } from '../lib/handlers/quality-check/parser';
import { ShipmentRecord } from '../lib/handlers/quality-check/types';

// ============================================
// LAYER 1: FILE VALIDATION TESTS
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

// ============================================
// LAYER 2: RECORD VALIDATION TESTS
// ============================================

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

// ============================================
// CSV PARSER TESTS
// ============================================

describe('CSV Parser', () => {

  test('parses valid CSV correctly', () => {
    const csv = `shipment_id,supplier_id,ndc_code,drug_name,lot_number,quantity,unit_price,manufacture_date,expiry_date,destination_dea,temperature_zone,ship_date
SHP-20240301-0001,SUP-1001,00069-3150-83,Lipitor 20mg,LOT2024-A1,500,12.50,2024-01-15,2028-01-15,AB1234567,CRT,2024-03-01`;
    const records = parseCSV(csv);
    expect(records).toHaveLength(1);
    expect(records[0].shipment_id).toBe('SHP-20240301-0001');
    expect(records[0].drug_name).toBe('Lipitor 20mg');
  });

  test('handles multiple rows', () => {
    const csv = `shipment_id,supplier_id,ndc_code,drug_name,lot_number,quantity,unit_price,manufacture_date,expiry_date,destination_dea,temperature_zone,ship_date
SHP-20240301-0001,SUP-1001,00069-3150-83,Lipitor,LOT2024-A1,500,12.50,2024-01-15,2028-01-15,AB1234567,CRT,2024-03-01
SHP-20240301-0002,SUP-1002,00078-0456-05,Xarelto,LOT2024-B3,250,45.00,2024-02-10,2028-02-10,CD2345678,COLD,2024-03-15`;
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

// ============================================
// SCORING LOGIC TESTS
// ============================================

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
    expect(result.score).toBe(100);
    expect(result.passed.length + result.failed.length).toBe(12);
  });

  test('score rounds correctly', () => {
    const record: ShipmentRecord = {
      shipment_id: 'SHP-20240301-0001',
      supplier_id: 'SUP-1001',
      ndc_code: '12345',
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