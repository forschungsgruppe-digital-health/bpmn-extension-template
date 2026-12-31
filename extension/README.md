# The extension

Your code goes here. `model/` and `src/` are published in the main package, the
lint plugin in a package of its own; the tests and this page are not published.
[Concepts](../docs/concepts.md) explains the ideas behind it.

The tests in `tools/test/`, in the lint plugin and in `test/` use the sample: its
types, properties, rules and examples, and the `/1.0` of its namespace. If you
remove or rename one of them, `npm run validate` fails until you adapt these
tests, and `src/MyExtPropertiesProvider.js` with them. The checks also expect the
lint plugin and the examples. Only the properties panel can go:
[Leave out the properties panel](../docs/using-the-template.md#leave-out-the-properties-panel).

- `model/`: the [descriptor](#descriptor-conventions), a JSON file that defines
  your data, and the XSD generated from it. Only this part is required.
- `lint/bpmnlint-plugin-myext/`: [rules](#lint-rules) for your data, published as
  a package of its own.
- `src/`: [modules for the editor](#editor-modules). They change how people see
  and edit the data, not whether it is valid.
- `test/`: the [test of the properties panel](../docs/validation.md#panel-test)
  in a real modeler.

## Descriptor conventions

[`model/myExtension.json`](model/myExtension.json) defines this data:

```xml
<myext:annotation category="quality" reviewed="true">
  <myext:note author="example">Looks good.</myext:note>
</myext:annotation>
```

| You want | Write |
|----------|-------|
| an element inside `extensionElements` | a type with `"superClass": ["Element"]` |
| an XML attribute | a property with `"isAttr": true` |
| the text of an element | a property with `"isBody": true` |
| child elements, any number of them | a property with `"isMany": true`, and their type as `type`, such as `"Note"` |
| an attribute directly on a BPMN element, `<bpmn:task myext:priority="3">` | a type with `"extends": ["bpmn:Task"]`. All its properties need `"isAttr": true`. |

- **Keep `"xml": { "tagAlias": "lowerCase" }`.** It turns the type `Annotation`
  into the element `<myext:annotation>`. Without it, bpmn-moddle drops this
  element when it reads a diagram, and only gives a warning.
- **Register every descriptor** in `.bpmnlintrc`, under `moddleExtensions`, with
  its `prefix` as the key. The checks and the demo find it only there. A second
  descriptor also needs two entries in `extra-files`
  ([Version check](../docs/validation.md#version-check)).
- **After every change, run `npm run xsd:gen`** and commit the XSD too. Never
  edit the XSD. If the command warns, `npm run validate` will fail: the XSD
  cannot express what you wrote. The top of
  [`tools/moddle-to-xsd.mjs`](../tools/moddle-to-xsd.mjs) lists what it can.
- **Never edit `version`.** Release Please writes the release version there.
- **Do not change `uri` or `prefix` once people use the extension.** It breaks
  the diagrams that exist: nothing recognizes their data any more. If you must
  break the format, raise the `/1.0` at the end of the `uri`, change
  `lib/namespace.js` of the lint plugin with it, and mark the pull request as
  [breaking](../CONTRIBUTING.md#pull-requests).

### Add a property

For example, an annotation gets an owner:

1. In `model/myExtension.json`, add one entry to the `properties` of
   `Annotation`, before `note`:

   ```json
   {
     "name": "owner",
     "type": "String",
     "isAttr": true
   },
   ```

2. Run `npm run xsd:gen`, then `npm run validate`.
3. Commit the descriptor and the XSD.

`<myext:annotation category="quality" owner="Quality team">` is now valid. You
need no new example, and a rule only if the owner is required or not every value
is allowed. Other types are `Boolean`, `Integer` and `Real`.

Do not rename or remove a property that diagrams use: they would fail the checks.
After a release, more changes are unsafe, such as a new child element or another
default: see
[Changing the data format later](../docs/concepts.md#changing-the-data-format-later).

## Lint rules

A rule checks what a schema cannot, such as "every annotation has a category".
To add one:

1. Write `rules/<rule>.js`, and switch it on in `index.js`, as `error`.
2. Copy `test/rules/annotation-requires-category.test.mjs` for its test. A rule
   about data that the descriptor does *not* know also needs cases without the
   descriptor: see `no-unrecognized-extension-elements.test.mjs`.
3. Add a diagram that breaks only this rule, in `examples/invalid/myext/<rule>/`
   ([Fixtures](../docs/validation.md#fixtures)). If no valid example has the data
   yet, add one too.
4. Add a row to the table in the `README.md` of the plugin, its page on npm.

Three things to keep:

- **A rule may `require` only modules of Node.js and files of the plugin.** The
  plugin has no dependencies, so any other package may be missing where it is
  used. Copy small helpers instead. List a new directory, next to `lib/` and
  `rules/`, under `files` in the plugin's `package.json`.
- **`lib/namespace.js` holds the same `prefix` and `uri` as the descriptor.**
- **`no-unrecognized-extension-elements` stays on.** It reports data that the
  other rules [cannot see](../docs/concepts.md#data-without-a-type).

This repository uses `bpmnlint` `^12.2.0`, because 12.0.0 and 12.1.0 do not run
on Node 22. Applications can use
[older versions](../docs/usage.md#linting-diagrams-with-the-plugin).

## Editor modules

The package has two entry points for them:

| File | For | May import |
|------|-----|------------|
| `src/index.js`, the main entry | renderers, palette entries, modeling rules. The sample has `KeepUnknownData`, which keeps data without a type on copying. | only `bpmn-js` and `diagram-js` |
| `src/properties-panel.js` | the form next to the diagram. It loads the main entry too. | also `@bpmn-io/properties-panel` and `bpmn-js-properties-panel` |

Never import the properties panel in `index.js`, or in a file that it imports:
an application without the panel could not be built. Register each new module in
one of the two files, otherwise nothing loads it and the demo build misses it.

**To show a new attribute in the panel,** copy `ReviewedEntry` in
[`src/MyExtPropertiesProvider.js`](src/MyExtPropertiesProvider.js) and add the
copy to `entries` in `createAnnotationGroup`. For a Boolean, change only the
names. For text, such as an attribute `owner`, change this too:

1. Take the text as it is: `getValue` returns `annotation.get('owner') || ''`, or
   `''` without an annotation, and `setValue` writes `{ owner: value }`. Neither
   uses `!!`.
2. Add `const debounce = useService('debounceInput')`, as in `CategoryEntry`.
3. Return `TextFieldEntry` instead of `CheckboxEntry`, and pass `debounce` to it.
4. Use `isTextFieldEntryEdited` in `entries`.

A child element such as `note` needs more, because it is a list of elements. Show
it in a group of its own, with `ListGroup` of `@bpmn-io/properties-panel`.

Then try it with `npm run demo`, and add it to `test/properties-panel.test.js`.
Keep three promises, which that test checks:

- Each edit is one undo step: it sends all its changes together, through
  `MULTI_COMMAND`.
- The panel never writes data that a lint rule rejects: "Reviewed" is disabled
  until there is a category.
- A click on a finding opens its field. For this, the rule reports the path of the
  property, and the `id` of the entry is `myext-` and the name of the property.
