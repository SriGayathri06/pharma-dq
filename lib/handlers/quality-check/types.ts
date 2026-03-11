// ============================================
// TYPES & CONSTANTS
// ============================================

// Defines the shape of each CSV row
export interface ShipmentRecord {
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

// Result of validating a single record
export interface ValidationResult {
  record: ShipmentRecord;
  score: number;
  passed: string[];
  failed: string[];
}

// Supplier master list — in production this would come from Aurora PostgreSQL
export const VALID_SUPPLIERS = ['SUP-1001', 'SUP-1002', 'SUP-1003', 'SUP-1004', 'SUP-1005'];

// Allowed temperature zones for pharma shipments
export const VALID_TEMP_ZONES = ['CRT', 'COLD', 'FROZEN'];