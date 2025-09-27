// src/semgrepRunner.ts
import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

export type RunOptions = {
  semgrepPath?: string;
  rulesPath?: string;
  timeoutMs?: number;
  extraArgs?: string[];
  verbose?: boolean;
};

export type SemgrepResult = {
  filePath: string;
  startLine: number;
  startCol?: number;
  endLine: number;
  endCol?: number;
  message: string;
  ruleId: string;
  severity?: 'ERROR' | 'WARNING' | 'INFO';
  extra?: any; // keep raw extra from semgrep for metadata
};

function languageToExt(language: string | undefined): string {
  if (!language) {
    return '.txt';
  }
  switch (language.toLowerCase()) {
    case 'python': return '.py';
    case 'javascript':
    case 'typescript': return '.js';
    case 'java': return '.java';
    case 'csharp':
    case 'c#': return '.cs';
    case 'go':
    case 'golang': return '.go';
    case 'ruby': return '.rb';
    default: return '.txt';
  }
}

export async function runSemgrepOnFile(filePath: string, options: RunOptions = {}): Promise<SemgrepResult[]> {
  const semgrepPath = validateSemgrepPath(options.semgrepPath || 'semgrep');
  const rulesPath = options.rulesPath || path.join(__dirname, '..', 'rules');
  const timeoutMs = options.timeoutMs ?? 15000;
  const extraArgs = options.extraArgs ?? [];

  console.log(`Cosec Debug: Running semgrep on ${filePath} with rules at ${rulesPath}`);
  
  // NOTE: do NOT include any --no-gitignore flag here; the runner will handle flag variants.
  const baseArgs = ['--config', rulesPath, '--json', ...extraArgs, filePath];

  return runSemgrepCommand(semgrepPath, baseArgs, timeoutMs, !!options.verbose);
}

function sanitizeFilename(filename: string): string {
  // Remove any path traversal attempts and dangerous characters
  return filename.replace(/[<>:"/\\|?*]/g, '').replace(/\.\./g, '');
}

function validateSemgrepPath(semgrepPath: string): string {
  // Only allow alphanumeric, hyphens, underscores, dots, slashes, and backslashes for paths
  const sanitized = semgrepPath.replace(/[^a-zA-Z0-9\-_./\\:]/g, '');
  // Ensure it's either just 'semgrep' or a valid path
  if (sanitized !== 'semgrep' && !sanitized.includes('semgrep')) {
    throw new Error('Invalid semgrep path provided');
  }
  return sanitized;
}

export async function runSemgrepOnText(text: string, language: string | undefined, options: RunOptions = {}): Promise<SemgrepResult[]> {
  const ext = languageToExt(language);
  const safeFilename = sanitizeFilename(`cosec-${Date.now()}${ext}`);
  const tmpFile = path.join(os.tmpdir(), safeFilename);
  try {
    await fs.writeFile(tmpFile, text, 'utf8');
    return await runSemgrepOnFile(tmpFile, options);
  } finally {
    // best-effort cleanup
    fs.unlink(tmpFile).catch(() => {});
  }
}

/**
 * Robust run function:
 * - tries primary args variant (with --no-git-ignore)
 * - if semgrep stderr suggests unknown option, retries fallback (with --no-gitignore)
 */
function runSemgrepCommand(semgrepPath: string, baseArgs: string[], timeoutMs: number, verbose: boolean): Promise<SemgrepResult[]> {
  // helper to run semgrep once with specified args
  const runOnce = (args: string[]) =>
    new Promise<{ stdout: string; stderr: string; code: number | null }>((resolve, reject) => {
      // spawn without shell; spawn handles args safely across platforms
      const child = spawn(semgrepPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });

      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        try { child.kill(); } catch (e) {}
      }, timeoutMs);

      child.stdout.on('data', (d) => { stdout += d.toString(); });
      child.stderr.on('data', (d) => { stderr += d.toString(); });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (timedOut) {
          return reject(new Error(`Semgrep timed out after ${timeoutMs}ms`));
        }
        resolve({ stdout, stderr, code });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`Failed to start semgrep process: ${err.message}. Is semgrep installed and in PATH?`));
      });
    });

  return new Promise(async (resolve, reject) => {
    // Build primary and fallback args variants
    const argsPrimary = [...baseArgs.filter(a => a !== '--no-gitignore' && a !== '--no-git-ignore'), '--no-git-ignore'];
    const argsFallback = [...baseArgs.filter(a => a !== '--no-gitignore' && a !== '--no-git-ignore'), '--no-gitignore'];

    try {
      if (verbose) {
        console.log(`Running semgrep (primary): ${semgrepPath} ${argsPrimary.join(' ')}`);
      }
      const primary = await runOnce(argsPrimary);

      // If primary produced JSON on stdout -> parse it
      if (primary.stdout && primary.stdout.trim()) {
        try {
          const obj = JSON.parse(primary.stdout);
          const results = normalize(obj);
          return resolve(results);
        } catch (err) {
          return reject(new Error(`Failed to parse semgrep JSON (primary). Error: ${err}\nStdout: ${primary.stdout.slice(0,2000)}\nStderr: ${primary.stderr.slice(0,2000)}`));
        }
      }

      // If primary didn't produce stdout, inspect stderr to decide whether to try fallback
      const stderrLower = (primary.stderr || '').toLowerCase();
      if (stderrLower.includes('unknown option') || stderrLower.includes('did you mean') || stderrLower.includes('git-ignore') || stderrLower.includes('no-gitignore')) {
        if (verbose) {
          console.warn('Semgrep primary args failed, attempting fallback args.');
        }
        const fallback = await runOnce(argsFallback);
        if (fallback.stdout && fallback.stdout.trim()) {
          try {
            const obj = JSON.parse(fallback.stdout);
            const results = normalize(obj);
            return resolve(results);
          } catch (err) {
            return reject(new Error(`Failed to parse semgrep JSON (fallback). Error: ${err}\nStdout: ${fallback.stdout.slice(0,2000)}\nStderr: ${fallback.stderr.slice(0,2000)}`));
          }
        } else {
          return reject(new Error(`Semgrep failed with both flag variants.\nPrimary stderr: ${primary.stderr.slice(0,800)}\nFallback stderr: ${fallback.stderr.slice(0,800)}`));
        }
      }

      // No stdout and no clear unknown-option hint -> report primary stderr
      return reject(new Error(`Semgrep failed (exit ${primary.code}). Stderr: ${primary.stderr.slice(0,2000)}`));
    } catch (err: any) {
      return reject(new Error(`Semgrep runner error: ${err?.message ?? String(err)}`));
    }
  });
}

function normalize(json: any): SemgrepResult[] {
  const res: SemgrepResult[] = [];
  if (!json || !Array.isArray(json.results)) {
    console.log('Cosec Debug: No valid results array in JSON:', json);
    return res;
  }
  console.log(`Cosec Debug: Found ${json.results.length} raw results from semgrep`);
  for (const r of json.results) {
    try {
      const normalized = {
        filePath: r.path,
        startLine: r.start?.line ?? r.start?.pos?.line ?? 0,
        startCol: r.start?.col ?? r.start?.pos?.col ?? undefined,
        endLine: r.end?.line ?? r.end?.pos?.line ?? r.start?.line ?? 0,
        endCol: r.end?.col ?? r.end?.pos?.col ?? undefined,
        message: r.extra?.message ?? r.extra?.metavars?.message?.message ?? 'Potential issue',
        ruleId: r.check_id ?? r.extra?.id ?? 'unknown',
        severity: (r.extra?.severity ?? 'warning').toUpperCase(),
        extra: r.extra ?? {}
      };
      console.log('Cosec Debug: Normalized result:', normalized);
      res.push(normalized);
    } catch (e) {
      console.error('Cosec Debug: Error normalizing result:', e);
    }
  }
  console.log(`Cosec Debug: Returning ${res.length} normalized results`);
  return res;
}
