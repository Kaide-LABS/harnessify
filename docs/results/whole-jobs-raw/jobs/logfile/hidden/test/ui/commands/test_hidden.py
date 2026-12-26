import pytest

from beets.ui.commands.import_ import parse_logfiles

M = "/music"


def read(tmp_path, *lines):
    f = tmp_path / "l.log"
    f.write_text("import started now\n" + "".join(f"{x}\n" for x in lines))
    return list(parse_logfiles([str(f)]))


@pytest.mark.parametrize(
    "line, want",
    [
        (f"skip {M}/Band; The/Album/CD1; {M}/Band; The/Album/CD2", f"{M}/Band; The/Album"),
        (f"asis {M}/Band; The/Album", f"{M}/Band; The/Album"),
        (f"skip {M}/A; B; C/X/1; {M}/A; B; C/X/2; {M}/A; B; C/X/3", f"{M}/A; B; C/X"),
        (f"duplicate-skip {M}/Beatles, The/One/CD 01; {M}/Beatles, The/One/CD 02", f"{M}/Beatles, The/One"),
        (f"skip {M}/Michael Jackson/Bad", f"{M}/Michael Jackson/Bad"),
    ],
)
def test_line(tmp_path, line, want):
    assert read(tmp_path, line) == [want]


def test_unknown_verb_still_refused(tmp_path):
    from beets.exceptions import UserError

    with pytest.raises(UserError):
        read(tmp_path, "verb /x")
