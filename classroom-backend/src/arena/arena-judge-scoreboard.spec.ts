jest.mock('uuid', () => ({
  v4: () => '00000000-0000-4000-8000-000000000000',
}));

import { ArenaService } from './arena.service';
import { JudgeService } from './judge.service';
import { AuthService } from '../auth/auth.service';
import { ContestStatus, JoinCodeStatus } from '@prisma/client';
import { BadRequestException, HttpException } from '@nestjs/common';

describe('Core Backend Flows: Auth, Judge & Scoreboard', () => {
  describe('JudgeService (Output Normalization & Sandbox Helpers)', () => {
    const judgeService = new JudgeService();

    it('normalizes trailing spaces and CRLF line endings when comparing outputs', () => {
      const compare = (judgeService as any).compareOutputs.bind(judgeService);
      expect(compare('Hello World  \r\n123 \r\n', 'Hello World\n123')).toBe(true);
      expect(compare('42\n', '42')).toBe(true);
      expect(compare('42\n43', '42\n44')).toBe(false);
    });

    it('strips Java package declarations before compiling in isolated container', () => {
      const sanitize = (judgeService as any).sanitizeJavaCode.bind(judgeService);
      const rawJava = '  package com.student.solution;\nimport java.util.*;\npublic class Main {}';
      const cleaned = sanitize(rawJava);
      expect(cleaned).not.toContain('package com.student.solution;');
      expect(cleaned).toContain('public class Main {}');
    });
  });

  describe('AuthService (2-Phase Contest Lobby & Dynamic-TTL Session JWT)', () => {
    const mockJwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
      verifyAsync: jest.fn(),
    };
    const mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'LOBBY_JWT_SECRET') return 'test_lobby_secret';
        if (key === 'JWT_SECRET') return 'test_jwt_secret';
        if (key === 'JWT_REFRESH_SECRET') return 'test_refresh_secret';
        return '';
      }),
    };
    const mockAuthPrisma: any = {
      blacklist: { findFirst: jest.fn() },
      user: { findUnique: jest.fn() },
      student: { findFirst: jest.fn(), findUnique: jest.fn() },
    };
    const mockAuthRedis: any = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      getClient: jest.fn().mockReturnValue({
        scanStream: jest.fn().mockReturnValue((async function* () {})()),
        del: jest.fn(),
      }),
    };

    const authService = new AuthService(
      mockAuthPrisma,
      mockJwtService as any,
      mockConfigService as any,
      mockAuthRedis,
      {} as any,
      { createAuditLog: jest.fn() } as any,
    );

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('hashes and verifies user passwords with bcrypt', async () => {
      const hash = await authService.hashPassword('Secret@123');
      expect(hash).not.toBe('Secret@123');
      await expect(authService.comparePassword('Secret@123', hash)).resolves.toBe(true);
      await expect(authService.comparePassword('WrongPassword', hash)).resolves.toBe(false);
    });

    it('blocks blacklisted email accounts from logging in', async () => {
      mockAuthPrisma.blacklist.findFirst.mockResolvedValue({ id: 'bl-1', email: 'banned@test.com' });
      await expect(
        authService.login({ email: 'banned@test.com', password: '123' }),
      ).rejects.toThrow();
    });

    it('detects Refresh Token Replay Attack and revokes all user refresh sessions', async () => {
      mockJwtService.verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'teacher@test.com',
        role: 'TEACHER',
        jti: 'replayed-jti',
      });
      mockAuthRedis.get.mockResolvedValue(null);

      await expect(authService.refreshAdminTeacherTokens('used.refresh.token')).rejects.toThrow();
      expect(mockAuthRedis.getClient).toHaveBeenCalled();
    });

    it('signs Phase-1 Lobby JWT with 24h expiration and STUDENT role', async () => {
      const token = await authService.signStudentLobbyToken('stu-1', 'stu@test.com', 'contest-1');
      expect(token).toBe('signed.jwt.token');
      expect(mockJwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'stu-1',
          email: 'stu@test.com',
          contestId: 'contest-1',
          role: 'STUDENT',
        },
        {
          secret: 'test_lobby_secret',
          expiresIn: '24h',
        },
      );
    });

    it('signs Phase-2 Contest Session JWT with dynamic TTL and unique JTI', async () => {
      const token = await authService.signStudentSessionToken(
        'stu-1',
        'stu@test.com',
        'contest-1',
        'jti-uuid-123',
        10800,
      );
      expect(token).toBe('signed.jwt.token');
      expect(mockJwtService.signAsync).toHaveBeenCalledWith(
        {
          sub: 'stu-1',
          email: 'stu@test.com',
          role: 'STUDENT',
          jti: 'jti-uuid-123',
          contestId: 'contest-1',
        },
        {
          secret: 'test_jwt_secret',
          expiresIn: 10800,
        },
      );
    });
  });

  describe('ArenaService (Join Code Rate Limit & ICPC/IOI Scoreboard Calculation)', () => {
    const mockPrisma: any = {
      contestJoinCode: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      contestSession: {
        findMany: jest.fn(),
      },
      contestProblem: {
        findMany: jest.fn(),
      },
      contestScoreboard: {
        findMany: jest.fn(),
      },
      contest: {
        findUnique: jest.fn(),
      },
      student: {
        findUnique: jest.fn(),
      },
      contestActivityLog: {
        create: jest.fn(),
      },
      contestSubmission: {
        create: jest.fn(),
      },
    };

    const mockRedis: any = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
    };

    const mockAuth: any = {
      signStudentLobbyToken: jest.fn().mockResolvedValue('lobby.jwt'),
      signStudentSessionToken: jest.fn().mockResolvedValue('session.jwt'),
    };

    const mockLogs: any = {
      createAuditLog: jest.fn().mockResolvedValue(undefined),
      createActivityLog: jest.fn().mockResolvedValue(undefined),
    };

    const mockQueue: any = {
      add: jest.fn().mockResolvedValue({ id: 'job-1' }),
    };

    const arenaService = new ArenaService(
      mockPrisma,
      mockRedis,
      mockAuth,
      {} as any,
      mockLogs,
      mockQueue,
      {} as any,
      {} as any,
      {} as any,
    );

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('locks out IP address after 5 failed join code attempts', async () => {
      mockRedis.get.mockImplementation(async (key: string) => {
        if (key.startsWith('lockout_join:')) return null;
        if (key.startsWith('failed_join_attempts:')) return '4';
        return null;
      });
      mockPrisma.contestJoinCode.findUnique.mockResolvedValue(null);

      await expect(arenaService.joinContest('INVALIDCODE1', '127.0.0.1')).rejects.toThrow(
        HttpException,
      );
      expect(mockRedis.set).toHaveBeenCalledWith('lockout_join:127.0.0.1', '1', 3600);
    });

    it('rejects join code when contest has already COMPLETED', async () => {
      mockRedis.get.mockResolvedValue(null);
      mockPrisma.contestJoinCode.findUnique.mockResolvedValue({
        id: 'code-1',
        code: 'VALIDCODE123',
        status: JoinCodeStatus.UNUSED,
        expiresAt: new Date(Date.now() + 60000),
        student: { id: 'stu-1', sbd: 'SBD01', name: 'Test Student', email: 's@test.com' },
        contest: {
          id: 'contest-1',
          title: 'ICPC Finals',
          status: ContestStatus.COMPLETED,
          startTime: new Date(),
          endTime: new Date(),
          scoringMode: 'ICPC',
        },
      });

      await expect(arenaService.joinContest('VALIDCODE123', '127.0.0.1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('ranks ICPC scoreboard by solvedCount DESC then totalPenalty ASC', async () => {
      const joinedAt = new Date('2026-11-01T08:00:00Z');
      mockPrisma.contestSession.findMany.mockResolvedValue([
        {
          studentId: 'stu-a',
          joinedAt,
          startedAt: joinedAt,
          student: { id: 'stu-a', sbd: 'A01', name: 'Alice' },
        },
        {
          studentId: 'stu-b',
          joinedAt,
          startedAt: joinedAt,
          student: { id: 'stu-b', sbd: 'B02', name: 'Bob' },
        },
      ]);
      mockPrisma.contestProblem.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      mockPrisma.contest.findUnique.mockResolvedValue({ startTime: joinedAt });
      mockPrisma.contestScoreboard.findMany.mockResolvedValue([
        {
          studentId: 'stu-a',
          problemId: 'p1',
          isSolved: true,
          penaltyMinutes: 45,
          attemptCount: 2,
          bestScore: 100,
          lastScore: 100,
          solvedAt: new Date('2026-11-01T08:25:00Z'),
        },
        {
          studentId: 'stu-b',
          problemId: 'p1',
          isSolved: true,
          penaltyMinutes: 20,
          attemptCount: 1,
          bestScore: 100,
          lastScore: 100,
          solvedAt: new Date('2026-11-01T08:20:00Z'),
        },
      ]);

      const res = await arenaService.calculateScoreboard('contest-1', 'ICPC', false);
      expect(res.scoringMode).toBe('ICPC');
      expect(res.scoreboard).toHaveLength(2);
      expect(res.scoreboard[0].studentId).toBe('stu-b');
      expect(res.scoreboard[0].totalPenalty).toBe(20);
      expect(res.scoreboard[1].studentId).toBe('stu-a');
      expect(res.scoreboard[1].totalPenalty).toBe(45);
    });

    it('ranks IOI scoreboard by totalBestScore DESC then elapsed time penalty ASC', async () => {
      const startTime = new Date('2026-11-01T08:00:00Z');
      mockPrisma.contestSession.findMany.mockResolvedValue([
        {
          studentId: 'stu-a',
          joinedAt: startTime,
          startedAt: startTime,
          student: { id: 'stu-a', sbd: 'A01', name: 'Alice' },
        },
        {
          studentId: 'stu-b',
          joinedAt: startTime,
          startedAt: startTime,
          student: { id: 'stu-b', sbd: 'B02', name: 'Bob' },
        },
      ]);
      mockPrisma.contestProblem.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      mockPrisma.contest.findUnique.mockResolvedValue({ startTime });
      mockPrisma.contestScoreboard.findMany.mockResolvedValue([
        {
          studentId: 'stu-a',
          problemId: 'p1',
          isSolved: false,
          penaltyMinutes: 0,
          attemptCount: 1,
          bestScore: 80,
          lastScore: 80,
          solvedAt: new Date('2026-11-01T08:10:00Z'),
        },
        {
          studentId: 'stu-b',
          problemId: 'p1',
          isSolved: true,
          penaltyMinutes: 0,
          attemptCount: 1,
          bestScore: 100,
          lastScore: 100,
          solvedAt: new Date('2026-11-01T08:15:00Z'),
        },
      ]);

      const res = await arenaService.calculateScoreboard('contest-1', 'IOI', false);
      expect(res.scoringMode).toBe('IOI');
      expect(res.scoreboard[0].studentId).toBe('stu-b');
      expect(res.scoreboard[0].totalBestScore).toBe(100);
      expect(res.scoreboard[1].studentId).toBe('stu-a');
      expect(res.scoreboard[1].totalBestScore).toBe(80);
    });

    it('detects multi-device / multiple-tab conflict when IP or User-Agent mismatches active session', async () => {
      mockPrisma.contest.findUnique.mockResolvedValue({
        id: 'contest-1',
        title: 'Olympic Contest',
        status: ContestStatus.ACTIVE,
        endTime: new Date(Date.now() + 3600000),
      });
      mockPrisma.student.findUnique.mockResolvedValue({
        id: 'stu-1',
        name: 'Student A',
        email: 'a@test.com',
      });
      mockPrisma.contestSession = {
        ...mockPrisma.contestSession,
        findUnique: jest.fn().mockResolvedValue({
          id: 'sess-1',
          jti: 'jti-1',
          status: 'STARTED',
          ipAddress: '10.0.0.1',
          userAgent: 'Chrome/120',
        }),
      };

      await expect(
        arenaService.startContest('stu-1', 'contest-1', '10.0.0.99', 'Firefox/121'),
      ).rejects.toThrow();
      expect(mockPrisma.contestActivityLog.create).toHaveBeenCalled();
    });

    it('enforces 10-second submission cooldown and enqueues code evaluation job into BullMQ', async () => {
      mockPrisma.contestProblem = {
        ...mockPrisma.contestProblem,
        findUnique: jest.fn().mockResolvedValue({
          id: 'prob-1',
          contestId: null,
          groupId: null,
        }),
      };
      mockRedis.get.mockResolvedValueOnce('1');

      await expect(
        arenaService.submitCode('stu-1', null, {
          problemId: 'prob-1',
          code: 'int main(){}',
          language: 'cpp',
        } as any),
      ).rejects.toThrow(HttpException);

      mockRedis.get.mockResolvedValueOnce(null);
      mockPrisma.contestSubmission.create.mockResolvedValue({ id: 'sub-123' });
      mockPrisma.student.findUnique.mockResolvedValue({ id: 'stu-1', name: 'Student A' });

      const submitRes = await arenaService.submitCode('stu-1', null, {
        problemId: 'prob-1',
        code: 'int main(){}',
        language: 'cpp',
      } as any);

      expect(submitRes).toEqual({
        success: true,
        submissionId: 'sub-123',
        status: 'PENDING',
      });
      expect(mockRedis.set).toHaveBeenCalledWith('submission_cooldown:stu-1', '1', 10);
      expect(mockQueue.add).toHaveBeenCalledWith(
        'evaluate',
        expect.objectContaining({
          submissionId: 'sub-123',
          problemId: 'prob-1',
          language: 'cpp',
        }),
      );
    });
  });
});
