import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request, page }) => {
  const marker = await request.get("/data/ci-fixture.json", { maxRedirects: 0 });
  expect(await marker.json()).toEqual({ run: process.env.FRAUDX_E2E_RUN });
  page.on("pageerror", (error) => { throw error; });
});

test("Nginx preserves API filters and distinguishes absent reports from SPA routes", async ({ request }) => {
  const health = await request.get("/api/health");
  expect(await health.json()).toMatchObject({ status: "ok", model_loaded: true });
  const missed = await request.get("/api/transactions?label=fraud&prediction=not_flagged");
  expect(await missed.json()).toMatchObject({ total: 1, items: [{ transaction_id: 20 }] });
  expect((await request.get("/data/missing.json")).status()).toBe(404);
});

test("explain a stored score and persist the analyst review", async ({ page, request }) => {
  await page.goto("/transactions");
  await page.getByRole("button", { name: "Open transaction 10" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Explain this score" }).click();
  await expect(dialog.getByRole("heading", { name: "SHAP explanation" })).toBeVisible();
  await expect(dialog.getByText(/had the largest effect/)).toContainText("TransactionAmt");
  await dialog.getByRole("link", { name: /Review alert/ }).click();
  const review = dialog.getByRole("radio", { name: "In review" });
  await review.click();
  await expect(review).toBeChecked();
  const note = "Reviewed synthetic transaction 10";
  await dialog.getByLabel("Add a note").fill(note);
  await dialog.getByRole("button", { name: "Add note" }).click();
  await expect(dialog.getByText(note, { exact: true })).toBeVisible();
  const alert = await request.get("/api/alerts/1");
  expect(await alert.json()).toMatchObject({ transaction_id: 10, status: "in_review", analyst_note: note });
});

test("score and explain without an exported category mapping", async ({ page }) => {
  let mappingRequests = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/data/frequency_mappings.json")) mappingRequests++;
  });
  await page.goto("/prediction");
  await page.getByRole("button", { name: "Score transaction" }).click();
  await expect(page.getByRole("heading", { name: "SHAP explanation" })).toBeVisible();
  await expect(page.getByText("Final log-odds")).toBeVisible();
  expect(mappingRequests).toBe(1);
});

test("warehouse analytics and split counts work without private exports", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Fraud over time", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fraud by segment", exact: true })).toBeVisible();
  await page.goto("/data-insights");
  await expect(page.getByText("Both split counts match the latest load.")).toBeVisible();
});

test("mobile error analysis links to filtered transactions", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/performance");
  await expect(page.getByRole("link", { name: /Inspect false alarms/ })).toBeVisible();
  await page.getByRole("link", { name: /Inspect missed fraud/ }).click();
  await expect(page.getByRole("button", { name: /^20\b.*Actual label/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^10\b.*Actual label/ })).toHaveCount(0);
});
