import * as vscode from 'vscode';

export class CosecFixProvider implements vscode.CodeActionProvider {
  public static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix];

  provideCodeActions(document: vscode.TextDocument, range: vscode.Range | vscode.Selection): vscode.ProviderResult<vscode.CodeAction[]> {
    const diagnostics = vscode.languages.getDiagnostics(document.uri).filter(d => d.source === 'cosec' && d.range.intersection(range));
    if (!diagnostics.length) return [];

    const actions: vscode.CodeAction[] = [];
    for (const diag of diagnostics) {
      const ruleId = diag.code as string;
      // only implement autofix for hardcoded-secret style rules (heuristic)
      if (/secret|hardcoded|api_key|password|token/i.test(ruleId + ' ' + diag.message)) {
        const title = 'Cosec: Replace hardcoded secret with environment variable';
        const action = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);
        action.diagnostics = [diag];
        action.isPreferred = true;
        action.command = {
          title,
          command: 'cosec.applySecretFix',
          arguments: [document.uri, diag.range]
        };
        actions.push(action);
      } else {
        // offer non-destructive suggestion action
        const title = `Cosec: Suggest fix for ${ruleId}`;
        const action = new vscode.CodeAction(title, vscode.CodeActionKind.QuickFix);
        action.diagnostics = [diag];
        action.command = {
          title,
          command: 'cosec.showSuggestion',
          arguments: [diag.message]
        };
        actions.push(action);
      }
    }
    return actions;
  }
}
