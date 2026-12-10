<?php

declare(strict_types=1);

namespace Drupal\Tests\rgaa_check\Kernel;

use Drupal\editor\Entity\Editor;
use Drupal\filter\Entity\FilterFormat;
use Drupal\KernelTests\KernelTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests the CKEditor 5 plugin and the translation project of RGAA Check.
 *
 * @group rgaa_check
 */
#[Group('rgaa_check')]
#[RunTestsInSeparateProcesses]
class RgaaCheckPluginTest extends KernelTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    'ckeditor5',
    'editor',
    'filter',
    'rgaa_check',
    'system',
    'user',
  ];

  /**
   * The CKEditor 5 plugin manager.
   *
   * @var \Drupal\ckeditor5\Plugin\CKEditor5PluginManagerInterface
   */
  protected $pluginManager;

  /**
   * A text editor that uses the "Check accessibility" button.
   *
   * @var \Drupal\editor\EditorInterface
   */
  protected $editor;

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installConfig(['filter', 'rgaa_check']);
    $this->pluginManager = $this->container->get('plugin.manager.ckeditor5.plugin');

    FilterFormat::create([
      'format' => 'rgaa_test',
      'name' => 'RGAA test',
      'filters' => [],
    ])->save();
    $this->editor = Editor::create([
      'format' => 'rgaa_test',
      'editor' => 'ckeditor5',
      'image_upload' => ['status' => FALSE],
      'settings' => [
        'toolbar' => ['items' => ['rgaaCheck']],
        'plugins' => [],
      ],
    ]);
    $this->editor->save();
  }

  /**
   * Tests the plugin definition and its toolbar button.
   */
  public function testDefinition(): void {
    $definition = $this->pluginManager->getDefinition('rgaa_check_button');
    $this->assertSame(['rgaaCheck.RgaaCheck'], $definition->getCKEditor5Plugins());
    $this->assertSame('rgaa_check/ckeditor5', $definition->getLibrary());
    $this->assertSame('rgaa_check/admin', $definition->getAdminLibrary());
    $this->assertArrayHasKey('rgaaCheck', $definition->getToolbarItems());
    // The button adds no HTML element to the text format.
    $this->assertFalse($definition->hasElements());

    $this->assertArrayHasKey('rgaa_check_button', $this->pluginManager->getEnabledDefinitions($this->editor));
  }

  /**
   * Tests the configuration passed to the JavaScript plugin.
   */
  public function testDynamicConfig(): void {
    // The default configuration has no checker address.
    $this->assertContains('rgaa_check/ckeditor5', $this->pluginManager->getEnabledLibraries($this->editor));
    $config = $this->pluginManager->getCKEditor5PluginConfig($this->editor);
    $this->assertContains('rgaaCheck.RgaaCheck', $config['plugins']);
    $this->assertSame([
      'toolUrl' => '',
      'textColor' => '',
      'backgroundColor' => '',
    ], $config['config']['rgaaCheck']);

    // A trailing slash is removed from the checker address.
    $this->config('rgaa_check.settings')
      ->set('tool_url', 'https://rgaa.example.org/')
      ->set('text_color', '#1f2937')
      ->set('background_color', '#fff')
      ->save();
    $config = $this->pluginManager->getCKEditor5PluginConfig($this->editor);
    $this->assertSame([
      'toolUrl' => 'https://rgaa.example.org',
      'textColor' => '#1f2937',
      'backgroundColor' => '#fff',
    ], $config['config']['rgaaCheck']);

    // A checker published in a folder keeps its path.
    $this->config('rgaa_check.settings')
      ->set('tool_url', 'https://example.github.io/rgaa-check/')
      ->save();
    $config = $this->pluginManager->getCKEditor5PluginConfig($this->editor);
    $this->assertSame('https://example.github.io/rgaa-check', $config['config']['rgaaCheck']['toolUrl']);
  }

  /**
   * Tests that the translations are shipped with the module.
   */
  public function testTranslationProject(): void {
    $projects = [
      'rgaa_check' => ['info' => []],
      'other' => ['info' => []],
    ];
    $this->container->get('module_handler')->alter('locale_translation_projects', $projects);

    $path = $this->container->get('extension.list.module')->getPath('rgaa_check');
    $pattern = $projects['rgaa_check']['info']['interface translation server pattern'];
    $this->assertSame($path . '/translations/%language.po', $pattern);
    $this->assertFileExists($this->root . '/' . str_replace('%language', 'fr', $pattern));
    // Other projects are not changed.
    $this->assertSame(['info' => []], $projects['other']);
  }

}
