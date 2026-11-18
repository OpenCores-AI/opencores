from learn.textutil import suite_code


def test_suite_code_closed_block():
    assert suite_code("```python\nassert f(1) == 2\nassert f(2) == 3\n```") == "assert f(1) == 2\nassert f(2) == 3"


def test_suite_code_cut_reply_drops_only_the_unfinished_statement():
    cut = "```python\nassert f(1) == 2\nassert f(2) == 3\nassert f([1, 2,"
    assert suite_code(cut) == "assert f(1) == 2\nassert f(2) == 3"


def test_suite_code_plain_text():
    assert suite_code("assert f(1) == 2") == "assert f(1) == 2"
