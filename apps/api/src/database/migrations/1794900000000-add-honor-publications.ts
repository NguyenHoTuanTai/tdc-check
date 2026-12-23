import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHonorPublications1794900000000 implements MigrationInterface {
  name = 'AddHonorPublications1794900000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query("CREATE TABLE `honor_publications` (`id` char(36) NOT NULL, `template_id` char(36) NOT NULL, `template_name` varchar(150) NOT NULL, `template_type` varchar(20) NOT NULL, `layout` varchar(20) NOT NULL, `output_format` varchar(5) NOT NULL DEFAULT 'PDF', `template_config` json NOT NULL, `background_file_id` char(36) NULL, `background_data` mediumblob NULL, `background_mime_type` varchar(30) NULL, `academic_year` varchar(20) NOT NULL, `award_title` varchar(150) NOT NULL, `student_count` int NOT NULL, `student_data` json NOT NULL, `created_by` char(36) NOT NULL, `unit_id` varchar(36) NOT NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX `IDX_honor_publications_created_at` (`created_at`), INDEX `IDX_honor_publications_template_created` (`template_id`, `created_at`), INDEX `IDX_honor_publications_unit_created` (`unit_id`, `created_at`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
  }
  async down(q: QueryRunner): Promise<void> { await q.query('DROP TABLE `honor_publications`'); }
}
