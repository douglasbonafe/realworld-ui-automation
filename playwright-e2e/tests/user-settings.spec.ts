import { test } from "../fixtures/test";
import { DEFAULT_PASSWORD, PROFILE_USER } from "../fixtures/seed-users";

/**
 * Profile settings.
 *
 * The interesting assertion is not "the form accepted my input" — it is "the
 * value survived a reload", the only thing that proves the change was persisted
 * rather than held in component state.
 */
test.describe("User settings", () => {
  // These tests edit a profile, so they sign in as the `profile` seed user
  // instead of reusing the shared primary session. No other spec reads that
  // account, so the edit cannot leak into a test running in another worker.
  // Serial, because the two tests here do share it.
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: { cookies: [], origins: [] } });

  test.beforeEach(async ({ signInPage, sideNav }) => {
    await signInPage.goto();
    await signInPage.signInAs(PROFILE_USER.username, DEFAULT_PASSWORD);
    await sideNav.expectSignedInAs(PROFILE_USER.username);
  });

  test("persists an updated profile across a reload", async ({ page, userSettingsPage }) => {
    const stamp = Date.now().toString().slice(-6);
    const updated = {
      firstName: `New${stamp}`,
      lastName: `Name${stamp}`,
      email: `qa.${stamp}@example.com`,
      phoneNumber: "6155551212",
    };

    await userSettingsPage.goto();
    await userSettingsPage.fill(updated);
    await userSettingsPage.save(updated.firstName);

    await page.reload();
    await userSettingsPage.expectValues(updated);
  });

  test("blocks submission when a required field is cleared", async ({ userSettingsPage }) => {
    await userSettingsPage.goto();
    await userSettingsPage.clearFirstName();
    await userSettingsPage.expectSubmitDisabled();
  });
});
