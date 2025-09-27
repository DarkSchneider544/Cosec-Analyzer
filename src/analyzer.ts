import * as vscode from 'vscode';
import { SemgrepResult } from './semgrepRunner';
import { classifySemgrepResult } from './classifier';

export function resultsToDiagnostics(results: SemgrepResult[], doc: vscode.TextDocument): vscode.Diagnostic[] {
  const diagnostics: vscode.Diagnostic[] = [];

  for (const r of results) {
    // Only include issues for this document path
    const filePath = doc.uri.fsPath;
    if (!r.filePath || filePath !== r.filePath && !r.filePath.endsWith(pathSuffix(filePath))) {
      // skip results not matching this file (path mismatch handling)
      continue;
    }

    // compute range (Semgrep lines are 1-based)
    const startLine = Math.max(0, (r.startLine || 1) - 1);
    const endLine = Math.max(startLine, (r.endLine || r.startLine || 1) - 1);
    const startCol = (r.startCol && r.startCol > 0) ? r.startCol - 1 : 0;
    const endCol = (r.endCol && r.endCol > 0) ? r.endCol - 1 : Number.MAX_SAFE_INTEGER;

    const range = new vscode.Range(startLine, startCol, endLine, Math.min(endCol, doc.lineAt(endLine).text.length));

    // classification (priority + cvss)
    const cls = classifySemgrepResult(r);

    const severity = (r.severity || 'WARNING').toUpperCase();
    const diagSeverity = severity === 'ERROR' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;

    let message = `${r.message} (rule: ${r.ruleId})`;
    if (cls.cvssVector) message += ` CVSS: ${cls.cvssVector}`;
    if (cls.cvssScore) message += ` estimated-CVSS: ${cls.cvssScore}`;
    message += ` [Priority: ${cls.priority}]`;

    const diagnostic = new vscode.Diagnostic(range, message, diagSeverity);
    diagnostic.source = 'cosec';
    diagnostic.code = r.ruleId;
    // Attach classification in related info for code actions or details
    (diagnostic as any).classification = cls;

    diagnostics.push(diagnostic);
  }

  return diagnostics;
}

function pathSuffix(filePath: string): string {
  // return last 3 path segments to compare suffixes
  const parts = filePath.split(/[\\/]+/);
  return parts.slice(-3).join('/');
}
