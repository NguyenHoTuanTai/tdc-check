// Module Tuyen duong (CN 2.1, 2.2, 2.3)
import { forwardRef, Module } from '@nestjs/common';
import { ActivitiesModule } from '../activities/activities.module';
import { PublicModule } from '../public/public.module';
import { HonorAccessService } from './honor-access.service';
import { HonorFilesService } from './honor-files.service';
import { HonorStatsService } from './honor-stats.service';
import { HonorSummaryService } from './honor-summary.service';
import { HonorsAdminController } from './honors-admin.controller';
import { HonorsController } from './honors.controller';
import { HonorsService } from './honors.service';

@Module({
  imports: [ActivitiesModule, forwardRef(() => PublicModule)],
  controllers: [HonorsAdminController, HonorsController],
  providers: [HonorAccessService, HonorFilesService, HonorsService, HonorSummaryService, HonorStatsService],
  exports: [HonorAccessService, HonorFilesService, HonorsService, HonorSummaryService, HonorStatsService],
})
export class HonorsModule {}
