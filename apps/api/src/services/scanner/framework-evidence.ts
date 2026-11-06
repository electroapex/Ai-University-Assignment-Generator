import type { FrameworkEvidence } from './scan-types.js';
import type { ManifestInfo } from './scan-types.js';

const FRAMEWORK_RULES: Array<{
  name: string;
  dependencyPatterns: RegExp[];
  configFiles: string[];
  confidence: 'high' | 'medium' | 'low';
}> = [
  {
    name: 'React',
    dependencyPatterns: [/^react$/, /^react-dom$/, /^@types\/react$/, /^@types\/react-dom$/],
    configFiles: ['next.config.js', 'next.config.ts', 'next.config.mjs'],
    confidence: 'high',
  },
  {
    name: 'Next.js',
    dependencyPatterns: [/^next$/],
    configFiles: ['next.config.js', 'next.config.ts', 'next.config.mjs'],
    confidence: 'high',
  },
  {
    name: 'Vue',
    dependencyPatterns: [/^vue$/, /^@vue\//, /^nuxt$/],
    configFiles: ['vue.config.js', 'vue.config.ts', 'nuxt.config.js', 'nuxt.config.ts'],
    confidence: 'high',
  },
  {
    name: 'Angular',
    dependencyPatterns: [/^@angular\//],
    configFiles: ['angular.json'],
    confidence: 'high',
  },
  {
    name: 'Express',
    dependencyPatterns: [/^express$/],
    configFiles: [],
    confidence: 'high',
  },
  {
    name: 'FastAPI',
    dependencyPatterns: [/^fastapi$/, /^uvicorn$/],
    configFiles: [],
    confidence: 'high',
  },
  {
    name: 'Django',
    dependencyPatterns: [/^django$/, /^djangorestframework$/],
    configFiles: ['manage.py'],
    confidence: 'high',
  },
  {
    name: 'Flask',
    dependencyPatterns: [/^flask$/],
    configFiles: [],
    confidence: 'high',
  },
  {
    name: 'Spring Boot',
    dependencyPatterns: [/^spring-boot-/, /^org\.springframework/],
    configFiles: [],
    confidence: 'high',
  },
  {
    name: 'Ruby on Rails',
    dependencyPatterns: [/^rails$/, /^activerecord$/],
    configFiles: ['config/routes.rb', 'bin/rails'],
    confidence: 'high',
  },
  {
    name: 'Laravel',
    dependencyPatterns: [/^laravel\//],
    configFiles: ['artisan'],
    confidence: 'high',
  },
  {
    name: 'CMake',
    dependencyPatterns: [],
    configFiles: ['CMakeLists.txt'],
    confidence: 'high',
  },
  {
    name: 'Docker',
    dependencyPatterns: [],
    configFiles: ['Dockerfile', 'docker-compose.yml', 'compose.yaml'],
    confidence: 'high',
  },
  {
    name: 'Vite',
    dependencyPatterns: [/^vite$/, /^@vitejs\//],
    configFiles: ['vite.config.js', 'vite.config.ts'],
    confidence: 'medium',
  },
  {
    name: 'TypeScript',
    dependencyPatterns: [/^typescript$/, /^ts-node$/],
    configFiles: ['tsconfig.json'],
    confidence: 'medium',
  },
  {
    name: 'Tailwind CSS',
    dependencyPatterns: [/^tailwindcss$/],
    configFiles: ['tailwind.config.js', 'tailwind.config.ts'],
    confidence: 'high',
  },
  {
    name: 'ESLint',
    dependencyPatterns: [/^eslint$/, /^@typescript-eslint\//],
    configFiles: ['.eslintrc', '.eslintrc.js', '.eslintrc.json', 'eslint.config.js'],
    confidence: 'medium',
  },
  {
    name: 'Prettier',
    dependencyPatterns: [/^prettier$/],
    configFiles: ['.prettierrc', '.prettierrc.js', '.prettierrc.json'],
    confidence: 'medium',
  },
  {
    name: 'Jest',
    dependencyPatterns: [/^jest$/, /^ts-jest$/, /^babel-jest$/],
    configFiles: ['jest.config.js', 'jest.config.ts'],
    confidence: 'high',
  },
  {
    name: 'Vitest',
    dependencyPatterns: [/^vitest$/],
    configFiles: ['vitest.config.js', 'vitest.config.ts'],
    confidence: 'high',
  },
  {
    name: 'Pytest',
    dependencyPatterns: [/^pytest$/],
    configFiles: ['pytest.ini', 'conftest.py', 'setup.cfg'],
    confidence: 'high',
  },
  {
    name: 'Webpack',
    dependencyPatterns: [/^webpack$/, /^webpack-cli$/],
    configFiles: ['webpack.config.js', 'webpack.config.ts'],
    confidence: 'high',
  },
  {
    name: 'Babel',
    dependencyPatterns: [/^@babel\//],
    configFiles: ['.babelrc', '.babelrc.js', 'babel.config.js'],
    confidence: 'medium',
  },
  {
    name: 'Rust',
    dependencyPatterns: [],
    configFiles: ['Cargo.toml'],
    confidence: 'high',
  },
  {
    name: 'Go',
    dependencyPatterns: [],
    configFiles: ['go.mod'],
    confidence: 'high',
  },
];

export function collectFrameworkEvidence(
  manifests: ManifestInfo[],
  filePaths: string[],
): FrameworkEvidence[] {
  const evidence: FrameworkEvidence[] = [];
  const allDeps = manifests.flatMap(m => m.dependencies);
  const fileSet = new Set(filePaths.map(f => f.split('/').pop() ?? f));

  for (const rule of FRAMEWORK_RULES) {
    const matchedDeps: string[] = [];
    const matchedConfigs: string[] = [];

    for (const dep of allDeps) {
      if (rule.dependencyPatterns.some(p => p.test(dep))) {
        matchedDeps.push(dep);
      }
    }

    for (const configFile of rule.configFiles) {
      if (fileSet.has(configFile)) {
        matchedConfigs.push(configFile);
      }
    }

    if (matchedDeps.length > 0 || matchedConfigs.length > 0) {
      const evidenceItems: string[] = [];
      for (const dep of matchedDeps) {
        evidenceItems.push(`Dependency: ${dep}`);
      }
      for (const config of matchedConfigs) {
        evidenceItems.push(`Config file: ${config}`);
      }

      let confidence = rule.confidence;
      if (matchedDeps.length === 0 || matchedConfigs.length === 0) {
        confidence = 'medium';
      }

      evidence.push({
        name: rule.name,
        confidence,
        evidence: evidenceItems,
      });
    }
  }

  return evidence.sort((a, b) => {
    const order = { high: 0, medium: 1, low: 2 };
    return order[a.confidence] - order[b.confidence];
  });
}
