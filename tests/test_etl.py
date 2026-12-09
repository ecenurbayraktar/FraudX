import pandas as pd
import pytest
from src.etl.validate import validate_keys, validate_target
from src.etl.transform import merge_identity, normalize
from src.etl.extract import read_identity

def test_join():
    tx = pd.DataFrame({'TransactionID':[1,2], 'isFraud':[0,1]})
    identity = pd.DataFrame({'TransactionID':[1], 'DeviceType':['mobile']})
    out = merge_identity(tx, identity)
    assert out.has_identity.tolist() == [1,0]
    assert pd.isna(out.DeviceType.iloc[1])

def test_duplicate():
    with pytest.raises(ValueError): validate_keys(pd.DataFrame({'TransactionID':[1,1]}))

def test_target():
    with pytest.raises(ValueError): validate_target(pd.DataFrame({'isFraud':[2]}),'train')

def test_identity_headers(tmp_path):
    p=tmp_path/'identity.csv'; p.write_text('TransactionID,id-01\n1,2\n')
    assert list(read_identity(p).columns)==['TransactionID','id_01']

def test_normalize():
    out=normalize(pd.DataFrame({'TransactionID':[1], 'TransactionAmt':[1.25], 'card4':['visa']}), {'TransactionAmt'})
    assert str(out.TransactionAmt.dtype)=='float64'
