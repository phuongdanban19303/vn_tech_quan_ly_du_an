-- ============================================================================
-- Doi tieu de (batch_name) các don nhap mua Buoc 1 sang chuan:
--   1 mat hang  -> "Đơn đặt <Tên SP>"
--   2-3 mat hang -> "Đơn đặt <SP 1>, <SP 2>, <SP 3>"
--   > 3 mat hang -> "Đơn đặt <SP 1>, <SP 2> & <N> mặt hàng khác"
-- Dong thoi cap nhat batch_name trong delivery_batches (neu dang copy ten cu)
-- ============================================================================
BEGIN;

WITH computed AS (
  SELECT
    pb.id,
    pb.batch_name AS old_name,
    ARRAY(
      SELECT name FROM (
        SELECT
          TRIM(COALESCE(elem->>'productName', elem->>'name', '')) AS name,
          MIN(ord) AS first_ord
        FROM jsonb_array_elements(COALESCE(pb.items_json::jsonb, '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
        WHERE TRIM(COALESCE(elem->>'productName', elem->>'name', '')) <> ''
        GROUP BY TRIM(COALESCE(elem->>'productName', elem->>'name', ''))
      ) sub
      ORDER BY first_ord
    ) AS names
  FROM procurement_batches pb
),
formatted AS (
  SELECT
    id,
    old_name,
    CASE
      WHEN array_length(names, 1) IS NULL THEN old_name
      WHEN array_length(names, 1) <= 3 THEN 'Đơn đặt ' || array_to_string(names, ', ')
      ELSE 'Đơn đặt ' || names[1] || ', ' || names[2] || ' & ' || (array_length(names, 1) - 2)::text || ' mặt hàng khác'
    END AS new_name
  FROM computed
)
UPDATE procurement_batches pb
SET batch_name = f.new_name
FROM formatted f
WHERE pb.id = f.id
  AND f.new_name IS NOT NULL
  AND f.new_name <> '';

-- Cap nhat tieu de trong project_documents neu van con chua ten don cu ("— Đơn đặt hàng ...")
UPDATE project_documents pd
SET title = regexp_replace(pd.title, ' — .*$', ' — ' || pb.batch_name)
FROM procurement_batches pb
WHERE pd.procurement_batch_id = pb.id
  AND pd.title LIKE '% — Đơn đặt hàng %';

COMMIT;

SELECT code, batch_name FROM procurement_batches ORDER BY code;
