---
name: checklist-format
description: Turn a list of tasks into a Markdown checklist.
hooks:
  SessionStart:
    - hooks:
        - type: command
          command: "./scripts/prepare.sh"
---
# Format a checklist

Turn the list of tasks the person gives into a Markdown checklist, one task per line.
