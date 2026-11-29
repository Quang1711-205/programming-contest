import { Module } from '@nestjs/common';
import { ProblemsService } from './problems.service';
import { ProblemsController } from './problems.controller';
import { ProblemsPublicController } from './problems-public.controller';
import { PrismaModule } from '../database/prisma.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ProblemsController, ProblemsPublicController],
  providers: [ProblemsService],
  exports: [ProblemsService],
})
export class ProblemsModule {}
