// The template, and the address of its pages.
//
// A repository created from the template deletes the pages it needed only for
// its set-up (docs/using-the-template.md#7-clean-up). A message or a link that
// names such a page therefore gives its address in the template, not a path.

/** "owner/name" of the template on GitHub. */
export const TEMPLATE_REPOSITORY = 'forschungsgruppe-digital-health/bpmn-extension-template';

/** The address of a page of the template, for example `guide('docs/using-the-template.md#7-clean-up')`. */
export const guide = (page) => `https://github.com/${TEMPLATE_REPOSITORY}/blob/main/${page}`;
