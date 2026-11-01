import { expect, type Page } from '@playwright/test';

export async function openParentSection(page: Page, id: string) {
  const section = page.locator(`[data-parent-section="${id}"]`);
  if (await section.getAttribute('open') === null) await section.locator(':scope > summary').click();
  await expect(section).toHaveAttribute('open', '');
  return section;
}
