<?php

declare(strict_types=1);

namespace Drupal\rgaa_check\Form;

use Drupal\Core\Form\ConfigFormBase;
use Drupal\Core\Form\FormStateInterface;

/**
 * Module settings: checker address and theme colors.
 */
class SettingsForm extends ConfigFormBase {

  /**
   * {@inheritdoc}
   */
  public function getFormId(): string {
    return 'rgaa_check_settings';
  }

  /**
   * {@inheritdoc}
   */
  protected function getEditableConfigNames(): array {
    return ['rgaa_check.settings'];
  }

  /**
   * {@inheritdoc}
   */
  public function buildForm(array $form, FormStateInterface $form_state): array {
    $config = $this->config('rgaa_check.settings');

    $form['intro'] = [
      '#type' => 'html_tag',
      '#tag' => 'p',
      '#value' => $this->t('The <em>Check accessibility</em> button of CKEditor 5 opens the RGAA checker in a dialog with the content being edited. The content is checked in the editor’s browser and is not sent to any server. Then add the button to the toolbar of the text formats (Configuration > Content authoring > Text formats and editors).'),
    ];
    $form['tool_url'] = [
      '#type' => 'url',
      '#title' => $this->t('Checker address'),
      '#description' => $this->t('For example https://raptor936-coder.github.io/rgaa-check (online version, usable by any site) or the address of your own installation, such as https://rgaa.example.org. For your own installation, the address of this site (@origin) must be allowed in the RGAA_DRUPAL_ORIGINS variable, or the variable must be set to *.', ['@origin' => $this->getRequest()->getSchemeAndHttpHost()]),
      '#default_value' => $config->get('tool_url'),
      '#required' => TRUE,
    ];
    $form['colors'] = [
      '#type' => 'details',
      '#title' => $this->t('Theme colors (contrast)'),
      '#description' => $this->t('Colors inherited from the site theme, used to compute the contrast of text without an explicit color. Leave empty for black on white.'),
      '#open' => TRUE,
    ];
    $form['colors']['text_color'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Default text color'),
      '#default_value' => $config->get('text_color'),
      '#size' => 10,
      '#maxlength' => 9,
      '#placeholder' => '#000000',
    ];
    $form['colors']['background_color'] = [
      '#type' => 'textfield',
      '#title' => $this->t('Default background color'),
      '#default_value' => $config->get('background_color'),
      '#size' => 10,
      '#maxlength' => 9,
      '#placeholder' => '#ffffff',
    ];
    return parent::buildForm($form, $form_state);
  }

  /**
   * {@inheritdoc}
   */
  public function validateForm(array &$form, FormStateInterface $form_state): void {
    $url = rtrim((string) $form_state->getValue('tool_url'), '/');
    $parts = parse_url($url);
    $scheme = is_array($parts) ? ($parts['scheme'] ?? '') : '';
    $local = is_array($parts) && in_array($parts['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], TRUE);
    if (!is_array($parts) || ($scheme !== 'https' && !($scheme === 'http' && $local))) {
      $form_state->setErrorByName('tool_url', $this->t('The checker address must start with https:// (http:// is only accepted for localhost).'));
    }
    // No credentials in the address: they would be sent to the checker and
    // shown in the page settings of every editor.
    elseif (isset($parts['user']) || isset($parts['pass'])) {
      $form_state->setErrorByName('tool_url', $this->t('Enter the address of the checker without a user name or password.'));
    }
    // A path is allowed (checker published in a folder, such as GitHub
    // Pages), a query string or a fragment is not: the module adds
    // "/#/drupal" to this address.
    elseif (isset($parts['query']) || isset($parts['fragment']) || !preg_match('@^(/(?!\.+(/|$))[A-Za-z0-9._~-]+)*/?$@', $parts['path'] ?? '')) {
      $form_state->setErrorByName('tool_url', $this->t('Enter the address of the checker without a query string or fragment (for example https://rgaa.example.org or https://example.github.io/rgaa-check).'));
    }
    foreach (['text_color', 'background_color'] as $key) {
      $value = trim((string) $form_state->getValue($key));
      if ($value !== '' && !preg_match('/^#([0-9a-f]{3}|[0-9a-f]{6})$/i', $value)) {
        $form_state->setErrorByName($key, $this->t('Invalid color: use the hexadecimal format #rrggbb (for example #1f2937).'));
      }
    }
    parent::validateForm($form, $form_state);
  }

  /**
   * {@inheritdoc}
   */
  public function submitForm(array &$form, FormStateInterface $form_state): void {
    $this->config('rgaa_check.settings')
      ->set('tool_url', rtrim((string) $form_state->getValue('tool_url'), '/'))
      ->set('text_color', trim((string) $form_state->getValue('text_color')))
      ->set('background_color', trim((string) $form_state->getValue('background_color')))
      ->save();
    parent::submitForm($form, $form_state);
  }

}
