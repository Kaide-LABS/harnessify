// A test reporter: each failed test becomes an annotation of the job, which can be read without a sign-in (the full log can not).
export default async function* (events) {
  for await (const { type, data } of events) {
    if (type !== "test:fail" || data.details.error.failureType === "subtestsFailed") continue;
    const cause = data.details.error.cause ?? data.details.error;
    const e = typeof cause === "object" ? cause : { message: String(cause) };
    const text = [e.message, "actual" in e ? `actual: ${JSON.stringify(e.actual)}` : "", "expected" in e ? `expected: ${JSON.stringify(String(e.expected))}` : ""].join(" | ");
    yield `::error title=${process.env.ANNOTATE ?? ""}${data.name.replace(/[,:\r\n]/g, " ")}::${text.slice(0, 1500).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}\n`;
  }
}
