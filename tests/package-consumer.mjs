import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { ensureFreshDist } from './ensure-fresh-dist.mjs';

const root = process.cwd();
ensureFreshDist(root);
const fixture = mkdtempSync(join(tmpdir(), 'svelix-consumer-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const packResult = (output, name) => {
  const parsed = JSON.parse(output);
  const pack = Array.isArray(parsed) ? parsed[0] : parsed[name] ?? Object.values(parsed)[0];
  if (!pack?.filename) throw new Error(`npm pack did not report a filename for ${name}`);
  return pack;
};

const assertPackedMarkdownLinksResolve = (packageRoot, document) => {
  const documentPath = join(packageRoot, document);
  const contents = readFileSync(documentPath, 'utf8');

  for (const match of contents.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const rawTarget = match[1].trim();
    if (/^(?:[a-z][a-z\d+.-]*:|#)/i.test(rawTarget)) continue;

    const target = rawTarget.split(/[?#]/, 1)[0];
    const resolvedTarget = resolve(dirname(documentPath), decodeURI(target));
    const relativeTarget = relative(packageRoot, resolvedTarget);

    assert.ok(
      relativeTarget !== '..'
        && !relativeTarget.startsWith(`..${sep}`)
        && !isAbsolute(relativeTarget),
      `${document} link must stay inside the packed package: ${rawTarget}`
    );
    assert.ok(
      existsSync(resolvedTarget),
      `${document} link target must be present in the packed package: ${target}`
    );
  }
};

const EXPECTED_PACKAGE_FILES = [
  'CHANGELOG.md',
  'LICENSE',
  'README.md',
  'dist/Button.svelte',
  'dist/Button.svelte.d.ts',
  'dist/Checkbox.svelte',
  'dist/Checkbox.svelte.d.ts',
  'dist/Dialog.svelte',
  'dist/Dialog.svelte.d.ts',
  'dist/Disclosure.svelte',
  'dist/Disclosure.svelte.d.ts',
  'dist/Input.svelte',
  'dist/Input.svelte.d.ts',
  'dist/Label.svelte',
  'dist/Label.svelte.d.ts',
  'dist/Popover.svelte',
  'dist/Popover.svelte.d.ts',
  'dist/Radio.svelte',
  'dist/Radio.svelte.d.ts',
  'dist/RadioGroup.svelte',
  'dist/RadioGroup.svelte.d.ts',
  'dist/Select.svelte',
  'dist/Select.svelte.d.ts',
  'dist/Separator.svelte',
  'dist/Separator.svelte.d.ts',
  'dist/Textarea.svelte',
  'dist/Textarea.svelte.d.ts',
  'dist/index.d.ts',
  'dist/index.js',
  'dist/radio-group-context.d.ts',
  'dist/radio-group-context.js',
  'dist/styles.css',
  'package.json'
];

try {
  const suppliedTarball = process.env.SVELIX_PACKAGE_TARBALL;
  const suppliedMetadata = process.env.SVELIX_PACKAGE_METADATA;
  if (Boolean(suppliedTarball) !== Boolean(suppliedMetadata)) {
    throw new Error('SVELIX_PACKAGE_TARBALL and SVELIX_PACKAGE_METADATA must be provided together');
  }
  const pack = suppliedTarball
    ? packResult(readFileSync(resolve(suppliedMetadata), 'utf8'), '@saku0512/svlix')
    : packResult(execFileSync(npm, ['pack', '--json', '--pack-destination', fixture], {
      cwd: root, encoding: 'utf8', shell: process.platform === 'win32'
    }), '@saku0512/svlix');
  if (suppliedTarball) {
    const tarballPath = resolve(suppliedTarball);
    assert.equal(basename(tarballPath), pack.filename, 'supplied tarball must match npm pack metadata');
    copyFileSync(tarballPath, join(fixture, pack.filename));
  }
  assert.equal(pack.name, '@saku0512/svlix');
  assert.equal(pack.version, '0.2.0');
  assert.deepEqual(
    pack.files.map((file) => file.path).sort(),
    [...EXPECTED_PACKAGE_FILES].sort(),
    'packed files must match the reviewed release allowlist'
  );
  // Verify the advertised peer floor, not only the locked development release.
  const sveltePack = packResult(execFileSync(npm, [
    'pack', 'svelte@5.59.0', '--json', '--pack-destination', fixture
  ], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' }), 'svelte');
  writeFileSync(join(fixture, 'package.json'), JSON.stringify({
    name: 'svelix-consumer-fixture', version: '0.0.0', private: true, type: 'module',
    dependencies: {
      '@saku0512/svlix': `file:${pack.filename}`,
      svelte: `file:${sveltePack.filename}`
    }
  }));
  execFileSync(npm, ['install', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: fixture, stdio: 'inherit', shell: process.platform === 'win32'
  });
  const installedSvelte = JSON.parse(readFileSync(join(fixture, 'node_modules/svelte/package.json'), 'utf8'));
  if (installedSvelte.version !== '5.59.0') {
    throw new Error(`Expected consumer Svelte 5.59.0, got ${installedSvelte.version}`);
  }
  const installedPackageRoot = join(fixture, 'node_modules/@saku0512/svlix');
  const installedSvelix = JSON.parse(readFileSync(join(installedPackageRoot, 'package.json'), 'utf8'));
  assert.equal(installedSvelix.name, '@saku0512/svlix');
  assert.equal(installedSvelix.version, '0.2.0');
  assert.equal(installedSvelix.description, 'A small, composable, native-first UI component library for Svelte 5.');
  assert.equal(installedSvelix.author, 'Saku0512');
  assert.equal(installedSvelix.license, 'MIT');
  assert.equal(installedSvelix.repository?.url, 'git+https://github.com/Saku0512/Svelix.git');
  assert.equal(installedSvelix.bugs?.url, 'https://github.com/Saku0512/Svelix/issues');
  assert.equal(installedSvelix.homepage, 'https://github.com/Saku0512/Svelix#readme');
  assert.equal(installedSvelix.publishConfig?.access, 'public');
  assert.equal(installedSvelix.publishConfig?.registry, 'https://registry.npmjs.org/');
  assert.deepEqual(installedSvelix.files, ['dist', 'README.md', 'LICENSE', 'CHANGELOG.md']);
  assert.equal(installedSvelix.svelte, './dist/index.js');
  assert.equal(installedSvelix.types, './dist/index.d.ts');
  assert.deepEqual(Object.keys(installedSvelix.exports).sort(), ['.', './styles.css']);
  assert.equal(installedSvelix.peerDependencies?.svelte, '^5.59.0');
  assertPackedMarkdownLinksResolve(installedPackageRoot, 'README.md');
  assertPackedMarkdownLinksResolve(installedPackageRoot, 'CHANGELOG.md');
  writeFileSync(join(fixture, 'consumer.ts'), `import type { ComponentProps, Snippet } from 'svelte';
import { createAttachmentKey, type Attachment } from 'svelte/attachments';
import type { HTMLAttributes, HTMLDetailsAttributes, HTMLDialogAttributes, HTMLSelectAttributes, HTMLTextareaAttributes } from 'svelte/elements';
import { Button, Checkbox, Dialog, Disclosure, Input, Label, Popover, Radio, RadioGroup, Select, Separator, Textarea } from '@saku0512/svlix';

const button: ComponentProps<typeof Button> = {
  variant: 'outline',
  type: 'submit',
  formaction: '/save',
  onclick: (event) => event.currentTarget.form?.checkValidity()
};
const dialogInvokers: ComponentProps<typeof Button>[] = [
  { type: 'button', command: 'show-modal', commandfor: 'dlg-confirm' },
  { type: 'button', command: 'close', commandfor: 'dlg-confirm' },
  { type: 'button', command: 'request-close', commandfor: 'dlg-confirm' }
];
const popoverInvokers: ComponentProps<typeof Button>[] = [
  { type: 'button', popovertarget: 'menu', popovertargetaction: 'toggle' },
  { type: 'button', popovertarget: 'menu', popovertargetaction: 'show' },
  { type: 'button', popovertarget: 'menu', popovertargetaction: 'hide' }
];
// @ts-expect-error commandfor refers to an element ID
const invalidCommandTarget: ComponentProps<typeof Button> = { commandfor: 123 };
// @ts-expect-error popovertarget refers to an element ID
const invalidPopoverTarget: ComponentProps<typeof Button> = { popovertarget: 123 };
// @ts-expect-error popovertargetaction is limited to toggle, show and hide
const invalidPopoverAction: ComponentProps<typeof Button> = { popovertargetaction: 'open' };
declare const dialogChildren: Snippet;
const capture: Attachment<HTMLDialogElement> = (node) => {
  node.returnValue = '';
  return () => { node.returnValue = ''; };
};
const onDialogEvent: NonNullable<HTMLDialogAttributes['onclose']> = (event) => {
  const native: Event = event;
  const dialog: HTMLDialogElement = event.currentTarget;
  void [native, dialog.returnValue];
};
const onDialogToggle: NonNullable<HTMLDialogAttributes['ontoggle']> = (event) => {
  const native: ToggleEvent = event;
  const dialog: HTMLDialogElement = event.currentTarget;
  void [native.newState, dialog.returnValue];
};
const dialog: ComponentProps<typeof Dialog>[] = [
  { 'aria-label': 'Inspector', open: null, closedby: 'any', [createAttachmentKey()]: capture },
  { 'aria-labelledby': 'title', open: true, closedby: 'closerequest', children: dialogChildren },
  { open: false, closedby: 'none', oncancel: onDialogEvent, onclose: onDialogEvent,
    onbeforetoggle: onDialogToggle, ontoggle: onDialogToggle },
  { closedby: null }
];
// @ts-expect-error tabindex is invalid on dialog
const invalidDialogTabindex: ComponentProps<typeof Dialog> = { tabindex: 0 };
// @ts-expect-error Dialog excludes the competing popover mode
const invalidDialogPopover: ComponentProps<typeof Dialog> = { popover: 'auto' };
// @ts-expect-error native modality supplies this state
const invalidDialogAriaModal: ComponentProps<typeof Dialog> = { 'aria-modal': 'true' };
// @ts-expect-error use an attachment to obtain the element
const invalidDialogRef: ComponentProps<typeof Dialog> = { ref: () => {} };
// @ts-expect-error closedby is limited to the native keywords
const invalidDialogClosedBy: ComponentProps<typeof Dialog> = { closedby: 'escape' };
// @ts-expect-error legacy event directive keys are excluded
const invalidDialogLegacyClose: ComponentProps<typeof Dialog> = { 'on:close': onDialogEvent };
// @ts-expect-error native dialog state cannot be bound through the component
const invalidDialogBinding: ComponentProps<typeof Dialog> = { 'bind:open': true };
// @ts-expect-error the callback receives a native dialog target
const invalidDialogEventTarget: ComponentProps<typeof Dialog> = { onclose: (event: Event & { currentTarget: HTMLInputElement }) => {} };
const captureInput: Attachment<HTMLInputElement> = (node) => { node.select(); };
// @ts-expect-error forwarded attachments receive a native dialog
const invalidDialogAttachment: ComponentProps<typeof Dialog> = { [createAttachmentKey()]: captureInput };

declare const helpText: Snippet;
const capturePopover: Attachment<HTMLDivElement> = (node) => {
  node.showPopover();
  return () => { delete node.dataset.fixture; };
};
const onPopoverToggle: NonNullable<HTMLAttributes<HTMLDivElement>['onbeforetoggle']> = (event) => {
  const native: ToggleEvent = event;
  const div: HTMLDivElement = event.currentTarget;
  void [native.oldState, native.newState, native.source, div];
};
const popover: ComponentProps<typeof Popover>[] = [
  {}, { popover: undefined }, { popover: 'manual', tabindex: 0 },
  { popover: 'auto', id: 'help', class: 'help', style: '--custom: 1', children: helpText,
    'aria-describedby': 'description', [createAttachmentKey()]: capturePopover,
    onbeforetoggle: onPopoverToggle, ontoggle: onPopoverToggle,
    onfocus: (event: FocusEvent & { currentTarget: HTMLDivElement }) => event.currentTarget.focus(),
    onkeydown: (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => event.currentTarget.matches(':popover-open') }
];
// @ts-expect-error the supported mode must be explicit
const invalidEmptyPopover: ComponentProps<typeof Popover> = { popover: '' };
// @ts-expect-error null is outside the supported modes
const invalidNullPopover: ComponentProps<typeof Popover> = { popover: null };
// @ts-expect-error boolean modes are excluded
const invalidBooleanPopover: ComponentProps<typeof Popover> = { popover: true };
// @ts-expect-error hint is outside the supported modes
const invalidHintPopover: ComponentProps<typeof Popover> = { popover: 'hint' };
// @ts-expect-error visibility belongs to the browser
const invalidOpenPopover: ComponentProps<typeof Popover> = { open: true };
// @ts-expect-error use an attachment to obtain the element
const invalidPopoverRef: ComponentProps<typeof Popover> = { ref: () => {} };
// @ts-expect-error legacy event directive keys are excluded
const invalidPopoverLegacyEvent: ComponentProps<typeof Popover> = { 'on:toggle': onPopoverToggle };
// @ts-expect-error native visibility cannot be bound through the component
const invalidPopoverBinding: ComponentProps<typeof Popover> = { 'bind:open': true };
// @ts-expect-error forwarded callbacks receive the div
const invalidPopoverEventTarget: ComponentProps<typeof Popover> = { ontoggle: (event: ToggleEvent & { currentTarget: HTMLInputElement }) => {} };
// @ts-expect-error forwarded attachments receive the div
const invalidPopoverAttachment: ComponentProps<typeof Popover> = { [createAttachmentKey()]: captureInput };

type SelectProps = ComponentProps<typeof Select>;
const selectHandler: NonNullable<HTMLSelectAttributes['onchange']> = (event) => {
  const node: HTMLSelectElement = event.currentTarget;
  node.selectedOptions.item(0);
};
const captureSelect: Attachment<HTMLSelectElement> = (node) => { node.selectedOptions.item(0); };
const selects: SelectProps[] = [
  {}, { value: 'pro', defaultValue: '', children: helpText, onchange: selectHandler,
    oninput: selectHandler, oninvalid: selectHandler, [createAttachmentKey()]: captureSelect },
  { multiple: null, size: 2, value: null, defaultValue: null },
  { multiple: false, size: 1.5, value: 'basic' },
  { multiple: true, value: ['basic'], defaultValue: [] }
];
declare const ambiguous: boolean;
// @ts-expect-error null requires numeric size
const missingSelectSize: SelectProps = { value: null };
// @ts-expect-error nullable defaults require numeric size
const nullSelectSize: SelectProps = { size: null, defaultValue: null };
// @ts-expect-error arrays require multiple
const arraySingle: SelectProps = { value: ['pro'] };
// @ts-expect-error multiple requires arrays
const scalarMultiple: SelectProps = { multiple: true, value: 'pro' };
// @ts-expect-error multiple values must all be strings
const mixedSelect: SelectProps = { multiple: true, value: ['pro', 1] };
// @ts-expect-error numeric values are unsupported
const numberSelect: SelectProps = { value: 1 };
// @ts-expect-error object values are unsupported
const objectSelect: SelectProps = { value: {} };
// @ts-expect-error single default must be a string
const arrayDefault: SelectProps = { defaultValue: [] };
// @ts-expect-error multiple default must be an array
const stringDefault: SelectProps = { multiple: true, defaultValue: 'pro' };
// @ts-expect-error unknown selection mode
const unknownMode: SelectProps = { multiple: ambiguous, value: 'pro' };
// @ts-expect-error select lacks a readonly attribute
const readonlySelect: SelectProps = { readonly: true };
// @ts-expect-error exact spelling
const lowerSelect: SelectProps = { defaultvalue: 'pro' };
// @ts-expect-error default is not bindable
const boundDefault: SelectProps = { 'bind:defaultValue': 'pro' };
// @ts-expect-error callback props only
const legacySelect: SelectProps = { 'on:change': selectHandler };
// @ts-expect-error wrong event target
const wrongSelectTarget: SelectProps = { onchange: (event: Event & { currentTarget: HTMLInputElement }) => {} };
// @ts-expect-error wrong attachment
const wrongSelectAttachment: SelectProps = { [createAttachmentKey()]: captureInput };

type TextareaProps = ComponentProps<typeof Textarea>;
const captureTextarea: Attachment<HTMLTextAreaElement> = node => { node.select(); };
const textHandler: NonNullable<HTMLTextareaAttributes['oninput']> = event => {
  const node: HTMLTextAreaElement = event.currentTarget;
  node.setSelectionRange(0, node.textLength);
};
const composition = (event: CompositionEvent & { currentTarget: HTMLTextAreaElement }) => event.data;
const editors: TextareaProps[] = [{}, { defaultValue: '' }, {
  value: 'draft', defaultValue: 'original', form: 'entry', rows: 5, cols: 30, wrap: 'soft',
  minlength: 2, maxlength: 200, required: true, readonly: false, dirname: 'direction',
  onbeforeinput: (event: InputEvent & { currentTarget: HTMLTextAreaElement }) => event.inputType,
  oninput: textHandler, onchange: textHandler, oninvalid: textHandler,
  oncompositionstart: composition, oncompositionupdate: composition, oncompositionend: composition,
  [createAttachmentKey()]: captureTextarea
}];
// @ts-expect-error text values must be strings
const numericText: TextareaProps = { value: 1 };
// @ts-expect-error arrays are not text
const arrayText: TextareaProps = { value: ['one'] };
// @ts-expect-error null is not empty text
const nullText: TextareaProps = { value: null };
// @ts-expect-error objects are not text
const objectText: TextareaProps = { value: {} };
// @ts-expect-error reset defaults must be strings
const numericTextDefault: TextareaProps = { defaultValue: 1 };
// @ts-expect-error arrays are not defaults
const arrayTextDefault: TextareaProps = { defaultValue: ['one'] };
// @ts-expect-error null is not a text baseline
const nullTextDefault: TextareaProps = { defaultValue: null };
// @ts-expect-error objects are not text defaults
const objectTextDefault: TextareaProps = { defaultValue: {} };
// @ts-expect-error exact spelling
const lowerText: TextareaProps = { defaultvalue: 'bad' };
declare const textChildren: Snippet;
// @ts-expect-error use plain text props
const childText: TextareaProps = { children: textChildren };
// @ts-expect-error default is not bindable
const boundTextDefault: TextareaProps = { 'bind:defaultValue': '' };
// @ts-expect-error callback props only
const legacyText: TextareaProps = { 'on:input': textHandler };
// @ts-expect-error wrong event target
const wrongTextTarget: TextareaProps = { oninput: (event: Event & { currentTarget: HTMLInputElement }) => {} };
// @ts-expect-error wrong attachment
const wrongTextAttachment: TextareaProps = { [createAttachmentKey()]: captureInput };

declare const disclosureSummary: Snippet;
declare const summaryWithArgument: Snippet<[string]>;
const captureDisclosure: Attachment<HTMLDetailsElement> = (node) => {
  node.dataset.fixture = String(node.open);
  return () => { delete node.dataset.fixture; };
};
const onDisclosureToggle: NonNullable<HTMLDetailsAttributes['ontoggle']> = (event) => {
  const native: ToggleEvent = event;
  const details: HTMLDetailsElement = event.currentTarget;
  void [native.oldState, native.newState, details.open];
};
const disclosures: ComponentProps<typeof Disclosure>[] = [
  { summary: 'Answer', open: undefined, name: null },
  { summary: disclosureSummary, name: ' ', open: false, children: helpText, id: 'answer',
    class: 'answer', style: '--custom: 1', 'aria-describedby': 'description',
    [createAttachmentKey()]: captureDisclosure, ontoggle: onDisclosureToggle }
];
// @ts-expect-error summary is required
const missingSummary: ComponentProps<typeof Disclosure> = {};
// @ts-expect-error numeric summaries are unsupported
const numericSummary: ComponentProps<typeof Disclosure> = { summary: 1 };
// @ts-expect-error the summary snippet receives no arguments
const invalidSummarySnippet: ComponentProps<typeof Disclosure> = { summary: summaryWithArgument };
// @ts-expect-error open is a boolean when supplied
const nullDisclosureOpen: ComponentProps<typeof Disclosure> = { summary: 'Answer', open: null };
// @ts-expect-error open does not accept strings
const stringDisclosureOpen: ComponentProps<typeof Disclosure> = { summary: 'Answer', open: 'true' };
// @ts-expect-error details does not have disabled behavior
const disabledDisclosure: ComponentProps<typeof Disclosure> = { summary: 'Answer', disabled: true };
// @ts-expect-error open is the only state prop
const defaultDisclosureOpen: ComponentProps<typeof Disclosure> = { summary: 'Answer', defaultOpen: true };
// @ts-expect-error name cannot be bound
const invalidDisclosureBinding: ComponentProps<typeof Disclosure> = { summary: 'Answer', 'bind:name': 'faq' };
// @ts-expect-error legacy event directive keys are excluded
const invalidDisclosureLegacyEvent: ComponentProps<typeof Disclosure> = { summary: 'Answer', 'on:toggle': onDisclosureToggle };
// @ts-expect-error toggle callbacks receive details
const invalidDisclosureTarget: ComponentProps<typeof Disclosure> = { summary: 'Answer', ontoggle: (event: ToggleEvent & { currentTarget: HTMLInputElement }) => {} };
// @ts-expect-error attachments receive details
const invalidDisclosureAttachment: ComponentProps<typeof Disclosure> = { summary: 'Answer', [createAttachmentKey()]: captureInput };

const input: ComponentProps<typeof Input> = {
  type: 'email',
  autocomplete: 'email',
  readonly: true,
  'aria-invalid': true,
  oninput: (event) => event.currentTarget.checkValidity()
};
const checkbox: ComponentProps<typeof Input> = {
  type: 'checkbox',
  checked: true,
  value: 'yes'
};
const radio: ComponentProps<typeof Input> = {
  type: 'radio',
  value: 'm',
  group: 'm'
};
const unboundRadio: ComponentProps<typeof Input> = {
  type: 'radio',
  name: 'plain',
  value: 'b',
  checked: true
};
const checkboxGroup: ComponentProps<typeof Input> = {
  type: 'checkbox',
  value: 'rice',
  group: ['rice']
};
const file: ComponentProps<typeof Input> = {
  type: 'file',
  files: undefined
};
const svelixCheckbox: ComponentProps<typeof Checkbox> = {
  name: 'terms',
  value: 'yes',
  checked: false,
  indeterminate: true,
  defaultChecked: false,
  onchange: (event) => event.currentTarget.checked
};
const svelixRadioGroup: ComponentProps<typeof RadioGroup> = {
  legend: 'Billing plan',
  name: 'plan',
  value: 'pro',
  disabled: false
};
const svelixEmptyRadioGroup: ComponentProps<typeof RadioGroup> = {
  legend: 'Optional plan',
  name: 'optional-plan',
  value: null
};
const svelixRadio: ComponentProps<typeof Radio> = {
  value: 'pro',
  disabled: false,
  onchange: (event) => event.currentTarget.value
};
const svelixLabel: ComponentProps<typeof Label> = {
  for: 'email',
  form: 'account-form',
  onclick: (event) => event.currentTarget.htmlFor
};
const svelixSeparator: ComponentProps<typeof Separator> = {
  id: 'main-divider',
  orientation: 'vertical',
  'aria-label': 'Divider'
};
const svelixDecorativeSeparator: ComponentProps<typeof Separator> = {
  orientation: 'vertical',
  decorative: true
};
const dynamicDecorativeFlag: boolean = false;
const svelixDynamicDecorativeSeparator: ComponentProps<typeof Separator> = {
  decorative: dynamicDecorativeFlag
};
// @ts-expect-error variants are intentionally limited
const invalidButton: ComponentProps<typeof Button> = { variant: 'danger' };
// @ts-expect-error native input elements cannot have children
const invalidInput: ComponentProps<typeof Input> = { children: () => {} };
// @ts-expect-error Checkbox fixes input type to checkbox
const invalidCheckboxType: ComponentProps<typeof Checkbox> = { type: 'text' };
// @ts-expect-error Checkbox cannot accept children
const invalidCheckboxChildren: ComponentProps<typeof Checkbox> = { children: () => {} };
// @ts-expect-error Radio fixes input type to radio
const invalidRadioType: ComponentProps<typeof Radio> = { type: 'checkbox' };
// @ts-expect-error Radio cannot accept children
const invalidRadioChildren: ComponentProps<typeof Radio> = { children: () => {} };
// @ts-expect-error RadioGroup value must be string | null | undefined
const invalidRadioGroupValue: ComponentProps<typeof RadioGroup> = { value: 123 };
// @ts-expect-error Separator orientation is limited to horizontal | vertical
const invalidSeparatorOrientation: ComponentProps<typeof Separator> = { orientation: 'diagonal' };
// @ts-expect-error Separator renders a void <hr> and cannot accept children
const invalidSeparatorChildren: ComponentProps<typeof Separator> = { children: () => {} };
// @ts-expect-error decorative Separator must remain non-focusable
const invalidDecorativeTabindex: ComponentProps<typeof Separator> = { decorative: true, tabindex: 0 };
// @ts-expect-error static Separator reserves tabindex
const invalidSemanticTabindex: ComponentProps<typeof Separator> = { tabindex: 0 };
// @ts-expect-error Separator owns aria-hidden through the decorative prop
const invalidSeparatorAriaHidden: ComponentProps<typeof Separator> = { 'aria-hidden': 'true' };
// @ts-expect-error Separator owns aria-orientation through the orientation prop
const invalidSeparatorAriaOrientation: ComponentProps<typeof Separator> = { 'aria-orientation': 'vertical' };
// @ts-expect-error Separator owns role semantics through <hr> and decorative
const invalidSeparatorRole: ComponentProps<typeof Separator> = { role: 'presentation' };
void [
  button,
  dialogInvokers,
  popoverInvokers,
  invalidCommandTarget,
  invalidPopoverTarget,
  invalidPopoverAction,
  dialog,
  invalidDialogTabindex,
  invalidDialogPopover,
  invalidDialogAriaModal,
  invalidDialogRef,
  invalidDialogClosedBy,
  invalidDialogLegacyClose,
  invalidDialogBinding,
  invalidDialogEventTarget,
  invalidDialogAttachment,
  popover,
  invalidEmptyPopover,
  invalidNullPopover,
  invalidBooleanPopover,
  invalidHintPopover,
  invalidOpenPopover,
  invalidPopoverRef,
  invalidPopoverLegacyEvent,
  invalidPopoverBinding,
  invalidPopoverEventTarget,
  invalidPopoverAttachment,
  disclosures,
  missingSummary,
  numericSummary,
  invalidSummarySnippet,
  nullDisclosureOpen,
  stringDisclosureOpen,
  disabledDisclosure,
  defaultDisclosureOpen,
  invalidDisclosureBinding,
  invalidDisclosureLegacyEvent,
  invalidDisclosureTarget,
  invalidDisclosureAttachment,
  input,
  checkbox,
  radio,
  unboundRadio,
  checkboxGroup,
  file,
  svelixCheckbox,
  svelixRadioGroup,
  svelixEmptyRadioGroup,
  svelixRadio,
  svelixLabel,
  svelixSeparator,
  svelixDecorativeSeparator,
  svelixDynamicDecorativeSeparator,
  invalidButton,
  invalidInput,
  invalidCheckboxType,
  invalidCheckboxChildren,
  invalidRadioType,
  invalidRadioChildren,
  invalidRadioGroupValue,
  invalidSeparatorOrientation,
  invalidSeparatorChildren,
  invalidDecorativeTabindex,
  invalidSemanticTabindex,
  invalidSeparatorAriaHidden,
  invalidSeparatorAriaOrientation,
  invalidSeparatorRole
];
`);
  writeFileSync(join(fixture, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { module: 'esnext', moduleResolution: 'bundler', strict: true, noEmit: true, skipLibCheck: true },
    include: ['*.ts', '*.svelte']
  }));
  writeFileSync(join(fixture, 'styles.d.ts'), "declare module '@saku0512/svlix/styles.css';\n");

  const docs = readFileSync(join(root, 'docs/components.md'), 'utf8')
    .replaceAll('\r\n', '\n')
    .split(/^## /m);
  const documentedComponents = [['Dialog', 2], ['Popover', 2], ['Disclosure', 2], ['Select', 3], ['Textarea', 1]];
  const exampleNames = [];
  for (const [name, count] of documentedComponents) {
    const section = docs.find((section) => section.startsWith(name + '\n'));
    assert.ok(section, `Missing documentation section for ${name}`);
    const examples = [...section.matchAll(/^```svelte\n([\s\S]*?)^```[ \t]*$/gm)];
    assert.equal(examples.length, count, `${name} must have ${count} standalone Svelte examples`);
    for (const [index, [, source]] of examples.entries()) {
      const file = name + 'Example' + (index + 1);
      exampleNames.push(file);
      writeFileSync(join(fixture, file + '.svelte'), source);
    }
  }
  const exampleImports = exampleNames.map((name) => `  import ${name} from './${name}.svelte';`).join('\n');
  const exampleMarkup = exampleNames.map((name) => `<${name} />`).join('\n');
  writeFileSync(join(fixture, 'index.html'), '<div id="app"></div><script type="module" src="/main.js"></script>');
  writeFileSync(join(fixture, 'main.js'), "import '@saku0512/svlix';\nimport '@saku0512/svlix/styles.css';\nimport App from './App.svelte';\nimport { mount } from 'svelte';\nmount(App, { target: document.getElementById('app') });\n");
  writeFileSync(join(fixture, 'App.svelte'), `<script lang="ts">
  import { Button, Checkbox, Dialog, Disclosure, Input, Label, Popover, Radio, RadioGroup, Select, Separator, Textarea } from '@saku0512/svlix';
  import type { Attachment } from 'svelte/attachments';
${exampleImports}
  const captureDialog: Attachment<HTMLDialogElement> = (node) => {
    node.dataset.fixture = 'attached';
    return () => { delete node.dataset.fixture; };
  };
  const capturePopover: Attachment<HTMLDivElement> = (node) => {
    node.dataset.fixture = 'attached';
    return () => { delete node.dataset.fixture; };
  };
  const captureDisclosure: Attachment<HTMLDetailsElement> = (node) => {
    node.dataset.fixture = String(node.open);
    return () => { delete node.dataset.fixture; };
  };
  let selectedPlan = $state('pro');
  let selectedList = $state<string | null>(null);
  let selectedMany = $state<string[]>([]);
  const captureSelect: Attachment<HTMLSelectElement> = (node) => { node.selectedOptions.item(0); };
  const captureTextarea: Attachment<HTMLTextAreaElement> = (node) => { node.select(); };
  let notes = $state('Draft');
  let email = $state('');
  let size = $state('m');
  let toppings = $state<string[]>([]);
  let terms = $state(false);
  let mixed = $state(true);
  let plan = $state<string | null>(null);
  let expanded = $state(false);
</script>

<form id="account-form">
  <Label for="email">Email</Label>
  <Input id="email" name="email" type="email" autocomplete="email" bind:value={email} required />
  <Separator />
  <Input type="radio" name="size" value="s" bind:group={size} />
  <Input type="radio" name="size" value="m" bind:group={size} />
  <Input type="checkbox" value="rice" bind:group={toppings} />
  <Input type="radio" name="plain" value="b" checked />
  <Label><Checkbox name="terms" value="yes" bind:checked={terms} bind:indeterminate={mixed} /> Terms</Label>
  <Label><Checkbox name="updates" defaultChecked /> Updates</Label>
  <RadioGroup legend="Plan" name="plan" bind:value={plan}>
    <Label><Radio value="basic" /> Basic</Label>
    <Label><Radio value="pro" disabled /> Pro</Label>
  </RadioGroup>
  <RadioGroup name="delivery">
    {#snippet legend()}Delivery{/snippet}
    <Label><Radio value="standard" defaultChecked /> Standard</Label>
  </RadioGroup>
  <Separator orientation="vertical" decorative />
  <Button variant="outline">Submit</Button>
  <Button type="button" disabled>Disabled</Button>
  <Button type="button" variant="secondary" command="show-modal" commandfor="dlg-confirm">Review</Button>
  <Button type="button" variant="ghost" command="request-close" commandfor="dlg-confirm">Request close</Button>
  <Button type="button" command="close" commandfor="dlg-confirm">Close</Button>
  <Button type="button" popovertarget="menu" popovertargetaction="toggle">Toggle</Button>
  <Button type="button" popovertarget="menu" popovertargetaction="show">Show</Button>
  <Button type="button" popovertarget="menu" popovertargetaction="hide">Hide</Button>
</form>
<Dialog
  id="dlg-confirm"
  aria-label="Confirmation"
  closedby="closerequest"
  open={null}
  oncancel={(event) => { if (event.currentTarget.returnValue) event.preventDefault(); }}
  onclose={(event) => { event.currentTarget.dataset.result = event.currentTarget.returnValue; }}
  onbeforetoggle={(event) => { event.currentTarget.dataset.next = event.newState; }}
  ontoggle={(event) => { event.currentTarget.dataset.previous = event.oldState; }}
  {@attach captureDialog}
>Confirmation</Dialog>
<Popover id="menu" popover="auto" onbeforetoggle={(event) => { event.currentTarget.dataset.next = event.newState; }}>
  Contextual help
</Popover>
<Popover
  id="panel"
  popover="manual"
  tabindex={0}
  onfocus={(event) => { event.currentTarget.dataset.focused = 'true'; }}
  onkeydown={(event) => { event.currentTarget.dataset.key = event.key; }}
  ontoggle={(event) => { event.currentTarget.dataset.previous = event.oldState; }}
  {@attach capturePopover}
>Account summary</Popover>
<Disclosure summary="Billing answers" name="faq" bind:open={expanded}
  ontoggle={(event) => { event.currentTarget.dataset.open = String(event.currentTarget.open); }}
  {@attach captureDisclosure}
>Find your invoices in account settings.</Disclosure>
<Disclosure name="faq">
  {#snippet summary()}Payment answers{/snippet}
</Disclosure>
<Select bind:value={selectedPlan} defaultValue="pro" {@attach captureSelect}
  onchange={(event) => event.currentTarget.selectedOptions.item(0)}><option value="pro">Pro</option></Select>
<Select size={2} bind:value={selectedList} defaultValue={null} />
<Select multiple bind:value={selectedMany} defaultValue={[]} />
<Textarea bind:value={notes} defaultValue="" {@attach captureTextarea}
  oninput={(event) => event.currentTarget.textLength} onbeforeinput={(event) => event.inputType}
  oncompositionend={(event) => event.currentTarget.value + event.data} />
${exampleMarkup}
`);
  execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'), '-p', fixture], { stdio: 'inherit' });
  const checkArgs = [
    join(root, 'node_modules/svelte-check/bin/svelte-check'),
    '--workspace', '.', '--tsconfig', './tsconfig.json', '--output', 'machine'
  ];
  execFileSync(process.execPath, checkArgs, { cwd: fixture, stdio: 'inherit' });
  const negativeFixtures = [{
    name: 'InvalidDialog.svelte',
    source: `<script lang="ts">
  import { Dialog } from '@saku0512/svlix';
  let flag = $state(false);
</script>

<Dialog aria-label="Invalid binding" bind:open={flag} /> <!-- expected-error -->
`,
    messages: [/Cannot bind to non-bindable property|bindable|Property 'open' does not exist/]
  }, {
    name: 'InvalidPopover.svelte',
    source: `<script lang="ts">
  import { Popover } from '@saku0512/svlix';
  let flag = $state(false);
</script>

<Popover bind:open={flag} /> <!-- expected-error -->
`,
    messages: [/'open' does not exist in type/, /non-bindable inside the component/]
  }, {
    name: 'InvalidDisclosure.svelte',
    source: `<script lang="ts">
  import { Disclosure } from '@saku0512/svlix';
  let group = $state('faq');
</script>

<Disclosure summary="Invalid name binding" bind:name={group} /> <!-- expected-error -->
`,
    messages: [/non-bindable inside the component/]
  }, {
    name: 'InvalidSingle.svelte',
    source: `<script lang="ts">
  import { Select } from '@saku0512/svlix';
  let value = $state(['pro']);
</script>
<Select bind:value /> <!-- expected-error -->
`,
    messages: [/not assignable/]
  }, {
    name: 'InvalidMultiple.svelte',
    source: `<script lang="ts">
  import { Select } from '@saku0512/svlix';
  let value = $state('pro');
</script>
<Select multiple bind:value /> <!-- expected-error -->
`,
    messages: [/not assignable/]
  }, {
    name: 'InvalidSelectDefault.svelte',
    source: `<script lang="ts">
  import { Select } from '@saku0512/svlix';
  let value = $state('pro');
</script>
<Select bind:defaultValue={value} /> <!-- expected-error -->
`,
    messages: [/non-bindable inside the component/]
  }, {
    name: 'InvalidTextarea.svelte',
    source: `<script lang="ts">
  import { Textarea } from '@saku0512/svlix';
  let value = $state(1);
</script>
<Textarea bind:value /> <!-- expected-error -->
`,
    messages: [/not assignable/]
  }, {
    name: 'InvalidTextareaDefault.svelte',
    source: `<script lang="ts">
  import { Textarea } from '@saku0512/svlix';
  let value = $state('Draft');
</script>
<Textarea bind:defaultValue={value} /> <!-- expected-error -->
`,
    messages: [/non-bindable inside the component/]
  }];
  for (const { name, source, messages } of negativeFixtures) {
    const line = source.split('\n').findIndex((text) => text.includes('<!-- expected-error -->')) + 1;
    const file = join(fixture, name);
    writeFileSync(file, source);
    try {
      const result = spawnSync(process.execPath, checkArgs, { cwd: fixture, encoding: 'utf8' });
      assert.ifError(result.error);
      const output = result.stdout + result.stderr;
      const diagnostics = output.split('\n').filter((text) => /\b(?:ERROR|WARNING) "/.test(text));
      assert.equal(result.status, 1, output);
      assert.equal(diagnostics.length, messages.length, output);
      assert.ok(diagnostics.every((diagnostic) => diagnostic.includes(`ERROR "${name}" ${line}:`)), output);
      for (const message of messages) assert.ok(diagnostics.some((diagnostic) => message.test(diagnostic)), output);
      console.log(`Rejected invalid binding at ${name}:${line}.`);
    } finally {
      rmSync(file, { force: true });
    }
  }
  await build({ root: fixture, configFile: false, plugins: [svelte()], build: { outDir: resolve(fixture, 'output') } });
  console.log(`External Svelte ${installedSvelte.version} consumer build passed.`);
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
