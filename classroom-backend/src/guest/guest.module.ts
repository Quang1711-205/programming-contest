import { Module } from '@nestjs/common';
import { GuestService } from './guest.service';
import { GuestController } from './guest.controller';
import { PrismaModule } from '../database/prisma.module';
import { ArenaModule } from '../arena/arena.module';

@Module({
  imports: [PrismaModule, ArenaModule],
  controllers: [GuestController],
  providers: [GuestService],
  exports: [GuestService],
})
export class GuestModule {}

