import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'personal-website',
    compatibilityDate: '2026-12-01',
    domains: ['chinmayjha.com', 'www.chinmayjha.com'],
  },
});
