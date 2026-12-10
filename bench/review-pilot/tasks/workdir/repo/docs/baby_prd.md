# Problem statement

Build steps need a scratch folder that is always cleaned up. A helper creates a temporary folder, runs a function in it, and
removes the folder afterwards, whether the function succeeded or failed. A failure while cleaning up must never hide the real result.
