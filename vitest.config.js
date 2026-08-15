import { defineConfig } from 'vitest/config';

// 单元测试运行于 Node 环境：所有被测模块必须是无 DOM 依赖的纯逻辑。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    reporters: ['default'],
  },
});
