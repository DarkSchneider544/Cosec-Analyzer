import * as vscode from 'vscode';
import { runSemgrepOnFile } from './semgrepRunner';
import { resultsToDiagnostics } from './analyzer';
import { CosecFixProvider } from './fixProvider';
import * as path from 'path';


function defaultEnhancements(): string {
  return `
Ensure the generated code:
- Does not hardcode secrets (use environment variables)
- Includes proper authorization & permission checks
- Uses safe, parameterized database calls (no string concat SQL)
- Uses maintained/up-to-date libraries
`.trim();
}

function getSecurityEnhancementsForLanguage(languageId: string | undefined): string {
  if (!languageId) {
    return defaultEnhancements();
  }

  switch (languageId.toLowerCase()) {
    case 'javascript':
    case 'typescript':
      return `
Ensure the generated code (Node.js/JS):
- Avoid hardcoded secrets; use process.env for secrets/config
- Add middleware-based authorization checks for routes (e.g., role check)
- Use parameterized queries / ORM prepared statements (no string concat)
- Validate user input; sanitize where appropriate
- Check package.json for outdated or vulnerable packages
`.trim();

    case 'python':
      return `
Ensure the generated code (Python):
- Avoid hardcoded secrets; use os.environ / dotenv
- Add auth decorators/middleware for route handlers (Flask/Django)
- Use parameterized queries (e.g., DB-API params) — never f-string SQL
- Validate inputs and handle exceptions securely
- Check requirements.txt for outdated packages
`.trim();

    case 'java':
      return `
Ensure the generated code (Java / Spring):
- Do not hardcode credentials; use environment config / vault
- Enforce role-based access checks (Spring Security)
- Use prepared statements or JPA repository methods
- Validate and sanitize inputs; avoid exposing stack traces
- Check pom.xml or build.gradle for vulnerable deps
`.trim();

    case 'go':
    case 'golang':
      return `
Ensure the generated code (Go):
- Do not hardcode secrets; load from env or secure store
- Enforce authorization at handler level (middleware)
- Use database/sql with prepared statements or ORM safely
- Validate input and handle errors explicitly
- Check go.mod for module versions
`.trim();

    case 'csharp':
    case 'c#':
      return `
Ensure the generated code (C# / .NET):
- Avoid hardcoding secrets; use configuration providers / secrets manager
- Use ASP.NET Core authorization attributes/policies
- Use parameterized queries / EF Core safe patterns
- Validate model state and sanitize input
- Check NuGet packages for updates
`.trim();

    case 'ruby':
      return `
Ensure the generated code (Ruby / Rails):
- Avoid hardcoding secrets; use rails credentials or ENV
- Enforce before_action checks for authorization
- Use parameterized queries / ActiveRecord safe methods
- Validate parameters and use strong params
- Check Gemfile.lock for vulnerable gems
`.trim();

    default:
      return defaultEnhancements();
  }
}

export function activate(context: vscode.ExtensionContext) {
  console.log('Cosec active');

  // Diagnostic collection
  const diagnostics = vscode.languages.createDiagnosticCollection('cosec');
  context.subscriptions.push(diagnostics);

  // Register CodeActionProvider
  context.subscriptions.push(vscode.languages.registerCodeActionsProvider(
    { scheme: 'file' },
    new CosecFixProvider(),
    { providedCodeActionKinds: CosecFixProvider.providedCodeActionKinds }
  ));

  // Register manual scan command
  context.subscriptions.push(vscode.commands.registerCommand('cosec.scanCurrentFile', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showInformationMessage('No active editor to scan.');
      return;
    }
    await scanDocument(editor.document, diagnostics);
  }));

  context.subscriptions.push(vscode.commands.registerCommand('cosec.applySecretFix', async (uri: vscode.Uri, range: vscode.Range) => {
    try {
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc);
      const text = doc.getText(range);
      const lang = doc.languageId;
      const envName = guessEnvNameFromText(text);
      const replacement = generateEnvReplacement(lang, envName);
      const edit = new vscode.WorkspaceEdit();
      edit.replace(uri, range, replacement);
      const ok = await vscode.workspace.applyEdit(edit);
      if (ok) {
        vscode.window.showInformationMessage('Cosec: Applied secret replacement. Please update your environment variable.');
        // re-scan file after fix
        await scanDocument(doc, diagnostics);
      } else {
        vscode.window.showErrorMessage('Cosec: Failed to apply fix.');
      }
    } catch (err) {
      vscode.window.showErrorMessage('Cosec: Error applying fix - ' + String(err));
    }
  }));

  // Register suggestion display command
  context.subscriptions.push(vscode.commands.registerCommand('cosec.showSuggestion', async (message: string) => {
    vscode.window.showInformationMessage(`Cosec suggestion: ${message}`);
  }));

  // Hook: on save -> scan file
  context.subscriptions.push(vscode.workspace.onDidSaveTextDocument(async (document) => {
    const allowed = ['javascript','typescript','python','java','go','csharp','ruby'];
    if (!allowed.includes(document.languageId)) {
      return;
    }
    await scanDocument(document, diagnostics);
  }));

  context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(async (doc) => {
    const allowed = ['javascript','typescript','python','java','go','csharp','ruby'];
    if (!allowed.includes(doc.languageId)) {
      return;
    }
  }));

  // Status bar item
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left);
  status.text = '🔒 Cosec: ready';
  status.show();
  context.subscriptions.push(status);

  const enrichPrompt = vscode.commands.registerCommand('cosec.enrichPrompt', async () => {
    const userPrompt = await vscode.window.showInputBox({
      placeHolder: "Enter your AI prompt (or leave blank to insert only checklist)",
      prompt: "Tip: you can paste a short prompt here and get an enriched version inserted into the editor."
    });

    const editor = vscode.window.activeTextEditor;
    let languageId = editor?.document.languageId;
    if (!languageId) {
      languageId = await vscode.window.showQuickPick(
        ['javascript', 'python', 'java', 'csharp', 'go', 'ruby', 'typescript', 'other'],
        { placeHolder: "Select the language for this prompt" }
      );
    }

    const languageHint = languageId ? `Language: ${languageId}` : `Language: unknown`;
    const enhancements = getSecurityEnhancementsForLanguage(languageId);
    const enrichedParts = [
      userPrompt ? userPrompt.trim() : '',
      `/* --- SECURITY CHECKLIST (${languageHint}) --- */`,
      enhancements,
      '/* --- END CHECKLIST --- */'
    ].filter(Boolean).join('\n\n');

    if (editor) {
      const pos = editor.selection.active;
      await editor.edit(editBuilder => {
        editBuilder.insert(pos, enrichedParts + '\n\n');
      });
      vscode.window.showInformationMessage('Cosec: Enriched prompt inserted into the editor.');
    } else {
      await vscode.env.clipboard.writeText(enrichedParts);
      vscode.window.showInformationMessage('Cosec: No active editor — enriched prompt copied to clipboard.');
    }
  });
  context.subscriptions.push(enrichPrompt);

  async function scanDocument(document: vscode.TextDocument, diagnosticsCollection: vscode.DiagnosticCollection) {
    const uri = document.uri;
    console.log(`Cosec Debug: Starting scan for ${uri.fsPath}`);
    status.text = '🔍 Cosec: scanning...';
    try {
      // Resolve rulesPath configuration, handling ${extensionPath} placeholder
      let rulesPath = vscode.workspace.getConfiguration('cosec').get('rulesPath') as string | undefined;
      if (rulesPath && rulesPath.includes('${extensionPath}')) {
        rulesPath = rulesPath.replace('${extensionPath}', context.extensionPath);
      }
      
      console.log('Cosec Debug: Using rulesPath:', rulesPath);
      
      const results = await runSemgrepOnFile(uri.fsPath, {
        rulesPath: rulesPath,
        semgrepPath: vscode.workspace.getConfiguration('cosec').get('semgrepPath') as string | undefined,
        timeoutMs: vscode.workspace.getConfiguration('cosec').get('scanTimeoutMs') as number | undefined,
        verbose: true
      });

      console.log(`Cosec Debug: Found ${results.length} results from semgrep`);
      const diags = resultsToDiagnostics(results, document);
      console.log(`Cosec Debug: Created ${diags.length} diagnostics`);
      diagnosticsCollection.set(uri, diags);
      if (diags.length) {
        vscode.window.showWarningMessage(`Cosec: ${diags.length} security issue(s) detected in ${path.basename(uri.fsPath)}`);
      } else {
        console.log('Cosec Debug: No diagnostics created, likely no issues found or processing error');
      }
    } catch (err) {
      console.error('Cosec scan error', err);
      vscode.window.showErrorMessage(`Cosec: Scan failed. Ensure semgrep is installed. ${String(err).slice(0,200)}`);
    } finally {
      status.text = '🔒 Cosec: ready';
    }
  }

  function guessEnvNameFromText(text: string) {
    const m = text.match(/[A-Za-z0-9_]{3,}/g);
    if (!m) {
      return 'MY_SECRET';
    }
    return String(m[0]).replace(/[^A-Za-z0-9_]/g,'').toUpperCase().slice(0,20);
  }

  function generateEnvReplacement(lang: string, envName: string) {
    switch ((lang || '').toLowerCase()) {
      case 'python': return `os.environ.get("${envName}", "")`;
      case 'javascript':
      case 'typescript': return `process.env.${envName} || ""`;
      case 'go':
      case 'golang': return `os.Getenv("${envName}")`;
      case 'ruby': return `ENV["${envName}"]`;
      case 'csharp':
      case 'c#': return `Environment.GetEnvironmentVariable("${envName}")`;
      default: return `process.env.${envName} || ""`;
    }
  }
}

export function deactivate() {}
