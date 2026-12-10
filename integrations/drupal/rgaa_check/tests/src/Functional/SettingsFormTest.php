<?php

declare(strict_types=1);

namespace Drupal\Tests\rgaa_check\Functional;

use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests the RGAA Check settings form and help page.
 *
 * @group rgaa_check
 */
#[Group('rgaa_check')]
#[RunTestsInSeparateProcesses]
class SettingsFormTest extends BrowserTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['help', 'rgaa_check'];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * The settings page path.
   */
  protected const PATH = '/admin/config/content/rgaa-check';

  /**
   * Tests that only allowed users can open the settings page.
   */
  public function testAccess(): void {
    $this->drupalGet(self::PATH);
    $this->assertSession()->statusCodeEquals(403);

    $this->drupalLogin($this->drupalCreateUser(['access administration pages']));
    $this->drupalGet(self::PATH);
    $this->assertSession()->statusCodeEquals(403);

    $this->drupalLogin($this->drupalCreateUser(['administer rgaa_check']));
    $this->drupalGet(self::PATH);
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->fieldExists('tool_url');
  }

  /**
   * Tests saving and validating the settings.
   */
  public function testSettings(): void {
    $this->drupalLogin($this->drupalCreateUser(['administer rgaa_check']));

    // Valid values are saved, without the trailing slash and spaces.
    $this->drupalGet(self::PATH);
    $this->submitForm([
      'tool_url' => 'https://rgaa.example.org/',
      'text_color' => ' #1F2937 ',
      'background_color' => '#fff',
    ], 'Save configuration');
    $this->assertSession()->pageTextContains('The configuration options have been saved.');
    $config = $this->config('rgaa_check.settings');
    $this->assertSame('https://rgaa.example.org', $config->get('tool_url'));
    $this->assertSame('#1F2937', $config->get('text_color'));
    $this->assertSame('#fff', $config->get('background_color'));
    $this->assertSession()->fieldValueEquals('tool_url', 'https://rgaa.example.org');

    // HTTP is only accepted for a local checker.
    $this->submitForm(['tool_url' => 'http://localhost:8787'], 'Save configuration');
    $this->assertSession()->pageTextContains('The configuration options have been saved.');
    $this->assertSame('http://localhost:8787', $this->config('rgaa_check.settings')->get('tool_url'));

    // A path is accepted (checker published in a folder, such as GitHub Pages).
    $this->submitForm(['tool_url' => 'https://example.github.io/rgaa-check/'], 'Save configuration');
    $this->assertSession()->pageTextContains('The configuration options have been saved.');
    $this->assertSame('https://example.github.io/rgaa-check', $this->config('rgaa_check.settings')->get('tool_url'));

    $this->submitForm(['tool_url' => 'http://localhost:8787'], 'Save configuration');
    $errors = [
      'http://rgaa.example.org' => 'The checker address must start with https://',
      'https://rgaa.example.org/?a=1' => 'Enter the address of the checker without a query string or fragment',
      'https://rgaa.example.org/check#/drupal' => 'Enter the address of the checker without a query string or fragment',
      'https://rgaa.example.org/a%20b' => 'Enter the address of the checker without a query string or fragment',
      'https://user:secret@rgaa.example.org' => 'Enter the address of the checker without a user name or password',
    ];
    foreach ($errors as $url => $message) {
      $this->submitForm(['tool_url' => $url], 'Save configuration');
      $this->assertSession()->pageTextContains($message);
      $this->assertSame('http://localhost:8787', $this->config('rgaa_check.settings')->get('tool_url'));
    }

    foreach (['text_color' => 'red', 'background_color' => '#12345'] as $field => $value) {
      $this->submitForm([
        'tool_url' => 'https://rgaa.example.org',
        $field => $value,
      ], 'Save configuration');
      $this->assertSession()->pageTextContains('Invalid color: use the hexadecimal format #rrggbb');
    }
    $this->assertSame('http://localhost:8787', $this->config('rgaa_check.settings')->get('tool_url'));
  }

  /**
   * Tests the help page.
   */
  public function testHelp(): void {
    $this->drupalLogin($this->drupalCreateUser(['access help pages', 'administer rgaa_check']));
    $this->drupalGet('/admin/help/rgaa_check');
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->pageTextContains('RGAA Check adds a Check accessibility button to CKEditor 5.');
    $this->assertSession()->linkByHrefExists(self::PATH);
  }

}
