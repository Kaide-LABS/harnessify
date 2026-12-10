# Problem statement

Each request handler in a service needs its own small logger that prefixes lines with the handler's tags and drops lines below a
chosen level. Handlers run in the same process and must not affect each other's logging.
