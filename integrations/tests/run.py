"""integrations/tests의 Python 시험(fake-sdk 등급)을 모두 돌리고, 돈 시험 이름·결과를 JSON으로 남긴다.
app/tools/test-inventory.ts가 이 JSON으로 "목록에 있던 시험이 안 돌았는지"를 지킨다.
    python3 integrations/tests/run.py [결과.json]
"""
import json
import pathlib
import sys
import unittest
import warnings

HERE = pathlib.Path(__file__).resolve().parent


class Recorder(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.rows = []

    def addSuccess(self, test):
        super().addSuccess(test)
        self.rows.append((test.id(), 'passed'))

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.rows.append((test.id(), 'failed'))

    def addError(self, test, err):
        super().addError(test, err)
        self.rows.append((test.id(), 'failed'))

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.rows.append((test.id(), 'skipped'))


def main():
    # TD 안에서 SyntaxWarning(잘못된 \ 이스케이프)은 나중에 오류가 된다 — 시험에서는 바로 실패로(2026-11-06 실제로 놓칠 뻔함)
    warnings.simplefilter('error', SyntaxWarning)
    sys.path.insert(0, str(HERE))
    suite = unittest.defaultTestLoader.discover(str(HERE), pattern='test_*.py', top_level_dir=str(HERE))
    result = unittest.TextTestRunner(resultclass=Recorder, verbosity=1).run(suite)
    if len(sys.argv) > 1:
        out = pathlib.Path(sys.argv[1])
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps([{'id': i, 'status': s} for i, s in result.rows], ensure_ascii=False, indent=1), encoding='utf-8')
    return 0 if result.wasSuccessful() and result.testsRun > 0 else 1


if __name__ == '__main__':
    sys.exit(main())
