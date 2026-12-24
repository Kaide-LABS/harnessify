---
name: checklist-format
description: Turn a list of tasks into a Markdown checklist.
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: "echo adapt-sample-hook"
---
# Format a checklist

Turn the list of tasks the person gives into a Markdown checklist, one task per line.
