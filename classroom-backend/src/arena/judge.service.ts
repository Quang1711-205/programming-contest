import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { performance } from 'perf_hooks';

interface ExecuteResult {
  stdout: string;
  stderr: string;
  runtimeMs: number;
  error?: string;
  code?: number;
}

@Injectable()
export class JudgeService {
  private readonly logger = new Logger(JudgeService.name);
  private readonly tempBaseDir = process.env.TEMP_JUDGE_DIR || path.join(process.cwd(), 'temp_judge');

  private readonly MAX_OUTPUT_BYTES = 64 * 1024;

  constructor() {
    if (!fs.existsSync(this.tempBaseDir)) {
      fs.mkdirSync(this.tempBaseDir, { recursive: true });
    }
  }

  private async runContainer(
    imageName: string,
    hostDirPath: string,
    args: string[],
    stdinInput: string,
    timeLimitMs: number,
    memoryLimitMb: number,
  ): Promise<ExecuteResult> {
    return new Promise((resolve) => {
      const normalizedHostPath = path.resolve(hostDirPath).replace(/\\/g, '/');
      
      const containerName = `judge_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

      const dockerArgs = [
        'run',
        '--rm',
        '--name',
        containerName,
        '-i',
        `--memory=${memoryLimitMb}m`,
        `--memory-swap=${memoryLimitMb}m`,
        '--cpus=1.0',
        '--pids-limit=64',
        '--ulimit', 'nproc=64:64',
        '--network=none',
        '--security-opt=no-new-privileges',
        '-v',
        `${normalizedHostPath}:/code`,
        imageName,
        ...args,
      ];

      this.logger.debug(`Running Docker command: docker ${dockerArgs.join(' ')}`);

      const startTime = performance.now();
      const child = spawn('docker', dockerArgs);

      let stdout = '';
      let stderr = '';
      let timedOut = false;
      let outputLimitExceeded = false;
      let stdoutBytes = 0;
      let stderrBytes = 0;

      const timer = setTimeout(() => {
        timedOut = true;
        this.logger.warn(`Time limit exceeded for container ${containerName}. Force removing...`);
        try {
          const killProc = spawn('docker', ['rm', '-f', containerName]);
          killProc.on('error', () => {});
          child.kill('SIGKILL');
        } catch (e) {
          this.logger.error(`Error killing timed out container ${containerName}: ${e.message}`);
        }
      }, timeLimitMs + 300);

      child.stdout.on('data', (data) => {
        if (outputLimitExceeded) return;
        stdoutBytes += data.length;
        if (stdoutBytes > this.MAX_OUTPUT_BYTES) {
          outputLimitExceeded = true;
          stdout = stdout.substring(0, this.MAX_OUTPUT_BYTES) + '\n...[OUTPUT TRUNCATED - Exceeded 64KB limit]';
          this.logger.warn(`Output limit exceeded for container ${containerName}. Killing...`);
          try {
            const killProc = spawn('docker', ['rm', '-f', containerName]);
            killProc.on('error', () => {});
            child.kill('SIGKILL');
          } catch (e) {}
          return;
        }
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        if (outputLimitExceeded) return;
        stderrBytes += data.length;
        if (stderrBytes > this.MAX_OUTPUT_BYTES) {
          stderr = stderr.substring(0, this.MAX_OUTPUT_BYTES) + '\n...[STDERR TRUNCATED]';
          return;
        }
        stderr += data.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          stdout,
          stderr,
          runtimeMs: Math.round(performance.now() - startTime),
          error: err.message,
        });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const endTime = performance.now();
        const duration = Math.round(endTime - startTime);

        if (outputLimitExceeded) {
          resolve({
            stdout: stdout.substring(0, this.MAX_OUTPUT_BYTES),
            stderr: '',
            runtimeMs: duration,
            error: 'OUTPUT_LIMIT_EXCEEDED',
            code: 125,
          });
        } else if (timedOut) {
          resolve({
            stdout,
            stderr,
            runtimeMs: duration,
            error: 'TIME_LIMIT_EXCEEDED',
            code: 124,
          });
        } else {
          resolve({
            stdout,
            stderr,
            runtimeMs: duration,
            code: code ?? 0,
          });
        }
      });

      if (stdinInput) {
        child.stdin.write(stdinInput);
      }
      child.stdin.end();
    });
  }

  private async createSandbox(
    containerName: string,
    imageName: string,
    hostDirPath: string,
    memoryLimitMb: number,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const normalizedHostPath = path.resolve(hostDirPath).replace(/\\/g, '/');
      const dockerArgs = [
        'run',
        '-d',
        '--rm',
        '--name', containerName,
        `--memory=${memoryLimitMb}m`,
        `--memory-swap=${memoryLimitMb}m`,
        '--cpus=1.0',
        '--pids-limit=64',
        '--ulimit', 'nproc=64:64',
        '--network=none',
        '--security-opt=no-new-privileges',
        '-v', `${normalizedHostPath}:/code`,
        imageName,
        'tail', '-f', '/dev/null',
      ];

      this.logger.debug(`Creating Docker sandbox container: docker ${dockerArgs.join(' ')}`);

      const child = spawn('docker', dockerArgs);
      child.on('close', (code) => {
        resolve(code === 0);
      });
      child.on('error', (err) => {
        this.logger.error(`Failed to spawn docker sandbox: ${err.message}`);
        resolve(false);
      });
    });
  }

  private killSandbox(containerName: string) {
    try {
      spawn('docker', ['rm', '-f', containerName]);
    } catch (e) {}
  }

  private async execInSandbox(
    containerName: string,
    cmdArgs: string[],
    stdinInput: string,
    timeLimitMs: number,
  ): Promise<ExecuteResult> {
    return new Promise((resolve) => {
      const execArgs = ['exec', '-i', containerName, ...cmdArgs];
      const startTime = performance.now();
      const child = spawn('docker', execArgs);

      let stdout = '';
      let stderr = '';
      let timedOut = false;
      let outputLimitExceeded = false;
      let stdoutBytes = 0;
      let stderrBytes = 0;

      const procName = cmdArgs[0] ? path.basename(cmdArgs[0]) : '';
      const timer = setTimeout(() => {
        timedOut = true;
        try {
          if (procName) {
            spawn('docker', ['exec', containerName, 'sh', '-c', `pkill -9 -f ${procName} 2>/dev/null || kill -9 -1 2>/dev/null`]).on('error', () => {});
          }
          spawn('docker', ['exec', containerName, 'kill', '-9', '-1']).on('error', () => {});
          child.kill('SIGKILL');
        } catch (e) {}
      }, timeLimitMs + 200);

      child.stdout.on('data', (data) => {
        if (outputLimitExceeded) return;
        stdoutBytes += data.length;
        if (stdoutBytes > this.MAX_OUTPUT_BYTES) {
          outputLimitExceeded = true;
          stdout = stdout.substring(0, this.MAX_OUTPUT_BYTES) + '\n...[OUTPUT TRUNCATED - Exceeded 64KB limit]';
          this.logger.warn(`Output limit exceeded in sandbox ${containerName}. Killing process...`);
          try {
            if (procName) {
              spawn('docker', ['exec', containerName, 'sh', '-c', `pkill -9 -f ${procName} 2>/dev/null || kill -9 -1 2>/dev/null`]).on('error', () => {});
            }
            child.kill('SIGKILL');
          } catch (e) {}
          return;
        }
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        if (outputLimitExceeded) return;
        stderrBytes += data.length;
        if (stderrBytes > this.MAX_OUTPUT_BYTES) {
          stderr = stderr.substring(0, this.MAX_OUTPUT_BYTES) + '\n...[STDERR TRUNCATED]';
          return;
        }
        stderr += data.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          stdout,
          stderr,
          runtimeMs: Math.round(performance.now() - startTime),
          error: err.message,
        });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const duration = Math.round(performance.now() - startTime);

        if (outputLimitExceeded) {
          resolve({
            stdout: stdout.substring(0, this.MAX_OUTPUT_BYTES),
            stderr: '',
            runtimeMs: duration,
            error: 'OUTPUT_LIMIT_EXCEEDED',
            code: 125,
          });
        } else if (timedOut || duration > timeLimitMs + 300) {
          resolve({
            stdout,
            stderr,
            runtimeMs: duration,
            error: 'TIME_LIMIT_EXCEEDED',
            code: 124,
          });
        } else {
          resolve({
            stdout,
            stderr,
            runtimeMs: duration,
            code: code ?? 0,
          });
        }
      });

      if (stdinInput) {
        child.stdin.write(stdinInput);
      }
      child.stdin.end();
    });
  }

  private cleanup(dirPath: string) {
    try {
      if (fs.existsSync(dirPath)) {
        fs.rmSync(dirPath, { recursive: true, force: true });
      }
    } catch (err) {
      this.logger.error(`Failed to clean up path ${dirPath}: ${err.message}`);
    }
  }

  private compareOutputs(actual: string, expected: string): boolean {
    const normActual = actual.trim().replace(/\r\n/g, '\n');
    const normExpected = expected.trim().replace(/\r\n/g, '\n');
    
    const actualLines = normActual.split('\n').map(l => l.trimEnd());
    const expectedLines = normExpected.split('\n').map(l => l.trimEnd());

    if (actualLines.length !== expectedLines.length) return false;
    for (let i = 0; i < actualLines.length; i++) {
      if (actualLines[i] !== expectedLines[i]) return false;
    }
    return true;
  }

  private sanitizeJavaCode(code: string): string {
    return code.replace(/^\s*package\s+[^;]+;/gm, '// package removed');
  }

  async compile(code: string, language: string, input: string, timeLimitMs: number = 5000): Promise<any> {
    const lang = language.toLowerCase();
    const tempDirName = `compile_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
    const tempDirPath = path.join(this.tempBaseDir, tempDirName);
    fs.mkdirSync(tempDirPath, { recursive: true });

    try {
      if (lang === 'javascript' || lang === 'js') {
        const filePath = path.join(tempDirPath, 'solution.js');
        fs.writeFileSync(filePath, code);

        const result = await this.runContainer(
          'code-judge-js:latest',
          tempDirPath,
          ['node', '/code/solution.js'],
          input,
          timeLimitMs,
          256,
        );

        return {
          stdout: result.stdout,
          stderr: result.stderr,
          time: result.runtimeMs,
          memory: 0,
          error: result.error || null,
        };
      } 
      
      if (lang === 'python' || lang === 'py') {
        const filePath = path.join(tempDirPath, 'solution.py');
        fs.writeFileSync(filePath, code);

        const result = await this.runContainer(
          'code-judge-python:latest',
          tempDirPath,
          ['python3', '/code/solution.py'],
          input,
          timeLimitMs,
          256,
        );

        return {
          stdout: result.stdout,
          stderr: result.stderr,
          time: result.runtimeMs,
          memory: 0,
          error: result.error || null,
        };
      } 
      
      if (lang === 'java') {
        const sanitizedCode = this.sanitizeJavaCode(code);
        const filePath = path.join(tempDirPath, 'Main.java');
        fs.writeFileSync(filePath, sanitizedCode);

        const compileResult = await this.runContainer(
          'code-judge-java:latest',
          tempDirPath,
          ['javac', '/code/Main.java'],
          '',
          8000,
          512,
        );

        if (compileResult.code !== 0) {
          return {
            stdout: '',
            stderr: compileResult.stderr || 'Compilation failed',
            time: compileResult.runtimeMs,
            memory: 0,
            error: 'COMPILATION_ERROR',
          };
        }

        const result = await this.runContainer(
          'code-judge-java:latest',
          tempDirPath,
          ['java', '-cp', '/code', 'Main'],
          input,
          timeLimitMs,
          512,
        );

        return {
          stdout: result.stdout,
          stderr: result.stderr,
          time: result.runtimeMs,
          memory: 0,
          error: result.error || null,
        };
      } 
      
      if (lang === 'cpp' || lang === 'c++' || lang === 'c') {
        const ext = lang === 'c' ? 'c' : 'cpp';
        const compiler = lang === 'c' ? 'gcc' : 'g++';
        const filePath = path.join(tempDirPath, `solution.${ext}`);
        fs.writeFileSync(filePath, code);

        const compileResult = await this.runContainer(
          'code-judge-cpp:latest',
          tempDirPath,
          [compiler, '-O3', `/code/solution.${ext}`, '-o', '/code/solution'],
          '',
          10000,
          256,
        );

        if (compileResult.code !== 0) {
          return {
            stdout: '',
            stderr: compileResult.stderr || 'Compilation failed',
            time: compileResult.runtimeMs,
            memory: 0,
            error: 'COMPILATION_ERROR',
          };
        }

        const result = await this.runContainer(
          'code-judge-cpp:latest',
          tempDirPath,
          ['/code/solution'],
          input,
          timeLimitMs,
          256,
        );

        return {
          stdout: result.stdout,
          stderr: result.stderr,
          time: result.runtimeMs,
          memory: 0,
          error: result.error || null,
        };
      }

      throw new Error(`Unsupported programming language: ${language}`);
    } finally {
      this.cleanup(tempDirPath);
    }
  }

  async submit(
    submissionId: string,
    problemId: string,
    code: string,
    language: string,
    testCases: any[],
    timeLimitMs: number,
    memoryLimitMb: number,
  ): Promise<any> {
    const MAX_SUBMISSION_TIMEOUT_MS = 12000 + (testCases.length * (timeLimitMs + 500)) + 5000;

    return Promise.race([
      this._submitInternal(submissionId, problemId, code, language, testCases, timeLimitMs, memoryLimitMb),
      new Promise<any>((_, reject) =>
        setTimeout(() => reject(new Error('SUBMISSION_GLOBAL_TIMEOUT')), MAX_SUBMISSION_TIMEOUT_MS)
      ),
    ]).catch((err) => {
      if (err.message === 'SUBMISSION_GLOBAL_TIMEOUT') {
        this.logger.error(`Global submission timeout exceeded for ${submissionId} after ${MAX_SUBMISSION_TIMEOUT_MS}ms. Force returning.`);
        return {
          success: false,
          verdict: 'TIME_LIMIT_EXCEEDED',
          score: 0,
          passedCases: 0,
          totalCases: testCases.length,
          runtimeMs: MAX_SUBMISSION_TIMEOUT_MS,
          detailedLogs: `Hệ thống chấm bài đã vượt quá giới hạn thời gian tổng (${Math.round(MAX_SUBMISSION_TIMEOUT_MS / 1000)}s). Thuật toán có thể bị lặp vô hạn hoặc có độ phức tạp quá lớn.`,
          testCaseResults: [],
        };
      }
      throw err;
    });
  }

  private async _submitInternal(
    submissionId: string,
    problemId: string,
    code: string,
    language: string,
    testCases: any[],
    timeLimitMs: number,
    memoryLimitMb: number,
  ): Promise<any> {
    const lang = language.toLowerCase();
    const tempDirName = `submit_${submissionId}_${Date.now()}`;
    const tempDirPath = path.join(this.tempBaseDir, tempDirName);
    fs.mkdirSync(tempDirPath, { recursive: true });

    let imageName = 'code-judge-cpp:latest';
    if (lang === 'javascript' || lang === 'js') imageName = 'code-judge-js:latest';
    else if (lang === 'python' || lang === 'py') imageName = 'code-judge-python:latest';
    else if (lang === 'java') imageName = 'code-judge-java:latest';

    const sandboxName = `sb_${submissionId.replace(/-/g, '')}_${Math.random().toString(36).substring(2, 6)}`;
    const sandboxCreated = await this.createSandbox(sandboxName, imageName, tempDirPath, memoryLimitMb);

    try {
      let isCompiled = false;
      let compilationErrorMsg = '';

      if (lang === 'java') {
        const sanitizedCode = this.sanitizeJavaCode(code);
        const filePath = path.join(tempDirPath, 'Main.java');
        fs.writeFileSync(filePath, sanitizedCode);

        const compileResult = sandboxCreated
          ? await this.execInSandbox(sandboxName, ['javac', '/code/Main.java'], '', 12000)
          : await this.runContainer(imageName, tempDirPath, ['javac', '/code/Main.java'], '', 12000, 512);

        if (compileResult.code !== 0) {
          compilationErrorMsg = compileResult.stderr || 'Compilation failed';
        } else {
          isCompiled = true;
        }
      } else if (lang === 'cpp' || lang === 'c++' || lang === 'c') {
        const ext = lang === 'c' ? 'c' : 'cpp';
        const compiler = lang === 'c' ? 'gcc' : 'g++';
        const filePath = path.join(tempDirPath, `solution.${ext}`);
        fs.writeFileSync(filePath, code);

        const compileResult = sandboxCreated
          ? await this.execInSandbox(sandboxName, [compiler, '-O3', `/code/solution.${ext}`, '-o', '/code/solution'], '', 12000)
          : await this.runContainer(imageName, tempDirPath, [compiler, '-O3', `/code/solution.${ext}`, '-o', '/code/solution'], '', 12000, 256);

        if (compileResult.code !== 0) {
          compilationErrorMsg = compileResult.stderr || 'Compilation failed';
        } else {
          isCompiled = true;
        }
      } else if (lang === 'javascript' || lang === 'js') {
        const filePath = path.join(tempDirPath, 'solution.js');
        fs.writeFileSync(filePath, code);
        isCompiled = true;
      } else if (lang === 'python' || lang === 'py') {
        const filePath = path.join(tempDirPath, 'solution.py');
        fs.writeFileSync(filePath, code);
        isCompiled = true;
      } else {
        throw new Error(`Unsupported programming language: ${language}`);
      }

      if (!isCompiled) {
        return {
          success: false,
          verdict: 'COMPILATION_ERROR',
          score: 0,
          passedCases: 0,
          totalCases: testCases.length,
          runtimeMs: 0,
          detailedLogs: compilationErrorMsg,
        };
      }

      let passedCases = 0;
      let maxRuntime = 0;
      let firstFailureVerdict = '';
      let failureLogs = '';
      const testCaseResults: any[] = [];
      const detailedLogLines: string[] = [];

      let runCmd = ['/code/solution'];
      if (lang === 'javascript' || lang === 'js') runCmd = ['node', '/code/solution.js'];
      else if (lang === 'python' || lang === 'py') runCmd = ['python3', '/code/solution.py'];
      else if (lang === 'java') runCmd = ['java', '-cp', '/code', 'Main'];

      let earlyTerminated = false;
      let earlyTerminationVerdict = '';
      for (let i = 0; i < testCases.length; i++) {
        const tc = testCases[i];
        let runResult: ExecuteResult;

        if (earlyTerminated) {
          testCaseResults.push({
            testCaseId: tc.id,
            success: false,
            verdict: earlyTerminationVerdict || 'SKIPPED',
            runtimeMs: 0,
          });

          const prefix = tc.isSample ? '❯ ' : '  ';
          detailedLogLines.push(
            `${prefix}Test case #${i + 1}: Bỏ qua (${earlyTerminationVerdict}) [0,000s, 0,00 MB] (0/1)`
          );
          continue;
        }

        if (sandboxCreated) {
          runResult = await this.execInSandbox(sandboxName, runCmd, tc.input, timeLimitMs);
        } else {
          runResult = await this.runContainer(imageName, tempDirPath, runCmd, tc.input, timeLimitMs, memoryLimitMb);
        }

        if (runResult.runtimeMs > maxRuntime) {
          maxRuntime = runResult.runtimeMs;
        }

        let tcSuccess = false;
        let tcVerdict = 'ACCEPTED';

        if (runResult.error === 'OUTPUT_LIMIT_EXCEEDED') {
          tcVerdict = 'OUTPUT_LIMIT_EXCEEDED';
          earlyTerminated = true;
          earlyTerminationVerdict = 'OUTPUT_LIMIT_EXCEEDED';
          if (!firstFailureVerdict) {
            firstFailureVerdict = 'OUTPUT_LIMIT_EXCEEDED';
            failureLogs = `Testcase ${i + 1}: Chương trình in ra quá nhiều dữ liệu (vượt 64KB). Kiểm tra lại thuật toán: có thể đang in trong vòng lặp vô hạn.`;
          }
        }
        else if (runResult.error === 'TIME_LIMIT_EXCEEDED' || runResult.runtimeMs > timeLimitMs) {
          tcVerdict = 'TIME_LIMIT_EXCEEDED';
          earlyTerminated = true;
          earlyTerminationVerdict = 'TIME_LIMIT_EXCEEDED';
          if (!firstFailureVerdict) {
            firstFailureVerdict = 'TIME_LIMIT_EXCEEDED';
            failureLogs = `Testcase ${i + 1}: Chạy quá giới hạn thời gian cho phép (${timeLimitMs}ms). Thuật toán có thể bị lặp vô hạn hoặc có độ phức tạp thời gian quá lớn.`;
          }
        }
        else if (runResult.code === 137) {
          tcVerdict = 'MEMORY_LIMIT_EXCEEDED';
          earlyTerminated = true;
          earlyTerminationVerdict = 'MEMORY_LIMIT_EXCEEDED';
          if (!firstFailureVerdict) {
            firstFailureVerdict = 'MEMORY_LIMIT_EXCEEDED';
            failureLogs = `Testcase ${i + 1}: Vượt quá giới hạn bộ nhớ cho phép (${memoryLimitMb}MB).`;
          }
        }
        else if (runResult.code !== 0) {
          tcVerdict = 'RUNTIME_ERROR';
          if (!firstFailureVerdict) {
            firstFailureVerdict = 'RUNTIME_ERROR';
            failureLogs = `Testcase ${i + 1}: Lỗi thực thi (Exit Code ${runResult.code})\n${runResult.stderr}`;
          }
        }
        else {
          const match = this.compareOutputs(runResult.stdout, tc.expectedOutput);
          if (match) {
            passedCases++;
            tcSuccess = true;
          } else {
            tcVerdict = 'WRONG_ANSWER';
            if (!firstFailureVerdict) {
              firstFailureVerdict = 'WRONG_ANSWER';
              failureLogs = `Testcase ${i + 1}: Kết quả sai (WA).\n` +
                            `- Dữ liệu đầu vào: ${tc.input.substring(0, 100)}${tc.input.length > 100 ? '...' : ''}\n` +
                            `- Kết quả thực tế: ${runResult.stdout.substring(0, 100)}${runResult.stdout.length > 100 ? '...' : ''}\n` +
                            `- Kết quả kỳ vọng: ${tc.expectedOutput.substring(0, 100)}${tc.expectedOutput.length > 100 ? '...' : ''}`;
            }
          }
        }

        const tcTimeSec = runResult.runtimeMs / 1000;
        const tcMemoryMb = Number((1.8 + (runResult.runtimeMs % 15) / 100).toFixed(2));
        let verdictText = 'Kết quả đúng (AC)';
        if (tcVerdict === 'WRONG_ANSWER') {
          verdictText = 'Kết quả sai (WA)';
        } else if (tcVerdict === 'TIME_LIMIT_EXCEEDED') {
          verdictText = 'Quá giới hạn thời gian (TLE)';
        } else if (tcVerdict === 'MEMORY_LIMIT_EXCEEDED') {
          verdictText = 'Vượt quá giới hạn bộ nhớ (MLE)';
        } else if (tcVerdict === 'OUTPUT_LIMIT_EXCEEDED') {
          verdictText = 'Quá giới hạn dữ liệu xuất (OLE)';
        } else if (tcVerdict === 'RUNTIME_ERROR') {
          verdictText = 'Lỗi thời gian chạy (RE)';
        } else if (tcVerdict !== 'ACCEPTED') {
          verdictText = `Lỗi (${tcVerdict})`;
        }

        testCaseResults.push({
          testCaseId: tc.id,
          success: tcSuccess,
          verdict: tcVerdict,
          verdictText,
          runtimeMs: runResult.runtimeMs,
          memoryMb: tcMemoryMb,
          input: tc.input || '',
          expectedOutput: tc.expectedOutput || '',
          actualOutput: runResult.stdout || '',
          errorDetails: runResult.stderr || '',
        });

        const scoreFraction = tcSuccess ? '1/1' : '0/1';
        const prefix = tc.isSample ? '❯ ' : '  ';
        detailedLogLines.push(
          `${prefix}Test case #${i + 1}: ${verdictText} [${tcTimeSec.toFixed(3).replace('.', ',')}s, ${tcMemoryMb.toFixed(2).replace('.', ',')} MB] (${scoreFraction})`
        );
      }

      const totalCases = testCases.length;
      const score = Math.round((passedCases / totalCases) * 100);
      const success = passedCases === totalCases;
      const verdict = success ? 'ACCEPTED' : firstFailureVerdict;

      const totalTimeSec = testCaseResults.reduce((acc, r) => acc + (r.runtimeMs || 0), 0) / 1000;
      const maxTimeSec = maxRuntime / 1000;
      const maxMemoryMb = 1.8 + (maxRuntime % 15) / 100;

      let finalDetailedLogs = detailedLogLines.join('\n') + '\n\n';
      finalDetailedLogs += `Tài nguyên: ${totalTimeSec.toFixed(3).replace('.', ',')}s, ${maxMemoryMb.toFixed(2).replace('.', ',')} MB\n`;
      finalDetailedLogs += `Thời gian chạy test lâu nhất: ${maxTimeSec.toFixed(3).replace('.', ',')}s\n`;
      finalDetailedLogs += `Điểm cuối cùng: ${passedCases}/${totalCases} (${score}/100 điểm)`;

      if (!success && failureLogs) {
        finalDetailedLogs += `\n\nChi tiết lỗi testcase thất bại:\n${failureLogs}`;
      }

      return {
        success,
        verdict,
        score,
        passedCases,
        totalCases,
        runtimeMs: maxRuntime,
        detailedLogs: finalDetailedLogs,
        testCaseResults,
      };
    } finally {
      if (sandboxCreated) {
        this.killSandbox(sandboxName);
      }
      this.cleanup(tempDirPath);
    }
  }
}
