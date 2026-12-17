from src.warehouse.load import rows, COLUMNS
class Batch:
    num_rows=1
    def to_pydict(self): return {c:[1] for c in COLUMNS if c!='isFraud'}
def test_test_target_null():
    row=next(rows(Batch(),'test'))
    assert row[0]=='test' and row[1+COLUMNS.index('isFraud')] is None
def test_column_order():
    assert len(next(rows(Batch(),'test')))==len(COLUMNS)+1
