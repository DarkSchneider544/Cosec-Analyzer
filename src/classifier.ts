export type Classification = {
  priority: 'P1' | 'P2' | 'P3';
  cvssScore?: number;       // numeric 0.0 - 10.0 
  cvssVector?: string;      // e.g. "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N" or "AV:N/AC:L/..."
  reason: string;           // "from metadata", "computed from vector", "heuristic (estimated)"
  estimated?: boolean;     
};

let cvssLib: any = null;
try {
  cvssLib = require('cvss'); // npm package 'cvss' (v3) if installed
} catch (e) {
  cvssLib = null;
}

export function classifySemgrepResult(res: any): Classification {
  // Semgrep places rule metadata in extra.metadata often; be defensive
  const meta = (res.extra && res.extra.metadata) ? res.extra.metadata : (res.extra || {});

  // Try common metadata keys for CVSS vector / priority
  const cvssVectorRaw = meta.cvss || meta.CVSS || meta.cvss_vector || meta.cvssVector || undefined;
  const priorityFromMeta = meta.priority || meta.severity || undefined;

  // If CVSS vector is available in metadata, prefer it
  if (cvssVectorRaw) {
    // normalize vector (remove any leading "CVSS:" prefix if present)
    const vec = String(cvssVectorRaw).trim();
    const vecNormalized = vec.startsWith('CVSS') ? vec.split(/[:\s]/).slice(1).join('/') : vec;

    const numeric = computeCvssNumeric(vecNormalized);
    const priority = normalizePriority(priorityFromMeta) || (numeric ? priorityFromCvss(numeric) : heuristicPriorityFromRuleId(res.ruleId || res.message || '') );

    return {
      priority,
      cvssVector: vecNormalized,
      cvssScore: numeric,
      reason: numeric ? 'cvss vector provided by rule metadata (numeric computed)' : 'cvss vector provided by rule metadata',
      estimated: !numeric // mark estimated if we couldn't compute numeric (no lib)
    };
  }

  // If priority explicitly provided by metadata, use it
  if (priorityFromMeta) {
    const p = normalizePriority(priorityFromMeta) || heuristicPriorityFromRuleId(res.ruleId || res.message || '');
    return {
      priority: p,
      reason: 'priority provided by rule metadata',
      estimated: false
    };
  }

  // Fallback: heuristic classification (estimated)
  return heuristicClassification(res);
}

function computeCvssNumeric(vector: string): number | undefined {
  if (!vector) return undefined;
  if (!cvssLib) return undefined;

  try {
    // cvssLib.getScore expects a vector like "AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N" (v3)
    const score = cvssLib.getScore(vector);
    if (typeof score === 'number') return Math.round(score * 10) / 10;
  } catch (e) {
    // swallow and fallback
  }
  return undefined;
}

/* map numeric CVSS to priority */
function priorityFromCvss(score: number): 'P1'|'P2'|'P3' {
  if (score >= 9.0) return 'P1';
  if (score >= 7.0) return 'P1';
  if (score >= 5.0) return 'P2';
  return 'P3';
}

/* normalize metadata priority tokens to P1/P2/P3 */
function normalizePriority(p: any): 'P1'|'P2'|'P3'|undefined {
  if (!p) return undefined;
  const s = String(p).toUpperCase();
  if (s === 'P1' || s === 'CRITICAL' || s === 'HIGH' || s === 'SEVERE') return 'P1';
  if (s === 'P2' || s === 'MEDIUM') return 'P2';
  if (s === 'P3' || s === 'LOW') return 'P3';
  return undefined;
}

/* Heuristic fallback (your previous logic) */
function heuristicClassification(res: any): Classification {
  const id = (res.ruleId || '').toLowerCase();
  const msg = (res.message || '').toLowerCase();

  const text = id + ' ' + msg;
  const isSecret = /secret|api_key|password|credential|token/.test(text);
  const isAuthMissing = /auth|authorization|access control|permission|unauthor/.test(text);
  const isOutdatedLib = /outdated|deprecated|version|vulnerable|cve/.test(text);
  const isSql = /sql|query|select.*from|injection/.test(text);
  const isRce = /rce|exec|system\(|popen|eval\(/.test(text);

  let score = 3.0;
  if (isRce) score = 9.5;
  else if (isSql) score = 8.5;
  else if (isSecret) score = 8.0;
  else if (isAuthMissing) score = 7.0;
  else if (isOutdatedLib) score = 5.0;

  if (/public|exposed|github|pastebin|console/.test(msg)) score = Math.min(10, score + 1.0);

  const priority = (score >= 8.0) ? 'P1' : (score >= 5.0) ? 'P2' : 'P3';

  return {
    priority,
    cvssScore: +score.toFixed(1),
    reason: 'heuristic classification (estimated)',
    estimated: true
  };
}

/* Minimal fallback mapping to P1/P2/P3 from rule id */
function heuristicPriorityFromRuleId(ruleId: string): 'P1'|'P2'|'P3' {
  const id = (ruleId || '').toLowerCase();
  if (/secret|auth|injection|rce|remote|xss/.test(id)) return 'P1';
  if (/outdated|deprecated|weak-crypto/.test(id)) return 'P2';
  return 'P3';
}
