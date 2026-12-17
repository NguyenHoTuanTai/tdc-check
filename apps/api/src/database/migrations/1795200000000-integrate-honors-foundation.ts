import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Integrates the shared 10 mir application/review foundation with the D1/D2
 * template and publication tables already owned by this branch.
 * Existing honor_files is extended in place; existing template/publication
 * tables are intentionally retained as the canonical CN 4 schema.
 */
export class IntegrateHonorsFoundation1795200000000 implements MigrationInterface {
  name = 'IntegrateHonorsFoundation1795200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE `honor_files` ADD `logical_path` varchar(300) NULL');
    await q.query("ALTER TABLE `honor_files` MODIFY `original_name` varchar(255) NOT NULL DEFAULT ''");
    await q.query('ALTER TABLE `honor_files` MODIFY `mime_type` varchar(40) NOT NULL');
    await q.query('ALTER TABLE `honor_files` MODIFY `uploaded_by` varchar(36) NULL');

    await q.query("CREATE TABLE `honor_profiles` (`id` char(36) NOT NULL, `mssv` varchar(20) NOT NULL, `full_name` varchar(120) NOT NULL, `class_name` varchar(50) NOT NULL, `faculty_unit_id` varchar(36) NOT NULL, `portrait_file_id` char(36) NULL, `created_by` varchar(36) NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX `UQ_honor_profiles_mssv` (`mssv`), INDEX `IDX_honor_profiles_faculty` (`faculty_unit_id`), INDEX `IDX_honor_profiles_class` (`class_name`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_profiles` ADD CONSTRAINT `FK_honor_profiles_faculty` FOREIGN KEY (`faculty_unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT');
    await q.query('ALTER TABLE `honor_profiles` ADD CONSTRAINT `FK_honor_profiles_portrait` FOREIGN KEY (`portrait_file_id`) REFERENCES `honor_files`(`id`) ON DELETE SET NULL');

    await q.query("CREATE TABLE `honor_titles` (`id` char(36) NOT NULL, `academic_year_id` char(36) NOT NULL, `code` varchar(40) NOT NULL, `name` varchar(180) NOT NULL, `description` varchar(1000) NULL, `submission_open_at` datetime(3) NULL, `submission_close_at` datetime(3) NULL, `review_close_at` datetime(3) NULL, `locked_at` datetime(3) NULL, `locked_by` varchar(36) NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX `UQ_honor_titles_year_code` (`academic_year_id`, `code`), INDEX `IDX_honor_titles_year` (`academic_year_id`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_titles` ADD CONSTRAINT `FK_honor_titles_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE RESTRICT');

    await q.query("CREATE TABLE `honor_criteria` (`id` char(36) NOT NULL, `title_id` char(36) NOT NULL, `sort_order` int NOT NULL DEFAULT 0, `name` varchar(200) NOT NULL, `description` varchar(1000) NULL, `is_required` tinyint NOT NULL DEFAULT 1, `is_hard` tinyint NOT NULL DEFAULT 0, `max_files` int NOT NULL DEFAULT 3, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX `IDX_honor_criteria_title_order` (`title_id`, `sort_order`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_criteria` ADD CONSTRAINT `FK_honor_criteria_title` FOREIGN KEY (`title_id`) REFERENCES `honor_titles`(`id`) ON DELETE CASCADE');

    await q.query("CREATE TABLE `honor_applications` (`id` char(36) NOT NULL, `profile_id` char(36) NOT NULL, `title_id` char(36) NOT NULL, `faculty_unit_id` varchar(36) NOT NULL, `class_name` varchar(50) NOT NULL, `status` varchar(20) NOT NULL DEFAULT 'DRAFT', `access_code_hash` char(64) NULL, `honor_highlight` varchar(1000) NULL, `decision_note` varchar(1000) NULL, `submitted_at` datetime(3) NULL, `reviewed_by` varchar(36) NULL, `reviewed_at` datetime(3) NULL, `created_by` varchar(36) NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX `UQ_honor_apps_profile_title` (`profile_id`, `title_id`), INDEX `IDX_honor_apps_title_status` (`title_id`, `status`), INDEX `IDX_honor_apps_faculty_status` (`faculty_unit_id`, `status`), INDEX `IDX_honor_apps_class` (`class_name`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_applications` ADD CONSTRAINT `FK_honor_apps_profile` FOREIGN KEY (`profile_id`) REFERENCES `honor_profiles`(`id`) ON DELETE RESTRICT');
    await q.query('ALTER TABLE `honor_applications` ADD CONSTRAINT `FK_honor_apps_title` FOREIGN KEY (`title_id`) REFERENCES `honor_titles`(`id`) ON DELETE RESTRICT');
    await q.query('ALTER TABLE `honor_applications` ADD CONSTRAINT `FK_honor_apps_faculty` FOREIGN KEY (`faculty_unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT');
    await q.query("ALTER TABLE `honor_applications` ADD CONSTRAINT `CHK_honor_apps_status` CHECK (`status` IN ('DRAFT', 'SUBMITTED', 'FACULTY_REVIEWED', 'NEEDS_INFO', 'APPROVED', 'REJECTED'))");

    await q.query("CREATE TABLE `honor_criterion_entries` (`id` char(36) NOT NULL, `application_id` char(36) NOT NULL, `criterion_id` char(36) NOT NULL, `content` text NULL, `achieved_period` varchar(120) NULL, `confirming_unit` varchar(200) NULL, `note` varchar(500) NULL, `review_status` varchar(20) NOT NULL DEFAULT 'PENDING', `review_note` varchar(1000) NULL, `reviewed_by` varchar(36) NULL, `reviewed_at` datetime(3) NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX `UQ_honor_entries_app_criterion` (`application_id`, `criterion_id`), INDEX `IDX_honor_entries_app_status` (`application_id`, `review_status`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_criterion_entries` ADD CONSTRAINT `FK_honor_entries_app` FOREIGN KEY (`application_id`) REFERENCES `honor_applications`(`id`) ON DELETE CASCADE');
    await q.query('ALTER TABLE `honor_criterion_entries` ADD CONSTRAINT `FK_honor_entries_criterion` FOREIGN KEY (`criterion_id`) REFERENCES `honor_criteria`(`id`) ON DELETE RESTRICT');
    await q.query("ALTER TABLE `honor_criterion_entries` ADD CONSTRAINT `CHK_honor_entries_status` CHECK (`review_status` IN ('PENDING', 'PASSED', 'FAILED', 'NEEDS_INFO'))");

    await q.query("CREATE TABLE `honor_evidences` (`id` char(36) NOT NULL, `entry_id` char(36) NOT NULL, `file_id` char(36) NOT NULL, `caption` varchar(255) NULL, `sort_order` int NOT NULL DEFAULT 0, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX `IDX_honor_evidences_entry` (`entry_id`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_evidences` ADD CONSTRAINT `FK_honor_evidences_entry` FOREIGN KEY (`entry_id`) REFERENCES `honor_criterion_entries`(`id`) ON DELETE CASCADE');
    await q.query('ALTER TABLE `honor_evidences` ADD CONSTRAINT `FK_honor_evidences_file` FOREIGN KEY (`file_id`) REFERENCES `honor_files`(`id`) ON DELETE RESTRICT');

    await q.query("CREATE TABLE `honor_review_logs` (`id` char(36) NOT NULL, `application_id` char(36) NOT NULL, `criterion_id` char(36) NULL, `actor_id` varchar(36) NULL, `from_status` varchar(20) NULL, `to_status` varchar(20) NOT NULL, `comment` varchar(1000) NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX `IDX_honor_logs_app_time` (`application_id`, `created_at`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    await q.query('ALTER TABLE `honor_review_logs` ADD CONSTRAINT `FK_honor_logs_app` FOREIGN KEY (`application_id`) REFERENCES `honor_applications`(`id`) ON DELETE CASCADE');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE `honor_review_logs`');
    await q.query('DROP TABLE `honor_evidences`');
    await q.query('DROP TABLE `honor_criterion_entries`');
    await q.query('DROP TABLE `honor_applications`');
    await q.query('DROP TABLE `honor_criteria`');
    await q.query('DROP TABLE `honor_titles`');
    await q.query('DROP TABLE `honor_profiles`');
    await q.query('ALTER TABLE `honor_files` DROP COLUMN `logical_path`');
  }
}
