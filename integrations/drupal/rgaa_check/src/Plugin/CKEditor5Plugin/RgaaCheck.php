<?php

declare(strict_types=1);

namespace Drupal\rgaa_check\Plugin\CKEditor5Plugin;

use Drupal\ckeditor5\Plugin\CKEditor5PluginDefault;
use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Plugin\ContainerFactoryPluginInterface;
use Drupal\editor\EditorInterface;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * CKEditor 5 "Check accessibility" button.
 *
 * Passes the checker address and the theme colors (used to compute the
 * contrast of text without an explicit color) to the JavaScript plugin.
 */
class RgaaCheck extends CKEditor5PluginDefault implements ContainerFactoryPluginInterface {

  /**
   * Constructs a RgaaCheck plugin.
   *
   * @param array $configuration
   *   The plugin configuration.
   * @param string $plugin_id
   *   The plugin ID.
   * @param mixed $plugin_definition
   *   The plugin definition.
   * @param \Drupal\Core\Config\ConfigFactoryInterface $configFactory
   *   The config factory.
   */
  public function __construct(
    array $configuration,
    string $plugin_id,
    mixed $plugin_definition,
    protected ConfigFactoryInterface $configFactory,
  ) {
    parent::__construct($configuration, $plugin_id, $plugin_definition);
  }

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container, array $configuration, $plugin_id, $plugin_definition): static {
    return new static($configuration, $plugin_id, $plugin_definition, $container->get('config.factory'));
  }

  /**
   * {@inheritdoc}
   */
  public function getDynamicPluginConfig(array $static_plugin_config, EditorInterface $editor): array {
    $config = $this->configFactory->get('rgaa_check.settings');
    return [
      'rgaaCheck' => [
        'toolUrl' => rtrim((string) $config->get('tool_url'), '/'),
        'textColor' => (string) $config->get('text_color'),
        'backgroundColor' => (string) $config->get('background_color'),
      ],
    ];
  }

}
