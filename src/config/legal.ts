/**
 * Who answers for the data. These two lines are shown in the privacy notice and the terms.
 * They must be filled in before sign-up opens to the public (see docs/hosted-setup.md).
 */
export const LEGAL = {
  /** Name of the person or company responsible for the data. */
  controller: '[Your name or company]',
  /** Where people send questions, export and deletion requests. */
  contactEmail: '[your contact email]',
  /** Date the texts last changed. Bump it, and PRIVACY_VERSION, when the meaning changes. */
  updated: '9 December 2026',
} as const
