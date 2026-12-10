# Problem statement

A small service reads its settings from a JSON file. When there is no file it should start with defaults. When the file is wrong it
should refuse to start with a clear error, because silently running with defaults while an operator believes their file is in use
causes outages.
