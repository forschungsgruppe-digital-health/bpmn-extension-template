// The extension's XML namespace, as the plugin's rules know it.
//
// PREFIX and NAMESPACE_URI must equal `prefix` and `uri` of the moddle
// descriptor that .bpmnlintrc registers under PREFIX
// (extension/model/myExtension.json in the template). They are copied here
// rather than read from the descriptor so the plugin does not depend on where
// the descriptor file sits. The rule tests fail if the two drift apart, so
// change both together.
//
// NAMESPACE_BASE is NAMESPACE_URI without its trailing data-format version
// (`1.0`). Every version of the format, past or future, has a URI under it, so
// the rules can recognise a diagram that uses a different version.
module.exports = {
  PREFIX: 'myext',
  NAMESPACE_URI: 'http://example.com/schema/my-extension/1.0',
  NAMESPACE_BASE: 'http://example.com/schema/my-extension/'
};
