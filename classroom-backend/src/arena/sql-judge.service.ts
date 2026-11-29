import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import initSqlJs, { SqlJsStatic, Database } from 'sql.js';

const SQL_TIMEOUT_MS = 2000;

export interface SqlRunResult {
  success: boolean;
  columns: string[];
  rows: any[][];
  error?: string;
  runtimeMs: number;
}

export interface SqlJudgeResult {
  success: boolean;
  verdict: 'ACCEPTED' | 'WRONG_ANSWER' | 'SYNTAX_ERROR' | 'RUNTIME_ERROR' | 'JUDGE_ERROR' | 'TIME_LIMIT_EXCEEDED';
  score: number;
  passedCases: number;
  totalCases: number;
  runtimeMs: number;
  detailedLogs: string;
  testCaseResults?: any[];
}

@Injectable()
export class SqlJudgeService implements OnModuleInit {
  private readonly logger = new Logger(SqlJudgeService.name);
  private SQL: SqlJsStatic | null = null;

  async onModuleInit() {
    try {
      this.SQL = await initSqlJs();
      this.logger.log('SqlJs (SQLite WASM) Engine initialized successfully.');
    } catch (err: any) {
      this.logger.error(`Failed to initialize SqlJs WASM engine: ${err.message}`);
    }
  }

  private getDatabase(): Database {
    if (!this.SQL) {
      throw new Error('Engine SQL.js chưa được khởi tạo thành công.');
    }
    return new this.SQL.Database();
  }

  private execWithTimeout(db: Database, query: string, timeoutMs: number = SQL_TIMEOUT_MS): any[] {
    try {
      db.run('PRAGMA max_page_count = 8192;');
    } catch (e) {
    }

    const startTime = Date.now();
    let results: any[];

    try {
      results = db.exec(query);
    } catch (err: any) {
      const elapsed = Date.now() - startTime;
      if (elapsed >= timeoutMs) {
        throw new Error(`SQL_TIMEOUT: Truy vấn SQL chạy quá ${timeoutMs}ms. Có thể bị vòng lặp đệ quy vô hạn hoặc truy vấn quá phức tạp.`);
      }
      throw err;
    }

    const elapsed = Date.now() - startTime;
    if (elapsed >= timeoutMs) {
      throw new Error(`SQL_TIMEOUT: Truy vấn SQL chạy quá ${timeoutMs}ms. Có thể bị vòng lặp đệ quy vô hạn hoặc truy vấn quá phức tạp.`);
    }

    return results;
  }

  runQuery(initScript: string = '', query: string): SqlRunResult {
    const startTime = Date.now();
    let db: Database | null = null;
    try {
      db = this.getDatabase();

      if (initScript && initScript.trim() !== '') {
        db.run(initScript);
      }

      const results = this.execWithTimeout(db, query);
      const runtimeMs = Date.now() - startTime;

      if (!results || results.length === 0) {
        return {
          success: true,
          columns: [],
          rows: [],
          runtimeMs,
        };
      }

      const firstResult = results[0];
      return {
        success: true,
        columns: firstResult.columns || [],
        rows: firstResult.values || [],
        runtimeMs,
      };
    } catch (err: any) {
      const runtimeMs = Date.now() - startTime;
      const isTimeout = err.message?.includes('SQL_TIMEOUT');
      return {
        success: false,
        columns: [],
        rows: [],
        error: isTimeout
          ? `Vượt quá giới hạn thời gian thực thi SQL (${SQL_TIMEOUT_MS}ms). Kiểm tra lại câu truy vấn: có thể bị đệ quy vô hạn hoặc tích Descartes quá lớn.`
          : (err.message || 'Lỗi thực thi truy vấn SQL'),
        runtimeMs,
      };
    } finally {
      if (db) {
        try {
          db.close();
        } catch (e) {
        }
      }
    }
  }

  judge(
    initScript: string = '',
    expectedQuery: string = '',
    studentQuery: string = '',
    orderSensitive: boolean = false,
  ): SqlJudgeResult {
    const startTime = Date.now();

    if (!studentQuery || studentQuery.trim() === '') {
      return {
        success: false,
        verdict: 'WRONG_ANSWER',
        score: 0,
        passedCases: 0,
        totalCases: 1,
        runtimeMs: 0,
        detailedLogs: 'Mã nguồn SQL nộp bài rỗng.',
      };
    }

    if (!expectedQuery || expectedQuery.trim() === '') {
      return {
        success: false,
        verdict: 'JUDGE_ERROR',
        score: 0,
        passedCases: 0,
        totalCases: 1,
        runtimeMs: 0,
        detailedLogs: 'Giáo viên chưa cấu hình câu truy vấn đáp án mẫu (Expected Query) cho bài tập này.',
      };
    }

    let dbExpected: Database | null = null;
    let dbStudent: Database | null = null;

    try {
      dbExpected = this.getDatabase();
      if (initScript && initScript.trim() !== '') {
        dbExpected.run(initScript);
      }
      const expectedResults = dbExpected.exec(expectedQuery);
      const expectedCols = expectedResults[0]?.columns || [];
      const expectedRows = expectedResults[0]?.values || [];

      dbStudent = this.getDatabase();
      if (initScript && initScript.trim() !== '') {
        dbStudent.run(initScript);
      }

      let studentResults: any[];
      try {
        studentResults = this.execWithTimeout(dbStudent, studentQuery);
      } catch (sqlErr: any) {
        const runtimeMs = Date.now() - startTime;
        const isTimeout = sqlErr.message?.includes('SQL_TIMEOUT');
        return {
          success: false,
          verdict: isTimeout ? 'TIME_LIMIT_EXCEEDED' as const : 'SYNTAX_ERROR' as const,
          score: 0,
          passedCases: 0,
          totalCases: 1,
          runtimeMs,
          detailedLogs: isTimeout
            ? `Vượt quá giới hạn thời gian thực thi SQL (${SQL_TIMEOUT_MS}ms). Kiểm tra lại câu truy vấn: có thể bị đệ quy vô hạn (WITH RECURSIVE) hoặc tích Descartes quá lớn.`
            : `Lỗi cú pháp / Lỗi thực thi SQL (SQL Syntax/Execution Error):\n${sqlErr.message}`,
        };
      }

      const runtimeMs = Date.now() - startTime;
      const studentCols = studentResults[0]?.columns || [];
      const studentRows = studentResults[0]?.values || [];

      const comparison = this.compareResultSets(
        expectedCols,
        expectedRows,
        studentCols,
        studentRows,
        orderSensitive,
      );

      if (comparison.matched) {
        return {
          success: true,
          verdict: 'ACCEPTED',
          score: 100,
          passedCases: 1,
          totalCases: 1,
          runtimeMs,
          detailedLogs: `✓ Chấm bài SQL thành công (ACCEPTED).\n- Kết quả truy vấn khớp hoàn toàn với đáp án mẫu (${studentRows.length} hàng, ${studentCols.length} cột).\n- Thời gian thực thi: ${runtimeMs}ms.`,
        };
      } else {
        return {
          success: false,
          verdict: 'WRONG_ANSWER',
          score: 0,
          passedCases: 0,
          totalCases: 1,
          runtimeMs,
          detailedLogs: `✗ Kết quả truy vấn chưa chính xác (WRONG_ANSWER):\n${comparison.reason}`,
        };
      }
    } catch (err: any) {
      const runtimeMs = Date.now() - startTime;
      return {
        success: false,
        verdict: 'RUNTIME_ERROR',
        score: 0,
        passedCases: 0,
        totalCases: 1,
        runtimeMs,
        detailedLogs: `Lỗi hệ thống khi chấm bài SQL:\n${err.message}`,
      };
    } finally {
      if (dbExpected) try { dbExpected.close(); } catch (e) {}
      if (dbStudent) try { dbStudent.close(); } catch (e) {}
    }
  }

  private compareResultSets(
    expectedCols: string[],
    expectedRows: any[][],
    studentCols: string[],
    studentRows: any[][],
    orderSensitive: boolean,
  ): { matched: boolean; reason: string } {
    if (expectedCols.length !== studentCols.length) {
      return {
        matched: false,
        reason: `- Số lượng cột trả về không khớp (Kỳ vọng: ${expectedCols.length} cột [${expectedCols.join(', ')}], Thực tế sinh viên: ${studentCols.length} cột [${studentCols.join(', ')}]).`,
      };
    }

    if (expectedRows.length !== studentRows.length) {
      return {
        matched: false,
        reason: `- Số lượng hàng (kết quả) không khớp (Kỳ vọng: ${expectedRows.length} hàng, Thực tế sinh viên: ${studentRows.length} hàng).`,
      };
    }

    let normExp = expectedRows.map(row => row.map(this.normalizeValue));
    let normStu = studentRows.map(row => row.map(this.normalizeValue));

    if (!orderSensitive) {
      const sortFn = (a: string[], b: string[]) => a.join('|||').localeCompare(b.join('|||'));
      normExp.sort(sortFn);
      normStu.sort(sortFn);
    }

    for (let r = 0; r < normExp.length; r++) {
      for (let c = 0; c < normExp[r].length; c++) {
        if (normExp[r][c] !== normStu[r][c]) {
          return {
            matched: false,
            reason: `- Sai khác dữ liệu ở Hàng ${r + 1}, Cột ${c + 1} (${studentCols[c]}):\n  • Giá trị sinh viên trả về: "${normStu[r][c]}"\n  • Giá trị đáp án mẫu kỳ vọng: "${normExp[r][c]}"`,
          };
        }
      }
    }

    return { matched: true, reason: '' };
  }

  private normalizeValue(val: any): string {
    if (val === null || val === undefined) return '__NULL__';
    if (typeof val === 'number') {
      return (Math.round(val * 10000) / 10000).toString();
    }
    return String(val).trim().toLowerCase();
  }
}
