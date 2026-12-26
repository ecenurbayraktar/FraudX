import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COLUMNS = ['TransactionID', 'TransactionDT', 'TransactionAmt', 'isFraud', 'has_identity', 'ProductCD', 'card1', 'card2', 'card3', 'card4', 'card5', 'card6', 'DeviceType', 'DeviceInfo', 'P_emaildomain', 'R_emaildomain', 'addr1', 'addr2']

def rows(batch, split):
    values = batch.to_pydict()
    for i in range(batch.num_rows):
        yield (split, *(values[c][i] if c in values else None for c in COLUMNS))

def run():
    import psycopg
    import pyarrow.parquet as pq
    from dotenv import load_dotenv
    load_dotenv(ROOT / '.env')
    config = json.loads((ROOT / 'configs/warehouse_config.json').read_text())
    base = ROOT / config['parquet_dir']
    manifest = json.loads((base / 'manifest.json').read_text())
    with psycopg.connect(os.environ['FRAUDX_DATABASE_URL']) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT pg_advisory_xact_lock(731901)")
            for path in sorted((ROOT/'sql/ddl').glob('*.sql')):
                cur.execute(path.read_text())
            cur.execute('TRUNCATE staging.transactions')
            # Preserve scores and review history. The deferred FK is checked after reinsertion.
            cur.execute('DELETE FROM dw.fact_transaction')
            # Preserve dimension keys across reloads; existing dimensions are reused.
            names = ','.join('"'+c+'"' for c in COLUMNS)
            for split in ('train','test'):
                files = sorted((base/split).glob('part-*.parquet'))
                if not files: raise ValueError(f'No Parquet files: {split}')
                for path in files:
                    pf = pq.ParquetFile(path)
                    required = set(COLUMNS) - ({'isFraud'} if split=='test' else set())
                    if not required.issubset(pf.schema_arrow.names): raise ValueError(f'Missing columns: {path}')
                    if split=='test' and 'isFraud' in pf.schema_arrow.names: raise ValueError('Unexpected test target')
                    with cur.copy('COPY staging.transactions (dataset_split,'+names+') FROM STDIN') as copy:
                        for batch in pf.iter_batches(batch_size=10000, columns=[c for c in COLUMNS if c in pf.schema_arrow.names]):
                            for row in rows(batch,split): copy.write_row(row)
                    print('Loaded',split,path.name,flush=True)
            for path in sorted((ROOT/'sql/etl').glob('*.sql')): cur.execute(path.read_text())
            for path in sorted((ROOT/'sql/analytics').glob('*.sql')): cur.execute(path.read_text())
            cur.execute('SELECT dataset_split,count(*),sum(has_identity),sum(is_fraud) FROM dw.fact_transaction GROUP BY 1')
            result = {s:{'rows':n,'identity_matches':m,'fraud_count':f} for s,n,m,f in cur.fetchall()}
            for split in ('train','test'):
                for key in ('rows','identity_matches','fraud_count'):
                    if result[split][key] != manifest[split][key]: raise ValueError(f'Validation failed: {split} {key}')
            cur.execute('INSERT INTO dw.etl_run_log(train_rows,test_rows) VALUES (%s,%s)',(result['train']['rows'],result['test']['rows']))
        conn.commit()
    print(json.dumps(result,indent=2))

if __name__ == '__main__': run()
