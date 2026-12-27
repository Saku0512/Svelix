// Verifies server-side rendering (svelte/server) and client hydration (svelte)
// across Svelix components in real headless Chrome without
// hydration warnings, runtime errors, or DOM node replacement.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { ensureFreshDist } from './ensure-fresh-dist.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const workDir = mkdtempSync(join(tmpdir(), 'svelix-ssr-work-'));
const serverOut = join(workDir, 'server');
const clientOut = join(workDir, 'client');
const profile = mkdtempSync(join(tmpdir(), 'svelix-ssr-chrome-'));
const SOCKET_OPEN_MS = 10000;
const CDP_TIMEOUT_MS = 10000;

const mime = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
};

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const command of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try {
      return execFileSync('which', [command], { encoding: 'utf8' }).trim();
    } catch {
      // Try the next common binary name.
    }
  }
  throw new Error('Chrome or Chromium was not found. Set CHROME_PATH to a browser binary.');
}

function killBrowser(proc) {
  if (!proc?.pid) return;
  try {
    if (process.platform === 'win32') {
      execFileSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      return;
    }
    try {
      process.kill(-proc.pid, 'SIGKILL');
    } catch {
      process.kill(proc.pid, 'SIGKILL');
    }
  } catch {
    // already exited
  }
}

ensureFreshDist(root);

let server;
let chrome;
let socket;
let messageId = 0;
const pending = new Map();

function rejectPending(error) {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

try {
  symlinkSync(join(root, 'node_modules'), join(workDir, 'node_modules'), 'dir');
  const entryDir = join(workDir, 'entries');
  mkdirSync(entryDir, { recursive: true });
  const appPath = JSON.stringify(join(root, 'tests/ssr/App.svelte'));

  const serverEntry = join(entryDir, 'entry-server.js');
  writeFileSync(
    serverEntry,
    `import { render } from 'svelte/server';\nimport App from ${appPath};\nexport function renderApp(props) { return render(App, { props }); }\n`
  );

  const clientEntry = join(entryDir, 'entry-client.js');
  writeFileSync(
    clientEntry,
    `import { hydrate } from 'svelte';\nimport App from ${appPath};\nwindow.__hydrateNow = () => {\n  delete window.__hydrateNow;\n  hydrate(App, { target: document.getElementById('app'), props: { initialEmail: 'ada@example.com' } });\n};\n`
  );

  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [svelte()],
    ssr: { noExternal: true },
    build: {
      ssr: serverEntry,
      outDir: serverOut,
      emptyOutDir: true
    }
  });

  const { renderApp } = await import(pathToFileURL(join(serverOut, 'entry-server.js')).href);
  const firstRender = renderApp({ initialEmail: 'ada@example.com' });
  const secondRender = renderApp({ initialEmail: 'ada@example.com' });

  // Deterministic SSR output check, including $props.id() fallback names on unnamed RadioGroup.
  assert.equal(firstRender.body, secondRender.body, 'SSR body output must be deterministic across renders');
  assert.match(firstRender.body, /<button[^>]*id="ssr-count-btn"[^>]*data-svelix-variant="primary"/);
  assert.match(firstRender.body, /<label[^>]*id="ssr-label"[^>]*for="ssr-email"/);
  assert.match(firstRender.body, /<input[^>]*id="ssr-email"[^>]*type="email"[^>]*value="ada@example\.com"/);
  assert.match(firstRender.body, /<input[^>]*id="ssr-checkbox"[^>]*type="checkbox"/);
  assert.match(firstRender.body, /<fieldset[^>]*id="ssr-plan-group"[\s\S]*?<legend[^>]*>Billing plan<\/legend>/);
  assert.match(firstRender.body, /<hr[^>]*id="ssr-sep-dynamic"[^>]*data-svelix-orientation="vertical"[^>]*aria-orientation="vertical"/);
  assert.match(firstRender.body, /<hr[^>]*id="ssr-sep-decorative"[^>]*aria-hidden="true"/);

  const dialogTag = (id) => {
    const tag = [...firstRender.body.matchAll(/<dialog\b[^>]*>/g)]
      .map(([tag]) => tag).find((tag) => tag.includes('id="' + id + '"'));
    assert.ok(tag, `SSR markup must contain dialog #${id}`);
    return tag;
  };
  assert.match(dialogTag('ssr-confirm'), / data-svelix-ssr=""/);
  assert.doesNotMatch(dialogTag('ssr-confirm'), / open(?:[=\s>])/);
  assert.match(dialogTag('ssr-inspector'), / open(?:[=\s>])/);
  assert.match(dialogTag('ssr-dialog-collision'), / data-svelix-ssr="user"/);
  assert.match(dialogTag('ssr-dialog-collision'), / data-svelix-ssr-x=""/);
  assert.match(firstRender.body, /<output id="ssr-dialog-attachments">0<\/output>/);
  assert.doesNotMatch(firstRender.body, /data-captured-dialog/);

  assert.match(firstRender.body, /<button[^>]*id="ssr-help-trigger"[^>]*popovertarget="ssr-help"/);
  assert.match(firstRender.body, /<div[^>]*id="ssr-help"[^>]*popover="auto"[^>]*>[\s\S]*?<p id="ssr-help-text">Find your billing settings\.<\/p>/);
  assert.match(firstRender.body, /<div[^>]*id="ssr-panel"[^>]*popover="manual"[^>]*>[\s\S]*?<p id="ssr-panel-text">Account summary<\/p>/);
  assert.match(firstRender.body, /<output id="ssr-popover-attachments">0<\/output>/);
  assert.doesNotMatch(firstRender.body, /data-captured-popover/);

  const detailsMarkup = (id) => {
    const markup = [...firstRender.body.matchAll(/<details\b[^>]*>[\s\S]*?<\/details>/g)]
      .map(([markup]) => markup).find((markup) => markup.split('>', 1)[0].includes('id="' + id + '"'));
    assert.ok(markup, `SSR markup must contain details #${id}`);
    return markup;
  };
  const selectTags = firstRender.body.match(/<select\b[^>]*>/g);
  assert.equal(selectTags.length, 76);
  for (const tag of selectTags) assert.doesNotMatch(tag, /\s(?:value|defaultvalue)=/i);
  const selectedFlags = (id) => {
    const start = firstRender.body.indexOf(`id="ssr-select-${id}"`);
    assert.ok(start > 0);
    return [...firstRender.body.slice(start, firstRender.body.indexOf('</select>', start))
      .matchAll(/<option\b[^>]*>/g)].map(([tag]) => /\sselected\b/.test(tag));
  };
  assert.deepEqual(selectedFlags('plan'), [false, true]);
  assert.deepEqual(selectedFlags('null'), [false, false]);
  assert.deepEqual(selectedFlags('many'), [true, true]);
  assert.deepEqual(selectedFlags('default'), [false, true]);
  assert.deepEqual(selectedFlags('native'), [false, true]);
  const textareas = [...firstRender.body.matchAll(/(<textarea\b[^>]*>)([\s\S]*?)<\/textarea>/g)];
  assert.equal(textareas.length, 3);
  for (const [, tag] of textareas) assert.doesNotMatch(tag, /\s(?:value|defaultvalue)=/i);
  assert.deepEqual(textareas.map(match => match[2]), ['Edited', '\n\n&lt;&amp; &lt;/textarea>\nText', '']);

  const disclosureNames = [
    ['absent', null], ['undefined', null], ['null', null], ['empty', null], ['faq', 'faq'],
    ['upper', 'FAQ'], ['padded', ' faq '], ['space', ' '], ['spaces', '  ']
  ];
  for (const [label, expectedName] of disclosureNames) {
    const [tag] = detailsMarkup(`ssr-disc-name-${label}`).split('>', 1);
    assert.equal(tag.match(/ name="([^"]*)"/)?.[1] ?? null, expectedName);
    assert.doesNotMatch(tag, / open(?:[=\s]|$)/);
  }
  assert.match(detailsMarkup('ssr-faq').replace(/<!--[\s\S]*?-->/g, ''),
    / name="faq"[^>]*>\s*<summary[^>]*>A &lt; B<\/summary>[\s\S]*?<p id="ssr-faq-text">First answer<\/p>\s*<span id="ssr-faq-extra">More information<\/span>/);
  assert.match(detailsMarkup('ssr-peer'), / name="faq"[^>]*>\s*<summary[^>]*>[\s\S]*?<span aria-hidden="true">★<\/span> Second answer[\s\S]*?<\/summary>/);
  assert.match(detailsMarkup('ssr-faq').split('>', 1)[0], / open(?:[=\s]|$)/);
  assert.doesNotMatch(detailsMarkup('ssr-peer').split('>', 1)[0], / open(?:[=\s]|$)/);
  assert.match(detailsMarkup('ssr-expanded').split('>', 1)[0], / open(?:[=\s]|$)/);
  assert.match(detailsMarkup('ssr-faq'), / data-svelix-ssr=""/);
  assert.match(detailsMarkup('ssr-disclosure-collision'), / data-svelix-ssr="user"/);
  assert.match(detailsMarkup('ssr-disclosure-collision'), / data-svelix-ssr-x=""/);
  assert.doesNotMatch(firstRender.body, /data-captured-disclosure/);

  const unnamedMatches = [
    ...firstRender.body.matchAll(/<input[^>]*id="ssr-unnamed-(?:light|dark)"[^>]*name="([^"]+)"/g)
  ];
  assert.equal(unnamedMatches.length, 2, 'unnamed RadioGroup must render name attributes on both radios during SSR');
  assert.ok(unnamedMatches[0][1].startsWith('svelix-radio-group-'), 'SSR fallback radio name must use svelix prefix');
  assert.equal(unnamedMatches[0][1], unnamedMatches[1][1], 'both SSR radios must share the generated name');
  const ssrGeneratedRadioName = unnamedMatches[0][1];

  // Build client hydration bundle around an index.html containing the exact SSR markup.
  const htmlTemplate = join(entryDir, 'index.html');
  writeFileSync(
    htmlTemplate,
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Svelix SSR Hydration</title>
  ${firstRender.head ?? ''}
</head>
<body>
  <div id="app">${firstRender.body}</div>
  <script>
    // Snapshot SSR DOM node references before the module hydration bundle executes.
    window.__ssrSnapshot = {
      button: document.getElementById('ssr-count-btn'),
      input: document.getElementById('ssr-email'),
      checkbox: document.getElementById('ssr-checkbox'),
      fieldset: document.getElementById('ssr-plan-group'),
      unnamedLight: document.getElementById('ssr-unnamed-light'),
      unnamedName: document.getElementById('ssr-unnamed-light')?.name ?? '',
      label: document.getElementById('ssr-label'),
      separator: document.getElementById('ssr-sep-dynamic'),
      confirm: document.getElementById('ssr-confirm'),
      inspector: document.getElementById('ssr-inspector'),
      dialogCollision: document.getElementById('ssr-dialog-collision'),
      help: document.getElementById('ssr-help'),
      helpTrigger: document.getElementById('ssr-help-trigger'),
      helpText: document.getElementById('ssr-help-text'),
      helpHide: document.getElementById('ssr-help-hide'),
      panel: document.getElementById('ssr-panel'),
      panelText: document.getElementById('ssr-panel-text'),
      textareas: [...document.querySelectorAll('#ssr-editor textarea')],
      selects: Object.fromEntries([...document.querySelectorAll('#ssr-selects select')]
        .map((node) => [node.id, [node, ...node.options]])),
      disclosures: Object.fromEntries([...document.querySelectorAll('#ssr-disclosures details')]
        .map((node) => [node.id, [node, ...node.children]]))
    };
  </script>
  <script type="module" src="./entry-client.js"></script>
</body>
</html>`
  );

  await build({
    root: entryDir,
    configFile: false,
    logLevel: 'silent',
    plugins: [svelte()],
    resolve: {
      alias: [
        { find: /^@saku0512\/svlix$/, replacement: join(root, 'dist/index.js') },
        { find: /^@saku0512\/svlix\/styles\.css$/, replacement: join(root, 'dist/styles.css') }
      ]
    },
    build: {
      outDir: clientOut,
      emptyOutDir: true
    }
  });

  server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      const requested = pathname === '/' ? '/index.html' : pathname;
      const file = normalize(join(clientOut, requested));
      if (file !== clientOut && !file.startsWith(clientOut + sep)) {
        response.writeHead(403).end();
        return;
      }
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });

  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const port = server.address().port;
  const executable = findChrome();
  let chromeLog = '';
  let chromeLaunchError;

  chrome = spawn(executable, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    ...(process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank'
  ], { detached: process.platform !== 'win32', stdio: ['ignore', 'ignore', 'pipe'] });
  chrome.stderr.on('data', (chunk) => { chromeLog += chunk; });
  chrome.on('error', (error) => { chromeLaunchError = error; });

  let debugPort = '';
  const started = Date.now();
  while (!debugPort) {
    if (chromeLaunchError) throw new Error(`Could not start Chrome (${executable}): ${chromeLaunchError.message}`);
    if (chrome.exitCode !== null) throw new Error(`Chrome exited before opening a debugging port.\n${chromeLog}`);
    if (Date.now() - started > 15000) throw new Error(`Chrome did not open a debugging port.\n${chromeLog}`);
    try {
      debugPort = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
    } catch {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
    }
  }

  const targets = await (
    await fetch(`http://127.0.0.1:${debugPort}/json/list`, {
      signal: AbortSignal.timeout(SOCKET_OPEN_MS)
    })
  ).json();
  const page = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl);
  if (!page) throw new Error('Chrome did not expose a page target');

  const diagnostics = [];
  socket = new WebSocket(page.webSocketDebuggerUrl);
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params?.exceptionDetails;
      diagnostics.push(detail?.exception?.description || detail?.text || 'Unhandled page exception');
      return;
    }
    if (
      message.method === 'Runtime.consoleAPICalled' &&
      (message.params?.type === 'error' || message.params?.type === 'warning')
    ) {
      const args = (message.params.args ?? []).map((arg) => arg.description ?? String(arg.value ?? '')).join(' ');
      diagnostics.push(`console.${message.params.type}: ${args}`);
      return;
    }
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      clearTimeout(entry.timer);
      entry.resolve(message);
    }
  });
  socket.addEventListener('close', () => rejectPending(new Error('Chrome DevTools socket closed')));
  socket.addEventListener('error', () => rejectPending(new Error('Chrome DevTools socket error')));

  await new Promise((resolveOpen, rejectOpen) => {
    const timer = setTimeout(() => rejectOpen(new Error('DevTools open timeout')), SOCKET_OPEN_MS);
    socket.addEventListener('open', () => { clearTimeout(timer); resolveOpen(); }, { once: true });
    socket.addEventListener('error', () => { clearTimeout(timer); rejectOpen(new Error('DevTools open failed')); }, { once: true });
  });

  const send = (method, params = {}) => new Promise((resolveSend, rejectSend) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      rejectSend(new Error(`Socket is not open for ${method}`));
      return;
    }
    const id = ++messageId;
    const timer = setTimeout(() => {
      pending.delete(id);
      rejectSend(new Error(`${method} timed out after ${CDP_TIMEOUT_MS}ms`));
    }, CDP_TIMEOUT_MS);
    pending.set(id, {
      timer,
      resolve: (message) => {
        if (message.error) rejectSend(new Error(`${method}: ${message.error.message}`));
        else resolveSend(message.result);
      },
      reject: rejectSend
    });
    socket.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const evaluated = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (evaluated.exceptionDetails) {
      const detail = evaluated.exceptionDetails;
      throw new Error(detail.exception?.description || detail.text || 'Evaluation failed');
    }
    return evaluated.result.value;
  };

  await send('Runtime.enable');
  const waitFor = async (description, condition) => {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (await evaluate(condition)) return;
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
    }
    assert.fail(`SSR fixture timed out waiting for ${description}`);
  };
  const navigateBeforeHydration = async (scenario) => {
    const url = `http://127.0.0.1:${port}/?scenario=${scenario}`;
    await send('Page.navigate', { url });
    await waitFor('hydrate function', `location.href === ${JSON.stringify(url)} && typeof window.__hydrateNow === 'function'`);
    assert.equal(await evaluate('document.body.dataset.hydrated'), undefined);
  };
  const hydrateNow = async () => {
    await evaluate('window.__hydrateNow()');
    await waitFor('hydration', "document.body?.dataset.hydrated === 'true'");
    assert.equal(await evaluate('typeof window.__hydrateNow'), 'undefined');
  };
  const parsedDialogState = () => evaluate(`(() => {
    const { confirm, inspector, dialogCollision } = window.__ssrSnapshot;
    return [confirm.open, confirm.matches(':modal'), inspector.open, inspector.matches(':modal'),
      confirm.getAttribute('data-svelix-ssr'), dialogCollision.getAttribute('data-svelix-ssr'),
      dialogCollision.getAttribute('data-svelix-ssr-x'), document.activeElement.tagName,
      document.getElementById('ssr-dialog-attachments').value];
  })()`);
  const assertHydratedDialogNodes = async () => {
    assert.deepEqual(await evaluate(`(() => {
      const { confirm, inspector, dialogCollision } = window.__ssrSnapshot;
      return [
        document.getElementById('ssr-confirm') === confirm,
        document.getElementById('ssr-inspector') === inspector,
        document.getElementById('ssr-dialog-collision') === dialogCollision,
        confirm.hasAttribute('data-svelix-ssr'),
        inspector.hasAttribute('data-svelix-ssr'),
        dialogCollision.getAttribute('data-svelix-ssr'),
        dialogCollision.hasAttribute('data-svelix-ssr-x'),
        confirm.dataset.capturedDialog,
        inspector.dataset.capturedDialog,
        document.getElementById('ssr-dialog-attachments').value
      ];
    })()`), [true, true, true, false, false, 'user', false, 'true', 'true', '2']);
  };

  await navigateBeforeHydration('ordinary');
  assert.deepEqual(await parsedDialogState(), [false, false, true, false, '', 'user', '', 'BODY', '0']);
  await hydrateNow();
  await assertHydratedDialogNodes();
  assert.deepEqual(await evaluate(`[document.getElementById('ssr-select-null').selectedIndex,
    JSON.parse(document.getElementById('ssr-select-model').value).selectedNull]`), [-1, null]);
  assert.deepEqual(await parsedDialogState(), [false, false, true, false, null, 'user', null, 'BODY', '2']);
  assert.deepEqual(diagnostics, [], 'hydration produced unexpected warnings or errors');

  // Prove DOM nodes were hydrated in place rather than destroyed and re-created,
  // and that $props.id() radio group names stayed identical across SSR -> client hydration.
  const hydrationState = await evaluate(`(() => {
    const snap = window.__ssrSnapshot;
    return {
      sameButton: document.getElementById('ssr-count-btn') === snap.button,
      sameInput: document.getElementById('ssr-email') === snap.input,
      sameCheckbox: document.getElementById('ssr-checkbox') === snap.checkbox,
      sameFieldset: document.getElementById('ssr-plan-group') === snap.fieldset,
      sameUnnamedRadio: document.getElementById('ssr-unnamed-light') === snap.unnamedLight,
      sameLabel: document.getElementById('ssr-label') === snap.label,
      sameSeparator: document.getElementById('ssr-sep-dynamic') === snap.separator,
      ssrName: snap.unnamedName,
      hydratedName: document.getElementById('ssr-unnamed-light').name,
      indeterminateApplied: document.getElementById('ssr-checkbox').indeterminate,
      buttonBg: getComputedStyle(document.getElementById('ssr-count-btn')).backgroundColor
    };
  })()`);

  assert.deepEqual(hydrationState, {
    sameButton: true,
    sameInput: true,
    sameCheckbox: true,
    sameFieldset: true,
    sameUnnamedRadio: true,
    sameLabel: true,
    sameSeparator: true,
    ssrName: ssrGeneratedRadioName,
    hydratedName: ssrGeneratedRadioName,
    indeterminateApplied: true,
    buttonBg: 'rgb(29, 78, 216)'
  });

  // Verify post-hydration interactivity, bindings, and form reset across all hydrated controls.
  await evaluate(`(() => {
    document.getElementById('ssr-count-btn').click();
    const email = document.getElementById('ssr-email');
    email.value = 'grace@example.com';
    email.dispatchEvent(new InputEvent('input', { bubbles: true }));
    document.getElementById('ssr-checkbox').click();
    document.getElementById('ssr-plan-basic').click();
    document.getElementById('ssr-unnamed-dark').click();
    document.getElementById('ssr-toggle-sep').click();
    return Promise.resolve();
  })()`);

  assert.deepEqual(await evaluate(`({
    clicks: document.getElementById('ssr-clicks-out').value,
    emailModel: document.getElementById('ssr-email-out').value,
    emailDom: document.getElementById('ssr-email').value,
    acceptedModel: document.getElementById('ssr-accepted-out').value,
    acceptedDom: document.getElementById('ssr-checkbox').checked,
    partialModel: document.getElementById('ssr-partial-out').value,
    partialDom: document.getElementById('ssr-checkbox').indeterminate,
    planModel: JSON.parse(document.getElementById('ssr-plan-out').value),
    planBasicChecked: document.getElementById('ssr-plan-basic').checked,
    planProChecked: document.getElementById('ssr-plan-pro').checked,
    modeModel: JSON.parse(document.getElementById('ssr-mode-out').value),
    modeLightChecked: document.getElementById('ssr-unnamed-light').checked,
    modeDarkChecked: document.getElementById('ssr-unnamed-dark').checked,
    sepOrientation: document.getElementById('ssr-sep-dynamic').dataset.svelixOrientation,
    sepAriaHidden: document.getElementById('ssr-sep-dynamic').getAttribute('aria-hidden'),
    formData: Object.fromEntries(new FormData(document.getElementById('ssr-form')))
  })`), {
    clicks: '1',
    emailModel: 'grace@example.com',
    emailDom: 'grace@example.com',
    acceptedModel: 'true',
    acceptedDom: true,
    partialModel: 'false',
    partialDom: false,
    planModel: 'basic',
    planBasicChecked: true,
    planProChecked: false,
    modeModel: 'dark',
    modeLightChecked: false,
    modeDarkChecked: true,
    sepOrientation: 'horizontal',
    sepAriaHidden: 'true',
    formData: {
      email: 'grace@example.com',
      accepted: 'yes',
      plan: 'basic',
      [ssrGeneratedRadioName]: 'dark'
    }
  });

  await evaluate(`
    document.getElementById('ssr-form').reset();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    emailModel: document.getElementById('ssr-email-out').value,
    emailDom: document.getElementById('ssr-email').value,
    acceptedModel: document.getElementById('ssr-accepted-out').value,
    acceptedDom: document.getElementById('ssr-checkbox').checked,
    partialDom: document.getElementById('ssr-checkbox').indeterminate,
    planModel: JSON.parse(document.getElementById('ssr-plan-out').value),
    planBasicChecked: document.getElementById('ssr-plan-basic').checked,
    planProChecked: document.getElementById('ssr-plan-pro').checked,
    modeModel: JSON.parse(document.getElementById('ssr-mode-out').value),
    modeLightChecked: document.getElementById('ssr-unnamed-light').checked,
    modeDarkChecked: document.getElementById('ssr-unnamed-dark').checked,
    formData: Object.fromEntries(new FormData(document.getElementById('ssr-form')))
  })`), {
    emailModel: 'ada@example.com',
    emailDom: 'ada@example.com',
    acceptedModel: 'false',
    acceptedDom: false,
    partialDom: false,
    planModel: 'pro',
    planBasicChecked: false,
    planProChecked: true,
    modeModel: 'light',
    modeLightChecked: true,
    modeDarkChecked: false,
    formData: {
      email: 'ada@example.com',
      plan: 'pro',
      [ssrGeneratedRadioName]: 'light'
    }
  });

  const ssrDialogEvents = () => evaluate("JSON.parse(document.getElementById('ssr-dialog-events').value)");
  const activateDialogButton = async (id, method) => {
    await evaluate(`document.getElementById(${JSON.stringify(id)}).focus()`);
    if (await evaluate("'commandForElement' in HTMLButtonElement.prototype")) {
      const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...enter });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
    } else {
      console.log('SSR dialog invoker commands unavailable; invoking native methods before and after hydration.');
      await evaluate(`window.__ssrSnapshot.confirm.${method}()`);
    }
  };

  try {
    await navigateBeforeHydration('early-modal');
    assert.deepEqual(await parsedDialogState(), [false, false, true, false, '', 'user', '', 'BODY', '0']);
    const toggleSupported = await evaluate(`(() => {
      const node = window.__ssrSnapshot.confirm;
      window.__earlyDialogEvents = [];
      for (const type of ['command', 'beforetoggle', 'toggle', 'close']) {
        node.addEventListener(type, (event) => window.__earlyDialogEvents.push(event.type));
      }
      return 'ontoggle' in node;
    })()`);
    await activateDialogButton('ssr-review', 'showModal');
    await waitFor('early modal and native event delivery', `window.__ssrSnapshot.confirm.matches(':modal') &&
      (${toggleSupported} ? window.__earlyDialogEvents.includes('toggle') : true)`);
    assert.equal(await evaluate('document.activeElement.id'), 'ssr-dialog-cancel');
    const earlyEvents = await evaluate('window.__earlyDialogEvents');
    const expectedOpeningEvents = [
      ...(await evaluate("'commandForElement' in HTMLButtonElement.prototype") ? ['command'] : []),
      ...(toggleSupported ? ['beforetoggle', 'toggle'] : [])
    ];
    assert.deepEqual(earlyEvents, expectedOpeningEvents);
    await hydrateNow();
    await assertHydratedDialogNodes();
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    assert.deepEqual(await evaluate(`[
      window.__ssrSnapshot.confirm.matches(':modal'), document.activeElement.id, window.__earlyDialogEvents
    ]`), [true, 'ssr-dialog-cancel', earlyEvents]);
    assert.deepEqual(await ssrDialogEvents(), [], 'hydration must not replay events');

    await activateDialogButton('ssr-dialog-cancel', 'close');
    const closeEventCount = toggleSupported ? 3 : 1;
    await waitFor('post-hydration close events',
      `JSON.parse(document.getElementById('ssr-dialog-events').value).length >= ${closeEventCount}`);
    assert.equal(await evaluate('window.__ssrSnapshot.confirm.open'), false);
    assert.equal(await evaluate('document.activeElement.id'), 'ssr-review');
    const closeEvents = await ssrDialogEvents();
    assert.deepEqual([...closeEvents].sort(), toggleSupported ? ['beforetoggle', 'close', 'toggle'] : ['close']);
    if (toggleSupported) assert.equal(closeEvents[0], 'beforetoggle');
    assert.deepEqual(closeEvents, await evaluate(
      `window.__earlyDialogEvents.slice(${earlyEvents.length}).filter((type) => type !== 'command')`
    ), 'the close and toggle callbacks must follow native delivery order');
    await activateDialogButton('ssr-review', 'showModal');
    if (toggleSupported) {
      await waitFor('post-hydration reopen events',
        `JSON.parse(document.getElementById('ssr-dialog-events').value).length >= ${closeEventCount + 2}`);
    }
    assert.equal(await evaluate("window.__ssrSnapshot.confirm.matches(':modal')"), true);
    assert.deepEqual(await ssrDialogEvents(), [...closeEvents, ...(toggleSupported ? ['beforetoggle', 'toggle'] : [])]);
    assert.equal(await evaluate('document.activeElement.id'), 'ssr-dialog-cancel');

    await navigateBeforeHydration('early-modeless-close');
    assert.deepEqual(await parsedDialogState(), [false, false, true, false, '', 'user', '', 'BODY', '0']);
    await evaluate(`new Promise((resolve) => {
      const node = document.getElementById('ssr-inspector');
      node.addEventListener('close', resolve, { once: true });
      node.close();
    })`);
    await hydrateNow();
    await assertHydratedDialogNodes();
    assert.deepEqual(await parsedDialogState(), [false, false, false, false, null, 'user', null, 'BODY', '2']);
    const mountInspector = "document.getElementById('ssr-mount-inspector')";
    await evaluate(`${mountInspector}.focus(); ${mountInspector}.click()`);
    await waitFor('fresh inspector markup', "document.getElementById('ssr-fresh-inspector') !== null");
    const freshState = () => evaluate(`(() => {
      const fresh = document.getElementById('ssr-fresh-inspector');
      const collision = window.__ssrSnapshot.dialogCollision;
      return [fresh.open, fresh.matches(':modal'), fresh.hasAttribute('data-svelix-ssr'),
        collision.getAttribute('data-svelix-ssr'), collision.hasAttribute('data-svelix-ssr-x'),
        document.activeElement.id, window.__ssrSnapshot.inspector.open];
    })()`);
    assert.deepEqual(await freshState(), [true, false, false, 'user', false, 'ssr-mount-inspector', false]);
    await evaluate(`${mountInspector}.click()`);
    await waitFor('fresh inspector removal', "document.getElementById('ssr-fresh-inspector') === null");
    await evaluate(`${mountInspector}.click()`);
    await waitFor('fresh inspector remount', "document.getElementById('ssr-fresh-inspector') !== null");
    assert.deepEqual(await freshState(), [true, false, false, 'user', false, 'ssr-mount-inspector', false]);
    assert.deepEqual(await ssrDialogEvents(), []);
  } catch (error) {
    error.message = `[dialog: early modal] ${error.message}`;
    throw error;
  }

  try {
    await navigateBeforeHydration('early-popover');
    const popoverFeatures = await evaluate(`(() => {
      const { help, helpTrigger } = window.__ssrSnapshot;
      return { methods: typeof help.showPopover === 'function' && CSS.supports('selector(:popover-open)'),
        invokers: 'popoverTargetElement' in helpTrigger, beforetoggle: 'onbeforetoggle' in help,
        toggle: 'ontoggle' in help };
    })()`);
    const inPlace = () => evaluate(`Object.entries(window.__ssrSnapshot).filter(([key]) =>
      key.startsWith('help') || key.startsWith('panel')).every(([, node]) => document.getElementById(node.id) === node)`);
    const parsedPopoverState = () => evaluate(`(() => {
      const { help, helpText, panel, panelText } = window.__ssrSnapshot;
      return [help.getAttribute('popover'), panel.getAttribute('popover'),
        help.parentElement.id, panel.parentElement.id, help.contains(helpText), panel.contains(panelText),
        getComputedStyle(help).display, getComputedStyle(panel).display,
        document.activeElement.id || document.activeElement.tagName,
        document.getElementById('ssr-popover-attachments').value, help.dataset.capturedPopover ?? null];
    })()`);
    const stateBeforeHydration = ['auto', 'manual', 'ssr-popover-example', 'ssr-popover-example', true, true,
      ...(popoverFeatures.methods ? ['none', 'none'] : ['block', 'block']), 'BODY', '0', null];
    assert.equal(await inPlace(), true);
    assert.deepEqual(await parsedPopoverState(), stateBeforeHydration);
    const events = "JSON.parse(document.getElementById('ssr-popover-events').value)";
    const assertActiveAttachment = async () => {
      assert.equal(await inPlace(), true);
      assert.deepEqual((await parsedPopoverState()).slice(-2), ['1', 'true']);
    };

    if (!popoverFeatures.methods) {
      console.log('SSR native popover methods unavailable; exercising the in-place inline content alternative.');
      await hydrateNow();
      await assertActiveAttachment();
      assert.deepEqual((await parsedPopoverState()).slice(0, -2), stateBeforeHydration.slice(0, -2));
      assert.deepEqual(await evaluate(events), []);
    } else {
      const expected = [
        ...(popoverFeatures.beforetoggle ? ['beforetoggle'] : []),
        ...(popoverFeatures.toggle ? ['toggle'] : [])
      ];
      const activateHelp = async (key, method) => {
        await evaluate(`window.__ssrSnapshot.${key}.focus()`);
        if (popoverFeatures.invokers) {
          const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
          await send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...enter });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
        } else await evaluate(`window.__ssrSnapshot.help.${method}()`);
      };
      if (!popoverFeatures.invokers) console.log('SSR popover invokers unavailable; using connected-node methods.');
      await evaluate(`(() => {
        window.__earlyPopoverEvents = [];
        const { help } = window.__ssrSnapshot;
        for (const type of ['beforetoggle', 'toggle']) {
          help.addEventListener(type, (event) => window.__earlyPopoverEvents.push(event.type));
        }
      })()`);
      const helpOpen = "window.__ssrSnapshot.help.matches(':popover-open')";
      const earlyEvents = 'window.__earlyPopoverEvents';
      await activateHelp('helpTrigger', 'showPopover');
      await waitFor('early popover opening', `${helpOpen} && ${earlyEvents}.length === ${expected.length}`);
      assert.deepEqual(await evaluate(earlyEvents), expected);
      assert.equal(await evaluate('document.activeElement.id'), 'ssr-help-trigger');

      await hydrateNow();
      await assertActiveAttachment();
      await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      assert.deepEqual((await parsedPopoverState()).slice(6, 9), ['block', 'none', 'ssr-help-trigger']);
      assert.equal(await evaluate(helpOpen), true);
      assert.deepEqual(await evaluate(earlyEvents), expected);
      assert.deepEqual(await evaluate(events), [], 'hydration must not replay early popover events');

      await activateHelp('helpHide', 'hidePopover');
      await waitFor('hydrated popover hiding', `!${helpOpen} && ${events}.length === ${expected.length}`);
      assert.deepEqual(await evaluate(events), expected);
      assert.equal((await parsedPopoverState())[6], 'none');
      await activateHelp('helpTrigger', 'showPopover');
      await waitFor('hydrated popover reopening', `${helpOpen} && ${events}.length === ${expected.length * 2}`);
      assert.deepEqual(await evaluate(events), [...expected, ...expected]);
      assert.deepEqual(await evaluate(earlyEvents), [...expected, ...expected, ...expected]);
      assert.equal(await evaluate('document.activeElement.id'), 'ssr-help-trigger');
      await assertActiveAttachment();
    }
    console.log('SSR scenario passed: popover: early invocation');
  } catch (error) {
    error.message = `[popover: early invocation] ${error.message}`;
    throw error;
  }

  try {
    await navigateBeforeHydration('early-disclosure');
    const disc = (id) => `document.getElementById(${JSON.stringify(id)})`;
    const faq = disc('ssr-faq');
    const peer = disc('ssr-peer');
    const expanded = disc('ssr-expanded');
    const collision = disc('ssr-disclosure-collision');
    const model = `JSON.parse(${disc('ssr-disc-model')}.value)`;
    const events = `JSON.parse(${disc('ssr-disc-events')}.value)`;
    const clickSummary = async (node) => {
      const { x, y } = await evaluate(`(() => {
        const summary = ${node}.querySelector('summary');
        summary.scrollIntoView({ block: 'center' });
        const rect = summary.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      })()`);
      for (const [type, buttons] of [['mousePressed', 1], ['mouseReleased', 0]]) {
        await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
      }
    };

    const parsedNames = () => evaluate(`[${disclosureNames.map(([label]) => disc(`ssr-disc-name-${label}`)).join(', ')}]
      .map((node) => [node.getAttribute('name'), node.hasAttribute('open'), node.open])`);
    const expectedNames = disclosureNames.map(([, name]) => [name, false, false]);
    assert.deepEqual(await parsedNames(), expectedNames);
    assert.deepEqual(await evaluate(`[
      ${faq}.open, ${peer}.open, ${expanded}.open, ${model},
      ${faq}.firstElementChild.tagName, ${faq}.firstElementChild.textContent,
      [...${faq}.children].slice(1).map((node) => node.id), ${peer}.children.length,
      ${peer}.firstElementChild.firstElementChild.getAttribute('aria-hidden'),
      ${faq}.getAttribute('data-svelix-ssr'), ${collision}.getAttribute('data-svelix-ssr'),
      ${collision}.getAttribute('data-svelix-ssr-x'), document.activeElement.tagName
    ]`), [true, false, true, [true, false], 'SUMMARY', 'A < B',
      ['ssr-faq-text', 'ssr-faq-extra'], 1, 'true', '', 'user', '', 'BODY']);

    const [nativeFirst, nativeSecond] = await evaluate(`(() => {
      const first = document.createElement('details');
      const second = document.createElement('details');
      first.setAttribute('name', 'disc-probe');
      second.setAttribute('name', 'disc-probe');
      document.body.append(first, second);
      try {
        first.open = true;
        second.open = true;
        return [first.open, second.open];
      } finally {
        first.remove();
        second.remove();
      }
    })()`);
    assert.equal(nativeSecond, true, 'native probe opens the requested member');
    const exclusive = !nativeFirst;
    console.log(`SSR native details name grouping: ${exclusive ? 'supported' : 'unavailable (independent behavior)'}.`);

    await evaluate(`window.__discEarlyToggles = [];
      for (const node of [${faq}, ${peer}, ${expanded}]) {
        node.addEventListener('toggle', (event) =>
          window.__discEarlyToggles.push([node.id, event.newState, node.open]));
      }`);
    await clickSummary(expanded);
    await clickSummary(peer);
    await waitFor('early disclosure toggles', `window.__discEarlyToggles.some(([id, state, open]) =>
      id === 'ssr-peer' && state === 'open' && open) && window.__discEarlyToggles.some(([id, state, open]) =>
      id === 'ssr-expanded' && state === 'closed' && !open) &&
      (${exclusive} ? window.__discEarlyToggles.some(([id, state, open]) => id === 'ssr-faq' && state === 'closed' && !open) : true)`);
    assert.deepEqual(await evaluate(`[${faq}.open, ${peer}.open, ${expanded}.open, ${model},
      document.activeElement === ${peer}.querySelector('summary')]`),
    [!exclusive, true, false, [true, false], true]);
    const earlyEvents = await evaluate('window.__discEarlyToggles');

    await hydrateNow();
    await waitFor('the hydrated disclosure bindings', `JSON.stringify(${model}) === '${JSON.stringify([!exclusive, true])}'`);
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    assert.equal(await evaluate(`Object.entries(window.__ssrSnapshot.disclosures).every(([id, [node, ...children]]) =>
      document.getElementById(id) === node && node.children.length === children.length &&
      children.every((child, index) => node.children[index] === child))`), true);
    assert.deepEqual(await parsedNames(), expectedNames);
    assert.deepEqual(await evaluate(`[
      ${faq}.open, ${peer}.open, ${expanded}.open, document.activeElement === ${peer}.querySelector('summary'),
      ${events}, window.__discEarlyToggles
    ]`), [!exclusive, true, false, true, [], earlyEvents]);
    assert.deepEqual(await evaluate(`[${faq}, ${peer}, ${expanded}, ${collision}].map((node) =>
      JSON.parse(node.dataset.capturedDisclosure))`),
    [[!exclusive, null, false], [true, null, false], [false, null, false], [false, 'user', false]]);
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('#ssr-disclosures details')]
      .flatMap((node) => [...node.attributes].filter(({name}) => name.startsWith('data-svelix-ssr'))
      .map(({name, value}) => [node.id, name, value]))`),
    [['ssr-disclosure-collision', 'data-svelix-ssr', 'user']]);

    await evaluate(`${disc('ssr-mount-disclosure')}.click()`);
    const fresh = disc('ssr-fresh-disclosure');
    assert.deepEqual(await evaluate(`[${expanded}.open, ${fresh}.open, JSON.parse(${fresh}.dataset.capturedDisclosure),
      ${fresh}.hasAttribute('data-svelix-ssr'), ${collision}.getAttribute('data-svelix-ssr'),
      ${collision}.hasAttribute('data-svelix-ssr-x')]`), [false, true, [true, null, false], false, 'user', false]);
    await evaluate(`${disc('ssr-remount-disclosure')}.click()`);
    assert.equal(await evaluate(`window.__ssrSnapshot.disclosures['ssr-disclosure-collision'][0].isConnected`), false);
    await evaluate(`${disc('ssr-remount-disclosure')}.click()`);
    assert.deepEqual(await evaluate(`[${collision} === window.__ssrSnapshot.disclosures['ssr-disclosure-collision'][0],
      ${collision}.getAttribute('data-svelix-ssr'), ${collision}.hasAttribute('data-svelix-ssr-x'),
      JSON.parse(${collision}.dataset.capturedDisclosure)]`), [false, 'user', false, [false, 'user', false]]);

    await evaluate(`${disc('ssr-disclosure-write')}.click()`);
    await waitFor('a parent write after hydration', `${faq}.open && !${peer}.open &&
      ${events}.includes('ssr-peer:open:closed')`);
    assert.deepEqual(await evaluate(model), [true, false]);
    await clickSummary(peer);
    await waitFor('a pointer toggle after hydration', `JSON.stringify(${model}) === '${JSON.stringify([!exclusive, true])}' &&
      ${events}.includes('ssr-peer:closed:open')`);
    assert.deepEqual(await evaluate(`[${faq}.open, ${peer}.open, document.activeElement === ${peer}.querySelector('summary')]`),
      [!exclusive, true, true]);
    console.log('SSR scenario passed: disclosure: early toggle');
  } catch (error) {
    error.message = `[disclosure: early toggle] ${error.message}`;
    throw error;
  }

  try {
    await navigateBeforeHydration('early-select');
    const node = (id) => `document.getElementById("ssr-select-${id}")`;
    const model = `JSON.parse(${node('model')}.value)`;
    const selection = () => evaluate(`[${['plan','list','null','many','default','native'].map(node)}]
      .map(n => [n.selectedIndex, [...n.selectedOptions].map(o => o.value),
        [...n.options].filter(o => o.defaultSelected).map(o => o.value)])`);
    const initial = [[1, ['pro'], ['pro']], [2, ['pro'], ['pro']], [-1, [], []],
      [0, ['basic','pro'], ['basic','pro']], [1, ['pro'], ['pro']], [1, ['Second'], ['Second']]];
    const matrix = () => evaluate(`[...document.querySelectorAll('#ssr-selects select[id^="ssr-sel-"]')].map(n =>
      [n.id, n.getAttribute('size'), n.selectedIndex, new FormData(n.form).getAll(n.name)])`);
    const sizes = [null, null, null, '1', '2', '3', '1.5', '2.5', '0', '-1', 'NaN', 'Infinity'];
    const expected = [];
    for (const [i, size] of sizes.entries()) {
      for (const mode of i === 7 ? ['native', 'one-way'] : ['native', 'one-way', 'bound']) {
        const larger = ['2', '3', '2.5'].includes(size);
        const index = mode !== 'native' ? 1 : larger ? -1 : 0;
        for (const kind of ['size', 'native']) {
          expected.push([`ssr-sel-${kind}-${i}-${mode}`, size, index, index < 0 ? [] : [index ? 'pro' : 'basic']]);
        }
      }
    }
    assert.deepEqual(await selection(), initial);
    assert.deepEqual(await matrix(), expected);
    assert.deepEqual(await evaluate(`[${node('null')}.size, ${node('plan')}.getAttribute('data-svelix-ssr'),
      ${node('list')}.getAttribute('data-svelix-ssr'), ${node('list')}.getAttribute('data-svelix-ssr-x')]`), [3, '', 'user', '']);
    const arrow = async (direction) => {
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', { type, key: direction, code: direction, windowsVirtualKeyCode: direction === 'ArrowUp' ? 38 : 40 });
      }
    };
    await evaluate(`${node('plan')}.focus()`);
    await arrow('ArrowUp');
    assert.equal(await evaluate(`${node('plan')}.value`), 'basic');
    await evaluate(`${node('plan')}.form.reset()`);
    assert.deepEqual(await selection(), initial);
    await evaluate(`${node('null')}.focus()`);
    await arrow('ArrowDown');
    const earlyClear = async (control, index) => {
      const { x, y } = await evaluate(`(() => {
        const node = ${control};
        const option = node.options[${index}];
        window.__earlySelect = [];
        for (const type of ['input', 'change', 'click']) {
          node.addEventListener(type, event => window.__earlySelect.push([type, event.isTrusted]), { once: true });
        }
        option.scrollIntoView({ block: 'center' });
        const rect = option.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      })()`);
      for (const [type, buttons] of [['mousePressed', 1], ['mouseReleased', 0]]) {
        await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1, modifiers: 2 });
      }
      return evaluate(`[${control}.selectedIndex, window.__earlySelect]`);
    };
    const peer = "document.getElementById('ssr-sel-native-5-one-way')";
    const [peerIndex, peerEvents] = await earlyClear(peer, 1);
    const cleared = peerIndex === -1;
    assert.deepEqual([peerIndex, peerEvents], cleared
      ? [-1, [['input', true], ['change', true], ['click', true]]] : [1, [['click', true]]]);
    await evaluate(`${peer}.selectedIndex = 1`);
    assert.deepEqual(await earlyClear(node('list'), 2), [cleared ? -1 : 2, peerEvents]);
    if (!cleared) {
      console.log('SSR native Ctrl-click retained selection. Clearing selectedIndex before hydration.');
      await evaluate(`${node('list')}.selectedIndex = -1`);
    }
    assert.deepEqual(await evaluate(`[${node('list')}.selectedIndex, ${node('null')}.value, document.activeElement.id]`),
      [-1, 'basic', 'ssr-select-list']);
    await hydrateNow();
    assert.equal(await evaluate(`Object.entries(window.__ssrSnapshot.selects).every(([id, [node, ...options]]) =>
      document.getElementById(id) === node && options.length === node.options.length &&
      options.every((o, i) => o === node.options[i]))`), true);
    assert.equal(await evaluate('document.activeElement.id'), 'ssr-select-list');
    assert.deepEqual(await matrix(), expected);
    await evaluate(`document.querySelectorAll('select[id^="ssr-sel-native-"][id$="-one-way"]').forEach(node => {
      node.options[0].defaultSelected = true;
      node.options[1].defaultSelected = false;
      node.value = 'pro';
    })`);
    assert.deepEqual(await selection(), [[1, ['pro'], ['basic']], [-1, [], ['pro']], [0, ['basic'], []],
      [0, ['basic','pro'], ['basic']], ...initial.slice(4)]);
    assert.deepEqual(await evaluate(`[${model}.selectedPlan, ${model}.selectedList, ${model}.selectedNull,
      ${model}.selectedMany, ${model}.selectEvents, JSON.parse(${node('list')}.dataset.capturedSelect)]`),
    ['pro', null, 'basic', ['pro', 'basic'], [], [-1, false]]);
    const markers = () => evaluate(`[...document.querySelectorAll('#ssr-selects select')].flatMap(n =>
      [...n.attributes].filter(a => a.name.startsWith('data-svelix-ssr')).map(a => [n.id, a.name, a.value]))`);
    const caller = ['ssr-select-list', 'data-svelix-ssr', 'user'];
    assert.deepEqual(await markers(), [caller]);
    for (let i = 0; i < 3; i++) {
      await evaluate(`${node('new')}.click()`);
      if (i === 1) continue;
      assert.deepEqual(await markers(), [caller, ['ssr-select-fresh', 'data-svelix-ssr', 'user']]);
      assert.deepEqual(await evaluate(`JSON.parse(${node('fresh')}.dataset.capturedSelect)`), [1, false]);
    }
    await evaluate(`${node('plan')}.focus()`);
    await arrow('ArrowUp');
    assert.deepEqual(await evaluate(`[${model}.selectedPlan, ${model}.selectEvents]`),
      ['basic', ['ssr-select-plan:input', 'ssr-select-plan:change']]);
    await arrow('ArrowDown');
    await evaluate(`${node('plan')}.form.reset()`);
    await waitFor('select reset', `${model}.selectedPlan === 'basic' && ${model}.selectedNull === null`);
    assert.deepEqual(await evaluate(`[${model}.selectedList, ${model}.selectedMany]`), ['pro', ['basic']]);
    assert.deepEqual(await selection(), [[0, ['basic'], ['basic']], initial[1], initial[2],
      [0, ['basic'], ['basic']], ...initial.slice(4)]);
    const basicRows = (modes) => expected.map(row => modes.some(mode => row[0].endsWith(mode))
      ? [row[0], row[1], 0, ['basic']] : row);
    assert.deepEqual(await matrix(), basicRows(['one-way']));
    await evaluate("document.getElementById('ssr-sel-size-write').click()");
    await evaluate(`document.querySelectorAll('select[id^="ssr-sel-native-"][id$="-bound"]')
      .forEach(node => { node.value = 'basic'; })`);
    assert.deepEqual(await matrix(), basicRows(['one-way', 'bound']));
    console.log('SSR scenario passed: select: hydration');
  } catch (error) {
    error.message = `[select: hydration] ${error.message}`;
    throw error;
  }

  for (const [scenario, live] of [
    ['untouched', 'Edited'], ['caret', 'Edited'], ['backward', 'Edited'], ['clear', ''], ['changed', 'Changed']
  ]) {
    try {
      await navigateBeforeHydration('notes-' + scenario);
      const node = `document.getElementById('ssr-notes')`;
      const model = `JSON.parse(document.getElementById('ssr-notes-model').value)`;
      const state = () => evaluate(`window.__ssrSnapshot.textareas.map(n =>
        [document.getElementById(n.id) === n, n.value, n.defaultValue])`);
      const escaped = '\n<& </textarea>\nText';
      const rest = [[true, escaped, escaped], [true, '', '']];
      assert.deepEqual(await state(), [[true, 'Edited', 'Edited'], ...rest]);
      await evaluate(`${node}.focus()`);
      if (scenario === 'caret') await evaluate(`${node}.setSelectionRange(4, 4)`);
      if (scenario === 'backward') await evaluate(`${node}.setSelectionRange(1, 3, 'backward')`);
      if (scenario === 'clear' || scenario === 'changed') {
        await evaluate(`${node}.select()`);
        await send('Input.insertText', { text: 'Temporary' });
        assert.equal(await evaluate(`${node}.value`), 'Temporary');
        await evaluate(`${node}.form.reset()`);
        assert.deepEqual(await state(), [[true, 'Edited', 'Edited'], ...rest]);
        await evaluate(`${node}.select()`);
        if (live === '') {
          for (const type of ['keyDown', 'keyUp']) {
            await send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
          }
        } else {
          await send('Input.insertText', { text: live });
          await evaluate(`${node}.setSelectionRange(1, 3, 'backward')`);
        }
      }
      assert.deepEqual(await state(), [[true, live, 'Edited'], ...rest]);
      const selection = () => evaluate(`[document.activeElement === ${node}, ${node}.selectionStart,
        ${node}.selectionEnd, ${node}.selectionDirection]`);
      const before = await selection();
      assert.equal(before[0], true);
      if (scenario === 'caret') assert.deepEqual(before.slice(1, 3), [4, 4]);
      if (scenario === 'changed' || scenario === 'backward') assert.deepEqual(before, [true, 1, 3, 'backward']);
      await hydrateNow();
      // The live value is LF-normalized. Native defaultValue keeps the source text.
      rest[0][2] = '\r\n<& </textarea>\rText';
      assert.deepEqual(await state(), [[true, live, 'Original'], ...rest]);
      assert.deepEqual(await evaluate(`JSON.parse(${node}.dataset.textAtAttachment)`), [live, 'Original']);
      assert.deepEqual(await selection(), before);
      assert.deepEqual(await evaluate(`JSON.parse(${node}.dataset.selectionAtAttachment)`), before.slice(1));
      assert.deepEqual(await evaluate(model), { notes: live, noteEvents: 0, freshNotes: 'Edited' });
      await evaluate("document.getElementById('ssr-add-notes').click()");
      const fresh = `document.getElementById('ssr-fresh-notes')`;
      assert.deepEqual(await evaluate(`[${fresh}.value, ${fresh}.defaultValue]`), ['Edited', 'Original']);
      await evaluate(`${node}.form.reset()`);
      await waitFor('both reset bindings', `${model}.notes === 'Original' && ${model}.freshNotes === 'Original'`);
      assert.deepEqual(await state(), [[true, 'Original', 'Original'], ...rest]);
      assert.deepEqual(await evaluate(`[${fresh}.value, ${model}.noteEvents, new FormData(${node}.form).get('notes')]`),
        ['Original', 0, 'Original']);
      await evaluate(`${node}.select()`);
      await send('Input.insertText', { text: 'Later' });
      assert.deepEqual(await evaluate(`[${node}.value, ${model}.notes, ${model}.noteEvents]`), ['Later', 'Later', 1]);
      console.log(`SSR scenario passed: textarea: early edit (${scenario})`);
    } catch (error) {
      error.message = `[textarea: early edit (${scenario})] ${error.message}`;
      throw error;
    }
  }

  assert.deepEqual(diagnostics, [], 'post-hydration interactions produced unexpected warnings or errors');
  console.log(`SSR and hydration fixture passed in ${executable}.`);
} finally {
  rejectPending(new Error('SSR fixture is shutting down'));
  server?.close();
  if (socket) socket.close();
  killBrowser(chrome);
  rmSync(profile, { recursive: true, force: true });
  rmSync(workDir, { recursive: true, force: true });
}
