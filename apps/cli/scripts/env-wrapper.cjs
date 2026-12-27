#!/usr/bin/env node
/**
 * Cross-platform environment wrapper for haloHive CLI
 * Sets HALOHIVE_HOME_DIR and provides visual feedback
 *
 * Usage: node scripts/env-wrapper.js <variant> <command> [...args]
 *
 * Variants:
 *   - stable: Production-ready version using ~/.halohive/
 *   - dev: Development version using ~/.halohive-dev/
 *
 * Examples:
 *   node scripts/env-wrapper.js stable daemon start
 *   node scripts/env-wrapper.js dev auth login
 */

const { spawn } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

const VARIANTS = {
  stable: {
    homeDir: path.join(os.homedir(), '.halohive'),
    color: '\x1b[32m', // Green
    label: '✅ STABLE',
    serverUrl: process.env.HALOHIVE_SERVER_URL || 'http://localhost:3005'
  },
  dev: {
    homeDir: path.join(os.homedir(), '.halohive-dev'),
    color: '\x1b[33m', // Yellow
    label: '🔧 DEV',
    serverUrl: process.env.HALOHIVE_SERVER_URL || 'http://localhost:3005'
  }
};

const variant = process.argv[2];
const command = process.argv[3];
const args = process.argv.slice(4);

if (!variant || !VARIANTS[variant]) {
  console.error('Usage: node scripts/env-wrapper.js <stable|dev> <command> [...args]');
  console.error('');
  console.error('Variants:');
  console.error('  stable - Production-ready version (data: ~/.halohive/)');
  console.error('  dev    - Development version (data: ~/.halohive-dev/)');
  console.error('');
  console.error('Examples:');
  console.error('  node scripts/env-wrapper.js stable daemon start');
  console.error('  node scripts/env-wrapper.js dev auth login');
  process.exit(1);
}

if (!command) {
  console.error('Usage: node scripts/env-wrapper.js <stable|dev> <command> [...args]');
  console.error('');
  console.error('Examples:');
  console.error('  node scripts/env-wrapper.js stable daemon start');
  console.error('  node scripts/env-wrapper.js dev auth login');
  process.exit(1);
}

const config = VARIANTS[variant];

// Create home directory if it doesn't exist
if (!fs.existsSync(config.homeDir)) {
  fs.mkdirSync(config.homeDir, { recursive: true });
}

// Visual feedback
console.log(`${config.color}${config.label}\x1b[0m haloHive CLI (data: ${config.homeDir})`);

// Set environment and execute command
const env = {
  ...process.env,
  HALOHIVE_HOME_DIR: config.homeDir,
  HALOHIVE_SERVER_URL: config.serverUrl,
  HALOHIVE_VARIANT: variant, // For internal validation
};

const binPath = path.join(__dirname, '..', 'bin', 'halohive.mjs');
const proc = spawn('node', [binPath, command, ...args], {
  env,
  stdio: 'inherit',
  shell: process.platform === 'win32'
});

proc.on('exit', (code) => process.exit(code || 0));
