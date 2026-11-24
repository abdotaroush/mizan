import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECOMMENDED_FILE_WATCHERS = 524288;
const METRO_PORT = 8081;

async function main() {
  const results = [
    checkNode(),
    checkDependenciesInstalled(),
    checkJava(),
    checkAndroidSdk(),
    checkAndroidDevices(),
    checkFileWatchers(),
    await checkPortFree(METRO_PORT),
  ];
  printReport(results);
  process.exitCode = results.some((result) => result.status === 'FAIL') ? 1 : 0;
}

main();

function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  const supported = (major === 22 && minor >= 13) || (major === 24 && minor >= 3) || major >= 26;
  return {
    name: 'Node.js',
    status: supported ? 'PASS' : 'FAIL',
    detail: `v${process.versions.node} (needs ^22.13, ^24.3 or >=26 for Expo SDK 58)`,
    hint: 'Install Node 22 LTS with nvm: nvm install 22 && nvm use 22. The apt "nodejs" package is usually too old.',
  };
}

function checkDependenciesInstalled() {
  const installed =
    existsSync(path.join(projectRoot, 'node_modules', 'expo')) &&
    existsSync(path.join(projectRoot, 'node_modules', '@mizan', 'shared'));
  return {
    name: 'Dependencies installed',
    status: installed ? 'PASS' : 'FAIL',
    detail: installed ? 'node_modules present' : 'node_modules missing or incomplete',
    hint: 'From the project root run: npm install',
  };
}

function checkJava() {
  const output = runCommand('java', ['-version']);
  const versionLine = output.text.split('\n').find((line) => /version "/.test(line));
  return {
    name: 'Java (JDK)',
    status: output.found ? 'PASS' : 'WARN',
    detail: versionLine ? versionLine.trim() : 'not found',
    hint: 'Only needed for local native builds (expo run:android). Install with: sudo apt install -y openjdk-17-jdk',
  };
}

function checkAndroidSdk() {
  const sdkPath = findAndroidSdkPath();
  return {
    name: 'Android SDK',
    status: sdkPath ? 'PASS' : 'FAIL',
    detail: sdkPath ?? 'ANDROID_HOME / ANDROID_SDK_ROOT not set and ~/Android/Sdk not found',
    hint: 'Install Android Studio, open it once to download the SDK, then add to ~/.bashrc: export ANDROID_HOME=$HOME/Android/Sdk and export PATH=$PATH:$ANDROID_HOME/platform-tools',
  };
}

function checkAndroidDevices() {
  const adbPath = findAdbPath();
  if (!adbPath) {
    return {
      name: 'adb / connected device',
      status: 'FAIL',
      detail: 'adb not found',
      hint: 'Install Android Studio platform-tools and make sure $ANDROID_HOME/platform-tools is on your PATH.',
    };
  }
  const output = runCommand(adbPath, ['devices']);
  const deviceLines = output.text
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean);
  const unauthorized = deviceLines.some((line) => line.endsWith('unauthorized'));
  const ready = deviceLines.filter((line) => line.endsWith('\tdevice') || / device$/.test(line));

  if (unauthorized) {
    return {
      name: 'adb / connected device',
      status: 'WARN',
      detail: 'device is unauthorized',
      hint: 'Unlock the phone and accept the "Allow USB debugging" prompt.',
    };
  }
  return {
    name: 'adb / connected device',
    status: ready.length > 0 ? 'PASS' : 'WARN',
    detail:
      ready.length > 0 ? ready.join('; ') : 'adb works but no device or emulator is connected',
    hint: 'Start an emulator from Android Studio (Device Manager) or connect a phone with USB debugging enabled.',
  };
}

function checkFileWatchers() {
  const limitFile = '/proc/sys/fs/inotify/max_user_watches';
  if (os.platform() !== 'linux' || !existsSync(limitFile)) {
    return { name: 'File watcher limit', status: 'PASS', detail: 'not applicable on this OS' };
  }
  const limit = Number(readFileSync(limitFile, 'utf8').trim());
  return {
    name: 'File watcher limit',
    status: limit >= RECOMMENDED_FILE_WATCHERS ? 'PASS' : 'WARN',
    detail: `${limit} (recommended ${RECOMMENDED_FILE_WATCHERS})`,
    hint: 'Metro can crash with ENOSPC. Fix: echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf && sudo sysctl -p',
  };
}

function checkPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () =>
      resolve({
        name: `Port ${port}`,
        status: 'WARN',
        detail: 'already in use',
        hint: `Another Metro/Expo process may be running. Stop it, or start with: npx expo start --port 8082`,
      }),
    );
    server.once('listening', () =>
      server.close(() => resolve({ name: `Port ${port}`, status: 'PASS', detail: 'free' })),
    );
    server.listen(port, '127.0.0.1');
  });
}

function printReport(results) {
  console.log('\nMizan environment check\n');
  for (const result of results) {
    console.log(`[${result.status}] ${result.name}: ${result.detail}`);
    if (result.status !== 'PASS' && result.hint) console.log(`       -> ${result.hint}`);
  }
  console.log(
    '\nNote: this project uses Expo SDK 58. If the app opens in Expo Go and says the project is ' +
      'incompatible with this version of Expo Go, the Play Store version is older than SDK 58. ' +
      'Run "npx expo start --android" from apps/mobile with an emulator or USB-connected phone ' +
      '(the Expo CLI installs the matching Expo Go), or build a development build.\n',
  );
  const failures = results.filter((result) => result.status === 'FAIL').length;
  console.log(
    failures === 0 ? 'No blocking problems found.' : `${failures} blocking problem(s) found.`,
  );
}

function runCommand(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  const found = !result.error && result.status === 0;
  return { found, text: `${result.stdout ?? ''}\n${result.stderr ?? ''}` };
}

function findAndroidSdkPath() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'Android', 'Sdk'),
  ];
  return candidates.find((candidate) => candidate && existsSync(candidate));
}

function findAdbPath() {
  if (runCommand('adb', ['version']).found) return 'adb';
  const sdkPath = findAndroidSdkPath();
  const sdkAdb = sdkPath ? path.join(sdkPath, 'platform-tools', 'adb') : undefined;
  return sdkAdb && existsSync(sdkAdb) ? sdkAdb : undefined;
}
