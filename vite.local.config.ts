// Local development only. AppDeploy builds with vite.config.ts and injects the real @appdeploy/client.
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

export default mergeConfig(
  base,
  defineConfig({
    resolve: { alias: { '@appdeploy/client': fileURLToPath(new URL('./types/appdeploy-client-local.ts', import.meta.url)) } },
  }),
);
