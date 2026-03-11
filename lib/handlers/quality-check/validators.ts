// ============================================
// VALIDATORS — FILE & RECORD LEVEL
// ============================================

import {
  ShipmentRecord,
  ValidationResult,
  VALID_SUPPLIERS,
  VALID_TEMP_ZONES,
} from './types';

// Helper: check if a string is a valid date
function isValidDate(dateStr: string): boolean {
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

// ============================================
// LAYER 1: FILE-LEVEL VALIDATION
// ============================================

export function validateFile(key: string): { valid: boolean; reasons: string[] } {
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

export function validateRecord(record: ShipmentRecord): ValidationResult {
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