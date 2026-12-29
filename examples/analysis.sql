-- Read-only example queries for experiments.sqlite3.
-- Compare saved runs. Check that order batches match before drawing conclusions.
SELECT id, saved_at, plan_name, fleet, clearance_dm / 10.0 AS clearance_m,
       pallets, capacity, distance_m, shipped_s, finish_s,
       ROUND(distance_m / pallets, 2) AS metres_per_pallet,
       ROUND(3600.0 * pallets / NULLIF(finish_s, 0), 2) AS pallets_per_hour
FROM experiments
ORDER BY id DESC;

-- Break down the latest experiment by SKU.
SELECT sku, COUNT(*) AS order_count, SUM(pallets) AS pallets,
       MIN(release_s) AS earliest_arrival, MAX(release_s) AS latest_arrival
FROM orders
WHERE experiment_id = (SELECT MAX(id) FROM experiments)
GROUP BY sku
ORDER BY sku;
