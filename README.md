# Cosec Security Extension

**Cosec** is a VS Code extension that integrates static security analysis into your development workflow using Semgrep. It automatically scans your code for security vulnerabilities and provides intelligent prompt enrichment for secure coding with AI assistants.

## 🏗️ Design Summary

### How It Works

**Cosec** operates as a bridge between static security analysis and intelligent development workflows:

1. **Static Analysis Engine**: Leverages Semgrep's powerful pattern-matching engine to scan source code
2. **Rule Processing**: Applies security-focused rules to detect vulnerabilities, anti-patterns, and compliance issues
3. **Result Classification**: Analyzes findings using CVSS vectors and priority metadata to assess risk levels
4. **VS Code Integration**: Surfaces results through native diagnostics, problem panel, and inline annotations
5. **AI Enhancement**: Contextualizes security findings to generate security-aware prompts for AI coding assistants

**Architecture Flow**:
```
Source Code → Semgrep Analysis → Rule Matching → Result Classification → VS Code Diagnostics
     ↓
Security Context → AI Prompt Enrichment → Enhanced Development Workflow
```

### Supported Security Issues

**Current Coverage**:

| Category | Issue Type | Languages | Severity | CVSS Vector |
|----------|------------|-----------|----------|-------------|
| **Secrets Management** | Hardcoded API keys, passwords, tokens | JS, TS, Python | ERROR | AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N |
| **Authentication** | Missing auth middleware in routes | JS, TS | WARNING | AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N |
| **Dependencies** | Outdated/vulnerable packages | JSON, Python | INFO | AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N |

**Detection Capabilities**:
- Pattern-based vulnerability identification
- Context-aware false positive reduction
- Multi-language syntax support
- Metadata-driven risk assessment
- Extensible rule framework

### Scaling Requirements

**To scale Cosec into an enterprise-grade security platform, the following enhancements would be needed**:

#### 🔍 Extended Rule Coverage
- **OWASP Top 10 Compliance**: Complete coverage of injection flaws, broken authentication, XSS, etc.
- **Framework-Specific Rules**: Spring Security, Django, React, Angular security patterns
- **Cloud Security**: AWS, Azure, GCP misconfiguration detection
- **Infrastructure as Code**: Terraform, CloudFormation security scanning
- **Container Security**: Docker, Kubernetes security best practices
- **API Security**: REST, GraphQL vulnerability patterns

#### 🤖 Advanced AI Integration
- **GPT-4/Claude Integration**: Direct API connections for real-time security suggestions
- **Contextual Code Generation**: AI-powered secure code snippets and fixes
- **Vulnerability Explanations**: Natural language descriptions of security issues
- **Remediation Guidance**: Step-by-step fix instructions
- **Security Learning**: Personalized security training based on detected issues
- **Threat Modeling**: AI-assisted security architecture analysis

#### 📊 Comprehensive CVSS Scoring
- **CVSS 3.1 Calculator**: Automated scoring based on code context and environment
- **Dynamic Risk Assessment**: Real-time scoring adjustments based on:
  - Application criticality
  - Deployment environment (dev/staging/prod)
  - Network exposure
  - Data sensitivity
- **Temporal Scoring**: Account for exploit availability and patch maturity
- **Environmental Scoring**: Customize scores for organizational risk tolerance

#### 🎯 Advanced Metrics & Analytics
- **Security Debt Tracking**: Measure and trend vulnerability accumulation
- **Developer Security Score**: Individual and team security performance metrics
- **Compliance Reporting**: SOC 2, PCI DSS, HIPAA compliance dashboards
- **Risk Heatmaps**: Visual representation of codebase security posture
- **Remediation Time Tracking**: SLA monitoring for security issue resolution
- **Security Culture Metrics**: Adoption rates, training completion, knowledge retention

#### 🔄 Enterprise Features
- **Centralized Rule Management**: Organization-wide rule deployment and updates
- **Policy Enforcement**: Automated security gates in CI/CD pipelines
- **Integration Hub**: SIEM, ticketing, and security orchestration integrations
- **Multi-Repository Scanning**: Organization-wide security posture management
- **Role-Based Access**: Security team oversight with developer autonomy
- **Audit Trails**: Complete security scanning and remediation history

## � Current Features

### Automated Security Scanning
- **Real-time vulnerability detection** using Semgrep static analysis
- **Automatic scanning** on file save and manual scan commands
- **Visual diagnostics** with inline error highlighting and problem panel integration
- **Multi-language support** for JavaScript, TypeScript, Python, Java, Go, C#, and Ruby

### Security-Aware Prompt Enrichment
- **AI prompt enhancement** with security-specific guidelines
- **Language-aware suggestions** tailored to your current programming language
- **Clipboard integration** for seamless use with AI coding assistants
- **Environment detection** for contextual security recommendations

### Built-in Security Rules
- **Hardcoded secrets detection** (API keys, passwords, tokens)
- **Missing authentication checks** in Express.js routes
- **Outdated dependency warnings** for package.json and requirements.txt
- **Extensible rule system** with custom Semgrep rule support

## �🚀 Getting Started

### Prerequisites

1. **Install Semgrep**: The extension requires Semgrep to be installed and available in your PATH.
   ```bash
   # Using pip
   pip install semgrep
   
   # Using Homebrew (macOS)
   brew install semgrep
   
   # Using npm
   npm install -g @semgrep/cli
   ```

2. **Verify installation**:
   ```bash
   semgrep --version
   ```

### Installation

1. Install the extension from the VS Code Marketplace
2. Reload VS Code
3. The extension will automatically activate when you open supported file types

## 🛠️ Usage

### Manual Security Scanning
1. Open a source code file
2. Press `Ctrl+Shift+P` (or `Cmd+Shift+P` on macOS)
3. Run command: **"Cosec: Scan Current File"**
4. View results in the Problems panel and inline diagnostics

### Automatic Scanning
- Files are automatically scanned when saved
- Security issues appear as red squiggly underlines
- Hover over highlighted code to see detailed vulnerability descriptions

### AI Prompt Enrichment
1. Select code or position cursor in a function/class
2. Press `Ctrl+Shift+P` and run **"Cosec: Enrich Prompt"**
3. Security-enhanced prompt is copied to clipboard
4. Paste into your AI assistant for security-aware code generation

## ⚙️ Configuration

The extension can be configured through VS Code settings:

### Settings

* `cosec.semgrepPath` (string, default: `"semgrep"`)  
  Path to the Semgrep binary. Use full path if Semgrep is not in your PATH.

* `cosec.rulesPath` (string, default: `"${extensionPath}/rules"`)  
  Path to custom Semgrep rules directory. The extension includes built-in rules for common security issues.

* `cosec.scanTimeoutMs` (number, default: `15000`)  
  Timeout for Semgrep scans in milliseconds. Increase for large files or complex rule sets.

### Example Configuration

```json
{
  "cosec.semgrepPath": "/usr/local/bin/semgrep",
  "cosec.rulesPath": "/path/to/custom/rules",
  "cosec.scanTimeoutMs": 30000
}
```

## 🎯 Security Rules

### Built-in Rules

1. **Hardcoded Secrets** (`hardcoded-secret-js`, `hardcoded-secret-python`)
   - Detects API keys, passwords, and tokens in source code
   - Suggests using environment variables or secure secret managers
   - Severity: ERROR

2. **Missing Authentication** (`express-missing-auth-get`, `express-missing-auth-post`)
   - Identifies Express.js routes without obvious authentication middleware
   - Recommends adding auth checks before route handlers
   - Severity: WARNING

3. **Outdated Dependencies** (`outdated-dependency-packagejson`, `outdated-requirements`)
   - Flags dependencies in package.json and requirements.txt for review
   - Suggests checking for security updates
   - Severity: INFO

### Custom Rules

You can extend Cosec with custom Semgrep rules:

1. Create `.yml` files in your rules directory
2. Follow [Semgrep rule syntax](https://semgrep.dev/docs/writing-rules/rule-syntax/)
3. Configure `cosec.rulesPath` to point to your rules directory

## 🔧 Troubleshooting

### Semgrep Not Found
- Ensure Semgrep is installed: `semgrep --version`
- Check `cosec.semgrepPath` setting points to correct binary
- Add Semgrep installation directory to your PATH

### No Vulnerabilities Detected
- Verify rule files are valid YAML with `semgrep --validate`
- Check file extensions are supported by your rules
- Enable verbose logging in Developer Console (F12)

### Performance Issues
- Increase `cosec.scanTimeoutMs` for large files
- Consider using more specific rules to reduce scan time
- Exclude large files or directories from workspace scanning

## 📝 Release Notes

### 0.0.1 (Initial Release)

- ✅ Semgrep integration with real-time scanning
- ✅ Security-aware AI prompt enrichment
- ✅ Built-in rules for common vulnerabilities
- ✅ Multi-language support
- ✅ VS Code diagnostics integration

**Stay secure, code confidently! 🛡️**
