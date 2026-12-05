const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const rootEnvPath = resolve(__dirname, '../../.env');
if (existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(rootEnvPath);
}

const config = getDefaultConfig(__dirname);

module.exports = config;
