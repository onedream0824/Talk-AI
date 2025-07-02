import { test, expect } from '@playwright/test';

test('Widget initializes with mock VAPI SDK', async ({ page }) => {
  await page.goto('/test-no-network.html');
  
  // Check if the page title is correct
  await expect(page).toHaveTitle('TalkAI Widget Test - No Network');
  
  // Check if the main heading is visible
  await expect(page.locator('h1')).toHaveText('TalkAI Widget Test Page - No Network');
  
  // Wait for widget to initialize (should be much faster with mock)
  await page.waitForTimeout(3000);
  
  // Check if mock VAPI SDK was loaded
  const mockVapiLoaded = await page.evaluate(() => !!window.Vapi);
  expect(mockVapiLoaded).toBe(true);
  
  // Check if widget API is available
  const widgetAPIAvailable = await page.evaluate(() => !!window.TalkAIWidgetAPI);
  expect(widgetAPIAvailable).toBe(true);
  
  // Check if status shows success or at least not error
  const statusElement = page.locator('#status');
  const statusText = await statusElement.textContent();
  expect(statusText).not.toContain('Error');
  expect(statusText).not.toContain('timeout');
}); 