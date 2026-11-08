import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { PrismaService } from './prisma.service.js';
import { PrismaHealthService } from './health.service.js';

@Module({
  imports: [TerminusModule],
  providers: [PrismaService, PrismaHealthService],
  exports: [PrismaService, PrismaHealthService],
})
export class DatabaseModule {}
