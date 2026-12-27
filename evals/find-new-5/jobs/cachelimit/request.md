We share one build cache (`CacheDir`) between many people, and a few huge results fill it up. Please add a command line option `--cache-max-size=SIZE` to scons.

- A built file that is larger than SIZE is not put into the cache any more. A file of exactly SIZE still is. This holds wherever files are put into the cache.
- Nothing else changes: the file is built as before, and what already lies in the cache is still fetched from there, however large it is.
- SIZE is a number of bytes, or a number followed by k, M or G, in small or capital letters (1k is 1024 bytes). Anything else, a negative number too, ends scons at once with its usual error for a bad option value.
- The same can be set in an SConstruct with `SetOption('cache_max_size', ...)`, as a number or as text such as `'10k'`. A value that makes no sense is reported like a bad value of the other options there. The command line wins over it, as for the other options.
- `GetOption('cache_max_size')` gives the limit as a number of bytes, or None if there is none.

Leave the documentation and the change log alone, I write those myself. There is a test for the main case already; when you are done, this has to pass:

    python3 runtest.py test/CacheDir/option--cache-max-size.py SCons/CacheDirTests.py
