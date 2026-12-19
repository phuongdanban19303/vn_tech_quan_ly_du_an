-- ============================================================================
-- Script xoa toan bo du lieu mau Goi thau / Du an Yen Bai & Ba Vi
-- va 86 san pham mau (prd-yb-*) trong PostgreSQL (yb04_project_db)
-- Giu nguyen tai khoan dang nhap (users) va cac du an/san pham ban tu tao.
-- ============================================================================

BEGIN;

-- 1. Xac dinh tat ca Du an thuoc Yen Bai & Ba Vi
CREATE TEMP TABLE tmp_target_projects AS
SELECT id
FROM projects
WHERE id IN ('proj-yb04', 'proj-bv26')
   OR UPPER(code) IN ('YB04', 'BV26')
   OR name ILIKE '%Yên Bài%'
   OR name ILIKE '%Yen Bai%'
   OR name ILIKE '%Ba Vì%'
   OR name ILIKE '%Ba Vi%';

-- 2. Xac dinh tat ca Goi thau thuoc Yen Bai & Ba Vi
CREATE TEMP TABLE tmp_target_bids AS
SELECT id
FROM bid_packages
WHERE id IN ('bid-yb04', 'bid-ba-vi')
   OR UPPER(code) IN ('BID-202610-001', 'BID-202612-002')
   OR display_name ILIKE '%Yên Bài%'
   OR display_name ILIKE '%Yen Bai%'
   OR display_name ILIKE '%Ba Vì%'
   OR display_name ILIKE '%Ba Vi%'
   OR base_name ILIKE '%Yên Bài%'
   OR base_name ILIKE '%Yen Bai%'
   OR base_name ILIKE '%Ba Vì%'
   OR base_name ILIKE '%Ba Vi%';

-- 3. Xoa du lieu con cua cac Du an Yen Bai & Ba Vi theo dung thu tu khoa ngoai
DELETE FROM acceptance_dossiers
WHERE project_id IN (SELECT id FROM tmp_target_projects);

DELETE FROM construction_tasks
WHERE project_id IN (SELECT id FROM tmp_target_projects);

DELETE FROM delivery_batches
WHERE project_id IN (SELECT id FROM tmp_target_projects);

DELETE FROM procurement_batches
WHERE project_id IN (SELECT id FROM tmp_target_projects);

DELETE FROM project_allocations
WHERE project_id IN (SELECT id FROM tmp_target_projects);

UPDATE location_nodes
SET parent_id = NULL
WHERE project_id IN (SELECT id FROM tmp_target_projects);

DELETE FROM location_nodes
WHERE project_id IN (SELECT id FROM tmp_target_projects);

-- Go lien ket nguoc tren bid_packages & projects truoc khi xoa
UPDATE bid_packages
SET linked_project_id = NULL
WHERE linked_project_id IN (SELECT id FROM tmp_target_projects);

UPDATE projects
SET source_bid_package_id = NULL
WHERE source_bid_package_id IN (SELECT id FROM tmp_target_bids);

-- 4. Xoa Du an & Goi thau Yen Bai / Ba Vi
DELETE FROM projects
WHERE id IN (SELECT id FROM tmp_target_projects);

DELETE FROM bid_packages
WHERE id IN (SELECT id FROM tmp_target_bids);

-- 5. Xoa 86 san pham mau (prd-yb-*) neu khong con du an khac tham chieu
DELETE FROM products
WHERE id LIKE 'prd-yb-%'
  AND NOT EXISTS (
      SELECT 1 FROM project_allocations pa WHERE pa.product_id = products.id
  );

-- 6. Xoa cac NCC mau tu sinh cua Yen Bai (par-sup-*) neu khong con du lieu tham chieu
DELETE FROM partners
WHERE id LIKE 'par-sup-%'
  AND NOT EXISTS (SELECT 1 FROM products pr WHERE pr.manufacturer_id = partners.id)
  AND NOT EXISTS (SELECT 1 FROM procurement_batches pb WHERE pb.supplier_id = partners.id)
  AND NOT EXISTS (SELECT 1 FROM construction_tasks ct WHERE ct.installer_id = partners.id);

DROP TABLE tmp_target_bids;
DROP TABLE tmp_target_projects;

COMMIT;

-- 7. Kiem tra lai so luong con trong DB sau khi xoa
SELECT count(*) AS projects_remaining FROM projects;
SELECT count(*) AS bids_remaining FROM bid_packages;
SELECT count(*) AS products_remaining FROM products;
SELECT count(*) AS users_remaining FROM users;
