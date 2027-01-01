import { defineConfig } from 'kubb';
import { pluginTs } from '@kubb/plugin-ts';

export default defineConfig({
  input: '../backend/docs/openapi.yaml',
  output: {
    path: './src/api/generated',
    clean: true,
  },
  plugins: [
    pluginTs({
      output: { path: 'types', barrel: { type: 'all' } },
      operations: 'export',
    }),
  ],
});
