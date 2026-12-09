def validate_keys(df):
    if df.columns.duplicated().any():
        raise ValueError('Duplicate column names')
    if df.TransactionID.isna().any() or df.TransactionID.duplicated().any():
        raise ValueError('Missing or duplicate TransactionID')

def validate_target(df, split):
    if split == 'train':
        if 'isFraud' not in df or not df.isFraud.isin([0,1]).all():
            raise ValueError('Invalid training target')
    elif 'isFraud' in df:
        raise ValueError('Unexpected test target')
