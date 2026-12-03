package dev.dsbon.realworld.tests;

import static org.assertj.core.api.Assertions.assertThat;

import dev.dsbon.realworld.pages.OnboardingDialog;
import dev.dsbon.realworld.pages.SideNav;
import dev.dsbon.realworld.pages.SignInPage;
import dev.dsbon.realworld.pages.SignUpPage;
import dev.dsbon.realworld.support.BaseTest;
import dev.dsbon.realworld.support.SeedUsers;
import dev.dsbon.realworld.support.TestConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.JavascriptExecutor;

@DisplayName("Authentication")
class AuthTest extends BaseTest {

  @Test
  @DisplayName("signs a seeded user in and lands on the transaction feed")
  void signsInSuccessfully() {
    var user = SeedUsers.primary();

    new SignInPage(driver).open().signInAs(user.username(), SeedUsers.defaultPassword());

    SideNav nav = new SideNav(driver).awaitVisible();
    assertThat(nav.username()).contains("@" + user.username());
    assertThat(nav.balance()).matches("\\$[\\d,]+\\.\\d{2}");
  }

  @Test
  @DisplayName("rejects a wrong password without revealing whether the user exists")
  void rejectsWrongPassword() {
    var user = SeedUsers.primary();

    SignInPage page =
        new SignInPage(driver).open().signInAs(user.username(), "definitely-not-the-password");

    // One generic message for both "no such user" and "wrong password" is a
    // deliberate enumeration defence. Asserting the exact string is what makes
    // this a regression test rather than a smoke test.
    assertThat(page.errorMessage()).isEqualTo("Username or password is invalid");
    assertThat(page.currentPath()).isEqualTo("/signin");
  }

  @Test
  @DisplayName("rejects an unknown username with the same generic message")
  void rejectsUnknownUser() {
    SignInPage page =
        new SignInPage(driver).open().signInAs("no-such-account-here", SeedUsers.defaultPassword());

    assertThat(page.errorMessage()).isEqualTo("Username or password is invalid");
  }

  @Test
  @DisplayName("disables the submit button once a field is touched and left invalid")
  void disablesSubmitAfterInvalidInput() {
    SignInPage page = new SignInPage(driver).open();

    // The pristine form is NOT disabled. Formik starts with `isValid === true`
    // and the button is bound to `disabled={!isValid || isSubmitting}`, so the
    // guard only engages after a field has been touched and failed validation.
    // Asserting the enabled state first pins that down.
    assertThat(page.isSubmitEnabled()).as("pristine form").isTrue();

    page.touchAndClearUsername();
    assertThat(page.usernameHelperText()).contains("Username is required");

    page.typeShortPassword();
    assertThat(page.passwordHelperText()).contains("Password must contain at least 4 characters");

    // awaitSubmitDisabled, not isSubmitEnabled: the state changes through a
    // React re-render and Selenium assertions do not retry.
    page.awaitSubmitDisabled();
  }

  @Test
  @DisplayName("signs out and blocks protected routes afterwards")
  void signsOutAndInvalidatesSession() {
    signInAsPrimaryUser();

    SideNav nav = new SideNav(driver).awaitVisible();
    nav.signOut();

    SignInPage signIn = new SignInPage(driver).awaitVisible();
    assertThat(signIn.currentPath()).isEqualTo("/signin");

    // Signing out must invalidate the session, not merely navigate away.
    // Requesting a protected route directly is the only way to prove that.
    driver.get(TestConfig.BASE_URL + "/user/settings");
    signIn.awaitVisible();
    assertThat(signIn.currentPath()).isEqualTo("/signin");

    // The redirect above is decided by client state. The server must have
    // dropped the session too: the browser's cookies no longer authenticate.
    Object status =
        ((JavascriptExecutor) driver)
            .executeAsyncScript(
                "const done = arguments[arguments.length - 1];"
                    + "fetch(arguments[0] + '/checkAuth', {credentials: 'include'})"
                    + ".then(r => done(r.status), e => done(String(e)));",
                TestConfig.API_URL);
    assertThat(status).isEqualTo(401L);
  }

  @Test
  @DisplayName("registers a new account and signs in with it")
  void registersAndSignsIn() {
    // A unique username per run keeps the test independent of previous runs
    // against the same non-reset database.
    String suffix = String.valueOf(System.currentTimeMillis()).substring(5);
    var account =
        new SignUpPage.NewAccount(
            "Bertha", "Tester", "se_bertha_" + suffix, SeedUsers.defaultPassword());

    new SignUpPage(driver).open().register(account);

    // Registration drops the visitor on the sign-in form rather than logging
    // them straight in, so the new credentials get exercised for real.
    new SignInPage(driver).awaitVisible().signInAs(account.username(), account.password());

    // A brand-new user has no bank account, so the app opens its onboarding
    // wizard instead of the feed.
    assertThat(new OnboardingDialog(driver).awaitTitle()).contains("Get Started");
    assertThat(new SideNav(driver).username()).contains("@" + account.username());
  }

  @Test
  @DisplayName("disables the sign-up submit once a required field is touched and left empty")
  void disablesSignUpSubmitAfterInvalidInput() {
    SignUpPage page = new SignUpPage(driver).open();

    // Same Formik behaviour as the sign-in form: enabled while pristine.
    assertThat(page.isSubmitEnabled()).as("pristine form").isTrue();

    // The message, not just the disabled button: the other required fields are
    // empty too, so the button would be disabled even if first name were
    // optional. Only the field's own error proves its rule.
    page.touchAndClearFirstName();
    assertThat(page.firstNameHelperText()).contains("First Name is required");
    page.awaitSubmitDisabled();
  }
}
