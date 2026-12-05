const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const rootEnvPath = resolve(__dirname, '../../.env');
if (existsSync(rootEnvPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(rootEnvPath);
  } catch {
    // Ignore malformed or restricted .env files.
  }
}

const config = getDefaultConfig(__dirname);

module.exports = config;
