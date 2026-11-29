import { Injectable, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { CreateWaitlistDto } from './dto/create-waitlist.dto';
import { JudgeService } from '../arena/judge.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class GuestService {
  private readonly logger = new Logger(GuestService.name);

  private readonly fallbackExercises = [
    {
      exercise_id: 101,
      exercise_title: 'Tìm số lớn nhất (Find Maximum)',
      difficulty: 'easy',
      problem_description: 'Viết chương trình tìm số lớn nhất trong hai số nguyên a và b được nhập từ bàn phím.',
      input_format: 'Dòng duy nhất chứa hai số nguyên a và b cách nhau bởi dấu cách (-10^9 <= a, b <= 10^9).',
      output_format: 'In ra số lớn nhất.',
      constraints: 'Thời gian chạy: 1.0s, Bộ nhớ: 256MB.',
      sample_input: '5 9',
      sample_output: '9',
      explanation: 'Số 9 lớn hơn số 5, nên in ra 9.',
      initial_code: 'def solve(a, b):\n    # Viết mã nguồn ở đây\n    pass\n\nif __name__ == "__main__":\n    import sys\n    lines = sys.stdin.read().split()\n    if len(lines) >= 2:\n        print(solve(int(lines[0]), int(lines[1])))\n',
      time_limit_seconds: 1,
      memory_limit_mb: 256,
      language: 'python'
    },
    {
      exercise_id: 102,
      exercise_title: 'Kiểm tra Số chẵn/lẻ (Even or Odd)',
      difficulty: 'easy',
      problem_description: 'Nhập vào một số nguyên n. Kiểm tra và in ra "EVEN" nếu n là số chẵn, ngược lại in ra "ODD".',
      input_format: 'Một dòng duy nhất chứa số nguyên n.',
      output_format: 'In ra "EVEN" hoặc "ODD".',
      constraints: 'Thời gian chạy: 1.0s, Bộ nhớ: 256MB.',
      sample_input: '4',
      sample_output: 'EVEN',
      explanation: '4 chia hết cho 2 nên là số chẵn.',
      initial_code: 'def solve(n):\n    # Viết mã nguồn ở đây\n    pass\n\nif __name__ == "__main__":\n    import sys\n    val = sys.stdin.read().strip()\n    if val:\n        print(solve(int(val)))\n',
      time_limit_seconds: 1,
      memory_limit_mb: 256,
      language: 'python'
    },
    {
      exercise_id: 103,
      exercise_title: 'Tính số Fibonacci thứ N',
      difficulty: 'medium',
      problem_description: 'Tính số Fibonacci thứ n (F_0 = 0, F_1 = 1, F_n = F_{n-1} + F_{n-2}).',
      input_format: 'Một dòng chứa số nguyên dương n (0 <= n <= 30).',
      output_format: 'Số Fibonacci thứ n.',
      constraints: 'Thời gian chạy: 1.0s, Bộ nhớ: 256MB.',
      sample_input: '6',
      sample_output: '8',
      explanation: 'Dãy Fibonacci: 0, 1, 1, 2, 3, 5, 8. Số thứ 6 là 8.',
      initial_code: 'def fib(n):\n    # Viết mã nguồn ở đây\n    pass\n\nif __name__ == "__main__":\n    import sys\n    val = sys.stdin.read().strip()\n    if val:\n        print(fib(int(val)))\n',
      time_limit_seconds: 1,
      memory_limit_mb: 256,
      language: 'python'
    }
  ];

  private readonly fallbackTestCases = {
    101: [
      { input_data: '5 9', expected_output: '9', is_sample: 1 },
      { input_data: '10 -2', expected_output: '10', is_sample: 0 },
      { input_data: '-15 -20', expected_output: '-15', is_sample: 0 }
    ],
    102: [
      { input_data: '4', expected_output: 'EVEN', is_sample: 1 },
      { input_data: '7', expected_output: 'ODD', is_sample: 0 },
      { input_data: '0', expected_output: 'EVEN', is_sample: 0 }
    ],
    103: [
      { input_data: '6', expected_output: '8', is_sample: 1 },
      { input_data: '0', expected_output: '0', is_sample: 0 },
      { input_data: '10', expected_output: '55', is_sample: 0 }
    ]
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly judgeService: JudgeService
  ) {}

  async joinWaitlist(dto: CreateWaitlistDto) {
    const existing = await this.prisma.waitlist.findUnique({
      where: { email: dto.email },
    });

    if (existing) {
      throw new ConflictException('Email này đã đăng ký trước đó!');
    }

    return this.prisma.waitlist.create({
      data: {
        email: dto.email,
        goal: dto.goal,
        level: dto.level,
        source: dto.source || null,
      },
    });
  }

  async getSandboxExercises() {
    try {
      const rows = await this.prisma.$queryRawUnsafe<any[]>(
        "SELECT exercise_id, exercise_title, difficulty, problem_description, initial_code FROM learn_code.exercises WHERE is_active = 1 ORDER BY display_order ASC LIMIT 5;"
      );
      if (rows && rows.length > 0) {
        return rows.map(r => ({
          ...r,
          language: r.initial_code?.includes('public class') ? 'java' : 'python'
        }));
      }
    } catch (err) {
      this.logger.warn(`Could not query learn_code.exercises, using fallback data. Error: ${err.message}`);
    }
    return this.fallbackExercises.map(({ exercise_id, exercise_title, difficulty, problem_description, initial_code, language }) => ({
      exercise_id,
      exercise_title,
      difficulty,
      problem_description,
      initial_code,
      language
    }));
  }

  async getSandboxExerciseDetail(exerciseId: number) {
    try {
      const rows = await this.prisma.$queryRawUnsafe<any[]>(
        "SELECT exercise_id, exercise_title, problem_description, input_format, output_format, constraints, sample_input, sample_output, explanation, difficulty, initial_code, time_limit_seconds, memory_limit_mb FROM learn_code.exercises WHERE exercise_id = ? AND is_active = 1 LIMIT 1;",
        exerciseId
      );
      if (rows && rows.length > 0) {
        const row = rows[0];
        return {
          ...row,
          language: row.initial_code?.includes('public class') ? 'java' : 'python',
          steps: []
        };
      }
    } catch (err) {
      this.logger.warn(`Could not query learn_code.exercises details for ID ${exerciseId}, using fallback. Error: ${err.message}`);
    }

    const fallback = this.fallbackExercises.find(e => e.exercise_id === exerciseId);
    if (fallback) {
      return { ...fallback, steps: [] };
    }
    return null;
  }

  async runSandboxCode(code: string, language: string, input: string) {
    try {
      const result = await this.judgeService.compile(code, language, input);
      return {
        success: result.error ? false : true,
        stdout: result.stdout || '',
        stderr: result.stderr || '',
        runtimeMs: result.time || 0,
        error: result.error || null
      };
    } catch (err) {
      this.logger.error(`Error executing runSandboxCode: ${err.message}`);
      return {
        success: false,
        stdout: '',
        stderr: err.message || 'Compiler service error',
        runtimeMs: 0,
        error: 'COMPILER_ERROR'
      };
    }
  }

  async submitSandboxCode(exerciseId: number, code: string, language: string) {
    let testCases: any[] = [];
    let timeLimitMs = 2000;
    let memoryLimitMb = 256;

    try {
      const exRows = await this.prisma.$queryRawUnsafe<any[]>(
        "SELECT time_limit_seconds, memory_limit_mb FROM learn_code.exercises WHERE exercise_id = ? LIMIT 1;",
        exerciseId
      );
      if (exRows && exRows.length > 0) {
        timeLimitMs = (exRows[0].time_limit_seconds || 2) * 1000;
        memoryLimitMb = exRows[0].memory_limit_mb || 256;
      }

      const tcRows = await this.prisma.$queryRawUnsafe<any[]>(
        "SELECT input_data, expected_output, is_sample, is_hidden FROM learn_code.test_cases WHERE exercise_id = ? ORDER BY test_number ASC;",
        exerciseId
      );
      if (tcRows && tcRows.length > 0) {
        testCases = tcRows.map(tc => ({
          input: tc.input_data,
          expectedOutput: tc.expected_output,
          isSample: !!tc.is_sample,
          isHidden: !!tc.is_hidden
        }));
      }
    } catch (err) {
      this.logger.warn(`Could not query learn_code.test_cases for ID ${exerciseId}, using fallback. Error: ${err.message}`);
    }

    if (testCases.length === 0) {
      const fallbackEx = this.fallbackExercises.find(e => e.exercise_id === exerciseId);
      if (fallbackEx) {
        timeLimitMs = fallbackEx.time_limit_seconds * 1000;
        memoryLimitMb = fallbackEx.memory_limit_mb;
      }
      const fallbackTCs = this.fallbackTestCases[exerciseId];
      if (fallbackTCs) {
        testCases = fallbackTCs.map(tc => ({
          input: tc.input_data,
          expectedOutput: tc.expected_output,
          isSample: !!tc.is_sample,
          isHidden: false
        }));
      }
    }

    if (testCases.length === 0) {
      return {
        success: false,
        verdict: 'NO_TESTCASES_FOUND',
        score: 0,
        passedCases: 0,
        totalCases: 0,
        runtimeMs: 0,
        detailedLogs: 'Bài tập không chứa bộ testcase để đánh giá.'
      };
    }

    const submissionId = uuidv4();
    try {
      const result = await this.judgeService.submit(
        submissionId,
        String(exerciseId),
        code,
        language,
        testCases,
        timeLimitMs,
        memoryLimitMb
      );
      return {
        success: result.success,
        verdict: result.verdict,
        score: result.score,
        passedCases: result.passedCases,
        totalCases: result.totalCases,
        runtimeMs: result.runtimeMs,
        detailedLogs: result.detailedLogs
      };
    } catch (err) {
      this.logger.error(`Error judging sandbox code: ${err.message}`);
      return {
        success: false,
        verdict: 'SYSTEM_ERROR',
        score: 0,
        passedCases: 0,
        totalCases: testCases.length,
        runtimeMs: 0,
        detailedLogs: `Lỗi hệ thống sandbox: ${err.message}`
      };
    }
  }
}
