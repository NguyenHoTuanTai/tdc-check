import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHonorPublicationPhotos1795100000000 implements MigrationInterface {
  name = 'AddHonorPublicationPhotos1795100000000';
  async up(q: QueryRunner): Promise<void> {
    await q.query("CREATE TABLE `honor_publication_photos` (`publication_id` char(36) NOT NULL, `mssv` varchar(20) NOT NULL, `mime_type` varchar(30) NOT NULL, `photo_data` mediumblob NOT NULL, PRIMARY KEY (`publication_id`, `mssv`), CONSTRAINT `FK_honor_publication_photos_publication` FOREIGN KEY (`publication_id`) REFERENCES `honor_publications`(`id`) ON DELETE CASCADE ON UPDATE NO ACTION) ENGINE=InnoDB");
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query("ALTER TABLE `honor_publication_photos` DROP FOREIGN KEY `FK_honor_publication_photos_publication`");
    await q.query('DROP TABLE `honor_publication_photos`');
  }
}
