-- ============================================================================
-- Migration Script: Chia nho Buoc 1 (39 don, toi da 1-4 SP/don) & Dong bo Buoc 2-3
-- Du an Yen Bai 04 (chay truc tiep tren PostgreSQL yb04_project_db)
--
-- Chuan dat ten ap dung:
--   Buoc 1: Đơn nhập mua <Tên SP> - <dd/MM/yyyy>
--   Buoc 2: Đợt <K> - Giao nhận <Tên SP> - Đặt mua ngày <dd/MM/yyyy> - Mua bởi: <Tên>
--   Buoc 3: Lắp đặt <Tên SP> tại <Tên điểm lắp đặt>
--
-- An toan:
--   - Chay trong TRANSACTION (BEGIN ... COMMIT), loi tu dong ROLLBACK toan bo.
--   - Tu dong doc tu du lieu procurement_batches hien co cua du an Yen Bai 04
--     de bao toan 100% supplier_id, assignee_id, productId, allocationId,
--     ordered_at, don gia, so luong, va file da upload (neu co).
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.yb04_classify_group(p_name TEXT, p_sku TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
AS $fn$
DECLARE
    v_name TEXT := LOWER(TRIM(COALESCE(p_name, '')));
    v_sku  TEXT := UPPER(TRIM(COALESCE(p_sku, '')));
BEGIN
    -- Nhom 01-03: Thiet bi dien tu lon (1 SP / don)
    IF v_name LIKE '%tivi 65 inch%' OR v_sku LIKE 'UA65U8500H%' THEN RETURN 1; END IF;
    IF v_name LIKE '%tivi 85 inch%' OR v_sku LIKE '4T-C85JJ5000X%' THEN RETURN 2; END IF;
    IF v_name LIKE 'điều hòa%' OR v_sku LIKE 'AH-XP18DBW%' THEN RETURN 3; END IF;

    -- Nhom 04-09: Bao Son (10 SP -> 6 don, moi don 1-3 SP)
    IF v_name LIKE 'bảng trượt chống lóa%' OR v_sku LIKE 'BANGBS01%' THEN RETURN 4; END IF;
    IF v_name LIKE 'bàn ghế học sinh%' OR v_sku LIKE 'BANBS02%' THEN RETURN 5; END IF;
    IF v_name LIKE 'bàn ghế bán trú%' OR v_sku LIKE 'BANBS01%' THEN RETURN 6; END IF;
    IF v_name LIKE 'bàn cho trẻ%' OR v_name LIKE 'ghế cho trẻ%'
       OR v_sku LIKE 'BTEBS01%' OR v_sku LIKE 'GTEBS01%' THEN RETURN 7; END IF;
    IF v_name LIKE 'tủ đựng chăn%' OR v_name LIKE 'tủ đựng đồ dùng cá nhân%'
       OR v_sku LIKE 'TUBS02%' OR v_sku LIKE 'TUBS01%' THEN RETURN 8; END IF;
    IF v_name LIKE 'giá phơi khăn%' OR v_name LIKE 'thớt gỗ nghiến%'
       OR v_sku LIKE 'GIABS01%' OR v_sku LIKE 'THOTBS01%' OR v_sku LIKE 'THOTBS02%' THEN RETURN 9; END IF;

    -- Nhom 10-13: VSM (9 SP -> 4 don, moi don 1-3 SP)
    IF v_name LIKE 'giá treo tivi%' OR v_sku LIKE 'GTTV01%' THEN RETURN 10; END IF;
    IF v_name LIKE 'máy thái rau củ%' OR v_name LIKE 'máy xay thịt%' OR v_name LIKE 'máy xay sinh tố%'
       OR v_sku LIKE 'MTR-01%' OR v_sku LIKE 'MXT-01%' OR v_sku LIKE 'MST01%' THEN RETURN 11; END IF;
    IF v_name LIKE 'chảo rán chống dính%' OR v_name LIKE 'thảm nỉ%'
       OR v_sku LIKE 'CHAOBT01%' OR v_sku LIKE 'THAM01%' THEN RETURN 12; END IF;
    IF v_name LIKE 'đệm nhảy cao%' OR v_name LIKE 'cân điện tử%' OR v_name LIKE 'thùng đựng rác%'
       OR v_sku LIKE 'DEM01%' OR v_sku LIKE 'CANDT01%' OR v_sku LIKE 'TR01%' THEN RETURN 13; END IF;

    -- Nhom 14-22: Cac hang le 1 SP / NCC (EUDAC, Kangaroo, Karofi, MCC, FPT, MS, Alpicool, Electrolux, Panasonic)
    IF v_name LIKE 'loa kéo di động%' OR v_sku LIKE 'ZX-315I%' THEN RETURN 14; END IF;
    IF v_name LIKE 'cây nước nóng lạnh%' OR v_sku LIKE 'KGWD03BT1D%' THEN RETURN 15; END IF;
    IF v_name LIKE 'máy lọc nước bán công nghiệp%' OR v_sku LIKE 'KT-KB80%' THEN RETURN 16; END IF;
    IF v_name LIKE '%kế toán & văn thư%' OR v_sku LIKE 'M24P12482W93%' THEN RETURN 17; END IF;
    IF v_name LIKE '%ban giám hiệu%' OR v_sku LIKE 'T12400I%' THEN RETURN 18; END IF;
    IF v_name LIKE '%win11%' OR v_sku LIKE 'FQC-10528%' THEN RETURN 19; END IF;
    IF v_name LIKE 'tủ lạnh 15l%' OR v_sku LIKE 'C15%' THEN RETURN 20; END IF;
    IF v_name LIKE 'tủ lạnh 94l%' OR v_sku LIKE 'EUM0930AD-VN%' THEN RETURN 21; END IF;
    IF v_name LIKE 'tủ lạnh 234l%' OR v_sku LIKE 'NR-TV261APSV%' THEN RETURN 22; END IF;

    -- Nhom 23-36: Inox Tien Tho (46 SP -> 14 don, moi don 1-4 SP)
    IF v_name LIKE 'bếp từ đôi%' OR v_sku LIKE 'BTDMP12%' THEN RETURN 23; END IF;
    IF v_name LIKE 'tủ nấu cơm 24 khay%' OR v_name LIKE 'tủ cơm điện 12 khay%'
       OR v_sku LIKE 'TC24KHAY%' OR v_sku LIKE 'TUCOM12KH%' THEN RETURN 24; END IF;
    IF v_name LIKE 'tủ sấy bát%' OR v_name LIKE 'tủ hấp khăn%'
       OR v_sku LIKE 'TSB3C2L%' OR v_sku LIKE 'THK12%' THEN RETURN 25; END IF;
    IF v_name LIKE 'tủ inox 4 tầng%' OR v_name LIKE 'kệ inox 4 tầng%' OR v_name LIKE 'chụp hút mùi%'
       OR v_sku LIKE 'T4T%' OR v_sku LIKE 'K4T-150%' OR v_sku LIKE 'CHUPHM%' THEN RETURN 26; END IF;
    IF v_name LIKE 'nồi nấu cháo bằng điện%'
       OR v_sku LIKE 'NOID100L%' OR v_sku LIKE 'NOID60L%' THEN RETURN 27; END IF;
    IF v_name LIKE 'nồi inox nấu bếp từ%'
       OR v_sku LIKE 'NOI70L%' OR v_sku LIKE 'NOI50L%' OR v_sku LIKE 'NOI30L%' OR v_sku LIKE 'NOI20L%' THEN RETURN 28; END IF;
    IF v_name IN ('nồi inox 28', 'nồi inox 24', 'nồi inox 22', 'nồi inox 18')
       OR v_sku LIKE 'NOI28%' OR v_sku LIKE 'NOI24%' OR v_sku LIKE 'NOI22%' OR v_sku LIKE 'NOI18%' THEN RETURN 29; END IF;
    IF v_name LIKE 'bàn giao nhận thực phẩm%' OR v_name LIKE 'xe đẩy%'
       OR v_sku LIKE 'BGN16%' OR v_sku LIKE 'XD2T-90%' OR v_sku LIKE 'XD3T-70%' OR v_sku LIKE 'XDH%' THEN RETURN 30; END IF;
    IF v_name LIKE 'tủ inox úp cốc%' OR v_name LIKE 'cốc inox%' OR v_name LIKE 'bình ủ nước%' OR v_name LIKE 'bộ hộp inox đựng lưu mẫu%'
       OR v_sku LIKE 'TUCOC%' OR v_sku LIKE 'COC7%' OR v_sku LIKE 'BUN30%' OR v_sku LIKE 'HOPLM%' THEN RETURN 31; END IF;
    IF v_name LIKE 'bát ăn cơm inox%' OR v_name LIKE 'bát tô inox%' OR v_name LIKE 'thìa ăn cơm%' OR v_name LIKE 'muôi inox%'
       OR v_sku LIKE 'BC11%' OR v_sku LIKE 'BC28%' OR v_sku LIKE 'THIACOM%' OR v_sku LIKE 'MUOI%' THEN RETURN 32; END IF;
    IF v_name LIKE 'khay cơm inox%' OR v_name LIKE 'đĩa inox tròn%' OR v_name LIKE 'chảo lõm nấu bếp từ%'
       OR v_sku LIKE 'KHAYCOM4N%' OR v_sku LIKE 'DIA18%' OR v_sku LIKE 'DIA26%' OR v_sku LIKE 'CHAOLOM50%' THEN RETURN 33; END IF;
    IF v_name LIKE 'chậu inox%'
       OR v_sku LIKE 'CHAU76%' OR v_sku LIKE 'CHAU72%' OR v_sku LIKE 'CHAU50%' OR v_sku LIKE 'CHAU30%' THEN RETURN 34; END IF;
    IF v_name LIKE 'rổ inox%' OR v_name LIKE 'rá inox%'
       OR v_sku LIKE 'RO76%' OR v_sku LIKE 'RO56%' OR v_sku LIKE 'RO30%' OR v_sku LIKE 'RA60%' THEN RETURN 35; END IF;
    IF v_name LIKE 'khay inox có nắp đậy%' OR v_name LIKE 'khay inox đựng hoa quả%' OR v_name LIKE 'khay đựng dụng cụ nông%' OR v_name LIKE 'khay lỗ%'
       OR v_sku LIKE 'KHAYNAP%' OR v_sku LIKE 'KHAYQUA%' OR v_sku LIKE 'KHAYDC%' OR v_sku LIKE 'KHAYLO%' THEN RETURN 36; END IF;

    -- Nhom 37-39: DTQ (9 SP -> 3 don, moi don 3 SP)
    IF v_name LIKE 'chăn mùa đông%' OR v_name LIKE 'chăn mùa hè%' OR v_name LIKE 'cân đồng hồ 30kg%'
       OR v_sku LIKE 'CD01%' OR v_sku LIKE 'CH01%' OR v_sku LIKE 'CDH%' THEN RETURN 37; END IF;
    IF v_name LIKE 'bộ nẹp chân tay%' OR v_name LIKE 'đèn khám bệnh%' OR v_name LIKE 'huyết áp trẻ em%'
       OR v_sku LIKE 'BN01%' OR v_sku LIKE 'DKB01%' OR v_sku LIKE 'DHAT01%' THEN RETURN 38; END IF;
    IF v_name LIKE 'ống nghe bệnh%' OR v_name LIKE 'hộp đựng thuốc cấp cứu%' OR v_name LIKE 'bảng đo thị lực%'
       OR v_sku LIKE 'ONB01%' OR v_sku LIKE 'HCC01%' OR v_sku LIKE 'DTL01%' THEN RETURN 39; END IF;

    RETURN 999;
END;
$fn$;

CREATE OR REPLACE FUNCTION pg_temp.yb04_summarize_names(p_names TEXT[])
RETURNS TEXT
LANGUAGE plpgsql
AS $fn$
DECLARE
    v_cnt INTEGER;
BEGIN
    v_cnt := array_length(p_names, 1);
    IF v_cnt IS NULL OR v_cnt = 0 THEN
        RETURN '';
    END IF;
    IF v_cnt <= 3 THEN
        RETURN array_to_string(p_names, ', ');
    END IF;
    RETURN p_names[1] || ', ' || p_names[2] || ' & ' || (v_cnt - 2)::TEXT || ' mặt hàng khác';
END;
$fn$;

CREATE OR REPLACE FUNCTION pg_temp.yb04_fmt_ddmmyyyy(p_ts TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $fn$
DECLARE
    v_raw TEXT := TRIM(COALESCE(p_ts, ''));
BEGIN
    IF v_raw ~ '^\d{4}-\d{2}-\d{2}' THEN
        RETURN to_char(LEFT(v_raw, 10)::DATE, 'DD/MM/YYYY');
    END IF;
    RETURN '';
END;
$fn$;

CREATE OR REPLACE FUNCTION pg_temp.yb04_resolve_location(p_project_id TEXT, p_pat1 TEXT, p_pat2 TEXT, p_fallback_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
AS $fn$
DECLARE
    v_id TEXT;
BEGIN
    IF COALESCE(p_pat1, '') <> '' THEN
        SELECT ln.id INTO v_id
        FROM location_nodes ln
        WHERE ln.project_id = p_project_id
          AND ln.active = TRUE
          AND ln.name ILIKE p_pat1
        ORDER BY
          EXISTS (SELECT 1 FROM location_nodes c WHERE c.parent_id = ln.id) ASC,
          ln.id ASC
        LIMIT 1;
        IF v_id IS NOT NULL THEN RETURN v_id; END IF;
    END IF;

    IF COALESCE(p_pat2, '') <> '' THEN
        SELECT ln.id INTO v_id
        FROM location_nodes ln
        WHERE ln.project_id = p_project_id
          AND ln.active = TRUE
          AND ln.name ILIKE p_pat2
        ORDER BY
          EXISTS (SELECT 1 FROM location_nodes c WHERE c.parent_id = ln.id) ASC,
          ln.id ASC
        LIMIT 1;
        IF v_id IS NOT NULL THEN RETURN v_id; END IF;
    END IF;

    RETURN p_fallback_id;
END;
$fn$;

DO $$
DECLARE
    v_project_id         TEXT;
    v_default_leaf_loc   TEXT;
    v_default_installer  TEXT;
    v_fallback_user      TEXT;
    v_proc_seq           INTEGER := 0;
    v_del_seq            INTEGER := 0;
    v_con_seq            INTEGER := 0;
    v_grp                RECORD;
    v_lan1               RECORD;
    v_new_proc_id        TEXT;
    v_new_proc_code      TEXT;
    v_new_del_id         TEXT;
    v_new_del_code       TEXT;
    v_new_con_code       TEXT;
    v_summary            TEXT;
    v_date_lbl           TEXT;
    v_buyer_name         TEXT;
    v_batch_name         TEXT;
    v_del_title          TEXT;
    v_con_title          TEXT;
    v_origin_scope       TEXT;
    v_qty_summary        TEXT;
    v_loc_id             TEXT;
    v_loc_name           TEXT;
    v_del_items          JSONB;
    v_con_items          JSONB;
    v_con_status         TEXT;
    v_con_done           BOOLEAN;
    v_saved_del_files    JSONB;
    v_wave_num           INTEGER;
    v_rec_proc           RECORD;
    v_rem_proc           RECORD;
    v_rem_dest_type      TEXT;
    v_rem_hub_note       TEXT;
    v_rem_loc_id         TEXT;
BEGIN
    -- 1. Xac dinh project Yen Bai 04 dang co trong DB
    SELECT COALESCE(
        (SELECT project_id FROM procurement_batches WHERE code LIKE 'NM-YB04-2026-%' LIMIT 1),
        (SELECT id FROM projects WHERE id IN ('proj-yb04-2026', 'proj-yb04') OR UPPER(code) IN ('YB04-2026', 'YB04') ORDER BY id LIMIT 1)
    ) INTO v_project_id;

    IF v_project_id IS NULL THEN
        RAISE EXCEPTION 'Khong tim thay du an Yen Bai 04 (proj-yb04 / NM-YB04-2026) trong DB.';
    END IF;

    SELECT id INTO v_fallback_user FROM users WHERE active = TRUE ORDER BY id LIMIT 1;

    SELECT ln.id INTO v_default_leaf_loc
    FROM location_nodes ln
    WHERE ln.project_id = v_project_id
      AND ln.active = TRUE
      AND NOT EXISTS (SELECT 1 FROM location_nodes c WHERE c.parent_id = ln.id AND c.active = TRUE)
    ORDER BY ln.id LIMIT 1;

    IF v_default_leaf_loc IS NULL THEN
        SELECT id INTO v_default_leaf_loc FROM location_nodes WHERE project_id = v_project_id ORDER BY id LIMIT 1;
    END IF;

    SELECT id INTO v_default_installer FROM partners WHERE type = 'INSTALLER' AND active = TRUE ORDER BY id LIMIT 1;

    -- 2. Snapshot toan bo items & metadata tu procurement_batches hien co
    CREATE TEMP TABLE tmp_source_items ON COMMIT DROP AS
    SELECT
        pb.id AS old_proc_id,
        pb.code AS old_proc_code,
        pb.supplier_id,
        pb.supplier_contact_name,
        pb.supplier_contact_phone,
        pb.assignee_id,
        pb.assignee_role,
        pb.ordered_at,
        pb.supplier_promised_at,
        pb.received_at,
        pb.delivery_destination_type,
        pb.destination_location_node_id,
        pb.destination_contact_name,
        pb.destination_contact_phone,
        pb.hub_location_note,
        pb.route_note,
        pb.tax_type,
        pb.has_warranty,
        pb.status AS old_status,
        pb.note AS old_note,
        pb.created_by,
        COALESCE(pb.documents_json, '[]'::jsonb) AS old_documents_json,
        t.ord AS item_ord,
        t.elem AS item_json,
        COALESCE(NULLIF(TRIM(t.elem->>'productName'), ''), pr.name, t.elem->>'name', '') AS product_name,
        COALESCE(NULLIF(TRIM(t.elem->>'sku'), ''), pr.sku, '') AS sku,
        COALESCE((t.elem->>'qty')::INTEGER, 0) AS qty,
        COALESCE((t.elem->>'totalPrice')::NUMERIC, (t.elem->>'qty')::NUMERIC * COALESCE((t.elem->>'unitPrice')::NUMERIC, 0), 0) AS total_price,
        COALESCE(t.elem->>'originType', pr.origin_type, 'DOMESTIC_VN') AS origin_type,
        COALESCE((t.elem->>'requiresInstallation')::BOOLEAN, pr.default_requires_installation, TRUE) AS requires_installation,
        pg_temp.yb04_classify_group(
            COALESCE(NULLIF(TRIM(t.elem->>'productName'), ''), pr.name, t.elem->>'name', ''),
            COALESCE(NULLIF(TRIM(t.elem->>'sku'), ''), pr.sku, '')
        ) AS base_group_no
    FROM procurement_batches pb
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(pb.items_json::jsonb, '[]'::jsonb)) WITH ORDINALITY AS t(elem, ord)
    LEFT JOIN products pr ON pr.id = (t.elem->>'productId')
    WHERE pb.project_id = v_project_id;

    IF (SELECT COUNT(*) FROM tmp_source_items) = 0 THEN
        RAISE EXCEPTION 'Khong tim thay item nao trong procurement_batches cua project %.', v_project_id;
    END IF;

    -- Bao toan project_documents da upload file (file_json IS NOT NULL) gan voi don B1 cu
    CREATE TEMP TABLE tmp_saved_uploaded_docs ON COMMIT DROP AS
    SELECT
        pd.id,
        pd.project_id,
        pd.bid_package_id,
        pd.procurement_batch_id AS old_proc_id,
        pd.phase,
        pd.step_code,
        pd.doc_type,
        pd.title,
        pd.assignee_id,
        pd.due_date,
        pd.uploaded_at,
        pd.file_json,
        pd.late_reason,
        pd.created_by,
        pd.created_at,
        (SELECT si.supplier_id FROM tmp_source_items si WHERE si.old_proc_id = pd.procurement_batch_id ORDER BY si.item_ord LIMIT 1) AS supplier_id,
        (SELECT CASE WHEN s.base_group_no = 999 THEN '999-' || s.supplier_id ELSE LPAD(s.base_group_no::TEXT, 3, '0') END
         FROM tmp_source_items s
         WHERE s.old_proc_id = pd.procurement_batch_id
         ORDER BY s.item_ord LIMIT 1) AS primary_group_key
    FROM project_documents pd
    WHERE pd.project_id = v_project_id
      AND pd.procurement_batch_id IS NOT NULL
      AND pd.file_json IS NOT NULL;

    -- Bao toan file bien ban da upload o Buoc 2 (neu co) theo ten SP + dia diem
    CREATE TEMP TABLE tmp_saved_delivery_files ON COMMIT DROP AS
    SELECT DISTINCT ON (
        LOWER(TRIM(COALESCE(elem->>'productName', ''))),
        COALESCE(db.location_node_id, '')
    )
        LOWER(TRIM(COALESCE(elem->>'productName', ''))) AS product_name_lc,
        COALESCE(db.location_node_id, '') AS location_node_id,
        db.handover_receipt_files_json
    FROM delivery_batches db
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(db.items_json::jsonb, '[]'::jsonb)) AS elem
    WHERE db.project_id = v_project_id
      AND jsonb_array_length(COALESCE(db.handover_receipt_files_json::jsonb, '[]'::jsonb)) > 0;

    -- Xoa du lieu Buoc 3, Buoc 2 va project_documents B1 chua nop file (tranh Cascade lam mat file da upload)
    DELETE FROM construction_tasks WHERE project_id = v_project_id;
    DELETE FROM delivery_batches WHERE project_id = v_project_id;
    DELETE FROM project_documents WHERE project_id = v_project_id AND procurement_batch_id IS NOT NULL;
    DELETE FROM procurement_batches WHERE project_id = v_project_id;

    CREATE TEMP TABLE tmp_group_mapping (
        group_no INTEGER PRIMARY KEY,
        group_key TEXT NOT NULL,
        proc_id TEXT NOT NULL,
        proc_code TEXT NOT NULL,
        batch_name TEXT NOT NULL,
        ordered_at TEXT NOT NULL,
        ordered_date_ddmm TEXT NOT NULL,
        assignee_id TEXT NOT NULL,
        buyer_name TEXT NOT NULL,
        supplier_id TEXT NOT NULL,
        requires_installation BOOLEAN NOT NULL,
        items_json JSONB NOT NULL
    ) ON COMMIT DROP;

    -- 3. Tao lai cac don Buoc 1 da chia nho (1-4 SP/don)
    FOR v_grp IN
        WITH keyed AS (
            SELECT *,
                   CASE
                     WHEN base_group_no < 999 THEN LPAD(base_group_no::TEXT, 3, '0')
                     ELSE '999-' || supplier_id
                   END AS group_key,
                   CASE
                     WHEN base_group_no < 999 THEN base_group_no
                     ELSE 999
                   END AS sort_group
            FROM tmp_source_items
        ),
        group_names AS (
            SELECT
                sub.group_key,
                ARRAY_AGG(sub.pname ORDER BY sub.first_ord) AS unique_names
            FROM (
                SELECT
                    k.group_key,
                    k.product_name AS pname,
                    MIN(k.item_ord) AS first_ord
                FROM keyed k
                WHERE k.product_name <> ''
                GROUP BY k.group_key, k.product_name
            ) sub
            GROUP BY sub.group_key
        ),
        grouped_raw AS (
            SELECT
                k.group_key,
                MIN(k.sort_group) AS sort_group,
                (ARRAY_AGG(k.old_proc_id ORDER BY k.old_proc_code, k.item_ord))[1] AS primary_old_proc_id,
                (ARRAY_AGG(k.old_documents_json ORDER BY k.old_proc_code, k.item_ord))[1] AS primary_old_docs,
                (ARRAY_AGG(k.supplier_id ORDER BY k.old_proc_code, k.item_ord))[1] AS supplier_id,
                (ARRAY_AGG(k.supplier_contact_name ORDER BY k.old_proc_code, k.item_ord))[1] AS supplier_contact_name,
                (ARRAY_AGG(k.supplier_contact_phone ORDER BY k.old_proc_code, k.item_ord))[1] AS supplier_contact_phone,
                (ARRAY_AGG(k.assignee_id ORDER BY k.old_proc_code, k.item_ord))[1] AS assignee_id,
                (ARRAY_AGG(k.assignee_role ORDER BY k.old_proc_code, k.item_ord))[1] AS assignee_role,
                (ARRAY_AGG(k.ordered_at ORDER BY k.old_proc_code, k.item_ord))[1] AS ordered_at,
                (ARRAY_AGG(k.supplier_promised_at ORDER BY k.old_proc_code, k.item_ord))[1] AS supplier_promised_at,
                (ARRAY_AGG(k.received_at ORDER BY k.old_proc_code, k.item_ord))[1] AS received_at,
                (ARRAY_AGG(k.delivery_destination_type ORDER BY k.old_proc_code, k.item_ord))[1] AS delivery_destination_type,
                (ARRAY_AGG(k.destination_location_node_id ORDER BY k.old_proc_code, k.item_ord))[1] AS destination_location_node_id,
                (ARRAY_AGG(k.destination_contact_name ORDER BY k.old_proc_code, k.item_ord))[1] AS destination_contact_name,
                (ARRAY_AGG(k.destination_contact_phone ORDER BY k.old_proc_code, k.item_ord))[1] AS destination_contact_phone,
                (ARRAY_AGG(k.hub_location_note ORDER BY k.old_proc_code, k.item_ord))[1] AS hub_location_note,
                (ARRAY_AGG(k.route_note ORDER BY k.old_proc_code, k.item_ord))[1] AS route_note,
                (ARRAY_AGG(k.tax_type ORDER BY k.old_proc_code, k.item_ord))[1] AS tax_type,
                BOOL_OR(k.has_warranty) AS has_warranty,
                (ARRAY_AGG(k.created_by ORDER BY k.old_proc_code, k.item_ord))[1] AS created_by,
                BOOL_OR(k.origin_type = 'IMPORTED') AS has_imported,
                BOOL_OR(k.origin_type <> 'IMPORTED') AS has_domestic,
                BOOL_OR(k.requires_installation) AS requires_installation,
                SUM(k.qty) AS total_units,
                SUM(k.total_price) AS total_amount,
                jsonb_agg(k.item_json ORDER BY k.old_proc_code, k.item_ord) AS items_json
            FROM keyed k
            GROUP BY k.group_key
        ),
        grouped AS (
            SELECT g.*,
                   COALESCE(gn.unique_names, ARRAY[]::TEXT[]) AS unique_names,
                   ROW_NUMBER() OVER (PARTITION BY g.primary_old_proc_id ORDER BY g.sort_group, g.group_key) AS old_proc_rank
            FROM grouped_raw g
            LEFT JOIN group_names gn ON gn.group_key = g.group_key
        )
        SELECT * FROM grouped ORDER BY sort_group, group_key
    LOOP
        v_proc_seq := v_proc_seq + 1;
        v_new_proc_code := 'NM-YB04-2026-' || LPAD(v_proc_seq::TEXT, 2, '0');
        v_new_proc_id := 'pb-yb04-2026-' || LPAD(v_proc_seq::TEXT, 2, '0');

        v_summary := pg_temp.yb04_summarize_names(v_grp.unique_names);
        v_date_lbl := pg_temp.yb04_fmt_ddmmyyyy(v_grp.ordered_at);
        v_batch_name := LEFT(
            'Đơn nhập mua ' || v_summary || CASE WHEN v_date_lbl <> '' THEN ' - ' || v_date_lbl ELSE '' END,
            255
        );

        v_origin_scope := CASE
            WHEN v_grp.has_imported AND v_grp.has_domestic THEN 'MIXED'
            WHEN v_grp.has_imported THEN 'IMPORTED'
            ELSE 'DOMESTIC_VN'
        END;
        v_qty_summary := COALESCE(array_length(v_grp.unique_names, 1), 1)::TEXT || ' mặt hàng · ' || COALESCE(v_grp.total_units, 0)::TEXT || ' SP';

        SELECT COALESCE((SELECT full_name FROM users WHERE id = v_grp.assignee_id), '') INTO v_buyer_name;

        INSERT INTO procurement_batches (
            id, project_id, code, batch_name, origin_scope, requires_installation,
            quantity_summary, item_list_file_json, assignee_id, assignee_role, supplier_id,
            supplier_contact_name, supplier_contact_phone, route_note, hub_location_note,
            delivery_destination_type, destination_location_node_id, destination_contact_name,
            destination_contact_phone, total_amount, ordered_at, supplier_promised_at,
            received_at, items_json, documents_json, tax_type, expected_doc_types_json,
            has_warranty, status, note, created_by
        ) VALUES (
            v_new_proc_id,
            v_project_id,
            v_new_proc_code,
            v_batch_name,
            v_origin_scope,
            v_grp.requires_installation,
            v_qty_summary,
            NULL,
            COALESCE(v_grp.assignee_id, v_fallback_user),
            COALESCE(v_grp.assignee_role, 'NGUOI_MUA_HANG'),
            v_grp.supplier_id,
            COALESCE(v_grp.supplier_contact_name, ''),
            COALESCE(v_grp.supplier_contact_phone, ''),
            COALESCE(v_grp.route_note, ''),
            COALESCE(v_grp.hub_location_note, ''),
            COALESCE(v_grp.delivery_destination_type, 'OTHER_HUB'),
            v_grp.destination_location_node_id,
            COALESCE(v_grp.destination_contact_name, ''),
            COALESCE(v_grp.destination_contact_phone, ''),
            COALESCE(v_grp.total_amount, 0),
            v_grp.ordered_at,
            v_grp.supplier_promised_at,
            v_grp.received_at,
            v_grp.items_json,
            CASE WHEN v_grp.old_proc_rank = 1 THEN COALESCE(v_grp.primary_old_docs, '[]'::jsonb) ELSE '[]'::jsonb END,
            COALESCE(v_grp.tax_type, 'VAT'),
            '[]'::jsonb,
            COALESCE(v_grp.has_warranty, FALSE),
            'ordered',
            'Tổng giá trị đơn (có VAT): ' || TRIM(to_char(COALESCE(v_grp.total_amount, 0), '999,999,999,990')) || ' VNĐ (tách gọn theo nhóm sản phẩm YB04).',
            COALESCE(v_grp.created_by, v_grp.assignee_id, v_fallback_user)
        );

        IF v_grp.sort_group < 999 THEN
            INSERT INTO tmp_group_mapping VALUES (
                v_grp.sort_group, v_grp.group_key, v_new_proc_id, v_new_proc_code, v_batch_name,
                v_grp.ordered_at, v_date_lbl, COALESCE(v_grp.assignee_id, v_fallback_user),
                COALESCE(v_buyer_name, ''), v_grp.supplier_id, v_grp.requires_installation, v_grp.items_json
            );
        END IF;
    END LOOP;

    -- Khoi phuc cac project_documents B1 da co file upload (gan ve dung procurement_batch_id moi)
    INSERT INTO project_documents (
        id, project_id, bid_package_id, procurement_batch_id, phase, step_code,
        doc_type, title, assignee_id, due_date, uploaded_at, file_json,
        late_reason, created_by, created_at
    )
    SELECT
        sd.id,
        sd.project_id,
        sd.bid_package_id,
        COALESCE(
            (SELECT gm.proc_id FROM tmp_group_mapping gm WHERE gm.group_key = sd.primary_group_key LIMIT 1),
            (SELECT gm.proc_id FROM tmp_group_mapping gm WHERE gm.supplier_id = sd.supplier_id ORDER BY gm.group_no LIMIT 1),
            (SELECT id FROM procurement_batches WHERE project_id = v_project_id ORDER BY code LIMIT 1)
        ),
        sd.phase,
        sd.step_code,
        sd.doc_type,
        regexp_replace(
            sd.title,
            ' — .*$',
            ' — ' || COALESCE(
                (SELECT gm.batch_name FROM tmp_group_mapping gm WHERE gm.group_key = sd.primary_group_key LIMIT 1),
                (SELECT gm.batch_name FROM tmp_group_mapping gm WHERE gm.supplier_id = sd.supplier_id ORDER BY gm.group_no LIMIT 1),
                ''
            )
        ),
        sd.assignee_id,
        sd.due_date,
        sd.uploaded_at,
        sd.file_json,
        sd.late_reason,
        sd.created_by,
        sd.created_at
    FROM tmp_saved_uploaded_docs sd;

    -- 4. Khoi tao 24 dot Giao nhan Buoc 2 theo TH giao hang den ngay 24-12.docx
    CREATE TEMP TABLE tmp_lan1_specs (
        seq_no        INTEGER NOT NULL,
        group_no      INTEGER NOT NULL,
        wave_no       INTEGER NOT NULL,
        delivered_at  TEXT NOT NULL,
        loc_pat1      TEXT NOT NULL,
        loc_pat2      TEXT NOT NULL,
        receiver_name TEXT NOT NULL,
        receiver_ph   TEXT NOT NULL,
        qty_overrides JSONB NOT NULL
    ) ON COMMIT DROP;

    INSERT INTO tmp_lan1_specs VALUES
    ( 1,  1, 1, '2026-12-20', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"tivi 65 inch","qty":14}]'::jsonb),
    ( 2,  1, 2, '2026-12-22', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"tivi 65 inch","qty":5}]'::jsonb),
    ( 3, 10, 1, '2026-12-20', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"giá treo tivi","qty":14}]'::jsonb),
    ( 4, 10, 2, '2026-12-22', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"giá treo tivi","qty":4}]'::jsonb),
    ( 5,  2, 1, '2026-12-23', '%TH Yên Bài%', '%Yên Bài%', 'Thầy Nam (Hiệu trưởng)', '0979881671', '[{"match":"tivi 85 inch","qty":2}]'::jsonb),
    ( 6,  3, 1, '2026-12-21', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"điều hòa","qty":24}]'::jsonb),
    ( 7, 14, 1, '2026-12-20', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"loa kéo di động","qty":1}]'::jsonb),
    ( 8, 14, 2, '2026-12-22', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"loa kéo di động","qty":1}]'::jsonb),
    ( 9, 14, 3, '2026-12-23', '%MN Yên Bài%Phân hiệu 2%', '%MN Yên Bài%', 'Cô Kết (Hiệu phó)', '0988615576', '[{"match":"loa kéo di động","qty":1}]'::jsonb),
    (10,  7, 1, '2026-12-19', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"bàn cho trẻ","qty":115},{"match":"ghế cho trẻ","qty":215}]'::jsonb),
    (11,  8, 1, '2026-12-19', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"tủ đựng chăn","qty":14},{"match":"tủ đựng đồ dùng cá nhân","qty":14}]'::jsonb),
    (12,  8, 2, '2026-12-20', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"tủ đựng chăn","qty":13},{"match":"tủ đựng đồ dùng cá nhân","qty":5}]'::jsonb),
    (13, 15, 1, '2026-12-21', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"cây nước nóng lạnh","qty":7}]'::jsonb),
    (14, 16, 1, '2026-12-22', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"máy lọc nước bán công nghiệp","qty":2}]'::jsonb),
    (15, 20, 1, '2026-12-21', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"tủ lạnh 15l","qty":1}]'::jsonb),
    (16, 21, 1, '2026-12-21', '%MN Vân Hòa%Phân hiệu 2%', '%Vân Hòa%', 'Cô Hồng (Hiệu phó)', '0988373071', '[{"match":"tủ lạnh 94l","qty":1}]'::jsonb),
    (17, 12, 1, '2026-12-22', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"thảm nỉ","qty":55}]'::jsonb),
    (18, 37, 1, '2026-12-23', '%MN Yên Bài%chính%', '%MN Yên Bài%', 'Cô Nhàn (Hiệu trưởng)', '0978237887', '[{"match":"chăn mùa đông","qty":56},{"match":"chăn mùa hè","qty":56}]'::jsonb),
    (19, 17, 1, '2026-12-23', '%TH Yên Bài%Phân hiệu 1%', '%TH Yên Bài%', 'Thầy Nam (Hiệu trưởng)', '0979881671', '[{"match":"kế toán & văn thư","qty":1}]'::jsonb),
    (20, 18, 1, '2026-12-23', '%TH Yên Bài%Phân hiệu 1%', '%TH Yên Bài%', 'Thầy Nam (Hiệu trưởng)', '0979881671', '[{"match":"ban giám hiệu","qty":1}]'::jsonb),
    (21,  4, 1, '2026-12-23', '%TH Yên Bài%Phân hiệu 1%', '%TH Yên Bài%', 'Cô Thu (Hiệu phó PH1)', '0392527780', '[{"match":"bảng trượt chống lóa","qty":10}]'::jsonb),
    (22,  4, 2, '2026-12-24', '%TH Yên Bài%', '%Yên Bài%', 'Thầy Hải (Hiệu phó PH2)', '0387151517', '[{"match":"bảng trượt chống lóa","qty":3}]'::jsonb),
    (23,  6, 1, '2026-12-24', '%TH%Vân Hòa%', '%TH Yên Bài%', 'Thầy Hải (Hiệu phó PH2)', '0387151517', '[{"match":"bàn ghế bán trú","qty":105}]'::jsonb),
    (24,  5, 1, '2026-12-24', '%THCS%Yên Bài%', '%Yên Bài%', 'Cô Nga (Hiệu phó PH3)', '0387151517', '[{"match":"bàn ghế học sinh","qty":140}]'::jsonb),
    (25,  5, 2, '2026-12-24', '%THCS%Yên Bài%', '%Yên Bài%', 'Thầy Lợi (Hiệu phó PH2)', '0978510775', '[{"match":"bàn ghế học sinh","qty":160}]'::jsonb);

    FOR v_lan1 IN SELECT * FROM tmp_lan1_specs ORDER BY seq_no LOOP
        SELECT * INTO v_rec_proc FROM tmp_group_mapping WHERE group_no = v_lan1.group_no;
        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        v_loc_id := pg_temp.yb04_resolve_location(v_project_id, v_lan1.loc_pat1, v_lan1.loc_pat2, v_default_leaf_loc);
        SELECT COALESCE((SELECT name FROM location_nodes WHERE id = v_loc_id), '') INTO v_loc_name;

        -- Build items_json cho dot giao nhan (lay dung allocationId, productId, productName tu Buoc 1)
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'allocationId', matched.alloc_id,
                'productId', matched.prod_id,
                'productName', matched.prod_name,
                'requiresInstallation', matched.req_inst,
                'totalDeliveredQty', matched.del_qty,
                'siteReceivedQty', matched.del_qty,
                'offsiteStoredQty', 0,
                'offsiteWarehouseNote', '',
                'tempTransferStatus', 'none'
            )
        ), '[]'::jsonb)
        INTO v_del_items
        FROM (
            SELECT DISTINCT ON (spec_idx)
                spec_ord AS spec_idx,
                p_elem->>'allocationId' AS alloc_id,
                p_elem->>'productId' AS prod_id,
                COALESCE(p_elem->>'productName', p_elem->>'name', '') AS prod_name,
                COALESCE((p_elem->>'requiresInstallation')::BOOLEAN, pr.default_requires_installation, TRUE) AS req_inst,
                LEAST(GREATEST(1, (spec_elem->>'qty')::INTEGER), GREATEST(1, COALESCE((p_elem->>'qty')::INTEGER, 1))) AS del_qty
            FROM jsonb_array_elements(v_lan1.qty_overrides) WITH ORDINALITY AS s(spec_elem, spec_ord)
            JOIN jsonb_array_elements(v_rec_proc.items_json) WITH ORDINALITY AS p(p_elem, p_ord)
              ON LOWER(COALESCE(p_elem->>'productName', p_elem->>'name', '')) LIKE ('%' || LOWER(spec_elem->>'match') || '%')
            LEFT JOIN products pr ON pr.id = (p_elem->>'productId')
            ORDER BY spec_idx, p_ord
        ) matched;

        IF jsonb_array_length(v_del_items) = 0 THEN
            CONTINUE;
        END IF;

        v_del_seq := v_del_seq + 1;
        v_new_del_code := 'GN-YB04-2026-' || LPAD(v_del_seq::TEXT, 2, '0');
        v_new_del_id := 'del-yb04-2026-' || LPAD(v_del_seq::TEXT, 2, '0');

        v_summary := pg_temp.yb04_summarize_names(ARRAY(
            SELECT COALESCE(elem->>'productName', '')
            FROM jsonb_array_elements(v_del_items) WITH ORDINALITY AS x(elem, ord)
            WHERE COALESCE(elem->>'productName', '') <> ''
            GROUP BY COALESCE(elem->>'productName', '')
            ORDER BY MIN(ord)
        ));

        v_del_title := LEFT(
            'Đợt ' || v_lan1.wave_no || ' - Giao nhận ' || v_summary
            || CASE WHEN v_rec_proc.ordered_date_ddmm <> '' THEN ' - Đặt mua ngày ' || v_rec_proc.ordered_date_ddmm ELSE '' END
            || CASE WHEN v_rec_proc.buyer_name <> '' THEN ' - Mua bởi: ' || v_rec_proc.buyer_name ELSE '' END,
            255
        );

        -- Khoi phuc handover_receipt_files_json neu dot truoc da co file cho SP & dia diem tuong ung
        SELECT COALESCE(
            (SELECT sf.handover_receipt_files_json
             FROM tmp_saved_delivery_files sf
             WHERE sf.location_node_id = COALESCE(v_loc_id, '')
               AND sf.product_name_lc = LOWER(TRIM(COALESCE(v_del_items->0->>'productName', '')))
             LIMIT 1),
            '[]'::jsonb
        ) INTO v_saved_del_files;

        INSERT INTO delivery_batches (
            id, project_id, code, procurement_batch_id, batch_name, requires_installation,
            site_received_percent, offsite_stored_percent, offsite_warehouse_note, assignee_id,
            delivery_destination_type, hub_location_note, location_node_id,
            receiver_contact_name, receiver_contact_phone, sender_contact_name, sender_contact_phone,
            forward_status, forward_shipping_cost, forward_note,
            planned_delivery_at, delivered_at, delivery_terms_note, incident_note,
            items_json, shipping_cost, extra_costs_json, total_delivery_cost,
            handover_receipt_files_json, status, created_by
        ) VALUES (
            v_new_del_id,
            v_project_id,
            v_new_del_code,
            v_rec_proc.proc_id,
            v_del_title,
            v_rec_proc.requires_installation,
            100, 0, '',
            v_rec_proc.assignee_id,
            'DIRECT_TO_SITE', '', v_loc_id,
            v_lan1.receiver_name, v_lan1.receiver_ph, '', '',
            'pending', 0, '',
            v_lan1.delivered_at, v_lan1.delivered_at,
            'Giao nhận Lần 1 theo TH giao hàng đến ngày 24-12.docx', '',
            v_del_items, 0, '[]'::jsonb, 0,
            v_saved_del_files, 'delivered', v_rec_proc.assignee_id
        );

        -- Cap nhat trang thai B1 sang 'in_transit' cho don da co dot giao Lan 1
        UPDATE procurement_batches SET status = 'in_transit' WHERE id = v_rec_proc.proc_id;

        -- 5. Loc rieng cac hang muc Co lap dat (requiresInstallation = TRUE) de tao Phieu thi cong Buoc 3
        v_con_done := (v_lan1.delivered_at <= '2026-12-22');
        v_con_status := CASE WHEN v_con_done THEN 'da_xong' ELSE 'dang_nhan_lam' END;

        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'key', COALESCE(elem->>'allocationId', elem->>'productId', elem->>'productName'),
                'allocationId', elem->>'allocationId',
                'productId', elem->>'productId',
                'productName', elem->>'productName',
                'qty', (elem->>'totalDeliveredQty')::INTEGER,
                'completedQty', CASE WHEN v_con_done THEN (elem->>'totalDeliveredQty')::INTEGER ELSE 0 END
            )
        ), '[]'::jsonb)
        INTO v_con_items
        FROM jsonb_array_elements(v_del_items) AS elem
        WHERE COALESCE((elem->>'requiresInstallation')::BOOLEAN, TRUE) = TRUE;

        IF v_lan1.group_no NOT IN (12, 14, 37) AND jsonb_array_length(v_con_items) > 0 THEN
            v_con_seq := v_con_seq + 1;
            v_new_con_code := 'TC-YB04-2026-' || LPAD(v_con_seq::TEXT, 2, '0');

            v_summary := pg_temp.yb04_summarize_names(ARRAY(
                SELECT COALESCE(elem->>'productName', '')
                FROM jsonb_array_elements(v_con_items) WITH ORDINALITY AS x(elem, ord)
                WHERE COALESCE(elem->>'productName', '') <> ''
                GROUP BY COALESCE(elem->>'productName', '')
                ORDER BY MIN(ord)
            ));

            v_con_title := LEFT(
                'Lắp đặt ' || v_summary || CASE WHEN v_loc_name <> '' THEN ' tại ' || v_loc_name ELSE '' END,
                255
            );

            INSERT INTO construction_tasks (
                id, project_id, code, delivery_batch_id, procurement_batch_id,
                work_title, assignee_id, location_node_id, installer_id,
                uses_external_workers, external_workers_json, payment_commitment_files_json,
                promised_handover_at, completed_at, handover_confirmed, items_json,
                construction_status, issue_reason, labor_cost, allowance_extra_costs_json,
                total_construction_cost, note, created_by
            ) VALUES (
                'con-yb04-2026-' || LPAD(v_con_seq::TEXT, 2, '0'),
                v_project_id,
                v_new_con_code,
                v_new_del_id,
                v_rec_proc.proc_id,
                v_con_title,
                v_rec_proc.assignee_id,
                v_loc_id,
                v_default_installer,
                FALSE, '[]'::jsonb, '[]'::jsonb,
                v_lan1.delivered_at,
                CASE WHEN v_con_done THEN v_lan1.delivered_at ELSE NULL END,
                v_con_done,
                v_con_items,
                v_con_status,
                '', 0, '[]'::jsonb, 0,
                'Thi công lắp đặt từ đợt giao Lần 1 (' || v_new_del_code || ').',
                v_rec_proc.assignee_id
            );
        END IF;
    END LOOP;

    -- 4b. Luong moi (SPEC-029): Tu dong tao 1 don Giao nhan Buoc 2 mac dinh (status = 'scheduled')
    --     cho tat ca cac don Nhap mua Buoc 1 chua co dot giao Lan 1 nao
    FOR v_rem_proc IN
        SELECT pb.*
        FROM procurement_batches pb
        WHERE pb.project_id = v_project_id
          AND NOT EXISTS (
              SELECT 1 FROM delivery_batches db WHERE db.procurement_batch_id = pb.id
          )
        ORDER BY pb.code
    LOOP
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'allocationId', elem->>'allocationId',
                'productId', elem->>'productId',
                'productName', COALESCE(elem->>'productName', elem->>'name', ''),
                'requiresInstallation', COALESCE((elem->>'requiresInstallation')::BOOLEAN, v_rem_proc.requires_installation, TRUE),
                'totalDeliveredQty', GREATEST(1, COALESCE((elem->>'qty')::INTEGER, 1)),
                'siteReceivedQty', GREATEST(1, COALESCE((elem->>'qty')::INTEGER, 1)),
                'offsiteStoredQty', 0,
                'offsiteWarehouseNote', '',
                'tempTransferStatus', 'none'
            )
        ), '[]'::jsonb)
        INTO v_del_items
        FROM jsonb_array_elements(COALESCE(v_rem_proc.items_json, '[]'::jsonb)) AS elem;

        v_rem_dest_type := COALESCE(NULLIF(TRIM(v_rem_proc.delivery_destination_type), ''), 'DIRECT_TO_SITE');
        v_rem_loc_id := NULLIF(TRIM(COALESCE(v_rem_proc.destination_location_node_id, '')), '');

        IF v_rem_dest_type = 'DIRECT_TO_SITE' AND v_rem_loc_id IS NULL THEN
            v_rem_dest_type := 'COMPANY_WAREHOUSE';
            v_rem_hub_note := COALESCE(NULLIF(TRIM(v_rem_proc.hub_location_note), ''), 'Kho chính Công ty');
        ELSIF v_rem_dest_type = 'COMPANY_WAREHOUSE' THEN
            v_rem_loc_id := NULL;
            v_rem_hub_note := COALESCE(NULLIF(TRIM(v_rem_proc.hub_location_note), ''), 'Kho chính Công ty');
        ELSIF v_rem_dest_type = 'OTHER_HUB' THEN
            v_rem_loc_id := NULL;
            v_rem_hub_note := COALESCE(NULLIF(TRIM(v_rem_proc.hub_location_note), ''), 'Kho tập kết (' || v_rem_proc.code || ')');
        ELSE
            v_rem_hub_note := '';
        END IF;

        v_del_seq := v_del_seq + 1;
        v_new_del_code := 'GN-YB04-2026-' || LPAD(v_del_seq::TEXT, 2, '0');
        v_new_del_id := 'del-yb04-2026-' || LPAD(v_del_seq::TEXT, 2, '0');

        INSERT INTO delivery_batches (
            id, project_id, code, procurement_batch_id, batch_name, requires_installation,
            site_received_percent, offsite_stored_percent, offsite_warehouse_note, assignee_id,
            delivery_destination_type, hub_location_note, location_node_id,
            receiver_contact_name, receiver_contact_phone, sender_contact_name, sender_contact_phone,
            forward_status, forward_shipping_cost, forward_note,
            planned_delivery_at, delivered_at, delivery_terms_note, incident_note,
            items_json, shipping_cost, extra_costs_json, total_delivery_cost,
            handover_receipt_files_json, status, created_by
        ) VALUES (
            v_new_del_id,
            v_project_id,
            v_new_del_code,
            v_rem_proc.id,
            v_rem_proc.batch_name,
            COALESCE(v_rem_proc.requires_installation, TRUE),
            100, 0, '',
            v_rem_proc.assignee_id,
            v_rem_dest_type, v_rem_hub_note, v_rem_loc_id,
            COALESCE(v_rem_proc.destination_contact_name, ''),
            COALESCE(v_rem_proc.destination_contact_phone, ''),
            '', '',
            'pending', 0, '',
            COALESCE(NULLIF(v_rem_proc.supplier_promised_at, ''), NULLIF(v_rem_proc.ordered_at, ''), TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD')),
            NULL,
            'Đơn giao nhận khởi tạo mặc định từ đơn nhập mua ' || v_rem_proc.code || '.',
            '',
            v_del_items, 0, '[]'::jsonb, 0,
            '[]'::jsonb, 'scheduled', COALESCE(v_rem_proc.created_by, v_rem_proc.assignee_id, v_fallback_user)
        );
    END LOOP;
END $$;

COMMIT;

-- Kiem tra ket qua sau khi migrate
SELECT COUNT(*) AS total_b1_orders,
       COALESCE(SUM(total_amount), 0) AS total_b1_amount_vnd
FROM procurement_batches
WHERE code LIKE 'NM-YB04-2026-%';

SELECT code, batch_name, quantity_summary, status
FROM procurement_batches
WHERE code LIKE 'NM-YB04-2026-%'
ORDER BY code;

SELECT code, batch_name, status
FROM delivery_batches
WHERE code LIKE 'GN-YB04-2026-%'
ORDER BY code;

SELECT code, work_title, construction_status
FROM construction_tasks
WHERE code LIKE 'TC-YB04-2026-%'
ORDER BY code;
