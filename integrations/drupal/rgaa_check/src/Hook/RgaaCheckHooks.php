<?php

declare(strict_types=1);

namespace Drupal\rgaa_check\Hook;

use Drupal\Core\Extension\ModuleExtensionList;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\Routing\RouteMatchInterface;
use Drupal\Core\StringTranslation\StringTranslationTrait;
use Drupal\Core\StringTranslation\TranslationInterface;
use Drupal\Core\Url;

/**
 * Hook implementations for the RGAA Check module.
 *
 * On Drupal 11.1 and later, the #[Hook] attributes are used. On older
 * versions, the procedural functions of rgaa_check.module call these methods
 * (they are marked #[LegacyHook]); the class is declared as a service in
 * rgaa_check.services.yml for that purpose.
 */
class RgaaCheckHooks {

  use StringTranslationTrait;

  public function __construct(
    protected ModuleExtensionList $moduleExtensionList,
    TranslationInterface $string_translation,
  ) {
    $this->stringTranslation = $string_translation;
  }

  /**
   * Implements hook_help().
   */
  #[Hook('help')]
  public function help(string $route_name, RouteMatchInterface $route_match): ?string {
    if ($route_name !== 'help.page.rgaa_check') {
      return NULL;
    }
    $output = '<h2>' . $this->t('About') . '</h2>';
    $output .= '<p>' . $this->t('RGAA Check adds a <em>Check accessibility</em> button to CKEditor 5. The button opens the RGAA checker in a dialog with the content being edited. The checker lists the accessibility problems found (French RGAA standard, based on WCAG), proposes corrections and can send the corrected code back to the editor.') . '</p>';
    $output .= '<p>' . $this->t('The content is checked in the editor’s browser: it is passed to the checker with postMessage and is not sent to any server.') . '</p>';
    $output .= '<h2>' . $this->t('Configuration') . '</h2>';
    $output .= '<ol>';
    $output .= '<li>' . $this->t('Set the checker address on the <a href=":settings">settings page</a>.', [':settings' => Url::fromRoute('rgaa_check.settings')->toString()]) . '</li>';
    $output .= '<li>' . $this->t('Add the <em>Check accessibility</em> button to the toolbar of each text format on the <a href=":formats">Text formats and editors</a> page.', [':formats' => Url::fromRoute('filter.admin_overview')->toString()]) . '</li>';
    $output .= '</ol>';
    return $output;
  }

  /**
   * Implements hook_locale_translation_projects_alter().
   *
   * Ships the translations with the module (translations/%language.po),
   * wherever the module is installed.
   */
  #[Hook('locale_translation_projects_alter')]
  public function localeTranslationProjectsAlter(array &$projects): void {
    if (isset($projects['rgaa_check'])) {
      $path = $this->moduleExtensionList->getPath('rgaa_check');
      $projects['rgaa_check']['info']['interface translation server pattern'] = $path . '/translations/%language.po';
    }
  }

}
