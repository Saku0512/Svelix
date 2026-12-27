// Builds the Svelte fixture and drives it through system Chrome using the
// DevTools Protocol. This keeps component behavior tests in a real browser
// without adding a browser automation dependency.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const fixtureRoot = join(root, 'tests/components');
const output = mkdtempSync(join(tmpdir(), 'svelix-components-output-'));
const profile = mkdtempSync(join(tmpdir(), 'svelix-components-chrome-'));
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

let chromeLog = '';
const pending = new Map();
let server;
let chrome;
let socket;
let messageId = 0;

function rejectPending(error) {
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(error);
  }
  pending.clear();
}

try {
  await build({
    root: fixtureRoot,
    configFile: false,
    logLevel: 'silent',
    plugins: [svelte()],
    build: { outDir: output, emptyOutDir: true }
  });

  server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
      const requested = pathname === '/' ? '/index.html' : pathname;
      const file = normalize(join(output, requested));
      if (file !== output && !file.startsWith(output + sep)) {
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
  let chromeLaunchError;
  chrome.on('error', (error) => {
    chromeLaunchError = error;
  });

  let debugPort = '';
  const started = Date.now();
  while (!debugPort) {
    if (chromeLaunchError) {
      throw new Error(`Could not start Chrome (${executable}): ${chromeLaunchError.message}`);
    }
    if (chrome.exitCode !== null) {
      throw new Error(`Chrome exited before opening a debugging port.\n${chromeLog}`);
    }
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

  const pageErrors = [];
  socket = new WebSocket(page.webSocketDebuggerUrl);
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params?.exceptionDetails;
      pageErrors.push(detail?.exception?.description || detail?.text || 'Unhandled page exception');
      return;
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
      const args = (message.params.args ?? []).map((arg) => arg.description ?? String(arg.value ?? '')).join(' ');
      pageErrors.push(`console.error: ${args}`);
      return;
    }
    if (message.id && pending.has(message.id)) {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      clearTimeout(entry.timer);
      entry.resolve(message);
    }
  });
  socket.addEventListener('close', () => {
    rejectPending(new Error('Chrome DevTools socket closed'));
  });
  socket.addEventListener('error', () => {
    rejectPending(new Error('Chrome DevTools socket error'));
  });
  await new Promise((resolveOpen, rejectOpen) => {
    const timer = setTimeout(() => {
      rejectOpen(new Error(`Chrome DevTools connection timed out after ${SOCKET_OPEN_MS}ms`));
    }, SOCKET_OPEN_MS);
    socket.addEventListener('open', () => {
      clearTimeout(timer);
      resolveOpen();
    }, { once: true });
    socket.addEventListener('error', () => {
      clearTimeout(timer);
      rejectOpen(new Error('Chrome DevTools connection failed'));
    }, { once: true });
  });

  const send = (method, params = {}) => new Promise((resolveSend, rejectSend) => {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      rejectSend(new Error(`Chrome DevTools socket is not open for ${method}`));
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
      const description = detail.exception?.description || detail.text || 'Page evaluation failed';
      throw new Error(description);
    }
    return evaluated.result.value;
  };
  const key = async (value, code, virtualKeyCode) => {
    const event = {
      key: value,
      code,
      windowsVirtualKeyCode: virtualKeyCode,
      nativeVirtualKeyCode: virtualKeyCode
    };
    const character = value === 'Enter' ? '\r' : value === ' ' ? value : '';
    const text = character ? { text: character, unmodifiedText: character } : {};
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, ...text });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
  };
  const mouseClick = async (id, childSelector) => {
    const box = await evaluate(`(() => {
      const root = document.getElementById(${JSON.stringify(id)});
      const element = ${childSelector ? `root.querySelector(${JSON.stringify(childSelector)})` : 'root'};
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const rect = element.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, id: element.id };
    })()`);
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: box.x,
      y: box.y,
      button: 'left',
      buttons: 1,
      clickCount: 1
    });
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: box.x,
      y: box.y,
      button: 'left',
      buttons: 0,
      clickCount: 1
    });
    // Wait for native reset default action and Input's macrotask group sync.
    await evaluate(`new Promise((resolve) => setTimeout(resolve, 0))`);
  };

  const runCase = async (name, fn) => {
    try {
      await fn();
    } catch (error) {
      if (error instanceof Error) {
        error.message = `[${name}] ${error.message}`;
      }
      throw error;
    }
  };

  const getAxNode = async (id, childSelector) => {
    const root = `document.getElementById(${JSON.stringify(id)})`;
    const resolved = await send('Runtime.evaluate', {
      expression: childSelector ? `${root}.querySelector(${JSON.stringify(childSelector)})` : root,
      returnByValue: false
    });
    if (!resolved.result?.objectId) throw new Error(`Element #${id} not found for AX inspection`);
    const { nodes } = await send('Accessibility.getPartialAXTree', {
      objectId: resolved.result.objectId,
      fetchRelatives: false
    });
    const node = nodes.find((item) => !item.ignored) ?? nodes[0];
    const props = Object.fromEntries(
      (node?.properties ?? []).map((prop) => [prop.name, prop.value?.value])
    );
    return {
      ignored: Boolean(node?.ignored),
      role: node?.role?.value ?? null,
      name: node?.name?.value ?? null,
      description: node?.description?.value ?? null,
      properties: props,
      controls: node?.properties?.find((prop) => prop.name === 'controls')?.value?.relatedNodes ?? []
    };
  };

  await send('Runtime.enable');
  await send('Accessibility.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (await evaluate(`document.body?.dataset.ready === 'true'`)) break;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 50));
  }
  assert.equal(await evaluate(`document.body?.dataset.ready`), 'true', 'fixture did not mount');

  const initialFocus = await evaluate('document.activeElement.tagName');
  const details = await evaluate(`(() => {
    const style = (id, pseudo) => getComputedStyle(document.getElementById(id), pseudo);
    const email = document.getElementById('email');
    const invalid = document.getElementById('invalid');
    const nativeInvalid = document.getElementById('native-invalid');
    const accepted = document.getElementById('accepted');
    const upload = document.getElementById('upload');
    return {
      buttonTag: document.getElementById('keyboard').tagName,
      inputTag: email.tagName,
      submitType: document.getElementById('submit').type,
      noSubmitType: document.getElementById('no-submit').type,
      disabledInput: document.getElementById('disabled-input').disabled,
      variants: ['keyboard', 'secondary', 'outline', 'ghost'].map((id) =>
        document.getElementById(id).dataset.svelixVariant
      ),
      formData: Object.fromEntries(
        [...new FormData(
          document.getElementById('native-form'),
          document.getElementById('submit')
        )].filter(([name]) => name !== 'upload')
      ),
      email: {
        type: email.type,
        name: email.name,
        autocomplete: email.autocomplete,
        required: email.required,
        label: email.labels[0].textContent
      },
      invalid: {
        ariaInvalid: invalid.getAttribute('aria-invalid'),
        describedBy: invalid.getAttribute('aria-describedby'),
        nativeConstraint: nativeInvalid.validity.patternMismatch
      },
      specialTypes: {
        checkboxType: accepted.type,
        checkboxValue: accepted.value,
        checkboxChecked: accepted.checked,
        radioS: document.getElementById('size-s').checked,
        radioM: document.getElementById('size-m').checked,
        plainRadioA: document.getElementById('plain-radio-a').checked,
        plainRadioB: document.getElementById('plain-radio-b').checked,
        mixedCaseType: document.getElementById('mixed-case-checkbox').type,
        fileType: upload.type,
        fileValue: upload.value
      },
      styles: {
        primary: style('keyboard').backgroundColor,
        secondary: style('secondary').backgroundColor,
        outlineBorder: style('outline').borderColor,
        ghost: style('ghost').backgroundColor,
        disabled: style('disabled').backgroundColor,
        disabledInput: style('disabled-input').backgroundColor,
        placeholderColor: style('tab-input', '::placeholder').color,
        placeholderOpacity: style('tab-input', '::placeholder').opacity,
        customButton: style('custom-button').backgroundColor,
        invalidBorder: style('invalid').borderColor,
        readonly: style('readonly').backgroundColor,
        customInputBorder: style('custom-input').borderColor,
        buttonMinBlockSize: style('keyboard').minBlockSize,
        inputMinBlockSize: style('email').minBlockSize,
        plainButtonMinBlockSize: style('plain-button').minBlockSize,
        plainInputMinBlockSize: style('plain-input').minBlockSize,
        checkboxAccent: style('accepted').accentColor,
        radioAccent: style('size-m').accentColor,
        darkPrimary: style('dark-primary').backgroundColor,
        darkEmailBg: style('dark-email').backgroundColor,
        darkEmailFg: style('dark-email').color,
        darkCheckboxAccent: style('dark-checkbox').accentColor
      },
      bound: {
        input: document.getElementById('bound').value,
        output: document.getElementById('bound-value').value
      }
    };
  })()`);

  assert.equal(details.buttonTag, 'BUTTON');
  assert.equal(details.inputTag, 'INPUT');
  assert.equal(details.submitType, 'submit');
  assert.equal(details.noSubmitType, 'button');
  assert.equal(details.disabledInput, true);
  assert.deepEqual(details.variants, ['primary', 'secondary', 'outline', 'ghost']);
  assert.deepEqual(details.formData, {
    email: 'person@example.com',
    bound: 'initial',
    size: 'm',
    plain: 'b',
    intent: 'save'
  });
  assert.deepEqual(details.email, {
    type: 'email',
    name: 'email',
    autocomplete: 'email',
    required: true,
    label: 'Email address'
  });
  assert.deepEqual(details.invalid, {
    ariaInvalid: 'true',
    describedBy: 'invalid-error',
    nativeConstraint: true
  });
  assert.deepEqual(details.specialTypes, {
    checkboxType: 'checkbox',
    checkboxValue: 'yes',
    checkboxChecked: false,
    radioS: false,
    radioM: true,
    plainRadioA: false,
    plainRadioB: true,
    mixedCaseType: 'checkbox',
    fileType: 'file',
    fileValue: ''
  });
  assert.equal(details.styles.primary, 'rgb(29, 78, 216)');
  assert.equal(details.styles.secondary, 'rgb(226, 232, 240)');
  assert.equal(details.styles.outlineBorder, 'rgb(100, 116, 139)');
  assert.equal(details.styles.ghost, 'rgba(0, 0, 0, 0)');
  assert.equal(details.styles.disabled, 'rgb(241, 245, 249)');
  assert.equal(details.styles.disabledInput, 'rgb(241, 245, 249)');
  assert.equal(details.styles.placeholderColor, 'rgb(71, 85, 105)');
  assert.equal(details.styles.placeholderOpacity, '1');
  assert.equal(details.styles.customButton, 'rgb(4, 120, 87)');
  assert.equal(details.styles.invalidBorder, 'rgb(185, 28, 28)');
  assert.equal(details.styles.readonly, 'rgb(241, 245, 249)');
  assert.equal(details.styles.customInputBorder, 'rgb(124, 58, 237)');
  assert.equal(details.styles.buttonMinBlockSize, '48px');
  assert.equal(details.styles.inputMinBlockSize, '48px');
  assert.notEqual(details.styles.plainButtonMinBlockSize, '48px');
  assert.notEqual(details.styles.plainInputMinBlockSize, '48px');
  assert.equal(details.styles.checkboxAccent, 'rgb(29, 78, 216)');
  assert.equal(details.styles.radioAccent, 'rgb(29, 78, 216)');
  assert.equal(details.styles.darkPrimary, 'rgb(147, 197, 253)');
  assert.equal(details.styles.darkEmailBg, 'rgb(15, 23, 42)');
  assert.equal(details.styles.darkEmailFg, 'rgb(248, 250, 252)');
  assert.equal(details.styles.darkCheckboxAccent, 'rgb(147, 197, 253)');
  assert.deepEqual(details.bound, { input: 'initial', output: 'initial' });

  await evaluate(`(() => {
    const nativeInvalid = document.getElementById('native-invalid');
    nativeInvalid.focus();
    nativeInvalid.setSelectionRange(nativeInvalid.value.length, nativeInvalid.value.length);
  })()`);
  await key('Backspace', 'Backspace', 8);
  await key('Tab', 'Tab', 9);
  const nativeInvalidPresentation = await evaluate(`(() => {
    const input = document.getElementById('native-invalid');
    return {
      userInvalid: input.matches(':user-invalid'),
      borderColor: getComputedStyle(input).borderColor
    };
  })()`);
  assert.deepEqual(nativeInvalidPresentation, {
    userInvalid: true,
    borderColor: 'rgb(185, 28, 28)'
  });

  await evaluate(`document.getElementById('tab-start').focus()`);
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'keyboard');
  assert.equal(await evaluate(`getComputedStyle(document.activeElement).outlineStyle`), 'solid');

  await key('Enter', 'Enter', 13);
  assert.equal(await evaluate(`document.getElementById('keyboard-count').value`), '1');
  await key(' ', 'Space', 32);
  assert.equal(await evaluate(`document.getElementById('keyboard-count').value`), '2');

  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'tab-input', 'disabled button must be skipped');
  assert.equal(await evaluate(`getComputedStyle(document.activeElement).outlineStyle`), 'solid');

  await evaluate(`document.getElementById('disabled').click()`);
  assert.equal(await evaluate(`document.getElementById('disabled-count').value`), '0');
  assert.equal(await evaluate(`
    document.getElementById('disabled').focus();
    document.activeElement.id;
  `), 'tab-input');
  assert.equal(await evaluate(`
    document.getElementById('disabled-input').focus();
    document.activeElement.id;
  `), 'tab-input');

  await evaluate(`document.getElementById('no-submit').click()`);
  assert.equal(await evaluate(`document.getElementById('submission-count').value`), '0');
  await evaluate(`document.getElementById('submit').click()`);
  assert.equal(await evaluate(`document.getElementById('submission-count').value`), '1');
  assert.equal(await evaluate(`document.getElementById('last-submitter').value`), 'submit');

  await evaluate(`
    const input = document.getElementById('bound');
    input.value = 'changed';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'changed' }));
    Promise.resolve();
  `);
  assert.equal(await evaluate(`document.getElementById('bound-value').value`), 'changed');
  await evaluate(`document.getElementById('form-reset').click(); new Promise(requestAnimationFrame)`);
  assert.deepEqual(await evaluate(`({
    input: document.getElementById('bound').value,
    output: document.getElementById('bound-value').value
  })`), { input: 'initial', output: 'initial' });

  await evaluate(`
    const checkbox = document.getElementById('accepted');
    checkbox.click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    checked: document.getElementById('accepted').checked,
    output: document.getElementById('accepted-value').value
  })`), { checked: true, output: 'true' });

  await evaluate(`
    document.getElementById('size-s').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    s: document.getElementById('size-s').checked,
    m: document.getElementById('size-m').checked,
    output: document.getElementById('size-value').value
  })`), { s: true, m: false, output: 's' });

  await evaluate(`
    document.getElementById('plain-radio-a').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    a: document.getElementById('plain-radio-a').checked,
    b: document.getElementById('plain-radio-b').checked,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) => name === 'plain')
    )
  })`), { a: true, b: false, form: { plain: 'a' } });
  await mouseClick('form-reset');
  assert.deepEqual(await evaluate(`({
    a: document.getElementById('plain-radio-a').checked,
    b: document.getElementById('plain-radio-b').checked,
    size: document.getElementById('size-value').value,
    sizeS: document.getElementById('size-s').checked,
    sizeM: document.getElementById('size-m').checked,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) =>
        name === 'plain' || name === 'size'
      )
    )
  })`), {
    a: false,
    b: true,
    // Unbound radios restore native checked defaults; bind:group reset clears to null.
    size: '',
    sizeS: false,
    sizeM: false,
    form: { plain: 'b' }
  });

  // The earlier form reset restores rice via defaultChecked and syncs bind:group.
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    riceDefault: document.getElementById('topping-rice').defaultChecked,
    beansDefault: document.getElementById('topping-beans').defaultChecked,
    output: document.getElementById('toppings-value').value
  })`), {
    rice: true,
    beans: false,
    riceDefault: true,
    beansDefault: false,
    output: 'rice'
  });

  await evaluate(`
    document.getElementById('topping-beans').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    output: document.getElementById('toppings-value').value,
    changes: document.getElementById('topping-changes').value,
    riceDefault: document.getElementById('topping-rice').defaultChecked,
    beansDefault: document.getElementById('topping-beans').defaultChecked
  })`), {
    rice: true,
    beans: true,
    output: 'rice,beans',
    changes: '1',
    riceDefault: true,
    beansDefault: false
  });
  await evaluate(`
    document.getElementById('topping-rice').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    output: document.getElementById('toppings-value').value,
    changes: document.getElementById('topping-changes').value
  })`), {
    rice: false,
    beans: true,
    output: 'beans',
    changes: '2'
  });

  assert.equal(await evaluate(`document.getElementById('upload').value`), '');
  assert.equal(await evaluate(`document.getElementById('upload-count').value`), '0');
  assert.equal(
    await evaluate(`{
      const input = document.getElementById('upload');
      try {
        input.value = 'C:\\\\fake\\\\path.txt';
        'assigned';
      } catch (error) {
        error.name;
      }
    }`),
    'InvalidStateError',
    'non-empty file values must remain unsettable'
  );
  await evaluate(`(() => {
    const upload = document.getElementById('upload');
    const transfer = new DataTransfer();
    transfer.items.add(new File(['hello'], 'hello.txt', { type: 'text/plain' }));
    upload.files = transfer.files;
    upload.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  assert.deepEqual(await evaluate(`({
    count: document.getElementById('upload-count').value,
    name: document.getElementById('upload-name').value,
    files: document.getElementById('upload').files.length
  })`), { count: '1', name: 'hello.txt', files: 1 });
  await mouseClick('form-reset');
  assert.deepEqual(await evaluate(`({
    count: document.getElementById('upload-count').value,
    name: document.getElementById('upload-name').value,
    files: document.getElementById('upload').files.length,
    value: document.getElementById('upload').value,
    accepted: document.getElementById('accepted').checked,
    acceptedOutput: document.getElementById('accepted-value').value,
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    riceDefault: document.getElementById('topping-rice').defaultChecked,
    beansDefault: document.getElementById('topping-beans').defaultChecked,
    toppings: document.getElementById('toppings-value').value,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) =>
        name === 'topping' || name === 'accepted'
      )
    )
  })`), {
    count: '0',
    name: '',
    files: 0,
    value: '',
    accepted: false,
    acceptedOutput: 'false',
    rice: true,
    beans: false,
    riceDefault: true,
    beansDefault: false,
    toppings: 'rice',
    form: { topping: 'rice' }
  });

  // Trusted keyboard activation of reset must also resync group after native defaults.
  await evaluate(`
    document.getElementById('topping-beans').click();
    Promise.resolve();
  `);
  assert.equal(await evaluate(`document.getElementById('toppings-value').value`), 'rice,beans');
  await evaluate(`document.getElementById('form-reset').focus()`);
  await key('Enter', 'Enter', 13);
  await evaluate(`new Promise((resolve) => setTimeout(resolve, 0))`);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) => name === 'topping')
    )
  })`), {
    rice: true,
    beans: false,
    toppings: 'rice',
    form: { topping: 'rice' }
  });

  // Moving form ownership must listen to the new owner, not the mount-time form.
  assert.deepEqual(await evaluate(`({
    formAttr: document.getElementById('moveable-topping').getAttribute('form'),
    formId: document.getElementById('moveable-form').value,
    checked: document.getElementById('moveable-topping').checked,
    group: document.getElementById('moveable-group').value
  })`), {
    formAttr: 'form-a',
    formId: 'form-a',
    checked: true,
    group: 'x'
  });
  await evaluate(`
    document.getElementById('moveable-topping').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    checked: document.getElementById('moveable-topping').checked,
    group: document.getElementById('moveable-group').value
  })`), { checked: false, group: '' });
  await evaluate(`
    document.getElementById('reassign-form').click();
    Promise.resolve();
  `);
  assert.equal(await evaluate(`document.getElementById('moveable-form').value`), 'form-b');
  assert.equal(await evaluate(`document.getElementById('moveable-topping').getAttribute('form')`), 'form-b');
  await mouseClick('reset-form-a');
  assert.deepEqual(await evaluate(`({
    checked: document.getElementById('moveable-topping').checked,
    group: document.getElementById('moveable-group').value
  })`), {
    checked: false,
    group: ''
  }, 'resetting the previous form owner must not affect the reassigned control');
  await mouseClick('reset-form-b');
  assert.deepEqual(await evaluate(`({
    checked: document.getElementById('moveable-topping').checked,
    group: document.getElementById('moveable-group').value,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('form-b'))].filter(([name]) => name === 'moveable')
    )
  })`), {
    checked: true,
    group: 'x',
    form: { moveable: 'x' }
  });

  // Programmatic reset followed immediately by a new selection must keep the selection.
  await evaluate(`
    document.getElementById('topping-beans').click();
    Promise.resolve();
  `);
  assert.equal(await evaluate(`document.getElementById('toppings-value').value`), 'rice,beans');
  await evaluate(`
    document.getElementById('reset-then-select').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value
  })`), {
    rice: false,
    beans: true,
    toppings: 'beans'
  });

  // Synthetic reset events must not rewrite the group model.
  await evaluate(`
    document.getElementById('synthetic-reset').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value
  })`), {
    rice: false,
    beans: true,
    toppings: 'beans'
  });

  // Canceled native reset must leave the model alone.
  await evaluate(`
    document.getElementById('canceled-reset').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value
  })`), {
    rice: false,
    beans: true,
    toppings: 'beans'
  });

  // A real programmatic form.reset() still restores the frozen default afterward.
  await evaluate(`
    document.getElementById('native-form').reset();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) => name === 'topping')
    )
  })`), {
    rice: true,
    beans: false,
    toppings: 'rice',
    form: { topping: 'rice' }
  });

  // Verify HTMLFormElement.prototype.reset remains native and unchanged across mount/unmount.
  assert.deepEqual(await evaluate(`(() => {
    const before = HTMLFormElement.prototype.reset;
    const isNativeBefore = Function.prototype.toString.call(before).includes('[native code]');
    document.getElementById('toggle-mountable-group').click();
    return Promise.resolve().then(() => {
      const afterUnmount = HTMLFormElement.prototype.reset;
      document.getElementById('toggle-mountable-group').click();
      return Promise.resolve().then(() => ({
        isNativeBefore,
        sameAfterUnmount: before === afterUnmount,
        sameAfterRemount: before === HTMLFormElement.prototype.reset
      }));
    });
  })()`), {
    isNativeBefore: true,
    sameAfterUnmount: true,
    sameAfterRemount: true
  });

  // Verify a canceled reset followed by a valid reset in the same task syncs the model.
  await evaluate(`
    document.getElementById('topping-beans').click();
    Promise.resolve();
  `);
  assert.equal(await evaluate(`document.getElementById('toppings-value').value`), 'rice,beans');
  await evaluate(`
    document.getElementById('canceled-then-valid-reset').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) => name === 'topping')
    )
  })`), {
    rice: true,
    beans: false,
    toppings: 'rice',
    form: { topping: 'rice' }
  });

  // Verify two consecutive valid resets in the same task restore the default state.
  await evaluate(`
    document.getElementById('topping-beans').click();
    Promise.resolve();
  `);
  assert.equal(await evaluate(`document.getElementById('toppings-value').value`), 'rice,beans');
  await evaluate(`
    document.getElementById('double-valid-reset').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rice: document.getElementById('topping-rice').checked,
    beans: document.getElementById('topping-beans').checked,
    toppings: document.getElementById('toppings-value').value,
    form: Object.fromEntries(
      [...new FormData(document.getElementById('native-form'))].filter(([name]) => name === 'topping')
    )
  })`), {
    rice: true,
    beans: false,
    toppings: 'rice',
    form: { topping: 'rice' }
  });

  // Verify updating a group in form B does not cancel form A's pending reset.
  await evaluate(`
    document.getElementById('isolated-a-checkbox').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    aChecked: document.getElementById('isolated-a-checkbox').checked,
    aGroup: document.getElementById('isolated-a-group').value
  })`), { aChecked: true, aGroup: 'x' });
  await evaluate(`
    document.getElementById('reset-a-then-update-b').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    aChecked: document.getElementById('isolated-a-checkbox').checked,
    aGroup: document.getElementById('isolated-a-group').value,
    bChecked: document.getElementById('isolated-b-checkbox').checked,
    bGroup: document.getElementById('isolated-b-group').value
  })`), {
    aChecked: false,
    aGroup: '',
    bChecked: true,
    bGroup: 'y'
  });

  // Verify updating another group within the same form does not cancel the first group's reset.
  await evaluate(`
    document.getElementById('shared-group-one').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    oneChecked: document.getElementById('shared-group-one').checked,
    oneGroup: document.getElementById('shared-one-group').value
  })`), { oneChecked: true, oneGroup: 'x' });
  await evaluate(`
    document.getElementById('reset-shared-then-update-two').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    oneChecked: document.getElementById('shared-group-one').checked,
    oneGroup: document.getElementById('shared-one-group').value,
    twoChecked: document.getElementById('shared-group-two').checked,
    twoGroup: document.getElementById('shared-two-group').value
  })`), {
    oneChecked: false,
    oneGroup: '',
    twoChecked: true,
    twoGroup: 'y'
  });

  // Verify synchronous resets across two forms sharing one group do not cancel each other.
  await evaluate(`
    document.getElementById('cross-shared-a').click();
    document.getElementById('cross-shared-b').click();
    Promise.resolve();
  `);
  assert.deepEqual(await evaluate(`({
    aChecked: document.getElementById('cross-shared-a').checked,
    bChecked: document.getElementById('cross-shared-b').checked,
    group: document.getElementById('cross-shared-group').value
  })`), { aChecked: true, bChecked: true, group: 'x,y' });
  await evaluate(`
    document.getElementById('reset-cross-shared-both').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    aChecked: document.getElementById('cross-shared-a').checked,
    bChecked: document.getElementById('cross-shared-b').checked,
    group: document.getElementById('cross-shared-group').value
  })`), {
    aChecked: false,
    bChecked: false,
    group: ''
  });

  assert.equal(await evaluate(`document.getElementById('dynamic').type`), 'text');
  assert.equal(await evaluate(`document.getElementById('dynamic').value`), 'switchable');
  await evaluate(`document.getElementById('toggle-dynamic-type').click(); Promise.resolve()`);
  assert.deepEqual(await evaluate(`({
    type: document.getElementById('dynamic').type,
    mode: document.getElementById('dynamic-type').value,
    checked: document.getElementById('dynamic').checked,
    checkedOutput: document.getElementById('dynamic-checked').value
  })`), { type: 'checkbox', mode: 'checkbox', checked: false, checkedOutput: 'false' });
  await evaluate(`document.getElementById('dynamic').click(); Promise.resolve()`);
  assert.deepEqual(await evaluate(`({
    checked: document.getElementById('dynamic').checked,
    checkedOutput: document.getElementById('dynamic-checked').value
  })`), { checked: true, checkedOutput: 'true' });
  await evaluate(`document.getElementById('toggle-dynamic-type').click(); Promise.resolve()`);
  assert.deepEqual(await evaluate(`({
    type: document.getElementById('dynamic').type,
    mode: document.getElementById('dynamic-type').value,
    value: document.getElementById('dynamic').value,
    textOutput: document.getElementById('dynamic-text').value
  })`), {
    type: 'text',
    mode: 'text',
    value: 'switchable',
    textOutput: 'switchable'
  });

  // Verify Checkbox and RadioGroup/Radio semantics, initial state, accessible names, and styles.
  const selectionInitial = await evaluate(`(() => {
    const cb = document.getElementById('cb-controlled');
    const cbUncontrolled = document.getElementById('cb-uncontrolled');
    const cbDisabled = document.getElementById('cb-disabled');
    const rgPlan = document.getElementById('rg-plan');
    const rgUncontrolled = document.getElementById('rg-uncontrolled');
    const rgDisabled = document.getElementById('rg-disabled-group');
    const planPro = document.getElementById('rg-plan-pro');
    return {
      cbTag: cb.tagName,
      cbType: cb.type,
      cbChecked: cb.checked,
      cbIndeterminate: cb.indeterminate,
      cbMatchesIndeterminate: cb.matches(':indeterminate'),
      cbLabel: cb.labels[0]?.textContent?.trim(),
      cbUncontrolledChecked: cbUncontrolled.checked,
      cbUncontrolledLabel: cbUncontrolled.labels[0]?.textContent?.trim(),
      cbDisabled: cbDisabled.disabled,
      rgTag: rgPlan.tagName,
      rgRole: rgPlan.getAttribute('role'),
      rgLegendTag: rgPlan.firstElementChild?.tagName,
      rgLegendText: rgPlan.firstElementChild?.textContent?.trim(),
      rgSnippetLegendText: rgUncontrolled.firstElementChild?.textContent?.trim(),
      rgDisabled: rgDisabled.disabled,
      planProName: planPro.name,
      planProRole: planPro.getAttribute('role'),
      planProChecked: planPro.checked,
      deliveryStandardChecked: document.getElementById('rg-delivery-standard').checked,
      formData: Object.fromEntries(new FormData(document.getElementById('selection-form'))),
      styles: {
        cbAccent: getComputedStyle(cb).accentColor,
        plainCbAccent: getComputedStyle(document.getElementById('plain-checkbox')).accentColor,
        rgBorderColor: getComputedStyle(rgPlan).borderColor,
        plainFieldsetBorderColor: getComputedStyle(document.getElementById('plain-fieldset')).borderColor,
        darkCbAccent: getComputedStyle(document.getElementById('dark-svelix-checkbox')).accentColor,
        darkRadioAccent: getComputedStyle(document.getElementById('dark-radio-a')).accentColor,
        darkRgBorder: getComputedStyle(document.getElementById('dark-radio-group')).borderColor
      }
    };
  })()`);
  assert.equal(selectionInitial.cbTag, 'INPUT');
  assert.equal(selectionInitial.cbType, 'checkbox');
  assert.equal(selectionInitial.cbChecked, false);
  assert.equal(selectionInitial.cbIndeterminate, true);
  assert.equal(selectionInitial.cbMatchesIndeterminate, true);
  assert.equal(selectionInitial.cbLabel, 'Controlled checkbox');
  assert.equal(selectionInitial.cbUncontrolledChecked, true);
  assert.equal(selectionInitial.cbUncontrolledLabel, 'Uncontrolled checkbox');
  assert.equal(selectionInitial.cbDisabled, true);
  assert.equal(selectionInitial.rgTag, 'FIELDSET');
  assert.equal(selectionInitial.rgRole, null, 'native fieldset must not add redundant ARIA role');
  assert.equal(selectionInitial.rgLegendTag, 'LEGEND');
  assert.equal(selectionInitial.rgLegendText, 'Billing plan');
  assert.equal(selectionInitial.rgSnippetLegendText, 'Delivery method');
  assert.equal(selectionInitial.rgDisabled, true);
  assert.equal(selectionInitial.planProName, 'plan');
  assert.equal(selectionInitial.planProRole, null, 'native radio must not add redundant ARIA role');
  assert.equal(selectionInitial.planProChecked, true);
  assert.equal(selectionInitial.deliveryStandardChecked, true);
  assert.deepEqual(selectionInitial.formData, {
    'cb-uncontrolled': 'on',
    plan: 'pro',
    delivery: 'standard',
    [await evaluate(`document.getElementById('rg-unnamed-first').name`)]: 'first',
    'default-val': 'custom'
  });
  assert.equal(selectionInitial.styles.cbAccent, 'rgb(29, 78, 216)');
  assert.notEqual(selectionInitial.styles.plainCbAccent, 'rgb(29, 78, 216)');
  assert.equal(selectionInitial.styles.rgBorderColor, 'rgb(100, 116, 139)');
  assert.notEqual(selectionInitial.styles.plainFieldsetBorderColor, 'rgb(100, 116, 139)');
  assert.equal(selectionInitial.styles.darkCbAccent, 'rgb(147, 197, 253)');
  assert.equal(selectionInitial.styles.darkRadioAccent, 'rgb(147, 197, 253)');
  assert.equal(selectionInitial.styles.darkRgBorder, 'rgb(148, 163, 184)');

  // Verify Checkbox keyboard interaction (Tab, Space, clearing indeterminate, skipping disabled).
  await evaluate(`document.getElementById('selection-tab-start').focus()`);
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'cb-controlled');
  assert.equal(await evaluate(`getComputedStyle(document.activeElement).outlineStyle`), 'solid');
  await key(' ', 'Space', 32);
  assert.deepEqual(await evaluate(`({
    checked: document.getElementById('cb-controlled').checked,
    indeterminate: document.getElementById('cb-controlled').indeterminate,
    checkedOutput: document.getElementById('cb-controlled-value').value,
    indeterminateOutput: document.getElementById('cb-indeterminate-value').value,
    changes: document.getElementById('cb-changes-value').value
  })`), {
    checked: true,
    indeterminate: false,
    checkedOutput: 'true',
    indeterminateOutput: 'false',
    changes: '1'
  });

  // Disabled checkbox is skipped in Tab order, moving focus to the uncontrolled checkbox.
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'cb-set-indeterminate');
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'cb-uncontrolled');
  await key(' ', 'Space', 32);
  assert.equal(await evaluate(`document.getElementById('cb-uncontrolled').checked`), false);

  // Skip over invalid checkbox to reach the controlled RadioGroup.
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'cb-invalid');
  assert.equal(
    await evaluate(`getComputedStyle(document.getElementById('cb-invalid')).accentColor`),
    'rgb(185, 28, 28)',
    'aria-invalid checkbox must use danger accent token'
  );
  assert.equal(
    await evaluate(`document.getElementById('cb-invalid').getAttribute('aria-describedby')`),
    'cb-invalid-error'
  );

  // Verify RadioGroup keyboard interaction (Tab into checked radio, ArrowUp skipping disabled option).
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'rg-plan-pro');
  assert.equal(await evaluate(`getComputedStyle(document.activeElement).outlineStyle`), 'solid');
  await key('ArrowUp', 'ArrowUp', 38);
  assert.deepEqual(await evaluate(`({
    activeId: document.activeElement.id,
    basicChecked: document.getElementById('rg-plan-basic').checked,
    proChecked: document.getElementById('rg-plan-pro').checked,
    planOutput: document.getElementById('rg-plan-value').value,
    changes: document.getElementById('rg-changes-value').value
  })`), {
    activeId: 'rg-plan-basic',
    basicChecked: true,
    proChecked: false,
    planOutput: 'basic',
    changes: '1'
  });

  // Tab to the uncontrolled RadioGroup, switch via ArrowDown, and skip the disabled RadioGroup.
  await key('Tab', 'Tab', 9);
  assert.equal(await evaluate(`document.activeElement.id`), 'rg-delivery-standard');
  await key('ArrowDown', 'ArrowDown', 40);
  assert.equal(await evaluate(`document.getElementById('rg-delivery-express').checked`), true);
  await key('Tab', 'Tab', 9);
  assert.equal(
    await evaluate(`document.activeElement.id`),
    'selection-submit',
    'disabled fieldset radio group must be skipped in tab order'
  );

  // Verify FormData on submit, trusted reset, and preserving newer writes after form.reset().
  assert.deepEqual(
    await evaluate(`Object.fromEntries(new FormData(document.getElementById('selection-form')))`),
    {
      'cb-controlled': 'yes',
      plan: 'basic',
      delivery: 'express',
      [await evaluate(`document.getElementById('rg-unnamed-first').name`)]: 'first',
      'default-val': 'custom'
    }
  );
  await evaluate(`document.getElementById('selection-submit').click(); Promise.resolve()`);
  assert.equal(await evaluate(`document.getElementById('rg-submissions-value').value`), '1');

  await mouseClick('selection-reset');
  assert.deepEqual(await evaluate(`({
    cbControlled: document.getElementById('cb-controlled').checked,
    cbControlledOutput: document.getElementById('cb-controlled-value').value,
    cbUncontrolled: document.getElementById('cb-uncontrolled').checked,
    rgPlan: document.getElementById('rg-plan-value').value,
    rgProChecked: document.getElementById('rg-plan-pro').checked,
    rgDeliveryStandard: document.getElementById('rg-delivery-standard').checked,
    formData: Object.fromEntries(new FormData(document.getElementById('selection-form')))
  })`), {
    cbControlled: false,
    cbControlledOutput: 'false',
    cbUncontrolled: true,
    rgPlan: 'pro',
    rgProChecked: true,
    rgDeliveryStandard: true,
    formData: {
      'cb-uncontrolled': 'on',
      plan: 'pro',
      delivery: 'standard',
      [await evaluate(`document.getElementById('rg-unnamed-first').name`)]: 'first',
      'default-val': 'custom'
    }
  });

  await evaluate(`
    document.getElementById('selection-reset-then-set').click();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    rgPlan: document.getElementById('rg-plan-value').value,
    rgBasicChecked: document.getElementById('rg-plan-basic').checked,
    rgProChecked: document.getElementById('rg-plan-pro').checked
  })`), {
    rgPlan: 'basic',
    rgBasicChecked: true,
    rgProChecked: false
  });

  // Verify RadioGroup generates a shared non-empty name when omitted and ignores child name overrides.
  const unnamedNames = await evaluate(`({
    first: document.getElementById('rg-unnamed-first').name,
    second: document.getElementById('rg-unnamed-second').name
  })`);
  assert.ok(unnamedNames.first.length > 0, 'unnamed RadioGroup must generate a non-empty name');
  assert.equal(unnamedNames.second, unnamedNames.first, 'child Radio must keep the group name');
  await evaluate(`document.getElementById('rg-unnamed-second').click(); Promise.resolve()`);
  assert.deepEqual(await evaluate(`({
    firstChecked: document.getElementById('rg-unnamed-first').checked,
    secondChecked: document.getElementById('rg-unnamed-second').checked,
    value: document.getElementById('rg-unnamed-value').value,
    formValue: new FormData(document.getElementById('selection-form')).get(${JSON.stringify(unnamedNames.first)})
  })`), {
    firstChecked: false,
    secondChecked: true,
    value: 'second',
    formValue: 'second'
  });

  // Verify omitted Radio value matches native "on" across DOM, model, FormData, and reset.
  await evaluate(`document.getElementById('rg-omitted-value').click(); Promise.resolve()`);
  assert.deepEqual(await evaluate(`({
    domValue: document.getElementById('rg-omitted-value').value,
    checked: document.getElementById('rg-omitted-value').checked,
    model: document.getElementById('rg-default-val-value').value,
    formValue: new FormData(document.getElementById('selection-form')).get('default-val')
  })`), {
    domValue: 'on',
    checked: true,
    model: 'on',
    formValue: 'on'
  });
  await mouseClick('selection-reset');
  assert.deepEqual(await evaluate(`({
    omittedChecked: document.getElementById('rg-omitted-value').checked,
    explicitChecked: document.getElementById('rg-explicit-value').checked,
    model: document.getElementById('rg-default-val-value').value,
    formValue: new FormData(document.getElementById('selection-form')).get('default-val')
  })`), {
    omittedChecked: false,
    explicitChecked: true,
    model: 'custom',
    formValue: 'custom'
  });

  // Verify resetting form A does not clear a descendant Radio owned by form B or an unrelated native radio.
  await evaluate(`document.getElementById('rg-owner-b').click(); Promise.resolve()`);
  assert.deepEqual(await evaluate(`({
    bChecked: document.getElementById('rg-owner-b').checked,
    formB: Object.fromEntries(new FormData(document.getElementById('rg-owner-form-b'))),
    model: JSON.parse(document.getElementById('rg-cross-owner-value').value)
  })`), {
    bChecked: true,
    formB: { 'cross-owner': 'b' },
    model: 'b'
  });
  await evaluate(`
    document.getElementById('rg-owner-form-a').reset();
    new Promise((resolve) => setTimeout(resolve, 0));
  `);
  assert.deepEqual(await evaluate(`({
    bChecked: document.getElementById('rg-owner-b').checked,
    formB: Object.fromEntries(new FormData(document.getElementById('rg-owner-form-b'))),
    unrelatedChecked: document.getElementById('rg-unrelated-native').checked
  })`), {
    bChecked: true,
    formB: { 'cross-owner': 'b' },
    unrelatedChecked: true
  });

  // Verify resetting form B clears B without re-checking A in form A.
  await runCase('radio-group: inverse cross-form reset preserves form A', async () => {
    await evaluate(`
      document.getElementById('rg-owner-form-b').reset();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-owner-a').checked,
      bChecked: document.getElementById('rg-owner-b').checked,
      model: JSON.parse(document.getElementById('rg-cross-owner-value').value),
      formA: Object.fromEntries(new FormData(document.getElementById('rg-owner-form-a'))),
      formB: Object.fromEntries(new FormData(document.getElementById('rg-owner-form-b')))
    })`), {
      aChecked: false,
      bChecked: false,
      model: null,
      formA: { 'unrelated-native': 'u' },
      formB: {}
    });
  });

  // Verify explicit defaultChecked={false} resets to null and remains controlled for re-selection.
  await runCase('radio-group: explicit defaultChecked=false resets to null and re-selects', async () => {
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-eu-a').checked,
      bChecked: document.getElementById('rg-eu-b').checked,
      model: JSON.parse(document.getElementById('rg-explicit-unchecked-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-explicit-unchecked-form')))
    })`), {
      aChecked: true,
      bChecked: false,
      model: 'a',
      formData: { 'explicit-unchecked': 'a' }
    });
    await evaluate(`
      document.getElementById('rg-explicit-unchecked-form').reset();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-eu-a').checked,
      bChecked: document.getElementById('rg-eu-b').checked,
      model: JSON.parse(document.getElementById('rg-explicit-unchecked-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-explicit-unchecked-form')))
    })`), {
      aChecked: false,
      bChecked: false,
      model: null,
      formData: {}
    });
    await evaluate(`document.getElementById('rg-eu-b').click(); Promise.resolve()`);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-eu-a').checked,
      bChecked: document.getElementById('rg-eu-b').checked,
      model: JSON.parse(document.getElementById('rg-explicit-unchecked-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-explicit-unchecked-form')))
    })`), {
      aChecked: false,
      bChecked: true,
      model: 'b',
      formData: { 'explicit-unchecked': 'b' }
    });
  });

  // Verify controlled null lifecycle with trusted clicks, keyboard reset, synthetic/canceled resets, and clear/re-select.
  await runCase('radio-group: controlled null lifecycle and reset edge cases', async () => {
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: false,
      bChecked: false,
      model: null,
      formData: {}
    });
    await mouseClick('rg-null-a-label');
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: true,
      bChecked: false,
      model: 'a',
      formData: { 'nullable-choice': 'a' }
    });
    // Synthetic and canceled resets must not alter controlled selection.
    await evaluate(`
      document.getElementById('rg-nullable-synthetic-reset').click();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.equal(await evaluate(`JSON.parse(document.getElementById('rg-nullable-value').value)`), 'a');
    await evaluate(`
      document.getElementById('rg-nullable-canceled-reset').click();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.equal(await evaluate(`JSON.parse(document.getElementById('rg-nullable-value').value)`), 'a');
    // Canceled reset followed by a valid reset in the same task must clear to null.
    await evaluate(`
      document.getElementById('rg-nullable-canceled-then-valid').click();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: false,
      bChecked: false,
      model: null,
      formData: {}
    });
    // Re-select via trusted label click, then test trusted keyboard reset via Enter.
    await mouseClick('rg-null-b-label');
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: false,
      bChecked: true,
      model: 'b',
      formData: { 'nullable-choice': 'b' }
    });
    await evaluate(`document.getElementById('rg-nullable-reset-btn').focus()`);
    await key('Enter', 'Enter', 13);
    await evaluate(`new Promise((resolve) => setTimeout(resolve, 0))`);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: false,
      bChecked: false,
      model: null,
      formData: {}
    });
    // Re-select, programmatically clear to null, and re-select again.
    await mouseClick('rg-null-b-label');
    await evaluate(`document.getElementById('rg-nullable-clear').click(); Promise.resolve()`);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: false,
      bChecked: false,
      model: null,
      formData: {}
    });
    await mouseClick('rg-null-a-label');
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('rg-null-a').checked,
      bChecked: document.getElementById('rg-null-b').checked,
      model: JSON.parse(document.getElementById('rg-nullable-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-nullable-form')))
    })`), {
      aChecked: true,
      bChecked: false,
      model: 'a',
      formData: { 'nullable-choice': 'a' }
    });
  });

  // Verify Checkbox trusted label click, programmatic indeterminate update, and aria-describedby.
  await runCase('checkbox: trusted label click and programmatic indeterminate update', async () => {
    await mouseClick('cb-controlled-label');
    assert.deepEqual(await evaluate(`({
      checked: document.getElementById('cb-controlled').checked,
      output: document.getElementById('cb-controlled-value').value,
      describedBy: document.getElementById('cb-controlled').getAttribute('aria-describedby')
    })`), {
      checked: true,
      output: 'true',
      describedBy: 'cb-controlled-help'
    });
    await evaluate(`document.getElementById('cb-set-indeterminate').click(); Promise.resolve()`);
    assert.deepEqual(await evaluate(`({
      indeterminate: document.getElementById('cb-controlled').indeterminate,
      matches: document.getElementById('cb-controlled').matches(':indeterminate'),
      output: document.getElementById('cb-indeterminate-value').value
    })`), {
      indeterminate: true,
      matches: true,
      output: 'true'
    });
  });

  // Verify nested RadioGroups, external form-associated RadioGroup, and standalone Radio.
  await runCase('radio-group: nested groups, external form owner, and standalone Radio', async () => {
    await evaluate(`
      document.getElementById('rg-outer-b').click();
      document.getElementById('rg-inner-b').click();
      Promise.resolve();
    `);
    assert.deepEqual(await evaluate(`({
      outer: JSON.parse(document.getElementById('rg-outer-nested-value').value),
      inner: JSON.parse(document.getElementById('rg-inner-nested-value').value)
    })`), { outer: 'outer-b', inner: 'inner-b' });
    await evaluate(`
      document.getElementById('rg-nested-outer-form').reset();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.deepEqual(await evaluate(`({
      outer: JSON.parse(document.getElementById('rg-outer-nested-value').value),
      inner: JSON.parse(document.getElementById('rg-inner-nested-value').value),
      outerA: document.getElementById('rg-outer-a').checked,
      innerA: document.getElementById('rg-inner-a').checked
    })`), { outer: 'outer-a', inner: 'inner-a', outerA: true, innerA: true });

    await evaluate(`document.getElementById('rg-ext-b').click(); Promise.resolve()`);
    assert.deepEqual(await evaluate(`({
      model: JSON.parse(document.getElementById('rg-external-value').value),
      formData: Object.fromEntries(new FormData(document.getElementById('rg-external-form')))
    })`), { model: 'ext-b', formData: { 'external-choice': 'ext-b' } });
    await evaluate(`
      document.getElementById('rg-external-form').reset();
      new Promise((resolve) => setTimeout(resolve, 0));
    `);
    assert.deepEqual(await evaluate(`({
      model: JSON.parse(document.getElementById('rg-external-value').value),
      aChecked: document.getElementById('rg-ext-a').checked,
      formData: Object.fromEntries(new FormData(document.getElementById('rg-external-form')))
    })`), { model: 'ext-a', aChecked: true, formData: { 'external-choice': 'ext-a' } });

    await evaluate(`document.getElementById('standalone-b').click(); Promise.resolve()`);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('standalone-a').checked,
      bChecked: document.getElementById('standalone-b').checked,
      formData: Object.fromEntries(new FormData(document.getElementById('standalone-radio-form')))
    })`), { aChecked: false, bChecked: true, formData: { standalone: 'b' } });
    await evaluate(`document.getElementById('standalone-radio-form').reset(); Promise.resolve()`);
    assert.deepEqual(await evaluate(`({
      aChecked: document.getElementById('standalone-a').checked,
      bChecked: document.getElementById('standalone-b').checked,
      formData: Object.fromEntries(new FormData(document.getElementById('standalone-radio-form')))
    })`), { aChecked: true, bChecked: false, formData: { standalone: 'a' } });
  });

  // Verify Label semantics, native `for` and wrapping associations, absence of hidden IDs, and scoped styles.
  await runCase('label: semantic HTML, native associations, click forwarding, and scoped styles', async () => {
    const labelInfo = await evaluate(`(() => {
      const labelFor = document.getElementById('svelix-label-for');
      const labelWrap = document.getElementById('svelix-label-wrap');
      const labelUnbound = document.getElementById('svelix-label-unbound');
      const input = document.getElementById('labeled-account-input');
      const wrappedCb = document.getElementById('labeled-wrap-checkbox');
      return {
        tag: labelFor.tagName,
        htmlFor: labelFor.htmlFor,
        controlId: labelFor.control?.id,
        testId: labelFor.dataset.testid,
        inputLabelText: input.labels[0]?.textContent?.trim(),
        wrapControlId: labelWrap.control?.id,
        wrappedCbLabelText: wrappedCb.labels[0]?.textContent?.trim(),
        unboundHtmlFor: labelUnbound.htmlFor,
        unboundControl: labelUnbound.control,
        styles: {
          lightColor: getComputedStyle(labelFor).color,
          lightWeight: getComputedStyle(labelFor).fontWeight,
          plainWeight: getComputedStyle(document.getElementById('plain-label')).fontWeight,
          customColor: getComputedStyle(document.getElementById('svelix-label-custom')).color,
          darkColor: getComputedStyle(document.getElementById('dark-label')).color
        }
      };
    })()`);
    assert.equal(labelInfo.tag, 'LABEL');
    assert.equal(labelInfo.htmlFor, 'labeled-account-input');
    assert.equal(labelInfo.controlId, 'labeled-account-input');
    assert.equal(labelInfo.testId, 'account-label');
    assert.equal(labelInfo.inputLabelText, 'Account handle');
    assert.equal(labelInfo.wrapControlId, 'labeled-wrap-checkbox');
    assert.equal(labelInfo.wrappedCbLabelText, 'Enable notifications');
    assert.equal(labelInfo.unboundHtmlFor, '', 'Label must not invent hidden `for` attributes');
    assert.equal(labelInfo.unboundControl, null);
    assert.equal(labelInfo.styles.lightColor, 'rgb(15, 23, 42)');
    assert.equal(labelInfo.styles.lightWeight, '500');
    assert.notEqual(labelInfo.styles.plainWeight, '500', 'Label styles must not leak to plain <label>');
    assert.equal(labelInfo.styles.customColor, 'rgb(4, 120, 87)');
    assert.equal(labelInfo.styles.darkColor, 'rgb(248, 250, 252)');

    const inputAx = await getAxNode('labeled-account-input');
    assert.ok(
      inputAx.name?.includes('Account handle'),
      `expected input accessible name to include Label text, got ${JSON.stringify(inputAx.name)}`
    );

    // Trusted click on `<Label for>` focuses the associated Input and runs `onclick`.
    await mouseClick('svelix-label-for');
    assert.deepEqual(await evaluate(`({
      activeId: document.activeElement?.id,
      clicks: document.getElementById('label-clicks-value').value
    })`), {
      activeId: 'labeled-account-input',
      clicks: '1'
    });

    // Trusted click on wrapping `<Label>` toggles the nested Checkbox.
    await mouseClick('svelix-label-wrap');
    assert.deepEqual(await evaluate(`({
      checked: document.getElementById('labeled-wrap-checkbox').checked,
      bound: document.getElementById('label-wrapped-checked-value').value
    })`), {
      checked: true,
      bound: 'true'
    });
  });

  // Verify Separator semantics, orientation, decorative vs semantic AX exposure, and scoped token styles.
  await runCase('separator: orientation, decorative vs semantic AX tree, dynamic updates, and styles', async () => {
    const sepDom = await evaluate(`(() => {
      const h = document.getElementById('sep-horizontal');
      const dh = document.getElementById('sep-decorative-horizontal');
      const v = document.getElementById('sep-vertical');
      const dv = document.getElementById('sep-decorative-vertical');
      const plain = document.getElementById('plain-hr');
      const custom = document.getElementById('sep-custom');
      const dark = document.getElementById('dark-separator');
      return {
        h: {
          tag: h.tagName,
          roleAttr: h.getAttribute('role'),
          ariaOrientation: h.getAttribute('aria-orientation'),
          ariaHidden: h.getAttribute('aria-hidden'),
          dataSection: h.dataset.section,
          borderTopWidth: getComputedStyle(h).borderTopWidth,
          borderTopColor: getComputedStyle(h).borderTopColor,
          marginTop: getComputedStyle(h).marginTop
        },
        dh: {
          roleAttr: dh.getAttribute('role'),
          ariaOrientation: dh.getAttribute('aria-orientation'),
          ariaHidden: dh.getAttribute('aria-hidden')
        },
        v: {
          tag: v.tagName,
          roleAttr: v.getAttribute('role'),
          ariaOrientation: v.getAttribute('aria-orientation'),
          ariaHidden: v.getAttribute('aria-hidden'),
          ariaLabel: v.getAttribute('aria-label'),
          borderLeftWidth: getComputedStyle(v).borderLeftWidth,
          borderLeftColor: getComputedStyle(v).borderLeftColor,
          marginLeft: getComputedStyle(v).marginLeft,
          height: v.getBoundingClientRect().height
        },
        dv: {
          roleAttr: dv.getAttribute('role'),
          ariaOrientation: dv.getAttribute('aria-orientation'),
          ariaHidden: dv.getAttribute('aria-hidden')
        },
        plainBorderTopColor: getComputedStyle(plain).borderTopColor,
        customBorderTopColor: getComputedStyle(custom).borderTopColor,
        darkBorderTopColor: getComputedStyle(dark).borderTopColor
      };
    })()`);

    assert.deepEqual(sepDom.h, {
      tag: 'HR',
      roleAttr: null,
      ariaOrientation: null,
      ariaHidden: null,
      dataSection: 'account',
      borderTopWidth: '1px',
      borderTopColor: 'rgb(100, 116, 139)',
      marginTop: '8px'
    });
    assert.deepEqual(sepDom.dh, {
      roleAttr: null,
      ariaOrientation: null,
      ariaHidden: 'true'
    });
    assert.equal(sepDom.v.tag, 'HR');
    assert.equal(sepDom.v.roleAttr, null, 'native <hr> must not add redundant role="separator"');
    assert.equal(sepDom.v.ariaOrientation, 'vertical');
    assert.equal(sepDom.v.ariaHidden, null);
    assert.equal(sepDom.v.ariaLabel, 'Toolbar group divider');
    assert.equal(sepDom.v.borderLeftWidth, '1px');
    assert.equal(sepDom.v.borderLeftColor, 'rgb(100, 116, 139)');
    assert.equal(sepDom.v.marginLeft, '8px');
    assert.ok(sepDom.v.height >= 16, `vertical separator must stretch/have visible height, got ${sepDom.v.height}`);
    assert.deepEqual(sepDom.dv, {
      roleAttr: null,
      ariaOrientation: null,
      ariaHidden: 'true'
    });
    assert.notEqual(sepDom.plainBorderTopColor, 'rgb(100, 116, 139)', 'Separator styles must not leak to plain <hr>');
    assert.equal(sepDom.customBorderTopColor, 'rgb(124, 58, 237)');
    assert.equal(sepDom.darkBorderTopColor, 'rgb(148, 163, 184)');

    const axHorizontal = await getAxNode('sep-horizontal');
    const axDecorativeH = await getAxNode('sep-decorative-horizontal');
    const axVertical = await getAxNode('sep-vertical');
    const axDecorativeV = await getAxNode('sep-decorative-vertical');
    assert.equal(axHorizontal.ignored, false);
    assert.equal(axHorizontal.role, 'separator');
    assert.equal(axDecorativeH.ignored, true, 'decorative horizontal separator must be ignored in AX tree');
    assert.equal(axVertical.ignored, false);
    assert.equal(axVertical.role, 'separator');
    assert.equal(axVertical.name, 'Toolbar group divider');
    assert.equal(axVertical.properties.orientation, 'vertical');
    assert.equal(axDecorativeV.ignored, true, 'decorative vertical separator must be ignored in AX tree');

    // Reserved ARIA and focusability attributes are stripped even if spread dynamically from untyped JS.
    assert.deepEqual(
      await evaluate(`(() => {
        const dyn = document.getElementById('sep-dynamic');
        const decUntyped = document.getElementById('sep-decorative-untyped-focus');
        return {
          dynRole: dyn.getAttribute('role'),
          dynAriaHidden: dyn.getAttribute('aria-hidden'),
          dynAriaOrientation: dyn.getAttribute('aria-orientation'),
          dynTabindex: dyn.getAttribute('tabindex'),
          dynContentEditable: dyn.getAttribute('contenteditable'),
          dynAutofocus: dyn.hasAttribute('autofocus'),
          decRole: decUntyped.getAttribute('role'),
          decAriaHidden: decUntyped.getAttribute('aria-hidden'),
          decAriaOrientation: decUntyped.getAttribute('aria-orientation'),
          decTabindex: decUntyped.getAttribute('tabindex'),
          decContentEditable: decUntyped.getAttribute('contenteditable'),
          decAutofocus: decUntyped.hasAttribute('autofocus')
        };
      })()`),
      {
        dynRole: null,
        dynAriaHidden: null,
        dynAriaOrientation: null,
        dynTabindex: null,
        dynContentEditable: null,
        dynAutofocus: false,
        decRole: null,
        decAriaHidden: 'true',
        decAriaOrientation: null,
        decTabindex: null,
        decContentEditable: null,
        decAutofocus: false
      }
    );

    // Keyboard traversal: neither semantic nor decorative static separators enter sequential Tab order,
    // while semantic remains exposed in AX and decorative remains ignored in AX.
    await evaluate(`document.getElementById('sep-tab-before').focus()`);
    await key('Tab', 'Tab', 9);
    assert.equal(
      await evaluate(`document.activeElement?.id`),
      'sep-tab-after',
      'static and decorative separators must never enter sequential Tab navigation'
    );
    const axSemanticBeforeToggle = await getAxNode('sep-dynamic');
    assert.equal(axSemanticBeforeToggle.ignored, false);
    assert.equal(axSemanticBeforeToggle.role, 'separator');
    assert.equal((await getAxNode('sep-decorative-untyped-focus')).ignored, true);

    // Dynamic orientation update in semantic mode updates DOM, styles, and AX tree.
    await evaluate(`document.getElementById('toggle-sep-orientation').click(); Promise.resolve()`);
    const axDynamicVertical = await getAxNode('sep-dynamic');
    assert.equal(axDynamicVertical.ignored, false);
    assert.equal(axDynamicVertical.properties.orientation, 'vertical');
    assert.equal(
      await evaluate(`getComputedStyle(document.getElementById('sep-dynamic')).borderLeftWidth`),
      '1px'
    );

    // Transitioning semantic -> decorative hides from AX, clears aria-orientation, and skips Tab.
    await evaluate(`document.getElementById('toggle-sep-decorative').click(); Promise.resolve()`);
    assert.deepEqual(
      await evaluate(`({
        ariaOrientation: document.getElementById('sep-dynamic').getAttribute('aria-orientation'),
        ariaHidden: document.getElementById('sep-dynamic').getAttribute('aria-hidden'),
        tabindex: document.getElementById('sep-dynamic').getAttribute('tabindex')
      })`),
      {
        ariaOrientation: null,
        ariaHidden: 'true',
        tabindex: null
      }
    );
    assert.equal((await getAxNode('sep-dynamic')).ignored, true);
    await evaluate(`document.getElementById('sep-tab-before').focus()`);
    await key('Tab', 'Tab', 9);
    assert.equal(await evaluate(`document.activeElement?.id`), 'sep-tab-after');
    assert.equal((await getAxNode('sep-dynamic')).ignored, true);

    // Switching decorative -> semantic restores AX exposure and vertical orientation.
    await evaluate(`document.getElementById('toggle-sep-decorative').click(); Promise.resolve()`);
    const axRestoredSemantic = await getAxNode('sep-dynamic');
    assert.equal(axRestoredSemantic.ignored, false);
    assert.equal(axRestoredSemantic.role, 'separator');
    assert.equal(axRestoredSemantic.properties.orientation, 'vertical');

    // Verify border-drawn separator remains visible under forced-colors: active emulation.
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: 'active' }]
    });
    try {
      const forcedColorsCheck = await evaluate(`(() => {
        const h = getComputedStyle(document.getElementById('sep-horizontal'));
        const v = getComputedStyle(document.getElementById('sep-vertical'));
        return {
          matches: matchMedia('(forced-colors: active)').matches,
          hStyle: h.borderTopStyle,
          hWidth: h.borderTopWidth,
          vStyle: v.borderLeftStyle,
          vWidth: v.borderLeftWidth
        };
      })()`);
      assert.deepEqual(forcedColorsCheck, {
        matches: true,
        hStyle: 'solid',
        hWidth: '1px',
        vStyle: 'solid',
        vWidth: '1px'
      });
    } finally {
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'forced-colors', value: 'none' }]
      });
    }
  });

  // Verify CDP Accessibility Tree roles, names, descriptions, and states across Button, Input, Checkbox, and RadioGroup/Radio.
  await runCase('accessibility: AX roles, names, descriptions, and states across interactive components', async () => {
    const axKeyboardBtn = await getAxNode('keyboard');
    const axDisabledBtn = await getAxNode('disabled');
    assert.equal(axKeyboardBtn.role, 'button');
    assert.equal(axKeyboardBtn.name, 'Keyboard action');
    assert.equal(axKeyboardBtn.properties.focusable, true);
    assert.equal(axDisabledBtn.role, 'button');
    assert.equal(axDisabledBtn.name, 'Disabled');
    assert.equal(axDisabledBtn.properties.disabled, true);

    const axEmail = await getAxNode('email');
    const axInvalidInput = await getAxNode('invalid');
    const axReadonlyInput = await getAxNode('readonly');
    assert.equal(axEmail.role, 'textbox');
    assert.equal(axEmail.name, 'Email address');
    assert.equal(axEmail.properties.required, true);
    assert.equal(axInvalidInput.role, 'textbox');
    assert.equal(axInvalidInput.name, 'Invalid value');
    assert.equal(axInvalidInput.description, 'Enter a valid value.');
    assert.equal(axInvalidInput.properties.invalid, 'true');
    assert.equal(axReadonlyInput.role, 'textbox');
    assert.equal(axReadonlyInput.name, 'Readonly value');
    assert.equal(axReadonlyInput.properties.readonly, true);

    // #cb-controlled was set to indeterminate=true earlier; AX checked state must be 'mixed'.
    const axMixedCb = await getAxNode('cb-controlled');
    assert.equal(axMixedCb.role, 'checkbox');
    assert.equal(axMixedCb.name, 'Controlled checkbox');
    assert.equal(axMixedCb.description, 'Required for confirmation.');
    assert.equal(axMixedCb.properties.checked, 'mixed');

    // Toggle #cb-controlled via trusted click to clear indeterminate and verify AX checked transition.
    await mouseClick('cb-controlled-label');
    const axToggledCb = await getAxNode('cb-controlled');
    assert.notEqual(axToggledCb.properties.checked, 'mixed');
    assert.equal(
      axToggledCb.properties.checked,
      (await evaluate(`document.getElementById('cb-controlled').checked`)) ? 'true' : 'false'
    );

    const axDisabledCb = await getAxNode('cb-disabled');
    const axInvalidCb = await getAxNode('cb-invalid');
    assert.equal(axDisabledCb.role, 'checkbox');
    assert.equal(axDisabledCb.name, 'Disabled checkbox');
    assert.equal(axDisabledCb.properties.disabled, true);
    assert.equal(axInvalidCb.role, 'checkbox');
    assert.equal(axInvalidCb.name, 'Invalid checkbox');
    assert.equal(axInvalidCb.description, 'Accept to continue.');
    assert.equal(axInvalidCb.properties.invalid, 'true');

    const axPlanGroup = await getAxNode('rg-plan');
    const axSnippetGroup = await getAxNode('rg-uncontrolled');
    const axDisabledGroup = await getAxNode('rg-disabled-group');
    const axPlanBasic = await getAxNode('rg-plan-basic');
    const axPlanPro = await getAxNode('rg-plan-pro');
    const axPlanDisabled = await getAxNode('rg-plan-disabled');
    const axLockedRadio = await getAxNode('rg-locked-a');
    assert.equal(axPlanGroup.role, 'group');
    assert.equal(axPlanGroup.name, 'Billing plan');
    assert.equal(axSnippetGroup.role, 'group');
    assert.equal(axSnippetGroup.name, 'Delivery method');
    assert.equal(axDisabledGroup.role, 'group');
    assert.equal(axDisabledGroup.name, 'Disabled group');
    assert.equal(axPlanBasic.role, 'radio');
    assert.equal(axPlanBasic.name, 'Basic');
    assert.equal(axPlanBasic.properties.checked, 'false');
    assert.equal(axPlanPro.role, 'radio');
    assert.equal(axPlanPro.name, 'Pro');
    assert.equal(axPlanPro.properties.checked, 'true');
    assert.equal(axPlanDisabled.role, 'radio');
    assert.equal(axPlanDisabled.name, 'Legacy');
    assert.equal(axPlanDisabled.properties.disabled, true);
    assert.equal(axLockedRadio.role, 'radio');
    assert.equal(axLockedRadio.properties.disabled, true);
  });

  const waitForDialog = async (condition) => {
    const until = Date.now() + 3000;
    while (Date.now() < until) {
      if (await evaluate(condition)) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.fail(`Dialog observation timed out: ${condition}`);
  };
  const dialogState = () => evaluate(`JSON.parse(document.getElementById('dlg-state').value)`);
  const dialogEvents = async (listener) => (await dialogState()).events.filter((event) => event.listener === listener);
  const dlg = "document.getElementById('dlg-confirm')";
  const focusDialogControl = (id) => evaluate(`document.getElementById(${JSON.stringify(id)}).focus()`);
  const activeDialogControl = () => evaluate('document.activeElement.id');
  const invokeFixtureControl = (id) => evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  const openDialog = () => evaluate(`${dlg}.showModal()`);
  const clearDialogEvents = async () => {
    await evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await invokeFixtureControl('dlg-clear-events');
  };
  const closeEvents = "JSON.parse(document.getElementById('dlg-state').value).events.filter((event) => event.type === 'close' && event.listener === 'callback')";
  const closeDialog = async () => {
    const previous = await evaluate(`${closeEvents}.length`);
    await evaluate(`${dlg}.close()`);
    await waitForDialog(`${closeEvents}.length > ${previous}`);
  };

  const dialogFeatures = await evaluate(`(() => {
    const peer = document.getElementById('dlg-peer');
    let toggle = false;
    peer.addEventListener('beforetoggle', () => { toggle = true; }, { once: true });
    peer.show();
    peer.close();
    return {
      commands: 'commandForElement' in HTMLButtonElement.prototype,
      requestClose: typeof peer.requestClose === 'function',
      closedBy: 'closedBy' in peer,
      toggle
    };
  })()`);

  await runCase('dialog: modal isolation', async () => {
    assert.equal(initialFocus, 'BODY', 'initial modeless open must not move focus');
    assert.equal(await evaluate("document.getElementById('dlg-inspector').dataset.openAtAttachment"), 'true',
      'the caller attachment must observe the initialized fresh node');
    assert.deepEqual(await evaluate(`['dlg-confirm', 'dlg-initial-null', 'dlg-initial-false', 'dlg-inspector']
      .map((id) => { const node = document.getElementById(id); return [node.open, node.matches(':modal')]; })`),
    [[false, false], [false, false], [false, false], [true, false]]);
    await focusDialogControl('dlg-outside');
    await invokeFixtureControl('dlg-toggle-initial');
    assert.deepEqual(await evaluate(`[
      document.getElementById('dlg-initial-null').open,
      document.getElementById('dlg-inspector').open,
      document.activeElement.id
    ]`), [false, true, 'dlg-outside'], 'reactive initial props must leave live state and focus alone');

    await evaluate("document.getElementById('dlg-inspector').close()");
    await invokeFixtureControl('dlg-toggle-initial');
    assert.deepEqual(await evaluate(`[
      document.getElementById('dlg-inspector').open,
      document.getElementById('dlg-inspector').dataset.updated,
      document.activeElement.id
    ]`), [false, 'true', 'dlg-outside'], 'changing forwarded props must not rerun initialization');

    await evaluate(`${dlg}.show()`);
    assert.deepEqual(await evaluate(`[${dlg}.open, ${dlg}.matches(':modal'), document.activeElement.id]`),
      [true, false, 'dlg-cancel']);
    await focusDialogControl('dlg-outside');
    assert.equal(await activeDialogControl(), 'dlg-outside');
    assert.equal(await evaluate(`(() => {
      try { ${dlg}.showModal(); } catch (error) { return error.name; }
    })()`), 'InvalidStateError');
    await closeDialog();
    assert.equal(await activeDialogControl(), 'dlg-outside', 'modeless close must respect outside focus');

    await focusDialogControl('dlg-review');
    await openDialog();
    assert.equal(await evaluate(`${dlg}.matches(':modal')`), true);
    const ax = await getAxNode('dlg-confirm');
    assert.equal(ax.role, 'dialog');
    assert.equal(ax.name, 'Confirm deletion');
    assert.equal(ax.description, 'This action removes the document.');
    assert.equal(ax.properties.modal, true);
    assert.equal(await activeDialogControl(), 'dlg-cancel');
    await key('Tab', 'Tab', 9);
    assert.equal(await activeDialogControl(), 'dlg-native-close');
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', {
        type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9, modifiers: 8
      });
    }
    assert.equal(await activeDialogControl(), 'dlg-cancel');
    await focusDialogControl('dlg-outside');
    assert.equal(await activeDialogControl(), 'dlg-cancel', 'outside elements must be inert to focus');
    await mouseClick('dlg-outside');
    assert.equal((await dialogState()).outside, 0, 'outside controls must be inert to pointer activation');
    assert.equal(await evaluate(`${dlg}.matches(':modal')`), true);
    await mouseClick('dlg-cancel');
    assert.equal(await activeDialogControl(), 'dlg-review');

    await clearDialogEvents();
    await openDialog();
    await invokeFixtureControl('dlg-remove-review');
    assert.equal(await evaluate("document.getElementById('dlg-review')"), null);
    await closeDialog();
    assert.equal(await activeDialogControl(), 'dlg-outside', 'the close callback can choose focus after invoker removal');
    await invokeFixtureControl('dlg-remove-review');
  });

  await runCase('dialog: close requests', async () => {
    assert.equal(await evaluate(`${dlg}.returnValue`), '');
    if (dialogFeatures.commands) {
      await mouseClick('dlg-peer-review');
      assert.equal(await evaluate("document.getElementById('dlg-peer').matches(':modal')"), true);
      await evaluate("document.getElementById('dlg-peer').close()");

      await clearDialogEvents();
      await invokeFixtureControl('dlg-veto-command');
      await mouseClick('dlg-review');
      assert.equal(await evaluate(`${dlg}.open`), false);
      assert.deepEqual((await dialogEvents('native')).map(({ type, canceled }) => [type, canceled]),
        [['command', true]]);
      await invokeFixtureControl('dlg-veto-command');

      await mouseClick('dlg-review-native');
      assert.equal(await evaluate(`${dlg}.matches(':modal')`), true);
      await mouseClick('dlg-native-close');
      assert.deepEqual(await evaluate(`[${dlg}.open, ${dlg}.returnValue]`), [false, 'native-result']);

      await mouseClick('dlg-review');
      assert.equal(await evaluate(`${dlg}.matches(':modal')`), true);
      await mouseClick('dlg-request-close');
      assert.deepEqual(await evaluate(`[${dlg}.open, ${dlg}.returnValue]`), [false, 'button-result']);

      await focusDialogControl('dlg-review-native');
      await key('Enter', 'Enter', 13);
      assert.equal(await evaluate(`${dlg}.matches(':modal')`), true);
      await focusDialogControl('dlg-request-close');
      await key(' ', 'Space', 32);
      assert.deepEqual(await evaluate(`[${dlg}.open, ${dlg}.returnValue]`), [false, 'button-result']);
    } else {
      console.log('Dialog invoker commands unavailable on the native peer; method invocations are exercised.');
    }

    if (dialogFeatures.toggle) {
      await clearDialogEvents();
      await invokeFixtureControl('dlg-veto-opening');
      await focusDialogControl('dlg-review');
      await openDialog();
      assert.deepEqual(await evaluate(`[${dlg}.open, document.activeElement.id]`), [false, 'dlg-review']);
      assert.deepEqual((await dialogEvents('callback')).map(({ type, cancelable, canceled, open, transition }) =>
        [type, cancelable, canceled, open, transition]), [['beforetoggle', true, true, false, 'closed:open']]);
      await invokeFixtureControl('dlg-veto-opening');
    } else {
      console.log('Dialog toggle events unavailable on the native peer; method invocations are exercised.');
    }

    await clearDialogEvents();
    await evaluate(`${dlg}.returnValue = 'previous'`);
    await focusDialogControl('dlg-review');
    await openDialog();
    await invokeFixtureControl('dlg-veto-cancel');
    if (dialogFeatures.requestClose) {
      await evaluate(`${dlg}.requestClose('discard')`);
    } else {
      console.log('Dialog requestClose unavailable on the native peer; native Escape is exercised.');
      // Establish user activation before Escape, including on browsers that gate close watchers.
      await mouseClick('dlg-title');
      await focusDialogControl('dlg-cancel');
      await key('Escape', 'Escape', 27);
    }
    await waitForDialog("JSON.parse(document.getElementById('dlg-state').value).events.some((event) => event.type === 'cancel' && event.listener === 'callback')");
    assert.deepEqual(await evaluate(`[${dlg}.open, ${dlg}.matches(':modal'), ${dlg}.returnValue, document.activeElement.id]`),
      [true, true, 'previous', 'dlg-cancel']);
    const prevented = (await dialogEvents('callback')).filter(({ type }) => type === 'cancel' || type === 'close');
    assert.deepEqual(prevented.map(({ type, cancelable, canceled }) => [type, cancelable, canceled]), [['cancel', true, true]]);
    const original = (await dialogEvents('native')).find(({ type }) => type === 'cancel');
    assert.deepEqual(prevented[0], { ...original, listener: 'callback', canceled: true },
      'cancel callback must receive the original event with live state');

    await clearDialogEvents();
    await invokeFixtureControl('dlg-veto-cancel');
    if (dialogFeatures.requestClose) {
      assert.deepEqual(await evaluate(`(() => {
        const node = ${dlg};
        let closeDelivered = false;
        node.addEventListener('close', () => { closeDelivered = true; }, { once: true });
        node.requestClose('discard');
        return [node.open, node.returnValue, closeDelivered];
      })()`), [false, 'discard', false], 'close delivery is queued');
    } else {
      await key('Escape', 'Escape', 27);
    }
    await waitForDialog("JSON.parse(document.getElementById('dlg-state').value).events.some((event) => event.type === 'close' && event.listener === 'callback')");
    const events = (await dialogState()).events;
    const callbacks = events.filter(({ listener }) => listener === 'callback');
    const requested = callbacks.filter(({ type }) => type === 'cancel' || type === 'close');
    assert.deepEqual(requested.map(({ type, target, currentTarget, cancelable, canceled, open, modal, value }) =>
      [type, target, currentTarget, cancelable, canceled, open, modal, value]), [
      ['cancel', 'dlg-confirm', 'dlg-confirm', true, false, true, true, 'previous'],
      ['close', 'dlg-confirm', 'dlg-confirm', false, false, false, false, dialogFeatures.requestClose ? 'discard' : 'previous']
    ]);
    assert.deepEqual(events.filter(({ listener, type }) => listener === 'native' && type !== 'command'),
      callbacks.map((event) => ({ ...event, listener: 'native' })),
      'all callbacks must receive the same native events in order');
    assert.equal(await activeDialogControl(), 'dlg-review');

    await clearDialogEvents();
    await openDialog();
    await invokeFixtureControl('dlg-veto-cancel');
    await evaluate(`${dlg}.close('saved')`);
    await waitForDialog("JSON.parse(document.getElementById('dlg-state').value).events.some((event) => event.type === 'close' && event.listener === 'callback')");
    assert.deepEqual((await dialogEvents('callback')).filter(({ type }) => type === 'cancel' || type === 'close')
      .map(({ type, value }) => [type, value]), [['close', 'saved']]);
    await invokeFixtureControl('dlg-veto-cancel');

    await clearDialogEvents();
    await evaluate(`(() => { ${dlg}.showModal(); ${dlg}.close(); })()`);
    assert.equal(await evaluate(`${dlg}.returnValue`), 'saved', 'resultless close preserves the existing result');
    if (dialogFeatures.toggle) {
      await waitForDialog("JSON.parse(document.getElementById('dlg-state').value).events.some((event) => event.type === 'toggle' && event.listener === 'callback')");
      const peerTransitions = await evaluate(`new Promise((resolve) => {
        const peer = document.getElementById('dlg-peer');
        peer.addEventListener('toggle', (event) => resolve([event.oldState + ':' + event.newState]), { once: true });
        peer.showModal();
        peer.close();
      })`);
      assert.deepEqual((await dialogEvents('callback')).filter(({ type }) => type === 'toggle')
        .map(({ transition }) => transition), peerTransitions);
      assert.deepEqual(peerTransitions, ['closed:closed'], 'coalesced native toggle reports the final state once');
    }

    const checkClosePolicy = async (id, policy, modal, action, expectedOpen) => {
      const node = `document.getElementById(${JSON.stringify(id)})`;
      await mouseClick('dlg-outside');
      if (id === 'dlg-policy') {
        await invokeFixtureControl(`dlg-policy-${policy}`);
        assert.equal(await evaluate(`${node}.getAttribute('closedby')`), policy, 'the component must forward closedby');
      } else {
        await evaluate(policy === null
          ? `${node}.removeAttribute('closedby')`
          : `${node}.setAttribute('closedby', ${JSON.stringify(policy)})`);
      }
      await evaluate(`${node}.${modal ? 'showModal' : 'show'}()`);
      if (action === 'escape') await key('Escape', 'Escape', 27);
      if (action === 'outside') await mouseClick('dlg-outside');
      if (action === 'request') await evaluate(`${node}.requestClose()`);
      assert.equal(await evaluate(`${node}.open`), expectedOpen, `${id}, ${policy}, ${action}`);
      await evaluate(`${node}.close()`);
    };
    for (const id of ['dlg-peer', 'dlg-policy']) {
      await checkClosePolicy(id, null, true, 'outside', true);
      await checkClosePolicy(id, null, true, 'escape', false);
      await checkClosePolicy(id, null, false, 'escape', true);
      if (dialogFeatures.closedBy) {
        await checkClosePolicy(id, 'any', true, 'outside', false);
        await checkClosePolicy(id, 'closerequest', true, 'outside', true);
        await checkClosePolicy(id, 'closerequest', true, 'escape', false);
        await checkClosePolicy(id, 'none', true, 'escape', true);
        if (dialogFeatures.requestClose) await checkClosePolicy(id, 'none', true, 'request', false);
      }
    }
    if (!dialogFeatures.closedBy) console.log('Dialog closedby unavailable on the native peer; the native default policies are exercised.');
  });

  await runCase('dialog: method dialog', async () => {
    await send('Page.enable');
    await send('Network.enable');
    const requests = [];
    const navigations = [];
    const observe = (event) => {
      const { method, params } = JSON.parse(event.data);
      if (method === 'Network.requestWillBeSent') requests.push(params.request.url);
      if (method === 'Page.frameNavigated' || method === 'Page.navigatedWithinDocument') navigations.push(params);
    };
    socket.addEventListener('message', observe);
    try {
      const formDialog = "document.getElementById('dlg-form-dialog')";
      const formValue = "document.getElementById('dlg-form-value')";
      const formState = () => evaluate("JSON.parse(document.getElementById('dlg-form-state').value)");
      const url = await evaluate('location.href');
      await evaluate(`${formDialog}.showModal()`);
      await mouseClick('dlg-form-submit');
      assert.equal(await evaluate(`${formDialog}.open`), true);
      assert.deepEqual(await formState(), { submits: 0, resets: 0 });
      assert.equal(await evaluate(`${formValue}.validity.valueMissing`), true);

      await evaluate(`${formValue}.value = 'Confirmed'; document.getElementById('dlg-veto-submit').click()`);
      await mouseClick('dlg-form-submit');
      assert.equal(await evaluate(`${formDialog}.open`), true);
      assert.deepEqual(await formState(), { submits: 1, resets: 0 });

      await invokeFixtureControl('dlg-veto-submit');
      await mouseClick('dlg-form-submit');
      assert.deepEqual(await evaluate(`[${formDialog}.open, ${formDialog}.returnValue, ${formValue}.value, location.href]`),
        [false, 'accepted', 'Confirmed', url]);
      assert.deepEqual(await formState(), { submits: 2, resets: 0 });
      assert.deepEqual(requests, [], 'dialog form must make no network requests');
      assert.deepEqual(navigations, [], 'dialog form must not navigate');
    } finally {
      socket.removeEventListener('message', observe);
    }
  });

  await runCase('dialog: scope', async () => {
    assert.deepEqual(await evaluate(`(() => {
      const node = ${dlg};
      const anonymous = document.querySelector('#dlg-anonymous dialog');
      return {
        tag: node.tagName,
        cls: node.classList.contains('dialog-fixture'),
        style: node.style.getPropertyValue('--fixture-dialog').trim(),
        data: node.dataset.dialogKind,
        label: node.getAttribute('aria-labelledby'),
        reserved: ['tabindex', 'popover', 'aria-modal'].map((name) => node.hasAttribute(name)),
        marker: node.hasAttribute('data-svelix-ssr'),
        anonymous: [anonymous.hasAttribute('id'), anonymous.childElementCount],
        singleChild: document.querySelector('#dlg-inspector').childElementCount
      };
    })()`), {
      tag: 'DIALOG', cls: true, style: 'forwarded', data: 'confirmation', label: 'dlg-title',
      reserved: [false, false, false], marker: false, anonymous: [false, 0], singleChild: 1
    });
    assert.deepEqual(await evaluate(`['light', 'dark', 'nested-light', 'token', 'class'].map((scope) =>
      getComputedStyle(document.getElementById('dlg-' + scope)).backgroundColor)`),
    ['rgb(255, 255, 255)', 'rgb(15, 23, 42)', 'rgb(255, 255, 255)', 'rgb(124, 58, 237)', 'rgb(4, 120, 87)']);
    assert.deepEqual(await evaluate(`(() => {
      const host = getComputedStyle(document.getElementById('dlg-host'));
      const peer = getComputedStyle(document.getElementById('dlg-peer'));
      return ['backgroundColor', 'borderWidth', 'padding', 'fontFamily'].map((prop) => host[prop] === peer[prop]);
    })()`), [true, true, true, true]);

    await openDialog();
    const backdrop = () => evaluate(`getComputedStyle(${dlg}, '::backdrop').backgroundColor`);
    assert.equal(await backdrop(), await evaluate(`(() => {
      const sample = document.createElement('div');
      sample.style.backgroundColor = 'color-mix(in srgb, var(--svelix-foreground) 32%, transparent)';
      ${dlg}.append(sample);
      const color = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return color;
    })()`));
    await invokeFixtureControl('dlg-enable-backdrop');
    assert.equal(await backdrop(), 'rgba(4, 120, 87, 0.6)');
    await closeDialog();

    const overflow = "document.getElementById('dlg-overflow')";
    await evaluate(`${overflow}.showModal()`);
    assert.deepEqual(await evaluate(`[
      ${overflow}.offsetWidth <= innerWidth, ${overflow}.offsetHeight <= innerHeight,
      ${overflow}.scrollHeight > ${overflow}.clientHeight, getComputedStyle(${overflow}).overflowY
    ]`), [true, true, true, 'auto']);
    assert.equal(await activeDialogControl(), 'dlg-overflow-end');
    assert.equal(await evaluate(`${overflow}.scrollTop > 0`), true, 'focus can reach end of overflowing content');
    await evaluate(`${overflow}.close()`);

    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    try {
      await focusDialogControl('dlg-review');
      await key('Tab', 'Tab', 9);
      await openDialog();
      await key('Tab', 'Tab', 9);
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
      }
      assert.deepEqual(await evaluate(`[
        matchMedia('(forced-colors: active)').matches, getComputedStyle(${dlg}).borderStyle,
        document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle
      ]`), [true, 'solid', 'dlg-cancel', 'solid']);
      await closeDialog();
      const anonymous = "document.querySelector('#dlg-anonymous dialog')";
      await evaluate(`${anonymous}.showModal()`);
      assert.deepEqual(await evaluate(`[
        document.activeElement === ${anonymous}, getComputedStyle(${anonymous}).outlineStyle
      ]`), [true, 'solid']);
      await evaluate(`${anonymous}.close()`);
    } finally {
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'none' }] });
    }

    await clearDialogEvents();
    await evaluate(`window.__removedDialog = ${dlg}`);
    await invokeFixtureControl('dlg-remount');
    const unmounted = await dialogState();
    assert.equal(unmounted.attached, 'undefined');
    assert.equal(unmounted.cleanups, 1);
    assert.deepEqual(unmounted.events, []);
    await evaluate("window.__removedDialog.dispatchEvent(new Event('command'))");
    assert.deepEqual((await dialogState()).events, [], 'attachment must remove the command listener from the old dialog');
    await invokeFixtureControl('dlg-remount');
    assert.equal((await dialogState()).attached, 'dlg-confirm');
    assert.deepEqual(await evaluate(`[${dlg} === window.__removedDialog, ${dlg}.open, ${dlg}.hasAttribute('data-svelix-ssr')]`),
      [false, false, false]);
    await evaluate(`${dlg}.dispatchEvent(new Event('command'))`);
    assert.deepEqual((await dialogEvents('native')).map(({ type, currentTarget }) => [type, currentTarget]),
      [['command', 'dlg-confirm']]);
  });

  const popNode = (id) => `document.getElementById(${JSON.stringify(id)})`;
  const popFocus = (id) => evaluate(`${popNode(id)}.focus()`);
  const popActive = () => evaluate('document.activeElement.id');
  const popState = () => evaluate(`JSON.parse(${popNode('pop-state')}.value)`);
  const popMethods = (id, call) => evaluate(`${popNode(id)}.${call}`);
  const popOpen = (...ids) => evaluate(`[${ids.map((id) => `${popNode(id)}.matches(':popover-open')`).join(', ')}]`);
  const popFrames = () => evaluate('new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  const popWait = async (description, condition) => {
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      if (await evaluate(condition)) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.fail(`Popover observation timed out waiting for ${description}`);
  };
  const popFeatures = await evaluate(`(() => {
    const peer = ${popNode('pop-peer')};
    if (typeof peer.showPopover !== 'function' || !CSS.supports('selector(:popover-open)')) return null;
    return {
      invokers: 'popoverTargetElement' in HTMLButtonElement.prototype,
      beforetoggle: 'onbeforetoggle' in peer,
      toggle: 'ontoggle' in peer,
      source: typeof ToggleEvent !== 'undefined' && 'source' in ToggleEvent.prototype
    };
  })()`);
  console.log('Native popover features:', popFeatures ?? 'Popover API unavailable');
  if (popFeatures && !popFeatures.invokers) {
    console.log('Declarative popover invokers unavailable; exercising the connected-node method alternative.');
  }
  const popInvoke = async (invoker, target, method = 'togglePopover()') => {
    if (popFeatures.invokers) await mouseClick(invoker);
    else {
      await popFocus(invoker);
      await popMethods(target, method);
    }
  };

  await runCase('popover: dismissal', async () => {
    assert.deepEqual(await evaluate(`['pop-help', 'pop-anonymous', 'pop-nested', 'pop-sibling', 'pop-panel', 'pop-second']
      .map((id) => document.getElementById(id)).map((node) => (node.id === 'pop-anonymous' ? node.firstElementChild : node)
        .getAttribute('popover'))`), ['auto', 'auto', 'auto', 'auto', 'manual', 'manual']);
    if (!popFeatures) return;
    const help = popNode('pop-help');
    const topic = popNode('pop-topic');
    assert.deepEqual(await popOpen('pop-help', 'pop-nested', 'pop-panel', 'pop-second'), [false, false, false, false]);
    await evaluate(`window.__popoverSnapshot = { help: ${help}, topic: ${topic} }`);
    if (popFeatures.invokers) {
      assert.deepEqual(await evaluate(`['pop-trigger', 'pop-native-toggle', 'pop-show', 'pop-hide', 'pop-disabled', 'pop-missing'].map((id) => {
        const button = document.getElementById(id);
        return [button.tagName, button.type, button.getAttribute('popovertarget'), button.getAttribute('popovertargetaction'),
          button.popoverTargetElement?.id ?? null, button.popoverTargetAction];
      })`), [
        ['BUTTON', 'button', 'pop-help', null, 'pop-help', 'toggle'],
        ['BUTTON', 'button', 'pop-help', null, 'pop-help', 'toggle'],
        ['BUTTON', 'button', 'pop-help', 'show', 'pop-help', 'show'],
        ['BUTTON', 'button', 'pop-help', 'hide', 'pop-help', 'hide'],
        ['BUTTON', 'button', 'pop-help', null, 'pop-help', 'toggle'],
        ['BUTTON', 'button', 'pop-missing-target', null, null, 'toggle']
      ]);
      await mouseClick('pop-disabled');
      await mouseClick('pop-missing');
      assert.deepEqual(await popOpen('pop-help'), [false], 'disabled and missing invokers leave the panel closed');
    }

    await popInvoke('pop-native-toggle', 'pop-help');
    assert.deepEqual(await popOpen('pop-help'), [true]);
    await popInvoke('pop-native-toggle', 'pop-help');
    assert.deepEqual(await popOpen('pop-help'), [false]);
    if (popFeatures.invokers) {
      await popFocus('pop-native-toggle');
      await key('Enter', 'Enter', 13);
      assert.deepEqual(await popOpen('pop-help'), [true]);
      await key(' ', 'Space', 32);
      assert.deepEqual(await popOpen('pop-help'), [false]);
    }
    for (let count = 0; count < 2; count += 1) {
      await popInvoke('pop-show', 'pop-help', 'showPopover()');
      assert.deepEqual(await popOpen('pop-help'), [true]);
    }
    for (let count = 0; count < 2; count += 1) {
      await popInvoke('pop-hide', 'pop-help', 'hidePopover()');
      assert.deepEqual(await popOpen('pop-help'), [false]);
    }

    await popInvoke('pop-trigger', 'pop-help');
    await popInvoke('pop-nested-trigger', 'pop-nested');
    assert.deepEqual(await popOpen('pop-help', 'pop-nested'), [true, true]);
    await popInvoke('pop-sibling-trigger', 'pop-sibling');
    assert.deepEqual(await popOpen('pop-help', 'pop-nested', 'pop-sibling'), [false, false, true]);
    await key('Escape', 'Escape', 27);
    assert.deepEqual(await popOpen('pop-sibling'), [false]);

    await popInvoke('pop-panel-trigger', 'pop-panel', 'showPopover()');
    await popMethods('pop-second', 'showPopover()');
    await popInvoke('pop-trigger', 'pop-help');
    assert.deepEqual(await popOpen('pop-help', 'pop-panel', 'pop-second'), [true, true, true]);
    await mouseClick('pop-away');
    assert.deepEqual(await popOpen('pop-help', 'pop-panel', 'pop-second'), [false, true, true]);
    await popInvoke('pop-trigger', 'pop-help');
    await key('Escape', 'Escape', 27);
    assert.deepEqual(await popOpen('pop-help', 'pop-panel', 'pop-second'), [false, true, true]);
    await key('Escape', 'Escape', 27);
    assert.deepEqual(await popOpen('pop-panel', 'pop-second'), [true, true]);
    await popMethods('pop-panel', 'hidePopover()');
    await popMethods('pop-second', 'hidePopover()');
    assert.deepEqual(await popOpen('pop-panel', 'pop-second'), [false, false]);
    assert.deepEqual(await evaluate(`[${help} === window.__popoverSnapshot.help,
      ${topic} === window.__popoverSnapshot.topic, ${help}.contains(${topic}), getComputedStyle(${help}).display]`),
    [true, true, true, 'none']);

    const methodTrace = (id) => evaluate(`(() => {
      const node = ${popNode(id)};
      const results = [];
      for (const call of [
        () => node.showPopover(), () => node.showPopover(), () => node.hidePopover(),
        () => node.hidePopover(), () => node.togglePopover(), () => node.togglePopover(),
        () => node.togglePopover(true), () => node.togglePopover(false)
      ]) results.push([call() ?? null, node.matches(':popover-open')]);
      return results;
    })()`);
    const expectedTrace = [[null, true], [null, true], [null, false], [null, false],
      [true, true], [false, false], [true, true], [false, false]];
    assert.deepEqual(await methodTrace('pop-peer'), expectedTrace);
    assert.deepEqual(await methodTrace('pop-help'), expectedTrace);

    const errors = (id) => evaluate(`['showPopover', 'hidePopover', 'togglePopover'].map((method) => {
      const clone = ${popNode(id)}.cloneNode();
      try { clone[method](); } catch (error) { return [error instanceof DOMException, error.name]; }
      return null;
    })`);
    const peerErrors = await errors('pop-peer');
    assert.ok(peerErrors.some((error) => error?.[0] && error[1]), 'native disconnected calls expose DOMExceptions');
    assert.deepEqual(await errors('pop-help'), peerErrors);

    const modeTrace = async (id) => {
      const node = popNode(id);
      await evaluate(`window.__popoverModeNode = ${node}`);
      await popMethods(id, 'showPopover()');
      await invokeFixtureControl('pop-mode');
      const manual = await evaluate(`[${node} === window.__popoverModeNode,
        ${node}.getAttribute('popover'), ${node}.matches(':popover-open')]`);
      await popMethods(id, 'showPopover()');
      await invokeFixtureControl('pop-mode');
      const auto = await evaluate(`[${node} === window.__popoverModeNode,
        ${node}.getAttribute('popover'), ${node}.matches(':popover-open')]`);
      await popMethods(id, 'hidePopover()');
      return [manual, auto];
    };
    const peerModes = await modeTrace('pop-peer');
    assert.deepEqual(peerModes.map((entry) => entry.slice(0, 2)), [[true, 'manual'], [true, 'auto']]);
    assert.deepEqual(await modeTrace('pop-help'), peerModes);
    assert.equal(await evaluate(`${topic} === window.__popoverSnapshot.topic`), true);
  });

  await runCase('popover: event delivery', async () => {
    if (!popFeatures) return;
    const help = popNode('pop-help');
    const peer = popNode('pop-peer');
    await popFrames();
    await invokeFixtureControl('pop-clear-events');
    await evaluate(`(() => {
      window.__peerPopoverEvents = [];
      window.__vetoPeerPopover = true;
      window.__observePeerPopover = new AbortController();
      for (const type of ['beforetoggle', 'toggle']) ${peer}.addEventListener(type, (event) => {
        if (window.__vetoPeerPopover && type === 'beforetoggle') event.preventDefault();
        window.__peerPopoverEvents.push({
          type, target: event.target.id, currentTarget: event.currentTarget.id, cancelable: event.cancelable,
          canceled: event.defaultPrevented, open: ${peer}.matches(':popover-open'), oldState: event.oldState,
          newState: event.newState, source: event.source?.id ?? null
        });
      }, { signal: window.__observePeerPopover.signal });
    })()`);
    const callbacks = async () => {
      const { events } = await popState();
      assert.equal(events.length % 2, 0, 'each delivered native event has exactly one callback');
      for (let i = 0; i < events.length; i += 2) {
        const { listener: nativeListener, canceled, ...native } = events[i];
        const { listener, canceled: callbackCanceled, ...callback } = events[i + 1];
        assert.equal(nativeListener, 'native');
        assert.equal(listener, 'callback');
        assert.equal(canceled, false, 'the capture listener sees the event before the callback');
        assert.deepEqual(callback, native, 'the native listener and callback see the same original event');
      }
      return events.filter(({ listener }) => listener === 'callback')
        .map(({ listener, identity, ...event }) => event);
    };
    const normalized = (events) => events.map(({ target, currentTarget, source, ...event }) => {
      assert.equal(target, currentTarget);
      return { ...event, source: source === null ? null : 'invoker' };
    });
    const compareToPeer = async () => {
      const observed = await callbacks();
      assert.ok(observed.every(({ target, currentTarget }) => target === 'pop-help' && currentTarget === 'pop-help'));
      assert.deepEqual(normalized(observed), normalized(await evaluate('window.__peerPopoverEvents')));
      return observed;
    };
    const rapid = (node) => `${node}.showPopover(); ${node}.hidePopover(); ${node}.showPopover();`;
    const callbackCount = `JSON.parse(${popNode('pop-state')}.value).events.filter((event) => event.listener === 'callback').length`;

    await invokeFixtureControl('pop-veto');
    const syncVeto = await evaluate(`(() => {
      ${help}.showPopover();
      const helpOpened = ${help}.matches(':popover-open');
      ${peer}.showPopover();
      return [helpOpened, ${peer}.matches(':popover-open'), window.__peerPopoverEvents.length];
    })()`);
    const stateAfterVeto = !popFeatures.beforetoggle;
    assert.deepEqual(syncVeto, [stateAfterVeto, stateAfterVeto, popFeatures.beforetoggle ? 1 : 0]);
    if (!popFeatures.beforetoggle) await evaluate(`${help}.hidePopover(); ${peer}.hidePopover()`);
    await popFrames();
    const vetoed = await compareToPeer();
    if (popFeatures.beforetoggle) {
      assert.deepEqual(vetoed.map(({ type, oldState, newState, canceled, cancelable, open }) =>
        [type, oldState, newState, canceled, cancelable, open]), [['beforetoggle', 'closed', 'open', true, true, false]]);
    }

    await invokeFixtureControl('pop-veto');
    await invokeFixtureControl('pop-clear-events');
    await evaluate(`window.__peerPopoverEvents.length = 0; window.__vetoPeerPopover = false;`);
    const beforeCount = popFeatures.beforetoggle ? 3 : 0;
    const toggleCount = popFeatures.toggle ? 1 : 0;
    const componentFinalState = await evaluate(`(() => { ${rapid(help)} return ${help}.matches(':popover-open'); })()`);
    assert.equal(componentFinalState, true);
    await popWait('rapid component events', `${callbackCount} === ${beforeCount + toggleCount}`);
    const rapidEvents = await callbacks();
    await popMethods('pop-help', 'hidePopover()');
    await popFrames();
    const peerSync = await evaluate(`(() => {
      ${rapid(peer)}
      return [${peer}.matches(':popover-open'), window.__peerPopoverEvents.map(({ type }) => type)];
    })()`);
    assert.deepEqual(peerSync, [true, Array(beforeCount).fill('beforetoggle')]);
    await popWait('coalesced native peer events', `window.__peerPopoverEvents.length === ${beforeCount + toggleCount}`);
    assert.deepEqual(normalized(rapidEvents), normalized(await evaluate('window.__peerPopoverEvents')));
    assert.deepEqual(rapidEvents.map(({ type, oldState, newState, cancelable, open }) =>
      [type, oldState, newState, cancelable, open]), [
      ...(popFeatures.beforetoggle ? [
        ['beforetoggle', 'closed', 'open', true, false],
        ['beforetoggle', 'open', 'closed', false, true],
        ['beforetoggle', 'closed', 'open', true, false]
      ] : []),
      ...(popFeatures.toggle ? [['toggle', 'closed', 'open', false, true]] : [])
    ]);
    assert.equal((await callbacks()).length, beforeCount + toggleCount * 2 + Number(popFeatures.beforetoggle));

    await popMethods('pop-peer', 'hidePopover()');
    await popFrames();
    await invokeFixtureControl('pop-clear-events');
    await evaluate('window.__peerPopoverEvents.length = 0');
    const transitionCount = Number(popFeatures.beforetoggle) + toggleCount;
    await popInvoke('pop-trigger', 'pop-help');
    await popWait('invoker opening events', `${callbackCount} === ${transitionCount}`);
    const opened = await callbacks();
    assert.ok(opened.every(({ source }) => source === (popFeatures.source && popFeatures.invokers ? 'pop-trigger' : null)));
    await invokeFixtureControl('pop-veto');
    await popMethods('pop-help', 'hidePopover()');
    await popWait('non-vetoable closing events', `${callbackCount} === ${transitionCount * 2}`);
    assert.deepEqual(await popOpen('pop-help'), [false]);
    const closed = (await callbacks()).slice(transitionCount);
    assert.ok(closed.every(({ cancelable, canceled, oldState, newState, source }) =>
      !cancelable && !canceled && oldState === 'open' && newState === 'closed' && source === null));

    await popInvoke('pop-peer-trigger', 'pop-peer');
    await popWait('peer invoker opening events', `window.__peerPopoverEvents.length === ${transitionCount}`);
    const peerOpened = await evaluate('window.__peerPopoverEvents');
    assert.ok(peerOpened.every(({ source }) => source === (popFeatures.source && popFeatures.invokers ? 'pop-peer-trigger' : null)));
    await evaluate('window.__vetoPeerPopover = true');
    await popMethods('pop-peer', 'hidePopover()');
    await popWait('peer non-vetoable close', `window.__peerPopoverEvents.length === ${transitionCount * 2}`);
    assert.deepEqual(await popOpen('pop-peer'), [false]);
    await compareToPeer();
    await invokeFixtureControl('pop-veto');
    await evaluate('window.__observePeerPopover.abort()');
  });

  await runCase('popover: focus and form', async () => {
    const trigger = await getAxNode('pop-trigger');
    assert.deepEqual([trigger.role, trigger.name], ['button', 'Help']);
    assert.deepEqual(await evaluate(`['pop-trigger', 'pop-help'].map((id) => {
      const node = document.getElementById(id);
      return ['role', 'aria-expanded', 'aria-haspopup', 'aria-modal', 'aria-live'].map((name) => node.hasAttribute(name));
    })`), [[false, false, false, false, false], [false, false, false, false, false]]);
    if (!popFeatures) return;

    assert.equal((await getAxNode('pop-topic')).ignored, true);
    await popInvoke('pop-trigger', 'pop-help');
    assert.equal(await popActive(), 'pop-trigger', 'ordinary invocation leaves focus on the button');
    const field = await getAxNode('pop-topic');
    assert.deepEqual([field.ignored, field.role, field.name], [false, 'textbox', 'Topic']);
    const surface = await getAxNode('pop-help');
    assert.ok(['group', 'generic', 'none', null].includes(surface.role), `unexpected AX role ${surface.role}`);
    const openedTrigger = await getAxNode('pop-trigger');
    await key('Tab', 'Tab', 9);
    assert.equal(await popActive(), 'pop-topic');
    await key('Tab', 'Tab', 9);
    assert.equal(await popActive(), 'pop-nested-trigger');
    const shiftTab = { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 };
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, ...shiftTab });
    assert.equal(await popActive(), 'pop-topic');
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, ...shiftTab });
    assert.equal(await popActive(), 'pop-trigger');

    if (popFeatures.invokers) {
      await key('Enter', 'Enter', 13);
      assert.deepEqual(await popOpen('pop-help'), [false]);
      await key(' ', 'Space', 32);
      assert.deepEqual(await popOpen('pop-help'), [true]);
    }
    await mouseClick('pop-away');
    assert.equal(await popActive(), 'pop-away', 'light dismissal keeps the destination focused');
    assert.deepEqual(await popOpen('pop-help'), [false]);
    assert.equal((await getAxNode('pop-topic')).ignored, true);
    const closedTrigger = await getAxNode('pop-trigger');

    const nativeClosed = await getAxNode('pop-peer-trigger');
    await popInvoke('pop-peer-trigger', 'pop-peer');
    assert.deepEqual(await popOpen('pop-peer'), [true]);
    assert.equal(surface.role, (await getAxNode('pop-peer')).role, 'a native div popover has the same AX role');
    if (popFeatures.invokers) {
      const nativeOpened = await getAxNode('pop-peer-trigger');
      for (const property of ['expanded', 'hasPopup']) {
        assert.equal(closedTrigger.properties[property], nativeClosed.properties[property], `closed AX ${property}`);
        assert.equal(openedTrigger.properties[property], nativeOpened.properties[property], `open AX ${property}`);
      }
      for (const [wrapped, native] of [[closedTrigger, nativeClosed], [openedTrigger, nativeOpened]]) {
        assert.equal(wrapped.controls.length, native.controls.length, 'native and Svelix invokers expose the same relationships');
        for (const [id, related] of [['pop-help', wrapped.controls], ['pop-peer', native.controls]]) {
          if (!related.length) continue;
          const { result } = await send('Runtime.evaluate', { expression: popNode(id) });
          const { node } = await send('DOM.describeNode', { objectId: result.objectId });
          assert.deepEqual(related.map((relation) => relation.backendDOMNodeId), [node.backendNodeId]);
        }
      }
    }
    await popMethods('pop-peer', 'hidePopover()');

    await popInvoke('pop-sibling-trigger', 'pop-sibling');
    assert.equal(await popActive(), 'pop-autofocus');
    await key('Escape', 'Escape', 27);
    assert.equal(await popActive(), 'pop-sibling-trigger', 'Escape restores focus after autofocus in an auto popover');

    const manualHideFocus = async (panel) => {
      await popInvoke(`${panel}-trigger`, panel, 'showPopover()');
      await popFocus(`${panel}-hide`);
      assert.equal(await popActive(), `${panel}-hide`);
      if (popFeatures.invokers) await key('Enter', 'Enter', 13);
      else await popMethods(panel, 'hidePopover()');
      assert.deepEqual(await popOpen(panel), [false]);
      await popFrames();
      const active = await popActive();
      return active.startsWith(panel) ? active.slice(panel.length) : active;
    };
    assert.equal(await manualHideFocus('pop-panel'), await manualHideFocus('pop-native-panel'),
      'manual hide keeps the native focus behavior');
    await popInvoke('pop-panel-trigger', 'pop-panel', 'showPopover()');
    await mouseClick('pop-away');
    await popMethods('pop-panel', 'hidePopover()');
    assert.equal(await popActive(), 'pop-away');

    const form = popNode('pop-form');
    const topic = popNode('pop-topic');
    const formState = () => evaluate(`[
      ${topic}.form === ${form}, ${topic}.willValidate, ${topic}.validity.valueMissing,
      ${topic}.value, Object.fromEntries(new FormData(${form}))
    ]`);
    assert.deepEqual(await formState(), [true, true, false, 'Billing', { topic: 'Billing' }]);
    await popInvoke('pop-trigger', 'pop-help');
    await popFocus('pop-topic');
    await evaluate(`${topic}.setSelectionRange(${topic}.value.length, ${topic}.value.length)`);
    await send('Input.insertText', { text: ' details' });
    await mouseClick('pop-away');
    assert.deepEqual(await formState(), [true, true, false, 'Billing details', { topic: 'Billing details' }]);
    assert.deepEqual((await popState()).submissions, [], 'opening and hiding must not submit');
    await mouseClick('pop-form-submit');
    assert.deepEqual((await popState()).submissions, [{ topic: 'Billing details', submitter: 'save' }]);

    await evaluate(`${topic}.value = ''`);
    assert.deepEqual(await formState(), [true, true, true, '', { topic: '' }]);
    assert.equal(await evaluate(`${form}.checkValidity()`), false);
    await mouseClick('pop-form-submit');
    assert.equal((await popState()).invalid, 2, 'native validity checks and submit reach the hidden input');
    assert.equal((await popState()).submissions.length, 1);
    await mouseClick('pop-form-reset');
    assert.equal((await popState()).resets, 1);
    assert.deepEqual(await formState(), [true, true, false, 'Billing', { topic: 'Billing' }]);
    assert.deepEqual(await popOpen('pop-help'), [false]);
  });

  await runCase('popover: scope', async () => {
    const help = popNode('pop-help');
    assert.deepEqual(await evaluate(`(() => {
      const node = ${help};
      const empty = document.querySelector('#pop-anonymous div');
      return [node.tagName, node.parentElement.id, node.classList.contains('popover-fixture'),
        node.style.getPropertyValue('--fixture-popover').trim(), node.dataset.popoverKind,
        node.getAttribute('aria-describedby'), empty.hasAttribute('id'), empty.childElementCount, empty.textContent.trim()];
    })()`), ['DIV', 'pop-form', true, 'forwarded', 'help', 'pop-help-description', false, 0, '']);

    await invokeFixtureControl('pop-fallback-control');
    assert.deepEqual(await evaluate(`[
      ${popNode('pop-fallback-trigger')} === null, ${popNode('pop-enhanced-help')} === null,
      ${popNode('pop-inline-help')}.textContent, getComputedStyle(${popNode('pop-inline-help')}).display
    ]`), [true, true, 'Visit account settings for billing help.', 'block']);

    if (popFeatures) {
      const scopes = ['pop-light', 'pop-dark', 'pop-nested-light', 'pop-token', 'pop-class'];
      for (const id of scopes) await popMethods(id, 'showPopover()');
      assert.deepEqual(await evaluate(`${JSON.stringify(scopes)}.map((id) =>
        getComputedStyle(document.getElementById(id)).backgroundColor)`),
      ['rgb(255, 255, 255)', 'rgb(15, 23, 42)', 'rgb(255, 255, 255)', 'rgb(124, 58, 237)', 'rgb(4, 120, 87)']);
      await popMethods('pop-host', 'showPopover()');
      await popMethods('pop-style-peer', 'showPopover()');
      const styleState = (id) => evaluate(`(() => {
        const style = getComputedStyle(${popNode(id)});
        return ['backgroundColor', 'borderWidth', 'padding', 'fontFamily'].map((prop) => style[prop]);
      })()`);
      assert.deepEqual(await styleState('pop-host'), await styleState('pop-style-peer'), 'styles leave a plain adjacent popover alone');
      assert.deepEqual(await evaluate(`(() => {
        const peer = ${popNode('pop-style-peer')};
        const light = ${popNode('pop-light')};
        const peerStyles = getComputedStyle(peer);
        const component = getComputedStyle(light);
        const custom = getComputedStyle(${popNode('pop-class')});
        const rect = light.getBoundingClientRect();
        const native = peer.getBoundingClientRect();
        return [
          ['display', 'position'].every((prop) => peerStyles[prop] === component[prop]),
          Math.abs(rect.left + rect.right - native.left - native.right) <= 1,
          Math.abs(rect.top + rect.bottom - native.top - native.bottom) <= 1,
          custom.top, custom.left, custom.marginTop, component.fontFamily, component.fontSize,
          light.parentElement.id
        ];
      })()`), [true, true, true, '32px', '16px', '0px', 'monospace', '19px', 'pop-styles']);
      for (const id of [...scopes, 'pop-host', 'pop-style-peer']) await popMethods(id, 'hidePopover()');

      const overflow = popNode('pop-overflow');
      await popMethods('pop-overflow', 'showPopover()');
      assert.deepEqual(await evaluate(`[
        ${overflow}.offsetWidth <= innerWidth, ${overflow}.offsetHeight <= innerHeight,
        ${overflow}.scrollHeight > ${overflow}.clientHeight, getComputedStyle(${overflow}).overflowY
      ]`), [true, true, true, 'auto']);
      await popMethods('pop-overflow', 'hidePopover()');

      await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
      try {
        await popFocus('pop-focus-trigger');
        if (popFeatures.invokers) await key('Enter', 'Enter', 13);
        else await popMethods('pop-focus', 'showPopover()');
        if (await popActive() !== 'pop-focus') await key('Tab', 'Tab', 9);
        const surface = popNode('pop-focus');
        assert.deepEqual(await evaluate(`[
          matchMedia('(forced-colors: active)').matches, document.activeElement === ${surface},
          getComputedStyle(${surface}).borderStyle, ${surface}.matches(':focus-visible'),
          getComputedStyle(${surface}).outlineStyle
        ]`), [true, true, 'solid', true, 'solid']);
        await key('Escape', 'Escape', 27);
        const surfaceEvents = (await popState()).surface;
        assert.ok(surfaceEvents.includes('focus:pop-focus'));
        assert.ok(surfaceEvents.includes('Escape:pop-focus'));
        assert.deepEqual(await popOpen('pop-focus'), [false]);
      } finally {
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'none' }] });
      }
    }

    await popFrames();
    await invokeFixtureControl('pop-clear-events');
    assert.equal((await popState()).attached, 'pop-help');
    await evaluate(`window.__removedPopover = ${help}`);
    await invokeFixtureControl('pop-remount');
    assert.equal(await evaluate('window.__removedPopover.isConnected'), false);
    assert.deepEqual([(await popState()).attached, (await popState()).cleanups], ['undefined', 1]);
    if (popFeatures) {
      await evaluate("window.__removedPopover.dispatchEvent(new Event('toggle'))");
      assert.deepEqual((await popState()).events.filter(({ listener }) => listener === 'native'), [],
        'the attachment removed its native listeners from the detached node');
    }
    await invokeFixtureControl('pop-remount');
    assert.deepEqual(await evaluate(`[${help} === window.__removedPopover, ${help}.getAttribute('popover')]`), [false, 'auto']);
    assert.equal((await popState()).attached, 'pop-help');
    if (popFeatures) {
      await popMethods('pop-help', 'showPopover()');
      assert.deepEqual(await popOpen('pop-help'), [true]);
      if (popFeatures.beforetoggle || popFeatures.toggle) {
        await popWait('the replacement attachment listener', `JSON.parse(${popNode('pop-state')}.value).events.some(
          (event) => event.listener === 'native' && event.currentTarget === 'pop-help' && event.newState === 'open')`);
      }
      await popMethods('pop-help', 'hidePopover()');
    }
  });

  const discNode = (id) => `document.getElementById(${JSON.stringify(id)})`;
  const discSummary = (id) => `${discNode(id)}.querySelector('summary')`;
  const discOpen = (...ids) => evaluate(`[${ids.map((id) => `${discNode(id)}.open`).join(', ')}]`);
  const discState = () => evaluate(`JSON.parse(${discNode('disc-model')}.value)`);
  const discWait = async (description, predicate) => {
    const deadline = Date.now() + 5000;
    do {
      const state = await discState();
      if (predicate(state)) return state;
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
    } while (Date.now() < deadline);
    assert.fail(`Disclosure timed out waiting for ${description}: ${JSON.stringify(await discState())}`);
  };
  const discShiftTab = async () => {
    const options = { key: 'Tab', code: 'Tab', modifiers: 8, windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 };
    await send('Input.dispatchKeyEvent', { type: 'keyDown', ...options });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...options });
  };

  await evaluate(`${discNode('disc-fixtures')}.hidden = false`);
  await runCase('disclosure: summary navigation', async () => {
    assert.deepEqual(await evaluate(`(() => {
      const faq = ${discNode('disc-faq')};
      const summary = ${discSummary('disc-faq')};
      const snippet = ${discSummary('disc-peer')};
      const nativeSummary = ${discSummary('disc-native')};
      return [
        faq.tagName, faq.firstElementChild === summary, summary.textContent, summary.innerHTML.includes('&lt;'),
        [...faq.children].map((node) => node.tagName), faq.querySelectorAll('#disc-answer').length,
        snippet.querySelector('span').getAttribute('aria-hidden'), snippet.parentElement.children.length,
        [summary, snippet].every((node) => !node.hasAttribute('role') && !node.hasAttribute('aria-expanded')),
        getComputedStyle(summary).display, getComputedStyle(nativeSummary).display,
        getComputedStyle(summary).listStyleType === getComputedStyle(nativeSummary).listStyleType,
        getComputedStyle(summary).listStyleType !== 'none'
      ];
    })()`), ['DETAILS', true, 'A < B', true, ['SUMMARY', 'P', 'BUTTON'], 1, 'true', 1, true, 'list-item', 'list-item', true, true]);

    const ax = await getAxNode('disc-faq', 'summary');
    assert.equal(ax.role, (await getAxNode('disc-native', 'summary')).role);
    assert.equal(ax.name, 'A < B');
    assert.equal((await getAxNode('disc-peer', 'summary')).name.trim(), 'Second answer');
    assert.equal(ax.properties.expanded, false);
    assert.equal((await getAxNode('disc-answer')).ignored, true);

    for (const [id, body, next] of [
      ['disc-faq', 'disc-answer', discSummary('disc-peer')],
      ['disc-native', 'disc-native-answer', discNode('disc-after-native')]
    ]) {
      const summary = discSummary(id);
      if (id === 'disc-faq') {
        await evaluate(`${discNode('disc-start')}.focus()`);
        await key('Tab', 'Tab', 9);
        assert.equal(await evaluate(`document.activeElement === ${summary}`), true);
      }
      await mouseClick(id, 'summary');
      assert.deepEqual(await discOpen(id), [true]);
      assert.equal(await evaluate(`document.activeElement === ${summary}`), true);
      if (id === 'disc-faq') {
        assert.equal((await getAxNode(id, 'summary')).properties.expanded, true);
        const answer = await getAxNode(body);
        assert.deepEqual([answer.ignored, answer.role, answer.name], [false, 'button', 'Use first answer']);
      }
      await key('Tab', 'Tab', 9);
      assert.equal(await evaluate(`document.activeElement === ${discNode(body)}`), true);
      await discShiftTab();
      assert.equal(await evaluate(`document.activeElement === ${summary}`), true);
      await key('Enter', 'Enter', 13);
      assert.deepEqual(await discOpen(id), [false]);
      assert.equal(await evaluate(`document.activeElement === ${summary}`), true);
      await key('Tab', 'Tab', 9);
      assert.equal(await evaluate(`document.activeElement === ${next}`), true);
      await discShiftTab();
      assert.equal(await evaluate(`document.activeElement === ${summary}`), true);
      await key(' ', 'Space', 32);
      assert.deepEqual(await discOpen(id), [true]);
      assert.equal(await evaluate(`document.activeElement === ${summary}`), true);
      await mouseClick(id, 'summary');
      assert.deepEqual(await discOpen(id), [false]);
    }
  });

  await runCase('disclosure: state ownership', async () => {
    assert.deepEqual(await discOpen('disc-omitted', 'disc-undefined', 'disc-expanded', 'disc-one-way', 'disc-bound'),
      [false, false, true, true, false]);
    await mouseClick('disc-faq', 'summary');
    await mouseClick('disc-one-way', 'summary');
    await invokeFixtureControl('disc-update');
    assert.deepEqual(await discOpen('disc-faq', 'disc-one-way'), [true, false]);
    assert.equal((await discState()).input, true, 'native toggling leaves the one-way parent input unchanged');
    await invokeFixtureControl('disc-one-way-false');
    await invokeFixtureControl('disc-one-way-true');
    assert.deepEqual(await discOpen('disc-one-way'), [true]);
    await invokeFixtureControl('disc-one-way-release');
    assert.deepEqual(await discOpen('disc-one-way'), [true]);
    assert.equal((await discState()).input, 'undefined');
    await invokeFixtureControl('disc-one-way-false');
    assert.deepEqual(await discOpen('disc-one-way'), [false]);
    await mouseClick('disc-faq', 'summary');

    await mouseClick('disc-bound', 'summary');
    await discWait('the binding after a native open', ({ bound }) => bound === true);
    await invokeFixtureControl('disc-parent-write');
    assert.deepEqual(await discOpen('disc-bound'), [false]);
    await discWait('the bound close event', ({ events }) => events.length === 4);
    await invokeFixtureControl('disc-clear-events');
    const bound = discNode('disc-bound');
    const native = discNode('disc-native');
    const rapid = (node) => `${node}.open = true; ${node}.open = false; ${node}.open = true;`;
    await evaluate(`(() => {
      window.__discNativeEvents = [];
      ${native}.addEventListener('toggle', (event) => {
        window.__discNativeEvents.push({
          type: event.type, cancelable: event.cancelable, canceled: event.defaultPrevented,
          open: event.currentTarget.open, oldState: event.oldState, newState: event.newState, trusted: event.isTrusted
        });
      }, { once: true });
      ${rapid(bound)}
      ${rapid(native)}
    })()`);
    assert.deepEqual(await discOpen('disc-bound', 'disc-native'), [true, true]);
    const { events } = await discWait('coalesced transition and bound final state',
      ({ bound, events }) => bound && events.length === 2);
    assert.deepEqual(events.map(({ listener }) => listener), ['native', 'callback']);
    assert.deepEqual(events.map(({ target, currentTarget }) => [target, currentTarget]),
      [['disc-bound', 'disc-bound'], ['disc-bound', 'disc-bound']]);
    const [{ listener, identity, target, currentTarget, ...nativeState }] = events;
    assert.deepEqual(events[1], { listener: 'callback', identity, target, currentTarget, ...nativeState });
    assert.deepEqual(nativeState, {
      type: 'toggle', cancelable: false, canceled: false, open: true,
      oldState: 'closed', newState: 'open', trusted: true
    });
    assert.deepEqual(await evaluate('window.__discNativeEvents'), [nativeState]);
    await evaluate(`${native}.open = false`);
    await invokeFixtureControl('disc-parent-write');
    await discWait('final close delivery', ({ bound, events }) => !bound && events.length === 4);
    assert.deepEqual(await discOpen('disc-bound'), [false]);
  });

  await runCase('disclosure: unchanged one-way config', async () => {
    const ids = ['disc-config-expression', 'disc-config-spread'];
    const titles = () => evaluate(`[${ids.map((id) => `${discNode(id)}.title`).join(', ')}]`);
    const waitForToggle = (open) => discWait(`both config disclosures delivering open=${open}`,
      ({ configToggles }) => ids.every((id) => configToggles[id] === open));
    assert.deepEqual(await discOpen(...ids), [true, true]);
    for (const id of ids) await mouseClick(id, 'summary');
    await waitForToggle(false);
    assert.deepEqual(await discOpen(...ids), [false, false]);

    await invokeFixtureControl('disc-config-replace');
    assert.deepEqual(await titles(), ['second', 'second']);
    assert.deepEqual((await discState()).config, { open: true, title: 'second' });
    assert.deepEqual(await discOpen(...ids), [false, false], 'unchanged true inputs preserve the native collapse');

    await invokeFixtureControl('disc-config-write');
    await invokeFixtureControl('disc-config-write');
    assert.deepEqual(await discOpen(...ids), [true, true], 'a later true input opens both disclosures');
    await waitForToggle(true);
    await invokeFixtureControl('disc-config-write');
    assert.deepEqual(await discOpen(...ids), [false, false], 'a later false input closes both disclosures');
    await waitForToggle(false);

    for (const id of ids) await mouseClick(id, 'summary');
    await waitForToggle(true);
    await invokeFixtureControl('disc-config-replace');
    assert.deepEqual(await titles(), ['third', 'third']);
    assert.deepEqual((await discState()).config, { open: false, title: 'third' });
    assert.deepEqual(await discOpen(...ids), [true, true], 'unchanged false inputs preserve the native opening');
  });

  await runCase('disclosure: exact names', async () => {
    const native = await evaluate(`(() => {
      const first = document.createElement('details');
      const second = document.createElement('details');
      first.setAttribute('name', 'disc-probe');
      second.setAttribute('name', 'disc-probe');
      document.body.append(first, second);
      try {
        first.open = true;
        second.open = true;
        const opened = [first.open, second.open];
        const exclusive = !first.open && second.open;
        first.setAttribute('name', 'disc-probe-other');
        first.open = true;
        first.setAttribute('name', 'disc-probe');
        return { opened, exclusive, renamed: [second.open, first.open] };
      } finally {
        first.remove();
        second.remove();
      }
    })()`);
    assert.deepEqual(native.opened, [!native.exclusive, true], 'native probe opens the requested member');
    console.log(`Native details name grouping: ${native.exclusive ? 'supported' : 'unavailable (independent behavior)'}.`);
    const labels = ['absent', 'undefined', 'null', 'empty', 'faq', 'upper', 'padded', 'space', 'spaces'];
    const ids = labels.map((label) => `disc-name-${label}`);
    assert.deepEqual(await evaluate(`[${ids.map((id) => discNode(id)).join(', ')}]
      .map((node) => node.getAttribute('name'))`),
    [null, null, null, null, 'faq', 'FAQ', ' faq ', ' ', '  ']);
    for (const id of ids) await mouseClick(id, 'summary');
    assert.deepEqual(await discOpen(...ids), ids.map(() => true), 'distinct and unnamed sections remain open together');
    for (const id of ids) await mouseClick(id, 'summary');

    const faq = 'disc-faq';
    const peer = 'disc-peer';
    const plain = 'disc-native';
    const space = 'disc-space-native';
    await mouseClick(faq, 'summary');
    await mouseClick(peer, 'summary');
    assert.deepEqual(await discOpen(faq, peer), [!native.exclusive, true]);
    await discWait('the bound group member opening', ({ peer }) => peer);
    await mouseClick(plain, 'summary');
    assert.deepEqual(await discOpen(faq, peer, plain), [!native.exclusive, !native.exclusive, true]);
    await discWait('the binding after opening a plain same-name member', ({ peer }) => peer === !native.exclusive);
    if (native.exclusive) {
      await mouseClick(faq, 'summary');
      assert.deepEqual(await discOpen(faq, plain), [true, false], 'a Disclosure also closes a plain group member');
      await mouseClick(plain, 'summary');
    }
    await mouseClick(plain, 'summary');
    assert.deepEqual(await discOpen(plain), [false]);
    if (!native.exclusive) {
      await mouseClick(faq, 'summary');
      await mouseClick(peer, 'summary');
      await discWait('independent closing in the no-grouping branch', ({ peer }) => !peer);
    }
    assert.deepEqual(await discOpen(faq, peer, plain), [false, false, false], 'the last open section can close');

    await mouseClick(faq, 'summary');
    await invokeFixtureControl('disc-rename');
    assert.equal(await evaluate(`${discNode(peer)}.getAttribute('name')`), 'other');
    await mouseClick(peer, 'summary');
    assert.deepEqual(await discOpen(faq, peer), [true, true]);
    await discWait('the differently named member opening', ({ peer }) => peer);
    await invokeFixtureControl('disc-rename');
    assert.equal(await evaluate(`${discNode(peer)}.getAttribute('name')`), 'faq');
    assert.deepEqual(await discOpen(faq, peer), native.renamed);
    await discWait('the binding after a reactive rename', ({ peer }) => peer === native.renamed[1]);

    await invokeFixtureControl('disc-space-name');
    assert.equal(await evaluate(`${discNode(peer)}.getAttribute('name')`), ' ');
    if (!(await discOpen(peer))[0]) await mouseClick(peer, 'summary');
    await discWait('the bound whitespace member opening', ({ peer }) => peer);
    await mouseClick(space, 'summary');
    assert.deepEqual(await discOpen(peer, space), [!native.exclusive, true]);
    await discWait('the binding after the native whitespace-only peer opens', ({ peer }) => peer === !native.exclusive);

    assert.deepEqual(await evaluate(`(() => {
      const first = ${discNode(faq)};
      const second = ${discNode('disc-other-tree')};
      const anchor = second.nextSibling;
      const parent = second.parentNode;
      const host = document.createElement('div');
      document.body.append(host);
      const shadow = host.attachShadow({ mode: 'open' });
      shadow.append(second);
      try {
        first.open = second.open = true;
        return [first.open, second.open, first.getRootNode() !== second.getRootNode(),
          first.getAttribute('name') === second.getAttribute('name')];
      } finally {
        second.open = false;
        parent.insertBefore(second, anchor);
        host.remove();
      }
    })()`), [true, true, true, true]);
  });

  await runCase('disclosure: collapsed controls', async () => {
    const form = discNode('disc-form');
    const input = discNode('disc-form-input');
    const details = 'disc-form-details';
    await mouseClick(details, 'summary');
    await evaluate(`window.__disclosureFormControl = ${input}; ${input}.value = '';`);
    await mouseClick(details, 'summary');
    assert.deepEqual(await discOpen(details), [false]);
    assert.deepEqual(await evaluate(`[${input} === window.__disclosureFormControl,
      ${input}.form === ${form}, ${input}.willValidate, ${input}.checkValidity(), ${input}.validity.valueMissing]`),
    [true, true, true, false, true]);
    assert.equal((await discState()).invalid, 1);
    await evaluate(`${input}.value = 'Retained'`);
    await mouseClick('disc-submit');
    assert.deepEqual((await discState()).submissions, [['reference', 'Retained'], ['action', 'save']]);
    await mouseClick('disc-reset');
    assert.deepEqual(await evaluate(`[${input} === window.__disclosureFormControl, ${input}.value]`), [true, 'Original']);
    assert.deepEqual(await discOpen(details), [false]);
    await mouseClick(details, 'summary');
    await evaluate(`${input}.value = 'Changed'`);
    await mouseClick('disc-reset');
    assert.deepEqual(await discOpen(details), [true]);
    assert.equal(await evaluate(`${input}.value`), 'Original');
  });

  await runCase('disclosure: scope', async () => {
    const bound = discNode('disc-bound');
    assert.deepEqual(await evaluate(`[
      ${bound}.tagName, ${bound}.parentElement.id, ${bound}.classList.contains('disclosure-fixture'),
      ${bound}.style.getPropertyValue('--fixture-disclosure').trim(), ${bound}.dataset.disclosureKind,
      ${bound}.getAttribute('aria-describedby'), ${bound}.hasAttribute('data-svelix-ssr')
    ]`), ['DETAILS', 'disc-examples', true, 'forwarded', 'binding', 'disc-explanation', false]);
    const scopes = ['disc-light', 'disc-dark', 'disc-nested-light', 'disc-token', 'disc-class', 'disc-host'];
    assert.deepEqual(await evaluate(`[${scopes.map(discNode).join(', ')}]
      .map((node) => getComputedStyle(node).backgroundColor)`),
    ['rgb(255, 255, 255)', 'rgb(15, 23, 42)', 'rgb(255, 255, 255)', 'rgb(124, 58, 237)', 'rgb(4, 120, 87)', 'rgba(0, 0, 0, 0)']);
    const light = discNode('disc-light');
    const summary = discSummary('disc-light');
    assert.equal(await evaluate(`getComputedStyle(${summary}).marginBlockEnd`), '0px');
    await mouseClick('disc-light', 'summary');
    assert.deepEqual(await evaluate(`[
      getComputedStyle(${summary}).marginBlockEnd,
      getComputedStyle(${discSummary('disc-class')}).marginBlockEnd,
      getComputedStyle(${discSummary('disc-host')}).display,
      getComputedStyle(${discNode('disc-host')}).borderBlockStartWidth,
      getComputedStyle(${light}).borderBlockStartWidth
    ]`), ['8px', '21px', 'list-item', '0px', '1px']);

    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    try {
      await evaluate(`${discNode('disc-focus-start')}.focus()`);
      await key('Tab', 'Tab', 9);
      const focus = discSummary('disc-focus');
      assert.deepEqual(await evaluate(`[
        matchMedia('(forced-colors: active)').matches, document.activeElement === ${focus},
        ${focus}.matches(':focus-visible'), getComputedStyle(${focus}).outlineStyle,
        getComputedStyle(${focus}).outlineWidth, getComputedStyle(${focus}).outlineOffset,
        getComputedStyle(${discNode('disc-focus')}).borderStyle
      ]`), [true, true, true, 'solid', '2px', '2px', 'solid']);
    } finally {
      await send('Emulation.setEmulatedMedia', { features: [] });
    }

    assert.equal((await discState()).attached, 'disc-bound');
    await invokeFixtureControl('disc-clear-events');
    await evaluate(`window.__removedDisclosure = ${bound}`);
    await invokeFixtureControl('disc-remount');
    assert.equal(await evaluate('window.__removedDisclosure.isConnected'), false);
    const removed = await discState();
    assert.deepEqual([removed.attached, removed.cleanups], ['undefined', 1]);
    await evaluate("window.__removedDisclosure.dispatchEvent(new Event('toggle'))");
    assert.deepEqual((await discState()).events, [], 'the detached node has no remaining toggle listeners');
    await invokeFixtureControl('disc-remount');
    assert.deepEqual(await evaluate(`[${bound} === window.__removedDisclosure, ${bound}.hasAttribute('data-svelix-ssr')]`),
      [false, false]);
    assert.equal((await discState()).attached, 'disc-bound');
    await mouseClick('disc-bound', 'summary');
    await discWait('both listeners on the replacement node', ({ events }) => events.length === 2);
  });
  console.log('Disclosure cases passed: summary navigation, state ownership, unchanged one-way config, exact names, collapsed controls, scope.');

  const sel = (name) => `document.getElementById("sel-${name}")`;
  const selectModel = () => evaluate(`JSON.parse(${sel('model')}.value)`);
  const selectAction = (name) => invokeFixtureControl('sel-' + name);
  const afterSelectReset = async (form) => {
    await evaluate(`${form ? sel(form) + '.reset();' : ''} new Promise(resolve => setTimeout(resolve, 0))`);
  };
  const selectState = (...names) => evaluate(`[${names.map(sel).join(', ')}].map(node => [
    node.selectedIndex, node.value, [...node.selectedOptions].map(option => option.value),
    node.validity.valid, new FormData(node.form).getAll(node.name)
  ])`);
  const chooseOption = async (name, index, ctrl = false) => {
    const { x, y } = await evaluate(`(() => {
      const option = ${sel(name)}.options[${index}];
      option.scrollIntoView({ block: 'center' });
      const rect = option.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    })()`);
    for (const [type, buttons] of [['mousePressed', 1], ['mouseReleased', 0]]) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1, modifiers: ctrl ? 2 : 0 });
    }
  };
  const selectKey = async (name, direction) => {
    await evaluate(`${sel(name)}.focus()`);
    await key(direction, direction, direction === 'ArrowUp' ? 38 : 40);
  };
  const selection = (index, value, valid = true) => [index, value, [value], valid, [value]];
  const absent = (valid = true) => [-1, '', [], valid, []];

  await evaluate(`${sel('examples')}.hidden = false`);
  await runCase('select: ownership', async () => {
    assert.deepEqual(await evaluate(`[${['empty', 'auto', 'selected', 'unset-list', 'unset-many', 'required', 'plain-many']
      .map(sel).join(', ')}].map(node => [node.multiple, node.selectedIndex, node.value, node.validity.valid])`),
    [[false, -1, '', false], [false, 1, 'First', true], [false, 1, 'Second', true],
      [false, -1, '', true], [true, -1, '', true], [false, 0, '', false], [true, -1, '', true]]);
    const fields = ['default', 'default-list', 'default-many', 'single-input', 'list-input', 'many-input'];
    const pro = selection(3, 'pro');
    const basic = selection(1, 'basic');
    assert.deepEqual(await selectState(...fields), fields.map(() => pro));
    await selectKey('selected', 'ArrowUp');
    for (const name of fields) {
      if (name.includes('many')) await chooseOption(name, 1);
      else await selectKey(name, 'ArrowUp');
    }
    await selectAction('update');
    assert.deepEqual(await selectState(...fields), fields.map(() => basic));
    const inputs = async () => {
      const { input, multiInput } = await selectModel();
      return [input, multiInput];
    };
    assert.deepEqual(await inputs(), ['pro', ['pro']]);
    await afterSelectReset('ownership');
    assert.equal(await evaluate(`${sel('selected')}.value`), 'Second');
    assert.deepEqual(await selectState(...fields), [pro, pro, pro, selection(0, ''), absent(), absent()]);
    assert.deepEqual(await inputs(), ['pro', ['pro']]);
    await selectAction('release');
    assert.deepEqual(await inputs(), ['undefined', 'undefined']);
    const oneWay = fields.slice(3);
    assert.deepEqual(await selectState(...oneWay), [selection(0, ''), absent(), absent()]);
    await selectKey('single-input', 'ArrowDown');
    await chooseOption('list-input', 3);
    await chooseOption('many-input', 3);
    assert.deepEqual(await selectState(...oneWay), [basic, pro, pro]);
    await selectAction('write');
    assert.deepEqual(await selectState(...oneWay), [basic, basic, basic]);
    assert.deepEqual(await inputs(), ['basic', ['basic']]);
    await selectAction('submit');
    assert.deepEqual((await selectModel()).submitted, [['action', 'save'], ['plan', 'basic']]);
  });

  // Some Chromium builds leave a single list selected on Ctrl-click. Require
  // native parity first, then test change handling separately on those builds.
  const clearByGesture = async (name, index, supported) => {
    const node = sel(name);
    await evaluate(`(() => {
      const node = ${node};
      window.__selectGesture = [];
      for (const type of ['input', 'change', 'click']) {
        node.addEventListener(type, event => window.__selectGesture.push([type, event.isTrusted, event.ctrlKey ?? null]),
          { signal: (window.__gestureAbort ??= new AbortController()).signal });
      }
    })()`);
    await chooseOption(name, index, true);
    const [selectedIndex, events] = await evaluate(`window.__gestureAbort.abort(); delete window.__gestureAbort;
      [${node}.selectedIndex, window.__selectGesture]`);
    const cleared = supported ?? selectedIndex === -1;
    assert.equal(selectedIndex, cleared ? -1 : index, name);
    assert.deepEqual(events, cleared
      ? [['input', true, null], ['change', true, null], ['click', true, true]]
      : [['click', true, true]], name);
    if (!cleared) {
      await evaluate(`${node}.selectedIndex = -1;
        ${node}.dispatchEvent(new Event('change', { bubbles: true }))`);
    }
    return cleared;
  };

  await runCase('select: size matrix', async () => {
    const sizes = [null, null, null, '1', '2', '3', '1.5', '2.5', '0', '-1', 'NaN', 'Infinity'];
    // Give each native one-way peer the same distinct reset default as its Select.
    await evaluate(`${sel('sizes')}.querySelectorAll('select[id^="sel-native-"][id$="-one-way"]').forEach(node => {
      node.options[0].defaultSelected = true;
      node.options[1].defaultSelected = false;
      node.value = 'pro';
    })`);
    await evaluate(`window.__sizeChanges = {};
      ${sel('sizes')}.addEventListener('change', event => {
        window.__sizeChanges[event.target.id] = [event.target.selectedIndex, event.isTrusted];
      })`);
    const pairs = [];
    for (const [i, size] of sizes.entries()) {
      const larger = ['2', '3', '2.5'].includes(size);
      for (const mode of i === 7 ? ['native', 'one-way'] : ['native', 'one-way', 'bound']) {
        const pair = [`size-${i}-${mode}`, `native-${i}-${mode}`];
        pairs.push({ pair, i, mode, larger });
        assert.deepEqual(await evaluate(`[${pair.map(sel)}].map(node => node.getAttribute('size'))`), [size, size], pair[0]);
        const initial = mode !== 'native' ? selection(1, 'pro') : larger ? absent() : selection(0, 'basic');
        assert.deepEqual(await selectState(...pair), [initial, initial], pair[0]);
        let trusted = true;
        if (larger) {
          if (mode === 'native') for (const name of pair) await chooseOption(name, 1);
          trusted = await clearByGesture(pair[1], 1);
          await clearByGesture(pair[0], 1, trusted);
        } else {
          for (const name of pair) await selectKey(name, mode === 'native' ? 'ArrowDown' : 'ArrowUp');
        }
        const edited = larger ? absent() : mode === 'native' ? selection(1, 'pro') : selection(0, 'basic');
        assert.deepEqual(await selectState(...pair), [edited, edited], pair[0]);
        assert.deepEqual(await evaluate(`[${pair.map(sel)}].map(node => window.__sizeChanges[node.id])`),
          [[edited[0], trusted], [edited[0], trusted]], pair[0]);
        const model = await selectModel();
        assert.equal(model.sizeInput, 'pro');
        if (mode === 'bound') assert.equal(larger ? model.largerSizes[i] : model.compactSizes[i], larger ? null : 'basic');
      }
    }
    await selectAction('write');
    assert.deepEqual(await selectState('size-7-native', 'size-7-one-way'), [absent(), absent()]);
    await afterSelectReset('sizes');
    const model = await selectModel();
    for (const { pair, i, mode, larger } of pairs) {
      const expected = mode === 'bound' ? selection(1, 'pro') : mode === 'native' && larger ? absent() : selection(0, 'basic');
      assert.deepEqual(await selectState(...pair), [expected, expected], pair[0]);
      if (mode === 'bound') assert.equal(larger ? model.largerSizes[i] : model.compactSizes[i], 'pro');
    }
    await selectAction('size-write');
    for (const { pair, mode } of pairs) {
      if (mode === 'native') continue;
      await evaluate(`${sel(pair[1])}.value = 'basic'`);
      assert.deepEqual(await selectState(...pair), [selection(0, 'basic'), selection(0, 'basic')]);
    }
  });

  await runCase('select: empty versus absent', async () => {
    await selectAction('write');
    const lists = ['list', 'no-empty'];
    const models = async () => {
      const { selectList, selectNoEmpty } = await selectModel();
      return [selectList, selectNoEmpty];
    };
    const events = (await selectModel()).selectEvents.length;
    const trusted = await clearByGesture('plain-list', 1);
    console.log(trusted ? 'Native single-list Ctrl-click clears selection.'
      : 'Native single-list Ctrl-click retains selection. Testing DOM deselection with synthetic change.');
    await clearByGesture('list', 1, trusted);
    await clearByGesture('no-empty', 0, trusted);
    assert.deepEqual(await selectState(...lists, 'plain-list'), [absent(false), absent(false), absent(false)]);
    assert.deepEqual(await models(), [null, null]);
    assert.deepEqual((await selectModel()).selectEvents.slice(events).map(row => row.slice(0, 5)),
      lists.flatMap(name => (trusted ? ['input', 'change'] : ['change']).map(type => ['sel-' + name, type, '', -1, trusted])));
    await chooseOption('list', 0);
    assert.deepEqual(await selectState('list'), [selection(0, '')]);
    assert.deepEqual(await models(), ['', null]);
    await chooseOption('list', 3);
    await chooseOption('no-empty', 1);
    assert.deepEqual(await models(), ['pro', 'pro']);
    const beforeClear = (await selectModel()).selectEvents;
    await selectAction('clear');
    assert.deepEqual(await selectState(...lists), [absent(false), absent(false)]);
    assert.deepEqual(await models(), [null, null]);
    await selectAction('write');
    await afterSelectReset('lists');
    assert.deepEqual(await selectState(...lists), [absent(false), selection(1, 'pro')]);
    assert.deepEqual(await models(), [null, 'pro']);
    assert.deepEqual(await evaluate(`[...${sel('list')}.options].map(o => o.defaultSelected)`), [false, false, false, false]);
    assert.deepEqual((await selectModel()).selectEvents, beforeClear);
  });

  await runCase('select: option order', async () => {
    const check = async (index, values, entries = values, parent = values) => {
      assert.deepEqual(await selectState('many'), [[index, values[0] ?? '', values, true, entries]]);
      const model = await selectModel();
      assert.deepEqual(model.selectMany, parent);
      assert.deepEqual(model.original, ['c']);
    };
    await selectAction('clear');
    await check(-1, []);
    await chooseOption('many', 2);
    await check(2, ['c']);
    await selectAction('remember');
    await chooseOption('many', 0, true);
    assert.equal((await selectModel()).freshArray, true);
    await check(0, ['a', 'c']);
    await selectAction('reorder');
    await check(0, ['c', 'a'], ['c', 'a'], ['a', 'c']);
    await selectAction('disabled-values');
    await check(0, ['c', 'disabled', 'old'], ['c'], ['disabled', 'c', 'old']);
    await afterSelectReset('lists');
    await check(1, ['b', 'a']);
    await selectAction('remember');
    await afterSelectReset('lists');
    assert.equal((await selectModel()).freshArray, true);
    await selectAction('remove');
    await check(0, ['b']);
    await afterSelectReset('lists');
    await check(1, ['c']);
  });

  await runCase('select: scope', async () => {
    const node = sel('plan');
    assert.deepEqual(await evaluate(`[${node}.tagName, ${node}.classList.contains('plan'),
      ${node}.style.getPropertyValue('--example').trim(), ${node}.dataset.field, ${node}.form.id,
      ${node}.autocomplete, ${node}.name, ${node}.required, ${node}.hasAttribute('data-svelix-ssr')]`),
    ['SELECT', true, 'yes', 'plan', 'sel-owner-a', 'off', 'plan', true, false]);
    assert.deepEqual(await evaluate(`[...${sel('owner-a')}.querySelectorAll('select')].map(n =>
      [n.id, n.name, n.disabled, n.required, n.willValidate])`), [
      ['sel-disabled', 'disabled', true, true, false], ['sel-fieldset', 'fieldset', false, true, false],
      ['', '', false, false, true], ['', '', false, false, true]
    ]);
    assert.equal(await evaluate(`${sel('disabled')}.autofocus`), true);
    const plan = await getAxNode('sel-plan');
    assert.deepEqual([plan.role, plan.name, plan.description, plan.properties.focusable, plan.properties.expanded],
      ['combobox', 'Billing plan', 'Select a billing plan. A plan is required.', true, false]);
    const list = await getAxNode('sel-list');
    assert.deepEqual([list.role, list.name, list.properties.required], ['listbox', 'Available plans', true]);
    const many = await getAxNode('sel-many');
    assert.deepEqual([many.role, many.name, many.properties.multiselectable], ['listbox', 'Extras', true]);
    assert.equal((await getAxNode('sel-disabled')).properties.disabled, true);
    await evaluate(`${sel('focus')}.focus()`);
    await key('Tab', 'Tab', 9);
    assert.equal(await evaluate('document.activeElement.id'), 'sel-reset');
    const scopes = ['light', 'dark', 'nested', 'token', 'class'];
    assert.deepEqual(await evaluate(`[${scopes.map(sel)}].map(n => getComputedStyle(n).backgroundColor)`),
      ['rgb(255, 255, 255)', 'rgb(15, 23, 42)', 'rgb(255, 255, 255)', 'rgb(124, 58, 237)', 'rgb(4, 120, 87)']);
    assert.deepEqual(await evaluate(`(() => {
      const host = ${sel('host')};
      const ref = host.parentElement.appendChild(document.createElement('select'));
      const result = ['padding', 'border', 'backgroundColor'].map(key => getComputedStyle(host)[key] === getComputedStyle(ref)[key]);
      ref.remove();
      return [...result, getComputedStyle(${sel('disabled')}).backgroundColor, getComputedStyle(${sel('fieldset')}).color];
    })()`), [true, true, true, 'rgb(241, 245, 249)', 'rgb(71, 85, 105)']);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    try {
      await evaluate(`${sel('start')}.focus()`);
      await key('Tab', 'Tab', 9);
      assert.deepEqual(await evaluate(`[matchMedia('(forced-colors: active)').matches, document.activeElement === ${node},
        ${node}.matches(':focus-visible'), ...['outlineStyle','outlineWidth','outlineOffset','borderStyle']
          .map(key => getComputedStyle(${node})[key])]`), [true, true, true, 'solid', '2px', '2px', 'solid']);
    } finally {
      await send('Emulation.setEmulatedMedia', { features: [] });
    }
    const start = (await selectModel()).selectEvents.length;
    await selectKey('plan', 'ArrowDown');
    assert.equal((await selectModel()).selectPlan, 'pro', 'ArrowDown skipped a disabled choice');
    await send('Input.dispatchKeyEvent', { type: 'char', text: 'b', key: 'b', code: 'KeyB' });
    assert.equal((await selectModel()).selectPlan, 'basic');
    await selectKey('plan', 'ArrowUp');
    await selectAction('submit');
    assert.deepEqual(await selectState('plan'), [selection(0, '', false)]);
    assert.equal((await selectModel()).selectPlan, '');
    const expected = [['pro', 3], ['basic', 1], ['', 0]].flatMap(([value, index]) =>
      ['input', 'change'].map(type => ['sel-plan', type, value, index, true, true, true, false]));
    assert.deepEqual((await selectModel()).selectEvents.slice(start),
      [...expected, ['sel-plan', 'invalid', '', 0, true, true, true, true]]);
    if (await evaluate("CSS.supports('selector(:user-invalid)')")) {
      assert.deepEqual(await evaluate(`[${node}.matches(':user-invalid'), getComputedStyle(${node}).borderColor]`),
        [true, 'rgb(185, 28, 28)']);
    }
    await selectAction('edit');
    await evaluate(`${node}.setAttribute('aria-invalid', 'true')`);
    assert.equal(await evaluate(`getComputedStyle(${node}).borderColor`), 'rgb(185, 28, 28)');
    await evaluate(`${node}.removeAttribute('aria-invalid')`);
    assert.equal((await selectModel()).attached, 'sel-plan');
  });

  await runCase('select: reset', async () => {
    const node = sel('plan');
    const form = sel('owner-a');
    const events = (await selectModel()).selectEvents;
    const check = async (value) => {
      assert.deepEqual(await selectState('plan'), [selection(value === 'basic' ? 1 : 3, value)]);
      const model = await selectModel();
      assert.equal(model.selectPlan, value);
      assert.deepEqual(model.selectEvents, events);
    };
    await evaluate(`${form}.addEventListener('reset', event => event.preventDefault(), { once: true })`);
    await mouseClick('sel-reset');
    await check('pro');
    await evaluate(`${form}.dispatchEvent(new Event('reset', { bubbles: true, cancelable: true }))`);
    await afterSelectReset();
    await check('pro');
    await mouseClick('sel-reset');
    await check('basic');
    await selectAction('edit');
    await evaluate(`${sel('reset')}.focus()`);
    await key('Enter', 'Enter', 13);
    await afterSelectReset();
    await check('basic');
    assert.equal((await selectModel()).otherPlan, 'pro');
    await selectAction('edit');
    await evaluate(`${form}.reset(); ${sel('owner-b')}.reset()`);
    await afterSelectReset();
    await check('basic');
    assert.equal((await selectModel()).otherPlan, 'basic');
    await selectAction('edit');
    await selectAction('move');
    await afterSelectReset('owner-a');
    await check('pro');
    await afterSelectReset('owner-b');
    await check('basic');
    await selectAction('edit');
    await evaluate(`window.__oldPlan = ${node}; ${sel('owner-b')}.reset(); ${sel('toggle')}.click()`);
    await afterSelectReset();
    await evaluate("window.__oldPlan.dispatchEvent(new Event('change'))");
    const model = await selectModel();
    assert.deepEqual([model.selectPlan, model.attached, model.cleanups, model.selectEvents], ['pro', 'undefined', 1, events]);
    await selectAction('toggle');
    assert.deepEqual(await evaluate(`[window.__oldPlan.isConnected, ${node}.hasAttribute('data-svelix-ssr'),
      ${node}.form.reset === HTMLFormElement.prototype.reset, ${node}.form.id]`), [false, false, true, 'sel-owner-b']);
    assert.equal((await selectModel()).attached, 'sel-plan');
    await selectAction('write');
    await afterSelectReset('owner-b');
    await check('pro');
  });

  await runCase('select: writes during reset dispatch', async () => {
    const form = sel('races');
    const button = sel('reset-race');
    const outcomes = {};
    const observe = async () => {
      await afterSelectReset();
      await afterSelectReset();
      const { race, raceMany } = await selectModel();
      return [race, raceMany, ...await selectState('race', 'race-many')];
    };
    for (const activation of ['pointer', 'enter', 'method', 'canceled', 'same', 'fresh']) {
      await selectAction('edit');
      const action = activation === 'same' ? 'same-race' : activation === 'fresh' ? 'edit' : 'revise';
      await evaluate(`window.__selectResetTrusted = false;
        ${form}.addEventListener('reset', event => {
          window.__selectResetTrusted = event.isTrusted;
          ${sel(action)}.click();
          if (${activation === 'canceled'}) event.preventDefault();
        }, { once: true })`);
      if (activation === 'method') await evaluate(`${form}.reset()`);
      else if (activation === 'enter') {
        await evaluate(`${button}.focus()`);
        await key('Enter', 'Enter', 13);
      } else await mouseClick('sel-reset-race');
      assert.equal(await evaluate('window.__selectResetTrusted'), true, activation);
      outcomes[activation] = await observe();
    }
    const both = ['Edited', 'Revised'];
    const revised = ['Revised', both, selection(1, 'Revised'), [0, 'Edited', both, true, both]];
    assert.deepEqual(outcomes, {
      pointer: revised, enter: revised, method: revised, canceled: revised,
      same: ['Original', [], selection(0, 'Original'), absent()],
      fresh: ['Original', ['Edited'], selection(0, 'Original'), selection(0, 'Edited')]
    });

    // A second successful reset supersedes the listener's write. A canceled one does not.
    for (const cancel of [false, true]) {
      await selectAction('edit');
      await evaluate(`${form}.addEventListener('reset', () => ${sel('revise')}.click(), { once: true });
        ${form}.reset(); queueMicrotask(() => {
          if (${cancel}) ${form}.addEventListener('reset', event => event.preventDefault(), { once: true });
          ${form}.reset();
        })`);
      assert.deepEqual(await observe(), cancel ? revised : outcomes.same);
    }

    // The key's native edit must beat the reset listener's earlier parent write.
    await selectAction('edit');
    await evaluate(`(() => {
      const node = ${sel('race')};
      node.focus();
      ${form}.addEventListener('reset', () => ${sel('revise')}.click(), { once: true });
      node.addEventListener('keydown', () => node.form.reset(), { once: true });
      node.addEventListener('change', event => {
        window.__selectAfterWrite = [event.isTrusted, node.value];
      }, { once: true });
    })()`);
    await key('End', 'End', 35);
    assert.deepEqual(await evaluate('window.__selectAfterWrite'), [true, 'Edited']);
    assert.deepEqual(await observe(), ['Edited', both, selection(2, 'Edited'), revised[3]]);

    // A new owner can reset both controls before the first timer runs.
    await selectAction('edit');
    await evaluate(`${form}.addEventListener('reset', () => ${sel('revise')}.click(), { once: true });
      ${form}.reset();
      queueMicrotask(() => {
        for (const node of [${sel('race')}, ${sel('race-many')}]) node.setAttribute('form', 'sel-owner-b');
        ${sel('owner-b')}.reset();
      })`);
    assert.deepEqual(await observe(), outcomes.same);
    await evaluate(`[${sel('race')}, ${sel('race-many')}].forEach(node => node.removeAttribute('form'))`);

    await evaluate(`${sel('owner-b')}.addEventListener('reset', () => {
      ${sel('write')}.click();
      ${sel('toggle')}.click();
    }, { once: true });
    ${sel('owner-b')}.reset()`);
    await afterSelectReset();
    const disposed = await selectModel();
    assert.deepEqual([disposed.selectPlan, disposed.attached], ['basic', 'undefined']);
    await selectAction('toggle');
    assert.deepEqual(await selectState('plan'), [selection(1, 'basic')]);
  });

  await runCase('select: reset race', async () => {
    await selectAction('edit');
    const form = sel('races');
    const node = sel('race');
    const snapshot = `[${node}.value, JSON.parse(${sel('model')}.value).race, new FormData(${form}).get('race')]`;
    const check = async (value) => {
      await afterSelectReset();
      assert.deepEqual(await evaluate(snapshot), [value, value, value]);
    };
    await evaluate(`${form}.reset(); ${sel('revise')}.click()`);
    await check('Revised');
    assert.deepEqual((await selectModel()).raceMany, ['Edited', 'Revised']);
    assert.deepEqual(await selectState('race-many'), [[0, 'Edited', ['Edited', 'Revised'], true, ['Edited', 'Revised']]]);
    await selectAction('edit');
    await evaluate(`${form}.reset(); ${sel('edit')}.click()`);
    await check('Original');
    assert.deepEqual((await selectModel()).raceMany, ['Edited'], 'a fresh array is observable even with equal contents');
    await selectAction('edit');
    await check('Edited');
    await afterSelectReset('races');
    await check('Original');
    assert.deepEqual((await selectModel()).raceMany, []);
    assert.deepEqual(await selectState('race-many'), [absent()]);
    await selectAction('edit');
    await evaluate(`(() => {
      const node = ${node};
      const log = window.__selectRace = [];
      node.focus();
      window.addEventListener('reset', event => {
        log.push(['reset', event.target === node.form, event.isTrusted]);
        setTimeout(() => {
          log.push(['checkpoint', ...${snapshot}]);
          setTimeout(() => log.push(['later', ...${snapshot}]), 0);
        }, 0);
      }, { once: true, capture: true });
      node.addEventListener('keydown', () => {
        node.form.reset();
        log.push(['returned', node.value]);
      }, { once: true });
      node.addEventListener('change', event => log.push(['edit', event.isTrusted, node.value]), { once: true });
    })()`);
    await key('ArrowDown', 'ArrowDown', 40);
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && !await evaluate("window.__selectRace.at(-1)?.[0] === 'later'")) {
      await afterSelectReset();
    }
    assert.deepEqual(await evaluate('window.__selectRace'), [
      ['reset', true, true], ['returned', 'Original'], ['edit', true, 'Revised'],
      ['checkpoint', 'Revised', 'Revised', 'Revised'], ['later', 'Revised', 'Revised', 'Revised']
    ]);
  });
  await runCase('select: reset with unkeyed option reordering', async () => {
    const actions = ['accept', 'cancel', 'write'];
    const observe = async () => {
      const rows = [];
      const { reorderCases } = await selectModel();
      for (const { action, compact, list, many } of reorderCases) {
        const fields = ['compact', 'list', 'many'].map(mode => action + '-' + mode);
        const states = await selectState(...fields);
        const defaults = await evaluate(`[${fields.map(sel)}].map(node =>
          [...node.options].filter(o => o.defaultSelected).map(o => o.value))`);
        rows.push({ action, model: [compact, list, many], states, defaults });
      }
      return rows;
    };
    const row = (action, index, value) => ({
      action, model: [value, value, [value]],
      states: Array(3).fill(selection(index, value)), defaults: [['B'], ['B'], ['B']]
    });
    assert.deepEqual(await observe(), actions.map(action => row(action, 2, 'C')));
    await evaluate(`${sel('reorder-cancel')}.addEventListener('reset', e => e.preventDefault(), { once: true })`);
    for (const action of actions) await selectAction('run-' + action);
    await afterSelectReset();
    const reordered = await observe();
    for (const action of actions) await afterSelectReset('reorder-' + action);
    assert.deepEqual({ reordered, repeated: await observe() }, {
      reordered: [row('accept', 0, 'B'), row('cancel', 1, 'C'), row('write', 1, 'A')],
      repeated: [row('accept', 0, 'B'), row('cancel', 2, 'B'), row('write', 0, 'B')]
    });
  });

  await runCase('select: applied parent inputs', async () => {
    const [before] = await selectState('before-attach');
    const initial = await selectModel();
    assert.equal(initial.beforeAttachment, 'A');
    assert.equal(initial.normalized, 'C');
    await selectKey('normalized', 'ArrowUp');
    const model = await selectModel();
    assert.deepEqual(model.selectEvents.at(-1).slice(0, 5), ['sel-normalized', 'change', 'B', 1, true]);
    assert.equal(model.normalized, 'A');
    const [normalized] = await selectState('normalized');
    assert.deepEqual({ before, normalized }, { before: selection(0, 'A'), normalized: selection(0, 'A') });
    await afterSelectReset('binding');
    assert.deepEqual(await selectState('before-attach', 'normalized'), [selection(2, 'C'), selection(2, 'C')]);

    await selectKey('corrected', 'ArrowUp');
    await evaluate('new Promise(resolve => setTimeout(() => setTimeout(resolve, 0), 0))');
    const settled = await selectModel();
    assert.deepEqual(settled.selectEvents.at(-1).slice(0, 5), ['sel-corrected', 'change', 'B', 1, true]);
    assert.deepEqual([settled.seenDuringChange, settled.corrected], ['A', 'C']);
    assert.deepEqual(await selectState('corrected'), [selection(2, 'C')]);
  });
  console.log('Select cases passed: ownership, size matrix, empty versus absent, option order, scope, reset, writes during reset dispatch, reset race, reset with unkeyed option reordering, applied parent inputs.');

  const txt = (id) => `document.getElementById("txt-${id}")`;
  const textModel = () => evaluate(`JSON.parse(${txt('model')}.value)`);
  const textAction = (name) => invokeFixtureControl('txt-' + name);
  const nextTask = () => evaluate('new Promise(resolve => setTimeout(resolve, 0))');
  const replaceText = async (id, text) => {
    await evaluate(`${txt(id)}.focus(); ${txt(id)}.select()`);
    if (text) await send('Input.insertText', { text });
    else await key('Backspace', 'Backspace', 8);
  };
  const textKey = async (key, code, windowsVirtualKeyCode, modifiers) => {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers });
    }
  };
  await evaluate(`${txt('examples')}.hidden = false`);
  await runCase('textarea: ownership', async () => {
    const draft = '  One\nTwo  ';
    const controls = ['empty', 'unset', 'default', 'one', 'bound'];
    const peers = ['peer-empty', 'peer-unset', 'peer-initial', 'peer-one', 'peer-bound'];
    await evaluate(`${txt('peer-initial')}.defaultValue = ${JSON.stringify(draft)};
      ${txt('peer-bound')}.defaultValue = "Start";
      ${txt('peer-one')}.value = ${txt('peer-bound')}.value = ${JSON.stringify(draft)}`);
    const check = async (values, parent) => {
      await textAction('submit');
      const { textInput, textBound, textSubmitter } = await textModel();
      assert.deepEqual([textInput, textBound, textSubmitter], [parent, values[4], 'txt-submit']);
      const expected = values.map(value => [value, true, [value]]);
      assert.deepEqual(await evaluate(`[${[...controls, ...peers].map(txt)}].map(n =>
        [n.value, n.validity.valid, new FormData(n.form).getAll(n.name)])`), [...expected, ...expected]);
    };
    const start = ['', '', draft, draft, draft];
    await check(start, draft);
    assert.deepEqual(await evaluate(`JSON.parse(${txt('bound')}.dataset.textAtAttachment)`), [draft, 'Start']);
    assert.deepEqual(await evaluate(`(() => {
      const n = ${txt('bound')}, data = new FormData(n.form);
      return [n.rows, n.cols, n.wrap, n.autocomplete, n.placeholder, n.dirName, data.getAll('direction'),
        data.get('hard').includes('\\n') && data.get('hard') === data.get('native-hard'),
        ${txt('hard')}.wrap, getComputedStyle(n).resize,
        getComputedStyle(n, '::placeholder').color];
    })()`), [4, 8, 'soft', 'off', 'Your notes', 'direction', ['ltr'], true, 'hard', 'both', 'rgb(71, 85, 105)']);
    const editAll = async (text) => {
      for (const id of [...controls, ...peers]) await replaceText(id, text);
      await check(controls.map(() => text), draft);
    };
    await editAll('  x\ny ');
    await textAction('update');
    await check(controls.map(() => '  x\ny '), draft);
    await editAll('');
    const events = (await textModel()).textEvents;
    await evaluate(`${txt('ownership')}.reset()`);
    await nextTask();
    await textAction('update');
    await check(['', '', draft, '', 'Start'], draft);
    assert.deepEqual((await textModel()).textEvents, events);
    await editAll('Again');
    const afterEdit = (await textModel()).textEvents;
    await textAction('release');
    await check(controls.map(() => 'Again'), 'undefined');
    await textAction('write');
    await evaluate(`${txt('peer-one')}.value = ${txt('peer-bound')}.value = "New"`);
    await check(['Again', 'Again', 'Again', 'New', 'New'], 'New');
    assert.deepEqual((await textModel()).textEvents, afterEdit);
  });

  await runCase('textarea: scope', async () => {
    const node = txt('notes');
    assert.deepEqual(await evaluate(`[${node}.tagName, ${node}.classList.contains('notes'),
      ${node}.style.getPropertyValue('--example').trim(), ${node}.dataset.field, ${node}.form.id,
      ${node}.autocomplete, ${node}.name, ${node}.required, ${txt('disabled')}.autofocus]`),
    ['TEXTAREA', true, 'yes', 'notes', 'txt-owner-a', 'off', 'notes', true, true]);
    assert.equal((await textModel()).attached, 'txt-notes');
    assert.deepEqual(await evaluate(`[...${txt('owner-a')}.querySelectorAll('textarea')].map(n =>
      [n.id, n.name, n.matches(':disabled'), n.required, n.readOnly, n.willValidate])`), [
      ['txt-disabled', 'disabled', true, true, false, false],
      ['txt-fieldset', 'fieldset', true, true, false, false],
      ['txt-readonly', 'archive', false, true, true, false],
      ['', '', false, false, false, true], ['', '', false, false, false, true]
    ]);
    const ax = await getAxNode('txt-notes');
    assert.deepEqual([ax.role, ax.name, ax.description, ax.properties.required, ax.properties.multiline],
      ['textbox', 'Notes', 'Two to five characters. Notes are required.', true, true]);
    const archive = await getAxNode('txt-readonly');
    assert.deepEqual([archive.name, archive.properties.readonly], ['Archive', true]);
    assert.equal((await getAxNode('txt-disabled')).properties.disabled, true);
    await evaluate(`${txt('start')}.focus()`);
    await key('Tab', 'Tab', 9);
    assert.equal(await evaluate('document.activeElement.id'), 'txt-readonly');
    await key('Backspace', 'Backspace', 8);
    await send('Input.insertText', { text: 'x' });
    assert.deepEqual(await evaluate(`[...new FormData(${node}.form)]`), [['archive', 'Saved'], ['notes', 'Edited']]);
    const scopes = ['light', 'dark', 'nested', 'token', 'class', 'readonly', 'fieldset'];
    assert.deepEqual(await evaluate(`[${scopes.map(txt)}].map(n => getComputedStyle(n).backgroundColor)`),
      ['rgb(255, 255, 255)', 'rgb(15, 23, 42)', 'rgb(255, 255, 255)', 'rgb(124, 58, 237)',
        'rgb(4, 120, 87)', 'rgb(241, 245, 249)', 'rgb(241, 245, 249)']);
    assert.deepEqual(await evaluate(`(() => {
      const host = ${txt('host')};
      const ref = host.parentElement.appendChild(document.createElement('textarea'));
      const result = ['padding', 'border', 'backgroundColor'].map(k => getComputedStyle(host)[k] === getComputedStyle(ref)[k]);
      ref.remove();
      return [...result, getComputedStyle(${txt('disabled')}).color, getComputedStyle(${txt('readonly')}).color];
    })()`), [true, true, true, 'rgb(71, 85, 105)', 'rgb(71, 85, 105)']);
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    try {
      await evaluate(`${txt('before')}.focus()`);
      await key('Tab', 'Tab', 9);
      assert.deepEqual(await evaluate(`[matchMedia('(forced-colors: active)').matches, document.activeElement === ${node},
        ${node}.matches(':focus-visible'), ...['outlineStyle','outlineWidth','outlineOffset','borderStyle']
          .map(k => getComputedStyle(${node})[k])]`), [true, true, true, 'solid', '2px', '2px', 'solid']);
    } finally {
      await send('Emulation.setEmulatedMedia', { features: [] });
    }
    await replaceText('notes', '');
    assert.deepEqual(await evaluate(`[${node}.validity.valueMissing, ${node}.form.requestSubmit()]`), [true, null]);
    assert.deepEqual((await textModel()).textEvents.at(-1).slice(0, 7), ['txt-notes', 'invalid', '', true, true, true, true]);
    if (await evaluate("CSS.supports('selector(:user-invalid)')")) {
      assert.deepEqual(await evaluate(`[${node}.matches(':user-invalid'), getComputedStyle(${node}).borderColor]`),
        [true, 'rgb(185, 28, 28)']);
    }
    await replaceText('notes', 'a');
    assert.equal(await evaluate(`${node}.validity.tooShort`), true);
    await send('Input.insertText', { text: 'bcdef' });
    assert.equal((await textModel()).notes, 'abcde');
    await key('ArrowLeft', 'ArrowLeft', 37);
    await textKey('ArrowLeft', 'ArrowLeft', 37, 8);
    assert.deepEqual(await evaluate(`[${node}.selectionStart, ${node}.selectionEnd]`), [3, 4]);
    await key('Enter', 'Enter', 13);
    assert.equal((await textModel()).notes, 'abc\ne');
    await key('Tab', 'Tab', 9);
    assert.equal(await evaluate('document.activeElement.id'), 'txt-other');
    await evaluate(`${node}.setAttribute('aria-invalid', 'true')`);
    assert.deepEqual(await evaluate(`[${node}.validity.valid, getComputedStyle(${node}).borderColor]`),
      [true, 'rgb(185, 28, 28)']);
    await evaluate(`${node}.removeAttribute('aria-invalid')`);
  });

  const editorLog = async (id, interact) => {
    const node = txt(id);
    await evaluate(`${node}.focus(); ${node}.select()`);
    const start = (await textModel()).textEvents.length;
    const check = async (text) => {
      assert.equal(await evaluate(`${node}.value`), text);
      if (id === 'editor') assert.equal((await textModel()).editor, text);
    };
    await interact(check);
    await key('Tab', 'Tab', 9);
    const events = (await textModel()).textEvents.slice(start);
    for (const [target, type, , trusted, sameTarget, original] of events) {
      assert.deepEqual([target, sameTarget, original], ['txt-' + id, true, true]);
      // Chromium CDP can mark compositionend untrusted. Compare its flag with the native peer below.
      if (type !== 'compositionend') assert.equal(trusted, true, type);
    }
    return events.map(event => event.slice(1));
  };
  await runCase('textarea: paste', async () => {
    await evaluate(`${txt('copy')}.focus(); ${txt('copy')}.select()`);
    await textKey('c', 'KeyC', 67, 2);
    const paste = (id) => editorLog(id, async check => {
      await textKey('v', 'KeyV', 86, 2);
      await check('Copy\nthis');
      assert.deepEqual(await evaluate(`[${txt(id)}.selectionStart, ${txt(id)}.selectionEnd]`), [9, 9]);
      await textAction('cancel');
      await textKey('v', 'KeyV', 86, 2);
      await check('Copy\nthis');
      await textAction('cancel');
    });
    const expected = await paste('native');
    assert.deepEqual(expected.map(e => [e[0], e[5]]), [
      ['paste', false], ['beforeinput', false], ['input', false], ['paste', false], ['beforeinput', true], ['change', false]
    ]);
    assert.deepEqual(await paste('editor'), expected);
  });

  await runCase('textarea: composition order', async () => {
    const compose = (id) => editorLog(id, async check => {
      for (const text of ['あ', 'あい']) {
        await send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await check(text);
      }
      await send('Input.insertText', { text: '愛' });
      await check('愛');
    });
    const expected = await compose('native');
    assert.deepEqual(expected.filter(e => e[0] === 'input').map(e => e[1]), ['あ', 'あい', '愛']);
    for (const type of ['compositionstart', 'compositionupdate', 'compositionend', 'beforeinput', 'change']) {
      assert.ok(expected.some(e => e[0] === type), type);
    }
    assert.deepEqual(await compose('editor'), expected);
    const start = (await textModel()).textEvents.length;
    const types = ['compositionstart', 'compositionupdate', 'compositionend'];
    for (const type of types) {
      await evaluate(`${txt('editor')}.dispatchEvent(new CompositionEvent('${type}', { bubbles: true, data: 'test' }))`);
    }
    const model = await textModel();
    assert.equal(model.editor, '愛');
    assert.deepEqual(model.textEvents.slice(start), types.map(type =>
      ['txt-editor', type, '愛', false, true, true, false, 'test', null, null]));
  });

  await runCase('textarea: reset', async () => {
    const node = txt('notes');
    const first = txt('owner-a');
    const second = txt('owner-b');
    const { textEvents } = await textModel();
    const check = async (value, other = ['Edited', 'Edited', 'Edited']) => {
      await nextTask();
      const model = await textModel();
      assert.deepEqual([model.notes, model.otherNotes, model.equalNotes, model.implicitNotes], [value, ...other]);
      assert.deepEqual(await evaluate(`[${node}, ${txt('other')}, ${txt('equal')}, ${txt('implicit')}].map(n =>
        [n.value, new FormData(n.form).getAll(n.name)])`), [value, ...other].map(v => [v, [v]]));
      assert.deepEqual(model.textEvents, textEvents);
    };
    await textAction('edit');
    await evaluate(`${first}.addEventListener('reset', event => event.preventDefault(), { once: true })`);
    await mouseClick('txt-reset');
    await check('Edited');
    await evaluate(`${first}.dispatchEvent(new Event('reset', { bubbles: true, cancelable: true }))`);
    await check('Edited');
    await mouseClick('txt-reset');
    await check('Original');
    await textAction('edit');
    await evaluate(`${txt('reset')}.focus()`);
    await key('Enter', 'Enter', 13);
    await check('Original');
    const defaults = ['', 'Equal', 'Initial'];
    await textAction('edit');
    await evaluate(`${first}.reset(); ${second}.reset()`);
    await check('Original', defaults);
    await textAction('edit');
    await textAction('move');
    await evaluate(`${first}.reset()`);
    await check('Edited');
    await evaluate(`${second}.reset()`);
    await check('Original', defaults);
    await textAction('edit');
    await evaluate(`window.__oldNotes = ${node}; ${second}.reset(); ${txt('toggle')}.click()`);
    await nextTask();
    assert.deepEqual(await evaluate(`(() => {
      const old = window.__oldNotes;
      old.value = '';
      let trusted = false;
      old.addEventListener('invalid', event => { trusted = event.isTrusted; }, { once: true });
      const valid = old.checkValidity();
      old.dispatchEvent(new ClipboardEvent('paste', { bubbles: true }));
      for (const type of ['compositionstart', 'compositionupdate', 'compositionend']) {
        old.dispatchEvent(new CompositionEvent(type, { bubbles: true, data: 'old' }));
      }
      for (const type of ['beforeinput', 'input', 'change']) old.dispatchEvent(new Event(type, { bubbles: true }));
      return [old.isConnected, valid, trusted];
    })()`), [false, false, true]);
    const model = await textModel();
    assert.deepEqual([model.notes, model.attached, model.textCleanups, model.textEvents], ['Edited', 'undefined', 1, textEvents]);
    await textAction('toggle');
    assert.deepEqual(await evaluate(`[window.__oldNotes.isConnected, ${node}.form.id, ${node}.defaultValue,
      ${node}.form.reset === HTMLFormElement.prototype.reset, ${node}.select === HTMLTextAreaElement.prototype.select]`),
    [false, 'txt-owner-b', 'Next', true, true]);
    assert.equal((await textModel()).attached, 'txt-notes');
    await evaluate(`${second}.reset()`);
    await check('Next', defaults);
  });

  await runCase('textarea: reset race', async () => {
    const form = txt('races');
    const node = txt('race');
    const snapshot = `[${node}.value, JSON.parse(${txt('model')}.value).textRace, new FormData(${form}).get('race')]`;
    const outcomes = {};
    for (const activation of ['pointer', 'enter', 'method', 'canceled', 'same']) {
      await textAction('restore');
      await evaluate(`${form}.addEventListener('reset', event => {
        window.__resetTrusted = event.isTrusted;
        ${txt(activation === 'same' ? 'restore' : 'revise')}.click();
        if (${activation === 'canceled'}) event.preventDefault();
      }, { once: true })`);
      if (activation === 'method') await evaluate(`${form}.reset()`);
      else if (activation === 'enter') {
        await evaluate(`${txt('reset-race')}.focus()`);
        await key('Enter', 'Enter', 13);
      } else await mouseClick('txt-reset-race');
      await nextTask();
      await nextTask();
      outcomes[activation] = await evaluate(`[window.__resetTrusted, ...${snapshot}]`);
    }
    const revised = [true, 'Revised', 'Revised', 'Revised'];
    assert.deepEqual(outcomes, {
      pointer: revised, enter: revised, method: revised, canceled: revised, same: [true, 'Original', 'Original', 'Original']
    });
    for (const [action, expected] of [['revise', 'Revised'], ['restore', 'Original'], [null, 'Original']]) {
      await textAction('restore');
      assert.deepEqual(await evaluate(snapshot), ['Edited', 'Edited', 'Edited']);
      assert.deepEqual(await evaluate(`${form}.reset(); ${action ? txt(action) + '.click();' : ''} ${snapshot}`),
        ['Original', 'Edited', 'Original']);
      await nextTask();
      await nextTask();
      assert.deepEqual(await evaluate(snapshot), [expected, expected, expected]);
    }
    await textAction('restore');
    await evaluate(`(() => {
      const node = ${node};
      const log = window.__textRace = [];
      node.focus();
      window.addEventListener('reset', event => {
        log.push(['reset', event.target === node.form, event.isTrusted]);
        setTimeout(() => {
          log.push(['checkpoint', ...${snapshot}]);
          setTimeout(() => log.push(['later', ...${snapshot}]), 0);
        }, 0);
      }, { once: true, capture: true });
      node.addEventListener('keydown', () => {
        node.form.reset();
        node.setSelectionRange(8, 8);
        log.push(['returned', node.value]);
      }, { once: true });
      node.addEventListener('input', event => log.push(['edit', event.isTrusted, node.value]), { once: true });
    })()`);
    await key('Backspace', 'Backspace', 8);
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline && !await evaluate("window.__textRace.at(-1)?.[0] === 'later'")) await nextTask();
    assert.deepEqual(await evaluate('window.__textRace'), [
      ['reset', true, true], ['returned', 'Original'], ['edit', true, 'Origina'],
      ['checkpoint', 'Origina', 'Origina', 'Origina'], ['later', 'Origina', 'Origina', 'Origina']
    ]);
  });
  await runCase('textarea: applied parent inputs', async () => {
    const formData = () => evaluate(`[...new FormData(${txt('binding')}).values()]`);
    assert.equal((await textModel()).textBeforeAttach, 'A');
    assert.deepEqual(await formData(), ['A', 'C']);
    await replaceText('corrected', 'B');
    await nextTask();
    const { textCorrected, textDuringInput } = await textModel();
    assert.deepEqual([textDuringInput, textCorrected], ['A', 'C']);
    assert.deepEqual(await formData(), ['A', 'C']);
    await evaluate(`${txt('binding')}.reset()`);
    await nextTask();
    assert.deepEqual(await formData(), ['C', 'C']);
    assert.equal((await textModel()).textBeforeAttach, 'C');
  });
  console.log('Textarea cases passed: ownership, scope, paste, composition order, reset, reset race, applied parent inputs.');

  assert.deepEqual(pageErrors, [], 'unexpected browser runtime or console errors');
  console.log(`Component fixture passed in ${executable}.`);
} finally {
  rejectPending(new Error('Component fixture is shutting down'));
  server?.close();
  if (socket) socket.close();
  killBrowser(chrome);
  rmSync(profile, { recursive: true, force: true });
  rmSync(output, { recursive: true, force: true });
}
