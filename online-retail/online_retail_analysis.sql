-- UCI Online Retail | SQLite
-- Run against uci_online_retail.sqlite.
-- The views are temporary and leave the source table intact.
CREATE TEMP VIEW IF NOT EXISTS retail_lines AS
SELECT *,
       substr(InvoiceDate, 1, 7) AS month,
       Quantity * UnitPrice AS line_gbp,
       CASE WHEN StockCode GLOB '[0-9][0-9][0-9][0-9][0-9]*'
            THEN 1 ELSE 0 END AS standard_sku,
       CASE
           WHEN InvoiceNo GLOB '[0-9][0-9][0-9][0-9][0-9][0-9]'
                AND Quantity > 0 AND UnitPrice > 0 THEN 'sale'
           WHEN upper(substr(InvoiceNo, 1, 1)) = 'C'
                AND Quantity < 0 AND UnitPrice > 0 THEN 'cancellation'
           ELSE 'other'
       END AS line_type
FROM online_retail;

-- 1. Data checks and reconciliation.
SELECT COUNT(*) AS rows, COUNT(DISTINCT InvoiceNo) AS invoice_ids,
       MIN(InvoiceDate) AS first_invoice, MAX(InvoiceDate) AS last_invoice,
       SUM(CustomerID IS NULL) AS missing_customer,
       SUM(Description IS NULL) AS missing_description
FROM retail_lines;

SELECT SUM(copies - 1) AS exact_repeat_rows
FROM (
    SELECT COUNT(*) AS copies
    FROM online_retail
    GROUP BY InvoiceNo, StockCode, Description, Quantity,
             InvoiceDate, UnitPrice, CustomerID, Country
);

SELECT line_type, COUNT(*) AS lines, COUNT(DISTINCT InvoiceNo) AS invoices,
       ROUND(SUM(line_gbp), 2) AS signed_gbp
FROM retail_lines
GROUP BY line_type
ORDER BY line_type;

SELECT SUM(Quantity < 0) AS negative_quantity_rows,
       SUM(Quantity < 0 AND line_type <> 'cancellation') AS other_negative_rows,
       ROUND(SUM(line_gbp), 2) AS raw_signed_gbp,
       ROUND(-SUM(line_gbp) FILTER (WHERE line_type = 'cancellation')
             * 100.0 / SUM(line_gbp) FILTER (WHERE line_type = 'sale'), 2)
           AS cancellation_value_pct_of_gross
FROM retail_lines;

-- 2. Monthly gross, cancellation value, and net for eligible lines.
SELECT month,
       COUNT(DISTINCT InvoiceNo) FILTER (WHERE line_type = 'sale') AS sale_invoices,
       ROUND(SUM(CASE WHEN line_type = 'sale' THEN line_gbp ELSE 0 END), 2) AS gross_gbp,
       ROUND(-SUM(CASE WHEN line_type = 'cancellation' THEN line_gbp ELSE 0 END), 2) AS cancelled_gbp,
       ROUND(SUM(line_gbp), 2) AS net_gbp
FROM retail_lines
WHERE line_type IN ('sale', 'cancellation')
GROUP BY month
ORDER BY month;

-- 3. SKU ranking by gross and net. Use the most frequent sale description.
CREATE TEMP VIEW IF NOT EXISTS sku_performance AS
WITH description_counts AS (
    SELECT StockCode, trim(Description) AS description, COUNT(*) AS uses
    FROM retail_lines
    WHERE line_type = 'sale' AND standard_sku = 1
          AND trim(Description) <> ''
    GROUP BY StockCode, trim(Description)
),
ranked_descriptions AS (
    SELECT *, ROW_NUMBER() OVER (
        PARTITION BY StockCode ORDER BY uses DESC, description
    ) AS description_rank
    FROM description_counts
),
sku_totals AS (
    SELECT StockCode,
           COUNT(*) FILTER (WHERE line_type = 'sale') AS sale_lines,
           SUM(CASE WHEN line_type = 'sale' THEN Quantity ELSE 0 END) AS sale_units,
           SUM(CASE WHEN line_type = 'sale' THEN line_gbp ELSE 0 END) AS gross_gbp,
           -SUM(CASE WHEN line_type = 'cancellation' THEN line_gbp ELSE 0 END) AS cancelled_gbp,
           SUM(line_gbp) AS net_gbp
    FROM retail_lines
    WHERE line_type IN ('sale', 'cancellation') AND standard_sku = 1
    GROUP BY StockCode
)
SELECT sku_totals.*, ranked_descriptions.description
FROM sku_totals
LEFT JOIN ranked_descriptions
    ON sku_totals.StockCode = ranked_descriptions.StockCode
    AND ranked_descriptions.description_rank = 1;

SELECT StockCode, description, sale_lines, sale_units,
       ROUND(gross_gbp, 2) AS gross_gbp, ROUND(cancelled_gbp, 2) AS cancelled_gbp,
       ROUND(net_gbp, 2) AS net_gbp
FROM sku_performance
ORDER BY sku_performance.gross_gbp DESC, StockCode
LIMIT 10;

SELECT StockCode, description, sale_units, ROUND(net_gbp, 2) AS net_gbp
FROM sku_performance
ORDER BY sku_performance.net_gbp DESC, StockCode
LIMIT 5;

-- Inspect the unusual SKU at invoice-line level.
SELECT InvoiceNo, InvoiceDate, StockCode, CustomerID, Quantity, UnitPrice,
       ROUND(line_gbp, 2) AS signed_gbp
FROM retail_lines
WHERE StockCode = '23843'
ORDER BY InvoiceDate, InvoiceNo;

-- Document the coverage of the SKU ranking rule.
SELECT standard_sku, COUNT(*) AS sale_lines, ROUND(SUM(line_gbp), 2) AS gross_gbp
FROM retail_lines
WHERE line_type = 'sale'
GROUP BY standard_sku;

-- Sensitivity to dropping all additional exact repeats in the raw table.
-- DISTINCT is used only for this check because a true line-item key is unavailable.
WITH unique_lines AS (
    SELECT DISTINCT InvoiceNo, StockCode, Description, Quantity,
           InvoiceDate, UnitPrice, CustomerID, Country, line_type, line_gbp
    FROM retail_lines
    WHERE line_type IN ('sale', 'cancellation')
)
SELECT COUNT(*) AS rows_after_dedup,
       ROUND(SUM(line_gbp) FILTER (WHERE line_type = 'sale'), 2) AS gross_gbp,
       ROUND(SUM(line_gbp), 2) AS net_gbp
FROM unique_lines;
