import sys

from .share import wants as _share_command

if _share_command(sys.argv[1:]):  # `share ...` and `receive ...`: shared learning (share.py)
    from .share import main as _share_main
    sys.exit(_share_main())

from .contribute import wants as _contribute_command

if _contribute_command(sys.argv[1:]):  # `contribute ...`: sending verified exercises to the project (contribute.py)
    from .contribute import main as _contribute_main
    sys.exit(_contribute_main())

from .cli import main

sys.exit(main())
