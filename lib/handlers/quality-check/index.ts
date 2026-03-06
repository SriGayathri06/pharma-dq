import { S3Event } from 'aws-lambda';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';

const s3Client = new S3Client({});

// ============================================
// INTERFACES
// ============================================

// Shipment record interface — defines the shape of each CSV row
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

// Validation result for each record
interface ValidationResult {
  record: ShipmentRecord;
  score: number;
  passed: string[];
  failed: string[];
}

// ============================================
// CONSTANTS
// ============================================

// Supplier master list — in production this would come from Aurora PostgreSQL
const VALID_SUPPLIERS = ['SUP-1001', 'SUP-1002', 'SUP-1003', 'SUP-1004', 'SUP-1005'];

// Allowed temperature zones
const VALID_TEMP_ZONES = ['CRT', 'COLD', 'FROZEN'];

// ============================================
// HELPERS
// ============================================

// Check if a string is a valid date
function isValidDate(dateStr: string): boolean {
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

// Parse CSV string into array of ShipmentRecords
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

// ============================================
// LAYER 1: FILE-LEVEL VALIDATION
// ============================================

function validateFile(key: string): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];

  // Check file extension
  if (!key.endsWith('.csv')) {
    reasons.push('File must be .csv format');
  }

  // Check naming convention: shipments_YYYY-MM-DD.csv
  const fileName = key.split('/').pop() || '';
  const namePattern = /^shipments_\d{4}-\d{2}-\d{2}\.csv$/;
  if (!namePattern.test(fileName)) {
    reasons.push('File name must follow pattern: shipments_YYYY-MM-DD.csv');
  }

  return { valid: reasons.length === 0, reasons };
}

// ============================================
// LAYER 2: RECORD-LEVEL VALIDATION
// ============================================

function validateRecord(record: ShipmentRecord): ValidationResult {
  const passed: string[] = [];
  const failed: string[] = [];

  // Rule 1: shipment_id — required, format SHP-XXXXXXXX-XXXX
  const shipmentIdPattern = /^SHP-\d{8}-\d{4}$/;
  if (record.shipment_id && shipmentIdPattern.test(record.shipment_id)) {
    passed.push('shipment_id: valid format');
  } else {
    failed.push('shipment_id: missing or invalid format (expected SHP-XXXXXXXX-XXXX)');
  }

  // Rule 2: supplier_id — must exist in supplier master
  if (record.supplier_id && VALID_SUPPLIERS.includes(record.supplier_id)) {
    passed.push('supplier_id: exists in supplier master');
  } else {
    failed.push('supplier_id: missing or not found in supplier master');
  }

  // Rule 3: ndc_code — valid NDC format (5-4-2 or 5-3-2)
  const ndcPattern = /^\d{5}-\d{3,4}-\d{2}$/;
  if (record.ndc_code && ndcPattern.test(record.ndc_code)) {
    passed.push('ndc_code: valid NDC format');
  } else {
    failed.push('ndc_code: missing or invalid format (expected 5-4-2 or 5-3-2)');
  }

  // Rule 4: drug_name — required, non-empty
  if (record.drug_name && record.drug_name.trim().length > 0) {
    passed.push('drug_name: present');
  } else {
    failed.push('drug_name: missing or empty');
  }

  // Rule 5: lot_number — required, alphanumeric pattern
  const lotPattern = /^LOT\d{4}-[A-Z0-9]+$/;
  if (record.lot_number && lotPattern.test(record.lot_number)) {
    passed.push('lot_number: valid format');
  } else {
    failed.push('lot_number: missing or invalid format (expected LOT####-XX)');
  }

  // Rule 6: quantity — positive integer
  const qty = parseInt(record.quantity);
  if (!isNaN(qty) && qty > 0 && Number.isInteger(qty)) {
    passed.push('quantity: valid positive integer');
  } else {
    failed.push('quantity: missing or not a positive integer');
  }

  // Rule 7: unit_price — positive decimal
  const price = parseFloat(record.unit_price);
  if (!isNaN(price) && price > 0) {
    passed.push('unit_price: valid positive number');
  } else {
    failed.push('unit_price: missing or not a positive number');
  }

  // Rule 8: manufacture_date — valid date, not in the future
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

  // Rule 9: expiry_date — valid, after manufacture_date, not expired
  if (record.expiry_date && isValidDate(record.expiry_date)) {
    const expDate = new Date(record.expiry_date);
    const mfgDate = new Date(record.manufacture_date);
    if (expDate > mfgDate && expDate > new Date()) {
      passed.push('expiry_date: valid, after manufacture and not expired');
    } else {
      failed.push('expiry_date: must be after manufacture_date and not expired');
    }
  } else {
    failed.push('expiry_date: missing or invalid date');
  }

  // Rule 10: destination_dea — 2 letters + 7 digits
  const deaPattern = /^[A-Z]{2}\d{7}$/;
  if (record.destination_dea && deaPattern.test(record.destination_dea)) {
    passed.push('destination_dea: valid DEA format');
  } else {
    failed.push('destination_dea: missing or invalid (expected 2 letters + 7 digits)');
  }

  // Rule 11: temperature_zone — must be CRT, COLD, or FROZEN
  if (record.temperature_zone && VALID_TEMP_ZONES.includes(record.temperature_zone)) {
    passed.push('temperature_zone: valid zone');
  } else {
    failed.push('temperature_zone: missing or invalid (must be CRT, COLD, or FROZEN)');
  }

  // Rule 12: ship_date — valid date, after manufacture_date
  if (record.ship_date && isValidDate(record.ship_date)) {
    const shipDate = new Date(record.ship_date);
    const mfgDate = new Date(record.manufacture_date);
    if (shipDate >= mfgDate) {
      passed.push('ship_date: valid and after manufacture_date');
    } else {
      failed.push('ship_date: must be on or after manufacture_date');
    }
  } else {
    failed.push('ship_date: missing or invalid date');
  }

  // Calculate score: percentage of rules that passed
  const totalRules = passed.length + failed.length;
  const score = Math.round((passed.length / totalRules) * 100);

  return { record, score, passed, failed };
}

// ============================================
// LAYER 3: ROUTE RESULTS TO CLEAN / QUARANTINE
// ============================================

async function routeResults(
  bucket: string,
  fileName: string,
  results: ValidationResult[]
): Promise<{ clean: number; quarantined: number }> {

  const cleanRecords = results.filter(r => r.score === 100);
  const quarantinedRecords = results.filter(r => r.score < 100);

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  // Write clean records
  if (cleanRecords.length > 0) {
    await s3Client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: `clean/${fileName}_${timestamp}.json`,
      Body: JSON.stringify(cleanRecords, null, 2),
      ContentType: 'application/json',
    }));
  }

  // Write quarantined records with failure details
  if (quarantinedRecords.length > 0) {
    await s3Client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: `quarantine/${fileName}_${timestamp}.json`,
      Body: JSON.stringify(quarantinedRecords, null, 2),
      ContentType: 'application/json',
    }));
  }

  return { clean: cleanRecords.length, quarantined: quarantinedRecords.length };
}

// ============================================
// HANDLER — ENTRY POINT
// ============================================

export const handler = async (event: S3Event): Promise<void> => {
  for (const record of event.Records) {
    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));

    console.log(`Processing file: ${key} from bucket: ${bucket}`);

    // Layer 1: Validate file
    const fileCheck = validateFile(key);
    if (!fileCheck.valid) {
      console.error(`File validation failed: ${fileCheck.reasons.join(', ')}`);
      return;
    }
    console.log('Layer 1 passed: file validation OK');

    // Read file from S3
    const response = await s3Client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key })
    );
    const body = await response.Body?.transformToString();

    if (!body) {
      console.error('Empty file');
      return;
    }

    // Parse CSV into records
    const shipments = parseCSV(body);
    console.log(`Parsed ${shipments.length} records`);

    // Layer 2: Validate each record
    const results = shipments.map(shipment => validateRecord(shipment));
    console.log('Layer 2 complete: all records validated');

    // Layer 3: Route to clean/ or quarantine/
    const fileName = key.split('/').pop()?.replace('.csv', '') || 'unknown';
    const counts = await routeResults(bucket, fileName, results);

    // Summary
    const avgScore = Math.round(
      results.reduce((sum, r) => sum + r.score, 0) / results.length
    );
    console.log(`Layer 3 complete: ${counts.clean} clean, ${counts.quarantined} quarantined`);
    console.log(`Average quality score: ${avgScore}/100`);
  }
};