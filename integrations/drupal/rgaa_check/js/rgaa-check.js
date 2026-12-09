/**
 * @file
 * CKEditor 5 "Check accessibility" plugin (RGAA Check).
 *
 * Opens the RGAA checker in a modal dialog (iframe) and passes it the editor
 * content with postMessage. The check runs in the browser: the content is not
 * sent to any server. After correction in the checker, the corrected code can
 * be sent back to the editor (a single replacement, undoable with Ctrl+Z).
 *
 * Written without a build step: the CKEditor 5 packages are the ones exposed
 * by Drupal core (CKEditor5.dll).
 */
((Drupal, CKEditor5) => {
  const { Plugin } = CKEditor5.dll('./src/core.js');
  const { ButtonView } = CKEditor5.dll('./src/ui.js');

  const ICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M10 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3 6.5l5 1v3.2L6.2 18h2.1l1.7-5.6 1.7 5.6h2.1L12 10.7V7.5l5-1-.4-1.7L10 6.2 3.4 4.8 3 6.5z"/></svg>';
  /** Maximum size accepted by the checker. */
  const MAX_LENGTH = 2 * 1024 * 1024;
  const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  let counter = 0;

  /**
   * Returns the origin and the base address (with its path) of the checker.
   *
   * Same rules as the settings form, in case the configuration was changed
   * another way (configuration import): HTTPS, or HTTP for a local checker
   * only, and no user name or password.
   *
   * @param {string} url
   *   The checker address, for example https://example.github.io/rgaa-check.
   *
   * @return {{origin: string, base: string}|null}
   *   The origin (scheme, host and port) and the address without a trailing
   *   slash, or null if the address is invalid.
   */
  function checkerOf(url) {
    try {
      const u = new URL(url);
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
      if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) {
        return null;
      }
      if (u.username || u.password) {
        return null;
      }
      return {
        origin: u.origin,
        base: u.origin + u.pathname.replace(/\/+$/, ''),
      };
    } catch (e) {
      return null;
    }
  }

  /**
   * Replaces the whole editor content, as a single undoable step.
   *
   * @param {object} editor
   *   The CKEditor 5 instance.
   * @param {string} html
   *   The corrected HTML.
   */
  function replaceContent(editor, html) {
    const { model } = editor;
    const fragment = editor.data.toModel(editor.data.processor.toView(html));
    model.change((writer) => {
      const root = model.document.getRoot();
      writer.remove(writer.createRangeIn(root));
      writer.insert(fragment, root, 0);
    });
  }

  /**
   * Shows a message or a question in a small modal dialog.
   *
   * Replaces window.alert() and window.confirm(), which do not match the admin
   * interface. A native <dialog> is used, like the checker dialog: it can open
   * on top of it (top layer), keeps the focus inside, closes with Escape and
   * gives the focus back to the element that had it.
   *
   * @param {object} options
   *   - title: the dialog title.
   *   - message: the text of the message or question.
   *   - confirmLabel: label of the main button.
   *   - cancelLabel: (optional) label of the cancel button; without it, the
   *     dialog is a simple message.
   *
   * @return {Promise<boolean>}
   *   Resolves to true if the main button was used, false otherwise.
   */
  function ask({ title, message, confirmLabel, cancelLabel }) {
    return new Promise((resolve) => {
      counter += 1;
      const box = document.createElement('dialog');
      box.className = 'rgaa-check-ask';
      box.setAttribute('role', cancelLabel ? 'alertdialog' : 'dialog');
      box.setAttribute('aria-labelledby', `rgaa-check-ask-title-${counter}`);
      box.setAttribute('aria-describedby', `rgaa-check-ask-text-${counter}`);

      const heading = document.createElement('h2');
      heading.id = `rgaa-check-ask-title-${counter}`;
      heading.className = 'rgaa-check-ask__title';
      heading.textContent = title;
      const text = document.createElement('p');
      text.id = `rgaa-check-ask-text-${counter}`;
      text.textContent = message;

      const actions = document.createElement('div');
      actions.className = 'rgaa-check-ask__actions';
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'button button--primary';
      ok.textContent = confirmLabel;
      actions.append(ok);
      let no = null;
      if (cancelLabel) {
        no = document.createElement('button');
        no.type = 'button';
        no.className = 'button';
        no.textContent = cancelLabel;
        actions.append(no);
      }
      box.append(heading, text, actions);

      let answer = false;
      ok.addEventListener('click', () => {
        answer = true;
        box.close();
      });
      if (no) no.addEventListener('click', () => box.close());
      box.addEventListener('close', () => {
        box.remove();
        resolve(answer);
      });
      document.body.append(box);
      box.showModal();
      // For a question, the focus goes to the least destructive choice.
      (no || ok).focus();
    });
  }

  function openDialog(editor, config) {
    const checker = checkerOf(config.toolUrl || '');
    if (!checker) {
      const msg = Drupal.t(
        'The RGAA checker address is not configured. An administrator must set it in Configuration > Content authoring > RGAA Check.',
      );
      ask({
        title: Drupal.t('Accessibility check (RGAA)'),
        message: msg,
        confirmLabel: Drupal.t('OK'),
      }).then(() => editor.editing.view.focus());
      return;
    }

    counter += 1;
    const titleId = `rgaa-check-title-${counter}`;
    const dialog = document.createElement('dialog');
    dialog.className = 'rgaa-check-dialog';
    dialog.setAttribute('aria-labelledby', titleId);

    const bar = document.createElement('div');
    bar.className = 'rgaa-check-dialog__bar';
    const title = document.createElement('h2');
    title.id = titleId;
    title.className = 'rgaa-check-dialog__title';
    title.textContent = Drupal.t('Accessibility check (RGAA)');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'button rgaa-check-dialog__close';
    close.textContent = Drupal.t('Close');
    bar.append(title, close);

    const frame = document.createElement('iframe');
    frame.className = 'rgaa-check-dialog__frame';
    frame.title = Drupal.t('RGAA checker');
    frame.referrerPolicy = 'no-referrer';
    const { origin } = checker;
    frame.src = `${checker.base}/#/drupal`;
    dialog.append(bar, frame);

    function onMessage(e) {
      // Only messages from OUR iframe, coming from the configured address, are handled.
      if (
        e.source !== frame.contentWindow ||
        e.origin !== origin ||
        !e.data ||
        typeof e.data.type !== 'string'
      )
        return;
      if (e.data.type === 'rgaa-drupal-ready') {
        const html = editor.getData();
        if (html.length > MAX_LENGTH) {
          Drupal.announce(
            Drupal.t('The content is too large to be checked (2 MB maximum).'),
            'assertive',
          );
          return;
        }
        frame.contentWindow.postMessage(
          {
            type: 'rgaa-drupal-content',
            version: 1,
            html,
            name:
              (
                document.querySelector(
                  '[data-drupal-selector="edit-title-0-value"]',
                ) || {}
              ).value || document.title,
            textColor: COLOR.test(config.textColor || '')
              ? config.textColor
              : undefined,
            backgroundColor: COLOR.test(config.backgroundColor || '')
              ? config.backgroundColor
              : undefined,
          },
          origin,
        );
      } else if (
        e.data.type === 'rgaa-drupal-apply' &&
        typeof e.data.html === 'string' &&
        e.data.html.length <= MAX_LENGTH
      ) {
        if (editor.isReadOnly) {
          ask({
            title: Drupal.t('Send back the corrected code'),
            message: Drupal.t(
              'The editor is read-only: the corrected code cannot be placed in it.',
            ),
            confirmLabel: Drupal.t('OK'),
          });
          return;
        }
        const { html } = e.data;
        ask({
          title: Drupal.t('Send back the corrected code'),
          message: Drupal.t(
            'Replace the editor content with the corrected code? You can undo with Ctrl+Z (Cmd+Z on Mac).',
          ),
          confirmLabel: Drupal.t('Replace the content'),
          cancelLabel: Drupal.t('Cancel'),
        }).then((yes) => {
          // The checker dialog may have been closed in the meantime.
          if (!yes || !dialog.open) return;
          replaceContent(editor, html);
          dialog.close();
          Drupal.announce(
            Drupal.t(
              'The corrected code has been placed in the editor. Save the content to keep the corrections.',
            ),
          );
        });
      }
    }

    window.addEventListener('message', onMessage);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      window.removeEventListener('message', onMessage);
      dialog.remove();
      editor.editing.view.focus();
    });
    document.body.append(dialog);
    dialog.showModal();
  }

  class RgaaCheck extends Plugin {
    static get pluginName() {
      return 'RgaaCheck';
    }

    init() {
      const { editor } = this;
      const config = editor.config.get('rgaaCheck') || {};
      editor.ui.componentFactory.add('rgaaCheck', (locale) => {
        const button = new ButtonView(locale);
        button.set({
          label: Drupal.t('Check accessibility'),
          icon: ICON,
          tooltip: true,
        });
        this.listenTo(button, 'execute', () => openDialog(editor, config));
        return button;
      });
    }
  }

  // Drupal loads the plugins declared in rgaa_check.ckeditor5.yml: rgaaCheck.RgaaCheck.
  CKEditor5.rgaaCheck = { RgaaCheck };
})(Drupal, CKEditor5);
