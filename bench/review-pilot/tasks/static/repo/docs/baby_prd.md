# Problem statement

A small server hands out files from one public folder. The path comes from the request URL, so it is untrusted. The helper that
turns a request path into a file path must never let a request read anything outside the public folder.
