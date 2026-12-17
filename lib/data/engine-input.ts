/**
 * Map cleaned CSV tables (lib/data/clean.ts) to the engine's input shape.
 * Lets tests and scripts run the engine straight from the CSVs, with no database.
 */
import type { CleanTables } from "./clean";
import type { EngineData } from "../engine/types";

export function engineDataFromClean(t: CleanTables): EngineData {
  return {
    products: t.products.map(({ productCode, name, type }) => ({ productCode, name, type })),
    vendors: t.vendors.map(({ vendorId, name, country, lane }) => ({ vendorId, name, country, lane })),
    people: t.people.map(({ personId, name, department, role }) => ({ personId, name, department, role })),
    customers: t.customers.map(({ customerId, name }) => ({ customerId, name })),
    bom: t.bom.map(({ fgCode, rmCode, qtyPerFg, bomStatus }) => ({ fgCode, rmCode, qtyPerFg, bomStatus })),
    salesOrders: t.salesOrders.map(({ soId, customerId, createdAt, dueDate, status }) => ({ soId, customerId, createdAt, dueDate, status })),
    salesOrderLines: t.salesOrderLines.map(({ soId, fgCode, qty, unitPrice }) => ({ soId, fgCode, qty, unitPrice })),
    productionPlan: t.productionPlan.map(({ planLineId, planVersion, planStatus, buildDate, soId, fgCode, plannedQty }) => ({ planLineId, planVersion, planStatus, buildDate, soId, fgCode, plannedQty })),
    productionActuals: t.productionActuals.map(({ buildDate, soId, fgCode, builtQty, suspectedDuplicate }) => ({ buildDate, soId, fgCode, builtQty, suspectedDuplicate: suspectedDuplicate ?? false })),
    purchaseOrders: t.purchaseOrders.map(({ poId, vendorId, buyerId, soId, createdAt, approvedAt }) => ({ poId, vendorId, buyerId, soId, createdAt, approvedAt: approvedAt ?? null })),
    purchaseOrderLines: t.purchaseOrderLines.map(({ poLineId, poId, rmCode, qty, promisedDate }) => ({ poLineId, poId, rmCode, qty, promisedDate })),
    receipts: t.receipts.map(({ receiptId, poLineId, grnDate, qty }) => ({ receiptId, poLineId, grnDate, qty })),
    qualityChecks: t.qualityChecks.map(({ receiptId, checkedAt, qtyPassed, qtyRejected, checkedBy }) => ({ receiptId, checkedAt, qtyPassed, qtyRejected, checkedBy })),
    inventorySnapshots: t.inventorySnapshots.map(({ snapshotDate, rmCode, soId, qtyUsable }) => ({ snapshotDate, rmCode, soId: soId ?? null, qtyUsable })),
  };
}
