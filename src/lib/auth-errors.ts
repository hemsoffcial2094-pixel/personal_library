/** Turn Supabase Auth errors into clear, non-technical messages. */
export function authErrorMessage(message: string | undefined | null): string {
  const text = (message ?? "").toLowerCase();
  if (!text) return "Something went wrong. Try again.";
  if (text.includes("invalid login credentials")) return "The email or password is incorrect.";
  if (text.includes("email not confirmed")) {
    return "Confirm your email address first. Check your inbox for the confirmation link.";
  }
  if (text.includes("already registered") || text.includes("already exists")) {
    return "An account with this email already exists. Sign in instead.";
  }
  if (text.includes("rate limit") || text.includes("too many")) {
    return "Too many attempts. Wait a minute and try again.";
  }
  if (text.includes("weak") || text.includes("password should")) {
    return "That password was not accepted. Use at least 8 characters with a letter and a number.";
  }
  if (text.includes("same password") || text.includes("different")) {
    return "Choose a password that is different from your current password.";
  }
  if (text.includes("expired") || text.includes("invalid")) {
    return "This link or code is invalid or has expired. Request a new one.";
  }
  if (text.includes("fetch") || text.includes("network") || text.includes("failed to fetch")) {
    return "Could not reach the authentication service. Check your connection and try again.";
  }
  return "Something went wrong. Try again in a moment.";
}
