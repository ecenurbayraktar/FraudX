import pandas as pd

def read_identity(path):
    df = pd.read_csv(path, dtype={'TransactionID':'Int64'})
    df.columns = [c.replace('-', '_') if c.startswith('id-') else c for c in df.columns]
    return df

def transaction_chunks(path, size):
    return pd.read_csv(path, chunksize=size, dtype={'TransactionID':'Int64'}, low_memory=False)
