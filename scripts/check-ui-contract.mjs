#!/usr/bin/env node
// Zero-dependency, project-agnostic UI contract checker.
//
// Usage:
//   node check-ui-contract.mjs [file ...]
//
// With no file arguments it checks *.html / *.css / *.js in the current directory
// (non-recursive). Add a `ui-contract.config.json` next to your project root to
// inject project-specific assertions (theme tokens, required assets, body class,
// palette order, forbidden colors). All built-in rules are generic.
//
// Config schema (all fields optional):
// {
//   "root": ".",                          // directory scanned when no files given
//   "scanRecursive": false,               // recurse into subdirectories
//   "patterns": [".html", ".css", ".js"], // extensions to scan
//   "exclude": ["design.html"],           // basenames to skip
//   "requiredAssets": ["js/theme.js"],    // strings that must appear in HTML
//   "bodyClass": "ui-system",             // class the <body> must carry
//   "assetOrder": [                       // ordered pairs: first must precede second
//     ["cdn.tailwindcss.com", "js/theme.js"]
//   ],
//   "requiredTokens": ["--primary: ..."], // strings required in CSS
//   "forbiddenColors": ["#123456"],       // hex values banned everywhere
//   "custom": [                           // extra regex rules
//     { "pattern": "\\bdebugger\\b", "message": "no debugger in UI code", "scope": "js" }
//   ]
// }
//
// Exit code 0 = pass, 1 = one or more failures.

import fs from 'node:fs';
import path from 'node:path';

const cwd = process.cwd();
const configPath = path.resolve(cwd, 'ui-contract.config.json');
let config = {};
if (fs.existsSync(configPath)) {
    try {
        config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (error) {
        console.error(`FAIL: cannot parse ${configPath}: ${error.message}`);
        process.exit(1);
    }
}

const root = path.resolve(cwd, config.root || '.');
const scanRecursive = config.scanRecursive === true;
const patterns = config.patterns || ['.html', '.css', '.js'];
const exclude = new Set(config.exclude || []);
const requiredAssets = config.requiredAssets || [];
const bodyClass = config.bodyClass || null;
const assetOrder = config.assetOrder || [];
const requiredTokens = config.requiredTokens || [];
const forbiddenColors = config.forbiddenColors || [];
const custom = config.custom || [];

const args = process.argv.slice(2);

function collectFiles(dir, out) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (scanRecursive) collectFiles(full, out);
        } else if (patterns.some(ext => entry.name.endsWith(ext)) && !exclude.has(entry.name)) {
            out.push(full);
        }
    }
}

let targets;
if (args.length) {
    targets = args.map(p => path.resolve(cwd, p));
} else {
    targets = [];
    collectFiles(root, targets);
}

const failures = [];
let checked = 0;

function fail(file, line, message) {
    failures.push(`${file}:${line} ${message}`);
}

function lineOf(source, index) {
    return source.slice(0, index).split('\n').length;
}

function checkPattern(source, file, regex, message) {
    regex.lastIndex = 0;
    const match = regex.exec(source);
    if (match) fail(file, lineOf(source, match.index), `${message} -> ${match[0].slice(0, 80)}`);
}

// ---------- Generic rules (no project values) ----------

const GENERIC_HTML = [
    [/!important/i, '!important is not allowed'],
    [/\bgradient\s*\(/i, 'gradients are not allowed on business pages'],
    [/shadow-2xl|rounded-2xl/, 'heavy shadow / oversized radius is not allowed'],
    [/text-\[(?:9|10)px\]/, '9/10px font utility is not allowed'],
    [/font-size\s*:\s*(?:9|10)px/i, '9/10px font-size is not allowed'],
    [/text-\[\d+px\]/, 'arbitrary font-size utility is not allowed'],
    [/style=["'][^"']*font-size\s*:/i, 'inline font-size override is not allowed'],
    [/classList\.(?:add|remove|toggle)\(\s*(['"])\1\s*[,)]/, 'empty classList token'],
    [/classList\.(?:add|remove|toggle)\([^)]*,\s*(['"])\1\s*\)/, 'empty classList token']
];

const GENERIC_CSS = [
    [/!important/i, '!important is not allowed'],
    [/\bgradient\s*\(/i, 'gradients are not allowed in the shared design system'],
    [/\[class[~*^$]?=/, 'attribute selector overrides are not allowed']
];

const GENERIC_JS = [
    [/\bdata-theme-runtime\b|\bdata-design-system\b/, 'runtime theme switching is not allowed'],
    [/classList\.(?:add|remove|toggle)\(\s*(['"])\1\s*[,)]/, 'empty classList token'],
    [/classList\.(?:add|remove|toggle)\([^)]*,\s*(['"])\1\s*\)/, 'empty classList token']
];

function checkForbiddenColors(source, file) {
    for (const color of forbiddenColors) {
        const escaped = color.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        checkPattern(source, file, new RegExp(escaped, 'i'), `forbidden color ${color}`);
    }
}

function checkStickyActionTables(source, file) {
    const tableRegex = /<table\b[^>]*>[\s\S]*?<\/table>/gi;
    let table;
    while ((table = tableRegex.exec(source)) !== null) {
        const tag = table[0].slice(0, table[0].indexOf('>') + 1);
        if (/<th\b[^>]*>\s*操作\s*<\/th>/i.test(table[0]) && !/data-sticky-action="true"/.test(tag)) {
            fail(file, lineOf(source, table.index), 'action table missing data-sticky-action="true"');
        }
    }
}

function checkHtml(source, file) {
    for (const token of requiredAssets) {
        if (!source.includes(token)) fail(file, 1, `missing required asset: ${token}`);
    }
    if (bodyClass && !new RegExp(`<body[^>]*\\b${bodyClass}\\b`).test(source)) {
        fail(file, 1, `body must include the ${bodyClass} class`);
    }
    for (const [first, second] of assetOrder) {
        const a = source.indexOf(first);
        const b = source.indexOf(second);
        if (a !== -1 && b !== -1 && a > b) {
            fail(file, 1, `${first} must load before ${second}`);
        }
    }
    for (const [regex, message] of GENERIC_HTML) checkPattern(source, file, regex, message);
    checkForbiddenColors(source, file);
    checkStickyActionTables(source, file);
}

function checkCss(source, file) {
    for (const token of requiredTokens) {
        if (!source.includes(token)) fail(file, 1, `missing design token: ${token}`);
    }
    for (const [regex, message] of GENERIC_CSS) checkPattern(source, file, regex, message);
    checkForbiddenColors(source, file);
}

function checkJs(source, file) {
    for (const [regex, message] of GENERIC_JS) checkPattern(source, file, regex, message);
    checkForbiddenColors(source, file);
}

function checkCustom(source, file, ext) {
    for (const rule of custom) {
        if (rule.scope && rule.scope !== ext) continue;
        let re;
        try {
            re = new RegExp(rule.pattern, 'i');
        } catch (error) {
            fail(file, 0, `invalid custom regex: ${rule.pattern}`);
            continue;
        }
        checkPattern(source, file, re, rule.message || 'custom rule violation');
    }
}

for (const target of targets) {
    if (!fs.existsSync(target)) {
        fail(path.relative(root, target), 0, 'file not found');
        continue;
    }
    const source = fs.readFileSync(target, 'utf8');
    checked += 1;
    const rel = path.relative(root, target) || target;
    const ext = path.extname(target).toLowerCase().slice(1);
    if (ext === 'html') checkHtml(source, rel);
    else if (ext === 'css') checkCss(source, rel);
    else if (ext === 'js') checkJs(source, rel);
    checkCustom(source, rel, ext);
}

if (failures.length) {
    console.error(`FAIL: ${failures.length} issue(s) across ${checked} file(s)`);
    for (const line of failures) console.error(`  ${line}`);
    process.exit(1);
}

console.log(`OK: ${checked} file(s) satisfy the UI contract`);
