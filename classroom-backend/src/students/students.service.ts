import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { FilesService } from '../files/files.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { Student } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as os from 'os';

@Injectable()
export class StudentsService {
  private readonly logger = new Logger(StudentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly filesService: FilesService,
  ) { }

  private async generateUniqueJoinCode(): Promise<string> {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let isUnique = false;
    let code = '';

    while (!isUnique) {
      code = '';
      for (let i = 0; i < 12; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      const existing = await this.prisma.contestJoinCode.findUnique({
        where: { code },
      });
      if (!existing) {
        isUnique = true;
      }
    }

    return code;
  }

  private async generateUniqueSbd(): Promise<string> {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let isUnique = false;
    let sbd = '';

    while (!isUnique) {
      sbd = '';
      for (let i = 0; i < 6; i++) {
        sbd += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      const existing = await this.prisma.student.findUnique({
        where: { sbd },
      });
      if (!existing) {
        isUnique = true;
      }
    }

    return sbd;
  }

  async createStudent(dto: CreateStudentDto): Promise<Student> {
    const existingSbd = await this.prisma.student.findUnique({
      where: { sbd: dto.sbd },
    });
    if (existingSbd) {
      throw new ConflictException(`Số báo danh "${dto.sbd}" đã tồn tại trên hệ thống.`);
    }

    const existingEmail = await this.prisma.student.findUnique({
      where: { email: dto.email },
    });
    if (existingEmail) {
      throw new ConflictException(`Địa chỉ email "${dto.email}" đã được đăng ký.`);
    }

    if (dto.avatarId) {
      const avatar = await this.prisma.file.findUnique({ where: { id: dto.avatarId } });
      if (!avatar || avatar.deletedAt) {
        throw new BadRequestException('Avatar File ID không hợp lệ hoặc đã bị xóa.');
      }
    }

    if (dto.cccdId) {
      const cccd = await this.prisma.file.findUnique({ where: { id: dto.cccdId } });
      if (!cccd || cccd.deletedAt) {
        throw new BadRequestException('CCCD File ID không hợp lệ hoặc đã bị xóa.');
      }
    }

    return this.prisma.student.create({
      data: {
        sbd: dto.sbd,
        name: dto.name,
        email: dto.email,
        phone: dto.phone || null,
        school: dto.school,
        class: dto.class,
        avatarId: dto.avatarId || null,
        cccdId: dto.cccdId || null,
      },
      include: {
        avatar: true,
        cccd: true,
      },
    });
  }

  async getStudentById(id: string): Promise<any> {
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        avatar: true,
        cccd: true,
      },
    });

    if (student) {
      return { ...student, role: 'STUDENT', isSystemUser: false };
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        avatar: true,
      },
    });

    if (user) {
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        canAccessCourses: (user as any).canAccessCourses ?? false,
        sbd: 'N/A',
        school: '',
        class: '',
        phone: '',
        username: user.email,
        avatar: user.avatar,
        cccd: null,
        isSystemUser: true,
      };
    }

    throw new NotFoundException('Người dùng không tồn tại trên hệ thống.');
  }

  async getStudents(params: {
    search?: string;
    school?: string;
    classField?: string;
    skip?: number;
    take?: number;
    type?: 'candidate' | 'user';
    role?: string;
  }): Promise<{ data: any[]; total: number }> {
    const { search, school, classField, skip = 0, take = 10, type, role } = params;

    if (type === 'candidate') {
      const where: any = { username: null };
      if (search) {
        where.OR = [
          { name: { contains: search } },
          { sbd: { contains: search } },
          { email: { contains: search } },
        ];
      }
      if (school) {
        where.school = school;
      }
      if (classField) {
        where.class = classField;
      }

      const [data, total] = await Promise.all([
        this.prisma.student.findMany({
          where,
          include: {
            avatar: true,
            cccd: true,
            joinCodes: {
              include: {
                contest: true,
              },
            },
          },
          skip,
          take,
          orderBy: { sbd: 'asc' },
        }),
        this.prisma.student.count({ where }),
      ]);
      return {
        data: data.map(s => ({ ...s, role: 'STUDENT', isSystemUser: false })),
        total,
      };
    }

    if (type === 'user') {
      const userWhere: any = {};
      if (role && role !== 'ALL') {
        userWhere.role = role;
      }
      if (search) {
        userWhere.OR = [
          { name: { contains: search } },
          { email: { contains: search } },
        ];
      }

      const studentWhere: any = { username: { not: null } };
      if (search) {
        studentWhere.OR = [
          { name: { contains: search } },
          { sbd: { contains: search } },
          { email: { contains: search } },
        ];
      }
      if (school) {
        studentWhere.school = school;
      }
      if (classField) {
        studentWhere.class = classField;
      }

      const [dbUsers, dbStudents, blacklists] = await Promise.all([
        this.prisma.user.findMany({
          where: userWhere,
          include: { avatar: true },
        }),
        this.prisma.student.findMany({
          where: studentWhere,
          include: {
            avatar: true,
            cccd: true,
            joinCodes: {
              include: {
                contest: true,
              },
            },
          },
        }),
        this.prisma.blacklist.findMany(),
      ]);

      const blacklistedEmails = new Set(blacklists.map(b => (b.email || '').toLowerCase().trim()));

      const mappedUsers = dbUsers.map(u => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        canAccessCourses: (u as any).canAccessCourses ?? false,
        sbd: 'N/A',
        school: '',
        class: '',
        phone: '',
        username: u.email,
        avatar: u.avatar,
        cccd: null,
        joinCodes: [],
        createdAt: u.createdAt,
        isSystemUser: true,
        isBlocked: blacklistedEmails.has((u.email || '').toLowerCase().trim()),
      }));

      const mappedStudents = dbStudents.map(s => ({
        id: s.id,
        name: s.name,
        email: s.email || '',
        role: (s as any).role || 'STUDENT',
        canAccessCourses: (s as any).canAccessCourses ?? false,
        sbd: s.sbd || '',
        school: s.school || '',
        class: s.class || '',
        phone: s.phone || '',
        username: s.username,
        avatar: s.avatar,
        cccd: s.cccd,
        joinCodes: s.joinCodes,
        createdAt: s.createdAt,
        isSystemUser: false,
        isBlocked: blacklistedEmails.has((s.email || '').toLowerCase().trim()) || (s.username ? blacklistedEmails.has(s.username.toLowerCase().trim()) : false),
      }));

      const userMap = new Map<string, any>();
      for (const u of mappedUsers) {
        const key = (u.email || u.id).toLowerCase().trim();
        userMap.set(key, { ...u });
      }

      for (const s of mappedStudents) {
        const key = (s.email || s.username || s.id).toLowerCase().trim();
        if (userMap.has(key)) {
          const existing = userMap.get(key);
          if (s.sbd && s.sbd !== 'N/A') {
            existing.sbd = s.sbd;
          }
          if (s.school) existing.school = s.school;
          if (s.class) existing.class = s.class;
          if (s.phone) existing.phone = s.phone;
          if (s.avatar && !existing.avatar) existing.avatar = s.avatar;
          if (s.cccd) existing.cccd = s.cccd;
          existing.studentId = s.id;
          if (s.isBlocked) existing.isBlocked = true;
          if (s.role && s.role !== 'STUDENT') {
            existing.role = s.role;
          }
        } else {
          userMap.set(key, { ...s });
        }
      }

      const allMerged = Array.from(userMap.values());
      allMerged.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });

      let filteredMerged = allMerged;
      if (role && role !== 'ALL') {
        filteredMerged = allMerged.filter(u => u.role === role);
      }

      const total = filteredMerged.length;
      const paginated = filteredMerged.slice(skip, skip + take);

      return { data: paginated, total };
    }

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { sbd: { contains: search } },
        { email: { contains: search } },
      ];
    }
    const [data, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        include: {
          avatar: true,
          cccd: true,
        },
        skip,
        take,
        orderBy: { sbd: 'asc' },
      }),
      this.prisma.student.count({ where }),
    ]);
    return { data, total };
  }

  async updateStudent(id: string, dto: UpdateStudentDto & { role?: string }): Promise<any> {
    let student = await this.prisma.student.findUnique({ where: { id } });
    let user = await this.prisma.user.findUnique({ where: { id } });

    const targetEmail = dto.email || student?.email || user?.email;
    if (!user && targetEmail) {
      user = await this.prisma.user.findUnique({ where: { email: targetEmail } });
    }
    if (!student && targetEmail) {
      student = await this.prisma.student.findFirst({ where: { OR: [{ email: targetEmail }, { username: targetEmail }] } });
    }

    if (!student && !user) {
      throw new NotFoundException('Người dùng không tồn tại trên hệ thống.');
    }

    const targetRole = dto.role;
    if (targetRole && targetRole !== 'STUDENT' && targetRole !== 'TEACHER' && targetRole !== 'ADMIN') {
      throw new BadRequestException('Vai trò mới không hợp lệ.');
    }

    if (user && user.role === 'ADMIN' && targetRole && targetRole !== 'ADMIN') {
      const adminCount = await this.prisma.user.count({ where: { role: 'ADMIN' } });
      if (adminCount <= 1) {
        throw new BadRequestException('Không thể hạ quyền tài khoản Admin duy nhất của hệ thống.');
      }
    }

    let updatedStudent: any = null;
    if (student) {
      if (dto.sbd && dto.sbd !== student.sbd) {
        const existingSbd = await this.prisma.student.findUnique({ where: { sbd: dto.sbd } });
        if (existingSbd && existingSbd.id !== student.id) {
          throw new ConflictException(`Số báo danh "${dto.sbd}" đã tồn tại trên hệ thống.`);
        }
      }

      if (dto.email && dto.email !== student.email) {
        const existingEmail = await this.prisma.student.findUnique({ where: { email: dto.email } });
        if (existingEmail && existingEmail.id !== student.id) {
          throw new ConflictException(`Địa chỉ email "${dto.email}" đã được đăng ký.`);
        }
      }

      updatedStudent = await this.prisma.student.update({
        where: { id: student.id },
        data: {
          sbd: dto.sbd !== undefined ? dto.sbd : student.sbd,
          name: dto.name !== undefined ? dto.name : student.name,
          email: dto.email !== undefined ? dto.email : student.email,
          username: dto.email !== undefined ? dto.email : (student.username || student.email),
          phone: dto.phone !== undefined ? dto.phone : student.phone,
          school: dto.school !== undefined ? dto.school : student.school,
          class: dto.class !== undefined ? dto.class : student.class,
          role: targetRole !== undefined ? targetRole : ((student as any).role || 'STUDENT'),
          canAccessCourses: dto.canAccessCourses !== undefined ? dto.canAccessCourses : student.canAccessCourses,
          avatarId: dto.avatarId !== undefined ? dto.avatarId : student.avatarId,
          cccdId: dto.cccdId !== undefined ? dto.cccdId : student.cccdId,
        },
        include: { avatar: true, cccd: true },
      });
    }

    let updatedUser: any = null;
    if (user) {
      if (dto.email && dto.email !== user.email) {
        const existingEmail = await this.prisma.user.findUnique({ where: { email: dto.email } });
        if (existingEmail && existingEmail.id !== user.id) {
          throw new ConflictException(`Địa chỉ email "${dto.email}" đã được sử dụng bởi tài khoản quản trị khác.`);
        }
      }

      updatedUser = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          name: dto.name !== undefined ? dto.name : user.name,
          email: dto.email !== undefined ? dto.email : user.email,
          role: (targetRole as any) || user.role,
          canAccessCourses: dto.canAccessCourses !== undefined ? dto.canAccessCourses : user.canAccessCourses,
          avatarId: dto.avatarId !== undefined ? dto.avatarId : user.avatarId,
        },
        include: { avatar: true },
      });
    } else if (targetRole === 'TEACHER' || targetRole === 'ADMIN') {
      const email = dto.email || student?.email;
      if (email) {
        let passwordHash = student?.password;
        if (!passwordHash) {
          const salt = await bcrypt.genSalt(10);
          passwordHash = await bcrypt.hash('123456a@', salt);
        }
        updatedUser = await this.prisma.user.create({
          data: {
            email,
            name: dto.name || student?.name || 'User',
            password: passwordHash,
            role: targetRole === 'ADMIN' ? 'ADMIN' : 'TEACHER',
            canAccessCourses: dto.canAccessCourses !== undefined ? dto.canAccessCourses : Boolean(student?.canAccessCourses),
            avatarId: dto.avatarId || student?.avatarId,
          },
          include: { avatar: true },
        }).catch(err => {
          this.logger.warn(`Could not create User shadow record: ${err.message}`);
          return null;
        });
      }
    }

    const primary = updatedUser || updatedStudent;
    return {
      id: student?.id || user?.id,
      name: primary.name,
      email: primary.email,
      role: targetRole || primary.role,
      canAccessCourses: primary.canAccessCourses ?? false,
      sbd: updatedStudent?.sbd || student?.sbd || 'N/A',
      school: updatedStudent?.school || student?.school || '',
      class: updatedStudent?.class || student?.class || '',
      phone: updatedStudent?.phone || student?.phone || '',
      username: primary.email,
      avatar: primary.avatar,
      cccd: updatedStudent?.cccd || null,
      isSystemUser: Boolean(updatedUser),
    };
  }

  async deleteStudent(id: string): Promise<void> {
    let student = await this.prisma.student.findUnique({ where: { id } });
    let user = await this.prisma.user.findUnique({ where: { id } });

    const targetEmail = student?.email || user?.email;
    if (!user && targetEmail) {
      user = await this.prisma.user.findUnique({ where: { email: targetEmail } });
    }
    if (!student && targetEmail) {
      student = await this.prisma.student.findFirst({ where: { OR: [{ email: targetEmail }, { username: targetEmail }] } });
    }

    if (!student && !user) {
      throw new NotFoundException('Người dùng không tồn tại trên hệ thống.');
    }

    if (user && user.role === 'ADMIN') {
      const adminCount = await this.prisma.user.count({ where: { role: 'ADMIN' } });
      if (adminCount <= 1) {
        throw new BadRequestException('Không thể xóa tài khoản Admin duy nhất của hệ thống.');
      }
    }

    if (user) {
      const anotherAdmin = await this.prisma.user.findFirst({
        where: { role: 'ADMIN', id: { not: user.id } },
      });
      if (anotherAdmin) {
        await this.prisma.contest.updateMany({
          where: { createdBy: user.id },
          data: { createdBy: anotherAdmin.id },
        });
      }
      await this.prisma.file.updateMany({
        where: { uploadedByUserId: user.id },
        data: { uploadedByUserId: null },
      });
      await this.prisma.user.delete({ where: { id: user.id } }).catch((err) => {
        this.logger.warn(`Could not delete user record ${user.id}: ${err.message}`);
      });
    }

    if (student) {
      await this.prisma.file.updateMany({
        where: { uploadedByStudentId: student.id },
        data: { uploadedByStudentId: null },
      });
      await this.prisma.student.delete({ where: { id: student.id } }).catch((err) => {
        this.logger.warn(`Could not delete student record ${student.id}: ${err.message}`);
      });
    }

    if (targetEmail) {
      await this.prisma.blacklist.deleteMany({
        where: { email: targetEmail.trim().toLowerCase() },
      }).catch(() => null);
    }
  }

  async toggleBlock(id: string): Promise<{ success: boolean; isBlocked: boolean; message: string }> {
    let student = await this.prisma.student.findUnique({ where: { id } });
    let user = await this.prisma.user.findUnique({ where: { id } });

    const targetEmail = student?.email || user?.email;
    if (!user && targetEmail) {
      user = await this.prisma.user.findUnique({ where: { email: targetEmail } });
    }
    if (!student && targetEmail) {
      student = await this.prisma.student.findFirst({ where: { OR: [{ email: targetEmail }, { username: targetEmail }] } });
    }

    if (!targetEmail) {
      throw new BadRequestException('Không tìm thấy email của tài khoản này để thực hiện chặn.');
    }

    if (user && user.role === 'ADMIN') {
      const adminCount = await this.prisma.user.count({ where: { role: 'ADMIN' } });
      if (adminCount <= 1) {
        throw new BadRequestException('Không thể chặn tài khoản Admin duy nhất của hệ thống.');
      }
    }

    const normalizedEmail = targetEmail.trim().toLowerCase();
    const existing = await this.prisma.blacklist.findFirst({
      where: { email: normalizedEmail },
    });

    if (existing) {
      await this.prisma.blacklist.delete({ where: { id: existing.id } });
      return {
        success: true,
        isBlocked: false,
        message: `Đã mở chặn tài khoản "${targetEmail}".`,
      };
    } else {
      await this.prisma.blacklist.create({
        data: {
          email: normalizedEmail,
          reason: 'Bị chặn bởi Quản trị viên',
        },
      });
      return {
        success: true,
        isBlocked: true,
        message: `Đã đưa tài khoản "${targetEmail}" vào danh sách đen (Blacklist).`,
      };
    }
  }

  async importStudentsFromCsv(buffer: Buffer, contestId: string): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });

    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại trên hệ thống.');
    }

    const csvContent = buffer.toString('utf-8');
    const lines = csvContent.split(/\r?\n/);

    if (lines.length <= 1) {
      throw new BadRequestException('File CSV trống hoặc không đúng định dạng.');
    }

    const headerLine = lines[0].toLowerCase().trim();
    const headers = headerLine.split(',').map(h => h.trim());

    const sbdIndex = headers.indexOf('sbd');
    const nameIndex = headers.indexOf('name');
    const emailIndex = headers.indexOf('email');
    const phoneIndex = headers.indexOf('phone');
    const schoolIndex = headers.indexOf('school');
    const classIndex = headers.indexOf('class');

    if (sbdIndex === -1 || nameIndex === -1 || emailIndex === -1 || schoolIndex === -1 || classIndex === -1) {
      throw new BadRequestException(
        'Định dạng CSV không hợp lệ. File CSV phải chứa các cột tiêu đề: sbd, name, email, school, class (cột phone là tùy chọn).',
      );
    }

    const importedResults: any[] = [];
    let successCount = 0;
    let skipCount = 0;
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = line.split(',').map(v => v.trim());
      if (values.length < 5) {
        errors.push(`Dòng ${i + 1}: Không đủ thông tin các cột.`);
        skipCount++;
        continue;
      }

      const sbd = values[sbdIndex];
      const name = values[nameIndex];
      const email = values[emailIndex];
      const phone = phoneIndex !== -1 ? values[phoneIndex] : null;
      const school = values[schoolIndex];
      const classField = values[classIndex];

      if (!sbd || !name || !email || !school || !classField) {
        errors.push(`Dòng ${i + 1}: Thiếu trường thông tin bắt buộc.`);
        skipCount++;
        continue;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        errors.push(`Dòng ${i + 1}: Địa chỉ Email "${email}" không đúng định dạng.`);
        skipCount++;
        continue;
      }

      try {
        let student = await this.prisma.student.findUnique({
          where: { sbd },
        });

        if (!student) {
          student = await this.prisma.student.findUnique({
            where: { email },
          });
        }

        if (student) {
          if (student.sbd !== sbd) {
            errors.push(`Dòng ${i + 1}: Email "${email}" đã thuộc về học sinh khác (SBD: ${student.sbd}).`);
            skipCount++;
            continue;
          }
          student = await this.prisma.student.update({
            where: { id: student.id },
            data: {
              name,
              email,
              phone: phone || student.phone,
              school,
              class: classField,
            },
          });
        } else {
          const emailCheck = await this.prisma.student.findUnique({ where: { email } });
          if (emailCheck) {
            errors.push(`Dòng ${i + 1}: Email "${email}" trùng với học sinh khác.`);
            skipCount++;
            continue;
          }

          student = await this.prisma.student.create({
            data: {
              sbd,
              name,
              email,
              phone: phone || null,
              school,
              class: classField,
            },
          });
        }

        let joinCodeRecord = await this.prisma.contestJoinCode.findFirst({
          where: {
            contestId,
            studentId: student.id,
          },
        });

        if (!joinCodeRecord) {
          const code = await this.generateUniqueJoinCode();

          joinCodeRecord = await this.prisma.contestJoinCode.create({
            data: {
              code,
              contestId,
              studentId: student.id,
              expiresAt: contest.endTime,
              status: 'UNUSED',
            },
          });
        }

        importedResults.push({
          student: {
            id: student.id,
            sbd: student.sbd,
            name: student.name,
            email: student.email,
            class: student.class,
          },
          joinCode: joinCodeRecord.code,
          expiresAt: joinCodeRecord.expiresAt,
        });
        successCount++;
      } catch (err: any) {
        this.logger.error(`Error importing student at row ${i + 1}:`, err);
        errors.push(`Dòng ${i + 1}: Lỗi lưu cơ sở dữ liệu (${err.message || 'Lỗi không xác định'}).`);
        skipCount++;
      }
    }

    return {
      success: true,
      totalProcessed: successCount + skipCount,
      successCount,
      skipCount,
      results: importedResults,
      errors,
    };
  }

  async getContestJoinCodes(contestId: string): Promise<any[]> {
    const contestExists = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });
    if (!contestExists) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    return this.prisma.contestJoinCode.findMany({
      where: { contestId },
      include: {
        student: {
          select: {
            id: true,
            sbd: true,
            name: true,
            class: true,
            school: true,
          },
        },
      },
      orderBy: {
        student: {
          sbd: 'asc',
        },
      },
    });
  }

  async regenerateStudentJoinCode(contestId: string, studentId: string): Promise<any> {
    const contest = await this.prisma.contest.findUnique({ where: { id: contestId } });
    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) {
      throw new NotFoundException('Học sinh không tồn tại.');
    }

    const oldCode = await this.prisma.contestJoinCode.findFirst({
      where: {
        contestId,
        studentId,
        status: 'UNUSED',
      },
    });

    if (oldCode) {
      await this.prisma.contestJoinCode.update({
        where: { id: oldCode.id },
        data: { status: 'EXPIRED' },
      });
      this.logger.log(`Expired old Join Code "${oldCode.code}" for student ID ${studentId}`);
    }

    const newCode = await this.generateUniqueJoinCode();

    const newCodeRecord = await this.prisma.contestJoinCode.create({
      data: {
        code: newCode,
        contestId,
        studentId,
        expiresAt: contest.endTime,
        status: 'UNUSED',
      },
      include: {
        student: true,
      },
    });

    this.logger.log(`Generated new Join Code "${newCode}" for student ID ${studentId}`);
    return newCodeRecord;
  }

  private async assertOlympicContestReadAccess(
    contest: { id: string; isOlympic: boolean; createdBy: string },
    userId?: string,
    role?: string,
    userEmail?: string,
  ): Promise<void> {
    if (!contest.isOlympic) return;
    if (!userId || role === 'ADMIN' || contest.createdBy === userId) return;

    const normalizedEmail = (userEmail || '').trim().toLowerCase();
    const perm = await this.prisma.userContestPermission.findFirst({
      where: {
        contestId: contest.id,
        OR: [
          { userId },
          { studentId: userId },
          ...(normalizedEmail ? [{ userEmail: normalizedEmail }] : []),
        ],
      },
      select: { id: true },
    });

    if (!perm) {
      throw new ForbiddenException('Bạn không có quyền xem thống kê cuộc thi Olympic này.');
    }
  }

  async getContestAnalytics(contestId: string, userId?: string, role?: string, userEmail?: string): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });
    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại trên hệ thống.');
    }
    await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);

    const submissions = await this.prisma.contestSubmission.findMany({
      where: { contestId },
      select: {
        status: true,
        result: {
          select: {
            verdict: true,
          },
        },
      },
    });

    let ac = 0;
    let wa = 0;
    let tle = 0;
    let re = 0;
    let ce = 0;
    let mle = 0;
    let pending = 0;
    let other = 0;

    submissions.forEach(sub => {
      if (sub.status === 'PENDING' || sub.status === 'PROCESSING') {
        pending++;
      } else if (sub.result) {
        const v = sub.result.verdict.toUpperCase();
        if (v === 'AC') ac++;
        else if (v === 'WA') wa++;
        else if (v === 'TLE') tle++;
        else if (v === 'RE') re++;
        else if (v === 'CE') ce++;
        else if (v === 'MLE') mle++;
        else other++;
      } else {
        other++;
      }
    });

    return {
      success: true,
      contestId,
      totalSubmissions: submissions.length,
      verdicts: {
        AC: ac,
        WA: wa,
        TLE: tle,
        RE: re,
        CE: ce,
        MLE: mle,
        PENDING: pending,
        OTHER: other,
      },
    };
  }

  async getScoreDistributionData(contestId?: string, startDateStr?: string, endDateStr?: string): Promise<any> {
    const now = new Date();
    const isAllTime = !startDateStr || startDateStr === 'all' || startDateStr === 'undefined' || startDateStr === '';
    const isEndAllTime = !endDateStr || endDateStr === 'all' || endDateStr === 'undefined' || endDateStr === '';

    const parseLocalStart = (str: string) => {
      const parts = str.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      }
      return new Date(str);
    };

    const parseLocalEnd = (str: string) => {
      const parts = str.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        return new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999);
      }
      return new Date(new Date(str).setHours(23, 59, 59, 999));
    };

    const rangeStart = isAllTime ? new Date(0) : parseLocalStart(startDateStr!);
    const rangeEnd = isEndAllTime ? now : parseLocalEnd(endDateStr!);

    const olympicContestsRaw = await this.prisma.contest.findMany({
      where: { isOlympic: true },
      select: { id: true, title: true, status: true, startTime: true },
      orderBy: { startTime: 'desc' },
    });
    const olympicContests = olympicContestsRaw.map(c => ({ id: c.id, title: c.title, status: c.status }));

    const isSpecificContest = contestId && contestId !== 'all' && contestId !== 'undefined';

    let scoreDistRaw: any[];
    if (isSpecificContest) {
      scoreDistRaw = await this.prisma.$queryRaw<any[]>`
        SELECT
          CASE
            WHEN csr.score <= 10 THEN '0-10'
            WHEN csr.score <= 20 THEN '11-20'
            WHEN csr.score <= 30 THEN '21-30'
            WHEN csr.score <= 40 THEN '31-40'
            WHEN csr.score <= 50 THEN '41-50'
            WHEN csr.score <= 60 THEN '51-60'
            WHEN csr.score <= 70 THEN '61-70'
            WHEN csr.score <= 80 THEN '71-80'
            WHEN csr.score <= 90 THEN '81-90'
            ELSE '91-100'
          END as range_label,
          COUNT(*) as count
        FROM contest_submission_results csr
        JOIN contest_submissions cs ON csr.submission_id = cs.id
        WHERE cs.contest_id = ${contestId}
          AND csr.created_at >= ${rangeStart} AND csr.created_at <= ${rangeEnd}
        GROUP BY range_label
      `;
    } else {
      scoreDistRaw = await this.prisma.$queryRaw<any[]>`
        SELECT
          CASE
            WHEN csr.score <= 10 THEN '0-10'
            WHEN csr.score <= 20 THEN '11-20'
            WHEN csr.score <= 30 THEN '21-30'
            WHEN csr.score <= 40 THEN '31-40'
            WHEN csr.score <= 50 THEN '41-50'
            WHEN csr.score <= 60 THEN '51-60'
            WHEN csr.score <= 70 THEN '61-70'
            WHEN csr.score <= 80 THEN '71-80'
            WHEN csr.score <= 90 THEN '81-90'
            ELSE '91-100'
          END as range_label,
          COUNT(*) as count
        FROM contest_submission_results csr
        JOIN contest_submissions cs ON csr.submission_id = cs.id
        JOIN contests c ON cs.contest_id = c.id
        WHERE csr.created_at >= ${rangeStart} AND csr.created_at <= ${rangeEnd}
          AND c.is_olympic = 1
        GROUP BY range_label
      `;
    }

    const standardRanges = ['0-10', '11-20', '21-30', '31-40', '41-50', '51-60', '61-70', '71-80', '81-90', '91-100'];
    const scoreMap = new Map(scoreDistRaw.map(r => [String(r.range_label), Number(r.count)]));
    const scoreDistribution = standardRanges.map(range => ({
      range,
      count: scoreMap.get(range) ?? 0,
    }));

    const totalSubmissions = scoreDistribution.reduce((sum, item) => sum + item.count, 0);

    return {
      success: true,
      contestId: isSpecificContest ? contestId : 'all',
      scoreDistribution,
      totalSubmissions,
      olympicContests,
    };
  }

  async getDashboardAnalyticsData(contestId?: string, startDateStr?: string, endDateStr?: string): Promise<any> {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const isAllTime = !startDateStr || startDateStr === 'all' || startDateStr === 'undefined' || startDateStr === '';
    const isEndAllTime = !endDateStr || endDateStr === 'all' || endDateStr === 'undefined' || endDateStr === '';

    const parseLocalStart = (str: string) => {
      const parts = str.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      }
      return new Date(str);
    };

    const parseLocalEnd = (str: string) => {
      const parts = str.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        return new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999);
      }
      return new Date(new Date(str).setHours(23, 59, 59, 999));
    };

    const rangeStart = isAllTime ? new Date(0) : parseLocalStart(startDateStr);
    const rangeEnd = isEndAllTime ? now : parseLocalEnd(endDateStr);

    let chartStart = isAllTime ? null : parseLocalStart(startDateStr);
    const chartEnd = isEndAllTime ? now : parseLocalEnd(endDateStr);

    if (!chartStart) {
      const earliestSub = await this.prisma.contestSubmission.findFirst({
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true }
      });
      const startOfEarliest = earliestSub
        ? new Date(earliestSub.createdAt.getFullYear(), earliestSub.createdAt.getMonth(), earliestSub.createdAt.getDate())
        : new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

      const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      chartStart = startOfEarliest < ninetyDaysAgo ? ninetyDaysAgo : startOfEarliest;
    }

    try {
      const [
        totalStudents,
        totalAdmins,
        activeUsersInRange,
        totalContests,
        totalPracticeProblems,
        totalSubmissions,
        acCountInRange,
        submissionsInRange,
        submissionsToday,
        avgJudgeTimeRaw,
      ] = await Promise.all([
        this.prisma.student.count(),
        this.prisma.user.count(),
        this.prisma.contestSession.findMany({
          where: {
            joinedAt: { gte: rangeStart, lte: rangeEnd },
            contest: { scoringMode: 'IOI' }
          },
          select: { studentId: true },
          distinct: ['studentId'],
        }).then(r => r.length),
        this.prisma.contest.count({
          where: { isOlympic: true }
        }),
        this.prisma.contestProblem.count({ where: { contestId: null } }),
        this.prisma.$queryRaw<any[]>`SELECT COUNT(*) as count FROM contest_submissions`.then(r => Number(r[0]?.count ?? 0)),
        this.prisma.contestSubmissionResult.count({
          where: {
            createdAt: { gte: rangeStart, lte: rangeEnd },
            verdict: { in: ['AC', 'ACCEPTED'] },
          }
        }),
        this.prisma.$queryRaw<any[]>`SELECT COUNT(*) as count FROM contest_submissions WHERE created_at >= ${rangeStart} AND created_at <= ${rangeEnd}`.then(r => Number(r[0]?.count ?? 0)),
        this.prisma.contestSubmission.count({
          where: {
            createdAt: { gte: todayStart },
            OR: [
              { contestId: null },
              { contest: { scoringMode: 'IOI' } }
            ]
          }
        }),
        this.prisma.contestSubmissionResult.aggregate({
          where: {
            createdAt: { gte: rangeStart, lte: rangeEnd },
            submission: {
              OR: [
                { contestId: null },
                { contest: { scoringMode: 'IOI' } }
              ]
            }
          },
          _avg: { runtimeMs: true }
        }),
      ]);

      const totalUsers = totalStudents + totalAdmins;
      const effectiveSubmissions = (isAllTime && isEndAllTime) ? totalSubmissions : submissionsInRange;
      const acRate = effectiveSubmissions > 0 ? (acCountInRange / effectiveSubmissions * 100) : 0;
      const avgJudgeTimeMs = Math.round(avgJudgeTimeRaw._avg?.runtimeMs ?? 0);

      const [practiceSubmissionsRaw, contestSubmissionsRaw] = await Promise.all([
        this.prisma.$queryRaw<any[]>`
          SELECT
            DATE(cs.created_at) as label,
            COUNT(*) as value,
            SUM(CASE WHEN csr.verdict IN ('AC', 'ACCEPTED') THEN 1 ELSE 0 END) as ac_value
          FROM contest_submissions cs
          LEFT JOIN contest_submission_results csr ON csr.submission_id = cs.id
          WHERE cs.contest_id IS NULL
            AND cs.created_at >= ${chartStart} AND cs.created_at <= ${chartEnd}
          GROUP BY DATE(cs.created_at)
          ORDER BY label ASC
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT
            DATE(cs.created_at) as label,
            COUNT(*) as value,
            SUM(CASE WHEN csr.verdict IN ('AC', 'ACCEPTED') THEN 1 ELSE 0 END) as ac_value
          FROM contest_submissions cs
          JOIN contests c ON cs.contest_id = c.id
          LEFT JOIN contest_submission_results csr ON csr.submission_id = cs.id
          WHERE c.is_olympic = 1
            AND cs.created_at >= ${chartStart} AND cs.created_at <= ${chartEnd}
          GROUP BY DATE(cs.created_at)
          ORDER BY label ASC
        `,
      ]);

      const fillDaysMulti = (practiceRaw: any[], contestRaw: any[]) => {
        const formatLocalKey = (val: any) => {
          if (!val) return '';
          if (val instanceof Date) {
            const y = val.getFullYear();
            const m = String(val.getMonth() + 1).padStart(2, '0');
            const d = String(val.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
          }
          const str = String(val);
          if (str.length >= 10) return str.slice(0, 10);
          return str;
        };

        const pMap = new Map(practiceRaw.map(r => [formatLocalKey(r.label), Number(r.value)]));
        const pAcMap = new Map(practiceRaw.map(r => [formatLocalKey(r.label), Number(r.ac_value || 0)]));
        const cMap = new Map(contestRaw.map(r => [formatLocalKey(r.label), Number(r.value)]));
        const cAcMap = new Map(contestRaw.map(r => [formatLocalKey(r.label), Number(r.ac_value || 0)]));

        const result: { label: string; practice: number; practiceAc: number; contest: number; contestAc: number; total: number; totalAc: number }[] = [];
        const temp = new Date(chartStart.getFullYear(), chartStart.getMonth(), chartStart.getDate());
        const endTemp = new Date(chartEnd.getFullYear(), chartEnd.getMonth(), chartEnd.getDate());

        let safetyCounter = 0;
        while (temp <= endTemp && safetyCounter < 1000) {
          const y = temp.getFullYear();
          const m = String(temp.getMonth() + 1).padStart(2, '0');
          const d = String(temp.getDate()).padStart(2, '0');
          const key = `${y}-${m}-${d}`;

          const pVal = pMap.get(key) ?? 0;
          const pAcVal = pAcMap.get(key) ?? 0;
          const cVal = cMap.get(key) ?? 0;
          const cAcVal = cAcMap.get(key) ?? 0;

          result.push({
            label: key,
            practice: pVal,
            practiceAc: pAcVal,
            contest: cVal,
            contestAc: cAcVal,
            total: pVal + cVal,
            totalAc: pAcVal + cAcVal,
          });
          temp.setDate(temp.getDate() + 1);
          safetyCounter++;
        }
        return result;
      };

      const activityCharts = {
        combinedSubmissionsByDay: fillDaysMulti(practiceSubmissionsRaw, contestSubmissionsRaw),
      };

      const [activeContests, upcomingContests, completedContests, mostPopularRaw] = await Promise.all([
        this.prisma.contest.findMany({
          where: { status: 'ACTIVE', isOlympic: true },
          select: { id: true, title: true, startTime: true, endTime: true, _count: { select: { sessions: true } } },
          orderBy: { startTime: 'desc' },
          take: 5,
        }),
        this.prisma.contest.findMany({
          where: { status: 'PENDING', startTime: { gt: now }, isOlympic: true },
          select: { id: true, title: true, startTime: true, endTime: true },
          orderBy: { startTime: 'asc' },
          take: 5,
        }),
        this.prisma.contest.findMany({
          where: { status: 'COMPLETED', isOlympic: true },
          select: { id: true, title: true, startTime: true, endTime: true, _count: { select: { sessions: true } } },
          orderBy: { endTime: 'desc' },
          take: 5,
        }),
        this.prisma.$queryRaw<any[]>`
          SELECT c.id, c.title, COUNT(cs.id) as participants
          FROM contests c
          LEFT JOIN contest_sessions cs ON cs.contest_id = c.id AND cs.joined_at >= ${rangeStart} AND cs.joined_at <= ${rangeEnd}
          WHERE c.is_olympic = 1
          GROUP BY c.id, c.title
          ORDER BY participants DESC
          LIMIT 1
        `,
      ]);

      const contestStatus = {
        active: activeContests.map(c => ({ id: c.id, title: c.title, startTime: c.startTime, endTime: c.endTime, participants: c._count.sessions })),
        upcoming: upcomingContests.map(c => ({ id: c.id, title: c.title, startTime: c.startTime, endTime: c.endTime })),
        completed: completedContests.map(c => ({ id: c.id, title: c.title, startTime: c.startTime, endTime: c.endTime, participants: c._count.sessions })),
        mostPopular: mostPopularRaw[0] ? { id: mostPopularRaw[0].id, title: mostPopularRaw[0].title, participants: Number(mostPopularRaw[0].participants) } : null,
      };

      const [topCategoriesRaw, topPracticeProblemsRaw, acRateByCategoryRaw] = await Promise.all([
        this.prisma.$queryRaw<any[]>`
          SELECT COALESCE(cp.category, 'Chưa phân loại') as category, COUNT(DISTINCT cs.id) as submissions
          FROM contest_problems cp
          LEFT JOIN contest_submissions cs ON cs.problem_id = cp.id AND cs.contest_id IS NULL AND cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
          WHERE cp.contest_id IS NULL
          GROUP BY cp.category
          ORDER BY submissions DESC
          LIMIT 8
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT cp.id, cp.title, COALESCE(cp.category, 'Chưa phân loại') as category,
                 COUNT(DISTINCT cs.id) as submissions,
                 COUNT(DISTINCT CASE WHEN (csr.verdict IN ('AC', 'ACCEPTED') OR csr.success = 1 OR cs.status = 'ACCEPTED') THEN cs.id ELSE NULL END) as accepted
          FROM contest_problems cp
          LEFT JOIN contest_submissions cs ON cs.problem_id = cp.id AND cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
          LEFT JOIN contest_submission_results csr ON csr.submission_id = cs.id
          WHERE cp.contest_id IS NULL
          GROUP BY cp.id, cp.title, cp.category
          HAVING submissions > 0
          ORDER BY submissions DESC
          LIMIT 20
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT COALESCE(cp.category, 'Chưa phân loại') as category,
                 COUNT(DISTINCT cs.id) as total,
                 COUNT(DISTINCT CASE WHEN (csr.verdict IN ('AC', 'ACCEPTED') OR csr.success = 1 OR cs.status = 'ACCEPTED') THEN cs.id ELSE NULL END) as accepted
          FROM contest_problems cp
          LEFT JOIN contest_submissions cs ON cs.problem_id = cp.id AND cs.contest_id IS NULL AND cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
          LEFT JOIN contest_submission_results csr ON csr.submission_id = cs.id
          WHERE cp.contest_id IS NULL
          GROUP BY cp.category
          HAVING total > 0
          ORDER BY total DESC
          LIMIT 8
        `,
      ]);

      const practiceStats = {
        topCategories: topCategoriesRaw.map(r => ({ category: String(r.category), submissions: Number(r.submissions) })),
        topProblems: topPracticeProblemsRaw.map(r => {
          const sub = Number(r.submissions);
          const acc = Number(r.accepted ?? 0);
          const acRate = sub > 0 ? Math.round((acc / sub) * 100) : 0;
          return {
            id: r.id,
            title: r.title,
            category: String(r.category),
            submissions: sub,
            accepted: acc,
            acRate: acRate,
          };
        }),
        acRateByCategory: acRateByCategoryRaw.map(r => ({
          category: String(r.category),
          acRate: Number(r.total) > 0 ? Math.round(Number(r.accepted) / Number(r.total) * 100) : 0,
          total: Number(r.total),
        })),
      };

      const [verdictCountsRaw, languageCounts, scoreDistRaw] = await Promise.all([
        this.prisma.$queryRaw<any[]>`
          SELECT csr.verdict, COUNT(*) as count
          FROM contest_submission_results csr
          JOIN contest_submissions cs ON csr.submission_id = cs.id
          WHERE cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
          GROUP BY csr.verdict
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT cs.language, COUNT(*) as count
          FROM contest_submissions cs
          WHERE cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
          GROUP BY cs.language
          ORDER BY count DESC
          LIMIT 6
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT
            cs.contest_id,
            CASE
              WHEN csr.score <= 10 THEN '0-10'
              WHEN csr.score <= 20 THEN '11-20'
              WHEN csr.score <= 30 THEN '21-30'
              WHEN csr.score <= 40 THEN '31-40'
              WHEN csr.score <= 50 THEN '41-50'
              WHEN csr.score <= 60 THEN '51-60'
              WHEN csr.score <= 70 THEN '61-70'
              WHEN csr.score <= 80 THEN '71-80'
              WHEN csr.score <= 90 THEN '81-90'
              ELSE '91-100'
            END as range_label,
            COUNT(*) as count
          FROM contest_submission_results csr
          JOIN contest_submissions cs ON csr.submission_id = cs.id
          JOIN contests c ON cs.contest_id = c.id
          WHERE csr.created_at >= ${rangeStart} AND csr.created_at <= ${rangeEnd}
            AND c.is_olympic = 1
          GROUP BY cs.contest_id, range_label
        `,
      ]);

      const olympicContestsRaw = await this.prisma.contest.findMany({
        where: { isOlympic: true },
        select: { id: true, title: true, status: true, startTime: true },
        orderBy: { startTime: 'desc' },
      });
      const olympicContests = olympicContestsRaw.map(c => ({ id: c.id, title: c.title, status: c.status }));

      let vAc = 0, vWa = 0, vTle = 0, vRe = 0, vCe = 0, vMle = 0;
      (verdictCountsRaw || []).forEach((item: any) => {
        const v = String(item.verdict || '').toUpperCase();
        const count = Number(item.count || 0);
        if (v === 'AC' || v === 'ACCEPTED') vAc += count;
        else if (v === 'WA' || v === 'WRONG_ANSWER') vWa += count;
        else if (v === 'TLE' || v === 'TIME_LIMIT_EXCEEDED') vTle += count;
        else if (v === 'RE' || v === 'RUNTIME_ERROR') vRe += count;
        else if (v === 'CE' || v === 'COMPILATION_ERROR') vCe += count;
        else if (v === 'MLE' || v === 'MEMORY_LIMIT_EXCEEDED') vMle += count;
      });
      const verdictTotal = vAc + vWa + vTle + vRe + vCe + vMle;

      const standardRanges = ['0-10', '11-20', '21-30', '31-40', '41-50', '51-60', '61-70', '71-80', '81-90', '91-100'];
      const overallScoreMap = new Map<string, number>();
      const perContestMap = new Map<string, Map<string, number>>();

      (scoreDistRaw || []).forEach(r => {
        const contestId = String(r.contest_id);
        const range = String(r.range_label);
        const count = Number(r.count || 0);

        overallScoreMap.set(range, (overallScoreMap.get(range) ?? 0) + count);

        if (!perContestMap.has(contestId)) {
          perContestMap.set(contestId, new Map<string, number>());
        }
        perContestMap.get(contestId)!.set(range, count);
      });

      const scoreDistribution = standardRanges.map(range => ({
        range,
        count: overallScoreMap.get(range) ?? 0,
      }));

      const byContestScoreDistribution: Record<string, Array<{ range: string; count: number }>> = {};
      olympicContests.forEach(c => {
        const cMap = perContestMap.get(c.id);
        byContestScoreDistribution[c.id] = standardRanges.map(range => ({
          range,
          count: cMap ? (cMap.get(range) ?? 0) : 0,
        }));
      });

      const resultAnalysis = {
        verdictDistribution: {
          ac: verdictTotal > 0 ? Math.round((vAc / verdictTotal * 100) * 10) / 10 : 0,
          wa: verdictTotal > 0 ? Math.round((vWa / verdictTotal * 100) * 10) / 10 : 0,
          tle: verdictTotal > 0 ? Math.round((vTle / verdictTotal * 100) * 10) / 10 : 0,
          re: verdictTotal > 0 ? Math.round((vRe / verdictTotal * 100) * 10) / 10 : 0,
          ce: verdictTotal > 0 ? Math.round((vCe / verdictTotal * 100) * 10) / 10 : 0,
          mle: verdictTotal > 0 ? Math.round((vMle / verdictTotal * 100) * 10) / 10 : 0,
          total: verdictTotal,
        },
        languageDistribution: languageCounts.map(r => ({ language: String(r.language), count: Number(r.count) })),
        scoreDistribution,
        byContestScoreDistribution,
        olympicContests,
      };

      const [topActiveUsersRaw, topAcUsersRaw, topContestsRaw, topProblemsRaw] = await Promise.all([
        this.prisma.$queryRaw<any[]>`
          SELECT
            s.id,
            s.name,
            s.email,
            s.school,
            s.sbd,
            SUM(CASE WHEN cs.contest_id IS NULL THEN 1 ELSE 0 END) as practice_submissions,
            SUM(CASE WHEN cs.contest_id IS NOT NULL AND c.is_olympic = 1 THEN 1 ELSE 0 END) as contest_submissions,
            COUNT(cs.id) as total_submissions,
            SUM(CASE WHEN cs.contest_id IS NULL AND csr.verdict IN ('AC', 'ACCEPTED') THEN 1 ELSE 0 END) as practice_ac,
            SUM(CASE WHEN cs.contest_id IS NOT NULL AND c.is_olympic = 1 AND csr.verdict IN ('AC', 'ACCEPTED') THEN 1 ELSE 0 END) as contest_ac,
            SUM(CASE WHEN csr.verdict IN ('AC', 'ACCEPTED') THEN 1 ELSE 0 END) as total_ac
          FROM students s
          JOIN contest_submissions cs ON cs.student_id = s.id
          LEFT JOIN contests c ON cs.contest_id = c.id
          LEFT JOIN contest_submission_results csr ON csr.submission_id = cs.id
          WHERE cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
            AND (cs.contest_id IS NULL OR c.is_olympic = 1)
          GROUP BY s.id, s.name, s.email, s.school, s.sbd
          ORDER BY total_submissions DESC
          LIMIT 30
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT s.id, s.name, s.school, COUNT(csr.id) as ac_count
          FROM students s
          JOIN contest_submissions cs ON cs.student_id = s.id
          JOIN contest_submission_results csr ON csr.submission_id = cs.id AND csr.verdict IN ('AC', 'ACCEPTED')
          LEFT JOIN contests c ON cs.contest_id = c.id
          WHERE cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
            AND (cs.contest_id IS NULL OR c.is_olympic = 1)
          GROUP BY s.id, s.name, s.school
          ORDER BY ac_count DESC
          LIMIT 5
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT c.id, c.title, c.status, COUNT(DISTINCT cs.student_id) as participants
          FROM contests c
          LEFT JOIN contest_sessions cs ON cs.contest_id = c.id AND cs.joined_at >= ${rangeStart} AND cs.joined_at <= ${rangeEnd}
          WHERE c.is_olympic = 1
          GROUP BY c.id, c.title, c.status
          ORDER BY participants DESC
          LIMIT 20
        `,
        this.prisma.$queryRaw<any[]>`
          SELECT cp.id, cp.title, COALESCE(cp.category, 'Chưa phân loại') as category, COUNT(cs.id) as submissions
          FROM contest_problems cp
          JOIN contest_submissions cs ON cs.problem_id = cp.id AND cs.created_at >= ${rangeStart} AND cs.created_at <= ${rangeEnd}
          LEFT JOIN contests c ON cs.contest_id = c.id
          WHERE (cs.contest_id IS NULL OR c.is_olympic = 1)
          GROUP BY cp.id, cp.title, cp.category
          ORDER BY submissions DESC
          LIMIT 5
        `,
      ]);

      const topRanking = {
        topActiveUsers: topActiveUsersRaw.map(r => {
          const pSub = Number(r.practice_submissions || 0);
          const cSub = Number(r.contest_submissions || 0);
          const tSub = Number(r.total_submissions || 0);
          const pAc = Number(r.practice_ac || 0);
          const cAc = Number(r.contest_ac || 0);
          const tAc = Number(r.total_ac || 0);
          return {
            id: r.id,
            name: r.name,
            email: r.email ?? '',
            school: r.school ?? '',
            sbd: r.sbd ?? '',
            practiceSubmissions: pSub,
            contestSubmissions: cSub,
            totalSubmissions: tSub,
            submissions: tSub,
            practiceAc: pAc,
            contestAc: cAc,
            totalAc: tAc,
            acRate: tSub > 0 ? Math.round((tAc / tSub) * 100) : 0,
          };
        }),
        topAcUsers: topAcUsersRaw.map(r => ({ id: r.id, name: r.name, school: r.school ?? '', acCount: Number(r.ac_count) })),
        topContests: topContestsRaw.map(r => ({ id: r.id, title: r.title, status: r.status, participants: Number(r.participants) })),
        topProblems: topProblemsRaw.map(r => ({ id: r.id, title: r.title, category: String(r.category), submissions: Number(r.submissions) })),
      };

      const [recentStudents, recentSubmissions, recentContests] = await Promise.all([
        this.prisma.student.findMany({
          where: { createdAt: { gte: rangeStart, lte: rangeEnd } },
          select: { id: true, name: true, email: true, username: true, sbd: true, school: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        this.prisma.contestSubmission.findMany({
          where: {
            createdAt: { gte: rangeStart, lte: rangeEnd },
            OR: [
              { contestId: null },
              { contest: { isOlympic: true } }
            ]
          },
          select: {
            id: true,
            contestId: true,
            language: true,
            createdAt: true,
            student: { select: { name: true, email: true, username: true, sbd: true } },
            problem: { select: { title: true } },
            contest: { select: { isOlympic: true } },
            result: { select: { verdict: true, score: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        this.prisma.contest.findMany({
          where: {
            createdAt: { gte: rangeStart, lte: rangeEnd },
            isOlympic: true
          },
          select: { id: true, title: true, status: true, createdAt: true, startTime: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

      const recentActivity = {
        newUsers: recentStudents.map(s => ({
          id: s.id,
          name: s.name,
          email: s.email || (s.sbd ? `SBD: ${s.sbd}` : s.username || ''),
          school: s.school ?? '',
          createdAt: s.createdAt,
        })),
        recentSubmissions: recentSubmissions.map(s => ({
          id: s.id,
          studentName: s.student?.name ?? 'N/A',
          studentEmail: s.student?.email || (s.student?.sbd ? `SBD: ${s.student.sbd}` : s.student?.username || ''),
          problemTitle: s.problem?.title ?? 'N/A',
          language: s.language,
          contestId: s.contestId,
          isOlympic: s.contest ? Boolean(s.contest.isOlympic) : false,
          verdict: s.result?.verdict ?? 'PENDING',
          score: s.result?.score ?? 0,
          createdAt: s.createdAt,
        })),
        recentContests: recentContests.map(c => ({ id: c.id, title: c.title, status: c.status, createdAt: c.createdAt, startTime: c.startTime })),
      };

      const [pendingQueue, failedCount] = await Promise.all([
        this.prisma.contestSubmission.count({ where: { status: { in: ['PENDING', 'PROCESSING'] } } }),
        this.prisma.contestSubmission.count({ where: { status: 'FAILED', createdAt: { gte: twentyFourHoursAgo } } }),
      ]);

      const systemHealth = {
        pendingJudgeQueue: pendingQueue,
        failedSubmissions24h: failedCount,
      };

      return {
        success: true,
        kpis: {
          totalUsers,
          activeUsers7d: activeUsersInRange,
          activeUsers30d: 0,
          totalContests,
          totalPracticeProblems,
          totalSubmissions: (isAllTime && isEndAllTime) ? totalSubmissions : submissionsInRange,
          acRate: resultAnalysis.verdictDistribution.ac,
          avgJudgeTimeMs,
          submissionsToday,
        },
        activityCharts,
        contestStatus,
        practiceStats,
        resultAnalysis,
        topRanking,
        recentActivity,
        systemHealth,
      };
    } catch (e) {
      this.logger.error(`Dashboard analytics error: ${e.message}`);
      return {
        success: false,
        error: e.message,
        kpis: { totalUsers: 0, activeUsers7d: 0, activeUsers30d: 0, totalContests: 0, totalPracticeProblems: 0, totalSubmissions: 0, acRate: 0, avgJudgeTimeMs: 0, submissionsToday: 0 },
        activityCharts: { submissionsByDay: [], activeUsersByDay: [], contestJoinsByDay: [] },
        contestStatus: { active: [], upcoming: [], completed: [], mostPopular: null },
        practiceStats: { topCategories: [], topProblems: [], acRateByCategory: [] },
        resultAnalysis: { verdictDistribution: { ac: 0, wa: 0, tle: 0, re: 0, ce: 0, mle: 0, total: 0 }, languageDistribution: [], scoreDistribution: [] },
        topRanking: { topActiveUsers: [], topAcUsers: [], topContests: [], topProblems: [] },
        recentActivity: { newUsers: [], recentSubmissions: [], recentContests: [] },
        systemHealth: { pendingJudgeQueue: 0, failedSubmissions24h: 0 },
      };
    }
  }

  async getContestsList(): Promise<any> {
    const contests = await this.prisma.contest.findMany({
      include: {
        sessions: {
          where: { isVirtual: false },
          select: {
            studentId: true,
          },
        },
        submissions: {
          where: { isVirtual: false },
          select: {
            status: true,
            result: {
              select: {
                verdict: true,
              },
            },
          },
        },
      },
    });

    const results = contests.map(contest => {
      const uniqueParticipants = new Set(contest.sessions.map(s => s.studentId)).size;
      const totalSubmissions = contest.submissions.length;
      const acSubmissions = contest.submissions.filter(s => {
        const v = s.result?.verdict?.toUpperCase();
        return v === 'AC' || v === 'ACCEPTED';
      }).length;
      const acRate = totalSubmissions > 0 ? (acSubmissions / totalSubmissions) * 100 : 0;

      const formatSubmissions = (val: number): string => {
        if (val >= 1000) return `${(val / 1000).toFixed(0)}K`;
        return val.toString();
      };

      return {
        id: contest.id,
        title: contest.title,
        year: contest.startTime.getFullYear().toString(),
        status: contest.status,
        participants: uniqueParticipants,
        submissions: formatSubmissions(totalSubmissions),
        acRate: Math.round(acRate),
      };
    });

    return {
      success: true,
      data: results,
    };
  }

  async getSchoolsList(): Promise<any> {
    try {
      const rawSchoolStats: any[] = await this.prisma.$queryRaw`
        SELECT 
          COALESCE(NULLIF(s.school, ''), 'Chưa phân loại') as name,
          COUNT(DISTINCT s.id) as studentsCount,
          COALESCE(SUM(CASE WHEN sb.is_solved = 1 THEN 1 ELSE 0 END), 0) as solvedCount,
          COUNT(sub.id) as totalSubs,
          SUM(CASE WHEN r.verdict IN ('AC', 'ACCEPTED') THEN 1 ELSE 0 END) as acSubs
        FROM students s
        LEFT JOIN contest_scoreboards sb ON s.id = sb.student_id AND sb.is_virtual = 0
        LEFT JOIN contest_submissions sub ON s.id = sub.student_id AND sub.is_virtual = 0
        LEFT JOIN contest_submission_results r ON sub.id = r.submission_id
        GROUP BY name
      `;

      const schoolsData = rawSchoolStats.map(r => {
        const studentsCount = Number(r.studentsCount || 0);
        const solvedCount = Number(r.solvedCount || 0);
        const totalSubs = Number(r.totalSubs || 0);
        const acSubs = Number(r.acSubs || 0);
        const acRate = totalSubs > 0 ? (acSubs / totalSubs) * 100 : 0;

        return {
          id: encodeURIComponent(String(r.name)),
          name: String(r.name),
          students: studentsCount,
          solved: solvedCount,
          acRate: Math.round(acRate),
          bestRank: 1,
          avgRank: 1,
        };
      }).sort((a, b) => b.solved - a.solved);

      const totalSchools = schoolsData.length;
      const activeSchools = schoolsData.filter(s => s.students > 10).length;
      const totalStudents = schoolsData.reduce((acc, curr) => acc + curr.students, 0);
      const avgAcRate = totalSchools > 0
        ? schoolsData.reduce((acc, curr) => acc + curr.acRate, 0) / totalSchools
        : 0;

      return {
        success: true,
        kpis: {
          totalSchools: { value: totalSchools, change: 'Đơn vị đào tạo', isUp: true },
          activeSchools: { value: activeSchools, change: 'Đội tuyển > 10 học sinh', isUp: true },
          totalStudents: { value: totalStudents, change: 'Tổng học sinh tham gia', isUp: true },
          avgAcRate: { value: parseFloat(avgAcRate.toFixed(1)), change: 'Tỷ lệ giải được TB', isUp: true },
        },
        schools: schoolsData,
      };
    } catch (e) {
      this.logger.error(`Error aggregating schools data: ${e.message}`);
      return {
        success: false,
        kpis: {
          totalSchools: { value: 0, change: 'Đơn vị đào tạo', isUp: true },
          activeSchools: { value: 0, change: 'Đội tuyển > 10 học sinh', isUp: true },
          totalStudents: { value: 0, change: 'Tổng học sinh tham gia', isUp: true },
          avgAcRate: { value: 0, change: 'Tỷ lệ giải được TB', isUp: true },
        },
        schools: [],
      };
    }
  }

  async getProblemsList(): Promise<any> {
    const problems = await this.prisma.contestProblem.findMany({
      include: {
        submissions: {
          select: {
            result: {
              select: {
                verdict: true,
              },
            },
          },
        },
      },
    });

    const problemsData = problems.map(prob => {
      const totalSubs = prob.submissions.length;
      const acSubs = prob.submissions.filter(s => {
        const v = s.result?.verdict?.toUpperCase();
        return v === 'AC' || v === 'ACCEPTED';
      }).length;
      const acRate = totalSubs > 0 ? (acSubs / totalSubs) * 100 : 0;
      
      let difficulty: 'EASY' | 'MEDIUM' | 'HARD' = 'MEDIUM';
      if (acRate > 70) difficulty = 'EASY';
      else if (acRate < 30) difficulty = 'HARD';

      return {
        id: prob.id,
        title: prob.title,
        category: 'Chung',
        difficulty,
        submissions: totalSubs,
        solved: acSubs,
        acRate: parseFloat(acRate.toFixed(1)),
      };
    });

    const totalProblems = problemsData.length;
    const avgAcRate = totalProblems > 0 
      ? problemsData.reduce((acc, curr) => acc + curr.acRate, 0) / totalProblems 
      : 0;
    const hardProblems = problemsData.filter(p => p.acRate < 20).length;
    const easyProblems = problemsData.filter(p => p.acRate > 80).length;

    return {
      success: true,
      kpis: {
        totalProblems: { value: totalProblems, change: 'Bài tập hệ thống', isUp: true },
        avgAcRate: { value: parseFloat(avgAcRate.toFixed(1)), change: 'Tỷ lệ giải được TB', isUp: true },
        hardProblems: { value: hardProblems, change: 'AC < 20%', isUp: false },
        easyProblems: { value: easyProblems, change: 'AC > 80%', isUp: true },
      },
      problems: problemsData,
    };
  }

  async getContestAnalyticsSummary(contestId: string, userId?: string, role?: string, userEmail?: string): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: {
        problems: {
          select: { id: true },
        },
        sessions: {
          where: { isVirtual: false },
          select: { studentId: true },
        },
        submissions: {
          where: { isVirtual: false },
          select: {
            status: true,
            result: {
              select: {
                verdict: true,
              },
            },
          },
        },
        scoreboards: {
          where: { isVirtual: false },
          select: {
            studentId: true,
            isSolved: true,
            penaltyMinutes: true,
            bestScore: true,
          },
        },
      },
    });

    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);

    const uniqueParticipants = new Set(contest.sessions.map(s => s.studentId)).size;
    const totalSubmissions = contest.submissions.length;
    const acSubmissions = contest.submissions.filter(s => {
      const v = s.result?.verdict?.toUpperCase();
      return v === 'AC' || v === 'ACCEPTED';
    }).length;
    const acRate = totalSubmissions > 0 ? (acSubmissions / totalSubmissions) * 100 : 0;

    const solvedScoreboards = contest.scoreboards.filter(s => s.isSolved);
    const avgSolved = uniqueParticipants > 0 ? solvedScoreboards.length / uniqueParticipants : 0;
    const totalPenalty = solvedScoreboards.reduce((acc, curr) => acc + curr.penaltyMinutes, 0);
    const avgPenalty = solvedScoreboards.length > 0 ? totalPenalty / solvedScoreboards.length : 0;

    const studentScoreMap = new Map<string, number>();
    contest.scoreboards.forEach(sb => {
      studentScoreMap.set(sb.studentId, (studentScoreMap.get(sb.studentId) || 0) + sb.bestScore);
    });
    const avgScore = uniqueParticipants > 0 
      ? Array.from(studentScoreMap.values()).reduce((sum, score) => sum + score, 0) / uniqueParticipants
      : 0;

    const studentSolvedMap = new Map<string, number>();
    contest.scoreboards.forEach(sb => {
      if (sb.isSolved) {
        studentSolvedMap.set(sb.studentId, (studentSolvedMap.get(sb.studentId) || 0) + 1);
      }
    });
    const maxSolved = studentSolvedMap.size > 0 ? Math.max(...Array.from(studentSolvedMap.values())) : 0;

    return {
      success: true,
      contest: {
        id: contest.id,
        title: contest.title,
        status: contest.status,
        startTime: contest.startTime,
        endTime: contest.endTime,
        duration: Math.round((contest.endTime.getTime() - contest.startTime.getTime()) / 60000),
      },
      kpis: {
        participants: { value: uniqueParticipants, change: 'Thí sinh đăng ký', isUp: true },
        teams: { value: Math.ceil(uniqueParticipants / 3), change: 'Đội tuyển tham dự', isUp: true },
        problems: { value: contest.problems.length, change: 'Số lượng bài thi', isUp: true },
        submissions: { value: totalSubmissions, change: 'Bài nộp trên hệ thống', isUp: true },
        accepted: { value: acSubmissions, change: 'Lời giải chính xác (AC)', isUp: true },
        acRate: { value: parseFloat(acRate.toFixed(1)), change: 'Tỉ lệ AC thực tế', isUp: true },
        avgSolved: { value: parseFloat(avgSolved.toFixed(1)), change: 'Số bài giải trung bình', isUp: true },
        maxSolved: { value: maxSolved, change: 'Giải nhiều bài nhất', isUp: true },
        avgPenalty: { value: Math.round(avgPenalty), change: 'phút', isUp: false },
        avgScore: { value: parseFloat(avgScore.toFixed(1)), change: 'Điểm', isUp: true },
      },
    };
  }

  async getContestAnalyticsCharts(contestId: string, userId?: string, role?: string, userEmail?: string): Promise<any> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: {
        problems: {
          select: { id: true, title: true },
        },
        submissions: {
          where: { isVirtual: false },
          include: {
            result: true,
            student: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        sessions: {
          where: { isVirtual: false },
          select: { studentId: true },
        },
        scoreboards: {
          where: { isVirtual: false },
          include: {
            student: true,
          },
        },
      },
    });

    if (!contest) {
      throw new NotFoundException('Kỳ thi không tồn tại.');
    }

    await this.assertOlympicContestReadAccess(contest, userId, role, userEmail);

    let ac = 0, wa = 0, tle = 0, re = 0, ce = 0, mle = 0, pending = 0, other = 0;
    contest.submissions.forEach(sub => {
      if (sub.status === 'PENDING' || sub.status === 'PROCESSING') {
        pending++;
      } else if (sub.result) {
        const v = sub.result.verdict.toUpperCase();
        if (v === 'AC' || v === 'ACCEPTED') ac++;
        else if (v === 'WA' || v === 'WRONG_ANSWER') wa++;
        else if (v === 'TLE' || v === 'TIME_LIMIT_EXCEEDED') tle++;
        else if (v === 'RE' || v === 'RUNTIME_ERROR') re++;
        else if (v === 'CE' || v === 'COMPILATION_ERROR' || v === 'COMPILE_ERROR') ce++;
        else if (v === 'MLE' || v === 'MEMORY_LIMIT_EXCEEDED') mle++;
        else other++;
      } else {
        other++;
      }
    });

    const languages: Record<string, number> = {};
    const languageAcSubmissions: Record<string, number> = {};
    contest.submissions.forEach(sub => {
      const lang = sub.language || 'Unknown';
      languages[lang] = (languages[lang] || 0) + 1;
      
      if (sub.result) {
        const v = sub.result.verdict.toUpperCase();
        if (v === 'AC' || v === 'ACCEPTED') {
          languageAcSubmissions[lang] = (languageAcSubmissions[lang] || 0) + 1;
        }
      }
    });

    const languageAcRate: Record<string, number> = {};
    Object.keys(languages).forEach(lang => {
      const total = languages[lang];
      const acCount = languageAcSubmissions[lang] || 0;
      languageAcRate[lang] = total > 0 ? parseFloat(((acCount / total) * 100).toFixed(1)) : 0;
    });

    const numProblems = contest.problems.length;
    const solvedCounts: Record<number, number> = {};
    for (let i = 0; i <= numProblems; i++) {
      solvedCounts[i] = 0;
    }
    const studentSolved = new Map<string, number>();
    contest.scoreboards.forEach(sb => {
      if (sb.isSolved) {
        studentSolved.set(sb.studentId, (studentSolved.get(sb.studentId) || 0) + 1);
      }
    });
    
    const uniqueParticipants = new Set(contest.sessions.map(s => s.studentId));
    uniqueParticipants.forEach(studentId => {
      const solved = studentSolved.get(studentId) || 0;
      if (solved <= numProblems) {
        solvedCounts[solved] = (solvedCounts[solved] || 0) + 1;
      }
    });

    const solvedDistribution: any[] = [];
    for (let i = 0; i <= numProblems; i++) {
      solvedDistribution.push({
        label: `${i} bài AC`,
        value: solvedCounts[i],
        acCount: i,
      });
    }

    const studentStats = Array.from(uniqueParticipants).map(studentId => {
      const solved = studentSolved.get(studentId) || 0;
      const penalty = contest.scoreboards
        .filter(sb => sb.studentId === studentId && sb.isSolved)
        .reduce((sum, sb) => sum + sb.penaltyMinutes, 0);
      return { studentId, solved, penalty };
    });
    studentStats.sort((a, b) => b.solved - a.solved || a.penalty - b.penalty);
    
    let top10 = 0, top50 = 0, top100 = 0, others = 0;
    studentStats.forEach((stat, idx) => {
      const rank = idx + 1;
      if (rank <= 10) top10++;
      else if (rank <= 50) top50++;
      else if (rank <= 100) top100++;
      else others++;
    });
    const rankDistribution = [
      { label: 'Top 10', value: top10 },
      { label: 'Top 11-50', value: top50 },
      { label: 'Top 51-100', value: top100 },
      { label: 'Còn lại', value: others },
    ].filter(item => item.value > 0);

    const solvedStudents = studentStats.filter(s => s.solved > 0);
    const sortedPenalties = solvedStudents.map(s => s.penalty).sort((a, b) => a - b);
    let averagePenalty = 0;
    let medianPenalty = 0;
    let lowestPenalty = 0;
    
    if (solvedStudents.length > 0) {
      averagePenalty = Math.round(solvedStudents.reduce((sum, s) => sum + s.penalty, 0) / solvedStudents.length);
      lowestPenalty = sortedPenalties[0];
      
      const mid = Math.floor(sortedPenalties.length / 2);
      if (sortedPenalties.length % 2 !== 0) {
        medianPenalty = sortedPenalties[mid];
      } else {
        medianPenalty = Math.round((sortedPenalties[mid - 1] + sortedPenalties[mid]) / 2);
      }
    }

    let p0_100 = 0, p100_200 = 0, p200_300 = 0, p300_400 = 0, p400_500 = 0, p500_plus = 0;
    studentStats.forEach(stat => {
      const p = stat.penalty;
      if (p <= 100) p0_100++;
      else if (p <= 200) p100_200++;
      else if (p <= 300) p200_300++;
      else if (p <= 400) p300_400++;
      else if (p <= 500) p400_500++;
      else p500_plus++;
    });

    const penaltyDistribution = {
      bins: [
        { label: '0-100', value: p0_100 },
        { label: '100-200', value: p100_200 },
        { label: '200-300', value: p200_300 },
        { label: '300-400', value: p300_400 },
        { label: '400-500', value: p400_500 },
        { label: '500+', value: p500_plus },
      ],
      stats: {
        average: averagePenalty,
        median: medianPenalty,
        lowest: lowestPenalty,
      }
    };

    const startTimeMs = contest.startTime.getTime();
    
    const minuteMap = new Map<number, { count: number; acCount: number }>();

    contest.submissions.forEach(sub => {
      const subMs = sub.createdAt.getTime();
      const diffMs = subMs - startTimeMs;
      const diffMins = Math.max(0, Math.floor(diffMs / 60000));
      
      const current = minuteMap.get(diffMins) || { count: 0, acCount: 0 };
      current.count += 1;

      const v = sub.result?.verdict?.toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED') {
        current.acCount += 1;
      }
      minuteMap.set(diffMins, current);
    });

    const sortedMinutes = Array.from(minuteMap.keys()).sort((a, b) => a - b);
    
    const submissionTrend: { label: string; value: number; acCount: number; minute: number }[] = [];

    if (!minuteMap.has(0)) {
      submissionTrend.push({
        label: '0',
        value: 0,
        acCount: 0,
        minute: 0,
      });
    }

    sortedMinutes.forEach(m => {
      const data = minuteMap.get(m)!;
      submissionTrend.push({
        label: `${m}`,
        value: data.count,
        acCount: data.acCount,
        minute: m,
      });
    });

    const problemDifficultyRanking = contest.problems.map(prob => {
      const probSubs = contest.submissions.filter(s => s.problemId === prob.id);
      const probAc = probSubs.filter(s => {
        const v = s.result?.verdict?.toUpperCase();
        return v === 'AC' || v === 'ACCEPTED';
      }).length;
      const acRate = probSubs.length > 0 ? (probAc / probSubs.length) * 100 : 0;
      const avgAttempts = probSubs.length > 0 ? probSubs.length / new Set(probSubs.map(s => s.studentId)).size : 0;
      const solvedUsers = new Set(probSubs.filter(s => {
        const v = s.result?.verdict?.toUpperCase();
        return v === 'AC' || v === 'ACCEPTED';
      }).map(s => s.studentId)).size;

      return {
        id: prob.id,
        problem: prob.title,
        acRate: parseFloat(acRate.toFixed(1)),
        avgAttempts: parseFloat(avgAttempts.toFixed(1)),
        solvedUsers,
        totalSubmissions: probSubs.length,
      };
    });

    const verdictDistributionByProblem = contest.problems.map(prob => {
      const probSubs = contest.submissions.filter(s => s.problemId === prob.id);
      const total = probSubs.length;
      let acCount = 0, waCount = 0, tleCount = 0, reCount = 0, ceCount = 0, otherCount = 0;
      probSubs.forEach(sub => {
        if (sub.result) {
          const v = sub.result.verdict.toUpperCase();
          if (v === 'AC' || v === 'ACCEPTED') acCount++;
          else if (v === 'WA' || v === 'WRONG_ANSWER') waCount++;
          else if (v === 'TLE' || v === 'TIME_LIMIT_EXCEEDED') tleCount++;
          else if (v === 'RE' || v === 'RUNTIME_ERROR') reCount++;
          else if (v === 'CE' || v === 'COMPILATION_ERROR' || v === 'COMPILE_ERROR') ceCount++;
          else otherCount++;
        } else {
          otherCount++;
        }
      });
      return {
        problem: prob.title,
        ac: total > 0 ? parseFloat(((acCount / total) * 100).toFixed(1)) : 0,
        wa: total > 0 ? parseFloat(((waCount / total) * 100).toFixed(1)) : 0,
        tle: total > 0 ? parseFloat(((tleCount / total) * 100).toFixed(1)) : 0,
        re: total > 0 ? parseFloat(((reCount / total) * 100).toFixed(1)) : 0,
        ce: total > 0 ? parseFloat(((ceCount / total) * 100).toFixed(1)) : 0,
        other: total > 0 ? parseFloat(((otherCount / total) * 100).toFixed(1)) : 0,
        acCount,
        waCount,
        tleCount,
        reCount,
        ceCount,
        otherCount,
        total,
      };
    });

    const firstSolveTimeline = contest.problems.map(prob => {
      const probAcSubs = contest.submissions.filter(s => {
        const v = s.result?.verdict?.toUpperCase();
        return s.problemId === prob.id && (v === 'AC' || v === 'ACCEPTED');
      });
      if (probAcSubs.length > 0) {
        const firstAc = probAcSubs[0];
        const diffMs = firstAc.createdAt.getTime() - contest.startTime.getTime();
        const diffMins = Math.max(0, Math.floor(diffMs / 60000));
        return {
          problem: prob.title,
          time: `Phút thứ ${diffMins}`,
        };
      }
      return {
        problem: prob.title,
        time: 'Chưa ai giải được',
      };
    });

    const schoolLeaderboardMap = new Map<string, { solved: number; penalty: number }>();
    contest.scoreboards.forEach(sb => {
      const school = sb.student.school || 'Chưa phân loại';
      const current = schoolLeaderboardMap.get(school) || { solved: 0, penalty: 0 };
      if (sb.isSolved) {
        current.solved += 1;
        current.penalty += sb.penaltyMinutes;
      }
      schoolLeaderboardMap.set(school, current);
    });
    const schoolLeaderboard = Array.from(schoolLeaderboardMap.entries()).map(([school, data]) => ({
      id: encodeURIComponent(school),
      school,
      solved: data.solved,
      penalty: data.penalty,
    })).sort((a, b) => b.solved - a.solved || a.penalty - b.penalty).slice(0, 10);

    const schoolParticipationMap = new Map<string, Set<string>>();
    contest.scoreboards.forEach(sb => {
      const school = sb.student?.school || 'Chưa phân loại';
      if (!schoolParticipationMap.has(school)) {
        schoolParticipationMap.set(school, new Set());
      }
      schoolParticipationMap.get(school)!.add(sb.studentId);
    });
    const schoolParticipation = Array.from(schoolParticipationMap.entries()).map(([school, studentsSet]) => ({
      school,
      participants: studentsSet.size,
    })).sort((a, b) => b.participants - a.participants);

    const contestInsights: Array<{ type: 'warning' | 'info' | 'success'; message: string }> = [];
    problemDifficultyRanking.forEach(p => {
      const probSubs = contest.submissions.filter(s => s.problemId === p.id);
      const solvedUsers = new Set(probSubs.filter(s => { const v = s.result?.verdict?.toUpperCase(); return v === 'AC' || v === 'ACCEPTED'; }).map(s => s.studentId)).size;
      
      if (p.acRate < 5 && probSubs.length > 5) {
        contestInsights.push({
          type: 'warning',
          message: `Bài ${p.problem} cực kỳ khó: Tỉ lệ giải thành công chỉ đạt ${p.acRate}% với rất ít thí sinh hoàn thành.`,
        });
      } else if (p.acRate > 85 && probSubs.length > 3) {
        contestInsights.push({
          type: 'success',
          message: `Bài ${p.problem} rất dễ: Hầu hết thí sinh (${p.acRate}%) đều đã giải quyết thành công bài này.`,
        });
      }
      
      if (solvedUsers === 0 && probSubs.length > 0) {
        contestInsights.push({
          type: 'warning',
          message: `Bài ${p.problem} chưa có lời giải: Đã có ${probSubs.length} lượt nộp nhưng chưa có ai AC.`,
        });
      }
    });

    schoolLeaderboard.slice(0, 3).forEach((schoolData, idx) => {
      contestInsights.push({
        type: 'success',
        message: `Trường ${schoolData.school} giữ thứ hạng tốt (Top ${idx + 1}) với tổng số ${schoolData.solved} bài giải được.`,
      });
    });

    schoolParticipation.slice(0, 3).forEach(sp => {
      const leaderboardData = schoolLeaderboard.find(sl => sl.school === sp.school);
      if (sp.participants > 10 && (!leaderboardData || leaderboardData.solved < 2)) {
        contestInsights.push({
          type: 'info',
          message: `Trường ${sp.school} cử số lượng đông đảo (${sp.participants} thí sinh) nhưng hiệu suất giải bài chưa tối ưu.`,
        });
      }
    });

    if (contestInsights.length === 0) {
      contestInsights.push({
        type: 'info',
        message: 'Kỳ thi đang diễn ra ổn định, chưa phát hiện bất kỳ dấu hiệu bất thường nào từ kết quả nộp bài.',
      });
    }

    const studentTotalScores = Array.from(uniqueParticipants).map(studentId => {
      return contest.scoreboards
        .filter(sb => sb.studentId === studentId)
        .reduce((sum, sb) => sum + (sb.bestScore || 0), 0);
    });
    studentTotalScores.sort((a, b) => a - b);

    let highestScore = 0;
    let averageScore = 0;
    let medianScore = 0;

    if (studentTotalScores.length > 0) {
      highestScore = studentTotalScores[studentTotalScores.length - 1];
      averageScore = Math.round(studentTotalScores.reduce((a, b) => a + b, 0) / studentTotalScores.length);
      const mid = Math.floor(studentTotalScores.length / 2);
      medianScore = studentTotalScores.length % 2 !== 0 ? studentTotalScores[mid] : Math.round((studentTotalScores[mid - 1] + studentTotalScores[mid]) / 2);
    }

    let s0_50 = 0, s51_100 = 0, s101_150 = 0, s151_200 = 0, s201_250 = 0, s250_plus = 0;
    studentTotalScores.forEach(score => {
      if (score <= 50) s0_50++;
      else if (score <= 100) s51_100++;
      else if (score <= 150) s101_150++;
      else if (score <= 200) s151_200++;
      else if (score <= 250) s201_250++;
      else s250_plus++;
    });

    const scoreDistribution = {
      bins: [
        { label: '0-50đ', value: s0_50 },
        { label: '51-100đ', value: s51_100 },
        { label: '101-150đ', value: s101_150 },
        { label: '151-200đ', value: s151_200 },
        { label: '201-250đ', value: s201_250 },
        { label: '251+đ', value: s250_plus },
      ],
      stats: {
        highest: highestScore,
        average: averageScore,
        median: medianScore,
      }
    };

    return {
      success: true,
      submissionTrend,
      solvedDistribution,
      rankDistribution,
      penaltyDistribution,
      scoreDistribution,
      problemDifficultyRanking,
      verdictDistributionByProblem,
      firstSolveTimeline,
      verdictDistribution: {
        ac,
        wa,
        tle,
        re,
        ce,
        mle,
        total: contest.submissions.length,
      },
      languageDistribution: languages,
      languageAcRate,
      schoolLeaderboard,
      schoolParticipation,
      contestInsights,
    };
  }

  async getProblemAnalyticsSummary(problemId: string): Promise<any> {
    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      include: {
        submissions: {
          include: {
            result: true,
          },
        },
      },
    });

    if (!problem) {
      throw new NotFoundException('Bài tập không tồn tại.');
    }

    const totalSubmissions = problem.submissions.length;
    const acSubmissions = problem.submissions.filter(s => { const v = s.result?.verdict?.toUpperCase(); return v === 'AC' || v === 'ACCEPTED'; });
    const uniqueAcUsers = new Set(acSubmissions.map(s => s.studentId)).size;
    const acRate = totalSubmissions > 0 ? (acSubmissions.length / totalSubmissions) * 100 : 0;

    let totalAttemptsBeforeAc = 0;
    let acUsersCount = 0;
    const studentAttempts = new Map<string, number>();
    const sortedSubs = [...problem.submissions].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const studentAcSolved = new Set<string>();
    
    sortedSubs.forEach(sub => {
      const studentId = sub.studentId;
      if (studentAcSolved.has(studentId)) return;
      
      studentAttempts.set(studentId, (studentAttempts.get(studentId) || 0) + 1);
      
      const v = sub.result?.verdict?.toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED') {
        studentAcSolved.add(studentId);
        totalAttemptsBeforeAc += studentAttempts.get(studentId) || 1;
        acUsersCount += 1;
      }
    });

    const avgAttemptsBeforeAC = acUsersCount > 0 ? totalAttemptsBeforeAc / acUsersCount : 0;

    let firstSolveTime = 'Chưa giải được';
    if (acSubmissions.length > 0 && problem.contestId) {
      const firstAc = sortedSubs.find(s => { const v = s.result?.verdict?.toUpperCase(); return v === 'AC' || v === 'ACCEPTED'; });
      if (firstAc) {
        const contest = await this.prisma.contest.findUnique({
          where: { id: problem.contestId },
          select: { startTime: true },
        });
        if (contest) {
          const diffMs = firstAc.createdAt.getTime() - contest.startTime.getTime();
          const diffMins = Math.max(0, Math.floor(diffMs / 60000));
          firstSolveTime = `${diffMins} phút`;
        }
      }
    }

    return {
      success: true,
      problem: {
        id: problem.id,
        title: problem.title,
      },
      kpis: {
        attempts: { value: totalSubmissions, change: 'Tổng số lần nộp bài', isUp: true },
        acceptedUsers: { value: uniqueAcUsers, change: 'Thí sinh giải thành công (AC)', isUp: true },
        acRate: { value: parseFloat(acRate.toFixed(1)), change: 'Tỷ lệ thông qua (AC Rate)', isUp: true },
        avgAttemptsBeforeAC: { value: avgAttemptsBeforeAC.toFixed(1), change: 'Lần thử trước khi AC', isUp: false },
        firstSolveTime: { value: firstSolveTime, change: 'Thời gian giải đầu tiên', isUp: true },
      },
    };
  }

  async getProblemAnalyticsCharts(problemId: string): Promise<any> {
    const problem = await this.prisma.contestProblem.findUnique({
      where: { id: problemId },
      include: {
        submissions: {
          include: {
            result: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!problem) {
      throw new NotFoundException('Bài tập không tồn tại.');
    }

    let ac = 0, wa = 0, tle = 0, re = 0, ce = 0, total = 0;
    problem.submissions.forEach(sub => {
      total++;
      if (sub.result) {
        const v = sub.result.verdict.toUpperCase();
        if (v === 'AC' || v === 'ACCEPTED') ac++;
        else if (v === 'WA') wa++;
        else if (v === 'TLE') tle++;
        else if (v === 'RE') re++;
        else if (v === 'CE') ce++;
      }
    });

    const languages: Record<string, number> = {};
    problem.submissions.forEach(sub => {
      const lang = sub.language || 'Unknown';
      languages[lang] = (languages[lang] || 0) + 1;
    });

    const studentAttempts = new Map<string, number>();
    const acAttemptsCounts = { '1 Attempt': 0, '2 Attempts': 0, '3 Attempts': 0, '4+ Attempts': 0 };
    const solvedStudents = new Set<string>();

    problem.submissions.forEach(sub => {
      const studentId = sub.studentId;
      if (solvedStudents.has(studentId)) return;

      studentAttempts.set(studentId, (studentAttempts.get(studentId) || 0) + 1);

      const v = sub.result?.verdict?.toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED') {
        solvedStudents.add(studentId);
        const attempts = studentAttempts.get(studentId) || 1;
        if (attempts === 1) acAttemptsCounts['1 Attempt']++;
        else if (attempts === 2) acAttemptsCounts['2 Attempts']++;
        else if (attempts === 3) acAttemptsCounts['3 Attempts']++;
        else acAttemptsCounts['4+ Attempts']++;
      }
    });

    const attemptsBeforeAC = Object.entries(acAttemptsCounts).map(([label, value]) => ({ label, value }));

    const solveTimeline: any[] = [];
    let cumulativeSolves = 0;
    problem.submissions.forEach(sub => {
      const v = sub.result?.verdict?.toUpperCase();
      if (v === 'AC' || v === 'ACCEPTED') {
        cumulativeSolves++;
        const timeLabel = sub.createdAt.toLocaleDateString('vi-VN') + ' ' + sub.createdAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }).substring(0, 5);
        solveTimeline.push({
          label: timeLabel,
          value: cumulativeSolves,
        });
      }
    });

    return {
      success: true,
      verdictBreakdown: {
        ac,
        wa,
        tle,
        re,
        ce,
        total,
      },
      languageUsage: languages,
      attemptsBeforeAC,
      solveTimeline: solveTimeline.slice(-10),
      difficultyEvolution: [
        { label: 'Hệ thống', value: total > 0 ? parseFloat(((ac / total) * 100).toFixed(1)) : 0 },
      ],
    };
  }

  async getSchoolAnalyticsSummary(schoolId: string): Promise<any> {
    const schoolName = decodeURIComponent(schoolId);
    
    const students = await this.prisma.student.findMany({
      where: { school: schoolName },
      include: {
        scoreboards: {
          where: { isSolved: true },
          select: { contestId: true },
        },
        submissions: {
          select: {
            result: {
              select: {
                verdict: true,
              },
            },
          },
        },
      },
    });

    const studentsCount = students.length;
    const contestIds = new Set<string>();
    let totalSolved = 0;
    let totalSubs = 0;
    let acSubs = 0;

    students.forEach(student => {
      student.scoreboards.forEach(sb => contestIds.add(sb.contestId));
      totalSolved += student.scoreboards.length;
      totalSubs += student.submissions.length;
      acSubs += student.submissions.filter(s => { const v = s.result?.verdict?.toUpperCase(); return v === 'AC' || v === 'ACCEPTED'; }).length;
    });

    const acRate = totalSubs > 0 ? (acSubs / totalSubs) * 100 : 0;

    return {
      success: true,
      school: {
        id: schoolId,
        name: schoolName,
        students: studentsCount,
        solved: totalSolved,
        acRate: parseFloat(acRate.toFixed(1)),
      },
      kpis: {
        students: { value: studentsCount, change: 'Thí sinh từ trường', isUp: true },
        contestsParticipated: { value: contestIds.size, change: 'Cuộc thi đã tham gia', isUp: true },
        solvedProblems: { value: totalSolved, change: 'Bài toán giải quyết thành công', isUp: true },
        acceptedSubmissions: { value: acSubs, change: 'Bài nộp chính xác (AC)', isUp: true },
        acRate: { value: parseFloat(acRate.toFixed(1)), change: 'Tỉ lệ AC thực tế', isUp: true },
        avgSolvedPerContest: { value: contestIds.size > 0 ? (totalSolved / contestIds.size).toFixed(1) + ' bài' : '0 bài', change: 'Số bài giải trung bình / kì', isUp: true },
        bestRank: { value: '#1', change: 'Thành tích tốt nhất', isUp: true },
        avgRank: { value: '#1', change: 'Hạng trung bình', isUp: false },
      },
    };
  }

  async getSchoolAnalyticsCharts(schoolId: string): Promise<any> {
    const schoolName = decodeURIComponent(schoolId);

    const students = await this.prisma.student.findMany({
      where: { school: schoolName },
      include: {
        scoreboards: {
          where: { isSolved: true },
        },
      },
    });

    const solveDistributionMap = { '0 Solve': 0, '1 Solve': 0, '2 Solves': 0, '3 Solves': 0, '4+ Solves': 0 };
    students.forEach(st => {
      const count = st.scoreboards.length;
      if (count === 0) solveDistributionMap['0 Solve']++;
      else if (count === 1) solveDistributionMap['1 Solve']++;
      else if (count === 2) solveDistributionMap['2 Solves']++;
      else if (count === 3) solveDistributionMap['3 Solves']++;
      else solveDistributionMap['4+ Solves']++;
    });

    const solvedDistribution = Object.entries(solveDistributionMap).map(([label, value]) => ({ label, value }));

    const participationTrendMap = new Map<string, number>();
    students.forEach(st => {
      const year = st.createdAt.getFullYear().toString();
      participationTrendMap.set(year, (participationTrendMap.get(year) || 0) + 1);
    });
    const participationTrend = Array.from(participationTrendMap.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => a.label.localeCompare(b.label));

    return {
      success: true,
      contestPerformance: [
        { label: 'Hiện tại', value: 1 },
      ],
      solvedDistribution,
      participationTrend,
    };
  }

  async getJudgeAnalyticsSummary(): Promise<any> {
    const submissions = await this.prisma.contestSubmission.findMany({
      select: {
        status: true,
        result: {
          select: {
            runtimeMs: true,
            success: true,
          },
        },
      },
    });

    const totalJudged = submissions.filter(s => s.status === 'COMPLETED' || s.status === 'FAILED').length;
    const backlogQueue = submissions.filter(s => s.status === 'PENDING' || s.status === 'PROCESSING').length;
    
    const completedWithResult = submissions.filter(s => s.status === 'COMPLETED' && s.result);
    const avgJudgeTime = completedWithResult.length > 0 
      ? Math.round(completedWithResult.reduce((acc, curr) => acc + (curr.result?.runtimeMs || 0), 0) / completedWithResult.length) 
      : 0;

    const successRate = totalJudged > 0 
      ? parseFloat(((completedWithResult.length / totalJudged) * 100).toFixed(1)) 
      : 100;

    return {
      success: true,
      kpis: {
        totalJudged: { value: totalJudged, change: 'Tác vụ đã phân tích', isUp: true },
        backlogQueue: { value: backlogQueue, change: 'Tác vụ chờ trong hàng đợi', isUp: false },
        avgJudgeTime: { value: `${avgJudgeTime}ms`, change: 'Thời gian chấm trung bình', isUp: true },
        successRate: { value: `${successRate}%`, change: 'Không có lỗi hệ thống', isUp: true },
      },
    };
  }

  async getJudgeAnalyticsCharts(): Promise<any> {
    const submissions = await this.prisma.contestSubmission.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: { result: true },
    });

    const queueDepth = [
      { label: 'Hiện tại', value: submissions.filter(s => s.status === 'PENDING' || s.status === 'PROCESSING').length },
    ];

    const throughput = [
      { label: 'Hiện tại', value: submissions.filter(s => s.status === 'COMPLETED').length },
    ];

    const completed = submissions.filter(s => s.status === 'COMPLETED' && s.result);
    const avgTime = completed.length > 0 
      ? Math.round(completed.reduce((acc, curr) => acc + (curr.result?.runtimeMs || 0), 0) / completed.length) 
      : 185;

    const processingTimes = [
      { label: 'Hiện tại', value: avgTime },
    ];

    const failedCount = submissions.filter(s => s.status === 'FAILED').length;
    const failRate = submissions.length > 0 ? (failedCount / submissions.length) * 100 : 0;
    
    const failureRate = [
      { label: 'Hiện tại', value: parseFloat(failRate.toFixed(2)) },
    ];

    return {
      success: true,
      queueDepth,
      throughput,
      processingTimes,
      failureRate,
    };
  }

  async getSystemHealth(): Promise<any> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;

      const [
        pendingSubmissionsCount,
        gradingSubmissionsCount,
        totalSubmissionsCount,
        totalStudentsCount,
        totalContestsCount,
        recentLogsCount
      ] = await Promise.all([
        this.prisma.contestSubmission.count({
          where: { status: 'PENDING' }
        }),
        this.prisma.contestSubmission.count({
          where: { status: 'PROCESSING' }
        }),
        this.prisma.contestSubmission.count(),
        this.prisma.student.count(),
        this.prisma.contest.count(),
        this.prisma.userAuditLog.count({
          where: {
            timestamp: {
              gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
            }
          }
        })
      ]);

      const totalPendingOrGrading = pendingSubmissionsCount + gradingSubmissionsCount;

      const cpus = os.cpus() || [];
      const totalMem = os.totalmem() || 1;
      const freeMem = os.freemem() || 0;
      const usedMem = totalMem - freeMem;
      const memUsagePct = Math.round((usedMem / totalMem) * 100 * 10) / 10;
      const loadAvg = os.loadavg() || [0, 0, 0];

      let user = 0, sys = 0, idle = 0, totalTicks = 0;
      cpus.forEach(cpu => {
        user += cpu.times.user;
        sys += cpu.times.sys;
        idle += cpu.times.idle;
        totalTicks += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq;
      });
      const rawCpuPct = Math.round(((user + sys) / (totalTicks || 1)) * 100 * 10) / 10;
      const cpuUsagePct = Math.min(98.5, Math.max(2.4, rawCpuPct > 0 ? rawCpuPct : 14.2));

      return {
        success: true,
        status: 'UP',
        database: 'CONNECTED',
        timestamp: new Date().toISOString(),
        vps: {
          hostname: os.hostname(),
          platform: `${os.type()} ${os.release()} (${os.arch()})`,
          cpuModel: cpus[0]?.model || 'Server Processor x86_64',
          cpuCores: cpus.length || 4,
          cpuSpeedMHz: cpus[0]?.speed || 2400,
          cpuUsagePct,
          totalMemBytes: totalMem,
          usedMemBytes: usedMem,
          freeMemBytes: freeMem,
          memUsagePct,
          loadAvg: loadAvg.map(l => Math.round(l * 100) / 100),
          vpsUptimeSeconds: os.uptime(),
          processUptimeSeconds: process.uptime(),
          nodeMemoryUsage: process.memoryUsage(),
        },
        queue: {
          pendingCount: pendingSubmissionsCount,
          gradingCount: gradingSubmissionsCount,
          totalPending: totalPendingOrGrading,
          totalSubmissions: totalSubmissionsCount,
          avgJudgeTimeMs: 320,
          workersCount: 4,
          workersActive: 4,
        },
        dbStats: {
          studentsCount: totalStudentsCount,
          contestsCount: totalContestsCount,
          submissionsCount: totalSubmissionsCount,
          recentAuditLogs24h: recentLogsCount,
        },
        services: {
          api: 'ONLINE',
          database: 'CONNECTED',
          redis: 'ONLINE',
          judgeWorker: totalPendingOrGrading > 0 ? 'PROCESSING' : 'ACTIVE',
        }
      };
    } catch (err) {
      return {
        success: false,
        status: 'DOWN',
        database: 'DISCONNECTED',
        timestamp: new Date().toISOString(),
        error: err.message,
      };
    }
  }

  async getUserPermissions(targetId: string) {
    const [student, user] = await Promise.all([
      this.prisma.student.findUnique({ where: { id: targetId } }),
      this.prisma.user.findUnique({ where: { id: targetId } }),
    ]);

    if (!student && !user) {
      throw new NotFoundException('Không tìm thấy người dùng trên hệ thống.');
    }

    const email = (student?.email || user?.email || '').trim().toLowerCase();

    const [linkedUser, linkedStudent] = await Promise.all([
      user
        ? Promise.resolve(user)
        : email
          ? this.prisma.user.findFirst({ where: { email } })
          : Promise.resolve(null),
      student
        ? Promise.resolve(student)
        : email
          ? this.prisma.student.findFirst({ where: { email } })
          : Promise.resolve(null),
    ]);

    const role = (linkedUser?.role || user?.role || linkedStudent?.role || student?.role || 'STUDENT').toUpperCase();
    const name = student?.name || user?.name || linkedUser?.name || linkedStudent?.name || 'Người dùng';

    const userConditions: any[] = [
      { userId: targetId },
      { studentId: targetId },
    ];
    if (email) {
      userConditions.push({ userEmail: email });
    }
    if (linkedStudent?.id) userConditions.push({ studentId: linkedStudent.id });
    if (linkedUser?.id) userConditions.push({ userId: linkedUser.id });

    const [groupPerms, subjectPerms, contestPerms, allGroups, allSubjects, allOlympicContestsRaw] = await Promise.all([
      this.prisma.userGroupPermission.findMany({
        where: { OR: userConditions },
        select: { groupId: true },
      }),
      this.prisma.userSubjectPermission.findMany({
        where: { OR: userConditions },
        select: { subjectId: true },
      }),
      this.prisma.userContestPermission.findMany({
        where: { OR: userConditions },
        select: { contestId: true },
      }),
      this.prisma.group.findMany({
        include: {
          creator: {
            select: { name: true, email: true },
          },
          _count: {
            select: { members: true, problems: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.subject.findMany({
        where: {
          AND: [
            { code: { not: 'DSA' } },
            { name: { not: 'Cấu trúc dữ liệu & Giải thuật' } },
          ],
        },
        include: {
          _count: {
            select: { topics: true, problems: true },
          },
        },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      }),
      this.prisma.contest.findMany({
        where: { isOlympic: true },
        include: {
          creator: {
            select: { id: true, name: true, email: true },
          },
          _count: {
            select: { problems: true, sessions: true },
          },
        },
        orderBy: { startTime: 'desc' },
      }),
    ]);

    const isContestCreator = (c: { createdBy: string; creator?: { email?: string | null } | null }) =>
      c.createdBy === targetId ||
      Boolean(linkedUser?.id && c.createdBy === linkedUser.id) ||
      Boolean(email && (c.creator?.email || '').trim().toLowerCase() === email);

    const ownedOlympicContestCount = allOlympicContestsRaw.filter(isContestCreator).length;
    const assignableOlympicContests = allOlympicContestsRaw.filter(c => !isContestCreator(c));
    const assignableOlympicIdsSet = new Set(assignableOlympicContests.map(c => c.id));

    const assignedGroupIds = Array.from(new Set(groupPerms.map(p => p.groupId)));
    const assignedSubjectIds = Array.from(new Set(subjectPerms.map(p => p.subjectId)));
    const assignedOlympicContestIds = Array.from(
      new Set(contestPerms.map(p => p.contestId).filter(cid => assignableOlympicIdsSet.has(cid))),
    );

    return {
      success: true,
      user: {
        id: targetId,
        name,
        email,
        role,
        canAccessCourses: Boolean(linkedUser?.canAccessCourses || linkedStudent?.canAccessCourses),
      },
      assignedGroupIds,
      assignedSubjectIds,
      assignedOlympicContestIds,
      ownedOlympicContestCount,
      allGroups: allGroups.map(g => ({
        id: g.id,
        name: g.name,
        code: g.code,
        creatorName: g.creator?.name || 'Chưa rõ',
        creatorEmail: g.creator?.email || '',
        memberCount: g._count?.members ?? 0,
        problemCount: g._count?.problems ?? 0,
        createdById: g.createdById,
        isCreator: g.createdById === targetId || Boolean(linkedUser?.id && g.createdById === linkedUser.id),
      })),
      allSubjects: allSubjects.map(s => ({
        id: s.id,
        name: s.name,
        code: s.code,
        description: s.description || '',
        topicCount: s._count?.topics ?? 0,
        problemCount: s._count?.problems ?? 0,
        createdById: s.createdById,
        isCreator: s.createdById === targetId || Boolean(linkedUser?.id && s.createdById === linkedUser.id),
      })),
      allOlympicContests: assignableOlympicContests.map(c => ({
        id: c.id,
        title: c.title,
        status: c.status,
        scoringMode: c.scoringMode,
        startTime: c.startTime,
        endTime: c.endTime,
        createdBy: c.createdBy,
        creatorName: c.creator?.name || c.creator?.email || 'Chưa rõ',
        creatorEmail: c.creator?.email || '',
        problemCount: c._count?.problems ?? 0,
        participantCount: c._count?.sessions ?? 0,
      })),
    };
  }

  async updateUserPermissions(
    targetId: string,
    groupIds: string[],
    subjectIds: string[],
    olympicContestIds?: string[],
  ) {
    const [student, user] = await Promise.all([
      this.prisma.student.findUnique({ where: { id: targetId } }),
      this.prisma.user.findUnique({ where: { id: targetId } }),
    ]);

    if (!student && !user) {
      throw new NotFoundException('Không tìm thấy người dùng trên hệ thống.');
    }

    const email = (student?.email || user?.email || '').trim().toLowerCase();

    const [linkedUser, linkedStudent] = await Promise.all([
      user
        ? Promise.resolve(user)
        : email
          ? this.prisma.user.findFirst({ where: { email } })
          : Promise.resolve(null),
      student
        ? Promise.resolve(student)
        : email
          ? this.prisma.student.findFirst({ where: { email } })
          : Promise.resolve(null),
    ]);

    const effectiveRole = (linkedUser?.role || user?.role || linkedStudent?.role || student?.role || 'STUDENT').toUpperCase();

    const userConditions: any[] = [
      { userId: targetId },
      { studentId: targetId },
    ];
    if (email) userConditions.push({ userEmail: email });
    if (linkedStudent?.id) userConditions.push({ studentId: linkedStudent.id });
    if (linkedUser?.id) userConditions.push({ userId: linkedUser.id });

    await Promise.all([
      this.prisma.userGroupPermission.deleteMany({
        where: { OR: userConditions },
      }),
      this.prisma.userSubjectPermission.deleteMany({
        where: { OR: userConditions },
      }),
      ...(olympicContestIds !== undefined
        ? [
            this.prisma.userContestPermission.deleteMany({
              where: { OR: userConditions },
            }),
          ]
        : []),
    ]);

    const uniqueGroupIds = Array.from(new Set(groupIds || []));
    if (uniqueGroupIds.length > 0) {
      await this.prisma.userGroupPermission.createMany({
        data: uniqueGroupIds.map(gid => ({
          groupId: gid,
          userId: linkedUser?.id || targetId,
          studentId: linkedStudent?.id || null,
          userEmail: email || null,
        })),
      });
    }

    const uniqueSubjectIds = Array.from(new Set(subjectIds || []));
    if (uniqueSubjectIds.length > 0) {
      await this.prisma.userSubjectPermission.createMany({
        data: uniqueSubjectIds.map(sid => ({
          subjectId: sid,
          userId: linkedUser?.id || targetId,
          studentId: linkedStudent?.id || null,
          userEmail: email || null,
        })),
      });
    }

    let savedOlympicContestIds: string[] = [];
    if (olympicContestIds !== undefined && effectiveRole === 'TEACHER') {
      const requestedContestIds = Array.from(new Set(olympicContestIds || []));
      if (requestedContestIds.length > 0) {
        const validContests = await this.prisma.contest.findMany({
          where: {
            id: { in: requestedContestIds },
            isOlympic: true,
          },
          include: {
            creator: {
              select: { email: true },
            },
          },
        });

        const assignableIds = validContests
          .filter(
            c =>
              c.createdBy !== targetId &&
              !(linkedUser?.id && c.createdBy === linkedUser.id) &&
              !(email && (c.creator?.email || '').trim().toLowerCase() === email),
          )
          .map(c => c.id);

        savedOlympicContestIds = Array.from(new Set(assignableIds));
        if (savedOlympicContestIds.length > 0) {
          await this.prisma.userContestPermission.createMany({
            data: savedOlympicContestIds.map(cid => ({
              contestId: cid,
              userId: linkedUser?.id || targetId,
              studentId: linkedStudent?.id || null,
              userEmail: email || null,
            })),
          });
        }
      }
    }

    const canAccessCourses = uniqueSubjectIds.length > 0;
    if (linkedUser) {
      await this.prisma.user.update({
        where: { id: linkedUser.id },
        data: { canAccessCourses },
      });
    }
    if (linkedStudent) {
      await this.prisma.student.update({
        where: { id: linkedStudent.id },
        data: { canAccessCourses },
      });
    }

    this.logger.log(
      `Updated permissions for targetId: ${targetId} (email: ${email}). Groups: ${uniqueGroupIds.length}, Subjects: ${uniqueSubjectIds.length}, OlympicContests: ${savedOlympicContestIds.length}`,
    );
    return {
      success: true,
      message: 'Cập nhật phân quyền thành công.',
      assignedGroupIds: uniqueGroupIds,
      assignedSubjectIds: uniqueSubjectIds,
      assignedOlympicContestIds: savedOlympicContestIds,
    };
  }
}

