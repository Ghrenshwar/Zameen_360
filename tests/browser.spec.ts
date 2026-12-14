import { test, expect, type Page } from "@playwright/test";
async function register(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByLabel("Full name").fill(name);
  await page
    .getByLabel("Email or mobile number")
    .fill(name.toLowerCase() + "@example.org");
  await page.getByLabel("Password", { exact: true }).fill("a-long-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
}
test("desktop and mobile welcome, language, theme and device preference", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".local/welcome.png", fullPage: true });
  await page.getByRole("button", { name: "Theme" }).click();
  await page.getByRole("button", { name: "Dark" }).click();
  await page.getByRole("button", { name: "Language" }).click();
  await page.getByText("हिन्दी").click();
  await expect(page.getByText("कॉलोनी प्लानर", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: ".local/mobile.png", fullPage: true });
  await page.getByRole("checkbox").check();
  await page.getByText("मार्केटप्लेस देखें").click();
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "प्रॉपर्टी मार्केटप्लेस" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
test("publish property and inspect pricing", async ({ page }) => {
  await register(page, "Devika");
  await page.getByText("Explore Marketplace").click();
  await page.getByRole("button", { name: "List property" }).click();
  await page.getByLabel("Listing title").fill("First residential plot");
  await page.getByLabel("City", { exact: true }).fill("Meerut");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Seller-entered area").fill("200");
  await page.getByLabel("Price (₹)").fill("5000");
  await page.getByLabel("Price basis").selectOption("Gaj");
  await expect(
    page.locator("strong").filter({ hasText: /₹10,00,000/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("10-digit mobile").fill("9876543210");
  await page.getByRole("button", { name: "Publish property" }).click();
  await page.getByText("View details", { exact: false }).click();
  await expect(
    page.getByRole("dialog").getByText("₹10,00,000", { exact: true }),
  ).toBeVisible();
});
test("create, generate, save, invite, live reserve, export", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await register(page, "Asha");
  await page.getByText("Open Colony Planner").click();
  await page.getByRole("button", { name: "Create new colony" }).click();
  await page.getByLabel("Colony name").fill("First Colony");
  await page.getByLabel("City", { exact: true }).fill("Meerut");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("button", { name: "Generate layout" }).click();
  await page.getByRole("button", { name: "Compare layouts" }).click();
  await page.getByRole("button", { name: "Use layout" }).first().click();
  await page.getByRole("button", { name: "Save layout" }).click();
  await expect(page.getByText(/Draft v2/)).toBeVisible();
  await page.screenshot({ path: ".local/editor.png", fullPage: true });
  await page.getByRole("button", { name: "Partners", exact: true }).click();
  await page.getByRole("button", { name: "Create single-use link" }).click();
  const link = await page.locator("input[readonly]").inputValue();
  const other = await browser.newPage({ baseURL: "http://127.0.0.1:5197" });
  await register(other, "Aryan");
  await other.setViewportSize({ width: 390, height: 844 });
  await other.goto(link);
  await other.getByRole("button", { name: "Accept invitation" }).click();
  await other.getByPlaceholder("Find a plot or shop").fill("P-001");
  await expect(
    other.getByRole("button", { name: "Reserve", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await page.getByPlaceholder("Find a plot or shop").fill("P-001");
  expect(
    await other.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await other.getByRole("button", { name: "Reserve", exact: true }).click();
  await expect(
    page.getByText("Aryan · Reserved", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fit map" }).click();
  await page.getByRole("button", { name: "3D overview" }).click();
  await page.getByRole("button", { name: "Rotate camera" }).click();
  await page.getByRole("button", { name: "3D overview" }).click();
  const png = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNG" }).click();
  expect((await png).suggestedFilename()).toContain(".png");
  await page.getByRole("button", { name: "Inventory", exact: true }).click();
  const sheet = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Excel" }).click();
  expect((await sheet).suggestedFilename()).toContain(".xlsx");
  expect(errors).toEqual([]);
  await other.close();
});
