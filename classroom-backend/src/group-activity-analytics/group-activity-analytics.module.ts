import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module';
import { GroupsModule } from '../groups/groups.module';
import { ArenaModule } from '../arena/arena.module';
import { AuthModule } from '../auth/auth.module';
import { RedisModule } from '../redis/redis.module';
import { GroupActivityAnalyticsService } from './group-activity-analytics.service';
import { GroupActivityAnalyticsController } from './group-activity-analytics.controller';

@Module({
  imports: [
    PrismaModule,
    GroupsModule,
    AuthModule,
    RedisModule,
    forwardRef(() => ArenaModule),
  ],
  controllers: [GroupActivityAnalyticsController],
  providers: [GroupActivityAnalyticsService],
  exports: [GroupActivityAnalyticsService],
})
export class GroupActivityAnalyticsModule {}
