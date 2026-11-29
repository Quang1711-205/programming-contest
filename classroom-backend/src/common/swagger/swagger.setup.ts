import { INestApplication, RequestMethod } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { PATH_METADATA, METHOD_METADATA, GUARDS_METADATA } from '@nestjs/common/constants';

const METHOD_MAP: Record<number, string> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
  [RequestMethod.PUT]: 'put',
  [RequestMethod.DELETE]: 'delete',
  [RequestMethod.PATCH]: 'patch',
};

const TAG_DESCRIPTIONS: Record<string, string> = {
  Auth: 'Authentication, JWT Rotation, Student 2-Phase Tokens & Google OAuth',
  Arena: 'Contest Lobby, Active Session Guard, Asynchronous Code Submission & Live Scoreboard',
  Contests: 'Contest Lifecycle Management, Join Codes & Classroom Surveillance',
  Problems: 'Algorithmic, SQL & Frontend Problems, Subtasks & Test Cases',
  Groups: 'Learning Organizations, Group Submissions, Leaderboards & Analytics',
  Students: 'Student Profiles, Excel Batch Import & Account Management',
  Subjects: 'Curriculum Subjects, Topics, Lessons & Progress Tracking',
  Logs: 'Real-time Anti-Cheat Activity Telemetry & System Audit Logs',
  Files: 'MinIO / S3 Object Storage Upload & Streaming Download',
  Chatbot: 'AI Programming Tutor & Streaming Code Assistant',
  Personalization: 'Adaptive Learning Path, Placement Tests & Remedial Exercises',
  AiAgent: 'BKT/DKT Knowledge Tracing & LightGBM Risk Prediction Engine',
  GroupAgent: 'Closed-Loop Pedagogical Agent, Memory & Teacher Oversight',
  TheoryNotebook: 'Personalized Theory Notebook & Socratic Assessment',
};

const ENDPOINT_SCHEMAS: Record<string, any> = {
  'POST /api/auth/login': {
    summary: 'Authenticate Admin, Teacher, or Student with email/username & password',
    example: { email: 'teacher@arena.com', password: 'your_password' },
  },
  'POST /api/auth/refresh': {
    summary: 'Rotate Refresh Token and issue a new Access/Refresh JWT pair',
    example: { refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
  },
  'POST /api/arena/join': {
    summary: 'Phase 1: Validate 12-character one-time Join Code and issue Lobby JWT (IP rate-limited)',
    example: { code: 'H1J8K3F9L5B2' },
  },
  'POST /api/arena/start': {
    summary: 'Phase 2: Exchange Lobby JWT for Dynamic-TTL Contest Session JWT bound to IP & User-Agent',
  },
  'POST /api/arena/submit': {
    summary: 'Enqueue code submission into BullMQ/Redis for isolated Docker Sandbox evaluation',
    example: {
      problemId: '3c741b41-582a-41d1-83c3-95a1ed3c2866',
      language: 'cpp',
      code: '#include <iostream>\nusing namespace std;\nint main() { int a, b; cin >> a >> b; cout << a + b; return 0; }',
      durationSeconds: 120,
    },
  },
  'POST /api/arena/compile': {
    summary: 'Execute custom console tryout in isolated Docker Sandbox (1 vCPU, 256MB RAM)',
    example: {
      language: 'cpp',
      code: '#include <iostream>\nusing namespace std;\nint main() { cout << "Hello World"; return 0; }',
      input: '',
    },
  },
};

function normalizePath(prefix: string, ctrlPath: string, methodPath: string): string {
  const parts = [prefix, ctrlPath, methodPath]
    .map((p) => (p || '').trim().replace(/^\/+|\/+$/g, ''))
    .filter(Boolean);
  const joined = '/' + parts.join('/');
  return joined.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
}

export function buildOpenApiDocument(app: INestApplication) {
  const modulesContainer = app.get(ModulesContainer);
  const paths: Record<string, Record<string, any>> = {};
  const tagsSet = new Set<string>();

  for (const [, moduleRef] of modulesContainer.entries()) {
    for (const [, controllerWrapper] of moduleRef.controllers.entries()) {
      const instance = controllerWrapper.instance;
      const metatype = controllerWrapper.metatype;
      if (!instance || !metatype) continue;

      const rawCtrlPath = Reflect.getMetadata(PATH_METADATA, metatype);
      const ctrlPath = Array.isArray(rawCtrlPath) ? rawCtrlPath[0] : String(rawCtrlPath || '');
      const ctrlName = metatype.name.replace(/Controller$/, '') || 'App';
      tagsSet.add(ctrlName);

      const ctrlGuards = Reflect.getMetadata(GUARDS_METADATA, metatype) || [];
      const prototype = Object.getPrototypeOf(instance);
      const methodNames = Object.getOwnPropertyNames(prototype).filter(
        (name) => name !== 'constructor' && typeof prototype[name] === 'function',
      );

      for (const methodName of methodNames) {
        const methodRef = prototype[methodName];
        const requestMethod: number | undefined = Reflect.getMetadata(METHOD_METADATA, methodRef);
        const rawMethodPath = Reflect.getMetadata(PATH_METADATA, methodRef);
        if (requestMethod === undefined) continue;

        const httpMethod = METHOD_MAP[requestMethod];
        if (!httpMethod) continue;

        const methodPath = Array.isArray(rawMethodPath) ? rawMethodPath[0] : String(rawMethodPath || '');
        const fullPath = normalizePath('api', ctrlPath, methodPath);

        const methodGuards = Reflect.getMetadata(GUARDS_METADATA, methodRef) || [];
        const roles: string[] =
          Reflect.getMetadata('roles', methodRef) || Reflect.getMetadata('roles', metatype) || [];
        const hasAuthGuard = [...ctrlGuards, ...methodGuards].length > 0 || roles.length > 0;

        const paramMatches = Array.from(fullPath.matchAll(/\{([a-zA-Z0-9_]+)\}/g)).map((m) => m[1]);
        const parameters = paramMatches.map((paramName) => ({
          name: paramName,
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: `Identifier for ${paramName}`,
        }));

        const routeKey = `${httpMethod.toUpperCase()} ${fullPath}`;
        const preset = ENDPOINT_SCHEMAS[routeKey];
        const humanizedMethod = methodName
          .replace(/([A-Z])/g, ' $1')
          .replace(/^./, (s) => s.toUpperCase());

        const roleLabel = roles.length > 0 ? ` [Roles: ${roles.join(', ')}]` : '';
        const operation: Record<string, any> = {
          tags: [ctrlName],
          operationId: `${ctrlName}_${methodName}`,
          summary: `${preset?.summary || humanizedMethod}${roleLabel}`,
          parameters,
          responses: {
            '200': {
              description: 'Successful operation',
              content: {
                'application/json': {
                  schema: { type: 'object' },
                },
              },
            },
            ...(hasAuthGuard
              ? {
                  '401': { description: 'Unauthorized - Invalid, expired, or blacklisted JWT' },
                  '403': { description: 'Forbidden - Insufficient role permissions or active session lock' },
                }
              : {}),
          },
        };

        if (hasAuthGuard) {
          operation.security = [{ bearerAuth: [] }];
        }

        if (['post', 'put', 'patch'].includes(httpMethod)) {
          operation.requestBody = {
            required: false,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  ...(preset?.example ? { example: preset.example } : {}),
                },
              },
            },
          };
        }

        if (!paths[fullPath]) {
          paths[fullPath] = {};
        }
        paths[fullPath][httpMethod] = operation;
      }
    }
  }

  const tags = Array.from(tagsSet).map((name) => ({
    name,
    description: TAG_DESCRIPTIONS[name] || `${name} API endpoints`,
  }));

  return {
    openapi: '3.0.3',
    info: {
      title: 'CodeAdapt Arena API Documentation',
      version: '1.0.0',
      description:
        'RESTful API & Asynchronous Judge Engine for CodeAdapt Arena — Programming Competition, Automated Docker Sandbox Code Judging (C, C++, Java, Python, JS), Real-time Anti-Cheat Telemetry & Adaptive Learning Platform.',
      contact: {
        name: 'Nguyen Van Quang',
        url: 'https://codapt.online',
      },
    },
    servers: [
      { url: '/', description: 'Current Server' },
      { url: 'https://codapt.online', description: 'Production Server' },
      { url: 'http://localhost:3008', description: 'Local Development Server' },
    ],
    tags,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Enter Access Token, Contest Session Token (session_token), or Lobby Token (lobby_token)',
        },
      },
    },
    paths,
  };
}

export function setupSwagger(app: INestApplication) {
  const isProd = process.env.NODE_ENV === 'production';
  const enableSwagger = process.env.ENABLE_SWAGGER === 'true' || !isProd;
  if (!enableSwagger) {
    return;
  }

  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance();
  let cachedDoc: any = null;

  instance.get('/api/docs-json', (_req: any, res: any) => {
    if (!cachedDoc) {
      cachedDoc = buildOpenApiDocument(app);
    }
    res.setHeader('Content-Type', 'application/json');
    res.send(cachedDoc);
  });

  instance.get('/api/docs', (_req: any, res: any) => {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CodeAdapt Arena - Swagger API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; }
    .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-standalone-preset.js"></script>
  <script>
    window.onload = function() {
      window.ui = SwaggerUIBundle({
        url: '/api/docs-json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
        displayRequestDuration: true,
        filter: true,
        docExpansion: 'list',
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        layout: 'BaseLayout'
      });
    };
  </script>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  });
}

