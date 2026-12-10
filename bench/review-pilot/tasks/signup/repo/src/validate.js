const USERNAME_RE = /^[a-z0-9_]+$/;

function checkUsername(username) {
  if (typeof username !== "string") return "required";
  if (username.length < 3 || username.length > 20) return "length";
  if (!USERNAME_RE.test(username)) return "charset";
  return null;
}

function checkEmail(email) {
  if (typeof email !== "string") return "required";
  const parts = email.split("@");
  if (parts.length !== 2) return "format";
  const [local, domain] = parts;
  const dot = domain.lastIndexOf(".");
  if (local === "" || dot <= 0 || dot === domain.length - 1) return "format";
  return null;
}

function checkPassword(password, username) {
  if (typeof password !== "string") return "required";
  if (password.length < 8) return "short";
  if (password === username) return "same_as_username";
  return null;
}

export function validateSignup(form) {
  const input = form ?? {};
  const checks = [
    ["username", checkUsername(input.username)],
    ["email", checkEmail(input.email)],
    ["password", checkPassword(input.password, input.username)],
  ];
  const errors = [];
  for (const [field, code] of checks) {
    if (code !== null) {
      errors.push({ field, code });
      return { ok: false, errors };
    }
  }
  return { ok: true, errors };
}
