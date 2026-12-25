package com.yb04.backend.config;

import java.sql.Connection;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Ensures existing PostgreSQL schemas created prior to SPEC-015 are upgraded cleanly
 * on startup without dropping data (H2 test databases are skipped safely).
 */
@Component
@Order(5)
public class SchemaCompatibilityRunner implements ApplicationRunner {
    private static final Logger LOGGER = LoggerFactory.getLogger(SchemaCompatibilityRunner.class);

    private final DataSource dataSource;
    private final JdbcTemplate jdbcTemplate;

    public SchemaCompatibilityRunner(DataSource dataSource, JdbcTemplate jdbcTemplate) {
        this.dataSource = dataSource;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!isPostgreSql()) {
            return;
        }
        migrateProjectTasksLifecycleColumns();
        migrateUsersTelegramColumns();
        migrateDeliveryBatchesColumns();
    }

    private boolean isPostgreSql() {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            return product != null && product.toLowerCase().contains("postgres");
        } catch (SQLException ex) {
            LOGGER.warn("Could not inspect database product for compatibility migration: {}", ex.getMessage());
            return false;
        }
    }

    private void migrateProjectTasksLifecycleColumns() {
        runStep("add bid_package_id", () -> jdbcTemplate.execute("ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS bid_package_id VARCHAR(64)"));
        runStep("add phase", () -> jdbcTemplate.execute("ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS phase VARCHAR(32) NOT NULL DEFAULT 'EXECUTION'"));
        runStep("drop project_id not null", () -> jdbcTemplate.execute("ALTER TABLE project_tasks ALTER COLUMN project_id DROP NOT NULL"));
        runStep("drop old phase/step check constraints", () -> jdbcTemplate.execute("""
                DO $$
                DECLARE
                    con_rec RECORD;
                BEGIN
                    FOR con_rec IN
                        SELECT conname
                        FROM pg_constraint
                        WHERE conrelid = 'project_tasks'::regclass
                          AND contype = 'c'
                          AND (
                              pg_get_constraintdef(oid) LIKE '%step_code%'
                              OR pg_get_constraintdef(oid) LIKE '%phase%'
                          )
                    LOOP
                        EXECUTE 'ALTER TABLE project_tasks DROP CONSTRAINT IF EXISTS ' || quote_ident(con_rec.conname);
                    END LOOP;
                END $$;
                """));
        runStep("add phase check", () -> jdbcTemplate.execute("""
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'project_tasks'::regclass AND conname = 'chk_project_tasks_phase') THEN
                        ALTER TABLE project_tasks ADD CONSTRAINT chk_project_tasks_phase CHECK (phase IN ('PRE_PROJECT', 'EXECUTION'));
                    END IF;
                END $$;
                """));
        runStep("add step check", () -> jdbcTemplate.execute("""
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'project_tasks'::regclass AND conname = 'chk_project_tasks_step') THEN
                        ALTER TABLE project_tasks ADD CONSTRAINT chk_project_tasks_step CHECK (step_code IN ('DT_B1', 'DT_B2', 'DT_B3', 'DT_B4', 'B1', 'B2', 'B3', 'B4', 'B5', 'CHUNG'));
                    END IF;
                END $$;
                """));
        runStep("add owner check", () -> jdbcTemplate.execute("""
                DO $$
                BEGIN
                    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'project_tasks'::regclass AND conname = 'chk_project_tasks_owner') THEN
                        ALTER TABLE project_tasks ADD CONSTRAINT chk_project_tasks_owner CHECK (project_id IS NOT NULL OR bid_package_id IS NOT NULL);
                    END IF;
                END $$;
                """));
        runStep("backfill PRE_PROJECT phase", () -> jdbcTemplate.execute("UPDATE project_tasks SET phase = 'PRE_PROJECT' WHERE step_code LIKE 'DT_%' AND phase <> 'PRE_PROJECT'"));
        runStep("create bid_step index", () -> jdbcTemplate.execute("CREATE INDEX IF NOT EXISTS idx_project_tasks_bid_step ON project_tasks (bid_package_id, step_code)"));
    }

    private void migrateUsersTelegramColumns() {
        runStep("add users.telegram_username", () -> jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_username VARCHAR(64) NOT NULL DEFAULT ''"));
        runStep("add users.telegram_chat_id", () -> jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_chat_id VARCHAR(64) NOT NULL DEFAULT ''"));
        runStep("add users.must_change_password", () -> jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE"));
        runStep("add project_tasks.secondary_assignee_id", () -> jdbcTemplate.execute("ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS secondary_assignee_id VARCHAR(64)"));
        runStep("add daily_tasks.secondary_assignee_id", () -> jdbcTemplate.execute("ALTER TABLE daily_tasks ADD COLUMN IF NOT EXISTS secondary_assignee_id VARCHAR(64)"));
        runStep("add project_tasks.assignee_ids_json", () -> jdbcTemplate.execute("ALTER TABLE project_tasks ADD COLUMN IF NOT EXISTS assignee_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb"));
        runStep("add daily_tasks.assignee_ids_json", () -> jdbcTemplate.execute("ALTER TABLE daily_tasks ADD COLUMN IF NOT EXISTS assignee_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb"));
    }

    private void migrateDeliveryBatchesColumns() {
        runStep("drop delivery_batches.location_node_id not null", () -> jdbcTemplate.execute("ALTER TABLE delivery_batches ALTER COLUMN location_node_id DROP NOT NULL"));
        runStep("drop delivery_batches.forward_shipping_cost not null", () -> jdbcTemplate.execute("ALTER TABLE delivery_batches ALTER COLUMN forward_shipping_cost DROP NOT NULL"));
        runStep("drop procurement_batches.destination_location_node_id not null", () -> jdbcTemplate.execute("ALTER TABLE procurement_batches ALTER COLUMN destination_location_node_id DROP NOT NULL"));
        runStep("add procurement_batches.created_by", () -> jdbcTemplate.execute("ALTER TABLE procurement_batches ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)"));
        runStep("add delivery_batches.created_by", () -> jdbcTemplate.execute("ALTER TABLE delivery_batches ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)"));
        runStep("add construction_tasks.created_by", () -> jdbcTemplate.execute("ALTER TABLE construction_tasks ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)"));
        runStep("add products.project_id", () -> jdbcTemplate.execute("ALTER TABLE products ADD COLUMN IF NOT EXISTS project_id VARCHAR(64)"));
        runStep("drop global unique sku on products", () -> jdbcTemplate.execute("""
                DO $$
                DECLARE
                    con_name text;
                BEGIN
                    FOR con_name IN
                        SELECT c.conname
                        FROM pg_constraint c
                        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
                        WHERE c.conrelid = 'products'::regclass AND c.contype = 'u' AND array_length(c.conkey, 1) = 1 AND a.attname = 'sku'
                    LOOP
                        EXECUTE format('ALTER TABLE products DROP CONSTRAINT IF EXISTS %I', con_name);
                    END LOOP;
                END $$;
                """));
        runStep("create per-project unique sku index", () -> jdbcTemplate.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_products_project_sku ON products (COALESCE(project_id, ''), UPPER(sku))"));
    }

    private void runStep(String label, Runnable sqlStep) {
        try {
            sqlStep.run();
        } catch (Exception ex) {
            LOGGER.warn("PostgreSQL compatibility step '{}' note: {}", label, ex.getMessage());
        }
    }
}
