import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHonorStudentProfiles1795000000000 implements MigrationInterface {
  name = 'AddHonorStudentProfiles1795000000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query("CREATE TABLE `honor_student_profiles` (`mssv` varchar(20) NOT NULL, `unit_id` varchar(36) NOT NULL, `class_name` varchar(100) NOT NULL, `photo_mime_type` varchar(30) NULL, `photo_data` mediumblob NULL, `updated_by` char(36) NOT NULL, `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX `IDX_honor_student_profiles_unit` (`unit_id`), PRIMARY KEY (`mssv`)) ENGINE=InnoDB");
    await q.query("ALTER TABLE `honor_student_profiles` ADD CONSTRAINT `FK_honor_student_profiles_student` FOREIGN KEY (`mssv`) REFERENCES `students`(`mssv`) ON DELETE CASCADE ON UPDATE NO ACTION");
    await q.query("ALTER TABLE `honor_student_profiles` ADD CONSTRAINT `FK_honor_student_profiles_unit` FOREIGN KEY (`unit_id`) REFERENCES `units`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION");
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query("ALTER TABLE `honor_student_profiles` DROP FOREIGN KEY `FK_honor_student_profiles_unit`");
    await q.query("ALTER TABLE `honor_student_profiles` DROP FOREIGN KEY `FK_honor_student_profiles_student`");
    await q.query('DROP TABLE `honor_student_profiles`');
  }
}
