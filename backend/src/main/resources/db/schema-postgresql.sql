-- ============================================================================
-- Quan Ly Du An Yen Bai 04 — PostgreSQL 16 Standard Schema (SPEC-011)
-- Matches all 12 JPA Entities in com.yb04.backend.entity.*
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(64) NOT NULL DEFAULT '',
    email VARCHAR(255) NOT NULL DEFAULT '',
    username VARCHAR(128) NOT NULL DEFAULT '',
    password_hash VARCHAR(128) NOT NULL DEFAULT '',
    system_role VARCHAR(32) NOT NULL DEFAULT 'STAFF'
        CHECK (system_role IN ('LEADER', 'STAFF')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    telegram_username VARCHAR(64) NOT NULL DEFAULT '',
    telegram_chat_id VARCHAR(64) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_users_active_role ON users (active, system_role);
CREATE UNIQUE INDEX IF NOT EXISTS uk_users_email_non_empty ON users (LOWER(email)) WHERE email <> '';
CREATE UNIQUE INDEX IF NOT EXISTS uk_users_username_non_empty ON users (LOWER(username)) WHERE username <> '';

CREATE TABLE IF NOT EXISTS partners (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(32) NOT NULL CHECK (type IN ('CONTRACTOR', 'SUPPLIER', 'INSTALLER')),
    tax_code VARCHAR(64) NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    payment_account VARCHAR(255) NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    contacts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uk_partners_type_code UNIQUE (type, code)
);
CREATE INDEX IF NOT EXISTS idx_partners_type_active ON partners (type, active);

CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(64) PRIMARY KEY,
    sku VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(32) NOT NULL,
    brand VARCHAR(255) NOT NULL DEFAULT '',
    manufacturer_id VARCHAR(64) REFERENCES partners (id) ON DELETE SET NULL,
    origin VARCHAR(255) NOT NULL DEFAULT '',
    origin_type VARCHAR(32) NOT NULL DEFAULT 'DOMESTIC_VN'
        CHECK (origin_type IN ('IMPORTED', 'DOMESTIC_VN')),
    default_requires_installation BOOLEAN NOT NULL DEFAULT TRUE,
    unit VARCHAR(64) NOT NULL,
    unit_price_vat NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (unit_price_vat >= 0),
    note TEXT NOT NULL DEFAULT '',
    active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_products_category_active ON products (category, active);

CREATE TABLE IF NOT EXISTS bid_packages (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    base_name VARCHAR(255) NOT NULL,
    folder_period VARCHAR(16) NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    created_at VARCHAR(64) NOT NULL,
    created_by VARCHAR(64) NOT NULL REFERENCES users (id),
    overall_status VARCHAR(32) NOT NULL DEFAULT 'step1_quoting',
    linked_project_id VARCHAR(64),
    step1_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    step2_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    step3_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    step4_json JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_bid_packages_period_status ON bid_packages (folder_period, overall_status);
CREATE INDEX IF NOT EXISTS idx_bid_packages_linked_project ON bid_packages (linked_project_id);

CREATE TABLE IF NOT EXISTS projects (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    leader_id VARCHAR(64) NOT NULL REFERENCES users (id),
    contractor_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    member_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    start_date VARCHAR(64),
    due_date VARCHAR(64),
    total_budget NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_budget >= 0),
    external_cost_budget NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (external_cost_budget >= 0),
    source_bid_package_id VARCHAR(64) UNIQUE REFERENCES bid_packages (id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    description TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects (status);
CREATE INDEX IF NOT EXISTS idx_projects_leader_id ON projects (leader_id);

CREATE TABLE IF NOT EXISTS location_nodes (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    parent_id VARCHAR(64) REFERENCES location_nodes (id) ON DELETE SET NULL,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(255) NOT NULL,
    level_type VARCHAR(32) NOT NULL CHECK (level_type IN ('AREA', 'SCHOOL', 'BRANCH', 'FACILITY', 'ROOM')),
    address TEXT NOT NULL DEFAULT '',
    contacts_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uk_location_nodes_project_code UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_location_nodes_project_parent ON location_nodes (project_id, parent_id);

CREATE TABLE IF NOT EXISTS project_allocations (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    product_id VARCHAR(64) NOT NULL REFERENCES products (id),
    total_qty INTEGER NOT NULL DEFAULT 0 CHECK (total_qty >= 0),
    unit_price_vat NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (unit_price_vat >= 0),
    origin_type VARCHAR(32) NOT NULL DEFAULT 'DOMESTIC_VN'
        CHECK (origin_type IN ('IMPORTED', 'DOMESTIC_VN')),
    requires_installation BOOLEAN NOT NULL DEFAULT TRUE,
    fulfillment_status VARCHAR(32) NOT NULL DEFAULT 'pending_purchase',
    contractor_splits_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    site_allocations_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
    inspected BOOLEAN NOT NULL DEFAULT FALSE,
    installed_qty INTEGER NOT NULL DEFAULT 0 CHECK (installed_qty >= 0),
    note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_project_allocations_project_id ON project_allocations (project_id);
CREATE INDEX IF NOT EXISTS idx_project_allocations_product_id ON project_allocations (product_id);

CREATE TABLE IF NOT EXISTS procurement_batches (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    code VARCHAR(64) NOT NULL,
    batch_name VARCHAR(255) NOT NULL DEFAULT '',
    origin_scope VARCHAR(32) NOT NULL DEFAULT 'DOMESTIC_VN'
        CHECK (origin_scope IN ('IMPORTED', 'DOMESTIC_VN', 'MIXED')),
    requires_installation BOOLEAN NOT NULL DEFAULT TRUE,
    quantity_summary VARCHAR(255) NOT NULL DEFAULT '',
    item_list_file_json JSONB,
    assignee_id VARCHAR(64) NOT NULL REFERENCES users (id),
    assignee_role VARCHAR(32) NOT NULL DEFAULT 'NGUOI_MUA_HANG',
    supplier_id VARCHAR(64) NOT NULL REFERENCES partners (id),
    supplier_contact_name VARCHAR(255) NOT NULL DEFAULT '',
    supplier_contact_phone VARCHAR(64) NOT NULL DEFAULT '',
    route_note TEXT NOT NULL DEFAULT '',
    hub_location_note TEXT NOT NULL DEFAULT '',
    delivery_destination_type VARCHAR(32) NOT NULL DEFAULT 'OTHER_HUB'
        CHECK (delivery_destination_type IN ('DIRECT_TO_SITE', 'COMPANY_WAREHOUSE', 'OTHER_HUB')),
    destination_location_node_id VARCHAR(64) REFERENCES location_nodes (id) ON DELETE SET NULL,
    destination_contact_name VARCHAR(255) NOT NULL DEFAULT '',
    destination_contact_phone VARCHAR(64) NOT NULL DEFAULT '',
    total_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    ordered_at VARCHAR(64) NOT NULL,
    supplier_promised_at VARCHAR(64),
    received_at VARCHAR(64),
    items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    documents_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    tax_type VARCHAR(32) NOT NULL DEFAULT 'VAT'
        CHECK (tax_type IN ('VAT', 'TRUC_TIEP', 'KHONG_CO')),
    expected_doc_types_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'ordered'
        CHECK (status IN ('ordered', 'in_transit', 'received')),
    note TEXT NOT NULL DEFAULT '',
    CONSTRAINT uk_procurement_batches_project_code UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_procurement_batches_project_status ON procurement_batches (project_id, status);

CREATE TABLE IF NOT EXISTS delivery_batches (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    code VARCHAR(64) NOT NULL,
    procurement_batch_id VARCHAR(64) REFERENCES procurement_batches (id) ON DELETE SET NULL,
    batch_name VARCHAR(255) NOT NULL DEFAULT '',
    requires_installation BOOLEAN NOT NULL DEFAULT TRUE,
    site_received_percent INTEGER NOT NULL DEFAULT 100 CHECK (site_received_percent BETWEEN 0 AND 100),
    offsite_stored_percent INTEGER NOT NULL DEFAULT 0 CHECK (offsite_stored_percent BETWEEN 0 AND 100),
    offsite_warehouse_note TEXT NOT NULL DEFAULT '',
    assignee_id VARCHAR(64) NOT NULL REFERENCES users (id),
    delivery_destination_type VARCHAR(32) DEFAULT 'DIRECT_TO_SITE',
    hub_location_note VARCHAR(255) DEFAULT '',
    location_node_id VARCHAR(64) REFERENCES location_nodes (id),
    receiver_contact_name VARCHAR(255) NOT NULL DEFAULT '',
    receiver_contact_phone VARCHAR(64) NOT NULL DEFAULT '',
    planned_delivery_at VARCHAR(64),
    delivered_at VARCHAR(64),
    delivery_terms_note TEXT NOT NULL DEFAULT '',
    incident_note TEXT NOT NULL DEFAULT '',
    items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    shipping_cost NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
    extra_costs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_delivery_cost NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_delivery_cost >= 0),
    handover_receipt_files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'scheduled'
        CHECK (status IN ('scheduled', 'in_delivery', 'delivered')),
    CONSTRAINT uk_delivery_batches_project_code UNIQUE (project_id, code),
    CONSTRAINT chk_delivery_split_percent CHECK (site_received_percent + offsite_stored_percent = 100)
);
CREATE INDEX IF NOT EXISTS idx_delivery_batches_project_status ON delivery_batches (project_id, status);
CREATE INDEX IF NOT EXISTS idx_delivery_batches_procurement_id ON delivery_batches (procurement_batch_id);

CREATE TABLE IF NOT EXISTS construction_tasks (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    code VARCHAR(64) NOT NULL,
    delivery_batch_id VARCHAR(64) REFERENCES delivery_batches (id) ON DELETE SET NULL,
    procurement_batch_id VARCHAR(64) REFERENCES procurement_batches (id) ON DELETE SET NULL,
    work_title VARCHAR(255) NOT NULL DEFAULT '',
    assignee_id VARCHAR(64) NOT NULL REFERENCES users (id),
    delivery_destination_type VARCHAR(32) DEFAULT 'DIRECT_TO_SITE',
    hub_location_note VARCHAR(255) DEFAULT '',
    location_node_id VARCHAR(64) REFERENCES location_nodes (id),
    installer_id VARCHAR(64) REFERENCES partners (id) ON DELETE SET NULL,
    uses_external_workers BOOLEAN NOT NULL DEFAULT FALSE,
    external_workers_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    payment_commitment_files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    promised_handover_at VARCHAR(64),
    completed_at VARCHAR(64),
    handover_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
    items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    construction_status VARCHAR(32) NOT NULL DEFAULT 'dang_nhan_lam'
        CHECK (construction_status IN ('dang_nhan_lam', 'da_xong', 'khong_lam_duoc')),
    issue_reason TEXT NOT NULL DEFAULT '',
    labor_cost NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (labor_cost >= 0),
    allowance_extra_costs_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_construction_cost NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_construction_cost >= 0),
    note TEXT NOT NULL DEFAULT '',
    CONSTRAINT uk_construction_tasks_project_code UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_construction_tasks_project_status ON construction_tasks (project_id, construction_status);

CREATE TABLE IF NOT EXISTS acceptance_dossiers (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) NOT NULL UNIQUE REFERENCES projects (id) ON DELETE CASCADE,
    assignee_id VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    assignee_role VARCHAR(32) NOT NULL DEFAULT 'NGUOI_PHU_TRACH_DA',
    stakeholder_notes TEXT NOT NULL DEFAULT '',
    documents_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    acceptance_status VARCHAR(32) NOT NULL DEFAULT 'not_started'
        CHECK (acceptance_status IN ('not_started', 'in_progress', 'completed')),
    completed_at VARCHAR(64)
);

CREATE TABLE IF NOT EXISTS stored_files (
    id VARCHAR(64) PRIMARY KEY,
    original_file_name VARCHAR(255) NOT NULL,
    stored_file_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(150),
    size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
    uploaded_by VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    uploaded_at VARCHAR(64)
);
CREATE INDEX IF NOT EXISTS idx_stored_files_uploaded_by ON stored_files (uploaded_by);

CREATE TABLE IF NOT EXISTS project_tasks (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) REFERENCES projects (id) ON DELETE CASCADE,
    bid_package_id VARCHAR(64) REFERENCES bid_packages (id) ON DELETE CASCADE,
    phase VARCHAR(32) NOT NULL DEFAULT 'EXECUTION'
        CHECK (phase IN ('PRE_PROJECT', 'EXECUTION')),
    step_code VARCHAR(32) NOT NULL DEFAULT 'CHUNG'
        CHECK (step_code IN ('DT_B1', 'DT_B2', 'DT_B3', 'DT_B4', 'B1', 'B2', 'B3', 'B4', 'B5', 'CHUNG')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    assignee_id VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    claimed_at VARCHAR(64),
    due_date VARCHAR(64),
    completed_at VARCHAR(64),
    status VARCHAR(32) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'completed')),
    result_note TEXT NOT NULL DEFAULT '',
    attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    created_at VARCHAR(64) NOT NULL,
    CONSTRAINT chk_project_tasks_owner CHECK (project_id IS NOT NULL OR bid_package_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_project_tasks_project_step ON project_tasks (project_id, step_code);
CREATE INDEX IF NOT EXISTS idx_project_tasks_bid_step ON project_tasks (bid_package_id, step_code);
CREATE INDEX IF NOT EXISTS idx_project_tasks_assignee ON project_tasks (assignee_id);

CREATE TABLE IF NOT EXISTS daily_tasks (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    assignee_id VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    priority VARCHAR(32) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('urgent', 'medium')),
    status VARCHAR(32) NOT NULL DEFAULT 'backlog'
        CHECK (status IN ('backlog', 'in_progress', 'completed', 'cancelled')),
    created_date VARCHAR(32) NOT NULL,
    due_date VARCHAR(32),
    claimed_at VARCHAR(64),
    completed_at VARCHAR(64),
    result_note TEXT NOT NULL DEFAULT '',
    attachments_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    created_at VARCHAR(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_daily_tasks_status ON daily_tasks (status);
CREATE INDEX IF NOT EXISTS idx_daily_tasks_assignee ON daily_tasks (assignee_id);
CREATE INDEX IF NOT EXISTS idx_daily_tasks_created_date ON daily_tasks (created_date);

CREATE TABLE IF NOT EXISTS project_documents (
    id VARCHAR(64) PRIMARY KEY,
    project_id VARCHAR(64) REFERENCES projects (id) ON DELETE CASCADE,
    bid_package_id VARCHAR(64) REFERENCES bid_packages (id) ON DELETE CASCADE,
    procurement_batch_id VARCHAR(64) REFERENCES procurement_batches (id) ON DELETE CASCADE,
    phase VARCHAR(32) NOT NULL DEFAULT 'EXECUTION'
        CHECK (phase IN ('PRE_PROJECT', 'EXECUTION')),
    step_code VARCHAR(16) NOT NULL DEFAULT 'B1'
        CHECK (step_code IN ('DT_B1', 'DT_B2', 'DT_B3', 'DT_B4', 'B1', 'B2', 'B3', 'B4', 'B5', 'CHUNG')),
    doc_type VARCHAR(64) NOT NULL DEFAULT 'KHAC',
    title VARCHAR(255) NOT NULL,
    assignee_id VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    due_date VARCHAR(32),
    uploaded_at VARCHAR(64),
    file_json JSONB,
    late_reason TEXT NOT NULL DEFAULT '',
    created_by VARCHAR(64) REFERENCES users (id) ON DELETE SET NULL,
    created_at VARCHAR(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_project_documents_project ON project_documents (project_id, phase, step_code);
CREATE INDEX IF NOT EXISTS idx_project_documents_batch ON project_documents (procurement_batch_id);
CREATE INDEX IF NOT EXISTS idx_project_documents_assignee ON project_documents (assignee_id);

CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) PRIMARY KEY,
    recipient_user_id VARCHAR(64) NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    event_type VARCHAR(48) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    target_type VARCHAR(32) NOT NULL DEFAULT 'PROJECT_TASK',
    target_id VARCHAR(64),
    project_id VARCHAR(64),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    dedupe_key VARCHAR(160) UNIQUE,
    created_at VARCHAR(64) NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created ON notifications (recipient_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications (recipient_user_id, is_read);
