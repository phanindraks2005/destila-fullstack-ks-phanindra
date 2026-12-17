/**
 * Load the engine's input (EngineData) from the database. No caching here, and no
 * Next.js imports, so scripts (npm run score) can use it too.
 */
import type { Db } from "./client";
import * as t from "./schema";
import type { EngineData } from "../engine/types";

export async function queryEngineData(q: Db): Promise<EngineData> {
  const [products, vendors, people, customers, bom, salesOrders, salesOrderLines, productionPlan, productionActuals, purchaseOrders, purchaseOrderLines, receipts, qualityChecks, inventorySnapshots] = await Promise.all([
    q.select({ productCode: t.products.productCode, name: t.products.name, type: t.products.type }).from(t.products),
    q.select({ vendorId: t.vendors.vendorId, name: t.vendors.name, country: t.vendors.country, lane: t.vendors.lane }).from(t.vendors),
    q.select({ personId: t.people.personId, name: t.people.name, department: t.people.department, role: t.people.role }).from(t.people),
    q.select({ customerId: t.customers.customerId, name: t.customers.name }).from(t.customers),
    q.select({ fgCode: t.bom.fgCode, rmCode: t.bom.rmCode, qtyPerFg: t.bom.qtyPerFg, bomStatus: t.bom.bomStatus }).from(t.bom),
    q.select({ soId: t.salesOrders.soId, customerId: t.salesOrders.customerId, createdAt: t.salesOrders.createdAt, dueDate: t.salesOrders.dueDate, status: t.salesOrders.status }).from(t.salesOrders),
    q.select({ soId: t.salesOrderLines.soId, fgCode: t.salesOrderLines.fgCode, qty: t.salesOrderLines.qty, unitPrice: t.salesOrderLines.unitPrice }).from(t.salesOrderLines),
    q.select({ planLineId: t.productionPlan.planLineId, planVersion: t.productionPlan.planVersion, planStatus: t.productionPlan.planStatus, buildDate: t.productionPlan.buildDate, soId: t.productionPlan.soId, fgCode: t.productionPlan.fgCode, plannedQty: t.productionPlan.plannedQty }).from(t.productionPlan),
    q.select({ buildDate: t.productionActuals.buildDate, soId: t.productionActuals.soId, fgCode: t.productionActuals.fgCode, builtQty: t.productionActuals.builtQty, suspectedDuplicate: t.productionActuals.suspectedDuplicate }).from(t.productionActuals),
    q.select({ poId: t.purchaseOrders.poId, vendorId: t.purchaseOrders.vendorId, buyerId: t.purchaseOrders.buyerId, soId: t.purchaseOrders.soId, createdAt: t.purchaseOrders.createdAt, approvedAt: t.purchaseOrders.approvedAt }).from(t.purchaseOrders),
    q.select({ poLineId: t.purchaseOrderLines.poLineId, poId: t.purchaseOrderLines.poId, rmCode: t.purchaseOrderLines.rmCode, qty: t.purchaseOrderLines.qty, promisedDate: t.purchaseOrderLines.promisedDate }).from(t.purchaseOrderLines),
    q.select({ receiptId: t.receipts.receiptId, poLineId: t.receipts.poLineId, grnDate: t.receipts.grnDate, qty: t.receipts.qty }).from(t.receipts),
    q.select({ receiptId: t.qualityChecks.receiptId, checkedAt: t.qualityChecks.checkedAt, qtyPassed: t.qualityChecks.qtyPassed, qtyRejected: t.qualityChecks.qtyRejected, checkedBy: t.qualityChecks.checkedBy }).from(t.qualityChecks),
    q.select({ snapshotDate: t.inventorySnapshots.snapshotDate, rmCode: t.inventorySnapshots.rmCode, soId: t.inventorySnapshots.soId, qtyUsable: t.inventorySnapshots.qtyUsable }).from(t.inventorySnapshots),
  ]);
  return { products, vendors, people, customers, bom, salesOrders, salesOrderLines, productionPlan, productionActuals, purchaseOrders, purchaseOrderLines, receipts, qualityChecks, inventorySnapshots };}
