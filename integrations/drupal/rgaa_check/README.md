# RGAA Check

RGAA Check adds a **Check accessibility** button to CKEditor 5. The button
opens the RGAA checker in a dialog, with the content being edited. The checker:

- lists the accessibility problems of the content against the French
  accessibility standard (RGAA 4.1, based on WCAG 2.1), with explanations
  written for content editors;
- proposes conservative corrections that the editor accepts one by one;
- sends the corrected code back to CKEditor, as a single step that can be
  undone with Ctrl+Z (Cmd+Z on Mac).

The content is checked in the editor's browser. It is passed from the Drupal
page to the checker with `postMessage` and is not sent to any server.

For a full description of the module, visit the
[project page](https://www.drupal.org/project/rgaa_check).

Submit bug reports and feature suggestions, or track changes in the
[issue queue](https://www.drupal.org/project/issues/rgaa_check).

Une version française de ce document est disponible :
[README.fr.md](README.fr.md).


## Table of contents

- Requirements
- Installation
- Configuration
- Security
- Troubleshooting
- Maintainers


## Requirements

- Drupal 10.3 or 11, with the CKEditor 5 core module.
- An RGAA checker that the editors' browsers can reach over HTTPS. The checker
  is a separate web application (Node.js), which you host yourself or use as
  a service. Its address is set on the module settings page.
  Source code and installation instructions:
  [github.com/raptor936-coder/rgaa-check](https://github.com/raptor936-coder/rgaa-check) (AGPL-3.0-or-later).


## Installation

Install as you would normally install a contributed Drupal module. For further
information, see
[Installing Drupal Modules](https://www.drupal.org/docs/extending-drupal/installing-drupal-modules).

```bash
composer require drupal/rgaa_check
drush en rgaa_check
```

A French translation is shipped with the module and is imported automatically
when the French language is enabled.


## Configuration

1. Go to **Configuration > Content authoring > RGAA Check**
   (`/admin/config/content/rgaa-check`) and set:
   - **Checker address**, for example `https://rgaa.example.org`. HTTPS is
     required, except for `localhost`.
   - **Theme colors** (optional): default text and background colors of the
     front-end theme, used to compute the contrast of text without an explicit
     color.
2. Go to **Configuration > Content authoring > Text formats and editors**. For
   each text format, drag the **Check accessibility** button into the active
   toolbar and save.
3. On the checker side, allow this Drupal site: set the `RGAA_DRUPAL_ORIGINS`
   variable to the exact origin of the site (scheme and host, without a path),
   for example `https://www.example.org`, or to `*` to accept any site.

Permission: **Administer RGAA Check** (`administer rgaa_check`) for the
settings page. The button is available to everyone who can use the text
format.


## Security

- Drupal only handles messages that come from its own checker dialog and from
  the configured checker address.
- The checker only handles messages from the page that displays it, and only
  if its origin is allowed (`RGAA_DRUPAL_ORIGINS`).
- The checker can only be displayed by the allowed sites (CSP
  `frame-ancestors`).
- The corrected code is placed in the editor only after a confirmation, and
  CKEditor still applies the text format filters.


## Troubleshooting

- **Restricted text format (Basic HTML)**: some corrections add
  `<span class="visually-hidden">…</span>`, for example to complete a
  "Read more" link. Add `<span class="visually-hidden">` to the manually
  editable HTML tags (Source editing plugin settings), otherwise CKEditor
  removes it.
- **Content Security Policy**: if the site sends a CSP header, add the checker
  address to `frame-src`.
- **Full toolbar**: the button may be in the "Show more items" (⋮) menu.
- Maximum content size: 2 MB.


## Maintainers

- Toufic Toufic - [toufic](https://www.drupal.org/u/toufic)

Supporting organizations:

- [ESIEE-IT](https://www.esiee-it.fr) - Development and maintenance
