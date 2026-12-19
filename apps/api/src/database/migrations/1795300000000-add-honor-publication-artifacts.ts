import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHonorPublicationArtifacts1795300000000 implements MigrationInterface {
  name = 'AddHonorPublicationArtifacts1795300000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query("CREATE TABLE `honor_publication_artifacts` (`publication_id` char(36) NOT NULL, `mime_type` varchar(30) NOT NULL, `data` longblob NOT NULL, PRIMARY KEY (`publication_id`), CONSTRAINT `FK_honor_publication_artifacts_publication` FOREIGN KEY (`publication_id`) REFERENCES `honor_publications`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION) ENGINE=InnoDB");
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query("ALTER TABLE `honor_publication_artifacts` DROP FOREIGN KEY `FK_honor_publication_artifacts_publication`");
    await q.query('DROP TABLE `honor_publication_artifacts`');
  }
}
