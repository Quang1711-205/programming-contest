import { Module, forwardRef } from '@nestjs/common';
import { ContestsService } from './contests.service';
import { ContestsController } from './contests.controller';
import { PrismaModule } from '../database/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { AuthModule } from '../auth/auth.module';
import { ArenaModule } from '../arena/arena.module';

@Module({
  imports: [PrismaModule, RedisModule, AuthModule, forwardRef(() => ArenaModule)],
  controllers: [ContestsController],
  providers: [ContestsService],
  exports: [ContestsService],
})
export class ContestsModule {}
