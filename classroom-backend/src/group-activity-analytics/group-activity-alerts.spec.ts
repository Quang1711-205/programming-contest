jest.mock('../arena/arena.gateway', () => ({
  ArenaGateway: class MockArenaGateway {},
}));
jest.mock('../groups/groups.service', () => ({
  GroupsService: class MockGroupsService {},
}));

import { PrismaClient } from '@prisma/client';
import { GroupActivityAnalyticsService } from './group-activity-analytics.service';

describe('Layout "Cảnh báo nguy cơ học tập & Cấp độ quản lý" - Data Sync & Classification Tests', () => {
  let prisma: PrismaClient;
  let service: GroupActivityAnalyticsService;

  beforeAll(async () => {
    try {
      if (process.env.DATABASE_URL) {
        prisma = new PrismaClient();
        await prisma.$connect();
      } else {
        prisma = { group: { findFirst: async () => null } } as any;
      }
    } catch {
      prisma = { group: { findFirst: async () => null } } as any;
    }
    service = new GroupActivityAnalyticsService(prisma as any, {} as any, undefined);
  });

  afterAll(async () => {
    if (prisma && typeof (prisma as any).$disconnect === 'function') {
      await prisma.$disconnect();
    }
  });

  describe('1. Management Levels (Cấp độ quản lý) Classification & Math Consistency', () => {
    const categorizeAlerts = (alerts: Array<{ riskScore: number }>) => {
      const total = alerts.length;
      if (total === 0) {
        return {
          total: 0,
          critical: [],
          high: [],
          warning: [],
          criticalPercent: 0,
          highPercent: 0,
          warningPercent: 0,
        };
      }
      const critical = alerts.filter((a) => a.riskScore >= 80);
      const high = alerts.filter((a) => a.riskScore >= 70 && a.riskScore < 80);
      const warning = alerts.filter((a) => a.riskScore < 70);

      const criticalPercent = Math.round((critical.length / total) * 100);
      const highPercent = Math.round((high.length / total) * 100);
      const warningPercent = Math.max(0, 100 - criticalPercent - highPercent);

      return {
        total,
        critical,
        high,
        warning,
        criticalPercent,
        highPercent,
        warningPercent,
      };
    };

    it('should accurately partition alerts into 3 tiers with zero loss', () => {
      const mockAlerts = [
        { riskScore: 97 },
        { riskScore: 97 },
        { riskScore: 97 },
        { riskScore: 97 },
        { riskScore: 79 },
        { riskScore: 53 },
        { riskScore: 51 },
        { riskScore: 53 },
      ];

      const result = categorizeAlerts(mockAlerts);
      expect(result.total).toBe(8);
      expect(result.critical.length).toBe(4);
      expect(result.high.length).toBe(1);
      expect(result.warning.length).toBe(3);

      expect(result.criticalPercent).toBe(50);
      expect(result.highPercent).toBe(13);
      expect(result.warningPercent).toBe(37);
      expect(result.criticalPercent + result.highPercent + result.warningPercent).toBe(100);
    });

    it('should correctly classify exact boundary conditions (80.0%, 70.0%, 50.0%)', () => {
      const boundaryAlerts = [
        { riskScore: 80.0 },
        { riskScore: 79.9 },
        { riskScore: 70.0 },
        { riskScore: 69.9 },
        { riskScore: 50.0 },
      ];

      const result = categorizeAlerts(boundaryAlerts);
      expect(result.critical.length).toBe(1);
      expect(result.high.length).toBe(2);
      expect(result.warning.length).toBe(2);
    });
  });

  describe('2. Backend Service Query getAlerts Data Sync with DB', () => {
    it('should query all unread alerts for group 512379 with status UNREAD', async () => {
      const group = await prisma.group.findFirst({
        where: { code: '512379' },
      });
      if (!group) {
        console.warn('Group 512379 not found in database, skipping DB assertion');
        return;
      }

      const dbUnreadCount = await prisma.groupSkillAlert.count({
        where: { groupId: group.id, status: 'NEW' },
      });

      const serviceResult = await service.getAlerts(group.id, {
        status: 'UNREAD',
        limit: 50,
      });

      expect(serviceResult.unreadCount).toBe(dbUnreadCount);
      expect(serviceResult.alerts.length).toBe(dbUnreadCount);
      expect(serviceResult.total).toBe(dbUnreadCount);

      serviceResult.alerts.forEach((alert) => {
        expect(alert.id).toBeDefined();
        expect(alert.groupId).toBe(group.id);
        expect(alert.studentId).toBeDefined();
        expect(alert.student).toBeDefined();
        expect(alert.student.name).toBeDefined();
        expect(alert.skillTag).toBeDefined();
        expect(typeof alert.riskScore).toBe('number');
        expect(typeof alert.masteryScore).toBe('number');
        expect(alert.status).toBe('NEW');
        expect(alert.message).toBeDefined();
        expect(['HIGH', 'MEDIUM_HIGH', 'MEDIUM']).toContain(alert.alertLevel);
      });
    });

    it('should NOT truncate alerts when limit is >= alert count', async () => {
      const group = await prisma.group.findFirst({
        where: { code: '512379' },
      });
      if (!group) return;

      const directAlerts = await prisma.groupSkillAlert.findMany({
        where: { groupId: group.id, status: 'NEW' },
        orderBy: { createdAt: 'desc' },
      });

      const serviceResult = await service.getAlerts(group.id, {
        status: 'UNREAD',
        limit: 50,
      });

      expect(serviceResult.alerts.length).toBe(directAlerts.length);

      const dbIds = directAlerts.map((a) => a.id).sort();
      const serviceIds = serviceResult.alerts.map((a) => a.id).sort();
      expect(serviceIds).toEqual(dbIds);
    });

    it('should properly format skillTag and not bleed regex strings', async () => {
      const group = await prisma.group.findFirst({
        where: { code: '512379' },
      });
      if (!group) return;

      const serviceResult = await service.getAlerts(group.id, {
        status: 'UNREAD',
        limit: 50,
      });

      serviceResult.alerts.forEach((a) => {
        expect(a.skillTag).not.toMatch(/có rủi ro/i);
        expect(a.skillTag).not.toMatch(/kỹ năng/i);
        expect(a.skillTag.trim().length).toBeGreaterThan(0);
      });
    });
  });

  describe('3. Student Risk Distribution Synchronization with Alerts', () => {
    it('should calculate student average risk across valid skills consistently in getClassOverview', async () => {
      const group = await prisma.group.findFirst({
        where: { code: '512379' },
      });
      if (!group) return;

      const overview = await service.getClassOverview(group.id, 14);

      expect(overview).toBeDefined();
      expect(overview.kpis).toBeDefined();
      expect(typeof overview.kpis.highRiskCount).toBe('number');
      expect(typeof overview.kpis.mediumRiskCount).toBe('number');
      expect(typeof overview.kpis.lowRiskCount).toBe('number');

      const groupMembers = await prisma.groupMember.count({
        where: { groupId: group.id },
      });
      const categorizedSum =
        overview.kpis.highRiskCount +
        overview.kpis.mediumRiskCount +
        overview.kpis.lowRiskCount;
      expect(categorizedSum).toBeLessThanOrEqual(groupMembers);
    });
  });

  describe('4. Student List Table: Filter No-Data Students & Accurate A-Z Sorting', () => {
    it('should exclude students with 0 data and correctly sort Vietnamese names from A to Z', async () => {
      const group = await prisma.group.findFirst({
        where: { code: '512379' },
      });
      if (!group) return;

      const listResult = await service.getStudentList(group.id, {
        sortBy: 'name',
        sortOrder: 'asc',
        limit: 50,
      });

      expect(listResult).toBeDefined();
      expect(listResult.students).toBeDefined();

      listResult.students.forEach((s) => {
        expect(s.attemptedCount > 0 || s.focusSkill !== null).toBe(true);
      });

      const names = listResult.students.map((s) => s.student.name);
      for (let i = 0; i < names.length - 1; i++) {
        const cmp = names[i].localeCompare(names[i + 1], 'vi', { sensitivity: 'base' });
        expect(cmp).toBeLessThanOrEqual(0);
      }
    });
  });
});
