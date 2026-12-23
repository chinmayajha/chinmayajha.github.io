import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'personal-website',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-01',
    domains: ['chinmayjha.com', 'www.chinmayjha.com'],
    assets: { runWorkerFirst: ['/*', '!/assets/*', '!/favicon.svg'] },
    observability: { enabled: true },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: '6e54fd50-5842-42e5-9259-9440cb4f0765', name: 'personal-website-stats' }),
      LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 120, period: 60 } }),
      STATS_KEY: bindings.secret(),
    },
  },
});
