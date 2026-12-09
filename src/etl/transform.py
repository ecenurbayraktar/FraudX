import pandas as pd

def merge_identity(tx, identity):
    out = tx.merge(identity, on='TransactionID', how='left', validate='one_to_one', indicator=True)
    out['has_identity'] = (out.pop('_merge') == 'both').astype('int8')
    if len(out) != len(tx):
        raise ValueError('Join changed row count')
    return out

def normalize(df, numeric_columns):
    for c in df.columns:
        if c in ('TransactionID','TransactionDT'):
            df[c] = pd.to_numeric(df[c], errors='raise').astype('Int64')
        elif c in ('isFraud','has_identity'):
            df[c] = df[c].astype('int8')
        elif c in numeric_columns:
            df[c] = pd.to_numeric(df[c], errors='raise').astype('float64')
        else:
            df[c] = df[c].astype('string')
    return df
