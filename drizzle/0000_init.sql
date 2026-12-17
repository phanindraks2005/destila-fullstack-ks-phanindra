CREATE TYPE "public"."bom_status" AS ENUM('approved', 'pending');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('INR', 'CNY', 'USD');--> statement-breakpoint
CREATE TYPE "public"."inbox_severity" AS ENUM('Critical', 'Warning', 'Watch');--> statement-breakpoint
CREATE TYPE "public"."inbox_stage" AS ENUM('BOM not approved', 'PO not raised', 'PO awaiting approval', 'PO raised (with supplier)', 'Partly received', 'In quality check', 'Received, short');--> statement-breakpoint
CREATE TYPE "public"."issue_severity" AS ENUM('info', 'warning', 'error');--> statement-breakpoint
CREATE TYPE "public"."plan_status" AS ENUM('final', 'draft');--> statement-breakpoint
CREATE TYPE "public"."po_status" AS ENUM('approved', 'draft');--> statement-breakpoint
CREATE TYPE "public"."product_type" AS ENUM('FG', 'RM');--> statement-breakpoint
CREATE TYPE "public"."so_status" AS ENUM('confirmed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."vendor_lane" AS ENUM('Domestic', 'Import');--> statement-breakpoint
CREATE TABLE "bom" (
	"id" serial PRIMARY KEY NOT NULL,
	"fg_code" text NOT NULL,
	"rm_code" text NOT NULL,
	"qty_per_fg" integer NOT NULL,
	"bom_version" integer NOT NULL,
	"bom_status" "bom_status" NOT NULL,
	"source_line" integer NOT NULL,
	CONSTRAINT "bom_fgCode_rmCode_bomVersion_unique" UNIQUE("fg_code","rm_code","bom_version")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"customer_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"segment" text NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_issues" (
	"id" serial PRIMARY KEY NOT NULL,
	"table_name" text NOT NULL,
	"row_ref" text,
	"issue_type" text NOT NULL,
	"severity" "issue_severity" NOT NULL,
	"details" text NOT NULL,
	"action_taken" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"snapshot_date" date NOT NULL,
	"rm_code" text NOT NULL,
	"so_id" text,
	"qty_usable" integer NOT NULL,
	"source_line" integer NOT NULL,
	CONSTRAINT "inventory_snapshots_snapshotDate_rmCode_soId_unique" UNIQUE NULLS NOT DISTINCT("snapshot_date","rm_code","so_id")
);
--> statement-breakpoint
CREATE TABLE "load_stats" (
	"table_name" text PRIMARY KEY NOT NULL,
	"source_file" text NOT NULL,
	"rows_in_file" integer NOT NULL,
	"rows_loaded" integer NOT NULL,
	"rows_excluded" integer NOT NULL,
	"loaded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "people" (
	"person_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"department" text NOT NULL,
	"role" text NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "production_actuals" (
	"id" serial PRIMARY KEY NOT NULL,
	"build_date" date NOT NULL,
	"so_id" text NOT NULL,
	"fg_code" text NOT NULL,
	"built_qty" integer NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "production_plan" (
	"plan_line_id" text PRIMARY KEY NOT NULL,
	"plan_version" text NOT NULL,
	"plan_status" "plan_status" NOT NULL,
	"build_date" date NOT NULL,
	"so_id" text NOT NULL,
	"fg_code" text NOT NULL,
	"planned_qty" integer NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"product_code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" "product_type" NOT NULL,
	"category" text NOT NULL,
	"uom" text NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_order_lines" (
	"po_line_id" text PRIMARY KEY NOT NULL,
	"po_id" text NOT NULL,
	"rm_code" text NOT NULL,
	"qty" integer NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"promised_date" date NOT NULL,
	"qty_received" integer NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"po_id" text PRIMARY KEY NOT NULL,
	"vendor_id" text NOT NULL,
	"buyer_id" text NOT NULL,
	"so_id" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"approved_at" timestamp,
	"currency" "currency" NOT NULL,
	"status" "po_status" NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quality_checks" (
	"receipt_id" text PRIMARY KEY NOT NULL,
	"checked_at" timestamp NOT NULL,
	"qty_passed" integer NOT NULL,
	"qty_rejected" integer NOT NULL,
	"checked_by" text NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"receipt_id" text PRIMARY KEY NOT NULL,
	"po_line_id" text NOT NULL,
	"gate_date" date,
	"grn_date" date NOT NULL,
	"qty" integer NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_order_lines" (
	"so_line_id" text PRIMARY KEY NOT NULL,
	"so_id" text NOT NULL,
	"fg_code" text NOT NULL,
	"qty" integer NOT NULL,
	"unit_price" numeric(14, 2) NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_orders" (
	"so_id" text PRIMARY KEY NOT NULL,
	"customer_id" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"due_date" date NOT NULL,
	"salesperson_id" text NOT NULL,
	"status" "so_status" NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "value_chain_inbox" (
	"id" serial PRIMARY KEY NOT NULL,
	"customer" text NOT NULL,
	"so_id" text NOT NULL,
	"so_due_date" date NOT NULL,
	"so_value" numeric(16, 2) NOT NULL,
	"fg_code" text NOT NULL,
	"fg_name" text NOT NULL,
	"build_date" date NOT NULL,
	"planned_qty" integer NOT NULL,
	"value_at_risk" numeric(16, 2),
	"rm_code" text NOT NULL,
	"rm_name" text NOT NULL,
	"qty_needed" integer NOT NULL,
	"qty_usable" integer NOT NULL,
	"stage" "inbox_stage" NOT NULL,
	"owner" text NOT NULL,
	"days_in_stage" integer NOT NULL,
	"root_cause" text NOT NULL,
	"severity" "inbox_severity" NOT NULL,
	"vendor" text,
	"po_id" text,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"vendor_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text NOT NULL,
	"lane" "vendor_lane" NOT NULL,
	"source_line" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bom" ADD CONSTRAINT "bom_fg_code_products_product_code_fk" FOREIGN KEY ("fg_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom" ADD CONSTRAINT "bom_rm_code_products_product_code_fk" FOREIGN KEY ("rm_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_snapshots" ADD CONSTRAINT "inventory_snapshots_rm_code_products_product_code_fk" FOREIGN KEY ("rm_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_snapshots" ADD CONSTRAINT "inventory_snapshots_so_id_sales_orders_so_id_fk" FOREIGN KEY ("so_id") REFERENCES "public"."sales_orders"("so_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_actuals" ADD CONSTRAINT "production_actuals_so_id_sales_orders_so_id_fk" FOREIGN KEY ("so_id") REFERENCES "public"."sales_orders"("so_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_actuals" ADD CONSTRAINT "production_actuals_fg_code_products_product_code_fk" FOREIGN KEY ("fg_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_plan" ADD CONSTRAINT "production_plan_so_id_sales_orders_so_id_fk" FOREIGN KEY ("so_id") REFERENCES "public"."sales_orders"("so_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "production_plan" ADD CONSTRAINT "production_plan_fg_code_products_product_code_fk" FOREIGN KEY ("fg_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_po_id_purchase_orders_po_id_fk" FOREIGN KEY ("po_id") REFERENCES "public"."purchase_orders"("po_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "purchase_order_lines_rm_code_products_product_code_fk" FOREIGN KEY ("rm_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_vendor_id_vendors_vendor_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("vendor_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_buyer_id_people_person_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."people"("person_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_so_id_sales_orders_so_id_fk" FOREIGN KEY ("so_id") REFERENCES "public"."sales_orders"("so_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_receipt_id_receipts_receipt_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("receipt_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quality_checks" ADD CONSTRAINT "quality_checks_checked_by_people_person_id_fk" FOREIGN KEY ("checked_by") REFERENCES "public"."people"("person_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_po_line_id_purchase_order_lines_po_line_id_fk" FOREIGN KEY ("po_line_id") REFERENCES "public"."purchase_order_lines"("po_line_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_so_id_sales_orders_so_id_fk" FOREIGN KEY ("so_id") REFERENCES "public"."sales_orders"("so_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "sales_order_lines_fg_code_products_product_code_fk" FOREIGN KEY ("fg_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_customer_id_customers_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("customer_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_salesperson_id_people_person_id_fk" FOREIGN KEY ("salesperson_id") REFERENCES "public"."people"("person_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "value_chain_inbox" ADD CONSTRAINT "value_chain_inbox_so_id_sales_orders_so_id_fk" FOREIGN KEY ("so_id") REFERENCES "public"."sales_orders"("so_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "value_chain_inbox" ADD CONSTRAINT "value_chain_inbox_fg_code_products_product_code_fk" FOREIGN KEY ("fg_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "value_chain_inbox" ADD CONSTRAINT "value_chain_inbox_rm_code_products_product_code_fk" FOREIGN KEY ("rm_code") REFERENCES "public"."products"("product_code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "value_chain_inbox" ADD CONSTRAINT "value_chain_inbox_po_id_purchase_orders_po_id_fk" FOREIGN KEY ("po_id") REFERENCES "public"."purchase_orders"("po_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "data_issues_table_name_index" ON "data_issues" USING btree ("table_name");--> statement-breakpoint
CREATE INDEX "data_issues_issue_type_index" ON "data_issues" USING btree ("issue_type");--> statement-breakpoint
CREATE INDEX "inventory_snapshots_snapshot_date_rm_code_index" ON "inventory_snapshots" USING btree ("snapshot_date","rm_code");--> statement-breakpoint
CREATE INDEX "production_actuals_build_date_index" ON "production_actuals" USING btree ("build_date");--> statement-breakpoint
CREATE INDEX "production_actuals_so_id_fg_code_index" ON "production_actuals" USING btree ("so_id","fg_code");--> statement-breakpoint
CREATE INDEX "production_plan_build_date_index" ON "production_plan" USING btree ("build_date");--> statement-breakpoint
CREATE INDEX "production_plan_so_id_fg_code_index" ON "production_plan" USING btree ("so_id","fg_code");--> statement-breakpoint
CREATE INDEX "purchase_order_lines_po_id_index" ON "purchase_order_lines" USING btree ("po_id");--> statement-breakpoint
CREATE INDEX "purchase_order_lines_rm_code_index" ON "purchase_order_lines" USING btree ("rm_code");--> statement-breakpoint
CREATE INDEX "purchase_orders_so_id_index" ON "purchase_orders" USING btree ("so_id");--> statement-breakpoint
CREATE INDEX "purchase_orders_vendor_id_index" ON "purchase_orders" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "receipts_po_line_id_index" ON "receipts" USING btree ("po_line_id");--> statement-breakpoint
CREATE INDEX "receipts_grn_date_index" ON "receipts" USING btree ("grn_date");--> statement-breakpoint
CREATE INDEX "sales_order_lines_so_id_fg_code_index" ON "sales_order_lines" USING btree ("so_id","fg_code");--> statement-breakpoint
CREATE INDEX "value_chain_inbox_so_id_index" ON "value_chain_inbox" USING btree ("so_id");--> statement-breakpoint
CREATE INDEX "value_chain_inbox_owner_index" ON "value_chain_inbox" USING btree ("owner");--> statement-breakpoint
CREATE INDEX "value_chain_inbox_stage_index" ON "value_chain_inbox" USING btree ("stage");