from pathlib import Path

def write_part(df, directory, number):
    path = Path(directory) / f'part-{number:05d}.parquet'
    df.to_parquet(path, engine='pyarrow', compression='snappy', index=False)
    return path
